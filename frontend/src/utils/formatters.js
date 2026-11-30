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

export function speakText(text, { langHint, onEnd, onError } = {}) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (onError) onError("Voice playback is not supported in this browser.");
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const hasKannada = /[\u0C80-\u0CFF]/.test(text);
  utterance.lang = langHint || (hasKannada ? "kn-IN" : "en-IN");
  utterance.rate = 0.96;
  utterance.onend = () => onEnd && onEnd();
  utterance.onerror = () => onEnd && onEnd();
  window.speechSynthesis.speak(utterance);
  return true;
}
