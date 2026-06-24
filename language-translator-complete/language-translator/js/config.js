/* ====================================================================
   CONFIG & STATE
   Global configuration constants and shared mutable application state.
   Other modules read/write AppState directly (simple pub-less pattern,
   fine at this app's size — see README for notes on scaling this up).
   ==================================================================== */

const CONFIG = {
    PARTICLE_COUNT: window.innerWidth < 768 ? 15 : 30,
    WORDS_PER_MINUTE: 200,
    BURST_DURATION: 700,
    DEBOUNCE_LATENCY: 600,
    HISTORY_DEBOUNCE: 800,
    TEXT_STREAM_DELAY: 18,
    MAX_HISTORY_NODES: 40,
    MAX_INPUT_LIMIT: 4000,
    // NOTE: this is an unofficial, undocumented Google endpoint used for
    // demo purposes only. It has no uptime/rate-limit guarantee and no
    // API key. For production use, swap this for a proper provider
    // (Google Cloud Translation API, DeepL, or LibreTranslate) behind a
    // small backend proxy so credentials are never exposed client-side.
    API_ENDPOINT: "https://translate.googleapis.com/translate_a/single",
    WAVEFORM_BARS: 20
};

const AppState = {
    src: 'en',
    tgt: 'es',
    outputTone: 'business',
    history: [],
    abortController: null,
    recognition: null,
    listening: false,
    isTranslating: false,
    isSpeaking: false,
    isRestoring: false,
    animationFrameId: null,
    streamTimeoutId: null,
    debounceTimer: null,
    historyTimer: null,
    ocrWorker: null,
    isTabActive: true,
    prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    lastRequestId: 0,
    cachedVoices: [],
    ocrLoading: false,
    autoTranslate: true,
    toastTimeout: null
};

const LANGUAGES = [
    { code: "en", name: "English", flag: "🇬🇧" },
    { code: "es", name: "Spanish", flag: "🇪🇸" },
    { code: "fr", name: "French", flag: "🇫🇷" },
    { code: "de", name: "German", flag: "🇩🇪" },
    { code: "it", name: "Italian", flag: "🇮🇹" },
    { code: "pt", name: "Portuguese", flag: "🇧🇷" },
    { code: "ru", name: "Russian", flag: "🇷🇺" },
    { code: "zh-CN", name: "Chinese (Simplified)", flag: "🇨🇳" },
    { code: "ja", name: "Japanese", flag: "🇯🇵" },
    { code: "ko", name: "Korean", flag: "🇰🇷" },
    { code: "ar", name: "Arabic", flag: "🇸🇦" },
    { code: "hi", name: "Hindi", flag: "🇮🇳" },
    { code: "auto", name: "Auto Detect", flag: "🌐" }
];

// BCP-47 locale tags for speech recognition / synthesis.
const BCP47_MAP = {
    en: 'en-US',
    es: 'es-ES',
    fr: 'fr-FR',
    de: 'de-DE',
    it: 'it-IT',
    pt: 'pt-BR',
    ru: 'ru-RU',
    'zh-CN': 'zh-CN',
    ja: 'ja-JP',
    ko: 'ko-KR',
    ar: 'ar-SA',
    hi: 'hi-IN'
};

// Maps our language codes to Tesseract.js OCR language packs.
// Used to load the correct OCR model based on the selected source
// language, instead of always assuming English (see ocr.js).
const TESSERACT_LANG_MAP = {
    en: 'eng',
    es: 'spa',
    fr: 'fra',
    de: 'deu',
    it: 'ita',
    pt: 'por',
    ru: 'rus',
    'zh-CN': 'chi_sim',
    ja: 'jpn',
    ko: 'kor',
    ar: 'ara',
    hi: 'hin'
};
