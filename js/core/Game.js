(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  const STATE = Object.freeze({
    MENU: 'MENU',
    TRANSITION: 'TRANSITION',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    FINAL_SEQUENCE: 'FINAL_SEQUENCE',
    VICTORY: 'VICTORY',
    GAMEOVER: 'GAMEOVER'
  });

  /**
   * Main G1600 Isotope Anemometer game controller: manages the canvas,
   * delta-time loop, animated scientific background, chamber spawning,
   * collision sampling, and DOM HUD.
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
      this.temperature = new G1600.TemperatureSystem();
      this.currentThermalState = this.temperature.getState();
      this.lab = new G1600.CyclotronLab(
        G1600.CONFIG.LOGICAL_WIDTH,
        G1600.CONFIG.LOGICAL_HEIGHT
      );
      this.effects = new G1600.ParticleEffects();
      this.trails = new G1600.RadioactiveTrails();
      this.obstacles = new G1600.TrailObstacles();
      this.tutorial = new G1600.TutorialGuide();
      this.probe = new G1600.Anemometer(
        G1600.CONFIG.LOGICAL_WIDTH / 2,
        G1600.CONFIG.LOGICAL_HEIGHT / 2
      );

      this.isotopeDefs = this.assets.getIsotopeDefs();
      this.isotopes = [];
      this.state = STATE.MENU;

      this.activeSector = G1600.CONFIG.SECTORS[0];
      this.pendingTransitionSector = G1600.CONFIG.SECTORS[0];
      this.progression = new G1600.ProgressionManager();
      this.streamlinesEnabled = true;
      this.ambientClock = 0;

      this.score = 0;
      this.samplesCollected = 0;
      this.level = 1;
      this.baseLevel = 1;
      this.stability = G1600.CONFIG.CHAMBER.INITIAL_STABILITY;
      this.spawnTimer = 0;
      this.finalSequence = {
        elapsed: 0,
        duration: 2.8,
        waveTimer: 0,
        puzzleSnapshot: null
      };
      this.lastTimestamp = 0;
      this.rafId = null;

      this._bindDom();
      this.menu = new G1600.MenuController({
        progression: this.progression,
        onStartGame: (sector) => this.startNewGame(sector),
        onSettingsChanged: (settings) => this.applySettings(settings)
      });
      this.applySettings(this.menu.getSettings());

      this._configureCanvasResolution();
      window.addEventListener('resize', () => {
        this._configureCanvasResolution();
        if (this.state === STATE.PAUSED) {
          this.render();
        }
      });

      this._seedAmbientIsotopes(14);
      this._syncOverlays();
      this._updateHud(0);
    }

    _bindDom() {
      this.dom = {
        score: document.getElementById('hud-score'),
        level: document.getElementById('hud-level'),
        timer: document.getElementById('hud-timer'),
        rotorAngle: document.getElementById('hud-rotor-angle'),
        rpm: document.getElementById('hud-rpm'),
        towerA: document.getElementById('hud-tower-a'),
        towerB: document.getElementById('hud-tower-b'),
        towerDelta: document.getElementById('hud-tower-delta'),
        wind: document.getElementById('hud-wind'),
        stabilityText: document.getElementById('hud-stability-text'),
        stabilityFill: document.getElementById('hud-stability-fill'),
        tempPhase: document.getElementById('hud-temp-phase'),
        tempValue: document.getElementById('hud-temp-value'),
        tempFill: document.getElementById('hud-temp-fill'),
        tempMarker: document.getElementById('hud-temp-marker'),
        tempTrack: document.getElementById('hud-temp-track'),
        intensity: document.getElementById('hud-intensity'),
        intensityFill: document.getElementById('hud-intensity-fill'),
        equilibrium: document.getElementById('hud-equilibrium'),
        objective: document.getElementById('hud-objective'),
        pulse: document.getElementById('hud-pulse'),
        statusLine: document.getElementById('status-line'),
        btnAudio: document.getElementById('btn-audio'),
        btnPause: document.getElementById('btn-pause'),
        btnResumeHud: document.getElementById('btn-resume-hud'),
        btnRestartHud: document.getElementById('btn-restart-hud'),
        btnCycleRotor: document.getElementById('btn-cycle-rotor'),
        overlayMenu: document.getElementById('overlay-menu'),
        overlayTransition: document.getElementById('overlay-transition'),
        overlayPause: document.getElementById('overlay-pause'),
        overlayVictory: document.getElementById('overlay-victory'),
        overlayGameover: document.getElementById('overlay-gameover'),
        transitionBadge: document.getElementById('transition-badge'),
        transitionTitle: document.getElementById('transition-title'),
        transitionDesc: document.getElementById('transition-desc'),
        transitionRotors: document.getElementById('transition-rotors'),
        transitionTimer: document.getElementById('transition-timer'),
        transitionTolerance: document.getElementById('transition-tolerance'),
        victoryBadge: document.getElementById('victory-badge'),
        victoryTitle: document.getElementById('victory-title'),
        victoryBestTag: document.getElementById('victory-best-tag'),
        bdBase: document.getElementById('bd-base'),
        bdClear: document.getElementById('bd-clear'),
        bdStability: document.getElementById('bd-stability'),
        bdPrecision: document.getElementById('bd-precision'),
        victoryScore: document.getElementById('victory-score'),
        victoryTime: document.getElementById('victory-time'),
        victoryDelta: document.getElementById('victory-delta'),
        victorySubtitle: document.getElementById('victory-subtitle'),
        btnNextSector: document.getElementById('btn-next-sector'),
        gameoverBadge: document.getElementById('gameover-badge'),
        gameoverTitle: document.getElementById('gameover-title'),
        gameoverDesc: document.getElementById('gameover-desc'),
        finalScore: document.getElementById('final-score'),
        finalSamples: document.getElementById('final-samples'),
        finalRpm: document.getElementById('final-rpm')
      };

      document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-restart-pause').addEventListener('click', () => {
        this.startNewGame(this.activeSector);
      });
      document.getElementById('btn-restart').addEventListener('click', () => {
        this.startNewGame(this.activeSector);
      });
      document.getElementById('btn-replay-victory').addEventListener('click', () => {
        this.startNewGame(this.activeSector);
      });
      document.getElementById('btn-next-sector').addEventListener('click', () => {
        this.startNextSector();
      });
      document.getElementById('btn-menu-pause').addEventListener('click', () => this.returnToMenu());
      document.getElementById('btn-menu-victory').addEventListener('click', () => this.returnToMenu());
      document.getElementById('btn-menu-gameover').addEventListener('click', () => this.returnToMenu());
      document.getElementById('btn-engage-sector').addEventListener('click', () => {
        this.startNewGame(this.pendingTransitionSector);
      });
      document.getElementById('btn-menu-transition').addEventListener('click', () => {
        this.returnToMenu();
      });

      this.dom.btnPause.addEventListener('click', () => {
        this.pauseGame();
        this.dom.btnPause.blur();
      });
      this.dom.btnResumeHud.addEventListener('click', () => {
        this.resumeGame();
        this.dom.btnResumeHud.blur();
      });
      this.dom.btnRestartHud.addEventListener('click', () => {
        this.startNewGame(this.activeSector);
        this.dom.btnRestartHud.blur();
      });
      this.dom.btnAudio.addEventListener('click', () => {
        this.toggleAudio();
        this.dom.btnAudio.blur();
      });

      // Global subtle button click sound across menu, HUD, and overlays
      document.addEventListener('click', (event) => {
        const btn = event.target && event.target.closest('button');
        if (!btn || btn.disabled || btn.id === 'btn-audio' || btn.id === 'btn-cycle-rotor') {
          return;
        }
        this.audio.unlock();
        this.audio.playButtonClick();
      });
      this.dom.btnCycleRotor.addEventListener('click', () => {
        if (this.state === STATE.PLAYING) {
          const nextIdx = (this.lab.selectedRotorIndex + 1) % this.lab.rotors.length;
          const r = this.lab.selectRotor(nextIdx);
          this.audio.unlock();
          this.audio.playSelectTick();
          if (r) {
            this._setStatus(`${r.id} SELECTED (${r.getAngleDegrees()}°) // DRAG OR Q/E TO ROTATE`);
          }
          this._updateHud(0, this.lab.puzzle.snapshot);
        }
        this.dom.btnCycleRotor.blur();
      });
    }

    applySettings(settings) {
      this.audio.setMuted(!settings.audioEnabled);
      this.audio.setVolume(settings.volume);
      this.streamlinesEnabled = Boolean(settings.streamlinesEnabled);
      this.input.setPointerEnabled(settings.inputMode !== 'keyboard');
      this.dom.btnAudio.textContent = settings.audioEnabled ? 'SOUND: ON' : 'SOUND: OFF';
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
        if (this.state !== STATE.PAUSED) {
          this.update(dt);
          this.render();
        }

        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    startNewGame(sector = this.menu.getSelectedSector()) {
      this.audio.unlock();
      this.input.clearActions();
      this.activeSector = sector || G1600.CONFIG.SECTORS[0];
      this.score = 0;
      this.samplesCollected = 0;
      this.baseLevel = this.activeSector.startLevel;
      this.level = this.baseLevel;
      this.stability = G1600.CONFIG.CHAMBER.INITIAL_STABILITY;
      this.spawnTimer = 0.2;
      this.finalSequence.elapsed = 0;
      this.finalSequence.waveTimer = 0;
      this.finalSequence.puzzleSnapshot = null;
      this.isotopes = [];
      this.effects.reset();
      this.trails.reset();
      this.obstacles.reset(this.activeSector);
      this.windField.reset(this.activeSector);
      this.temperature.reset(this.activeSector);
      this.currentThermalState = this.temperature.getState();
      this.lab.resetRotors(this.activeSector);
      this.tutorial.start(this.activeSector);
      this.probe.reset(
        G1600.CONFIG.LOGICAL_WIDTH / 2,
        G1600.CONFIG.LOGICAL_HEIGHT / 2
      );
      this._seedAmbientIsotopes(8);

      this.state = STATE.PLAYING;
      this._setStatus(
        this.activeSector.isTutorial
          ? 'TUTORIAL ROOM // ROTATE ROTORS TO EQUALIZE TOWER GAUGES'
          : `${this.activeSector.code} ACTIVE // ${this.activeSector.name.toUpperCase()}`
      );
      this._syncOverlays();
      this._updateHud(0, this.lab.puzzle.snapshot);
    }

    startNextSector() {
      const sectors = G1600.CONFIG.SECTORS;
      const curIdx = sectors.findIndex((s) => s.id === this.activeSector.id);
      const nextSector = curIdx >= 0 && curIdx < sectors.length - 1 ? sectors[curIdx + 1] : sectors[0];
      this.menu.selectSector(nextSector.id);
      this.openLevelTransition(nextSector);
    }

    openLevelTransition(sector) {
      this.input.clearActions();
      this.pendingTransitionSector = sector;
      this.activeSector = sector;
      this.state = STATE.TRANSITION;
      this.lab.clearInteractionState();
      this.tutorial.hide();
      this.windField.reset(sector);
      this.temperature.reset(sector);
      this.lab.resetRotors(sector);

      const rotorCount = sector.extraRotors ? 6 : 4;
      const tol = (sector.targetToleranceMs ?? G1600.CONFIG.PUZZLE.TARGET_TOLERANCE_MS).toFixed(2);
      this.dom.transitionBadge.textContent = `${sector.code} // ${sector.difficulty}`;
      this.dom.transitionTitle.textContent = sector.name;
      this.dom.transitionDesc.textContent = sector.description;
      this.dom.transitionRotors.textContent = `${rotorCount} ROTORS`;
      this.dom.transitionTimer.textContent = sector.timeLimitSec ? `${sector.timeLimitSec}s` : 'UNTIMED';
      this.dom.transitionTolerance.textContent = `±${tol}`;

      this._setStatus(`${sector.code} STANDBY // REVIEW BRIEFING TO ENGAGE`);
      this._syncOverlays();
      this._updateHud(0, this.lab.puzzle.snapshot);
    }

    returnToMenu() {
      this.input.clearActions();
      this.state = STATE.MENU;
      this.lab.clearInteractionState();
      this.tutorial.hide();
      this.menu.showView('home');
      this._setStatus('STANDBY // SELECT SECTOR OR INITIALIZE PROBE');
      this._syncOverlays();
    }

    pauseGame() {
      if (this.state !== STATE.PLAYING) return;
      this.state = STATE.PAUSED;
      this.lab.clearInteractionState();
      this._setStatus('CHAMBER HOLD // SIMULATION PAUSED');
      this._syncOverlays();
      this._updateHud(0, this.lab.puzzle.snapshot);
    }

    resumeGame() {
      if (this.state !== STATE.PAUSED) return;
      this.state = STATE.PLAYING;
      this._setStatus(`${this.activeSector.code} ACTIVE // TELEMETRY RESUMED`);
      this._syncOverlays();
      this._updateHud(0, this.lab.puzzle.snapshot);
    }

    togglePause() {
      if (this.state === STATE.PLAYING) {
        this.pauseGame();
      } else if (this.state === STATE.PAUSED) {
        this.resumeGame();
      }
    }

    toggleAudio() {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.dom.btnAudio.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      if (this.menu) {
        this.menu.syncAudioToggle(!muted);
      }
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
      this.dom.overlayTransition.hidden = this.state !== STATE.TRANSITION;
      this.dom.overlayPause.hidden = this.state !== STATE.PAUSED;
      this.dom.overlayVictory.hidden = this.state !== STATE.VICTORY;
      this.dom.overlayGameover.hidden = this.state !== STATE.GAMEOVER;

      this.dom.btnPause.disabled = this.state !== STATE.PLAYING;
      this.dom.btnResumeHud.disabled = this.state !== STATE.PAUSED;
      this.dom.btnRestartHud.disabled =
        this.state === STATE.MENU ||
        this.state === STATE.TRANSITION ||
        this.state === STATE.FINAL_SEQUENCE;
      this.dom.btnCycleRotor.disabled = this.state !== STATE.PLAYING;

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

      let x;
      let y;
      if (Math.abs(flow.vx) >= Math.abs(flow.vy)) {
        x = flow.vx >= 0 ? -18 : LOGICAL_WIDTH + 18;
        y = G1600.MathUtils.randomRange(24, LOGICAL_HEIGHT - 24);
      } else {
        x = G1600.MathUtils.randomRange(24, LOGICAL_WIDTH - 24);
        y = flow.vy >= 0 ? -18 : LOGICAL_HEIGHT + 18;
      }

      let pool;
      if (this.state === STATE.PLAYING && this.activeSector.allowHazards === false) {
        pool = this.isotopeDefs.filter((d) => !d.hazard);
      } else if (this.state === STATE.PLAYING && this.activeSector.hazardWeightMultiplier) {
        const mult = this.activeSector.hazardWeightMultiplier;
        pool = this.isotopeDefs.map((d) => (d.hazard ? { ...d, weight: d.weight * mult } : d));
      } else {
        pool = this.isotopeDefs;
      }
      const def = G1600.MathUtils.weightedPick(pool);
      this.isotopes.push(new G1600.IsotopeParticle(def, x, y));
    }

    update(dt) {
      if (this.state === STATE.PAUSED) return;

      this.ambientClock += dt;
      const isPlaying = this.state === STATE.PLAYING;
      const activeSector = isPlaying ? this.activeSector : this.menu.getSelectedSector();
      const activeLevel = isPlaying ? this.level : activeSector.startLevel;
      const balancedGauges = isPlaying ? this.lab.getBalancedGaugeCount() : 0;
      const sectorTurbulence = activeSector.turbulenceScale ?? 1.0;
      const turbulenceFactor = isPlaying
        ? sectorTurbulence * (1 - balancedGauges * 0.06)
        : 1.0;

      this.currentThermalState = this.temperature.update(dt, activeLevel, balancedGauges);
      this.windField.update(dt, activeLevel, turbulenceFactor, this.currentThermalState);
      const rotorFeedback = this.lab.update(
        dt,
        this.windField,
        this.input,
        isPlaying,
        this.audio,
        this.canvas,
        activeLevel,
        activeSector,
        this.currentThermalState
      );

      if (isPlaying) {
        this.tutorial.update(
          rotorFeedback.puzzle,
          this.lab.gauges,
          this.lab.puzzle.hasAdjustedRotor
        );
      }

      // Keep main probe steady while actively grabbing/dragging a rotor gimbal
      if (rotorFeedback.grabbedRotor || rotorFeedback.isDraggingRotor) {
        this.input.pointer.active = false;
      }

      // Gentle autonomous orbital preview while on the menu or transition briefing
      if (this.state === STATE.MENU || this.state === STATE.TRANSITION) {
      if (this.state === STATE.MENU) {
        const cx = G1600.CONFIG.LOGICAL_WIDTH / 2;
        const cy = G1600.CONFIG.LOGICAL_HEIGHT / 2;
        this.probe.x = cx + Math.cos(this.ambientClock * 0.45) * 185;
        this.probe.y = cy + Math.sin(this.ambientClock * 0.7) * 95;
      }

      const allowProbeSteering = isPlaying && !rotorFeedback.isDraggingRotor;
      const localFlow = this.probe.update(dt, this.input, this.windField, allowProbeSteering);

      const allowObstacles = isPlaying && activeSector.allowObstacles !== false;
      const obsEvents = this.obstacles.update(
        dt,
        activeLevel,
        this.trails,
        allowObstacles,
        activeSector
      );
      if (isPlaying && obsEvents && obsEvents.spawnedWarning) {
        this.audio.playParticleWarning();
      }

      if (isPlaying) {
        const obsHit = this.obstacles.resolveProbeCollision(this.probe);
        if (obsHit.collided) {
          this.probe.triggerDeflectFlash();
          if (obsHit.penalized) {
            const cost = G1600.CONFIG.OBSTACLES.COLLISION_STABILITY_COST;
            if (this.stability > 8) {
              this.stability = Math.max(8, this.stability - cost);
            }
            this.audio.playObstacleDeflect();
            this.effects.emitBurst(obsHit.contactX, obsHit.contactY, '#fb923c', 10);
            this.effects.emitLabel(obsHit.contactX, obsHit.contactY - 12, 'ROUTE BLOCKED', '#fb923c');
            this._setStatus(`${obsHit.routeId} BLOCKED // BYPASS OR PULSE TO CLEAR`);
          }
        }
      }

      if (rotorFeedback.limitHitRotor) {
        this._setStatus(`${rotorFeedback.limitHitRotor.id} ROTATION LIMIT REACHED (±135°)`);
      } else if (rotorFeedback.selectedRotor) {
        const r = rotorFeedback.selectedRotor;
        this._setStatus(`${r.id} SELECTED (${r.getAngleDegrees()}°) // DRAG OR Q/E TO ROTATE`);
      }

      const pulseFromClick = rotorFeedback.clickedEmptyCanvas && this.input.pointerEnabled;
      const pulseFromKey = this.input.consumeAction('pulseRequested');
      if (isPlaying && (pulseFromKey || pulseFromClick)) {
        this.audio.unlock();
        if (this.probe.triggerPulse()) {
          this.temperature.addPulseHeat();
          this.trails.emitDecayBurst(this.probe.x, this.probe.y, '#67e8f9', 18, 0.55, 1.35);
          const clearedRoutes = this.obstacles.disperseNearPoint(
            this.probe.x,
            this.probe.y,
            G1600.CONFIG.PROBE.PULSE_RADIUS
          );
          if (clearedRoutes > 0) {
            const bonus = clearedRoutes * 20;
            this.score += bonus;
            this.effects.emitLabel(this.probe.x, this.probe.y - 24, `ROUTE CLEARED +${bonus}`, '#67e8f9');
            this._setStatus('TRAIL OBSTACLE DISPERSED');
          } else {
            this._setStatus('CALIBRATION PULSE DISCHARGED');
          }
          this.audio.playPulse();
        }
      }

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnIsotope();
        const cfg = G1600.CONFIG.CHAMBER;
        const nextInterval = Math.max(
          cfg.MIN_SPAWN_INTERVAL,
          cfg.BASE_SPAWN_INTERVAL - (activeLevel - 1) * 0.06
        );
        this.spawnTimer = nextInterval;
      }

      for (let i = this.isotopes.length - 1; i >= 0; i--) {
        const iso = this.isotopes[i];
        iso.update(dt, this.windField, this.trails);

        if (isPlaying && iso.active) {
          this.obstacles.resolveIsotopeCollision(iso);
          this._handleProbeInteraction(iso);
        }

        if (!iso.active) {
          this.isotopes.splice(i, 1);
        }
      }

      this.trails.update(dt);
      this.effects.update(dt);

      if (isPlaying) {
        const driftMultiplier = this.activeSector.driftMultiplier || 1;
        const balancedGauges = this.lab.getBalancedGaugeCount();
        const towerStabilization = 1 - balancedGauges * 0.07;
        const drift =
          (G1600.CONFIG.CHAMBER.PASSIVE_DRIFT_PER_SEC + (this.level - 1) * 0.25) *
          driftMultiplier *
          towerStabilization;
        this.stability = G1600.MathUtils.clamp(this.stability - drift * dt, 0, 100);

        if (this.stability <= 0) {
          this._handleGameOver(
            'CONTAINMENT DRIFT',
            'Chamber Destabilized',
            'Chamber stability depleted before equilibrium lock was achieved.',
            'CONTAINMENT DRIFT // RECALIBRATION REQUIRED'
          );
        } else if (rotorFeedback.puzzle && rotorFeedback.puzzle.timedOut) {
          this._handleGameOver(
            'TIMER EXPIRED',
            'Calibration Timeout',
            'Countdown elapsed before all tower gauges were balanced and synchronized.',
            'TIMER EXPIRED // ALL TOWER GAUGES NOT BALANCED IN TIME'
          );
        } else if (rotorFeedback.puzzle && rotorFeedback.puzzle.completed) {
          if (this.activeSector.isFinalLevel) {
            this._startFinalVictorySequence(rotorFeedback.puzzle);
          } else {
            this._handlePuzzleVictory(rotorFeedback.puzzle);
          }
        }
      } else if (this.state === STATE.FINAL_SEQUENCE) {
        this._updateFinalVictorySequence(dt);
      }

      this._updateHud(localFlow.speed, rotorFeedback.puzzle);
    }

    _startFinalVictorySequence(puzzleSnapshot) {
      this.state = STATE.FINAL_SEQUENCE;
      this.finalSequence.elapsed = 0;
      this.finalSequence.waveTimer = 0;
      this.finalSequence.puzzleSnapshot = puzzleSnapshot;
      this.lab.clearInteractionState();
      this.tutorial.hide();
      this.audio.playFinalVictory();

      // Neutralize all remaining obstacles and hazards into celebratory decay bursts
      this.obstacles.disperseAll(this.trails);
      for (const iso of this.isotopes) {
        if (iso.def.hazard) {
          iso.active = false;
          this.trails.emitDecayBurst(iso.x, iso.y, '#67e8f9', 16, 0.7, 1.3);
          this.effects.emitBurst(iso.x, iso.y, '#fb923c', 12);
        }
      }

      const cx = G1600.CONFIG.LOGICAL_WIDTH / 2;
      const cy = G1600.CONFIG.LOGICAL_HEIGHT / 2;
      this.trails.emitDecayBurst(cx, cy, '#67e8f9', 36, 0.9, 1.8);
      this.effects.emitLabel(cx, cy - 26, 'OMEGA HARMONIZED!', '#67e8f9');
      this._setStatus('OMEGA SINGULARITY STABILIZED // CYCLOTRON HARMONIC CASCADE');
      this._syncOverlays();
    }

    _updateFinalVictorySequence(dt) {
      this.finalSequence.elapsed += dt;
      this.finalSequence.waveTimer += dt;

      if (this.finalSequence.waveTimer >= 0.42) {
        this.finalSequence.waveTimer = 0;
        for (const rotor of this.lab.rotors) {
          this.trails.emitDecayBurst(rotor.x, rotor.y, '#22d3ee', 8, 0.45, 0.9);
        }
      }

      if (this.finalSequence.elapsed >= this.finalSequence.duration) {
        this._handlePuzzleVictory(this.finalSequence.puzzleSnapshot);
      }
    }

    _handleGameOver(badgeText, titleText, descText, statusText) {
      this.state = STATE.GAMEOVER;
      this.lab.clearInteractionState();
      this.tutorial.hide();
      this.audio.playFailure();
      if (this.dom.gameoverBadge) this.dom.gameoverBadge.textContent = badgeText;
      if (this.dom.gameoverTitle) this.dom.gameoverTitle.textContent = titleText;
      if (this.dom.gameoverDesc) this.dom.gameoverDesc.textContent = descText;
      this._setStatus(statusText);
      this._syncOverlays();
    }

    _handlePuzzleVictory(puzzleSnapshot) {
      const baseScore = this.score;
      const clearBonus = this.activeSector.victoryBonus ?? G1600.CONFIG.PUZZLE.VICTORY_SCORE_BONUS;
      const stabilityBonus = Math.round(this.stability * 2);
      const timeBonus =
        puzzleSnapshot.timeRemaining !== null && puzzleSnapshot.timeRemaining !== undefined
          ? Math.round(puzzleSnapshot.timeRemaining * 10)
          : 0;
      const interTol =
        this.activeSector.interTowerToleranceMs ?? G1600.CONFIG.PUZZLE.INTER_TOWER_TOLERANCE_MS;
      const syncBonus = Math.round(
        (1 - Math.min(1, puzzleSnapshot.towerDelta / Math.max(0.1, interTol))) * 150
      );
      const precisionBonus = timeBonus + syncBonus;

      this.score = baseScore + clearBonus + stabilityBonus + precisionBonus;
      const prog = this.progression.recordCompletion(this.activeSector.id, {
        score: this.score,
        elapsedSec: puzzleSnapshot.elapsedSec,
        towerDelta: puzzleSnapshot.towerDelta
      });
      this.menu.refreshProgression();

      this.state = STATE.VICTORY;
      this.lab.clearInteractionState();
      this.tutorial.hide();
      if (!this.activeSector.isFinalLevel) {
        this.audio.playVictory();
      }
      this._setStatus(`${this.activeSector.code} CALIBRATED // EQUILIBRIUM LOCKED`);

      const sectors = G1600.CONFIG.SECTORS;
      const curIdx = sectors.findIndex((s) => s.id === this.activeSector.id);
      const hasNext = curIdx >= 0 && curIdx < sectors.length - 1;
      const isTut = Boolean(this.activeSector.isTutorial);
      const isFinal = Boolean(this.activeSector.isFinalLevel);

      this.dom.victoryBadge.textContent = isTut
        ? 'TUTORIAL COMPLETE'
        : isFinal
          ? 'OMEGA PROTOCOL COMPLETE'
          : 'EQUILIBRIUM LOCKED';
      this.dom.victoryTitle.textContent = isTut
        ? 'Calibration Mastered'
        : isFinal
          ? 'Cyclotron Mastered'
          : 'Sector Calibrated';

      this.dom.bdBase.textContent = `+${baseScore}`;
      this.dom.bdClear.textContent = `+${clearBonus}`;
      this.dom.bdStability.textContent = `+${stabilityBonus}`;
      this.dom.bdPrecision.textContent = `+${precisionBonus}`;
      this.dom.victoryBestTag.hidden = !prog.isNewBest;

      this.dom.victoryScore.textContent = String(this.score);
      this.dom.victoryTime.textContent = `${puzzleSnapshot.elapsedSec.toFixed(1)}s`;
      this.dom.victoryDelta.textContent = `${puzzleSnapshot.towerDelta.toFixed(1)} m/s`;
      this.dom.victorySubtitle.textContent = isTut
        ? 'You rotated the rotors, matched target wind readings, and balanced both towers!'
        : isFinal
          ? 'All 5 sectors calibrated! You conquered the Omega Singularity and synchronized the entire G1600 Cyclotron.'
          : hasNext
            ? `${this.activeSector.code} (${this.activeSector.name}) synchronized within ±${(this.activeSector.targetToleranceMs ?? G1600.CONFIG.PUZZLE.TARGET_TOLERANCE_MS).toFixed(2)} m/s.`
            : 'All cyclotron sectors synchronized! Core equilibrium achieved.';
      this.dom.btnNextSector.textContent = isTut
        ? 'Continue to Sector 02'
        : isFinal
          ? 'Replay Campaign (Sector 01)'
          : hasNext
            ? `Next: ${sectors[curIdx + 1].code}`
            : 'Replay Sector 01';

      this._syncOverlays();
    }

    _handleProbeInteraction(iso) {
      const dist = G1600.MathUtils.distance(this.probe.x, this.probe.y, iso.x, iso.y);
      const cfg = G1600.CONFIG.PROBE;

      if (this.probe.isPulsing() && dist <= cfg.PULSE_RADIUS + iso.radius) {
        if (iso.def.hazard) {
          iso.active = false;
          this.score += 15;
          this.trails.emitDecayBurst(
            iso.x,
            iso.y,
            '#67e8f9',
            14,
            iso.def.halfLifeSec,
            iso.def.radiationWeight
          );
          this.effects.emitBurst(iso.x, iso.y, '#fb923c', 14);
          this.effects.emitLabel(iso.x, iso.y - 8, 'PURGED +15', '#67e8f9');
          return;
        }
      }

      if (dist <= cfg.CAPTURE_RADIUS + iso.radius * 0.6) {
        iso.active = false;

        if (iso.def.hazard) {
          this.score = Math.max(0, this.score + iso.def.points);
          this.stability = G1600.MathUtils.clamp(this.stability + iso.def.stabilityDelta, 0, 100);
          this.audio.playHazard();
          this.trails.emitDecayBurst(
            iso.x,
            iso.y,
            iso.def.color,
            18,
            iso.def.halfLifeSec,
            iso.def.radiationWeight
          );
          this.effects.emitBurst(iso.x, iso.y, iso.def.color, 18);
          this.effects.emitLabel(iso.x, iso.y - 10, `${iso.def.id} HAZARD!`, '#fb7185');
          this._setStatus(`WARNING: ${iso.def.name.toUpperCase()} CONTAMINATION`);
        } else {
          this.score += iso.def.points;
          this.samplesCollected += 1;
          this.stability = G1600.MathUtils.clamp(this.stability + iso.def.stabilityDelta, 0, 100);
          this.audio.playSample(iso.def.points);
          this.trails.emitDecayBurst(
            iso.x,
            iso.y,
            iso.def.color,
            10,
            iso.def.halfLifeSec,
            iso.def.radiationWeight
          );
          this.effects.emitBurst(iso.x, iso.y, iso.def.color, 10);
          this.effects.emitLabel(iso.x, iso.y - 8, `+${iso.def.points}`, iso.def.color);

          const nextLevel =
            this.baseLevel + Math.floor(this.score / G1600.CONFIG.CHAMBER.POINTS_PER_LEVEL);
          if (nextLevel > this.level) {
            this.level = nextLevel;
            this.audio.playLevelUp();
            this._setStatus(`LEVEL ${this.level} // TURBULENCE INTENSIFYING`);
          }
        }
      }
    }

    _updateHud(windSpeedPx, puzzleSnapshot = null) {
      const selectedSector = this.menu ? this.menu.getSelectedSector() : this.activeSector;
      const activeSector = this.state === STATE.MENU ? selectedSector : this.activeSector;
      const totalSectors = G1600.CONFIG.SECTORS.length;
      const displayLevel = activeSector.startLevel;
      this.dom.score.textContent = String(this.score).padStart(4, '0');
      this.dom.level.textContent = `${String(displayLevel).padStart(2, '0')}/${String(totalSectors).padStart(2, '0')}`;

      const activeRotor = this.lab.rotors[this.lab.selectedRotorIndex] || this.lab.rotors[0];
      if (this.dom.rotorAngle && activeRotor) {
        const deg = activeRotor.getAngleDegrees();
        this.dom.rotorAngle.textContent = `${activeRotor.id} ${deg >= 0 ? '+' : ''}${deg}°`;
      }

      if (this.dom.towerA && puzzleSnapshot) {
        this.dom.towerA.textContent = `A ${puzzleSnapshot.towerAAvg.toFixed(1)}`;
        this.dom.towerB.textContent = `B ${puzzleSnapshot.towerBAvg.toFixed(1)}`;
        this.dom.towerDelta.textContent = `Δ${puzzleSnapshot.towerDelta.toFixed(1)}`;
        this.dom.towerDelta.classList.toggle('is-synced', Boolean(puzzleSnapshot.towersMatched));
      }

      if (this.dom.timer) {
        const selectedSector = this.menu ? this.menu.getSelectedSector() : this.activeSector;
        const limit =
          this.state === STATE.MENU
            ? selectedSector.timeLimitSec
            : puzzleSnapshot
              ? puzzleSnapshot.timeLimitSec
              : this.activeSector.timeLimitSec;
        const remaining =
          this.state === STATE.MENU
            ? limit
            : puzzleSnapshot && puzzleSnapshot.timeRemaining !== null
              ? puzzleSnapshot.timeRemaining
              : limit;

        if (remaining === null || remaining === undefined) {
          this.dom.timer.textContent = 'UNTIMED';
          this.dom.timer.classList.remove('is-warning', 'is-critical');
        } else {
          const mins = Math.floor(remaining / 60);
          const secs = Math.floor(remaining % 60);
          this.dom.timer.textContent =
            remaining < 10
              ? `${remaining.toFixed(1)}s`
              : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
          this.dom.timer.classList.toggle('is-warning', remaining <= 20 && remaining > 10);
          this.dom.timer.classList.toggle('is-critical', remaining <= 10);
        }
      }
      this.dom.rpm.textContent = `${this.probe.rpm} RPM`;
      this.dom.wind.textContent = `${G1600.WindPhysics.pxToMs(windSpeedPx).toFixed(1)} m/s`;

      const pct = Math.round(this.stability);
      this.dom.stabilityText.textContent = `${pct}%`;
      this.dom.stabilityFill.style.width = `${pct}%`;
      this.dom.stabilityFill.classList.toggle('warning', pct <= 50 && pct > 25);
      this.dom.stabilityFill.classList.toggle('critical', pct <= 25);

      if (this.dom.tempValue && this.currentThermalState) {
        const thermal = this.currentThermalState;
        const tempPct = (thermal.normalized * 100).toFixed(1);
        this.dom.tempValue.textContent = `${thermal.tempC.toFixed(1)}°C`;
        this.dom.tempPhase.textContent = thermal.phase;
        this.dom.tempPhase.classList.toggle('is-expansion', thermal.isExpansion);
        this.dom.tempPhase.classList.toggle('is-contraction', !thermal.isExpansion);
        this.dom.tempFill.style.width = `${tempPct}%`;
        this.dom.tempMarker.style.left = `${tempPct}%`;
        this.dom.tempTrack.setAttribute('aria-valuenow', String(Math.round(thermal.tempC)));
      }

      if (this.dom.equilibrium && puzzleSnapshot) {
        const count = `${puzzleSnapshot.balancedGauges}/${puzzleSnapshot.totalGauges}`;
        if (this.state === STATE.MENU) {
          this.dom.equilibrium.textContent = `${count} · STANDBY`;
          this.dom.equilibrium.style.color = '#88a9c4';
        } else if (puzzleSnapshot.statusCode === 'COMPLETE') {
          this.dom.equilibrium.textContent = `${count} · COMPLETE`;
          this.dom.equilibrium.style.color = '#22d3ee';
        } else if (puzzleSnapshot.statusCode === 'LOCKING') {
          const lockPct = Math.round(puzzleSnapshot.lockProgress * 100);
          this.dom.equilibrium.textContent = `${count} · LOCK ${lockPct}%`;
          this.dom.equilibrium.style.color = '#67e8f9';
        } else {
          this.dom.equilibrium.textContent = `${count} · Δ ${puzzleSnapshot.towerDelta.toFixed(1)} m/s`;
          this.dom.equilibrium.style.color =
            puzzleSnapshot.allGaugesBalanced && puzzleSnapshot.towersMatched
              ? '#67e8f9'
              : '#fb923c';
        }
      }

      if (this.dom.intensity) {
        const flux = this.trails.getTelemetry();
        this.dom.intensity.textContent = `${flux.microSievertsPerHr.toFixed(1)} μSv/h (${flux.intensityPct}%)`;
        this.dom.intensity.style.color =
          flux.ratio > 0.72 ? '#fb923c' : '#67e8f9';
        if (this.dom.intensityFill) {
          this.dom.intensityFill.style.width = `${flux.intensityPct}%`;
        }
      }

      if (this.dom.objective) {
        if (this.state === STATE.MENU) {
          this.dom.objective.textContent = `Initialize ${activeSector.code} (${activeSector.name}) to begin`;
        } else if (this.state === STATE.TRANSITION) {
          this.dom.objective.textContent = `Briefing: ${activeSector.code} — Click Engage Sector`;
        } else if (this.state === STATE.PAUSED) {
          this.dom.objective.textContent = 'Simulation paused — Resume or Restart';
        } else if (this.state === STATE.FINAL_SEQUENCE) {
          this.dom.objective.textContent = 'Omega Resonance Cascade — Core stabilizing!';
        } else if (this.state === STATE.VICTORY) {
          this.dom.objective.textContent = `${activeSector.code} calibrated — Choose next action`;
        } else if (this.state === STATE.GAMEOVER) {
          this.dom.objective.textContent = 'Calibration failed — Recalibrate to retry';
        } else if (puzzleSnapshot) {
          const count = `${puzzleSnapshot.balancedGauges}/${puzzleSnapshot.totalGauges}`;
          if (puzzleSnapshot.statusCode === 'LOCKING') {
            const rem = Math.max(
              0,
              (this.lab.puzzle.holdDurationSec || 2.5) - this.lab.puzzle.holdElapsed
            );
            this.dom.objective.textContent = `Hold all ${puzzleSnapshot.totalGauges} gauges balanced (${rem.toFixed(1)}s)`;
          } else {
            const interTol = (
              activeSector.interTowerToleranceMs ?? G1600.CONFIG.PUZZLE.INTER_TOWER_TOLERANCE_MS
            ).toFixed(2);
            this.dom.objective.textContent = `Balance ${count} gauges & sync towers (Δ ≤ ${interTol} m/s)`;
          }
        }
      }

      if (this.probe.pulseCooldown <= 0) {
        this.dom.pulse.textContent = 'READY';
        this.dom.pulse.style.color = '#fb923c';
      } else {
        this.dom.pulse.textContent = `${this.probe.pulseCooldown.toFixed(1)}s`;
        this.dom.pulse.style.color = '#88a9c4';
      }
    }

    render() {
      const ctx = this.ctx;
      this.lab.renderBackground(ctx);

      if (this.streamlinesEnabled) {
        this.windField.render(ctx);
      }

      this.obstacles.render(ctx, this.ambientClock);
      this.trails.render(ctx);

      for (const iso of this.isotopes) {
        iso.render(ctx);
      }

      this.probe.render(ctx);
      if (this.state === STATE.PLAYING) {
        this.tutorial.renderCanvasCue(ctx, this.lab.rotors, this.ambientClock);
      }
      if (this.state === STATE.FINAL_SEQUENCE) {
        this._renderFinalSequenceEffect(ctx);
      }
      this.effects.render(ctx);
      this.lab.renderLighting(ctx, this.currentThermalState);
      this.trails.renderIntensityMeter(ctx, G1600.CONFIG.LOGICAL_WIDTH);
    }

    _renderFinalSequenceEffect(ctx) {
      const progress = G1600.MathUtils.clamp(
        this.finalSequence.elapsed / this.finalSequence.duration,
        0,
        1
      );
      const cx = G1600.CONFIG.LOGICAL_WIDTH / 2;
      const cy = G1600.CONFIG.LOGICAL_HEIGHT / 2;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Converging harmonic laser beams from all 6 rotors into the cyclotron core
      for (let i = 0; i < this.lab.rotors.length; i++) {
        const r = this.lab.rotors[i];
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.75)' : 'rgba(251, 146, 60, 0.75)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }

      // Expanding harmonic shockwaves
      for (let w = 0; w < 3; w++) {
        const waveProg = (progress * 2.2 + w * 0.33) % 1;
        const radius = 24 + waveProg * 280;
        ctx.globalAlpha = (1 - waveProg) * 0.85;
        ctx.strokeStyle = w % 2 === 0 ? '#67e8f9' : '#fb923c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  G1600.Game = Game;
})();
