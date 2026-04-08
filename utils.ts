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
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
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

export const playTechSound = (type: 'click' | 'generate' | 'success' | 'hover' | 'error' | 'boot') => {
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
            // LCARS standard chirp
            const { osc, gain } = createOscillator(880, 'sine', 0.1);
            osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            osc.start(now);
            osc.stop(now + 0.08);
            triggerHaptic(10);
        } else if (type === 'hover') {
            const { osc, gain } = createOscillator(1200, 'sine', 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            osc.start(now);
            osc.stop(now + 0.04);
        } else if (type === 'generate') {
            // Warp Drive Initiation / Major Technological Marvel
            // Layer 1: Low rumble sweep
            const rumble = createOscillator(40, 'sawtooth', 0.15);
            rumble.osc.frequency.exponentialRampToValueAtTime(200, now + 1.5);
            rumble.gain.gain.linearRampToValueAtTime(0.2, now + 0.2);
            rumble.gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
            rumble.osc.start(now);
            rumble.osc.stop(now + 1.5);

            // Layer 2: High frequency processing chirp
            const chirp = createOscillator(1200, 'sine', 0.1);
            chirp.osc.frequency.setValueAtTime(1200, now);
            chirp.osc.frequency.setValueAtTime(1600, now + 0.1);
            chirp.osc.frequency.setValueAtTime(1400, now + 0.2);
            chirp.gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
            chirp.osc.start(now);
            chirp.osc.stop(now + 0.4);

            // Layer 3: Noise burst for "energy"
            const bufferSize = ctx.sampleRate * 0.5;
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = ctx.createBufferSource();
            noise.buffer = buffer;
            const noiseGain = ctx.createGain();
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1000, now);
            filter.frequency.exponentialRampToValueAtTime(3000, now + 0.5);
            noiseGain.gain.setValueAtTime(0.05, now);
            noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
            noise.connect(filter);
            filter.connect(noiseGain);
            noiseGain.connect(ctx.destination);
            noise.start(now);
            noise.stop(now + 0.5);

            triggerHaptic([50, 30, 50]);
        } else if (type === 'success') {
            // Ascending LCARS success sequence
            [660, 880, 1320].forEach((freq, i) => {
                const { osc, gain } = createOscillator(freq, 'sine', 0.08);
                const startTime = now + (i * 0.08);
                osc.frequency.setValueAtTime(freq, startTime);
                gain.gain.setValueAtTime(0, now);
                gain.gain.setValueAtTime(0.08, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.2);
                osc.start(startTime);
                osc.stop(startTime + 0.2);
            });
            triggerHaptic([10, 30, 10]);
        } else if (type === 'error') {
            const { osc, gain } = createOscillator(220, 'square', 0.1);
            osc.frequency.setValueAtTime(220, now);
            osc.frequency.setValueAtTime(110, now + 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.3);
            triggerHaptic([100, 50, 100]);
        } else if (type === 'boot') {
            // Major system initiation sound
            const rumble = createOscillator(30, 'sawtooth', 0.2);
            rumble.osc.frequency.exponentialRampToValueAtTime(100, now + 2);
            rumble.gain.gain.linearRampToValueAtTime(0.3, now + 0.5);
            rumble.gain.gain.exponentialRampToValueAtTime(0.001, now + 2);
            rumble.osc.start(now);
            rumble.osc.stop(now + 2);

            [440, 660, 880, 1320].forEach((freq, i) => {
                const { osc, gain } = createOscillator(freq, 'sine', 0.1);
                const startTime = now + (i * 0.15);
                osc.frequency.setValueAtTime(freq, startTime);
                gain.gain.setValueAtTime(0, now);
                gain.gain.setValueAtTime(0.1, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);
                osc.start(startTime);
                osc.stop(startTime + 0.4);
            });
            triggerHaptic([100, 100, 100, 100]);
        }
    } catch (e) {
        // Ignore audio errors
    }
};
