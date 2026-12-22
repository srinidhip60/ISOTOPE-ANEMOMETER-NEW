(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Renders the 2D Cyclotron Containment Laboratory inside the HTML5 Canvas:
   * - Layered deep vault & multi-scale background grids (offscreen cached)
   * - Cyclotron containment circular rings, Dee electrodes & rotating field arcs
   * - Left/right structural tower platforms & mezzanine gantries
   * - Scientific equipment (cryo tanks, RF oscillator, spectrometer, conduits)
   * - 4 mounted auxiliary rotor positions (R-01..R-04) reacting to live wind
   * - Subtle atmospheric lighting pools & laboratory floodlight cones
   */
  class CyclotronLab {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.cx = width / 2;
      this.cy = height / 2;
      this.time = 0;

      // 4 primary corner rotors + 2 additional Level 3/4 vortex trim rotors (R-05, R-06)
      const initAngles = G1600.CONFIG.PUZZLE.INITIAL_ROTOR_ANGLES_DEG;
      const baseMounts = [
        { id: 'R-01', x: 255, y: 125, phase: 0.0, initialDeg: initAngles[0] },
        { id: 'R-02', x: 705, y: 125, phase: 1.4, initialDeg: initAngles[1] },
        { id: 'R-03', x: 255, y: 475, phase: 2.8, initialDeg: initAngles[2] },
        { id: 'R-04', x: 705, y: 475, phase: 4.2, initialDeg: initAngles[3] }
      ];
      const extraMounts = [
        { id: 'R-05', x: 480, y: 94, phase: 0.7, initialDeg: -82 },
        { id: 'R-06', x: 480, y: 506, phase: 3.5, initialDeg: 88 }
      ];

      const makeRotor = (m) =>
        new G1600.CupRotor({
          id: m.id,
          x: m.x,
          y: m.y,
          baseAngle: Math.atan2(this.cy - m.y, this.cx - m.x),
          minDeg: -135,
          maxDeg: 135,
          initialDeg: m.initialDeg,
          phase: m.phase
        });

      this.baseRotors = baseMounts.map(makeRotor);
      this.extraRotors = extraMounts.map(makeRotor);
      this.rotors = [...this.baseRotors];

      this.selectedRotorIndex = 0;
      this.rotors[0].isSelected = true;
      this.dragState = { rotor: null, prevPointerAngle: 0 };

      // 4 primary bay gauges + 2 compact upper-tower gauges (C1, C2) for Level 3/4 extra rotors
      const leftBayX = 29;
      const rightBayX = this.width - 133;
      this.baseGauges = [
        new G1600.TowerGauge({
          id: 'G-A1',
          label: 'A1',
          towerId: 'TOWER-A',
          x: leftBayX,
          y: 235,
          width: 104,
          height: 84,
          rotor: this.baseRotors[0],
          targetRatio: 0.78
        }),
        new G1600.TowerGauge({
          id: 'G-A2',
          label: 'A2',
          towerId: 'TOWER-A',
          x: leftBayX,
          y: 436,
          width: 104,
          height: 84,
          rotor: this.baseRotors[2],
          targetRatio: 0.86
        }),
        new G1600.TowerGauge({
          id: 'G-B1',
          label: 'B1',
          towerId: 'TOWER-B',
          x: rightBayX,
          y: 235,
          width: 104,
          height: 84,
          rotor: this.baseRotors[1],
          targetRatio: 0.84
        }),
        new G1600.TowerGauge({
          id: 'G-B2',
          label: 'B2',
          towerId: 'TOWER-B',
          x: rightBayX,
          y: 436,
          width: 104,
          height: 84,
          rotor: this.baseRotors[3],
          targetRatio: 0.80
        })
      ];

      this.extraGauges = [
        new G1600.TowerGauge({
          id: 'G-C1',
          label: 'C1',
          towerId: 'TOWER-A',
          x: leftBayX,
          y: 52,
          width: 104,
          height: 74,
          rotor: this.extraRotors[0],
          targetRatio: 0.95
        }),
        new G1600.TowerGauge({
          id: 'G-C2',
          label: 'C2',
          towerId: 'TOWER-B',
          x: rightBayX,
          y: 52,
          width: 104,
          height: 74,
          rotor: this.extraRotors[1],
          targetRatio: 0.62
        })
      ];

      this.gauges = [...this.baseGauges];
      this.puzzle = new G1600.PuzzleObjective();
      this.splitLanes = false;
      this.complexRings = false;

      // Subtle floating laboratory ion motes for environmental depth
      this.ambientMotes = Array.from({ length: 24 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 0.9 + Math.random() * 1.4,
        speedY: -5 - Math.random() * 9,
        driftPhase: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.22
      }));

      this.staticLayer = this._buildStaticLayer();
      this.staticLightingLayer = this._buildStaticLightingLayer();
    }

    /**
     * Pre-renders static architectural layers (deep vault, grids, towers,
     * static housings, and conduits) onto an offscreen canvas for 60fps performance.
     */
    _buildStaticLayer() {
      const offscreen = document.createElement('canvas');
      offscreen.width = this.width;
      offscreen.height = this.height;
      const ctx = offscreen.getContext('2d');

      this._drawDeepVaultAndGrids(ctx);
      this._drawCyclotronStaticHousing(ctx);
      this._drawTowerPlatforms(ctx);
      this._drawStaticEquipment(ctx);
      this._drawConduitsAndCables(ctx);

      return offscreen;
    }

    _drawDeepVaultAndGrids(ctx) {
      const { width, height, cx, cy } = this;

      // Layer 0: Deep sub-chamber gradient
      const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 620);
      bgGrad.addColorStop(0, '#0a1c36');
      bgGrad.addColorStop(0.55, '#051022');
      bgGrad.addColorStop(1, '#020712');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Far-background recessed bulkhead ribs for depth
      ctx.fillStyle = 'rgba(7, 20, 40, 0.55)';
      for (let x = 144; x < width - 120; x += 144) {
        ctx.fillRect(x - 10, 0, 20, height);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.05)';
        ctx.strokeRect(x - 10, 0, 20, height);
      }

      // Recessed upper & lower containment arch shadows
      ctx.fillStyle = 'rgba(2, 6, 15, 0.6)';
      ctx.fillRect(0, 0, width, 28);
      ctx.fillRect(0, height - 28, width, 28);

      // Sub-grid (24px)
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 24; x < width; x += 24) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 24; y < height; y += 24) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Primary calibration grid (48px)
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.1)';
      ctx.beginPath();
      for (let x = 48; x < width; x += 48) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 48; y < height; y += 48) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Coordinate axis ticks along ceiling/floor margin
      ctx.fillStyle = 'rgba(136, 169, 196, 0.45)';
      ctx.font = '9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      for (let x = 96; x <= width - 96; x += 96) {
        ctx.fillText(`X-${String(x).padStart(3, '0')}`, x, 17);
      }
    }

    _drawCyclotronStaticHousing(ctx) {
      const { cx, cy } = this;

      ctx.save();
      ctx.translate(cx, cy);

      // Outer sunken chamber pit shadow
      const pitGrad = ctx.createRadialGradient(0, 0, 120, 0, 0, 278);
      pitGrad.addColorStop(0, 'rgba(3, 10, 22, 0.1)');
      pitGrad.addColorStop(0.82, 'rgba(2, 6, 14, 0.65)');
      pitGrad.addColorStop(1, 'rgba(2, 6, 14, 0)');
      ctx.fillStyle = pitGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 278, 0, Math.PI * 2);
      ctx.fill();

      // Heavy outer cyclotron stator ring (r = 248..264)
      ctx.strokeStyle = '#0f2747';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(0, 0, 254, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 263, 0, Math.PI * 2);
      ctx.arc(0, 0, 245, 0, Math.PI * 2);
      ctx.stroke();

      // Twin Cyclotron "Dee" electrode plates (subtle translucent plates)
      ctx.fillStyle = 'rgba(12, 34, 64, 0.36)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1.25;

      // Left Dee
      ctx.beginPath();
      ctx.arc(-8, 0, 192, Math.PI * 0.52, Math.PI * 1.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right Dee
      ctx.beginPath();
      ctx.arc(8, 0, 192, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 12 perimeter electromagnetic coil clamps around the stator ring
      for (let i = 0; i < 12; i++) {
        const angle = (Math.PI * 2 * i) / 12;
        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = '#0b1e38';
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.fillRect(241, -10, 26, 20);
        ctx.strokeRect(241, -10, 26, 20);

        // Copper/orange coil winding accent inside clamp
        ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
        ctx.fillRect(248, -6, 12, 12);
        ctx.restore();
      }

      // Central ion-source calibration dock ring
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 72, 0, Math.PI * 2);
      ctx.arc(0, 0, 130, 0, Math.PI * 2);
      ctx.moveTo(-265, 0);
      ctx.lineTo(265, 0);
      ctx.moveTo(0, -265);
      ctx.lineTo(0, 265);
      ctx.stroke();

      ctx.restore();
    }

    _drawTowerPlatforms(ctx) {
      const { width, height } = this;

      // Left & Right structural containment towers
      this._drawTowerColumn(ctx, 22, 118, height);
      this._drawTowerColumn(ctx, width - 140, 118, height);

      // Cantilevered mid-chamber sensor platforms extending from each tower
      this._drawPlatformDeck(ctx, 22, 212, 146, 16, 'left');
      this._drawPlatformDeck(ctx, 22, 412, 146, 16, 'left');

      this._drawPlatformDeck(ctx, width - 168, 212, 146, 16, 'right');
      this._drawPlatformDeck(ctx, width - 168, 412, 146, 16, 'right');

      // Upper overhead gantry truss bridges
      ctx.fillStyle = '#09182e';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1;
      ctx.fillRect(140, 28, 130, 12);
      ctx.strokeRect(140, 28, 130, 12);
      ctx.fillRect(width - 270, 28, 130, 12);
      ctx.strokeRect(width - 270, 28, 130, 12);
    }

    _drawTowerColumn(ctx, x, w, height) {
      // Main tower backing column
      const colGrad = ctx.createLinearGradient(x, 0, x + w, 0);
      colGrad.addColorStop(0, 'rgba(6, 15, 30, 0.92)');
      colGrad.addColorStop(0.5, 'rgba(13, 30, 56, 0.85)');
      colGrad.addColorStop(1, 'rgba(6, 15, 30, 0.92)');
      ctx.fillStyle = colGrad;
      ctx.fillRect(x, 28, w, height - 56);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, 28, w, height - 56);

      // Diagonal steel truss bracing between deck levels
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let y = 40; y < height - 60; y += 56) {
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + w - 8, y + 48);
        ctx.moveTo(x + w - 8, y);
        ctx.lineTo(x + 8, y + 48);
      }
      ctx.stroke();

      // Tower labels
      ctx.fillStyle = 'rgba(136, 169, 196, 0.55)';
      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(x < 200 ? 'TOWER-A // CRYO' : 'TOWER-B // RF-SPEC', x + w / 2, 46);
    }

    _drawPlatformDeck(ctx, x, y, w, h, side) {
      // Support strut beneath cantilevered deck
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (side === 'left') {
        ctx.moveTo(x + 28, y + h + 28);
        ctx.lineTo(x + w - 12, y + h);
      } else {
        ctx.moveTo(x + w - 28, y + h + 28);
        ctx.lineTo(x + 12, y + h);
      }
      ctx.stroke();

      // Deck plate
      ctx.fillStyle = '#0f2544';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, h);

      // Subtle orange hazard edge stripe
      ctx.fillStyle = 'rgba(251, 146, 60, 0.65)';
      for (let sx = x + 8; sx < x + w - 14; sx += 18) {
        ctx.fillRect(sx, y + 3, 9, 3);
      }

      // Safety guardrail
      ctx.strokeStyle = 'rgba(136, 169, 196, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 4, y - 14);
      ctx.lineTo(x + w - 4, y - 14);
      for (let rx = x + 8; rx <= x + w - 8; rx += 26) {
        ctx.moveTo(rx, y);
        ctx.lineTo(rx, y - 14);
      }
      ctx.stroke();
    }

    _drawStaticEquipment(ctx) {
      // Left Tower Top Deck (y = 212): Twin Cryogenic Dewar Tanks
      for (let i = 0; i < 2; i++) {
        const tx = 44 + i * 42;
        const ty = 132;
        ctx.fillStyle = '#0b1e38';
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(tx, ty, 30, 78, 8);
        } else {
          ctx.rect(tx, ty, 30, 78);
        }
        ctx.fill();
        ctx.stroke();

        // Frost gauge bar
        ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.fillRect(tx + 11, ty + 14, 8, 48);
      }

      // Left Tower Lower Deck (y = 412): High-Voltage RF Oscillator Rack
      ctx.fillStyle = '#08172c';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
      ctx.lineWidth = 1.3;
      ctx.fillRect(40, 326, 86, 84);
      ctx.strokeRect(40, 326, 86, 84);
      // Rack bays
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.strokeRect(46, 334, 74, 32);
      ctx.strokeRect(46, 372, 74, 30);

      // Right Tower Top Deck (y = 212): Mass Spectrometer & Analyzer Console
      const rx = this.width - 134;
      ctx.fillStyle = '#08172c';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
      ctx.lineWidth = 1.3;
      ctx.fillRect(rx, 134, 92, 76);
      ctx.strokeRect(rx, 134, 92, 76);
      // Display bezel
      ctx.fillStyle = '#030a16';
      ctx.fillRect(rx + 8, 142, 76, 36);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.4)';
      ctx.strokeRect(rx + 8, 142, 76, 36);

      // Right Tower Lower Deck (y = 412): Vacuum Turbo-Pump Assembly
      ctx.fillStyle = '#0b1e38';
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.4)';
      ctx.beginPath();
      ctx.arc(rx + 46, 370, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 146, 60, 0.5)';
      ctx.beginPath();
      ctx.arc(rx + 46, 370, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    _drawConduitsAndCables(ctx) {
      const { cx, cy, width } = this;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Left tower cryo/RF conduits feeding into cyclotron ring
      ctx.beginPath();
      ctx.moveTo(140, 220);
      ctx.lineTo(190, 220);
      ctx.lineTo(234, cy - 35);
      ctx.moveTo(140, 420);
      ctx.lineTo(190, 420);
      ctx.lineTo(234, cy + 35);
      ctx.stroke();

      // Right tower spectrometer/pump conduits feeding into cyclotron ring
      ctx.beginPath();
      ctx.moveTo(width - 140, 220);
      ctx.lineTo(width - 190, 220);
      ctx.lineTo(cx + 246, cy - 35);
      ctx.moveTo(width - 140, 420);
      ctx.lineTo(width - 190, 420);
      ctx.lineTo(cx + 246, cy + 35);
      ctx.stroke();

      // Subtle orange high-voltage bus line
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(140, 365);
      ctx.lineTo(222, 365);
      ctx.lineTo(240, cy + 62);
      ctx.moveTo(width - 140, 370);
      ctx.lineTo(width - 222, 370);
      ctx.lineTo(cx + 240, cy + 62);
      ctx.stroke();

      ctx.restore();
    }

    resetRotors(sector = null) {
      this.clearInteractionState();
      this.splitLanes = Boolean(sector && sector.splitLanes);
      this.complexRings = Boolean(sector && sector.complexRings);
      const useExtra = Boolean(sector && sector.extraRotors);

      this.rotors = useExtra
        ? [...this.baseRotors, ...this.extraRotors]
        : [...this.baseRotors];
      this.gauges = useExtra
        ? [...this.baseGauges, ...this.extraGauges]
        : [...this.baseGauges];

      const initAngles =
        (sector && sector.initialRotorAnglesDeg) ??
        G1600.CONFIG.PUZZLE.INITIAL_ROTOR_ANGLES_DEG;
      const gaugeTolerance =
        (sector && sector.targetToleranceMs) ??
        G1600.CONFIG.PUZZLE.TARGET_TOLERANCE_MS;
      const laneRatios =
        (sector && sector.laneTargetRatios) ?? [0.78, 0.86, 0.84, 0.80];

      const invertPattern = sector && Array.isArray(sector.invertPattern) ? sector.invertPattern : null;
      const invertTrim = Boolean(sector && sector.invertTrimRotors);
      this.rotors.forEach((rotor, idx) => {
        const isInverted = invertPattern ? Boolean(invertPattern[idx]) : invertTrim && idx >= 4;
        rotor.reset(initAngles[idx] ?? 0, isInverted);
        rotor.isSelected = idx === 0;
      });
      this.selectedRotorIndex = 0;
      this.gauges.forEach((gauge, idx) => {
        gauge.reset(gaugeTolerance, laneRatios[idx] ?? null);
      });
      this.puzzle.reset(sector);
    }

    clearInteractionState() {
      if (this.dragState.rotor) {
        this.dragState.rotor.isDragging = false;
        this.dragState.rotor = null;
      }
      for (const rotor of this.rotors) {
        rotor.isHovered = false;
      }
    }

    selectRotor(index) {
      if (index < 0 || index >= this.rotors.length) return null;
      this.selectedRotorIndex = index;
      this.rotors.forEach((rotor, idx) => {
        rotor.isSelected = idx === index;
      });
      return this.rotors[index];
    }

    getAlignedRotorCount() {
      return this.rotors.reduce((count, r) => count + (r.alignment >= 0.82 ? 1 : 0), 0);
    }

    getBalancedGaugeCount() {
      return this.gauges.reduce((count, g) => count + (g.isBalanced ? 1 : 0), 0);
    }

    isTowerBalanced(towerId) {
      const towerGauges = this.gauges.filter((g) => g.towerId === towerId);
      return towerGauges.length > 0 && towerGauges.every((g) => g.isBalanced);
    }

    update(dt, windField, input = null, isInteractive = false, audio = null, canvas = null, level = 1, sector = null, thermalState = null) {
      this.time += dt;

      const feedback = {
        clickedEmptyCanvas: false,
        isDraggingRotor: false,
        grabbedRotor: false,
        selectedRotor: null,
        limitHitRotor: null
      };

      if (isInteractive && input) {
        this._handleKeyboardRotorControls(dt, input, audio, feedback);
        this._handleMouseRotorDrag(input, audio, canvas, feedback);
      } else {
        if (input) {
          input.consumePointerPress();
          input.consumePointerRelease();
          input.consumeSelectRotorIndex();
          input.consumeAction('cycleRotorRequested');
          input.consumeAction('resetRotorRequested');
        }
        this.clearInteractionState();
        if (canvas && canvas.style.cursor !== 'crosshair') {
          canvas.style.cursor = 'crosshair';
        }
      }

      for (const mote of this.ambientMotes) {
        mote.y += mote.speedY * dt;
        mote.x += Math.sin(this.time * 0.9 + mote.driftPhase) * 6 * dt;
        if (mote.y < 10) {
          mote.y = this.height - 10;
          mote.x = Math.random() * this.width;
        }
      }

      for (const rotor of this.rotors) {
        rotor.update(dt, windField, level, sector, thermalState);
      }

      for (const gauge of this.gauges) {
        const newlyBalanced = gauge.update(dt, windField, level, sector, thermalState);
        if (newlyBalanced && isInteractive && audio) {
          audio.playGaugeBalance();
        }
      }

      feedback.puzzle = this.puzzle.evaluate(dt, this.gauges, this.rotors, {
        isInteractive,
        isDraggingRotor: feedback.isDraggingRotor
      });

      return feedback;
    }

    _handleKeyboardRotorControls(dt, input, audio, feedback) {
      const explicitIdx = input.consumeSelectRotorIndex();
      if (explicitIdx !== null) {
        feedback.selectedRotor = this.selectRotor(explicitIdx);
        if (feedback.selectedRotor && audio) audio.playSelectTick();
      } else if (input.consumeAction('cycleRotorRequested')) {
        const nextIdx = (this.selectedRotorIndex + 1) % this.rotors.length;
        feedback.selectedRotor = this.selectRotor(nextIdx);
        if (feedback.selectedRotor && audio) audio.playSelectTick();
      }

      const activeRotor = this.rotors[this.selectedRotorIndex];
      if (!activeRotor) return;

      if (input.consumeAction('resetRotorRequested')) {
        activeRotor.setTargetOffset(0);
        this.puzzle.markRotorAdjusted();
        if (audio) audio.playSelectTick();
      }

      const keyDir = input.getRotorRotationDirection();
      if (keyDir !== 0) {
        const keyRate = 2.4; // rad/s
        this.puzzle.markRotorAdjusted();
        const hitLimit = activeRotor.rotateBy(keyDir * keyRate * dt);
        if (hitLimit) {
          feedback.limitHitRotor = activeRotor;
          if (audio) audio.playLimitClick();
        } else if (audio) {
          audio.playRotorStep();
        }
      }
    }

    _handleMouseRotorDrag(input, audio, canvas, feedback) {
      const { x: px, y: py } = input.pointer;
      const pressed = input.consumePointerPress();
      const released = input.consumePointerRelease();

      if (released && this.dragState.rotor) {
        this.dragState.rotor.isDragging = false;
        this.dragState.rotor = null;
      }

      if (pressed) {
        const hitIndex = this.rotors.findIndex((r) => r.containsPoint(px, py));
        if (hitIndex !== -1) {
          const rotor = this.selectRotor(hitIndex);
          rotor.isDragging = true;
          this.dragState.rotor = rotor;
          this.dragState.prevPointerAngle = Math.atan2(py - rotor.y, px - rotor.x);
          feedback.grabbedRotor = true;
          feedback.selectedRotor = rotor;
          if (audio) audio.playSelectTick();
        } else {
          feedback.clickedEmptyCanvas = true;
        }
      }

      if (this.dragState.rotor && input.pointer.isDown) {
        const rotor = this.dragState.rotor;
        const dist = Math.hypot(px - rotor.x, py - rotor.y);
        if (dist > 6) {
          const curAngle = Math.atan2(py - rotor.y, px - rotor.x);
          const delta = Math.atan2(
            Math.sin(curAngle - this.dragState.prevPointerAngle),
            Math.cos(curAngle - this.dragState.prevPointerAngle)
          );
          this.dragState.prevPointerAngle = curAngle;
          this.puzzle.markRotorAdjusted();
          const hitLimit = rotor.rotateBy(delta);
          if (hitLimit) {
            feedback.limitHitRotor = rotor;
            if (audio) audio.playLimitClick();
          } else if (audio && Math.abs(delta) > 0.015) {
            audio.playRotorStep();
          }
        }
        feedback.isDraggingRotor = true;
      }

      let anyHovered = false;
      for (const rotor of this.rotors) {
        rotor.isHovered = !this.dragState.rotor && rotor.containsPoint(px, py);
        if (rotor.isHovered) anyHovered = true;
      }

      if (canvas) {
        canvas.style.cursor = this.dragState.rotor
          ? 'grabbing'
          : anyHovered
            ? 'grab'
            : 'crosshair';
      }
    }

    renderBackground(ctx) {
      // Blit cached architectural lab layers
      ctx.drawImage(this.staticLayer, 0, 0);

      // Animated layers: cyclotron rings, split lanes, ambient motes, equipment, gauges, rotors
      this._renderAnimatedCyclotronRings(ctx);
      if (this.splitLanes) {
        this._renderSplitLaneDivider(ctx);
      }
      this._renderAmbientMotes(ctx);
      this._renderAnimatedEquipment(ctx);
      this._renderTowerGaugesAndBalance(ctx);
      this._renderRotorPositions(ctx);
    }

    _renderAmbientMotes(ctx) {
      ctx.save();
      for (const mote of this.ambientMotes) {
        ctx.fillStyle = `rgba(103, 232, 249, ${mote.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _renderSplitLaneDivider(ctx) {
      const { cy, width, time } = this;
      const leftX = 178;
      const rightX = width - 178;
      const pulse = 0.45 + Math.sin(time * 4) * 0.2;

      ctx.save();

      // Magnetic shear separator plane across y = 300
      ctx.strokeStyle = `rgba(251, 146, 60, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(leftX, cy);
      ctx.lineTo(rightX, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Dual-target / vortex lane badges flanking the chamber center
      const isVortex6 = this.rotors.length > 4;
      ctx.font = 'bold 8.5px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(103, 232, 249, 0.78)';
      ctx.fillText(
        isVortex6 ? 'LANE-A // VORTEX SHEAR (C1·A1·B1)' : 'LANE-A // HIGH-FLUX SYNC (A1 ↔ B1)',
        leftX + 6,
        cy - 8
      );

      ctx.fillStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.fillText(
        isVortex6 ? 'LANE-B // COUNTER-SHEAR (A2·B2·C2)' : 'LANE-B // LOW-FLUX SYNC (A2 ↔ B2)',
        leftX + 6,
        cy + 15
      );

      ctx.restore();
    }

    _renderTowerGaugesAndBalance(ctx) {
      for (const gauge of this.gauges) {
        gauge.render(ctx, this.time);
      }

      this._renderTowerStatusBanner(ctx, 'TOWER-A', 29, 526, 104, 36);
      this._renderTowerStatusBanner(ctx, 'TOWER-B', this.width - 133, 526, 104, 36);
      this.puzzle.renderCanvasHud(ctx, this.width, this.time);
    }

    _renderTowerStatusBanner(ctx, towerId, x, y, w, h) {
      const towerGauges = this.gauges.filter((g) => g.towerId === towerId);
      const balancedCount = towerGauges.filter((g) => g.isBalanced).length;
      const allBalanced = balancedCount === towerGauges.length;
      const pulse = 0.55 + Math.sin(this.time * 6) * 0.35;

      const colX = towerId === 'TOWER-A' ? 22 : this.width - 140;
      const colW = 118;

      ctx.save();

      // Tower-wide vertical balance edge glow strips
      ctx.fillStyle = allBalanced
        ? 'rgba(34, 211, 238, 0.55)'
        : `rgba(251, 146, 60, ${(0.35 + pulse * 0.4).toFixed(2)})`;
      ctx.fillRect(colX, 52, 3, this.height - 84);
      ctx.fillRect(colX + colW - 3, 52, 3, this.height - 84);

      // Status banner housing
      ctx.fillStyle = allBalanced
        ? 'rgba(6, 26, 44, 0.92)'
        : 'rgba(28, 14, 14, 0.9)';
      ctx.strokeStyle = allBalanced
        ? 'rgba(34, 211, 238, 0.7)'
        : `rgba(251, 146, 60, ${(0.5 + pulse * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, 6);
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.fill();
      ctx.stroke();

      // Tower label & ratio
      ctx.font = 'bold 8px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#88a9c4';
      ctx.fillText(towerId, x + 7, y + 13);

      ctx.textAlign = 'right';
      ctx.fillStyle = allBalanced ? '#67e8f9' : '#fb923c';
      ctx.fillText(`${balancedCount}/${towerGauges.length} OK`, x + w - 7, y + 13);

      // Primary BALANCED / UNBALANCED indicator
      ctx.textAlign = 'center';
      ctx.font = 'bold 10px "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = allBalanced ? '#22d3ee' : '#fb923c';
      ctx.fillText(allBalanced ? '● BALANCED' : '▲ UNBALANCED', x + w / 2, y + 28);

      ctx.restore();
    }

    _renderAnimatedCyclotronRings(ctx) {
      const { cx, cy, time } = this;

      ctx.save();
      ctx.translate(cx, cy);

      // Outer rotating phase arc (r = 212)
      ctx.save();
      ctx.rotate(time * 0.16);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.34)';
      ctx.lineWidth = 2;
      ctx.setLineDash([28, 18, 8, 18]);
      ctx.beginPath();
      ctx.arc(0, 0, 212, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Counter-rotating magnetic confinement ring (r = 166)
      ctx.save();
      ctx.rotate(-time * 0.24);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([14, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, 166, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 subtle orange energy nodes orbiting on r = 166
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i;
        ctx.fillStyle = 'rgba(251, 146, 60, 0.72)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 166, Math.sin(a) * 166, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Complex harmonic containment rings for Level 3+ Vortex Chamber
      if (this.complexRings) {
        // Inner hex-phase ring (r = 92)
        ctx.save();
        ctx.rotate(time * 0.42);
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.36)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([10, 12]);
        ctx.beginPath();
        ctx.arc(0, 0, 92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6;
          ctx.fillStyle = i % 2 === 0 ? '#22d3ee' : '#fb923c';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 92, Math.sin(a) * 92, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Mid elliptical vortex induction ring
        ctx.save();
        ctx.rotate(-time * 0.32);
        ctx.scale(1.12, 0.88);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([20, 14]);
        ctx.beginPath();
        ctx.arc(0, 0, 138, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Outer segmented harmonic stator ring (r = 232)
        ctx.save();
        ctx.rotate(time * 0.11);
        for (let s = 0; s < 8; s++) {
          const start = (Math.PI * 2 * s) / 8 + 0.08;
          const end = start + Math.PI / 5;
          ctx.strokeStyle = s % 2 === 0 ? 'rgba(34, 211, 238, 0.35)' : 'rgba(251, 146, 60, 0.32)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, 232, start, end);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Radar / phase calibration sweep inside cyclotron pit
      const sweepAngle = time * 0.55;
      const sweepGrad = ctx.createRadialGradient(0, 0, 18, 0, 0, 240);
      sweepGrad.addColorStop(0, 'rgba(34, 211, 238, 0.02)');
      sweepGrad.addColorStop(1, 'rgba(34, 211, 238, 0.13)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 240, sweepAngle - 0.34, sweepAngle);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(251, 146, 60, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(sweepAngle) * 240, Math.sin(sweepAngle) * 240);
      ctx.stroke();

      ctx.restore();
    }

    _renderAnimatedEquipment(ctx) {
      const { time, width } = this;

      // Left Cryo Dewar subtle vapor vents (x = 59 & 101, y = 132)
      ctx.save();
      for (let v = 0; v < 2; v++) {
        const vx = 59 + v * 42;
        const vaporPhase = (time * 0.75 + v * 0.5) % 1;
        const vy = 128 - vaporPhase * 24;
        const vaporAlpha = (1 - vaporPhase) * 0.28;
        ctx.fillStyle = `rgba(103, 232, 249, ${vaporAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(vx + Math.sin(time * 2 + v) * 3, vy, 3 + vaporPhase * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Left RF Oscillator live sine wave trace (inside x=46..120, y=334..366)
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= 62; i += 2) {
        const px = 52 + i;
        const py = 350 + Math.sin(i * 0.24 + time * 6.5) * 9;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Left RF status LEDs
      for (let i = 0; i < 4; i++) {
        const blink = Math.sin(time * 3.5 + i * 1.3) > 0;
        ctx.fillStyle = i === 3 && blink ? '#fb923c' : blink ? '#22d3ee' : 'rgba(34, 211, 238, 0.2)';
        ctx.beginPath();
        ctx.arc(56 + i * 16, 386, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Right Mass Spectrometer animated bar spectrum
      const rx = width - 134;
      for (let b = 0; b < 8; b++) {
        const barH = 6 + Math.abs(Math.sin(time * 3.2 + b * 0.85)) * 22;
        ctx.fillStyle = b >= 6 ? 'rgba(251, 146, 60, 0.85)' : 'rgba(34, 211, 238, 0.8)';
        ctx.fillRect(rx + 13 + b * 8.5, 174 - barH, 5, barH);
      }

      // Right Vacuum Turbo-Pump spinning impeller
      const px = rx + 88 - 42;
      const py = 370;
      ctx.translate(px, py);
      ctx.rotate(time * 4.5);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(14, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    _renderRotorPositions(ctx) {
      const { cx, cy, time } = this;
      for (const rotor of this.rotors) {
        rotor.render(ctx, cx, cy, time);
      }
    }

    _buildStaticLightingLayer() {
      const { width, height, cx, cy } = this;
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d');

      // Overhead gantry floodlight cones casting soft cyan luminance onto towers
      const leftCone = ctx.createLinearGradient(110, 28, 110, 280);
      leftCone.addColorStop(0, 'rgba(34, 211, 238, 0.1)');
      leftCone.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = leftCone;
      ctx.beginPath();
      ctx.moveTo(68, 28);
      ctx.lineTo(132, 28);
      ctx.lineTo(188, 280);
      ctx.lineTo(24, 280);
      ctx.closePath();
      ctx.fill();

      const rightCone = ctx.createLinearGradient(width - 110, 28, width - 110, 280);
      rightCone.addColorStop(0, 'rgba(34, 211, 238, 0.1)');
      rightCone.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = rightCone;
      ctx.beginPath();
      ctx.moveTo(width - 132, 28);
      ctx.lineTo(width - 68, 28);
      ctx.lineTo(width - 24, 280);
      ctx.lineTo(width - 188, 280);
      ctx.closePath();
      ctx.fill();

      // Subtle warm orange ambient glow near RF rack & spectrometer
      const orangeGlowL = ctx.createRadialGradient(84, 370, 6, 84, 370, 95);
      orangeGlowL.addColorStop(0, 'rgba(251, 146, 60, 0.11)');
      orangeGlowL.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = orangeGlowL;
      ctx.fillRect(0, 270, 190, 200);

      const orangeGlowR = ctx.createRadialGradient(width - 84, 170, 6, width - 84, 170, 95);
      orangeGlowR.addColorStop(0, 'rgba(251, 146, 60, 0.11)');
      orangeGlowR.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = orangeGlowR;
      ctx.fillRect(width - 190, 70, 190, 200);

      // Subtle perimeter vignette for layered depth
      const vignette = ctx.createRadialGradient(cx, cy, 260, cx, cy, 600);
      vignette.addColorStop(0, 'rgba(2, 7, 18, 0)');
      vignette.addColorStop(1, 'rgba(2, 6, 14, 0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // Pre-build warm/cool core glow gradients once
      this.coreGlowWarm = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
      this.coreGlowWarm.addColorStop(0, 'rgba(251, 146, 60, 0.09)');
      this.coreGlowWarm.addColorStop(1, 'rgba(251, 146, 60, 0)');

      this.coreGlowCool = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
      this.coreGlowCool.addColorStop(0, 'rgba(34, 211, 238, 0.09)');
      this.coreGlowCool.addColorStop(1, 'rgba(34, 211, 238, 0)');

      return offscreen;
    }

    /**
     * Foreground lighting & vignette pass drawn after gameplay entities
     * using cached offscreen gradients for 60fps efficiency.
     */
    renderLighting(ctx, thermalState = null) {
      const { cx, cy } = this;
      ctx.drawImage(this.staticLightingLayer, 0, 0);

      const isExpansion = thermalState ? thermalState.isExpansion : false;
      ctx.save();
      ctx.fillStyle = isExpansion ? this.coreGlowWarm : this.coreGlowCool;
      ctx.beginPath();
      ctx.arc(cx, cy, 240, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  G1600.CyclotronLab = CyclotronLab;
})();
