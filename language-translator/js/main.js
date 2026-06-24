/* ====================================================================
   MAIN / INIT
   DOMContentLoaded bootstrap: restores saved preferences, builds the
   waveform bars, and wires up every event listener in the app.
   ==================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // Restore theme
    const savedTheme = localStorage.getItem("jarvis_theme") || 'jarvis';
    EffectsEngine.setTheme(savedTheme);

    // Restore light mode
    if (localStorage.getItem('jarvis_light_mode') === '1') {
        document.body.classList.add('light-mode');
        DOM.modeToggleBtn.innerHTML = '<i class="fas fa-moon"></i>';
    }

    // Build waveform bars
    const container = DOM.waveformContainer;
    container.innerHTML = '';
    for (let i = 0; i < CONFIG.WAVEFORM_BARS; i++) {
        const bar = document.createElement('div');
        bar.className = 'frequency-bar';
        container.appendChild(bar);
    }
    DOM.waveformBars = Array.from(document.querySelectorAll('.frequency-bar'));

    StorageManager.init();
    EffectsEngine.init();
    UIController.buildDropdownMenu('srcDropdownMenu', AppState.src, true);
    UIController.buildDropdownMenu('tgtDropdownMenu', AppState.tgt, false);
    SpeechEngine.init();
    UIController.updateCharCounter();
    UIController.updateClearButton();

    if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = () => {
            AppState.cachedVoices = window.speechSynthesis.getVoices();
        };
        AppState.cachedVoices = window.speechSynthesis.getVoices();
    }

    // Unlock AudioContext on first user gesture
    const unlockAudio = () => {
        SoundKit.ensureContext();
        document.removeEventListener('click', unlockAudio);
        document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);

    // Tab visibility
    document.addEventListener("visibilitychange", () => {
        AppState.isTabActive = !document.hidden;
    });

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.sci-fi-dropdown')) UIController.closeAllDropdowns();
        if (!e.target.closest('.history-header-btn')) DOM.historyDropdown.classList.remove('open');
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            UIController.closeAllDropdowns();
            DOM.historyDropdown.classList.remove('open');
        }
    });

    // ---------- EVENT BINDING ----------
    DOM.sourceInput.addEventListener('input', () => {
        UIController.updateCharCounter();
        UIController.updateClearButton();
        if (DOM.sourceInput.value.trim().length < 2) {
            if (DOM.sourceInput.value.trim().length === 0) TranslationEngine.reset();
            return;
        }
        if (AppState.autoTranslate && !AppState.isTranslating) {
            clearTimeout(AppState.debounceTimer);
            AppState.debounceTimer = setTimeout(() => {
                if (!AppState.isTranslating) TranslationEngine.execute();
            }, CONFIG.DEBOUNCE_LATENCY);
        }
    });

    DOM.sourceInput.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            TranslationEngine.execute();
        }
    });

    DOM.clearInputBtn.addEventListener('click', () => {
        DOM.sourceInput.value = '';
        UIController.updateCharCounter();
        UIController.updateClearButton();
        TranslationEngine.reset();
        SoundKit.click();
        DOM.sourceInput.focus();
    });

    DOM.translateBtn.addEventListener('click', () => TranslationEngine.execute());

    DOM.cancelBtn.addEventListener('click', () => {
        // cancelPending() aborts the fetch AND clears the typewriter
        // timeout, so no stale characters can leak in after canceling.
        TranslationEngine.cancelPending();
        UIController.setLoadingState(false);
        AppState.isTranslating = false;
        DOM.cancelBtn.style.display = 'none';
        DOM.translateBtn.style.display = 'inline-block';
        DOM.translateBtn.disabled = false;
        DOM.translationStatus.textContent = 'Sequence severed.';
        UIController.showToast('Sequence severed.');
        SoundKit.click();
        setTimeout(() => {
            if (DOM.translationStatus.textContent === 'Sequence severed.') {
                DOM.translationStatus.textContent = '';
            }
        }, 2000);
    });

    DOM.vectorSwapTrigger.addEventListener('click', () => {
        if (AppState.isTranslating) {
            UIController.showToast('Translation in progress');
            return;
        }
        if (AppState.src === 'auto') {
            UIController.showToast('Cannot swap while auto-detect is active');
            return;
        }
        SoundKit.click();
        [AppState.src, AppState.tgt] = [AppState.tgt, AppState.src];
        const srcLang = LANGUAGES.find(l => l.code === AppState.src);
        const tgtLang = LANGUAGES.find(l => l.code === AppState.tgt);
        DOM.srcLabel.textContent = srcLang ? srcLang.name : AppState.src;
        DOM.tgtLabel.textContent = tgtLang ? tgtLang.name : AppState.tgt;
        UIController.buildDropdownMenu('srcDropdownMenu', AppState.src, true);
        UIController.buildDropdownMenu('tgtDropdownMenu', AppState.tgt, false);
        SpeechEngine.reinit();
        if (DOM.sourceInput.value.trim().length >= 2 && AppState.autoTranslate) {
            TranslationEngine.execute();
        }
    });

    DOM.clipboardCacheBtn.addEventListener('click', () => {
        const text = DOM.outputTextField.textContent;
        if (!text || DOM.outputTextField.classList.contains('empty-state-active') ||
            text.startsWith("Type something") || text.includes("Matrix translation drop")) {
            UIController.showToast('No translation to copy');
            return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                UIController.showToast("Copied to system cache");
                SoundKit.success();
            }).catch(() => {
                // Fallback
                const ta = document.createElement('textarea');
                ta.value = text;
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (e) { /* ignore */ }
                document.body.removeChild(ta);
                UIController.showToast("Copied to system cache");
            });
        } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); } catch (e) { /* ignore */ }
            document.body.removeChild(ta);
            UIController.showToast("Copied to system cache");
        }
    });

    DOM.voiceInputBtn.addEventListener('click', () => SpeechEngine.toggle());
    DOM.audioSynthesisBtn.addEventListener('click', () => SpeechEngine.speak());

    DOM.toneSelect.addEventListener('change', (e) => {
        AppState.outputTone = e.target.value;
    });

    DOM.voiceRateSlider.addEventListener('input', (e) => {
        DOM.voiceRateLabel.textContent = e.target.value + 'x';
    });

    DOM.historyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        DOM.historyDropdown.classList.toggle('open');
        if (DOM.historyDropdown.classList.contains('open')) {
            StorageManager.render(DOM.historySearch.value);
            DOM.historySearch.focus();
        }
    });

    DOM.historySearch.addEventListener('input', (e) => {
        StorageManager.render(e.target.value);
    });

    DOM.modeToggleBtn.addEventListener('click', () => {
        document.body.classList.toggle('light-mode');
        const isLight = document.body.classList.contains('light-mode');
        DOM.modeToggleBtn.innerHTML = isLight ? '<i class="fas fa-moon"></i>' : '<i class="fas fa-sun"></i>';
        localStorage.setItem('jarvis_light_mode', isLight ? '1' : '0');
    });

    // Auto-translate toggle
    DOM.autoTranslateToggle.addEventListener('click', () => {
        AppState.autoTranslate = !AppState.autoTranslate;
        StorageManager.updateAutoToggleUI();
        UIController.showToast(AppState.autoTranslate ? 'Auto-translate enabled' : 'Auto-translate disabled');
        SoundKit.click();
    });
    DOM.autoTranslateToggle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            DOM.autoTranslateToggle.click();
        }
    });

    // OCR
    DOM.imageUploadBtn.addEventListener('click', () => DOM.imageFileInput.click());
    DOM.imageFileInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        DOM.imageFileInput.value = '';
        const text = await ocrLoader.loadAndRecognize(file);
        if (text) {
            DOM.sourceInput.value = text;
            UIController.updateCharCounter();
            UIController.updateClearButton();
            if (AppState.autoTranslate) {
                TranslationEngine.execute();
            } else {
                UIController.showToast('Text extracted. Click Translate to continue.');
            }
        }
    });

    // Initial toast
    setTimeout(() => {
        UIController.showToast("System Interfaces Nominal", 2000);
        SoundKit.success();
    }, 700);

    // Handle resize for particles
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (EffectsEngine.pCtx) {
                EffectsEngine.resize();
                EffectsEngine.generate();
            }
        }, 200);
    });

    console.log('JARVIS Translator v3.1 initialized.');
    console.log(`📊 ${AppState.history.length} history entries loaded`);
    console.log(`🎤 Speech recognition: ${!!AppState.recognition}`);
    console.log(`🔊 Speech synthesis: ${!!window.speechSynthesis}`);
});
