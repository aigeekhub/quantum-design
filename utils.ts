/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export const generateId = () => Date.now().toString(36) + Math.random().toString(36).substring(2);

let audioCtx: AudioContext | null = null;

const getAudioContext = () => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    // Explicitly resume if suspended (common browser behavior)
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(err => console.error("Failed to resume AudioContext:", err));
    }
    return audioCtx;
};

export const playTacticalFrequency = (freq: number, duration: number = 0.1, type: OscillatorType = 'sine', sweep: boolean = false) => {
    try {
        const ctx = getAudioContext();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        // Add a second oscillator for richness (FM-ish)
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        
        mod.type = 'sine';
        mod.frequency.setValueAtTime(freq * 1.5, now);
        modGain.gain.setValueAtTime(freq * 0.2, now);
        
        if (sweep) {
            osc.frequency.exponentialRampToValueAtTime(freq * 2, now + duration);
            mod.frequency.exponentialRampToValueAtTime(freq * 3, now + duration);
        }
        
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        
        mod.connect(modGain);
        modGain.connect(osc.frequency);
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        osc.start(now);
        mod.start(now);
        osc.stop(now + duration);
        mod.stop(now + duration);
    } catch (e) {
        console.error("Tactical frequency playback failed:", e);
    }
};

export const triggerHaptic = (pattern: number | number[]) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
            navigator.vibrate(pattern);
        } catch (e) {
            // Ignore vibration errors
        }
    }
};

export const playTechSound = (type: 'click' | 'generate' | 'success' | 'hover' | 'error' | 'boot' | 'warp' | 'comms' | 'shield' | 'scanning' | 'tactical' | 'ambient_hum') => {
    try {
        const ctx = getAudioContext();
        const now = ctx.currentTime;
        
        const createOscillator = (freq: number, type: OscillatorType = 'sine', gainVal: number = 0.1) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(gainVal, now);
            osc.connect(gain);
            gain.connect(ctx.destination);
            return { osc, gain };
        };

        if (type === 'click') {
            const { osc, gain } = createOscillator(1200, 'sine', 0.1);
            osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
            const click = createOscillator(3000, 'square', 0.05);
            click.gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
            osc.start(now);
            osc.stop(now + 0.1);
            click.osc.start(now);
            click.osc.stop(now + 0.02);
            triggerHaptic(10);
        } else if (type === 'hover') {
            const { osc, gain } = createOscillator(1600, 'sine', 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.start(now);
            osc.stop(now + 0.05);
        } else if (type === 'generate') {
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(2000, now);
            filter.frequency.exponentialRampToValueAtTime(100, now + 1.2);
            filter.Q.setValueAtTime(15, now);
            const saw = createOscillator(60, 'sawtooth', 0.1);
            saw.osc.disconnect();
            saw.osc.connect(filter);
            filter.connect(saw.gain);
            saw.gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
            saw.osc.start(now);
            saw.osc.stop(now + 1.2);
            for(let i = 0; i < 5; i++) {
                const startTime = now + (i * 0.15);
                const { osc, gain } = createOscillator(2000 + (i * 400), 'sine', 0.03);
                gain.gain.setValueAtTime(0, now);
                gain.gain.setValueAtTime(0.03, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.2);
                osc.start(startTime);
                osc.stop(startTime + 0.2);
            }
            triggerHaptic([40, 20, 40]);
        } else if (type === 'success') {
            const freqs = [880, 1100, 1320, 1760];
            freqs.forEach((freq, i) => {
                const startTime = now + (i * 0.06);
                const { osc, gain } = createOscillator(freq, 'sine', 0.06);
                gain.gain.setValueAtTime(0, now);
                gain.gain.setValueAtTime(0.06, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);
                osc.start(startTime);
                osc.stop(startTime + 0.3);
            });
            triggerHaptic([10, 30, 10]);
        } else if (type === 'error') {
            const { osc, gain } = createOscillator(180, 'sawtooth', 0.1);
            osc.frequency.linearRampToValueAtTime(60, now + 0.4);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
            osc.start(now);
            osc.stop(now + 0.4);
            triggerHaptic([100, 50, 100]);
        } else if (type === 'boot') {
            const rumble = createOscillator(40, 'sawtooth', 0.2);
            rumble.osc.frequency.exponentialRampToValueAtTime(80, now + 2.5);
            rumble.gain.gain.linearRampToValueAtTime(0.3, now + 0.5);
            rumble.gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
            rumble.osc.start(now);
            rumble.osc.stop(now + 2.5);
            const sweep = createOscillator(200, 'sine', 0.1);
            sweep.osc.frequency.exponentialRampToValueAtTime(2000, now + 2);
            sweep.gain.gain.exponentialRampToValueAtTime(0.001, now + 2);
            sweep.osc.start(now);
            sweep.osc.stop(now + 2);
            triggerHaptic([100, 100, 100, 100]);
        } else if (type === 'warp') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(100, now);
            osc.frequency.exponentialRampToValueAtTime(4000, now + 0.8);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.8);
        } else if (type === 'comms') {
            const freqs = [1200, 1600];
            freqs.forEach((f, i) => {
                const { osc, gain } = createOscillator(f, 'sine', 0.05);
                gain.gain.setValueAtTime(0, now);
                gain.gain.setValueAtTime(0.05, now + (i * 0.1));
                gain.gain.exponentialRampToValueAtTime(0.001, now + (i * 0.1) + 0.15);
                osc.start(now + (i * 0.1));
                osc.stop(now + (i * 0.1) + 0.15);
            });
        } else if (type === 'shield') {
            const noise = ctx.createBufferSource();
            const bufferSize = ctx.sampleRate * 0.5;
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            noise.buffer = buffer;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1000, now);
            filter.frequency.exponentialRampToValueAtTime(200, now + 0.5);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            noise.start(now);
            noise.stop(now + 0.5);
        } else if (type === 'scanning') {
            const osc = ctx.createOscillator();
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            const gain = ctx.createGain();
            osc.frequency.setValueAtTime(800, now);
            lfo.frequency.setValueAtTime(15, now);
            lfoGain.gain.setValueAtTime(200, now);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 1);
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            lfo.start(now);
            osc.stop(now + 1);
            lfo.stop(now + 1);
        } else if (type === 'tactical') {
            const { osc, gain } = createOscillator(150, 'square', 0.1);
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.setValueAtTime(100, now + 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
            osc.start(now);
            osc.stop(now + 0.2);
        } else if (type === 'ambient_hum') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(55, now);
            gain.gain.setValueAtTime(0.02, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 2);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 2);
        }
    } catch (e) {}
};
