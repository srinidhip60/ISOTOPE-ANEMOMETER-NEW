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
      this.interTowerTolerance =
        (sector && sector.interTowerToleranceMs) ?? this.config.INTER_TOWER_TOLERANCE_MS;
      this.holdDurationSec =
        (sector && sector.holdDurationSec) ?? this.config.HOLD_DURATION_SEC;
      this.minElapsedSec =
        (sector && sector.minElapsedSec) ?? this.config.MIN_ELAPSED_SEC;
      this.timeLimitSec =
        sector && sector.timeLimitSec !== undefined ? sector.timeLimitSec : null;
      this.splitLanes = Boolean(sector && sector.splitLanes);

      this.elapsedSec = 0;
      this.holdElapsed = 0;
      this.hasAdjustedRotor = false;
      this.completed = false;
      this.timedOut = false;
      this.statusCode = 'UNBALANCED'; // UNBALANCED | SETTLING | LOCKING | COMPLETE | TIMEOUT
      this.snapshot = {
        towerAAvg: 0,
        towerBAvg: 0,
        towerDelta: 0,
        laneADelta: 0,
        laneBDelta: 0,
        lanesSynced: false,
        towersMatched: false,
        balancedGauges: 0,
        totalGauges: 4,
        allGaugesBalanced: false,
        rotorsSettled: false,
        lockProgress: 0,
        timeRemaining: this.timeLimitSec,
        timeLimitSec: this.timeLimitSec,
        completed: false,
        timedOut: false,
        splitLanes: this.splitLanes,
        statusMessage: 'ADJUST ROTORS TO BALANCE TOWERS'
      };
    }

    markRotorAdjusted() {
      this.hasAdjustedRotor = true;
    }

    evaluate(dt, gauges, rotors, { isInteractive = true, isDraggingRotor = false } = {}) {
      if (this.completed || this.timedOut) {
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
      const towersMatched = towerDelta <= this.interTowerTolerance;

      // Dual-target lane comparison when opposing lane gauges share matched lane targets
      const gA1 = gauges.find((g) => g.id === 'G-A1');
      const gB1 = gauges.find((g) => g.id === 'G-B1');
      const gA2 = gauges.find((g) => g.id === 'G-A2');
      const gB2 = gauges.find((g) => g.id === 'G-B2');
      const laneADelta = gA1 && gB1 ? Math.abs(gA1.displaySpeed - gB1.displaySpeed) : 0;
      const laneBDelta = gA2 && gB2 ? Math.abs(gA2.displaySpeed - gB2.displaySpeed) : 0;
      const symmetricLaneTargets =
        Boolean(gA1 && gB1 && gA2 && gB2) &&
        Math.abs(gA1.targetRatio - gB1.targetRatio) < 0.05 &&
        Math.abs(gA2.targetRatio - gB2.targetRatio) < 0.05;
      const lanesSynced =
        !this.splitLanes ||
        !symmetricLaneTargets ||
        (laneADelta <= this.interTowerTolerance && laneBDelta <= this.interTowerTolerance);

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

      const timeRemaining =
        this.timeLimitSec !== null ? Math.max(0, this.timeLimitSec - this.elapsedSec) : null;
      const minTimeMet = this.elapsedSec >= this.minElapsedSec;
      const canAdvanceLock =
        isInteractive &&
        this.hasAdjustedRotor &&
        minTimeMet &&
        allGaugesBalanced &&
        towersMatched &&
        lanesSynced &&
        rotorsSettled;

      if (canAdvanceLock) {
        this.holdElapsed = Math.min(this.holdDurationSec, this.holdElapsed + dt);
      } else {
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
        statusMessage = this.splitLanes
          ? 'SYNC DUAL-LANE TARGETS BEFORE TIMER EXPIRES'
          : 'ROTATE R-01..R-04 TO MATCH TARGETS';
      } else if (allGaugesBalanced && towersMatched && lanesSynced && (!rotorsSettled || !minTimeMet)) {
        this.statusCode = 'SETTLING';
        statusMessage = isDraggingRotor
          ? 'RELEASE ROTOR TO LOCK EQUILIBRIUM'
          : 'STABILIZING AIRFLOW READINGS...';
      } else if (canAdvanceLock) {
        this.statusCode = 'LOCKING';
        const remaining = Math.max(0, this.holdDurationSec - this.holdElapsed);
        statusMessage = `HOLD EQUILIBRIUM (${remaining.toFixed(1)}s)`;
      } else if (allGaugesBalanced && (!towersMatched || !lanesSynced)) {
        this.statusCode = 'UNBALANCED';
        statusMessage =
          this.splitLanes && symmetricLaneTargets
            ? `SYNC LANES (A:${laneADelta.toFixed(1)} B:${laneBDelta.toFixed(1)})`
            : `EQUALIZE TOWERS (Δ ${towerDelta.toFixed(1)} m/s)`;
      } else {
        this.statusCode = 'UNBALANCED';
        statusMessage = `GAUGES ${balancedGauges}/${gauges.length} · Δ ${towerDelta.toFixed(1)} m/s`;
      }

      if (canAdvanceLock && this.holdElapsed >= this.holdDurationSec) {
        this.completed = true;
        this.statusCode = 'COMPLETE';
        statusMessage = 'CHAMBER EQUILIBRIUM LOCKED';
      } else if (isInteractive && this.timeLimitSec !== null && timeRemaining <= 0) {
        this.timedOut = true;
        this.statusCode = 'TIMEOUT';
        statusMessage = 'CALIBRATION TIMER EXPIRED';
      }

      this.snapshot = {
        towerAAvg,
        towerBAvg,
        towerDelta,
        laneADelta,
        laneBDelta,
        lanesSynced,
        towersMatched,
        balancedGauges,
        totalGauges: gauges.length,
        allGaugesBalanced,
        rotorsSettled,
        lockProgress,
        timeRemaining,
        timeLimitSec: this.timeLimitSec,
        completed: this.completed,
        timedOut: this.timedOut,
        splitLanes: this.splitLanes,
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

      // Tower A vs Tower B live wind comparison row (+ dual-lane / countdown info)
      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(`TWR-A ${s.towerAAvg.toFixed(1)}`, x + 12, y + 15);

      ctx.textAlign = 'center';
      if (s.timeRemaining !== null && s.timeRemaining !== undefined) {
        const urgent = s.timeRemaining <= 15;
        ctx.fillStyle = urgent ? '#fb923c' : s.towersMatched ? '#22d3ee' : '#e8f4fc';
        ctx.fillText(
          `Δ${s.towerDelta.toFixed(1)} · ${s.timeRemaining.toFixed(1)}s`,
          x + boxW / 2,
          y + 15
        );
      } else {
        ctx.fillStyle = s.towersMatched ? '#22d3ee' : '#fb923c';
        ctx.fillText(`Δ ${s.towerDelta.toFixed(1)} m/s`, x + boxW / 2, y + 15);
      }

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
