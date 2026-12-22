(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Lightweight procedural Web Audio synthesizer for Geiger ticks,
   * calibration pulses, and hazard alerts (no external audio assets required).
   */
  class AudioSynth {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.masterVolume = 0.8;
      this.lastRotorStepMs = 0;
      this.lastBalanceChimeMs = 0;
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.ctx = new AudioContextClass();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      return this.muted;
    }

    setVolume(volumePercent) {
      const clamped = Math.max(0, Math.min(100, Number(volumePercent) || 0));
      this.masterVolume = clamped / 100;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _playTone({ freq, endFreq = freq, duration = 0.1, type = 'sine', gain = 0.08 }) {
      if (this.muted || this.masterVolume <= 0 || !this.ctx || this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      const scaledGain = Math.max(0.0002, gain * this.masterVolume);

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      amp.gain.setValueAtTime(scaledGain, now);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(amp);
      amp.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    }

    playSample(points) {
      const base = points >= 40 ? 740 : points >= 20 ? 580 : 460;
      this._playTone({ freq: base, endFreq: base * 1.35, duration: 0.09, type: 'triangle', gain: 0.07 });
    }

    playHazard() {
      this._playTone({ freq: 190, endFreq: 85, duration: 0.2, type: 'sawtooth', gain: 0.09 });
    }

    playPulse() {
      this._playTone({ freq: 320, endFreq: 920, duration: 0.22, type: 'sine', gain: 0.09 });
    }

    playLevelUp() {
      this._playTone({ freq: 523.25, endFreq: 783.99, duration: 0.24, type: 'triangle', gain: 0.08 });
    }

    playLimitClick() {
      this._playTone({ freq: 240, endFreq: 130, duration: 0.05, type: 'square', gain: 0.045 });
    }

    playSelectTick() {
      this._playTone({ freq: 660, endFreq: 760, duration: 0.045, type: 'sine', gain: 0.04 });
    }

    playButtonClick() {
      this._playTone({ freq: 520, endFreq: 680, duration: 0.038, type: 'triangle', gain: 0.045 });
    }

    playRotorStep() {
      const now = performance.now();
      if (now - this.lastRotorStepMs < 75) return;
      this.lastRotorStepMs = now;
      this._playTone({ freq: 340, endFreq: 410, duration: 0.028, type: 'sine', gain: 0.026 });
    }

    playGaugeBalance() {
      const now = performance.now();
      if (now - this.lastBalanceChimeMs < 220) return;
      this.lastBalanceChimeMs = now;
      this._playTone({ freq: 698.46, endFreq: 880, duration: 0.12, type: 'sine', gain: 0.065 });
    }

    playParticleWarning() {
      this._playTone({ freq: 440, endFreq: 350, duration: 0.09, type: 'triangle', gain: 0.055 });
      setTimeout(() => {
        this._playTone({ freq: 440, endFreq: 350, duration: 0.09, type: 'triangle', gain: 0.05 });
      }, 95);
    }

    playObstacleDeflect() {
      this._playTone({ freq: 260, endFreq: 140, duration: 0.14, type: 'triangle', gain: 0.08 });
    }

    playFailure() {
      this._playTone({ freq: 240, endFreq: 110, duration: 0.24, type: 'sawtooth', gain: 0.075 });
      setTimeout(() => {
        this._playTone({ freq: 165, endFreq: 75, duration: 0.34, type: 'triangle', gain: 0.085 });
      }, 150);
    }

    playVictory() {
      this._playTone({ freq: 523.25, endFreq: 659.25, duration: 0.14, type: 'triangle', gain: 0.09 });
      setTimeout(() => {
        this._playTone({ freq: 659.25, endFreq: 1046.5, duration: 0.28, type: 'triangle', gain: 0.1 });
      }, 110);
    }

    playFinalVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        setTimeout(() => {
          this._playTone({
            freq,
            endFreq: freq * 1.02,
            duration: i === notes.length - 1 ? 0.48 : 0.16,
            type: 'triangle',
            gain: 0.1
          });
        }, i * 115);
      });
    }
  }

  G1600.AudioSynth = AudioSynth;
})();
