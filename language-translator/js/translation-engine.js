/* ====================================================================
   TRANSLATION ENGINE
   Handles the fetch to the translation API, the typewriter streaming
   effect, stats, comparison panel, and quick-action chips.

   FIXES applied vs the original version:
   - cancel() now clears the typewriter timeout (AppState.streamTimeoutId)
     in addition to aborting the network request. Previously, canceling
     mid-typewriter could leave stale characters from a finished fetch
     still ticking into the output box.
   - renderError() builds the retry button with addEventListener instead
     of an inline onclick="" string + innerHTML, for consistency with
     the rest of the codebase and to avoid the inline-handler pattern.
   - generateAISuggestions() renamed to generateQuickActions(): it is
     simple string manipulation, not AI/ML, and the old name overstated
     what the feature does.
   ==================================================================== */

const TranslationEngine = {
    execute() {
        if (AppState.isTranslating) return;
        const query = DOM.sourceInput.value.trim();
        if (!query) {
            this.reset();
            return;
        }
        if (query.length > CONFIG.MAX_INPUT_LIMIT) {
            UIController.showToast("Quantum data threshold overflowed.");
            SoundKit.error();
            return;
        }
        AppState.isTranslating = true;
        this.cancelPending(); // abort any in-flight fetch AND any running typewriter
        AppState.abortController = new AbortController();

        UIController.setLoadingState(true, "Synchronizing Grid");
        const currentId = Date.now() + Math.random();
        AppState.lastRequestId = currentId;

        const src = AppState.src === 'auto' ? 'auto' : AppState.src;
        const url =
            `${CONFIG.API_ENDPOINT}?client=gtx&sl=${src}&tl=${AppState.tgt}&dt=t&dt=rm&q=${encodeURIComponent(query)}`;

        fetch(url, { signal: AppState.abortController.signal })
            .then(res => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json();
            })
            .then(data => {
                if (AppState.lastRequestId !== currentId) return;
                let translated = '';
                if (data && data[0]) {
                    translated = data[0].map(x => x[0]).filter(Boolean).join('');
                }
                const autoDetected = data && data[2] ? data[2] : null;
                this.streamTypeEffect(translated || '', currentId);

                if (AppState.src === 'auto' && autoDetected && autoDetected !== AppState.tgt) {
                    this.injectCorrection(autoDetected);
                }
                this.updateStats(translated);
                this.updateComparison(query, translated);
                DOM.outputWrapper.classList.add('fire-energy-pulse');
                setTimeout(() => DOM.outputWrapper.classList.remove('fire-energy-pulse'), CONFIG.BURST_DURATION);
                if (translated) {
                    StorageManager.save(AppState.src, AppState.tgt, query, translated);
                    this.generateQuickActions(query, translated);
                }
            })
            .catch(err => {
                if (err.name !== 'AbortError' && AppState.lastRequestId === currentId) {
                    this.renderError();
                }
            })
            .finally(() => {
                if (AppState.lastRequestId === currentId) {
                    UIController.setLoadingState(false);
                    AppState.abortController = null;
                    AppState.isTranslating = false;
                }
            });
    },

    /**
     * Aborts any in-flight network request AND clears any pending
     * typewriter tick. Call this before starting a new translation,
     * and from the Cancel button — otherwise a leftover typewriter
     * timeout from a request that already resolved can keep appending
     * characters from the *previous* translation after cancel.
     */
    cancelPending() {
        if (AppState.abortController) {
            AppState.abortController.abort();
            AppState.abortController = null;
        }
        if (AppState.streamTimeoutId) {
            clearTimeout(AppState.streamTimeoutId);
            AppState.streamTimeoutId = null;
        }
        // Invalidate any in-flight response/typewriter so late callbacks no-op.
        AppState.lastRequestId = Date.now() + Math.random();
    },

    streamTypeEffect(text, targetId) {
        DOM.outputTextField.classList.remove('empty-state-active');
        DOM.outputTextField.textContent = '';
        DOM.translationStatus.textContent = 'JARVIS Core Transmission Link Active...';
        let idx = 0;
        const buffer = [];

        const stream = () => {
            if (AppState.lastRequestId !== targetId) return;
            if (idx < text.length) {
                buffer.push(text.charAt(idx++));
                DOM.outputTextField.textContent = buffer.join('') + '▌';
                if (idx % 3 === 0) SoundKit.play(1600, 'sine', 0.004, 0.01);
                AppState.streamTimeoutId = setTimeout(stream, CONFIG.TEXT_STREAM_DELAY);
            } else {
                DOM.outputTextField.textContent = buffer.join('');
                DOM.translationStatus.textContent = 'System Matrix Synced ✓';
                AppState.streamTimeoutId = null;
                SoundKit.success();
            }
        };
        stream();
    },

    injectCorrection(detected) {
        const lang = LANGUAGES.find(l => l.code === detected);
        if (!lang) return;
        DOM.autoSwitchContainer.innerHTML = '';
        const banner = document.createElement('div');
        banner.className = 'language-correction-banner';

        const label = document.createElement('span');
        label.textContent = 'Grid Alignment Detected: ';
        const strong = document.createElement('strong');
        strong.textContent = `${lang.flag} ${lang.name}`;
        label.appendChild(strong);
        banner.appendChild(label);

        const btn = document.createElement('button');
        btn.className = 'correction-action-trigger';
        btn.textContent = 'Sync Structural Node';
        btn.addEventListener('click', () => {
            AppState.src = detected;
            DOM.srcLabel.textContent = lang.name;
            DOM.autoSwitchContainer.innerHTML = '';
            UIController.buildDropdownMenu('srcDropdownMenu', AppState.src, true);
            if (DOM.sourceInput.value.trim().length >= 2 && AppState.autoTranslate) {
                TranslationEngine.execute();
            }
        });
        banner.appendChild(btn);
        DOM.autoSwitchContainer.appendChild(banner);
    },

    /**
     * Builds a handful of clickable "quick action" chips from simple
     * string manipulation (truncation, punctuation swaps, etc).
     * Renamed from "generateAISuggestions" — there is no AI/LLM call
     * here, just heuristics, so the old name was misleading.
     */
    generateQuickActions(orig, trans) {
        DOM.aiSuggestions.innerHTML = '';
        if (!orig || !trans || orig === trans) return;
        const suggestions = [];
        const origWords = orig.split(' ');
        const transWords = trans.split(' ');

        if (transWords.length > 3) {
            suggestions.push(`💡 Simplify: "${transWords.slice(0, 4).join(' ')} ..."`);
        }
        if (origWords.length > 4) {
            suggestions.push(`📌 Key idea: "${origWords.slice(0, 3).join(' ')} → ${transWords.slice(0, 3).join(' ')} ..."`);
        }
        if (trans.length > 40) {
            const short = trans.slice(0, 40) + '…';
            suggestions.push(`🔍 Concise: "${short}"`);
        }
        if (orig.includes('?') && !trans.includes('?')) {
            suggestions.push(`❓ Add question tone: "${trans.replace(/\.$/, '?')}"`);
        }
        if (orig.includes('!') && !trans.includes('!')) {
            suggestions.push(`❗ Add emphasis: "${trans.replace(/\.$/, '!')}"`);
        }
        // Fallback
        if (suggestions.length < 2) {
            suggestions.push(`🔄 Rephrase: "${trans}"`);
            suggestions.push(`📝 Alternate: "${trans.split(' ').slice(0, 5).join(' ')} ..."`);
        }

        const shuffled = suggestions.sort(() => Math.random() - 0.5).slice(0, 4);
        shuffled.forEach(s => {
            const chip = document.createElement('span');
            chip.className = 'ai-suggestion-chip';
            chip.textContent = s;
            chip.addEventListener('click', () => {
                const cleaned = s.replace(/^[^:]+:\s*"/, '').replace(/"$/, '').replace(/^["']|["']$/g, '');
                if (cleaned && cleaned.length > 1) {
                    DOM.outputTextField.textContent = cleaned;
                    DOM.outputTextField.classList.remove('empty-state-active');
                    UIController.showToast('Suggestion applied');
                    SoundKit.click();
                }
            });
            DOM.aiSuggestions.appendChild(chip);
        });
    },

    reset() {
        DOM.outputTextField.textContent = "Type something to begin translation…";
        DOM.outputTextField.classList.add('empty-state-active');
        DOM.translationStatus.textContent = '';
        DOM.comparisonPanel.classList.remove('visible');
        DOM.aiSuggestions.innerHTML = '';
        DOM.autoSwitchContainer.innerHTML = '';
        this.updateStats('');
        DOM.waveformContainer.classList.remove('active');
        DOM.jarvisLoader.classList.remove('visible');
        DOM.skeletonLoader.classList.remove('active');
        DOM.cancelBtn.style.display = 'none';
        DOM.translateBtn.style.display = 'inline-block';
        DOM.translateBtn.disabled = false;
        AppState.isTranslating = false;
        this.cancelPending();
    },

    updateStats(text) {
        const words = text ? text.split(/\s+/).filter(w => w.length > 0).length : 0;
        DOM.wordCountEl.textContent = words;
        DOM.charCountEl.textContent = text ? text.length : 0;
        DOM.readTimeEl.textContent = Math.ceil(words / CONFIG.WORDS_PER_MINUTE * 60) + ' sec';
    },

    updateComparison(orig, trans) {
        if (orig && trans && orig !== trans) {
            DOM.comparisonPanel.classList.add('visible');
            DOM.compOrig.textContent = orig;
            DOM.compTrans.textContent = trans;
        } else {
            DOM.comparisonPanel.classList.remove('visible');
        }
    },

    renderError() {
        SoundKit.error();
        DOM.translationStatus.textContent = '';
        DOM.outputTextField.classList.remove('empty-state-active');
        DOM.jarvisLoader.classList.remove('visible');

        DOM.outputTextField.innerHTML = '';
        const box = document.createElement('div');
        box.className = 'error-recovery-container';

        const msg = document.createElement('span');
        msg.textContent = '⚠️ Matrix translation drop detected. Signal interrupted.';
        box.appendChild(msg);

        const retryBtn = document.createElement('button');
        retryBtn.className = 'error-retry-btn';
        retryBtn.textContent = '🔄 Re-engage Matrix';
        retryBtn.addEventListener('click', () => TranslationEngine.execute());
        box.appendChild(retryBtn);

        DOM.outputTextField.appendChild(box);

        UIController.setLoadingState(false);
        AppState.isTranslating = false;
        DOM.cancelBtn.style.display = 'none';
        DOM.translateBtn.style.display = 'inline-block';
        DOM.translateBtn.disabled = false;
    }
};
