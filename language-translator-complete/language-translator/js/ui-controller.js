/* ====================================================================
   UI CONTROLLER
   Toast notifications, dropdown open/close + build logic, loading-state
   toggling, and small input-affordance helpers (char counter, clear btn).
   ==================================================================== */

const UIController = {
    showToast(msg, duration = 3200) {
        const node = document.createElement('div');
        node.className = 'toast-node';
        node.textContent = msg;
        DOM.toastContainer.appendChild(node);
        requestAnimationFrame(() => node.classList.add('show'));
        clearTimeout(AppState.toastTimeout);
        AppState.toastTimeout = setTimeout(() => {
            node.classList.remove('show');
            setTimeout(() => node.remove(), 350);
        }, duration);
    },
    toggleDropdown(containerId) {
        if (AppState.isTranslating) return;
        SoundKit.click();
        const container = document.getElementById(containerId);
        if (!container) return;
        const isActive = container.classList.contains('active');
        this.closeAllDropdowns();
        if (!isActive) {
            container.classList.add('active');
            const trigger = container.querySelector('.dropdown-trigger-node');
            if (trigger) trigger.setAttribute('aria-expanded', 'true');
            setTimeout(() => {
                const search = container.querySelector('.dropdown-search');
                if (search) search.focus();
            }, 50);
        }
    },
    closeAllDropdowns() {
        document.querySelectorAll('.sci-fi-dropdown.active').forEach(d => {
            d.classList.remove('active');
            const trigger = d.querySelector('.dropdown-trigger-node');
            if (trigger) trigger.setAttribute('aria-expanded', 'false');
        });
    },
    buildDropdownMenu(menuId, activeCode, isSource) {
        const menu = document.getElementById(menuId);
        if (!menu) return;
        menu.innerHTML = '';

        const search = document.createElement('input');
        search.className = 'dropdown-search';
        search.placeholder = 'Search language...';
        search.setAttribute('aria-label', 'Search languages');
        search.addEventListener('input', function() {
            const q = this.value.toLowerCase();
            menu.querySelectorAll('.dropdown-list-item').forEach(item => {
                const txt = item.textContent.toLowerCase();
                item.style.display = txt.includes(q) ? '' : 'none';
            });
        });
        menu.appendChild(search);

        const filtered = isSource ? LANGUAGES : LANGUAGES.filter(l => l.code !== 'auto');
        filtered.forEach(lang => {
            const item = document.createElement('div');
            item.className = `dropdown-list-item ${lang.code === activeCode ? 'selected-node' : ''}`;
            item.dataset.code = lang.code;
            item.setAttribute('role', 'option');
            item.tabIndex = 0;

            const flag = document.createElement('span');
            flag.textContent = lang.flag;
            flag.style.marginRight = '8px';
            item.appendChild(flag);
            item.appendChild(document.createTextNode(lang.name));

            const selectLang = () => {
                SoundKit.click();
                if (isSource) {
                    AppState.src = lang.code;
                    DOM.srcLabel.textContent = lang.name;
                    DOM.autoSwitchContainer.innerHTML = '';
                    SpeechEngine.reinit();
                    if (DOM.sourceInput.value.trim().length >= 2 && !AppState.isRestoring && AppState.autoTranslate) {
                        TranslationEngine.execute();
                    }
                } else {
                    AppState.tgt = lang.code;
                    DOM.tgtLabel.textContent = lang.name;
                    if (DOM.sourceInput.value.trim().length >= 2 && !AppState.isRestoring && AppState.autoTranslate) {
                        TranslationEngine.execute();
                    }
                }
                UIController.closeAllDropdowns();
            };

            item.addEventListener('click', selectLang);
            item.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectLang();
                }
            });
            menu.appendChild(item);
        });
    },
    setLoadingState(show, phase = '') {
        if (show) {
            DOM.cancelBtn.style.display = 'inline-block';
            DOM.translateBtn.style.display = 'none';
            DOM.translateBtn.disabled = true;
            DOM.shieldReactor.classList.add('translating');
            DOM.skeletonLoader.classList.add('active');
            DOM.outputTextField.style.visibility = 'hidden';
            DOM.jarvisLoader.classList.add('visible');
            DOM.translationStatus.innerHTML =
                `<div class="shimmer-typing-msg"><i class="fas fa-satellite-dish"></i> JARVIS Framework: ${phase}</div>`;
            DOM.waveformContainer.classList.add('active');
        } else {
            DOM.shieldReactor.classList.remove('translating');
            DOM.cancelBtn.style.display = 'none';
            DOM.translateBtn.style.display = 'inline-block';
            DOM.translateBtn.disabled = false;
            DOM.skeletonLoader.classList.remove('active');
            DOM.outputTextField.style.visibility = 'visible';
            DOM.jarvisLoader.classList.remove('visible');
            DOM.waveformContainer.classList.remove('active');
        }
    },
    updateCharCounter() {
        const len = DOM.sourceInput.value.length;
        const max = CONFIG.MAX_INPUT_LIMIT;
        DOM.charCounter.textContent = `${len} / ${max}`;
        DOM.charCounter.classList.remove('warning', 'limit');
        if (len > max * 0.9) DOM.charCounter.classList.add('warning');
        if (len >= max) DOM.charCounter.classList.add('limit');
    },
    updateClearButton() {
        const val = DOM.sourceInput.value;
        DOM.clearInputBtn.classList.toggle('visible', val.length > 0);
    }
};
