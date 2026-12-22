(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Simulates a continuous 2D laminar + turbulent airflow field across the chamber
   * and draws ambient wind streamlines on the HTML5 Canvas.
   */
  class WindField {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.time = 0;
      this.baseSpeed = 75;
      this.angle = 0.15;
      this.gustStrength = 0;
      this.turbulenceFactor = 1.0;
      this.splitLanes = false;
      this.vortexMode = false;
      this.streamlines = this._createStreamlines(46);
    }

    _createStreamlines(count) {
      const lines = [];
      for (let i = 0; i < count; i++) {
        lines.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          length: 16 + Math.random() * 26,
          alpha: 0.12 + Math.random() * 0.22
        });
      }
      return lines;
    }

    reset(sector = null) {
      this.time = 0;
      this.baseSpeed = 75;
      this.angle = 0.15;
      this.gustStrength = 0;
      this.turbulenceFactor = 1.0;
      this.splitLanes = Boolean(sector && sector.splitLanes);
      this.vortexMode = Boolean(sector && sector.vortexMode);
    }

    update(dt, level, turbulenceFactor = 1.0, thermalState = null) {
      this.time += dt;
      this.turbulenceFactor = G1600.MathUtils.clamp(turbulenceFactor, 0.7, 1.2);
      const thermalWindMult = thermalState ? thermalState.windMultiplier : 1.0;

      // Gently oscillate wind direction and ramp base speed with level + thermal phase
      this.angle = Math.sin(this.time * 0.24) * 0.55 + Math.cos(this.time * 0.11) * 0.35;
      this.gustStrength =
        Math.max(0, Math.sin(this.time * 0.7)) * (18 + level * 7) * this.turbulenceFactor;
      this.baseSpeed = (72 + (level - 1) * 14 + this.gustStrength) * thermalWindMult;

      for (const line of this.streamlines) {
        const flow = this.sampleAt(line.x, line.y);
        line.x += flow.vx * dt * 1.35;
        line.y += flow.vy * dt * 1.35;

        if (line.x > this.width + 30) line.x = -30;
        if (line.x < -30) line.x = this.width + 30;
        if (line.y > this.height + 30) line.y = -30;
        if (line.y < -30) line.y = this.height + 30;
      }
    }

    sampleAt(x, y) {
      const waveX = Math.sin(y * 0.011 + this.time * 1.4) * 26 * this.turbulenceFactor;
      const waveY = Math.cos(x * 0.009 - this.time * 1.1) * 30 * this.turbulenceFactor;

      if (!this.splitLanes) {
        const vx = Math.cos(this.angle) * this.baseSpeed + waveX;
        const vy = Math.sin(this.angle) * this.baseSpeed + waveY;
        return { vx, vy, speed: Math.hypot(vx, vy) };
      }

      // Split-lane shear profile: Upper Lane (y < midY) vs Lower Lane (y >= midY)
      const midY = this.height * 0.5;
      const blend = G1600.MathUtils.clamp((y - (midY - 22)) / 44, 0, 1);
      const upperAngle = this.angle - 0.16;
      const lowerAngle = -this.angle + 0.42;
      const laneAngle = G1600.MathUtils.lerp(upperAngle, lowerAngle, blend);
      const laneSpeedScale = G1600.MathUtils.lerp(1.08, 0.92, blend);

      let vx = Math.cos(laneAngle) * this.baseSpeed * laneSpeedScale + waveX;
      let vy = Math.sin(laneAngle) * this.baseSpeed * laneSpeedScale + waveY;

      // Add cyclotron vortex curl for Level 3+ Vortex Chamber
      if (this.vortexMode) {
        const dx = x - this.width * 0.5;
        const dy = y - this.height * 0.5;
        const dist = Math.hypot(dx, dy) || 1;
        const swirlMag = Math.min(48, dist * 0.18) * this.turbulenceFactor;
        const swirlDir = Math.sin(this.time * 0.22) >= -0.3 ? 1 : -1;
        vx += (-dy / dist) * swirlMag * swirlDir;
        vy += (dx / dist) * swirlMag * swirlDir;
      }

      return { vx, vy, speed: Math.hypot(vx, vy) };
    }

    render(ctx) {
      ctx.save();
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';

      for (const line of this.streamlines) {
        const flow = this.sampleAt(line.x, line.y);
        const speed = flow.speed || 1;
        const nx = flow.vx / speed;
        const ny = flow.vy / speed;

        ctx.strokeStyle = `rgba(56, 189, 248, ${line.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(line.x, line.y);
        ctx.lineTo(line.x - nx * line.length, line.y - ny * line.length);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  G1600.WindField = WindField;
})();
