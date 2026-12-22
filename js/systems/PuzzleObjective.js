(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Evaluates the main puzzle objective:
   * - Compares wind-speed readings across all towers (TOWER-A vs TOWER-B)
   * - Verifies every gauge & its smoothed needle are within configurable tolerance
   * - Prevents incorrect early victories via minimum runtime, rotor adjustment,
   *   settled-motion, and sustained-hold lock requirements
   * - Renders live balance comparison & completion progress on the Canvas
   */
  class PuzzleObjective {
    constructor(config = G1600.CONFIG.PUZZLE) {
      this.config = config;
      this.reset();
    }

    reset(sector = null) {
      this.targetTolerance =
        (sector && sector.targetToleranceMs) ?? this.config.TARGET_TOLERANCE_MS;
      this.holdDurationSec =
        (sector && sector.holdDurationSec) ?? this.config.HOLD_DURATION_SEC;
      this.minElapsedSec =
        (sector && sector.minElapsedSec) ?? this.config.MIN_ELAPSED_SEC;

      this.elapsedSec = 0;
      this.holdElapsed = 0;
      this.hasAdjustedRotor = false;
      this.completed = false;
      this.statusCode = 'UNBALANCED'; // UNBALANCED | SETTLING | LOCKING | COMPLETE
      this.snapshot = {
        towerAAvg: 0,
        towerBAvg: 0,
        towerDelta: 0,
        towersMatched: false,
        balancedGauges: 0,
        totalGauges: 4,
        allGaugesBalanced: false,
        rotorsSettled: false,
        lockProgress: 0,
        statusMessage: 'ADJUST ROTORS TO BALANCE TOWERS'
      };
    }

    markRotorAdjusted() {
      this.hasAdjustedRotor = true;
    }

    evaluate(dt, gauges, rotors, { isInteractive = true, isDraggingRotor = false } = {}) {
      if (this.completed) {
        return this.snapshot;
      }

      if (isInteractive) {
        this.elapsedSec += dt;
      }

      const towerAGauges = gauges.filter((g) => g.towerId === 'TOWER-A');
      const towerBGauges = gauges.filter((g) => g.towerId === 'TOWER-B');

      const avg = (list) =>
        list.length > 0
          ? list.reduce((sum, g) => sum + g.displaySpeed, 0) / list.length
          : 0;

      const towerAAvg = avg(towerAGauges);
      const towerBAvg = avg(towerBGauges);
      const towerDelta = Math.abs(towerAAvg - towerBAvg);
      const towersMatched = towerDelta <= this.config.INTER_TOWER_TOLERANCE_MS;

      const tol = this.targetTolerance;
      let balancedGauges = 0;
      for (const g of gauges) {
        const actualInBand = Math.abs(g.actualSpeed - g.targetSpeed) <= tol;
        const needleInBand = Math.abs(g.displaySpeed - g.targetSpeed) <= tol;
        if (actualInBand && needleInBand) {
          balancedGauges += 1;
        }
      }

      const allGaugesBalanced = gauges.length > 0 && balancedGauges === gauges.length;
      const rotorsSettled =
        !isDraggingRotor &&
        rotors.every((r) => Math.abs(r.offsetVelocity) <= this.config.SETTLE_VELOCITY_RAD_SEC);

      const minTimeMet = this.elapsedSec >= this.minElapsedSec;
      const canAdvanceLock =
        isInteractive &&
        this.hasAdjustedRotor &&
        minTimeMet &&
        allGaugesBalanced &&
        towersMatched &&
        rotorsSettled;

      if (canAdvanceLock) {
        this.holdElapsed = Math.min(this.holdDurationSec, this.holdElapsed + dt);
      } else {
        // Decay lock timer smoothly if conditions drop or drag is still active
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 2.2);
      }

      const lockProgress = G1600.MathUtils.clamp(
        this.holdElapsed / this.holdDurationSec,
        0,
        1
      );

      let statusMessage = `CALIBRATING ${balancedGauges}/${gauges.length} GAUGES`;
      if (!this.hasAdjustedRotor && isInteractive) {
        this.statusCode = 'UNBALANCED';
        statusMessage = 'ROTATE R-01..R-04 TO MATCH TARGETS';
      } else if (allGaugesBalanced && towersMatched && (!rotorsSettled || !minTimeMet)) {
        this.statusCode = 'SETTLING';
        statusMessage = isDraggingRotor
          ? 'RELEASE ROTOR TO LOCK EQUILIBRIUM'
          : 'STABILIZING AIRFLOW READINGS...';
      } else if (canAdvanceLock) {
        this.statusCode = 'LOCKING';
        const remaining = Math.max(0, this.holdDurationSec - this.holdElapsed);
        statusMessage = `HOLD EQUILIBRIUM (${remaining.toFixed(1)}s)`;
      } else if (allGaugesBalanced && !towersMatched) {
        this.statusCode = 'UNBALANCED';
        statusMessage = `EQUALIZE TOWERS (Δ ${towerDelta.toFixed(1)} m/s)`;
      } else {
        this.statusCode = 'UNBALANCED';
        statusMessage = `GAUGES ${balancedGauges}/${gauges.length} · Δ ${towerDelta.toFixed(1)} m/s`;
      }

      if (canAdvanceLock && this.holdElapsed >= this.holdDurationSec) {
        this.completed = true;
        this.statusCode = 'COMPLETE';
        statusMessage = 'CHAMBER EQUILIBRIUM LOCKED';
      }

      this.snapshot = {
        towerAAvg,
        towerBAvg,
        towerDelta,
        towersMatched,
        balancedGauges,
        totalGauges: gauges.length,
        allGaugesBalanced,
        rotorsSettled,
        lockProgress,
        completed: this.completed,
        elapsedSec: this.elapsedSec,
        statusCode: this.statusCode,
        statusMessage
      };

      return this.snapshot;
    }

    renderCanvasHud(ctx, width, time) {
      const s = this.snapshot;
      const boxW = 344;
      const boxH = 42;
      const x = (width - boxW) / 2;
      const y = 8;

      const isLocking = s.statusCode === 'LOCKING' || s.statusCode === 'COMPLETE';
      const isBalanced = s.allGaugesBalanced && s.towersMatched;

      ctx.save();

      // Top calibration bridge panel
      ctx.fillStyle = 'rgba(4, 12, 24, 0.88)';
      ctx.strokeStyle = isLocking
        ? 'rgba(34, 211, 238, 0.85)'
        : isBalanced
          ? 'rgba(34, 211, 238, 0.5)'
          : 'rgba(251, 146, 60, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, boxW, boxH, 8);
      } else {
        ctx.rect(x, y, boxW, boxH);
      }
      ctx.fill();
      ctx.stroke();

      // Tower A vs Tower B live wind comparison row
      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(`TWR-A ${s.towerAAvg.toFixed(1)}`, x + 12, y + 15);

      ctx.textAlign = 'center';
      ctx.fillStyle = s.towersMatched ? '#22d3ee' : '#fb923c';
      ctx.fillText(`Δ ${s.towerDelta.toFixed(1)} m/s`, x + boxW / 2, y + 15);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(`TWR-B ${s.towerBAvg.toFixed(1)}`, x + boxW - 12, y + 15);

      // Progress track for sustained equilibrium lock
      const barX = x + 12;
      const barY = y + 22;
      const barW = boxW - 24;
      const barH = 6;

      ctx.fillStyle = 'rgba(10, 25, 48, 0.95)';
      ctx.fillRect(barX, barY, barW, barH);

      if (s.lockProgress > 0) {
        const pulse = 0.8 + Math.sin(time * 8) * 0.2;
        ctx.fillStyle =
          s.statusCode === 'COMPLETE'
            ? '#22d3ee'
            : `rgba(34, 211, 238, ${pulse.toFixed(2)})`;
        ctx.fillRect(barX, barY, barW * s.lockProgress, barH);
      } else {
        const gaugeFrac = s.totalGauges > 0 ? s.balancedGauges / s.totalGauges : 0;
        ctx.fillStyle = 'rgba(251, 146, 60, 0.65)';
        ctx.fillRect(barX, barY, barW * gaugeFrac, barH);
      }

      // Live status text
      ctx.font = 'bold 8.5px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isLocking ? '#67e8f9' : '#88a9c4';
      ctx.fillText(s.statusMessage, x + boxW / 2, y + 39);

      ctx.restore();
    }
  }

  G1600.PuzzleObjective = PuzzleObjective;
})();
