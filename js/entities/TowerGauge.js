(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Animated tower wind-speed dial gauge linked to an interactive CupRotor
   * and local environmental WindField conditions.
   */
  class TowerGauge {
    constructor({ id, label, towerId, x, y, width = 104, height = 86, rotor, targetRatio = 0.82 }) {
      this.id = id;
      this.label = label;
      this.towerId = towerId;
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      this.rotor = rotor;
      this.targetRatio = targetRatio;

      this.maxScale = 18.0; // m/s dial full-scale
      this.tolerance = 1.15; // ±m/s balanced window

      this.actualSpeed = 0;
      this.displaySpeed = 0;
      this.targetSpeed = 6.5;
      this.displayTargetSpeed = 6.5;
      this.envSpeed = 0;
      this.isBalanced = false;
      this.deltaState = 0; // -1 = low, 0 = balanced, +1 = high
    }

    reset() {
      this.displaySpeed = this.actualSpeed;
    }

    /**
     * Calculates wind speed from rotor angle, rotor angular momentum,
     * and local environmental airflow conditions.
     */
    update(dt, windField, level = 1) {
      const flow = windField.sampleAt(this.rotor.x, this.rotor.y);
      const windAngle = Math.atan2(flow.vy, flow.vx);
      const rotorAngle = this.rotor.getWorldAngle();
      const angleDiff = Math.atan2(
        Math.sin(windAngle - rotorAngle),
        Math.cos(windAngle - rotorAngle)
      );

      // Environmental speed in m/s at this station
      this.envSpeed = flow.speed / 11.5;

      // Aerodynamic capture efficiency from rotor deflection angle (0.28..1.0)
      const cosineMatch = (Math.cos(angleDiff) + 1) * 0.5;
      const angleFactor = 0.28 + 0.72 * Math.pow(cosineMatch, 1.15);

      // Slight transient perturbation from manual rotor movement
      const transient = Math.min(0.6, Math.abs(this.rotor.offsetVelocity) * 0.08);
      this.actualSpeed = G1600.MathUtils.clamp(
        this.envSpeed * angleFactor + transient,
        0,
        this.maxScale
      );

      // Target speed scales smoothly with chamber level / nominal environmental wind
      const nominalWindMs = (72 + (level - 1) * 14) / 11.5;
      this.targetSpeed = G1600.MathUtils.clamp(
        nominalWindMs * this.targetRatio,
        2.2,
        this.maxScale - 1.5
      );

      // Smooth needle interpolation
      const needleSmoothing = 1 - Math.exp(-9 * dt);
      this.displaySpeed = G1600.MathUtils.lerp(
        this.displaySpeed,
        this.actualSpeed,
        needleSmoothing
      );
      this.displayTargetSpeed = G1600.MathUtils.lerp(
        this.displayTargetSpeed,
        this.targetSpeed,
        1 - Math.exp(-5 * dt)
      );

      const diff = this.actualSpeed - this.targetSpeed;
      this.isBalanced = Math.abs(diff) <= this.tolerance;
      this.deltaState = this.isBalanced ? 0 : diff < 0 ? -1 : 1;
    }

    _valueToAngle(speed) {
      const ratio = G1600.MathUtils.clamp(speed / this.maxScale, 0, 1);
      // 210° sweep from -195° to +15°
      return (-195 + ratio * 210) * (Math.PI / 180);
    }

    render(ctx, time) {
      const { x, y, width, height } = this;
      const cx = x + width / 2;
      const dialCy = y + 43;
      const dialRadius = 26;

      ctx.save();

      // Gauge housing panel
      ctx.fillStyle = 'rgba(4, 12, 24, 0.92)';
      ctx.strokeStyle = this.isBalanced
        ? 'rgba(34, 211, 238, 0.52)'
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
      ctx.font = 'bold 11px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${this.displaySpeed.toFixed(1)}`, cx, dialCy + 13);

      ctx.fillStyle = 'rgba(136, 169, 196, 0.72)';
      ctx.font = '7px "Cascadia Mono", Consolas, monospace';
      ctx.fillText('m/s', cx, dialCy + 21);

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
