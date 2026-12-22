(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Animated tower wind-speed dial gauge linked to an interactive CupRotor
   * and local environmental WindField conditions.
   */
  class TowerGauge {
    constructor({ id, label, towerId, x, y, width = 104, height = 86, rotor, targetRatio = 0.82, tolerance }) {
      this.id = id;
      this.label = label;
      this.towerId = towerId;
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      this.rotor = rotor;
      this.targetRatio = targetRatio;

      this.maxScale = G1600.WindPhysics.CONSTANTS.MAX_GAUGE_MS; // m/s dial full-scale
      this.tolerance = tolerance ?? G1600.CONFIG.PUZZLE.TARGET_TOLERANCE_MS;

      this.actualSpeed = 5.0;
      this.displaySpeed = 5.0;
      this.needleVelocity = 0;
      this.targetSpeed = 6.5;
      this.displayTargetSpeed = 6.5;
      this.envSpeed = 0;
      this.isBalanced = false;
      this.balanceFlashTimer = 0;
      this.deltaState = 0; // -1 = low, 0 = balanced, +1 = high
    }

    reset(tolerance = G1600.CONFIG.PUZZLE.TARGET_TOLERANCE_MS, targetRatio = null) {
      this.tolerance = tolerance;
      if (targetRatio !== null) {
        this.targetRatio = targetRatio;
      }
      this.displaySpeed = this.actualSpeed;
      this.needleVelocity = 0;
      this.balanceFlashTimer = 0;
    }

    /**
     * Reads smooth rotor-coupled wind speed and computes reachable target
     * speed using the unified WindPhysics solver.
     */
    update(dt, windField, level = 1, sector = null, thermalState = null) {
      const flow = windField.sampleAt(this.rotor.x, this.rotor.y);
      this.envSpeed = G1600.WindPhysics.pxToMs(flow.speed);
      this.actualSpeed = this.rotor.measuredWindMs;

      this.targetSpeed = G1600.WindPhysics.computeReachableTargetMs({
        flow,
        level,
        sector,
        thermalState,
        targetRatio: this.targetRatio
      });

      // Critically-damped 2nd-order spring needle motion for realistic response
      const needleStep = G1600.WindPhysics.stepSpringDamper(
        this.displaySpeed,
        this.needleVelocity,
        this.actualSpeed,
        dt
      );
      this.displaySpeed = G1600.MathUtils.clamp(needleStep.value, 0, this.maxScale);
      this.needleVelocity = needleStep.velocity;

      this.displayTargetSpeed = G1600.MathUtils.lerp(
        this.displayTargetSpeed,
        this.targetSpeed,
        1 - Math.exp(-5 * dt)
      );

      if (this.balanceFlashTimer > 0) {
        this.balanceFlashTimer = Math.max(0, this.balanceFlashTimer - dt);
      }

      const wasBalanced = this.isBalanced;
      const diff = this.actualSpeed - this.targetSpeed;
      this.isBalanced = Math.abs(diff) <= this.tolerance;
      this.deltaState = this.isBalanced ? 0 : diff < 0 ? -1 : 1;

      const newlyBalanced = !wasBalanced && this.isBalanced;
      if (newlyBalanced) {
        this.balanceFlashTimer = 0.55;
      }
      return newlyBalanced;
    }

    _valueToAngle(speed) {
      const ratio = G1600.MathUtils.clamp(speed / this.maxScale, 0, 1);
      // 210° sweep from -195° to +15°
      return (-195 + ratio * 210) * (Math.PI / 180);
    }

    render(ctx, time) {
      const { x, y, width, height } = this;
      const cx = x + width / 2;
      const isCompact = height < 80;
      const dialCy = y + (isCompact ? 37 : 43);
      const dialRadius = isCompact ? 21 : 26;

      ctx.save();

      // Gauge housing panel + balance lock glow
      ctx.fillStyle = 'rgba(4, 12, 24, 0.92)';
      ctx.strokeStyle = this.isBalanced
        ? 'rgba(34, 211, 238, 0.62)'
        : 'rgba(251, 146, 60, 0.62)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, width, height, 6);
      } else {
        ctx.rect(x, y, width, height);
      }
      ctx.fill();
      ctx.stroke();

      if (this.balanceFlashTimer > 0) {
        const glowAlpha = (this.balanceFlashTimer / 0.55) * 0.65;
        ctx.save();
        ctx.strokeStyle = `rgba(103, 232, 249, ${glowAlpha.toFixed(2)})`;
        ctx.lineWidth = 3.2;
        ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);
        ctx.restore();
      }

      // Header row: Gauge ID + Rotor link + Status LED
      ctx.fillStyle = 'rgba(136, 169, 196, 0.88)';
      ctx.font = 'bold 8px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${this.label}·${this.rotor.id}`, x + 6, y + 11);

      const ledBlink = !this.isBalanced && Math.sin(time * 7) > 0;
      ctx.fillStyle = this.isBalanced
        ? '#22d3ee'
        : ledBlink
          ? '#f43f5e'
          : '#fb923c';
      ctx.beginPath();
      ctx.arc(x + width - 9, y + 8, 3, 0, Math.PI * 2);
      ctx.fill();

      // Dial background arc
      const startAngle = this._valueToAngle(0);
      const endAngle = this._valueToAngle(this.maxScale);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, dialCy, dialRadius, startAngle, endAngle);
      ctx.stroke();

      // Target balanced tolerance zone arc
      const minTolAngle = this._valueToAngle(this.displayTargetSpeed - this.tolerance);
      const maxTolAngle = this._valueToAngle(this.displayTargetSpeed + this.tolerance);
      ctx.strokeStyle = this.isBalanced
        ? 'rgba(34, 211, 238, 0.55)'
        : 'rgba(251, 146, 60, 0.42)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(cx, dialCy, dialRadius, minTolAngle, maxTolAngle);
      ctx.stroke();

      // Active value sweep arc
      const valAngle = this._valueToAngle(this.displaySpeed);
      ctx.strokeStyle = this.isBalanced ? '#22d3ee' : '#fb923c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, dialCy, dialRadius - 5, startAngle, valAngle);
      ctx.stroke();

      // Dial tick marks
      ctx.strokeStyle = 'rgba(136, 169, 196, 0.45)';
      ctx.lineWidth = 1;
      for (let t = 0; t <= 6; t++) {
        const tickAngle = this._valueToAngle((this.maxScale / 6) * t);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(tickAngle) * (dialRadius - 3), dialCy + Math.sin(tickAngle) * (dialRadius - 3));
        ctx.lineTo(cx + Math.cos(tickAngle) * (dialRadius + 2), dialCy + Math.sin(tickAngle) * (dialRadius + 2));
        ctx.stroke();
      }

      // Target marker triangle on dial rim
      const targetAngle = this._valueToAngle(this.displayTargetSpeed);
      ctx.save();
      ctx.translate(cx, dialCy);
      ctx.rotate(targetAngle);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(dialRadius - 1, 0);
      ctx.lineTo(dialRadius + 5, -3);
      ctx.lineTo(dialRadius + 5, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Animated gauge needle
      ctx.save();
      ctx.translate(cx, dialCy);
      ctx.rotate(valAngle);
      ctx.strokeStyle = this.isBalanced ? '#67e8f9' : '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(dialRadius - 4, 0);
      ctx.stroke();
      ctx.restore();

      // Needle hub cap
      ctx.fillStyle = '#e8f4fc';
      ctx.beginPath();
      ctx.arc(cx, dialCy, 3, 0, Math.PI * 2);
      ctx.fill();

      // Numerical reading (actual m/s) inside lower dial space
      ctx.fillStyle = this.isBalanced ? '#67e8f9' : '#fb923c';
      ctx.font = `bold ${isCompact ? 10 : 11}px "Cascadia Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`${this.displaySpeed.toFixed(1)}`, cx, dialCy + (isCompact ? 11 : 13));

      ctx.fillStyle = 'rgba(136, 169, 196, 0.72)';
      ctx.font = '7px "Cascadia Mono", Consolas, monospace';
      ctx.fillText('m/s', cx, dialCy + (isCompact ? 18 : 21));

      // Footer row: Target value + Balanced/Unbalanced tag
      ctx.font = 'bold 8px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#88a9c4';
      ctx.fillText(`TGT ${this.targetSpeed.toFixed(1)}`, x + 6, y + height - 7);

      ctx.textAlign = 'right';
      ctx.fillStyle = this.isBalanced ? '#22d3ee' : '#fb923c';
      const statusText = this.isBalanced ? 'BALANCED' : this.deltaState < 0 ? 'LOW' : 'HIGH';
      ctx.fillText(statusText, x + width - 6, y + height - 7);

      ctx.restore();
    }
  }

  G1600.TowerGauge = TowerGauge;
})();
