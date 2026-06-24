/* ====================================================================
   SOUND KIT
   Tiny WebAudio-based sound effects (click, success, error, alert).
   No external audio files — everything is a synthesized oscillator tone.
   ==================================================================== */

const SoundKit = {
    ctx: null,
    async ensureContext() {
        if (this.ctx && this.ctx.state === 'running') return;
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
        }
    },
    async play(freq, type, duration, vol) {
        try {
            await this.ensureContext();
            if (!this.ctx) return;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
            gain.gain.setValueAtTime(vol, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.00001, this.ctx.currentTime + duration);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + duration);
        } catch (e) { /* ignore — audio is a non-critical enhancement */ }
    },
    success() {
        this.play(587.33, 'sine', 0.15, 0.08);
        setTimeout(() => this.play(880, 'sine', 0.2, 0.06), 70);
    },
    click() {
        this.play(1200, 'triangle', 0.02, 0.04);
    },
    alert() {
        this.play(220, 'sawtooth', 0.3, 0.08);
    },
    error() {
        this.play(150, 'sawtooth', 0.4, 0.1);
        setTimeout(() => this.play(100, 'sawtooth', 0.3, 0.08), 150);
    }
};
