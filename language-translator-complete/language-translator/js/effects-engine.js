/* ====================================================================
   EFFECTS ENGINE
   Canvas particle background animation and theme color switching.
   ==================================================================== */

const EffectsEngine = {
    pCtx: null,
    particles: [],
    themes: {
        jarvis: { '--vibranium-blue': '#00d2ff', '--shield-red': '#ff0055', '--deep-space': '#030712',
            alpha: 'rgba(0, 210, 255, 0.2)' },
        cyberpunk: { '--vibranium-blue': '#ff00ff', '--shield-red': '#00ff00', '--deep-space': '#0a0010',
            alpha: 'rgba(255, 0, 255, 0.2)' },
        space: { '--vibranium-blue': '#ffffff', '--shield-red': '#4488ff', '--deep-space': '#000011',
            alpha: 'rgba(255, 255, 255, 0.2)' },
        neon: { '--vibranium-blue': '#00ff88', '--shield-red': '#ffaa00', '--deep-space': '#001a00',
            alpha: 'rgba(0, 255, 136, 0.2)' },
        minimal: { '--vibranium-blue': '#888888', '--shield-red': '#444444', '--deep-space': '#111111',
            alpha: 'rgba(136, 136, 136, 0.2)' }
    },
    init() {
        if (!DOM.particleCanvas.getContext) return;
        this.pCtx = DOM.particleCanvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.generate();
        this.loop();
    },
    resize() {
        DOM.particleCanvas.width = window.innerWidth;
        DOM.particleCanvas.height = window.innerHeight;
    },
    generate() {
        const count = Math.min(CONFIG.PARTICLE_COUNT, Math.floor(window.innerWidth / 40));
        this.particles = Array.from({ length: count }, () => ({
            x: Math.random() * DOM.particleCanvas.width,
            y: Math.random() * DOM.particleCanvas.height,
            r: Math.random() * 2.5 + 0.5,
            vx: (Math.random() - 0.5) * 0.4,
            vy: -(Math.random() * 0.5 + 0.1)
        }));
    },
    loop() {
        if (!this.pCtx || AppState.prefersReducedMotion) {
            AppState.animationFrameId = requestAnimationFrame(() => this.loop());
            return;
        }
        this.pCtx.clearRect(0, 0, DOM.particleCanvas.width, DOM.particleCanvas.height);
        const currentTheme = localStorage.getItem('jarvis_theme') || 'jarvis';
        const themeData = this.themes[currentTheme];
        this.pCtx.fillStyle = themeData ? themeData.alpha : 'rgba(0, 210, 255, 0.2)';
        for (const p of this.particles) {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y < -10) {
                p.y = DOM.particleCanvas.height + 10;
                p.x = Math.random() * DOM.particleCanvas.width;
            }
            if (p.x < -10) p.x = DOM.particleCanvas.width + 10;
            if (p.x > DOM.particleCanvas.width + 10) p.x = -10;
            this.pCtx.beginPath();
            this.pCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            this.pCtx.fill();
        }
        AppState.animationFrameId = requestAnimationFrame(() => this.loop());
    },
    setTheme(name) {
        const t = this.themes[name];
        if (!t) return;
        for (const k in t) {
            if (k !== 'alpha') document.documentElement.style.setProperty(k, t[k]);
        }
        document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
        const btn = document.getElementById(`theme-${name}`);
        if (btn) btn.classList.add('active');
        localStorage.setItem("jarvis_theme", name);
        this.generate();
    }
};
