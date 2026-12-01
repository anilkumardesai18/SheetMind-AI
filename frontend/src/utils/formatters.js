export function isCurrencyMetric(metricName) {
  const m = String(metricName || "").toLowerCase();
  if (/(qty|quantity|count|units|items|stock|nos|pcs)/.test(m)) {
    return false;
  }
  return true;
}

export function formatMetricValue(val, metricName, decimals = 2) {
  const num = Number(val) || 0;
  const formatted = num.toLocaleString("en-IN", { maximumFractionDigits: decimals });
  return isCurrencyMetric(metricName) ? `₹${formatted}` : formatted;
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

const FEMALE_VOICE_HINTS = [
  "neerja",
  "heera",
  "kalpana",
  "raveena",
  "aditi",
  "lekha",
  "samantha",
  "zira",
  "victoria",
  "karen",
  "tessa",
  "aria",
  "jenny",
  "female",
  "woman",
  "google ಕನ್ನಡ",
  "google uk english female",
  "google हिन्दी",
];

const MALE_VOICE_HINTS = ["male", "rishi", "prabhat", "david", "mark", "daniel", "george", "alex"];

function selectPreferredFemaleVoice(targetLang) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const langPrefix = targetLang.split("-")[0].toLowerCase();
  const matchingLang = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const pool = matchingLang.length > 0 ? matchingLang : voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const candidates = pool.length > 0 ? pool : voices;

  const scoreVoice = (v) => {
    const name = `${v.name} ${v.voiceURI}`.toLowerCase();
    let score = 0;
    if (v.lang.toLowerCase() === targetLang.toLowerCase()) score += 20;
    if (FEMALE_VOICE_HINTS.some((h) => name.includes(h))) score += 50;
    if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 25;
    if (name.includes("google")) score += 15;
    if (MALE_VOICE_HINTS.some((h) => name.includes(h))) score -= 60;
    return score;
  };

  return [...candidates].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
}

export function speakText(text, { langHint, onEnd, onError } = {}) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (onError) onError("Voice playback is not supported in this browser.");
    return false;
  }
  window.speechSynthesis.cancel();
  const hasKannada = /[\u0C80-\u0CFF]/.test(text);
  const targetLang = langHint || (hasKannada ? "kn-IN" : "en-IN");

  const runSpeak = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLang;
    const preferred = selectPreferredFemaleVoice(targetLang);
    if (preferred) utterance.voice = preferred;
    utterance.pitch = 1.04;
    utterance.rate = 0.96;
    utterance.onend = () => onEnd && onEnd();
    utterance.onerror = () => onEnd && onEnd();
    window.speechSynthesis.speak(utterance);
  };

  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      runSpeak();
    };
  } else {
    runSpeak();
  }
  return true;
}
