/* ====================================================================
   SPEECH ENGINE
   Wraps the Web Speech API: voice-to-text input (SpeechRecognition) and
   text-to-speech output (SpeechSynthesis).
   ==================================================================== */

const SpeechEngine = {
    init() {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) return;
        AppState.recognition = new SR();
        AppState.recognition.continuous = false;
        AppState.recognition.interimResults = true;
        AppState.recognition.lang = BCP47_MAP[AppState.src] || 'en-US';
        AppState.recognition.onstart = () => {
            DOM.voiceInputBtn.classList.add('active-listen-state');
            DOM.neuralProcessingCapsule.classList.add('audio-streaming-active');
            DOM.voiceInputBtn.innerHTML = '<i class="fas fa-stop"></i>';
            AppState.listening = true;
            DOM.waveformContainer.classList.add('active');
            DOM.translationStatus.textContent = '🎤 Listening...';
        };
        AppState.recognition.onresult = (e) => {
            let final = '';
            for (let i = e.resultIndex; i < e.results.length; i++) {
                if (e.results[i].isFinal) {
                    final += e.results[i][0].transcript;
                }
            }
            if (final) {
                DOM.sourceInput.value = final;
                UIController.updateCharCounter();
                UIController.updateClearButton();
                if (AppState.autoTranslate) {
                    TranslationEngine.execute();
                }
                SoundKit.click();
            }
        };
        AppState.recognition.onerror = (err) => {
            if (err.error !== 'aborted' && err.error !== 'no-speech') {
                this.stop();
                UIController.showToast('Frequency Link Error');
                SoundKit.error();
            } else if (err.error === 'no-speech') {
                this.stop();
                DOM.translationStatus.textContent = 'No speech detected';
                setTimeout(() => {
                    if (DOM.translationStatus.textContent === 'No speech detected') {
                        DOM.translationStatus.textContent = '';
                    }
                }, 1500);
            }
        };
        AppState.recognition.onend = () => {
            this.stop();
        };
    },
    toggle() {
        if (AppState.isTranslating) {
            UIController.showToast('Translation in progress');
            return;
        }
        if (AppState.listening) {
            this.stop();
            return;
        }
        if (AppState.src === 'auto') {
            UIController.showToast('Select a specific source language first');
            return;
        }
        if (!AppState.recognition) this.init();
        try {
            AppState.recognition.lang = BCP47_MAP[AppState.src] || 'en-US';
            AppState.recognition.start();
        } catch (e) {
            this.stop();
        }
    },
    stop() {
        if (AppState.recognition && AppState.listening) {
            try { AppState.recognition.stop(); } catch (e) { /* ignore */ }
        }
        DOM.voiceInputBtn.classList.remove('active-listen-state');
        DOM.neuralProcessingCapsule.classList.remove('audio-streaming-active');
        DOM.voiceInputBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        AppState.listening = false;
        DOM.waveformContainer.classList.remove('active');
        const status = DOM.translationStatus.textContent;
        if (status === '🎤 Listening...' || status === 'No speech detected') {
            DOM.translationStatus.textContent = '';
        }
    },
    /**
     * Re-initializes recognition with the current source language.
     * Skipped when source is "auto" since voice input is disallowed
     * in that mode anyway (toggle() blocks it) — avoids pointless work.
     */
    reinit() {
        if (AppState.listening) this.stop();
        if (AppState.src === 'auto') return;
        this.init();
    },
    speak() {
        if (AppState.isTranslating) {
            UIController.showToast('Translation in progress');
            return;
        }
        const txt = DOM.outputTextField.textContent;
        if (!txt || DOM.outputTextField.classList.contains('empty-state-active') ||
            txt.startsWith("Type something") || txt.includes("Matrix translation drop")) {
            UIController.showToast('No valid translation to speak');
            return;
        }
        if (!window.speechSynthesis) {
            UIController.showToast("Acoustic module unsupported");
            return;
        }
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(txt);
        const tgtBCP = BCP47_MAP[AppState.tgt] || AppState.tgt;
        let voices = AppState.cachedVoices.length ? AppState.cachedVoices : window.speechSynthesis.getVoices();
        let v = voices.find(x => x.lang === tgtBCP) || voices.find(x => x.lang.startsWith(tgtBCP.split('-')[0]));
        if (v) u.voice = v;
        u.lang = tgtBCP;
        u.rate = parseFloat(DOM.voiceRateSlider.value) || 1;
        u.pitch = AppState.outputTone === 'formal' ? 0.85 : (AppState.outputTone === 'conversational' ? 1.1 : 0.95);
        DOM.decoderOutputNode.classList.add('synthesis-active');
        AppState.isSpeaking = true;
        DOM.waveformContainer.classList.add('active');
        u.onend = () => {
            DOM.decoderOutputNode.classList.remove('synthesis-active');
            AppState.isSpeaking = false;
            DOM.waveformContainer.classList.remove('active');
        };
        u.onerror = () => {
            DOM.decoderOutputNode.classList.remove('synthesis-active');
            AppState.isSpeaking = false;
            DOM.waveformContainer.classList.remove('active');
            UIController.showToast('Speech synthesis error');
        };
        window.speechSynthesis.speak(u);
    }
};
