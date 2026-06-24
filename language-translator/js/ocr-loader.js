/* ====================================================================
   OCR LOADER
   Loads Tesseract.js on demand and extracts text from an uploaded image.

   FIX applied vs the original version:
   - The Tesseract worker is now created using the language pack that
     matches the currently selected SOURCE language (via
     TESSERACT_LANG_MAP in config.js), instead of being hard-coded to
     English. Previously, uploading a Japanese or Arabic screenshot
     while "English" OCR ran would just produce garbage text.
   - If the source language is "Auto Detect" (no fixed script to target)
     or has no Tesseract pack available, falls back to English and
     tells the user via a toast so the result isn't silently wrong.
   - If the user changes the worker's language between uploads, the
     worker is torn down and recreated for the new language pack.
   ==================================================================== */

const ocrLoader = {
    currentWorkerLang: null,

    async loadAndRecognize(file) {
        if (!file || !file.type.startsWith('image/')) {
            UIController.showToast('Please select an image file (PNG, JPEG, etc.)');
            return null;
        }
        if (AppState.ocrLoading) {
            UIController.showToast('OCR already in progress...');
            return null;
        }
        AppState.ocrLoading = true;
        DOM.translationStatus.textContent = 'Loading OCR module...';
        DOM.jarvisLoader.classList.add('visible');

        try {
            if (!window.Tesseract) {
                await new Promise((resolve, reject) => {
                    const script = document.createElement('script');
                    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
                    script.onload = resolve;
                    script.onerror = () => reject(new Error('Tesseract script load failed'));
                    document.head.appendChild(script);
                });
            }

            // Pick the OCR language pack matching the selected source
            // language; fall back to English for "auto" or unmapped codes.
            let targetLang = TESSERACT_LANG_MAP[AppState.src];
            let usedFallback = false;
            if (!targetLang) {
                targetLang = 'eng';
                usedFallback = true;
            }

            DOM.translationStatus.textContent = 'Configuring OCR Engine...';
            if (!AppState.ocrWorker || this.currentWorkerLang !== targetLang) {
                if (AppState.ocrWorker) {
                    try { await AppState.ocrWorker.terminate(); } catch (e) { /* ignore */ }
                }
                AppState.ocrWorker = await Tesseract.createWorker(targetLang);
                this.currentWorkerLang = targetLang;
            }

            const { data: { text } } = await AppState.ocrWorker.recognize(file);
            const cleaned = text.trim();
            if (cleaned) {
                if (usedFallback && AppState.src !== 'auto') {
                    UIController.showToast('OCR ran in English (no pack for selected language)');
                } else {
                    UIController.showToast('OCR extraction successful');
                }
                SoundKit.success();
                return cleaned;
            } else {
                UIController.showToast('No text detected in image');
                return null;
            }
        } catch (err) {
            console.warn('OCR error:', err);
            UIController.showToast('OCR Telemetry Error');
            SoundKit.error();
            return null;
        } finally {
            AppState.ocrLoading = false;
            DOM.jarvisLoader.classList.remove('visible');
            DOM.translationStatus.textContent = '';
        }
    }
};
