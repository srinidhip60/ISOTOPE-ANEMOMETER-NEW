(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  const STATE = Object.freeze({
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAMEOVER: 'GAMEOVER'
  });

  /**
   * Main G1600 Isotope Anemometer game controller: manages the canvas,
   * delta-time loop, chamber spawning, collision sampling, and DOM HUD.
   */
  class Game {
    constructor(canvas, assets) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.assets = assets;

      this.input = new G1600.InputHandler(canvas);
      this.audio = new G1600.AudioSynth();
      this.windField = new G1600.WindField(
        G1600.CONFIG.LOGICAL_WIDTH,
        G1600.CONFIG.LOGICAL_HEIGHT
      );
      this.effects = new G1600.ParticleEffects();
      this.probe = new G1600.Anemometer(
        G1600.CONFIG.LOGICAL_WIDTH / 2,
        G1600.CONFIG.LOGICAL_HEIGHT / 2
      );

      this.isotopeDefs = this.assets.getIsotopeDefs();
      this.isotopes = [];
      this.state = STATE.MENU;

      this.score = 0;
      this.samplesCollected = 0;
      this.level = 1;
      this.stability = G1600.CONFIG.CHAMBER.INITIAL_STABILITY;
      this.spawnTimer = 0;
      this.lastTimestamp = 0;
      this.rafId = null;

      this._bindDom();
      this._configureCanvasResolution();
      window.addEventListener('resize', () => this._configureCanvasResolution());

      // Seed ambient menu particles so the canvas looks alive immediately
      this._seedAmbientIsotopes(12);
      this._syncOverlays();
      this._updateHud(0);
    }

    _bindDom() {
      this.dom = {
        score: document.getElementById('hud-score'),
        level: document.getElementById('hud-level'),
        rpm: document.getElementById('hud-rpm'),
        wind: document.getElementById('hud-wind'),
        stabilityText: document.getElementById('hud-stability-text'),
        stabilityFill: document.getElementById('hud-stability-fill'),
        pulse: document.getElementById('hud-pulse'),
        statusLine: document.getElementById('status-line'),
        btnAudio: document.getElementById('btn-audio'),
        btnPause: document.getElementById('btn-pause'),
        overlayMenu: document.getElementById('overlay-menu'),
        overlayPause: document.getElementById('overlay-pause'),
        overlayGameover: document.getElementById('overlay-gameover'),
        finalScore: document.getElementById('final-score'),
        finalSamples: document.getElementById('final-samples'),
        finalRpm: document.getElementById('final-rpm')
      };

      document.getElementById('btn-start').addEventListener('click', () => this.startNewGame());
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-restart-pause').addEventListener('click', () => this.startNewGame());
      document.getElementById('btn-restart').addEventListener('click', () => this.startNewGame());

      this.dom.btnPause.addEventListener('click', () => this.togglePause());
      this.dom.btnAudio.addEventListener('click', () => this.toggleAudio());
    }

    _configureCanvasResolution() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = G1600.CONFIG;
      this.canvas.width = Math.round(LOGICAL_WIDTH * dpr);
      this.canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _seedAmbientIsotopes(count) {
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = G1600.CONFIG;
      for (let i = 0; i < count; i++) {
        const def = G1600.MathUtils.weightedPick(this.isotopeDefs);
        this.isotopes.push(
          new G1600.IsotopeParticle(
            def,
            Math.random() * LOGICAL_WIDTH,
            Math.random() * LOGICAL_HEIGHT
          )
        );
      }
    }

    start() {
      if (this.rafId !== null) return;
      this.lastTimestamp = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastTimestamp) / 1000;
        this.lastTimestamp = now;
        const dt = Math.min(rawDt, G1600.CONFIG.MAX_DELTA_SEC);

        this._processGlobalShortcuts();
        this.update(dt);
        this.render();

        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    startNewGame() {
      this.audio.unlock();
      this.score = 0;
      this.samplesCollected = 0;
      this.level = 1;
      this.stability = G1600.CONFIG.CHAMBER.INITIAL_STABILITY;
      this.spawnTimer = 0.2;
      this.isotopes = [];
      this.effects.reset();
      this.windField.reset();
      this.probe.reset(
        G1600.CONFIG.LOGICAL_WIDTH / 2,
        G1600.CONFIG.LOGICAL_HEIGHT / 2
      );
      this._seedAmbientIsotopes(8);

      this.state = STATE.PLAYING;
      this._setStatus('CHAMBER ACTIVE // CAPTURE STABLE ISOTOPES');
      this._syncOverlays();
    }

    togglePause() {
      if (this.state === STATE.PLAYING) {
        this.state = STATE.PAUSED;
        this._setStatus('CHAMBER HOLD // SIMULATION PAUSED');
      } else if (this.state === STATE.PAUSED) {
        this.state = STATE.PLAYING;
        this._setStatus('CHAMBER ACTIVE // TELEMETRY RESUMED');
      }
      this._syncOverlays();
    }

    toggleAudio() {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.dom.btnAudio.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
    }

    _processGlobalShortcuts() {
      if (this.input.consumeAction('muteRequested')) {
        this.toggleAudio();
      }
      if (this.input.consumeAction('pauseRequested')) {
        if (this.state === STATE.PLAYING || this.state === STATE.PAUSED) {
          this.togglePause();
        }
      }
    }

    _syncOverlays() {
      this.dom.overlayMenu.hidden = this.state !== STATE.MENU;
      this.dom.overlayPause.hidden = this.state !== STATE.PAUSED;
      this.dom.overlayGameover.hidden = this.state !== STATE.GAMEOVER;
      this.dom.btnPause.textContent = this.state === STATE.PAUSED ? 'RESUME' : 'PAUSE';

      if (this.state === STATE.GAMEOVER) {
        this.dom.finalScore.textContent = String(this.score);
        this.dom.finalSamples.textContent = String(this.samplesCollected);
        this.dom.finalRpm.textContent = String(this.probe.peakRpm);
      }
    }

    _setStatus(text) {
      if (this.dom.statusLine) {
        this.dom.statusLine.textContent = `STATUS: ${text}`;
      }
    }

    _spawnIsotope() {
      if (this.isotopes.length >= G1600.CONFIG.CHAMBER.MAX_ISOTOPES) return;

      const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = G1600.CONFIG;
      const flow = this.windField.sampleAt(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);

      // Spawn along the upwind boundary so particles ride the wind stream across the chamber
      let x;
      let y;
      if (Math.abs(flow.vx) >= Math.abs(flow.vy)) {
        x = flow.vx >= 0 ? -18 : LOGICAL_WIDTH + 18;
        y = G1600.MathUtils.randomRange(24, LOGICAL_HEIGHT - 24);
      } else {
        x = G1600.MathUtils.randomRange(24, LOGICAL_WIDTH - 24);
        y = flow.vy >= 0 ? -18 : LOGICAL_HEIGHT + 18;
      }

      const def = G1600.MathUtils.weightedPick(this.isotopeDefs);
      this.isotopes.push(new G1600.IsotopeParticle(def, x, y));
    }

    update(dt) {
      if (this.state === STATE.PAUSED) return;

      const isPlaying = this.state === STATE.PLAYING;
      this.windField.update(dt, isPlaying ? this.level : 1);
      const localFlow = this.probe.update(dt, this.input, this.windField, isPlaying);

      if (isPlaying && this.input.consumeAction('pulseRequested')) {
        this.audio.unlock();
        if (this.probe.triggerPulse()) {
          this.audio.playPulse();
          this._setStatus('CALIBRATION PULSE DISCHARGED');
        }
      } else if (!isPlaying) {
        this.input.consumeAction('pulseRequested');
      }

      // Update isotopes & check spawning
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnIsotope();
        const cfg = G1600.CONFIG.CHAMBER;
        const nextInterval = Math.max(
          cfg.MIN_SPAWN_INTERVAL,
          cfg.BASE_SPAWN_INTERVAL - (this.level - 1) * 0.06
        );
        this.spawnTimer = nextInterval;
      }

      for (let i = this.isotopes.length - 1; i >= 0; i--) {
        const iso = this.isotopes[i];
        iso.update(dt, this.windField);

        if (isPlaying && iso.active) {
          this._handleProbeInteraction(iso);
        }

        if (!iso.active) {
          this.isotopes.splice(i, 1);
        }
      }

      this.effects.update(dt);

      if (isPlaying) {
        const drift = G1600.CONFIG.CHAMBER.PASSIVE_DRIFT_PER_SEC + (this.level - 1) * 0.25;
        this.stability = G1600.MathUtils.clamp(this.stability - drift * dt, 0, 100);

        if (this.stability <= 0) {
          this.state = STATE.GAMEOVER;
          this.audio.playHazard();
          this._setStatus('CONTAINMENT DRIFT // RECALIBRATION REQUIRED');
          this._syncOverlays();
        }
      }

      this._updateHud(localFlow.speed);
    }

    _handleProbeInteraction(iso) {
      const dist = G1600.MathUtils.distance(this.probe.x, this.probe.y, iso.x, iso.y);
      const cfg = G1600.CONFIG.PROBE;

      // Active pulse neutralizes hazards and expands capture radius
      if (this.probe.isPulsing() && dist <= cfg.PULSE_RADIUS + iso.radius) {
        if (iso.def.hazard) {
          iso.active = false;
          this.score += 15;
          this.effects.emitBurst(iso.x, iso.y, '#99f6e4', 14);
          this.effects.emitLabel(iso.x, iso.y - 8, 'PURGED +15', '#99f6e4');
          return;
        }
      }

      if (dist <= cfg.CAPTURE_RADIUS + iso.radius * 0.6) {
        iso.active = false;

        if (iso.def.hazard) {
          this.score = Math.max(0, this.score + iso.def.points);
          this.stability = G1600.MathUtils.clamp(this.stability + iso.def.stabilityDelta, 0, 100);
          this.audio.playHazard();
          this.effects.emitBurst(iso.x, iso.y, iso.def.color, 18);
          this.effects.emitLabel(iso.x, iso.y - 10, `${iso.def.id} HAZARD!`, '#fb7185');
          this._setStatus(`WARNING: ${iso.def.name.toUpperCase()} CONTAMINATION`);
        } else {
          this.score += iso.def.points;
          this.samplesCollected += 1;
          this.stability = G1600.MathUtils.clamp(this.stability + iso.def.stabilityDelta, 0, 100);
          this.audio.playSample(iso.def.points);
          this.effects.emitBurst(iso.x, iso.y, iso.def.color, 10);
          this.effects.emitLabel(iso.x, iso.y - 8, `+${iso.def.points}`, iso.def.color);

          const nextLevel = 1 + Math.floor(this.score / G1600.CONFIG.CHAMBER.POINTS_PER_LEVEL);
          if (nextLevel > this.level) {
            this.level = nextLevel;
            this.audio.playLevelUp();
            this._setStatus(`LEVEL ${this.level} // TURBULENCE INTENSIFYING`);
          }
        }
      }
    }

    _updateHud(windSpeedPx) {
      this.dom.score.textContent = String(this.score).padStart(4, '0');
      this.dom.level.textContent = String(this.level).padStart(2, '0');
      this.dom.rpm.textContent = `${this.probe.rpm} RPM`;
      this.dom.wind.textContent = `${(windSpeedPx / 12).toFixed(1)} m/s`;

      const pct = Math.round(this.stability);
      this.dom.stabilityText.textContent = `${pct}%`;
      this.dom.stabilityFill.style.width = `${pct}%`;
      this.dom.stabilityFill.classList.toggle('warning', pct <= 50 && pct > 25);
      this.dom.stabilityFill.classList.toggle('critical', pct <= 25);

      if (this.probe.pulseCooldown <= 0) {
        this.dom.pulse.textContent = 'READY';
        this.dom.pulse.style.color = '#38bdf8';
      } else {
        this.dom.pulse.textContent = `${this.probe.pulseCooldown.toFixed(1)}s`;
        this.dom.pulse.style.color = '#7fa3b8';
      }
    }

    _renderChamberGrid(ctx) {
      const { LOGICAL_WIDTH, LOGICAL_HEIGHT, GRID_STEP, COLORS } = G1600.CONFIG;

      ctx.fillStyle = COLORS.BACKGROUND;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      ctx.strokeStyle = COLORS.GRID;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = GRID_STEP; x < LOGICAL_WIDTH; x += GRID_STEP) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, LOGICAL_HEIGHT);
      }
      for (let y = GRID_STEP; y < LOGICAL_HEIGHT; y += GRID_STEP) {
        ctx.moveTo(0, y);
        ctx.lineTo(LOGICAL_WIDTH, y);
      }
      ctx.stroke();

      // Central calibration crosshair & rings
      const cx = LOGICAL_WIDTH / 2;
      const cy = LOGICAL_HEIGHT / 2;
      ctx.strokeStyle = COLORS.GRID_MAJOR;
      ctx.beginPath();
      ctx.arc(cx, cy, 120, 0, Math.PI * 2);
      ctx.arc(cx, cy, 240, 0, Math.PI * 2);
      ctx.moveTo(cx - 260, cy);
      ctx.lineTo(cx + 260, cy);
      ctx.moveTo(cx, cy - 260);
      ctx.lineTo(cx, cy + 260);
      ctx.stroke();
    }

    render() {
      const ctx = this.ctx;
      this._renderChamberGrid(ctx);
      this.windField.render(ctx);

      for (const iso of this.isotopes) {
        iso.render(ctx);
      }

      this.probe.render(ctx);
      this.effects.render(ctx);
    }
  }

  G1600.Game = Game;
})();
