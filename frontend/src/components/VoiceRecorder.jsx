import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, MicOff } from "lucide-react";

/**
 * Animated voice recorder. When recording, shows an SVG waveform; otherwise shows mic icon.
 * Props:
 *  - isRecording: boolean   (mic is on)
 *  - isCapturing: boolean   (transcript appending is active, between start-vital and done-vital)
 *  - onStart: () => void
 *  - onStop: () => void
 *  - disabled: boolean
 */
export default function VoiceRecorder({ isRecording, isCapturing, onStart, onStop, disabled }) {
  const labelTop = !isRecording
    ? "Voice Capture"
    : isCapturing
    ? "Capturing"
    : "Standby";
  const labelMain = !isRecording
    ? "Tap to record"
    : isCapturing
    ? "Speak the vitals…"
    : 'Say "start" to resume';
  const labelSub = !isRecording
    ? "Tap mic or say “start” (after mic is on)"
    : isCapturing
    ? 'Say "done" when finished'
    : "Mic on — say “start” for the next patient";

  return (
    <div className="flex items-center gap-5" data-testid="voice-recorder">
      <button
        type="button"
        data-testid={isRecording ? "stop-recording-button" : "start-recording-button"}
        disabled={disabled}
        onClick={isRecording ? onStop : onStart}
        className={`relative w-20 h-20 flex items-center justify-center transition-all duration-300 ${
          isCapturing
            ? "bg-[#C05A44] text-white shadow-[0_0_40px_rgba(192,90,68,0.45)]"
            : isRecording
            ? "bg-[#8A9A86] text-white shadow-[0_0_30px_rgba(138,154,134,0.4)]"
            : "bg-white text-[#1E3932] hover:bg-[#F2F0EA] border border-[#1E3932]/15"
        }`}
        style={{ borderRadius: "9999px" }}
      >
        {isRecording && <span className="vv-pulse-ring" />}
        {isRecording ? <Waveform /> : <Mic className="w-7 h-7" strokeWidth={1.6} />}
      </button>

      <div className="flex flex-col">
        <span className="text-[11px] uppercase tracking-[0.28em] text-[#5C5C5C] font-semibold">
          {labelTop}
        </span>
        <span className="font-display text-2xl font-semibold text-[#1E3932] leading-tight">
          {labelMain}
        </span>
        <span className="text-xs text-[#8A8A8A] mt-1">
          {labelSub}
        </span>
      </div>
    </div>
  );
}

function Waveform() {
  // 7 random animated bars
  const bars = useMemo(() => Array.from({ length: 7 }), []);
  return (
    <div className="flex items-center justify-center gap-1 w-12 h-9">
      {bars.map((_, i) => (
        <motion.span
          key={i}
          className="block w-[3px] bg-white"
          animate={{ height: [6, 28, 10, 22, 6] }}
          transition={{
            duration: 0.9 + (i % 3) * 0.15,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.08,
          }}
          style={{ height: 6 }}
        />
      ))}
    </div>
  );
}

/** Demo audio level idle indicator placeholder used elsewhere */
export function MicDisabledBanner() {
  return (
    <div className="flex items-start gap-3 p-4 bg-[#F2F0EA] border-l-2 border-[#C05A44]" data-testid="mic-unsupported-banner">
      <MicOff className="w-4 h-4 mt-0.5 text-[#C05A44]" />
      <div className="text-sm text-[#5C5C5C]">
        Voice capture isn't supported in this browser. Use Chrome/Edge, or paste a transcript manually and tap{" "}
        <span className="font-semibold text-[#1E3932]">Extract</span>.
      </div>
    </div>
  );
}

/** Transcript panel with live appending words */
export function TranscriptBox({ transcript, interim, onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [transcript, interim]);

  const isEmpty = !transcript && !interim;

  return (
    <div className="flex flex-col h-full" data-testid="transcript-section">
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-[11px] uppercase tracking-[0.28em] text-[#5C5C5C] font-semibold">
          Live Transcript
        </span>
        <span className="sr-only">Pattern Engine v2 supports digits and spoken numbers</span>
        <span className="font-data text-xs text-[#8A8A8A]">
          {transcript.length + interim.length} chars
        </span>
      </div>
      <p className="text-xs text-[#8A8A8A] leading-relaxed mb-3">
        Speak digits clearly, or say ninety six — Pattern Engine v2 supports both.
      </p>

      <div
        ref={ref}
        className="flex-1 min-h-[180px] max-h-[260px] overflow-auto bg-[#FAF9F6] border border-[#1E3932]/10 p-5 font-data text-[15px] leading-relaxed text-[#1A1A1A]"
        data-testid="transcript-box"
      >
        {isEmpty ? (
          <span className="text-[#8A8A8A]">
            "Patient John Doe, age 54, male. Temperature 101, blood pressure 140 by 90, pulse 96, oxygen saturation 94, respiratory rate 22."
          </span>
        ) : (
          <>
            <span>{transcript}</span>
            <AnimatePresence>
              {interim && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.55 }}
                  exit={{ opacity: 0 }}
                  className="text-[#5C5C5C]"
                >
                  {transcript ? " " : ""}{interim}
                </motion.span>
              )}
            </AnimatePresence>
          </>
        )}
      </div>

      <textarea
        value={transcript}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Or type / paste a transcript here… (digits or spoken numbers, e.g. ninety six)"
        rows={2}
        data-testid="transcript-textarea"
        className="mt-3 w-full bg-transparent border-b border-[#1E3932]/15 focus:border-[#1E3932] outline-none py-2 font-data text-sm text-[#1A1A1A] placeholder:text-[#8A8A8A]/60 resize-none"
      />
    </div>
  );
}
