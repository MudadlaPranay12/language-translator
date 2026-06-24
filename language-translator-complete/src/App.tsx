import React, { useState, useEffect, useRef } from "react";
import {
  Volume2,
  Copy,
  Check,
  ArrowLeftRight,
  Mic,
  MicOff,
  Image as ImageIcon,
  Sun,
  Moon,
  Globe,
  RefreshCw,
  Info,
  History,
  X,
  Search,
  CheckCircle,
  AlertTriangle
} from "lucide-react";
import { LANGUAGES, BCP47_MAP } from "./languages";
import { ApiService } from "./services/api";

interface HistoryItem {
  src: string;
  tgt: string;
  input: string;
  output: string;
  timestamp: number;
}

export default function App() {
  const [activeTheme, setActiveTheme] = useState<"jarvis" | "cyberpunk" | "space" | "neon" | "minimal">("jarvis");
  
  // Single-user states
  const [srcLang, setSrcLang] = useState<string>("en");
  const [tgtLang, setTgtLang] = useState<string>("es");
  const [sourceText, setSourceText] = useState<string>("");
  const [translatedText, setTranslatedText] = useState<string>("");
  const [detectedSrcName, setDetectedSrcName] = useState<string>("");
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [playbackVoice, setPlaybackVoice] = useState<string>("Puck");
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [inputTone, setInputTone] = useState<string>("none");
  const [outputTone, setOutputTone] = useState<string>("business");
  
  // Dropdown search inputs
  const [searchQuery, setSearchQuery] = useState<string>("");
  
  // Translation History
  const [historyList, setHistoryList] = useState<HistoryItem[]>(() => {
    try {
      const stored = localStorage.getItem("vibraniumHistory");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [showHistory, setShowHistory] = useState<boolean>(false);

  // Conversation mode states
  const [isConvMode, setIsConvMode] = useState<boolean>(false);
  const [convSrc, setConvSrc] = useState<string>("en");
  const [convTgt, setConvTgt] = useState<string>("hi");
  const [convUser1, setConvUser1] = useState<string>("");
  const [convUser1Trans, setConvUser1Trans] = useState<string>("");
  const [convUser2, setConvUser2] = useState<string>("");
  const [convUser2Trans, setConvUser2Trans] = useState<string>("");

  // Toast Notification System
  const [toastMessage, setToastMessage] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [isDiagnosticOpen, setIsDiagnosticOpen] = useState<boolean>(true); // Open by default for incredible sci-fi telemetry presence!
  const [systemVoices, setSystemVoices] = useState<any[]>([]);
  const [voiceDiagSearch, setVoiceDiagSearch] = useState<string>("");

  // UI elements & status
  const [copied, setCopied] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [dropdownActive, setDropdownActive] = useState<"src" | "tgt" | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [listeningTarget, setListeningTarget] = useState<"main" | "user1" | "user2" | null>(null);
  const [availableVoiceLocales, setAvailableVoiceLocales] = useState<string[]>([]);
  const [isOcrProcessing, setIsOcrProcessing] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  
  // Web Speech visualizer references
  const [vocalFrequencies, setVocalFrequencies] = useState<number[]>([20, 20, 20, 20, 20]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const googleAudioRef = useRef<HTMLAudioElement | null>(null);

  // Stats calculation
  const wordCount = sourceText ? sourceText.split(/\s+/).filter(Boolean).length : 0;
  const charCount = sourceText ? sourceText.length : 0;
  const readTimeSeconds = Math.ceil((wordCount / 200) * 60);

  // Background Particles Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync Themes with document styles
  useEffect(() => {
    const themes = {
      jarvis: { "--vibranium-blue": "#00d2ff", "--shield-red": "#ff0055", "--deep-space": "#030712" },
      cyberpunk: { "--vibranium-blue": "#ff00ff", "--shield-red": "#00ff00", "--deep-space": "#0a0010" },
      space: { "--vibranium-blue": "#ffffff", "--shield-red": "#4488ff", "--deep-space": "#000011" },
      neon: { "--vibranium-blue": "#00ff88", "--shield-red": "#ffaa00", "--deep-space": "#001a00" },
      minimal: { "--vibranium-blue": "#888888", "--shield-red": "#444444", "--deep-space": "#111111" }
    };
    const colors = themes[activeTheme];
    for (const [key, value] of Object.entries(colors)) {
      document.documentElement.style.setProperty(key, value as string);
    }
  }, [activeTheme]);

  // Keep dark mode active always
  useEffect(() => {
    document.body.classList.remove("light-mode");
  }, []);

  // Pre-warm Speech Synthesis voice engine and track supported local languages
  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      const updateVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        setSystemVoices(voices);
        const locales = Array.from(new Set(voices.map(v => {
          const raw = v.lang.split("-")[0].split("_")[0];
          return raw ? raw.toLowerCase() : "";
        }).filter(Boolean)));
        setAvailableVoiceLocales(locales);
      };
      
      // Initial trigger
      updateVoices();
      
      // Delay-driven fallback trigger since Chrome sometimes loads voices asynchronously without notice
      const timeoutId = setTimeout(updateVoices, 500);

      window.speechSynthesis.addEventListener("voiceschanged", updateVoices);
      return () => {
        clearTimeout(timeoutId);
        window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
      };
    }
  }, []);

  // Sync translation history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("vibraniumHistory", JSON.stringify(historyList));
    } catch (e) {
      console.error("Failed to write to localStorage history:", e);
    }
  }, [historyList]);

  // Log to sci-fi telemetry console
  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [`[${timestamp}] ${msg}`, ...prev].slice(0, 30));
  };

  // Seed default telemetry on startup
  useEffect(() => {
    const hasVoices = typeof window !== "undefined" && window.speechSynthesis;
    const initialLogs = [
      `SYSTEM STATUS: v4.12 Online. Neural encryption level: SECURE.`,
      `INTEGRITY: Diagnostic matrix scanning audio and speech nodes...`,
      hasVoices 
        ? `SPEECH CAPABILITY: Native SpeechSynthesis engine discovered. Online.` 
        : `SPEECH CAPABILITY: Synthesis engine missing context parameters.`,
      `HARDWARE: Soundcard interface established (Simulation wave synchronized).`,
      `READY: Provide source input or initiate vocal receiver array.`
    ];
    // Seed them with staggered virtual timestamps
    setLogs(initialLogs.map((logStr, idx) => {
      const d = new Date();
      // subtract some seconds to look organic
      d.setSeconds(d.getSeconds() - (initialLogs.length - idx) * 3);
      return `[${d.toLocaleTimeString()}] ${logStr}`;
    }));
  }, []);

  // Toast trigger helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    addLog(`HUD: ${msg.toUpperCase()}`);
    setTimeout(() => {
      setToastMessage("");
    }, 3000);
  };

  // Particles animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let prtcls: Array<{
      x: number;
      y: number;
      r: number;
      speedX: number;
      speedY: number;
      opacity: number;
      pulse: number;
    }> = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    // Initial creation
    for (let i = 0; i < 70; i++) {
      prtcls.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2.2 + 0.8,
        speedX: (Math.random() - 0.5) * 0.3,
        speedY: -(Math.random() * 0.5 + 0.1),
        opacity: Math.random() * 0.5 + 0.2,
        pulse: Math.random() * Math.PI * 2
      });
    }

    let animationId: number;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const blueColor = getComputedStyle(document.documentElement).getPropertyValue("--vibranium-blue").trim() || "#00d2ff";

      prtcls.forEach(p => {
        p.x += p.speedX;
        p.y += p.speedY;
        p.pulse += 0.015;

        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        if (p.x < -10) p.x = canvas.width + 10;
        if (p.x > canvas.width + 10) p.x = -10;

        const currentOpacity = p.opacity + Math.sin(p.pulse) * 0.15;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = blueColor;
        ctx.globalAlpha = Math.max(0.1, Math.min(1, currentOpacity));
        ctx.fill();

        if (p.r > 1.8) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2);
          ctx.fillStyle = blueColor;
          ctx.globalAlpha = Math.max(0.01, Math.min(0.2, currentOpacity * 0.25));
          ctx.fill();
        }
        ctx.globalAlpha = 1.0;
      });

      animationId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationId);
    };
  }, [activeTheme]);

  // Debounced translate implementation with cancellation logic
  useEffect(() => {
    if (!sourceText.trim()) {
      setTranslatedText("");
      setDetectedSrcName("");
      setAlternatives([]);
      return;
    }
    const timer = setTimeout(() => {
      triggerMainTranslation();
    }, 700);
    return () => clearTimeout(timer);
  }, [sourceText, srcLang, tgtLang, inputTone]);

  const triggerMainTranslation = async () => {
    if (!sourceText.trim()) return;

    // Discard any previous running translations
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    setIsTranslating(true);
    try {
      const srcName = LANGUAGES.find(l => l.code === srcLang)?.name || "Auto-Detect";
      const tgtName = LANGUAGES.find(l => l.code === tgtLang)?.name || "English";

      const res = await ApiService.translate({
        text: sourceText,
        src: srcLang,
        tgt: tgtLang,
        srcName,
        tgtName
      }, abortControllerRef.current.signal);

      if (res.success && res.data) {
        const translatedParts = res.data.translatedText;
        setTranslatedText(translatedParts);
        
        if (res.data.detectedLanguage) {
          setDetectedSrcName(res.data.detectedLanguage);
        } else {
          setDetectedSrcName("");
        }

        const logMsg = `[METRIC] ${res.model} translated [${srcLang.toUpperCase()} → ${tgtLang.toUpperCase()}] in ${res.latencyMs}ms.`;
        addLog(logMsg);
        addLog(`TRANSLATED: "${sourceText.substring(0, 30)}${sourceText.length > 30 ? '...' : ''}" ➔ "${translatedParts.substring(0, 30)}${translatedParts.length > 30 ? '...' : ''}"`);
        
        // Alternatives
        setAlternatives(res.data.alternatives || []);

        // Add dynamically to translation history
        setHistoryList(prev => {
          const updated = [
            {
              src: srcLang,
              tgt: tgtLang,
              input: sourceText,
              output: translatedParts,
              timestamp: Date.now()
            },
            ...prev
          ];
          return updated.slice(0, 50);
        });
      } else {
        throw new Error(res.error || "Transmission packet void of text stream.");
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error(err);
        setTranslatedText(`Translation failed: ${err.message || "Please verify communication array."}`);
      }
    } finally {
      setIsTranslating(false);
    }
  };

  // Safe manual abort call
  const triggerCancelTranslation = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsTranslating(false);
      triggerToast("Translation process terminated.");
    }
  };

  // Debounced translation for Dialog Mode User 1
  useEffect(() => {
    if (!isConvMode || !convUser1.trim()) {
      setConvUser1Trans("");
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const srcName = LANGUAGES.find(l => l.code === convSrc)?.name || "User 1";
        const tgtName = LANGUAGES.find(l => l.code === convTgt)?.name || "User 2";
        const res = await ApiService.translate({
          text: convUser1,
          src: convSrc,
          tgt: convTgt,
          srcName,
          tgtName
        });
        if (res.success && res.data) {
          const trans = res.data.translatedText;
          setConvUser1Trans(trans);
          addLog(`[DIALOG USER 1 METRIC] ${res.model} calculated in ${res.latencyMs}ms`);
          addLog(`DIALOG USER 1: [${convSrc.toUpperCase()} ➔ ${convTgt.toUpperCase()}]: "${convUser1.substring(0, 20)}..." ➔ "${trans.substring(0, 20)}..."`);
        } else {
          setConvUser1Trans(res.error || "No translation found.");
        }
      } catch (err) {
        setConvUser1Trans("Connection disturbance detected.");
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [convUser1, convSrc, convTgt, isConvMode]);

  // Debounced translation for Dialog Mode User 2
  useEffect(() => {
    if (!isConvMode || !convUser2.trim()) {
      setConvUser2Trans("");
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const srcName = LANGUAGES.find(l => l.code === convTgt)?.name || "User 2";
        const tgtName = LANGUAGES.find(l => l.code === convSrc)?.name || "User 1";
        const res = await ApiService.translate({
          text: convUser2,
          src: convTgt,
          tgt: convSrc,
          srcName,
          tgtName
        });
        if (res.success && res.data) {
          const trans = res.data.translatedText;
          setConvUser2Trans(trans);
          addLog(`[DIALOG USER 2 METRIC] ${res.model} calculated in ${res.latencyMs}ms`);
          addLog(`DIALOG USER 2: [${convTgt.toUpperCase()} ➔ ${convSrc.toUpperCase()}]: "${convUser2.substring(0, 20)}..." ➔ "${trans.substring(0, 20)}..."`);
        } else {
          setConvUser2Trans(res.error || "No translation found.");
        }
      } catch (err) {
        setConvUser2Trans("Connection disturbance detected.");
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [convUser2, convSrc, convTgt, isConvMode]);

  // Swap function
  const swapLanguages = () => {
    if (srcLang === "auto") {
      setSrcLang(tgtLang);
      setTgtLang("en");
    } else {
      const prevSrc = srcLang;
      setSrcLang(tgtLang);
      setTgtLang(prevSrc);
    }
    const prevSrcText = sourceText;
    setSourceText(translatedText);
    setTranslatedText(prevSrcText);
    triggerToast("Matrix swapped!");
  };

  // Copied handler
  const handleCopy = () => {
    navigator.clipboard.writeText(translatedText);
    setCopied(true);
    triggerToast("Inverted speech written to clipboard.");
    setTimeout(() => setCopied(false), 2000);
  };

  // Substitute alternative selections
  const substituteAlternative = (altText: string) => {
    setTranslatedText(altText);
    setAlternatives(prev => prev.filter(item => item !== altText));
    triggerToast("Phrase version updated.");
  };

  // Restore history item to feed
  const handleRestoreHistory = (item: HistoryItem) => {
    setSrcLang(item.src);
    setTgtLang(item.tgt);
    setSourceText(item.input);
    setTranslatedText(item.output);
    setShowHistory(false);
    triggerToast("Archived record restored.");
  };

  // Clear translation history
  const handleClearHistory = () => {
    setHistoryList([]);
    triggerToast("History memory bank flushed.");
  };

  // Speech Recognition visualizer setup with multi-target destination routing
  const toggleListening = (target: "main" | "user1" | "user2" = "main") => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      stopAudioVisuals();
      setIsListening(false);
      setListeningTarget(null);
    } else {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRec) {
        triggerToast("Vocal scan unsupported in this secure sandbox. Try in a separate tab!");
        return;
      }
      const recog = new SpeechRec();
      recog.continuous = false;
      recog.interimResults = false;
      
      // Select source language based on target
      let targetLang = "en";
      if (target === "main") targetLang = srcLang;
      else if (target === "user1") targetLang = convSrc;
      else if (target === "user2") targetLang = convTgt;
      
      // Determine BCP-47 locale tag
      const bcp = BCP47_MAP[targetLang] || "en-US";
      recog.lang = bcp;

      recog.onstart = () => {
        setIsListening(true);
        setListeningTarget(target);
        startAudioVisuals();
        const readableTarget = target === "main" ? "source input" : target === "user1" ? "User 1" : "User 2";
        triggerToast(`Listening for ${readableTarget} [${bcp}]...`);
        addLog(`RECOG: Session opened for [${readableTarget}] in ${bcp}. Waiting for acoustic feed...`);
      };

      recog.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (target === "main") {
          setSourceText(transcript);
        } else if (target === "user1") {
          setConvUser1(transcript);
        } else if (target === "user2") {
          setConvUser2(transcript);
        }
        addLog(`RECOG SUCCESS: Heard and parsed [${bcp}] ➔ "${transcript}"`);
      };

      recog.onerror = (e: any) => {
        console.error("Speech Error:", e);
        setIsListening(false);
        setListeningTarget(null);
        stopAudioVisuals();
        
        let msg = "Microphone error: " + (e.error || "unknown");
        if (e.error === "not-allowed") {
          msg = "Microphone access blocked. Please grant permissions or open in a new tab.";
        } else if (e.error === "no-speech") {
          msg = "No voice heard. Please test your mic connection and try again.";
        } else if (e.error === "network") {
          msg = "Network error. Web Speech API requires internet access.";
        }
        triggerToast(msg);
        addLog(`RECOG FAULT: ${msg.toUpperCase()}`);
      };

      recog.onend = () => {
        addLog(`RECOG: Connection closed.`);
        setIsListening(false);
        setListeningTarget(null);
        stopAudioVisuals();
      };

      recognitionRef.current = recog;
      recog.start();
    }
  };

  const startAudioVisuals = async () => {
    // No-op fallback because we now use a 100% crash-free simulated wave visualizer that does not conflict with Speech Recognition
  };

  const stopAudioVisuals = () => {
    // No-op fallback
  };

  const [speakingText, setSpeakingText] = useState<string>("");

  // High-fidelity Speech Synthesis, client-driven for absolute zero-fault UX across all languages, fallback to SpeechSynthesis
  const speakText = async (text: string, langCode: string) => {
    if (!text.trim()) return;

    if (isSpeaking && speakingText === text) {
      // User clicked speaking text again, toggle stop!
      setIsSpeaking(false);
      setSpeakingText("");
      if (googleAudioRef.current) {
        googleAudioRef.current.pause();
        googleAudioRef.current = null;
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      triggerToast("Vocal synthesis muted.");
      addLog(`TTS: Stopped active synthesis stream manually.`);
      return;
    }

    // Stop anything currently playing
    if (googleAudioRef.current) {
      googleAudioRef.current.pause();
      googleAudioRef.current = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(true);
    setSpeakingText(text);

    // 1. Google Translate TTS public engine (Supports 100% of languages beautifully, e.g. Telugu, Hindi, Spanish)
    try {
      const gLang = langCode === "auto" ? "en" : langCode;
      addLog(`TTS STREAM: Initializing high-definition cloud voice [${gLang.toUpperCase()}]...`);
      const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=${gLang}&client=tw-ob&q=${encodeURIComponent(text)}`;
      const audio = new Audio(ttsUrl);
      audio.playbackRate = playbackSpeed;
      googleAudioRef.current = audio;

      audio.onended = () => {
        setIsSpeaking(false);
        setSpeakingText("");
        googleAudioRef.current = null;
        addLog(`TTS STREAM: Cloud voice play-through finished.`);
      };

      audio.onerror = (e) => {
        addLog(`TTS STREAM: Cloud feed blocked, initiating safe system-native voice fallback.`);
        playSpeechSynthesisFallback(text, langCode);
      };

      await audio.play();
      triggerToast(`Pronouncing translation...`);
      addLog(`TTS STREAM: Playing vocal packet. Content: "${text.substring(0, 30)}${text.length > 30 ? '...' : ''}"`);
    } catch (err) {
      addLog(`TTS STREAM: HTML5 audio play rejected, fallback initiated.`);
      playSpeechSynthesisFallback(text, langCode);
    }
  };

  const playSpeechSynthesisFallback = (text: string, langCode: string) => {
    if (!window.speechSynthesis) {
      setIsSpeaking(false);
      setSpeakingText("");
      triggerToast("Speech synthesis is not supported on this device.");
      addLog(`TTS FAULT: System Synthesis not supported in this frame runtime.`);
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const targetBCP = BCP47_MAP[langCode] || langCode;
      utterance.lang = targetBCP;
      utterance.rate = playbackSpeed;

      // Load matching system voice if available
      const voices = window.speechSynthesis.getVoices();
      const matchingVoice = voices.find(v => 
        v.lang.toLowerCase() === targetBCP.toLowerCase() || 
        v.lang.toLowerCase().replace("_", "-") === targetBCP.toLowerCase() ||
        v.lang.toLowerCase().startsWith(langCode.toLowerCase())
      );
      if (matchingVoice) {
        utterance.voice = matchingVoice;
        addLog(`TTS SYSTEM fallback: Voice model selected [${matchingVoice.name}]`);
      } else {
        addLog(`TTS SYSTEM fallback: Default system vocoder selected for lang code [${targetBCP}]`);
      }

      // Voice profiles
      if (playbackVoice === "Kore") utterance.pitch = 1.3;
      else if (playbackVoice === "Fenrir") utterance.pitch = 0.7;
      else if (playbackVoice === "Charon") utterance.pitch = 0.55;
      else utterance.pitch = 1.0;

      // Tone-specific pitch calibration
      if (outputTone === "formal") utterance.pitch *= 0.9;
      else if (outputTone === "conversational") utterance.pitch *= 1.15;

      utterance.onend = () => {
        setIsSpeaking(false);
        setSpeakingText("");
        addLog(`TTS SYSTEM fallback: Native synthesis ended.`);
      };
      utterance.onerror = (evt: any) => {
        setIsSpeaking(false);
        setSpeakingText("");
        addLog(`TTS SYSTEM ERROR: Utterance playback failed: ${evt.error || 'unknown fault'}`);
      };

      window.speechSynthesis.speak(utterance);
      triggerToast(`Device voice fallback pronouncing...`);
    } catch (e: any) {
      console.error(e);
      setIsSpeaking(false);
      setSpeakingText("");
      addLog(`TTS FAULT: ${e.message || 'Fatal synthesis initialization error'}`);
    }
  };

  // Simulated oscillator/waveform rendering to avoid lock conflicts with Speech Recognition
  useEffect(() => {
    let animId: number;
    if (isListening) {
      let step = 0;
      const animate = () => {
        step += 0.22;
        const simulated = Array.from({ length: 5 }, (_, idx) => {
          const multiplier = Math.sin(step + idx * 1.1) * 35 + 50;
          const noise = Math.random() * 20;
          return Math.max(12, Math.min(95, Math.round(multiplier + noise)));
        });
        setVocalFrequencies(simulated);
        animId = requestAnimationFrame(animate);
      };
      animate();
    } else {
      setVocalFrequencies([18, 18, 18, 18, 18]);
    }
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isListening]);

  // Vision Base64 Upload
  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsOcrProcessing(true);
    triggerToast("Triggering optic array parser...");
    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target?.result as string;
      if (!base64) {
        setIsOcrProcessing(false);
        return;
      }

      try {
        const res = await ApiService.scanOcr(base64);
        if (res.success && res.data?.text) {
          setSourceText(res.data.text);
          triggerToast("Text extracted effectively.");
          addLog(`[VISION OCR] ${res.model} parsed optic stream in ${res.latencyMs}ms with confidence ${(res.data.confidence * 100).toFixed(0)}%`);
        } else {
          triggerToast(res.error || "Optic matrix parsing returned clear.");
          addLog(`[VISION OCR ERROR] Parse returned: ${res.error || 'Empty stream'}`);
        }
      } catch (err: any) {
        console.error(err);
        triggerToast("OCR system fault.");
        addLog(`[VISION OCR EXCEPTION] Optic array parser fault: ${err.message || 'unknown'}`);
      } finally {
        setIsOcrProcessing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // List filter helper
  const filteredLanguages = LANGUAGES.filter(lang => 
    lang.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    lang.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center p-3 select-none overflow-hidden transition-colors duration-500 bg-[#030712]">
      
      {/* Background Interactive Particle Stream */}
      <canvas ref={canvasRef} className="absolute inset-0 z-0 pointer-events-none opacity-85" />

      {/* Floating telemetry HUD (Top-Left) */}
      <div id="statsPanel" className="fixed top-4 left-4 z-40 bg-[rgba(3,7,18,0.92)] border border-[var(--vibranium-blue)] rounded-lg p-3 shadow-2xl backdrop-blur-md font-mono text-[10px] uppercase tracking-wider flex flex-col gap-1.5 min-w-[170px] opacity-90 transition-all hover:opacity-100">
        <div className="flex justify-between items-center text-[var(--text-secondary)] border-b border-dashed border-[rgba(0,210,255,0.15)] pb-1 mb-1">
          <span className="font-sans font-bold flex items-center gap-1"><Info size={11} className="text-[var(--vibranium-blue)]"/> Telem-Module</span>
        </div>
        <div className="flex justify-between">
          <span>📝 Letters:</span>
          <span className="text-[var(--vibranium-blue)] font-bold">{charCount}</span>
        </div>
        <div className="flex justify-between">
          <span>📊 Words:</span>
          <span className="text-[var(--vibranium-blue)] font-bold">{wordCount}</span>
        </div>
        <div className="flex justify-between">
          <span>⏱️ Read Time:</span>
          <span className="text-[var(--vibranium-blue)] font-bold">{readTimeSeconds}s</span>
        </div>
        <div className="flex justify-between">
          <span>🎙️ Browser Voices:</span>
          <span className="text-emerald-400 font-bold">{availableVoiceLocales.length}</span>
        </div>
        <div className="flex justify-between items-center pt-1 mt-1 border-t border-dashed border-[rgba(0,210,255,0.15)]">
          <span>🌐 Network:</span>
          <span className="text-emerald-400 font-bold animate-pulse text-[9px]">● Synced</span>
        </div>
      </div>

      {/* Interactive Global Toast Alert Overlay */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 bg-[#040914] border-2 border-[var(--vibranium-blue)] text-white px-5 py-2.5 rounded-full shadow-[0_0_20px_var(--vibranium-glow)] font-mono text-xs tracking-wider flex items-center gap-2 animate-bounce">
          <div className="w-1.5 h-1.5 rounded-full bg-[var(--vibranium-blue)] animate-ping" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Control Canopy (Top-Right) */}
      <div className="fixed top-4 right-4 z-40 flex items-center gap-2 flex-wrap">
        
        {/* Core Themes Carousel */}
        <div className="flex bg-[rgba(4,9,20,0.88)] border border-[rgba(0,210,255,0.15)] rounded-full p-1 gap-1.5 backdrop-blur-md">
          {(["jarvis", "cyberpunk", "space", "neon", "minimal"] as const).map(th => (
            <button
              key={th}
              onClick={() => setActiveTheme(th)}
              className={`w-5.5 h-5.5 rounded-full transition-all duration-300 relative ${
                activeTheme === th ? "scale-115 shadow-md border-2 border-white ring-1 ring-[var(--vibranium-blue)]" : "opacity-80 hover:opacity-100"
              }`}
              style={{
                background:
                  th === "jarvis" ? "#00d2ff" :
                  th === "cyberpunk" ? "#ff00ff" :
                  th === "space" ? "#ffffff" :
                  th === "neon" ? "#00ff88" : "#888888"
              }}
              title={`Style Preset: ${th}`}
            />
          ))}
        </div>

        {/* Translation History Matrix */}
        <div className="relative">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`w-9 h-9 flex items-center justify-center rounded-full transition-all shadow-xl backdrop-blur-md active:scale-95 ${
              showHistory 
                ? "bg-[var(--shield-red)] text-white" 
                : "bg-[rgba(4,9,20,0.85)] border border-[rgba(0,210,255,0.15)] text-[var(--vibranium-blue)] hover:border-[var(--vibranium-blue)]"
            }`}
            title="Archived Memory Vault"
          >
            <History size={15} />
          </button>

          {showHistory && (
            <div className="absolute right-0 mt-2 w-72 sm:w-80 max-h-96 overflow-y-auto bg-slate-950/95 border-2 border-[var(--vibranium-blue)] rounded-xl p-3 shadow-2xl backdrop-blur-xl z-50 animate-fadeIn">
              <div className="flex justify-between items-center pb-2 border-b border-white/10 mb-2">
                <span className="font-mono text-xs font-bold text-[var(--vibranium-blue)] flex items-center gap-1">🕒 MEMORY VAULT</span>
                <button
                  onClick={handleClearHistory}
                  className="text-[9px] font-mono text-[var(--shield-red)] hover:bg-[rgba(255,0,85,0.1)] px-2 py-0.5 rounded border border-[rgba(255,0,85,0.2)]"
                >
                  FLUSH ALL
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {historyList.length === 0 ? (
                  <div className="text-[10px] font-mono text-center text-slate-500 py-6 italic">
                    Memories currently empty...
                  </div>
                ) : (
                  historyList.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleRestoreHistory(item)}
                      className="p-1.5 rounded bg-white/5 border border-white/5 hover:bg-[rgba(0,210,255,0.08)] hover:border-[var(--vibranium-blue)] transition-all cursor-pointer text-left flex flex-col gap-1"
                    >
                      <div className="flex justify-between text-[8px] font-mono text-slate-400">
                        <span>
                          {LANGUAGES.find(l => l.code === item.src)?.flag} → {LANGUAGES.find(l => l.code === item.tgt)?.flag}
                        </span>
                        <span>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <div className="text-[10px] text-white truncate font-medium">{item.input}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Dual Language Mode Toggle */}
        <button
          onClick={() => setIsConvMode(!isConvMode)}
          id="convModeBtn"
          className={`w-9 h-9 flex items-center justify-center rounded-full transition-all shadow-xl backdrop-blur-md active:scale-95 ${
            isConvMode
              ? "bg-[var(--shield-red)] text-white border-transparent shadow-[0_0_20px_var(--shield-red-glow)]"
              : "bg-[rgba(4,9,20,0.85)] border border-[rgba(0,210,255,0.15)] text-[var(--vibranium-blue)] hover:border-[var(--vibranium-blue)]"
          }`}
          title="Dual Dialogue board"
        >
          <Globe size={15} className={isConvMode ? "animate-spin" : ""} style={{ animationDuration: "12s" }} />
        </button>
      </div>

      {/* Main Assembly wrapper */}
      <div className="relative z-10 flex flex-col items-center gap-4 w-full max-w-[1100px] mt-12 md:mt-0">
        
        {/* Vibranium Concentric Shield Assembly panel */}
        <div id="shieldReactor" className="relative rounded-full flex items-center justify-center shadow-2xl transition-all duration-500 w-[98vw] h-[98vw] md:w-[740px] md:h-[740px] max-w-[98vw] max-h-[98vw] md:max-w-[740px] md:max-h-[740px] shrink-0">
          
          {/* Armored Outer Cover Rim */}
          <div className="absolute inset-0 rounded-full border-4 border-[var(--shield-red)] bg-[radial-gradient(circle,transparent_66%,rgba(255,0,85,0.06)_66.5%,rgba(255,0,85,0.02)_78%,transparent_78.5%)] shadow-[0_0_40px_var(--shield-red-glow),inset_0_0_45px_var(--shield-red-glow)] pointer-events-none z-0" />
          
          {/* Kinetic alloy spinning framework 1 */}
          <div className="absolute inset-[4%] rounded-full border-2 border-dashed border-[var(--vibranium-blue)] bg-[radial-gradient(circle,transparent_78%,rgba(0,210,255,0.03)_78.5%,rgba(0,210,255,0.06)_88%,transparent_88.5%)] shadow-[0_0_25px_var(--vibranium-glow)] pointer-events-none spin-slow z-0" />
          
          {/* Kinetic alloy ring 2 layer */}
          <div className="absolute inset-[13%] rounded-full border border-white/20 pointer-events-none spin-medium-counter z-0" 
               style={{
                 backgroundImage: "repeating-conic-gradient(from 0deg, transparent 0deg, transparent 20deg, rgba(255,0,85,0.2) 20deg, rgba(255,0,85,0.2) 21deg, transparent 21deg, transparent 40deg, var(--vibranium-blue) 40deg, var(--vibranium-blue) 42deg)",
                 WebkitMaskImage: "radial-gradient(circle, transparent 86%, black 86.5%, black 90%, transparent 90.5%)",
                 maskImage: "radial-gradient(circle, transparent 86%, black 86.5%, black 90%, transparent 90.5%)"
               }} 
          />

          {/* Radar sweeping scan scanner */}
          <div className="absolute inset-0 rounded-full pointer-events-none spin-fast z-10 opacity-15"
               style={{
                 backgroundImage: "conic-gradient(from 0deg, var(--vibranium-blue) 0deg, transparent 60deg, transparent 360deg)",
                 WebkitMaskImage: "radial-gradient(circle, transparent 40%, black 40.5%)",
                 maskImage: "radial-gradient(circle, transparent 40%, black 40.5%)"
               }}
          />

          {/* Kinetic visual active pulses */}
          <div className={`absolute inset-0 z-20 flex items-center justify-center pointer-events-none transition-opacity duration-300 ${
            isTranslating ? "opacity-100" : "opacity-0"
          }`}>
            <div className="absolute border border-[var(--vibranium-blue)] rounded-full w-24 h-24 pulse-ring-1 shadow-[0_0_20px_var(--vibranium-glow),inset_0_0_20px_var(--vibranium-glow)]" />
            <div className="absolute border border-[var(--vibranium-blue)] rounded-full w-24 h-24 pulse-ring-2 shadow-[0_0_20px_var(--vibranium-glow),inset_0_0_20px_var(--vibranium-glow)]" />
            <div className="absolute border border-[var(--vibranium-blue)] rounded-full w-24 h-24 pulse-ring-3 shadow-[0_0_20px_var(--vibranium-glow),inset_0_0_20px_var(--vibranium-glow)]" />
          </div>

          {/* Inner Reactor Canopy Space */}
          <div className="absolute inset-[14%] flex flex-col justify-between items-center p-3 md:p-8 z-30 font-sans text-white">
            
            {/* Header selecting row */}
            <div className="w-full flex justify-between items-center gap-2 flex-wrap md:flex-nowrap">
              
              {/* Dropdown Left Source Language */}
              <div className="relative z-50">
                <button
                  onClick={() => {
                    setDropdownActive(dropdownActive === "src" ? null : "src");
                    setSearchQuery("");
                  }}
                  className="flex items-center gap-2 bg-[rgba(5,10,20,0.92)] border border-[var(--glass-border)] hover:border-[var(--shield-red)] hover:text-white px-2.5 py-2 rounded text-[11px] tracking-widest font-mono text-[var(--vibranium-blue)] shadow-[0_0_15px_rgba(0,210,255,0.15)] transition-all max-w-[140px] truncate"
                >
                  <span className="text-[12px]">{LANGUAGES.find(l => l.code === srcLang)?.flag}</span>
                  <span className="truncate">{LANGUAGES.find(l => l.code === srcLang)?.name || "English"}</span>
                  <span className="text-[8px]">▼</span>
                </button>
                {dropdownActive === "src" && (
                  <div className="absolute left-0 mt-1 max-h-56 overflow-y-auto w-52 bg-slate-950 border-2 border-[var(--vibranium-blue)] shadow-2xl rounded-lg text-[11px] font-mono select-none z-[9999] p-1 animate-fadeIn">
                    <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded px-2 py-1 mb-1">
                      <Search size={11} className="text-slate-400 shrink-0" />
                      <input
                        type="text"
                        placeholder="Search language..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent text-white outline-none w-full text-[10px]"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                    {filteredLanguages.map(lang => {
                      const baseLang = lang.code.split("-")[0].toLowerCase();
                      const voiceSupported = availableVoiceLocales.includes(baseLang);
                      return (
                        <div
                          key={lang.code}
                          onClick={() => {
                            setSrcLang(lang.code);
                            setDropdownActive(null);
                          }}
                          className={`p-2 rounded cursor-pointer transition-all hover:bg-[rgba(0,210,255,0.25)] hover:text-white flex items-center justify-between gap-2 ${
                            srcLang === lang.code ? "bg-[rgba(255,0,85,0.35)] text-white border-l-4 border-[var(--shield-red)] font-bold" : "text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="text-sm shrink-0">{lang.flag}</span>
                            <span className="truncate">{lang.name}</span>
                          </div>
                          {voiceSupported && lang.code !== "auto" && (
                            <span className="text-[10px] text-emerald-400 font-mono shrink-0" title="Device Voice Activated">🔊</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Central Badge title shield shape */}
              <div className="hidden sm:block text-center py-1 px-4 border-l-2 border-r-2 border-[var(--vibranium-blue)] bg-[linear-gradient(90deg,transparent,rgba(0,210,255,0.12),transparent)] font-mono text-[10px] font-black tracking-[3px] text-white whitespace-nowrap shadow-[0_0_10px_var(--vibranium-glow)]">
                🛡️ LANGUAGE TRANSLATOR
              </div>

              {/* Target Dropdown Selector */}
              <div className="relative z-50">
                <button
                  onClick={() => {
                    setDropdownActive(dropdownActive === "tgt" ? null : "tgt");
                    setSearchQuery("");
                  }}
                  className="flex items-center gap-2 bg-[rgba(5,10,20,0.92)] border border-[var(--glass-border)] hover:border-[var(--shield-red)] hover:text-white px-2.5 py-2 rounded text-[11px] tracking-widest font-mono text-[var(--vibranium-blue)] shadow-[0_0_15px_rgba(0,210,255,0.15)] transition-all max-w-[140px] truncate"
                >
                  <span className="text-[12px]">{LANGUAGES.find(l => l.code === tgtLang)?.flag}</span>
                  <span className="truncate">{LANGUAGES.find(l => l.code === tgtLang)?.name || "Spanish"}</span>
                  <span className="text-[8px]">▼</span>
                </button>
                {dropdownActive === "tgt" && (
                  <div className="absolute right-0 mt-1 max-h-56 overflow-y-auto w-52 bg-slate-950 border-2 border-[var(--vibranium-blue)] shadow-2xl rounded-lg text-[11px] font-mono select-none z-[9999] p-1 animate-fadeIn">
                    <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded px-2 py-1 mb-1">
                      <Search size={11} className="text-slate-400 shrink-0" />
                      <input
                        type="text"
                        placeholder="Search language..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent text-white outline-none w-full text-[10px]"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                    {filteredLanguages.filter(l => l.code !== "auto").map(lang => {
                      const baseLang = lang.code.split("-")[0].toLowerCase();
                      const voiceSupported = availableVoiceLocales.includes(baseLang);
                      return (
                        <div
                          key={lang.code}
                          onClick={() => {
                            setTgtLang(lang.code);
                            setDropdownActive(null);
                          }}
                          className={`p-2 rounded cursor-pointer transition-all hover:bg-[rgba(0,210,255,0.25)] hover:text-white flex items-center justify-between gap-2 ${
                            tgtLang === lang.code ? "bg-[rgba(255,0,85,0.35)] text-white border-l-4 border-[var(--shield-red)] font-bold" : "text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="text-sm shrink-0">{lang.flag}</span>
                            <span className="truncate">{lang.name}</span>
                          </div>
                          {voiceSupported && (
                            <span className="text-[10px] text-emerald-400 font-mono shrink-0" title="Device Voice Activated">🔊</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>

            {/* Neural calculation processing node content */}
            <div className="w-full flex-1 flex flex-col justify-center items-center gap-2.5">
              
              {!isConvMode && (
                <div className="w-full flex flex-col items-center gap-2">
                  
                  {/* Source visual capsule card */}
                  <div className={`w-full max-w-[420px] bg-[rgba(4,9,20,0.85)] border border-[var(--glass-border)] rounded-xl p-3 relative shadow-2xl backdrop-blur-md transition-all ${
                    isListening ? "border-[var(--shield-red)] shadow-[0_0_20px_rgba(255,0,85,0.25)] animate-pulse" : ""
                  }`}>
                    
                    <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[var(--vibranium-blue)] rounded-tl" />
                    <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-[var(--vibranium-blue)] rounded-br" />

                    <textarea
                      value={sourceText}
                      onChange={(e) => setSourceText(e.target.value)}
                      placeholder="Type query text or trigger spoken interface scan..."
                      className="w-full h-18 bg-transparent text-sm font-semibold outline-none resize-none border-none text-white placeholder-slate-500 pr-12 leading-relaxed"
                    />

                    {/* Integrated dynamic triggers inside input capsules */}
                    <div className="absolute right-2.5 bottom-2.5 flex items-center gap-2 z-10">
                      
                      <select
                        value={inputTone}
                        onChange={(e) => setInputTone(e.target.value)}
                        className="bg-[rgba(255,255,255,0.06)] border border-[var(--glass-border)] text-[var(--vibranium-blue)] font-mono text-[9px] px-1.5 py-1 rounded cursor-pointer outline-none hover:border-[var(--shield-red)]"
                        title="Style input transcription tone"
                      >
                        <option className="bg-slate-950 text-white font-mono text-xs" value="none">🗣️ Standard</option>
                        <option className="bg-slate-950 text-white font-mono text-xs" value="formal">👔 Formal</option>
                        <option className="bg-slate-950 text-white font-mono text-xs" value="friendly">😊 Warm</option>
                        <option className="bg-slate-950 text-white font-mono text-xs" value="business">💼 Officer</option>
                      </select>

                      <button
                        onClick={toggleListening}
                        className={`w-7 h-7 flex items-center justify-center rounded border transition-all text-xs ${
                          isListening
                            ? "border-[var(--shield-red)] text-[var(--shield-red)] listen-radar"
                            : "border-white/10 text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)]"
                        }`}
                        title="Vocal record scan"
                      >
                        {isListening ? <MicOff size={13} /> : <Mic size={13} />}
                      </button>

                      <button
                        onClick={() => speakText(sourceText, srcLang)}
                        disabled={!sourceText.trim()}
                        className={`w-7 h-7 flex items-center justify-center rounded border border-white/10 transition-all text-xs ${
                          isSpeaking && speakingText === sourceText
                            ? "border-amber-400 text-amber-400 animate-pulse bg-amber-400/5"
                            : "text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)] disabled:opacity-30 disabled:pointer-events-none"
                        }`}
                        title="Pronounce input source text"
                      >
                        <Volume2 size={13} className={isSpeaking && speakingText === sourceText ? "animate-bounce" : ""} />
                      </button>

                      <label className="w-7 h-7 flex items-center justify-center rounded border border-white/10 text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)] cursor-pointer transition-all text-xs">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                        <ImageIcon size={13} className={isOcrProcessing ? "animate-spin text-[var(--shield-red)]" : ""} />
                      </label>
                    </div>

                    {detectedSrcName && srcLang === "auto" && (
                      <span className="absolute left-3 bottom-3 text-[9px] font-mono text-[var(--vibranium-blue)] bg-[rgba(0,210,255,0.1)] px-1.5 py-0.5 rounded border border-[rgba(0,210,255,0.2)]">
                        🌐 Detected: {detectedSrcName}
                      </span>
                    )}
                  </div>

                  {/* Active soundwave generator bars */}
                  <div className="flex items-end justify-center gap-1.5 h-6 w-full max-w-[420px] my-0.5">
                    {vocalFrequencies.map((freq, idx) => (
                      <div
                        key={idx}
                        className="w-[5px] rounded-t bg-[var(--vibranium-blue)] transition-all duration-100 shadow-[0_0_8px_var(--vibranium-glow)]"
                        style={{ height: `${freq}%` }}
                      />
                    ))}
                  </div>

                  {/* Operational controls row */}
                  <div className="w-full max-w-[420px] flex items-center justify-between gap-2.5">
                    <button
                      onClick={swapLanguages}
                      className="w-8 h-8 flex items-center justify-center rounded border border-white/10 text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)] transition-all hover:scale-105"
                      title="Swap matrix vectors"
                    >
                      <ArrowLeftRight size={13} />
                    </button>

                    {isTranslating ? (
                      <button
                        onClick={triggerCancelTranslation}
                        className="flex-1 bg-[rgba(255,0,85,0.06)] border border-[var(--shield-red)] text-[var(--shield-red)] hover:bg-[var(--shield-red)] hover:text-white px-4 py-2 rounded font-mono text-[10px] tracking-[3px] font-black transition-all"
                      >
                        ABORT TRANSLATING
                      </button>
                    ) : (
                      <button
                        onClick={triggerMainTranslation}
                        className="flex-1 bg-[rgba(0,210,255,0.06)] border border-[var(--vibranium-blue)] text-[var(--vibranium-blue)] hover:bg-[var(--shield-red)] hover:border-transparent hover:text-white hover:shadow-[0_0_20px_var(--shield-red-glow)] py-2 rounded font-mono text-[10px] tracking-[4px] font-black transition-all active:scale-98"
                      >
                        TRANSLATE
                      </button>
                    )}
                  </div>

                  {/* Output visual capsule block layout */}
                  <div className="w-full max-w-[420px]">
                    <div className="overflow-hidden relative">
                      <div className={`bg-[rgba(4,9,20,0.85)] border border-[rgba(255,0,85,0.25)] rounded-xl p-3.5 relative shadow-2xl backdrop-blur-md transition-all ${
                        isSpeaking ? "border-amber-400 shadow-[0_0_25px_rgba(255,170,0,0.2)]" : ""
                      }`}>
                        
                        <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[var(--shield-red)] rounded-tl" />
                        <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-[var(--shield-red)] rounded-br" />

                        {/* Ring visual loader when scanning translation */}
                        {isTranslating && (
                          <div className="flex items-center justify-center h-14 relative w-full">
                            <div className="absolute border-2 border-[var(--vibranium-blue)] rounded-full w-9 h-9 loader-ring-1" />
                            <div className="absolute border-2 border-[var(--vibranium-blue)] rounded-full w-12 h-12 loader-ring-2" />
                            <div className="absolute border-2 border-[var(--vibranium-blue)] rounded-full w-14 h-14 loader-ring-3" />
                          </div>
                        )}

                        <div className={`text-sm text-white leading-relaxed font-sans min-h-[3.5rem] select-all ${
                          isTranslating ? "hidden" : "block"
                        }`}>
                          {translatedText || <span className="opacity-30 italic text-xs">Translated output stream decoded here...</span>}
                        </div>

                        {/* Dual contrast comparisons panel */}
                        {translatedText && sourceText && (
                          <div className="mt-3.5 border-t border-dashed border-white/10 pt-2 text-[11px] flex flex-col gap-1 select-none">
                            <div className="text-slate-400 border-l-2 border-[var(--shield-red)] pl-2">
                              📋 Original: <span className="text-white/60">{sourceText}</span>
                            </div>
                            <div className="text-slate-400 border-l-2 border-[var(--vibranium-blue)] pl-2">
                              ✅ Translated: <span className="text-white font-medium">{translatedText}</span>
                            </div>
                          </div>
                        )}

                        {/* Interactive dynamic alternate options selection */}
                        {alternatives.length > 0 && (
                          <div className="mt-3 flex flex-col gap-1.5">
                            <span className="text-[9px] font-mono text-[var(--vibranium-blue)] tracking-wider">💡 DYNAMIC PHRASE PRESETS:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {alternatives.map((alt, idx) => (
                                <button
                                  key={idx}
                                  onClick={() => substituteAlternative(alt)}
                                  className="text-[11px] bg-[rgba(0,210,255,0.04)] border border-[rgba(0,210,255,0.18)] hover:bg-[rgba(0,210,255,0.15)] hover:border-[var(--vibranium-blue)] text-[var(--vibranium-blue)] hover:text-white px-2 py-0.5 rounded transition-all active:scale-95"
                                >
                                  {alt}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Synthesize & playback options layout control row */}
                        <div className="mt-3.5 pt-2.5 border-t border-dashed border-white/10 flex justify-between items-center flex-wrap gap-2 text-xs">
                          
                          {/* Rate controller */}
                          <div className="flex items-center gap-1.5 font-mono text-[9px] text-slate-400 uppercase">
                            ⚙️ Rate:
                            <input
                              type="range"
                              min="0.5"
                              max="1.8"
                              step="0.1"
                              value={playbackSpeed}
                              onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                              className="w-12 h-1 bg-white/10 rounded appearance-none cursor-pointer accent-[var(--vibranium-blue)]"
                            />
                            <span className="text-[var(--vibranium-blue)] font-bold">{playbackSpeed.toFixed(1)}x</span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {/* Synthesis Pitch Selector */}
                            <select
                              value={outputTone}
                              onChange={(e) => setOutputTone(e.target.value)}
                              className="bg-[rgba(255,255,255,0.06)] border border-[var(--glass-border)] text-[var(--vibranium-blue)] font-mono text-[9px] px-1.5 py-1 rounded cursor-pointer outline-none hover:border-[var(--shield-red)]"
                              title="Synthesis pitch preset style"
                            >
                              <option className="bg-slate-950 text-white font-mono text-xs" value="business">💼 Normal</option>
                              <option className="bg-slate-950 text-white font-mono text-xs" value="formal">👔 Deep</option>
                              <option className="bg-slate-950 text-white font-mono text-xs" value="conversational">💬 Elevated</option>
                            </select>

                            {/* Voice Model Selector Profile */}
                            <select
                              value={playbackVoice}
                              onChange={(e) => setPlaybackVoice(e.target.value)}
                              className="bg-[rgba(255,255,255,0.06)] border border-[var(--glass-border)] text-[var(--vibranium-blue)] font-mono text-[9px] px-1.5 py-1 rounded cursor-pointer outline-none hover:border-[var(--shield-red)]"
                              title="Gemini speech profile selection"
                            >
                              <option className="bg-slate-950 text-white font-mono text-xs" value="Puck">🗣️ Puck (Male)</option>
                              <option className="bg-slate-950 text-white font-mono text-xs" value="Charon">🗣️ Charon (Deep)</option>
                              <option className="bg-slate-950 text-white font-mono text-xs" value="Kore">🗣️ Kore (Female)</option>
                              <option className="bg-slate-950 text-white font-mono text-xs" value="Fenrir">🗣️ Fenrir (Heavy)</option>
                              <option className="bg-slate-950 text-white font-mono text-xs" value="Zephyr">🗣️ Zephyr (Aura)</option>
                            </select>

                            {/* Audio Synthesis trigger button */}
                            <button
                              onClick={() => speakText(translatedText, tgtLang)}
                              disabled={!translatedText}
                              className={`w-7 h-7 flex items-center justify-center rounded border border-white/10 transition-all text-xs ${
                                isSpeaking && speakingText === translatedText
                                  ? "border-amber-400 text-amber-400 animate-pulse bg-amber-400/5"
                                  : "text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)]"
                              }`}
                              title="Synthesize vocal feed"
                            >
                              <Volume2 size={13} className={isSpeaking && speakingText === translatedText ? "animate-bounce" : ""} />
                            </button>

                            {/* Copy button */}
                            <button
                              onClick={handleCopy}
                              disabled={!translatedText}
                              className="w-7 h-7 flex items-center justify-center rounded border border-white/10 text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)] transition-all text-xs"
                              title="Copy written translation output"
                            >
                              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                            </button>
                          </div>

                        </div>

                      </div>
                    </div>
                  </div>

                </div>
              )}

              {/* Lane dual dialog conversion board */}
              {isConvMode && (
                <div className="w-full max-w-[420px] flex flex-col gap-2.5 animate-fadeIn z-30">
                  
                  {/* Dial Controls Bar */}
                  <div className="flex justify-between items-center bg-[rgba(4,9,20,0.85)] border border-[rgba(0,210,255,0.15)] rounded-lg p-2">
                    
                    {/* User 1 selection */}
                    <div className="relative">
                      <select
                        value={convSrc}
                        onChange={(e) => setConvSrc(e.target.value)}
                        className="bg-[rgba(255,255,255,0.06)] border border-[var(--glass-border)] text-[var(--vibranium-blue)] font-mono text-[9px] p-1.5 rounded cursor-pointer outline-none"
                      >
                        {LANGUAGES.filter(l => l.code !== "auto").map(l => (
                          <option key={l.code} className="bg-slate-950 text-white font-mono text-xs" value={l.code}>👤1 {l.flag} {l.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="text-[8px] font-mono text-[var(--vibranium-blue)] tracking-[3px] uppercase">
                      Bi-Directional Input
                    </div>

                    {/* User 2 selection */}
                    <div className="relative">
                      <select
                        value={convTgt}
                        onChange={(e) => setConvTgt(e.target.value)}
                        className="bg-[rgba(255,255,255,0.06)] border border-[var(--glass-border)] text-[var(--vibranium-blue)] font-mono text-[9px] p-1.5 rounded cursor-pointer outline-none"
                      >
                        {LANGUAGES.filter(l => l.code !== "auto").map(l => (
                          <option key={l.code} className="bg-slate-950 text-white font-mono text-xs" value={l.code}>👤2 {l.flag} {l.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Feed stream User 1 block */}
                  <div className={`bg-[rgba(4,9,20,0.82)] border rounded-lg p-2.5 relative flex flex-col gap-1.5 shadow-xl text-left transition-all ${
                    isListening && listeningTarget === "user1" ? "border-[var(--shield-red)] shadow-[0_0_15px_rgba(255,0,85,0.2)] animate-pulse" : "border-[rgba(0,210,255,0.15)]"
                  }`}>
                    <div className="flex justify-between items-center">
                      <div className="text-[9px] font-mono text-[var(--vibranium-blue)] tracking-wider">
                        👤 USER 1 ({LANGUAGES.find(l => l.code === convSrc)?.name})
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => speakText(convUser1, convSrc)}
                          disabled={!convUser1.trim()}
                          className={`w-6 h-6 flex items-center justify-center rounded border border-white/10 transition-all text-[10px] ${
                            isSpeaking && speakingText === convUser1
                              ? "border-amber-400 text-amber-400 animate-pulse bg-amber-400/5"
                              : "text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] disabled:opacity-30 disabled:pointer-events-none"
                          }`}
                          title="Pronounce input source text"
                        >
                          <Volume2 size={11} className={isSpeaking && speakingText === convUser1 ? "animate-bounce" : ""} />
                        </button>
                        <button
                          onClick={() => toggleListening("user1")}
                          className={`w-6 h-6 flex items-center justify-center rounded border transition-all text-[10px] ${
                            isListening && listeningTarget === "user1"
                              ? "border-[var(--shield-red)] text-[var(--shield-red)]"
                              : "border-white/10 text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)]"
                          }`}
                          title="User 1 Vocal Record Scan"
                        >
                          {isListening && listeningTarget === "user1" ? <MicOff size={11} /> : <Mic size={11} />}
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={convUser1}
                      onChange={(e) => setConvUser1(e.target.value)}
                      placeholder="Type or speak in User 1 language..."
                      className="w-full h-11 bg-transparent text-xs font-semibold outline-none resize-none border-none text-white placeholder-slate-600"
                    />
                    {convUser1Trans && (
                      <div className="bg-[rgba(255,0,85,0.05)] border border-[rgba(255,0,85,0.2)] p-2 rounded text-[11px] text-[var(--shield-red)] font-semibold leading-normal flex items-center justify-between gap-2 animate-fadeIn">
                        <div className="flex-1">➔ {convUser1Trans}</div>
                        <button
                          onClick={() => speakText(convUser1Trans, convTgt)}
                          className={`p-1 rounded border border-red-500/20 text-red-400 hover:bg-red-500/10 hover:text-white transition-all flex items-center justify-center shrink-0 ${
                            isSpeaking && speakingText === convUser1Trans ? "animate-pulse border-red-500 bg-red-500/5 text-white" : ""
                          }`}
                          title="Pronounce translation"
                        >
                          <Volume2 size={12} className={isSpeaking && speakingText === convUser1Trans ? "animate-bounce" : ""} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Feed User 2 block */}
                  <div className={`bg-[rgba(4,9,20,0.82)] border rounded-lg p-2.5 relative flex flex-col gap-1.5 shadow-xl text-left transition-all ${
                    isListening && listeningTarget === "user2" ? "border-[var(--shield-red)] shadow-[0_0_15px_rgba(255,0,85,0.2)] animate-pulse" : "border-[rgba(0,210,255,0.15)]"
                  }`}>
                    <div className="flex justify-between items-center">
                      <div className="text-[9px] font-mono text-[var(--vibranium-blue)] tracking-wider">
                        👤 USER 2 ({LANGUAGES.find(l => l.code === convTgt)?.name})
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => speakText(convUser2, convTgt)}
                          disabled={!convUser2.trim()}
                          className={`w-6 h-6 flex items-center justify-center rounded border border-white/10 transition-all text-[10px] ${
                            isSpeaking && speakingText === convUser2
                              ? "border-amber-400 text-amber-400 animate-pulse bg-amber-400/5"
                              : "text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] disabled:opacity-30 disabled:pointer-events-none"
                          }`}
                          title="Pronounce input source text"
                        >
                          <Volume2 size={11} className={isSpeaking && speakingText === convUser2 ? "animate-bounce" : ""} />
                        </button>
                        <button
                          onClick={() => toggleListening("user2")}
                          className={`w-6 h-6 flex items-center justify-center rounded border transition-all text-[10px] ${
                            isListening && listeningTarget === "user2"
                              ? "border-[var(--shield-red)] text-[var(--shield-red)]"
                              : "border-white/10 text-[var(--vibranium-blue)] hover:bg-[rgba(0,210,255,0.1)] hover:border-[var(--vibranium-blue)]"
                          }`}
                          title="User 2 Vocal Record Scan"
                        >
                          {isListening && listeningTarget === "user2" ? <MicOff size={11} /> : <Mic size={11} />}
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={convUser2}
                      onChange={(e) => setConvUser2(e.target.value)}
                      placeholder="Type or speak in User 2 language..."
                      className="w-full h-11 bg-transparent text-xs font-semibold outline-none resize-none border-none text-white placeholder-slate-600"
                    />
                    {convUser2Trans && (
                      <div className="bg-[rgba(0,210,255,0.05)] border border-[rgba(0,210,255,0.2)] p-2 rounded text-[11px] text-[var(--vibranium-blue)] font-semibold leading-normal flex items-center justify-between gap-2 animate-fadeIn">
                        <div className="flex-1 font-semibold leading-normal">➔ {convUser2Trans}</div>
                        <button
                          onClick={() => speakText(convUser2Trans, convSrc)}
                          className={`p-1 rounded border border-cyan-500/20 text-cyan-400 hover:bg-cyan-500/10 hover:text-white transition-all flex items-center justify-center shrink-0 ${
                            isSpeaking && speakingText === convUser2Trans ? "animate-pulse border-cyan-500 bg-cyan-500/5 text-white" : ""
                          }`}
                          title="Pronounce translation"
                        >
                          <Volume2 size={12} className={isSpeaking && speakingText === convUser2Trans ? "animate-bounce" : ""} />
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      setConvUser1("");
                      setConvUser2("");
                      setConvUser1Trans("");
                      setConvUser2Trans("");
                      triggerToast("Dialogue system refreshed.");
                    }}
                    className="bg-[rgba(255,255,255,0.03)] border border-white/10 text-white/50 hover:bg-[rgba(255,0,85,0.1)] hover:text-white py-1.5 rounded text-[9px] font-mono tracking-widest transition-all active:scale-95"
                  >
                    RESET BOARD MEMORY
                  </button>

                </div>
              )}

            </div>

            {/* COLLAPSIBLE QUANTUM SYSTEM TELEMETRY & ACOUSTIC VOICES PANEL */}
            <div className="w-full max-w-[420px] mt-4 mb-2">
              <button
                onClick={() => setIsDiagnosticOpen(!isDiagnosticOpen)}
                className="w-full bg-[rgba(4,9,20,0.75)] border border-[rgba(0,210,255,0.2)] rounded-lg p-2 flex items-center justify-between font-mono text-[9px] tracking-wider text-[var(--vibranium-blue)] hover:border-[var(--vibranium-blue)] transition-all"
              >
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span>QUANTUM SOUNDBASE DIAGNOSTIC CENTRE</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="opacity-50">[{systemVoices.length || "Cloud"} Audio Models]</span>
                  <span>{isDiagnosticOpen ? "▲ COLLAPSE" : "▼ DEPLOY SCAN"}</span>
                </div>
              </button>

              {isDiagnosticOpen && (
                <div className="mt-1.5 flex flex-col gap-2 p-3 bg-[rgba(3,7,18,0.92)] border border-[rgba(0,210,255,0.25)] rounded-lg animate-fadeIn shadow-2xl backdrop-blur-md">
                  
                  {/* System Vocoder module section */}
                  <div className="flex flex-col gap-1.5 text-left">
                    <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
                      <span className="tracking-wider text-left block">🔊 LOCAL HARDWARE RECEPTORS:</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-emerald-400 font-bold">✔ ONLINE</span>
                      </div>
                    </div>

                    {/* Quick search input for local speech synthesis voices */}
                    <div className="relative flex items-center bg-slate-950/80 border border-white/15 rounded px-2 py-1 gap-1.5">
                      <Search size={10} className="text-slate-400 shrink-0" />
                      <input
                        type="text"
                        placeholder="Filter system voices..."
                        value={voiceDiagSearch}
                        onChange={(e) => setVoiceDiagSearch(e.target.value)}
                        className="bg-transparent text-white outline-none w-full text-[9px] font-mono leading-none py-0.5"
                      />
                      {voiceDiagSearch && (
                        <button onClick={() => setVoiceDiagSearch("")} className="text-white/40 hover:text-white">
                          <X size={10} />
                        </button>
                      )}
                    </div>

                    {/* Installed local device voices display list */}
                    <div className="max-h-24 overflow-y-auto border border-white/5 rounded bg-slate-950/60 p-1 divide-y divide-white/5 custom-scrollbar select-none text-left">
                      {systemVoices.length === 0 ? (
                        <div className="p-2 text-slate-500 text-center font-mono text-[9px] leading-relaxed">
                          No native offline hardware voice streams detected in secure frame. 
                          <span className="text-[var(--vibranium-blue)] font-semibold block mt-1">
                            🚀 Flawless cloud synthesis backup fallback is fully ACTIVE.
                          </span>
                        </div>
                      ) : (
                        (() => {
                          const filtered = systemVoices.filter(v => 
                            v.name.toLowerCase().includes(voiceDiagSearch.toLowerCase()) || 
                            v.lang.toLowerCase().includes(voiceDiagSearch.toLowerCase())
                          );
                          if (filtered.length === 0) {
                            return (
                              <div className="p-2 text-slate-500 text-center font-mono text-[9px]">
                                No matches found for "{voiceDiagSearch}" in local receptors.
                              </div>
                            );
                          }
                          return filtered.map((voice, idx) => (
                            <div 
                              key={idx} 
                              className="p-1 px-1.5 flex items-center justify-between gap-1.5 hover:bg-white/5 transition-all group font-mono text-[8px]"
                            >
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="text-cyan-400 tracking-tighter shrink-0">{voice.lang}</span>
                                <span className="text-slate-300 truncate group-hover:text-white" title={voice.name}>
                                  {voice.name}
                                </span>
                              </div>
                              <button
                                onClick={() => {
                                  const demoText = `Sound profile active.`;
                                  try {
                                    window.speechSynthesis.cancel();
                                    const utt = new SpeechSynthesisUtterance(demoText);
                                    utt.voice = voice;
                                    utt.rate = playbackSpeed;
                                    window.speechSynthesis.speak(utt);
                                    addLog(`DIAGNOSTIC: Tested device model [${voice.name}]`);
                                  } catch (err) {
                                    addLog(`DIAGNOSTIC ERR: Model trigger play failed.`);
                                  }
                                }}
                                className="bg-[rgba(0,210,255,0.1)] border border-[rgba(0,210,255,0.2)] hover:bg-[rgba(0,210,255,0.25)] hover:border-cyan-400 text-cyan-300 font-mono text-[7px] px-1 py-0.5 rounded transition-all select-none shrink-0"
                              >
                                TEST PROBE
                              </button>
                            </div>
                          ));
                        })()
                      )}
                    </div>
                  </div>

                  {/* Telemetry packet stream log */}
                  <div className="flex flex-col gap-1 border-t border-dashed border-white/10 pt-2 text-[9px] font-mono shrink-0 text-left">
                    <div className="flex justify-between items-center text-slate-400 mb-0.5">
                      <span>✦ LIVE PACKET DECODER TELEMETRY:</span>
                      <button 
                        onClick={() => {
                          setLogs([`[${new Date().toLocaleTimeString()}] MEMORY PURGED. Resetting telemetry...`]);
                          triggerToast("Matrix trace wiped.");
                        }}
                        className="text-[8px] text-[var(--shield-red)] hover:underline hover:text-red-400"
                      >
                        PURGE LOGS
                      </button>
                    </div>
                    <div className="h-28 overflow-y-auto bg-black/90 p-2 rounded border border-emerald-500/10 text-[9px] font-mono custom-scrollbar text-emerald-400 select-all leading-normal flex flex-col gap-1">
                      {logs.map((log, idx) => {
                        let colorClass = "text-emerald-400";
                        if (log.includes("FAULT") || log.includes("ERROR") || log.includes("disturbance")) {
                          colorClass = "text-red-400";
                        } else if (log.includes("RECOG SUCCESS") || log.includes("DIAGNOSTIC:")) {
                          colorClass = "text-cyan-400";
                        } else if (log.includes("HUD:")) {
                          colorClass = "text-amber-300";
                        }
                        return (
                          <div key={idx} className={`${colorClass} whitespace-pre-wrap font-mono tracking-tighter text-[9px] break-all border-b border-white/5 pb-1`}>
                            {log}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              )}
            </div>

            {/* Bottom active tag */}
            <div className="w-full text-center text-[8px] font-mono tracking-[4px] opacity-40 select-none pb-1">
              HUD STATUS: STEADY // ENCRYPT_HIGH
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
