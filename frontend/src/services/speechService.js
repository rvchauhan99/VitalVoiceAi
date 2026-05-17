// Lightweight wrapper around the Web Speech API for continuous transcription.
export function getSpeechRecognition() {
  if (typeof window === "undefined") return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const recognition = new SR();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";
  return recognition;
}

export const isSpeechSupported = () => {
  if (typeof window === "undefined") return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
};

/**
 * Explicitly request microphone access via getUserMedia so the browser's
 * native permission popup always fires. Returns:
 *   { ok: true }                — permission granted (or already granted)
 *   { ok: false, reason: "denied" | "unsupported" | "error", error }
 *
 * We immediately release the stream — the Web Speech API will open its own
 * audio pipeline. We only used getUserMedia to surface the permission prompt.
 */
export async function requestMicrophonePermission() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return { ok: false, reason: "unsupported" };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Release immediately — Web Speech API will manage its own audio stream.
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch (err) {
    const name = err?.name || "";
    if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") {
      return { ok: false, reason: "denied", error: err };
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return { ok: false, reason: "no-device", error: err };
    }
    return { ok: false, reason: "error", error: err };
  }
}

/**
 * Check current permission state without prompting, when supported.
 * Returns: "granted" | "denied" | "prompt" | "unknown"
 */
export async function getMicPermissionState() {
  try {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({ name: "microphone" });
    return status.state || "unknown";
  } catch {
    return "unknown";
  }
}
