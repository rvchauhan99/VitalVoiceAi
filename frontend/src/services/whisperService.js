/** Optional local Whisper transcription via backend /api/transcribe */

import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export const isWhisperConfigured = () =>
  process.env.REACT_APP_WHISPER_ENABLED === "true";

export async function fetchWhisperStatus() {
  try {
    const { data } = await axios.get(`${API}/transcribe/status`);
    return { enabled: Boolean(data?.enabled), model: data?.model || null };
  } catch {
    return { enabled: false, model: null };
  }
}

export async function transcribeAudioBlob(blob, filename = "recording.webm") {
  const form = new FormData();
  form.append("file", blob, filename);
  const { data } = await axios.post(`${API}/transcribe`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data?.transcript || "";
}

/** MediaRecorder helper for Whisper mode */
export function createAudioRecorder() {
  let mediaRecorder = null;
  let chunks = [];

  return {
    async start() {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      mediaRecorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mediaRecorder.start(250);
      return stream;
    },
    async stop() {
      return new Promise((resolve, reject) => {
        if (!mediaRecorder) {
          reject(new Error("Recorder not started"));
          return;
        }
        const stream = mediaRecorder.stream;
        mediaRecorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mediaRecorder.mimeType || "audio/webm" });
          resolve(blob);
        };
        mediaRecorder.stop();
      });
    },
  };
}

function getSupportedMimeType() {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/wav"];
  for (const t of types) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) {
      return t;
    }
  }
  return "";
}
