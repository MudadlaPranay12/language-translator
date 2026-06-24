/* ====================================================================
   STORAGE MANAGER
   Handles localStorage persistence for translation history and the
   auto-translate preference, plus rendering the history dropdown list.
   ==================================================================== */

const StorageManager = {
    init() {
        try {
            const stored = localStorage.getItem('jarvis_trans_history');
            AppState.history = stored ? JSON.parse(stored) : [];
        } catch {
            AppState.history = [];
        }
        // Restore auto-translate setting
        try {
            const auto = localStorage.getItem('jarvis_auto_translate');
            if (auto !== null) AppState.autoTranslate = auto === 'true';
        } catch { /* ignore */ }
        this.render();
        this.updateAutoToggleUI();
    },
    save(src, tgt, orig, output) {
        clearTimeout(AppState.historyTimer);
        AppState.historyTimer = setTimeout(() => {
            const exists = AppState.history.some(h => h.orig === orig && h.src === src && h.tgt === tgt);
            if (exists) return;
            AppState.history.unshift({
                id: Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                src,
                tgt,
                orig,
                output,
                time: Date.now()
            });
            if (AppState.history.length > CONFIG.MAX_HISTORY_NODES) AppState.history.pop();
            localStorage.setItem('jarvis_trans_history', JSON.stringify(AppState.history));
            this.render();
        }, CONFIG.HISTORY_DEBOUNCE);
    },
    deleteItem(id, e) {
        if (e) e.stopPropagation();
        AppState.history = AppState.history.filter(item => item.id !== id);
        localStorage.setItem('jarvis_trans_history', JSON.stringify(AppState.history));
        this.render();
        UIController.showToast("Log entry deleted");
    },
    clearAllHistory() {
        AppState.history = [];
        localStorage.removeItem('jarvis_trans_history');
        this.render();
        UIController.showToast("All historical logs wiped");
    },
    render(filterQuery = '') {
        if (!DOM.historyList) return;
        DOM.historyList.innerHTML = '';
        const query = filterQuery.toLowerCase().trim();
        const items = AppState.history.filter(h =>
            h.orig.toLowerCase().includes(query) ||
            h.output.toLowerCase().includes(query)
        );
        if (!items.length) {
            DOM.historyList.innerHTML =
                `<div style="padding:12px;font-size:0.7rem;color:var(--text-secondary);text-align:center;">No telemetry matrix matches</div>`;
            return;
        }
        items.forEach(item => {
            const row = document.createElement('div');
            row.className = 'history-item';
            row.tabIndex = 0;
            row.setAttribute('role', 'listitem');

            const pair = document.createElement("span");
            pair.className = "pair";
            pair.textContent = `${item.src.toUpperCase()} ➔ ${item.tgt.toUpperCase()}`;

            const text = document.createElement("div");
            text.className = "text-preview";
            text.textContent = item.orig;

            const time = document.createElement("div");
            time.className = "time-stamp";
            const date = new Date(item.time);
            time.textContent = date.toLocaleString();

            const delBtn = document.createElement("button");
            delBtn.className = "history-del-btn";
            delBtn.setAttribute('aria-label', 'Delete item');
            delBtn.innerHTML = '<i class="fas fa-trash-alt"></i>';
            delBtn.addEventListener('click', (e) => this.deleteItem(item.id, e));

            row.appendChild(pair);
            row.appendChild(text);
            row.appendChild(time);
            row.appendChild(delBtn);

            const triggerRestore = () => {
                if (AppState.isTranslating) return;
                AppState.isRestoring = true;
                SoundKit.success();
                AppState.src = item.src;
                AppState.tgt = item.tgt;
                const srcLang = LANGUAGES.find(l => l.code === item.src);
                const tgtLang = LANGUAGES.find(l => l.code === item.tgt);
                DOM.srcLabel.textContent = srcLang ? srcLang.name : item.src;
                DOM.tgtLabel.textContent = tgtLang ? tgtLang.name : item.tgt;
                DOM.sourceInput.value = item.orig;
                DOM.outputTextField.classList.remove('empty-state-active');
                DOM.outputTextField.textContent = item.output;
                TranslationEngine.updateStats(item.output);
                TranslationEngine.updateComparison(item.orig, item.output);
                DOM.historyDropdown.classList.remove('open');
                AppState.isRestoring = false;
                UIController.buildDropdownMenu('srcDropdownMenu', AppState.src, true);
                UIController.buildDropdownMenu('tgtDropdownMenu', AppState.tgt, false);
                UIController.updateCharCounter();
                UIController.updateClearButton();
                // Clear stale suggestion chips from whatever was on screen before.
                DOM.aiSuggestions.innerHTML = '';
                TranslationEngine.generateQuickActions(item.orig, item.output);
            };

            row.addEventListener('click', triggerRestore);
            row.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerRestore();
                }
            });
            DOM.historyList.appendChild(row);
        });
    },
    updateAutoToggleUI() {
        const el = DOM.autoTranslateToggle;
        if (AppState.autoTranslate) {
            el.classList.add('active');
            el.innerHTML = '<i class="fas fa-bolt"></i> Auto';
        } else {
            el.classList.remove('active');
            el.innerHTML = '<i class="fas fa-pause"></i> Auto';
        }
        localStorage.setItem('jarvis_auto_translate', String(AppState.autoTranslate));
    }
};
