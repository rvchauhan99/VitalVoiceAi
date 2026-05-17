import React, { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import axios from "axios";
import { Toaster, toast } from "sonner";
import { motion } from "framer-motion";
import { Activity, Sparkles, Wand2, Stethoscope, Mic, MicOff, Radio } from "lucide-react";

import VoiceRecorder, { MicDisabledBanner, TranscriptBox } from "./components/VoiceRecorder";
import VitalForm from "./components/VitalForm";
import PatientHistory from "./components/PatientHistory";
import {
  getSpeechRecognition,
  isSpeechSupported,
  requestMicrophonePermission,
  getMicPermissionState,
} from "./services/speechService";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const EMPTY_FORM = {
  patientName: "",
  age: "",
  gender: "",
  heightFeet: "",
  heightInches: "",
  weightLbs: "",
  temperature: "",
  bloodPressure: "",
  pulse: "",
  spo2: "",
  respiratoryRate: "",
  notes: "",
};

const DEMO_TRANSCRIPT =
  "Patient John Doe, age 54, male. Height 5 feet 10, weight 180 pounds. Temperature 101 fever. Blood pressure 140 by 90. Pulse 96. Oxygen saturation 94 percent. Respiratory rate 22.";

const VOICE_COMMANDS = {
  start: ["start"],
  done:  ["done"],
  stop:  ["stop"],
  reset: ["reset"],
};

function detectCommand(text) {
  const lower = text.toLowerCase();
  for (const [action, phrases] of Object.entries(VOICE_COMMANDS)) {
    for (const p of phrases) {
      // Match phrase as whole-word boundary at end-ish of the chunk
      const re = new RegExp(`\\b${p.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\b`, "i");
      if (re.test(lower)) {
        return { action, phrase: p, regex: re };
      }
    }
  }
  return null;
}

export default function App() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [insights, setInsights] = useState([]);
  const [autoFilled, setAutoFilled] = useState(new Set());

  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [records, setRecords] = useState([]);
  const [activeRecordId, setActiveRecordId] = useState(null);
  const [extractSource, setExtractSource] = useState(null); // "llm" | "regex" | null

  const recognitionRef = useRef(null);
  const supported = isSpeechSupported();
  const [micPermission, setMicPermission] = useState("unknown"); // granted | denied | prompt | unknown
  // Two-tier voice flow:
  //   isRecording = recognition is on (mic active)
  //   isCapturing = transcript is being appended (between "start vital" and "done vital")
  const [isCapturing, setIsCapturing] = useState(false);
  const isCapturingRef = useRef(false);
  const isRecordingRef = useRef(false);
  const micSessionActiveRef = useRef(false);
  isCapturingRef.current = isCapturing;
  isRecordingRef.current = isRecording;
  const formRef = useRef(form);
  formRef.current = form;
  // Forward-declared ref to the voice-command dispatcher so the speech
  // recognition closure can call the latest version.
  const voiceCommandRef = useRef(() => {});

  // Track mic permission state and live-update if the user changes it.
  useEffect(() => {
    let permStatus = null;
    let cancelled = false;
    (async () => {
      const state = await getMicPermissionState();
      if (!cancelled) setMicPermission(state);
      try {
        if (navigator.permissions?.query) {
          permStatus = await navigator.permissions.query({ name: "microphone" });
          permStatus.onchange = () => setMicPermission(permStatus.state);
        }
      } catch { /* permissions API not available */ }
    })();
    return () => {
      cancelled = true;
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  // ---------------- Records ----------------
  const fetchRecords = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/records`);
      setRecords(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("fetch records", e);
    }
  }, []);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  // ---------------- Speech Recognition ----------------
  const ensureRecordingAndCapture = async ({ clearTranscript = true, showToast = true } = {}) => {
    if (!supported) {
      toast.error("Speech recognition not available. Use the textarea or Demo button.");
      return false;
    }

    if (isRecordingRef.current && isCapturingRef.current) {
      micSessionActiveRef.current = true;
      return true;
    }

    if (isRecordingRef.current && !isCapturingRef.current) {
      micSessionActiveRef.current = true;
      if (clearTranscript) {
        setTranscript("");
        setInterim("");
      }
      setIsCapturing(true);
      return true;
    }

    const perm = await requestMicrophonePermission();
    getMicPermissionState().then(setMicPermission);
    if (!perm.ok) {
      if (perm.reason === "denied") {
        setMicPermission("denied");
        toast.error("Microphone permission required", {
          description:
            "Enable mic access in your browser's site settings, then tap the mic again.",
        });
      } else if (perm.reason === "no-device") {
        toast.error("No microphone detected", {
          description: "Connect a microphone and try again.",
        });
      } else if (perm.reason === "unsupported") {
        toast.error("This browser doesn't expose microphone access. Try Chrome or Edge.");
      } else {
        toast.error("Could not access microphone", {
          description: perm.error?.message || "Unknown error",
        });
      }
      return false;
    }

    const rec = getSpeechRecognition();
    if (!rec) return false;
    recognitionRef.current = rec;
    if (clearTranscript) {
      setTranscript("");
    }
    setInterim("");
    setIsRecording(true);
    setIsCapturing(true);

    rec.onresult = (event) => {
      let interimText = "";
      let finalAdd = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalAdd += t + " ";
        else interimText += t;
      }

      if (finalAdd) {
        const cmd = detectCommand(finalAdd);
        const cleanedChunk = cmd
          ? finalAdd.replace(cmd.regex, " ").replace(/\s+/g, " ").trim()
          : finalAdd.trim();

        if (isCapturingRef.current && cleanedChunk) {
          setTranscript((prev) => (prev + " " + cleanedChunk).replace(/\s+/g, " ").trim());
        }

        if (cmd) {
          setTimeout(() => voiceCommandRef.current(cmd.action), 80);
        }
      }
      setInterim(isCapturingRef.current ? interimText : "");
    };

    rec.onerror = (e) => {
      console.warn("speech error", e);
      if (e.error === "not-allowed") toast.error("Microphone permission denied.");
      micSessionActiveRef.current = false;
      setIsRecording(false);
      setIsCapturing(false);
    };

    rec.onend = () => {
      setInterim("");
      if (!micSessionActiveRef.current) {
        setIsRecording(false);
        setIsCapturing(false);
        return;
      }
      setIsRecording(true);
      setIsCapturing(false);
      setTimeout(() => {
        if (!micSessionActiveRef.current) return;
        try {
          recognitionRef.current?.start();
        } catch (e) {
          console.warn("recognition restart", e);
        }
      }, 150);
    };

    try {
      rec.start();
      micSessionActiveRef.current = true;
      if (showToast) {
        toast.message("Listening", {
          description: "Dictate vitals. Say 'done' when finished.",
        });
      }
      return true;
    } catch (e) {
      console.warn("start error", e);
      micSessionActiveRef.current = false;
      setIsRecording(false);
      setIsCapturing(false);
      return false;
    }
  };

  const startRecording = () =>
    ensureRecordingAndCapture({ clearTranscript: false, showToast: true });

  const stopRecording = async () => {
    micSessionActiveRef.current = false;
    const rec = recognitionRef.current;
    if (rec) {
      try { rec.stop(); } catch (_) { /* noop */ }
    }
    setIsRecording(false);
    setIsCapturing(false);
    setInterim("");
  };

  // ---------------- Extraction ----------------
  const extract = async (override) => {
    const text = (override ?? transcript).trim();
    if (!text) {
      toast.error("Transcript is empty.");
      return;
    }
    setExtracting(true);
    try {
      const { data } = await axios.post(`${API}/vitals/extract`, { transcript: text });
      const v = data?.vitals || {};
      const filled = new Set();
      const next = { ...form };
      Object.keys(EMPTY_FORM).forEach((k) => {
        const val = v[k];
        if (val !== null && val !== undefined && val !== "") {
          next[k] = String(val);
          filled.add(k);
        }
      });
      setForm(next);
      setAutoFilled(filled);
      setInsights(data?.insights || []);
      setExtractSource(data?.source || null);
      const filledDesc = `${filled.size} field${filled.size === 1 ? "" : "s"} auto-filled`;
      toast.success(
        `Vitals extracted via ${data?.source === "llm" ? "AI" : "pattern matching"}`,
        {
          description: micSessionActiveRef.current
            ? `${filledDesc}. Say "start" for the next patient.`
            : filledDesc,
        }
      );
    } catch (e) {
      console.error(e);
      toast.error("Failed to extract vitals.", { description: e?.response?.data?.detail || e.message });
    } finally {
      setExtracting(false);
    }
  };

  // ---------------- Form ----------------
  const updateField = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setAutoFilled((s) => {
      if (!s.has(k)) return s;
      const n = new Set(s);
      n.delete(k);
      return n;
    });
  };

  const clearAll = () => {
    setForm(EMPTY_FORM);
    setInsights([]);
    setAutoFilled(new Set());
    setTranscript("");
    setInterim("");
    setExtractSource(null);
    setActiveRecordId(null);
  };

  const saveRecord = async () => {
    if (
      !form.patientName &&
      !form.bloodPressure &&
      !form.pulse &&
      !form.temperature &&
      !form.heightFeet &&
      !form.heightInches &&
      !form.weightLbs
    ) {
      toast.error("Add at least a patient name or one vital before saving.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        patientName: form.patientName || null,
        age: form.age ? parseInt(form.age, 10) : null,
        gender: form.gender || null,
        heightFeet: form.heightFeet ? parseInt(form.heightFeet, 10) : null,
        heightInches: form.heightInches !== "" ? parseInt(form.heightInches, 10) : null,
        weightLbs: form.weightLbs ? parseFloat(form.weightLbs) : null,
        temperature: form.temperature ? parseFloat(form.temperature) : null,
        bloodPressure: form.bloodPressure || null,
        pulse: form.pulse ? parseInt(form.pulse, 10) : null,
        respiratoryRate: form.respiratoryRate ? parseInt(form.respiratoryRate, 10) : null,
        spo2: form.spo2 ? parseInt(form.spo2, 10) : null,
        notes: form.notes || null,
        transcript: transcript || null,
        insights,
      };
      const { data } = await axios.post(`${API}/records`, payload);
      const savedName = data?.patientName || data?.id;
      clearAll();
      fetchRecords();
      toast.success("Record saved", {
        description: savedName
          ? `${savedName} — form cleared for the next patient.`
          : "Form cleared for the next patient.",
      });
    } catch (e) {
      console.error(e);
      toast.error("Failed to save record");
    } finally {
      setSaving(false);
    }
  };

  const selectRecord = (r) => {
    setForm({
      patientName: r.patientName || "",
      age: r.age ?? "",
      gender: r.gender || "",
      heightFeet: r.heightFeet ?? "",
      heightInches: r.heightInches ?? "",
      weightLbs: r.weightLbs ?? "",
      temperature: r.temperature ?? "",
      bloodPressure: r.bloodPressure || "",
      pulse: r.pulse ?? "",
      spo2: r.spo2 ?? "",
      respiratoryRate: r.respiratoryRate ?? "",
      notes: r.notes || "",
    });
    setInsights(r.insights || []);
    setAutoFilled(new Set());
    setTranscript(r.transcript || "");
    setActiveRecordId(r.id);
  };

  const deleteRecord = async (id) => {
    try {
      await axios.delete(`${API}/records/${id}`);
      toast.success("Record deleted");
      if (activeRecordId === id) clearAll();
      fetchRecords();
    } catch (e) {
      toast.error("Delete failed");
    }
  };

  const runDemo = () => {
    setTranscript(DEMO_TRANSCRIPT);
    setInterim("");
    setTimeout(() => extract(DEMO_TRANSCRIPT), 100);
  };

  // ---------------- Voice Command Dispatch ----------------
  // Re-bind on every render so the latest functions are used by the
  // speech-recognition closure. Only 4 commands are supported.
  voiceCommandRef.current = (action) => {
    switch (action) {
      case "start": {
        if (!isRecordingRef.current) {
          ensureRecordingAndCapture({ clearTranscript: true, showToast: false }).then((ok) => {
            if (ok) {
              toast.success("Start", { description: "Mic on — dictate the vitals." });
            }
          });
          return;
        }
        toast.success("Start", { description: "Recording — dictate the vitals." });
        setTranscript("");
        setInterim("");
        setIsCapturing(true);
        break;
      }
      case "done": {
        toast.success("Done", { description: "Extracting vitals from speech…" });
        setIsCapturing(false);
        setInterim("");
        setTranscript((current) => {
          setTimeout(() => extract(current), 60);
          return current;
        });
        break;
      }
      case "stop": {
        toast.message("Stop", { description: "Microphone turned off." });
        micSessionActiveRef.current = false;
        const rec = recognitionRef.current;
        if (rec) { try { rec.stop(); } catch (_) { /* noop */ } }
        setIsRecording(false);
        setIsCapturing(false);
        setInterim("");
        break;
      }
      case "reset": {
        toast.message("Reset", { description: "Form and transcript cleared." });
        clearAll();
        setIsCapturing(false);
        break;
      }
      default:
        break;
    }
  };

  return (
    <div className="App min-h-screen">
      <Toaster position="top-right" theme="light" richColors />

      {/* Header */}
      <header className="border-b border-[#1E3932]/10 bg-white" data-testid="app-header">
        <div className="max-w-[1440px] mx-auto px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#1E3932] flex items-center justify-center">
              <Stethoscope className="w-5 h-5 text-white" strokeWidth={1.6} />
            </div>
            <div>
              <div className="font-display text-xl font-bold tracking-tight text-[#1E3932] leading-none">
                VitalVoice <span className="text-[#C05A44]">AI</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.3em] text-[#8A8A8A] mt-1">
                Voice-First Clinical Intake · POC
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <MicStatusBadge state={micPermission} supported={supported} isRecording={isRecording} />
            <span className="hidden md:inline-flex items-center gap-2 font-data text-[11px] uppercase tracking-wider text-[#5C5C5C] px-3 py-1.5 bg-[#F2F0EA] border border-[#1E3932]/10">
              <Activity className="w-3 h-3 text-[#8A9A86]" />
              {extractSource === "llm" ? "AI Engine · Online" : extractSource === "regex" ? "Pattern Engine" : "Engine Standby"}
            </span>
            <button
              onClick={runDemo}
              data-testid="run-demo-button"
              className="inline-flex items-center gap-2 bg-[#C05A44] hover:bg-[#a64a37] text-white px-4 py-2 font-medium text-sm tracking-wide transition-all"
            >
              <Wand2 className="w-4 h-4" />
              Run Demo
            </button>
          </div>
        </div>
      </header>

      {/* Hero strip */}
      <section className="bg-[#FAF9F6] vv-grain border-b border-[#1E3932]/10" data-testid="hero">
        <div className="max-w-[1440px] mx-auto px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
          <div className="md:col-span-2">
            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="font-display text-4xl sm:text-5xl font-black tracking-tighter text-[#1E3932] leading-[1.02]"
            >
              Doctor speaks. <br />
              <span className="text-[#C05A44]">AI fills the chart.</span>
            </motion.h1>
            <p className="mt-4 text-[#5C5C5C] max-w-xl leading-relaxed">
              A voice-first patient intake demo. Speak vitals naturally — height, weight, temperature, BP, pulse, SpO₂, respiratory rate — and watch the form populate itself with clinical insights flagged in real time.
            </p>
          </div>
          <div className="md:justify-self-end">
            <div className="bg-white border border-[#1E3932]/10 p-5 max-w-sm">
              <div className="text-[10px] uppercase tracking-[0.28em] text-[#5C5C5C] font-semibold mb-2 flex items-center gap-2">
                <Sparkles className="w-3 h-3 text-[#C05A44]" />
                Try Saying
              </div>
              <p className="font-data text-sm text-[#1A1A1A] leading-relaxed">
                "Patient John Doe, age 54, male. Height 5 feet 10, weight 180 pounds. Temperature 101 fever. Blood pressure 140 by 90. Pulse 96. Oxygen 94 percent. Respiratory rate 22."
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main grid */}
      <main className="max-w-[1440px] mx-auto px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-px bg-[#1E3932]/10">
          {/* Center workspace */}
          <div className="bg-white">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-[#1E3932]/10">
              {/* Recorder + transcript */}
              <div className="bg-white p-7 lg:p-8 flex flex-col gap-7">
                <VoiceRecorder
                  isRecording={isRecording}
                  isCapturing={isCapturing}
                  onStart={startRecording}
                  onStop={stopRecording}
                />
                <VoiceCommandHints isRecording={isRecording} isCapturing={isCapturing} />
                {!supported && <MicDisabledBanner />}
                <TranscriptBox transcript={transcript} interim={interim} onChange={setTranscript} />

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => extract()}
                    disabled={extracting || !transcript.trim()}
                    data-testid="extract-button"
                    className="inline-flex items-center gap-2 bg-[#1E3932] hover:bg-[#162a25] disabled:opacity-50 text-white px-5 py-2.5 font-medium tracking-wide text-sm transition-all"
                  >
                    <Sparkles className="w-4 h-4" />
                    {extracting ? "Extracting…" : "Extract Vitals"}
                  </button>
                  <button
                    onClick={() => { setTranscript(""); setInterim(""); }}
                    data-testid="clear-transcript-button"
                    className="inline-flex items-center gap-2 bg-transparent hover:bg-[#F2F0EA] text-[#1E3932] px-5 py-2.5 font-medium text-sm tracking-wide border border-[#1E3932]/20"
                  >
                    Clear Transcript
                  </button>
                </div>
              </div>

              {/* Vital form */}
              <div className="bg-white p-7 lg:p-8">
                <VitalForm
                  values={form}
                  onChange={updateField}
                  autoFilled={autoFilled}
                  insights={insights}
                  onSave={saveRecord}
                  onClear={clearAll}
                  saving={saving}
                />
              </div>
            </div>
          </div>

          {/* Right sidebar — history */}
          <aside className="bg-white p-6 lg:p-7">
            <PatientHistory
              records={records}
              onSelect={selectRecord}
              onDelete={deleteRecord}
              activeId={activeRecordId}
            />
          </aside>
        </div>

        <footer className="mt-10 text-center font-data text-[11px] uppercase tracking-[0.3em] text-[#8A8A8A]">
          VitalVoice AI · Proof of Concept · {extractSource === "llm" ? "AI extraction" : "Pattern extraction"}
        </footer>
      </main>
    </div>
  );
}

// ---------------- Mic Status Badge ----------------
function MicStatusBadge({ state, supported, isRecording }) {
  let label, dotCls, Icon, title;
  if (!supported) {
    label = "Mic unsupported";
    dotCls = "bg-[#8A8A8A]";
    Icon = MicOff;
    title = "Web Speech API not available in this browser.";
  } else if (isRecording) {
    label = "Listening";
    dotCls = "bg-[#C05A44] animate-pulse";
    Icon = Radio;
    title = "Microphone is active.";
  } else if (state === "granted") {
    label = "Mic ready";
    dotCls = "bg-[#8A9A86]";
    Icon = Mic;
    title = "Microphone permission granted.";
  } else if (state === "denied") {
    label = "Mic blocked";
    dotCls = "bg-[#C05A44]";
    Icon = MicOff;
    title = "Microphone permission denied. Enable in browser site settings.";
  } else if (state === "prompt") {
    label = "Mic · tap to allow";
    dotCls = "bg-[#E8A365]";
    Icon = Mic;
    title = "Click the record button to grant microphone access.";
  } else {
    label = "Mic · ready";
    dotCls = "bg-[#8A8A8A]";
    Icon = Mic;
    title = "Microphone status unknown until first use.";
  }

  return (
    <span
      className="hidden sm:inline-flex items-center gap-2 font-data text-[11px] uppercase tracking-wider text-[#5C5C5C] px-3 py-1.5 bg-white border border-[#1E3932]/10"
      data-testid="mic-status-badge"
      title={title}
    >
      <span className={`inline-block w-2 h-2 rounded-full ${dotCls}`} />
      <Icon className="w-3 h-3 text-[#1E3932]" strokeWidth={1.8} />
      {label}
    </span>
  );
}

// ---------------- Voice Command Hints ----------------
function VoiceCommandHints({ isRecording, isCapturing }) {
  const status = !isRecording
    ? "idle"
    : isCapturing
    ? "capturing"
    : "standby";
  return (
    <div
      className={`p-4 border-l-2 transition-colors ${
        status === "capturing"
          ? "bg-[#C05A44]/5 border-[#C05A44]"
          : status === "standby"
          ? "bg-[#8A9A86]/8 border-[#8A9A86]"
          : "bg-[#F2F0EA] border-[#1E3932]/30"
      }`}
      data-testid="voice-command-hints"
    >
      <div className="text-[10px] uppercase tracking-[0.28em] text-[#5C5C5C] font-semibold mb-2 flex items-center gap-2">
        <Sparkles className="w-3 h-3 text-[#C05A44]" />
        Voice Commands
        {status === "capturing" && (
          <span className="text-[#C05A44] normal-case tracking-normal font-data" data-testid="capture-state">
            · capturing vitals
          </span>
        )}
        {status === "standby" && (
          <span className="text-[#5A6B59] normal-case tracking-normal font-data" data-testid="capture-state">
            · form ready — say "start" for next patient
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-data text-[11px] text-[#1A1A1A]" data-testid="voice-command-list">
        <div><span className="text-[#8A9A86]">say</span> <b>"start"</b> — turn on mic and begin recording</div>
        <div><span className="text-[#8A9A86]">say</span> <b>"done"</b> — extract & fill form</div>
        <div><span className="text-[#8A9A86]">say</span> <b>"stop"</b> — stop recording</div>
        <div><span className="text-[#8A9A86]">say</span> <b>"reset"</b> — reset all</div>
      </div>
    </div>
  );
}
