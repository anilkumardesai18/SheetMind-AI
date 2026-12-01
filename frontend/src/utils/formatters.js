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

export function normalizeSpeechText(text, langHint = "") {
  let s = String(text || "").trim();
  const isKn = String(langHint).toLowerCase().startsWith("kn") || /[\u0C80-\u0CFF]/.test(s);
  const rupeeWord = isKn ? "ರೂಪಾಯಿ " : "rupees ";
  s = s.replace(/₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)/g, (_, num) => `${num.replace(/,/g, "")} ${rupeeWord}`);
  s = s.replace(/(\d+(?:\.\d+)?)\s*kg\b/gi, "$1 K G");
  s = s.replace(/(\d+(?:\.\d+)?)\s*ml\b/gi, "$1 M L");
  s = s.replace(/(\d+(?:\.\d+)?)\s*g\b/gi, "$1 grams");
  s = s.replace(/(\d+(?:\.\d+)?)\s*pcs\b/gi, "$1 pieces");
  s = s.replace(/(\d+(?:\.\d+)?)\s*l\b/gi, "$1 liters");
  return s.replace(/\s+/g, " ").trim();
}

let _ttsApiUrl = "";
let _ttsToken = "";
let _activeAudio = null;
let _activeAudioUrl = "";
let _speechSessionId = 0;

export function setTtsConfig(apiUrl, token) {
  _ttsApiUrl = (apiUrl || "").replace(/\/+$/, "");
  _ttsToken = token || "";
}

export function stopSpeaking() {
  _speechSessionId += 1;
  if (_activeAudio) {
    try {
      _activeAudio.pause();
      _activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    _activeAudio = null;
  }
  if (_activeAudioUrl) {
    URL.revokeObjectURL(_activeAudioUrl);
    _activeAudioUrl = "";
  }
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

function speakBrowserFallback(cleanText, targetLang, sessionId, onEnd, onError) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (onError) onError("Voice playback is not supported in this browser.");
    return;
  }
  let started = false;
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    if (sessionId === _speechSessionId && onEnd) onEnd();
  };

  const runSpeak = () => {
    if (started || sessionId !== _speechSessionId) return;
    started = true;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = targetLang;
    const preferred = selectPreferredFemaleVoice(targetLang);
    if (preferred) utterance.voice = preferred;
    utterance.pitch = 1.04;
    utterance.rate = 0.98;
    const watchdogMs = Math.min(Math.max(cleanText.length * 95, 5000), 30000);
    const watchdog = setTimeout(finish, watchdogMs);
    utterance.onend = () => {
      clearTimeout(watchdog);
      finish();
    };
    utterance.onerror = () => {
      clearTimeout(watchdog);
      finish();
    };
    window.speechSynthesis.speak(utterance);
  };

  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) {
    const voiceWaitTimer = setTimeout(runSpeak, 300);
    window.speechSynthesis.onvoiceschanged = () => {
      clearTimeout(voiceWaitTimer);
      window.speechSynthesis.onvoiceschanged = null;
      runSpeak();
    };
  } else {
    runSpeak();
  }
}

export function speakText(text, { langHint, preferBrowser = false, onEnd, onError } = {}) {
  stopSpeaking();
  const sessionId = _speechSessionId;
  const hasKannada = /[\u0C80-\u0CFF]/.test(text);
  const targetLang = langHint || (hasKannada ? "kn-IN" : "en-IN");
  const cleanText = normalizeSpeechText(text, targetLang);

  if (!preferBrowser && _ttsApiUrl && _ttsToken) {
    const langCode = targetLang.toLowerCase().startsWith("kn") ? "kn" : "en";
    const controller = new AbortController();
    const ttsTimer = setTimeout(() => controller.abort(), 3000);
    fetch(`${_ttsApiUrl}/tts`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${_ttsToken}`,
      },
      body: JSON.stringify({
        text: cleanText,
        language: langCode,
        voice_name: "Leda",
      }),
    })
      .then((res) => {
        clearTimeout(ttsTimer);
        if (!res.ok) throw new Error("Gemini TTS unavailable");
        return res.blob();
      })
      .then((blob) => {
        if (sessionId !== _speechSessionId) return;
        const url = URL.createObjectURL(blob);
        _activeAudioUrl = url;
        const audio = new Audio(url);
        _activeAudio = audio;
        audio.onended = () => {
          if (sessionId === _speechSessionId) {
            stopSpeaking();
            if (onEnd) onEnd();
          }
        };
        audio.onerror = () => {
          if (sessionId === _speechSessionId) {
            stopSpeaking();
            speakBrowserFallback(cleanText, targetLang, sessionId, onEnd, onError);
          }
        };
        audio.play().catch(() => {
          if (sessionId === _speechSessionId) {
            stopSpeaking();
            speakBrowserFallback(cleanText, targetLang, sessionId, onEnd, onError);
          }
        });
      })
      .catch(() => {
        if (sessionId === _speechSessionId) {
          speakBrowserFallback(cleanText, targetLang, sessionId, onEnd, onError);
        }
      });
    return true;
  }

  speakBrowserFallback(cleanText, targetLang, sessionId, onEnd, onError);
  return true;
}
