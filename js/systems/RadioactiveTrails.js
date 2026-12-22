(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Simulates radioactive particle trails using half-life-inspired exponential decay:
   *   I(t) = I0 * 2^(-t / halfLife)
   * Tracks particle lifetime, opacity, position, velocity, and aggregate radiation intensity.
   */
  class RadioactiveTrails {
    constructor(config = G1600.CONFIG.TRAILS) {
      this.config = config;
      this.particles = [];
      this.rawIntensity = 0;
      this.displayIntensity = 0;
      this.intensityRatio = 0;
    }

    reset() {
      this.particles.length = 0;
      this.rawIntensity = 0;
      this.displayIntensity = 0;
      this.intensityRatio = 0;
    }

    /**
     * Spawns a single decaying trail particle with explicit lifetime, opacity,
     * position, velocity, and half-life decay rate.
     */
    spawnParticle({
      x,
      y,
      vx = 0,
      vy = 0,
      radius = 4,
      color = '#22d3ee',
      halfLife = 0.6,
      initialOpacity = 0.78,
      radiationWeight = 1.0
    }) {
      if (this.particles.length >= this.config.MAX_PARTICLES) {
        this.particles.shift();
      }

      const lifetime = halfLife * this.config.LIFETIME_MULTIPLIER;
      this.particles.push({
        x,
        y,
        vx,
        vy,
        initialRadius: radius,
        radius,
        color,
        halfLife,
        lifetime,
        age: 0,
        initialOpacity,
        opacity: initialOpacity,
        radiationWeight,
        intensity: radiationWeight * initialOpacity
      });
    }

    /**
     * Emits a continuous trail wake particle behind a drifting isotope.
     */
    emitFromIsotope(iso) {
      const def = iso.def;
      const spreadAngle = Math.random() * Math.PI * 2;
      const spreadSpeed = 6 + Math.random() * 14;
      const offsetRadius = iso.radius * 0.35;

      this.spawnParticle({
        x: iso.x + Math.cos(spreadAngle) * offsetRadius,
        y: iso.y + Math.sin(spreadAngle) * offsetRadius,
        vx: -iso.vx * 0.14 + Math.cos(spreadAngle) * spreadSpeed,
        vy: -iso.vy * 0.14 + Math.sin(spreadAngle) * spreadSpeed,
        radius: Math.max(2.6, iso.radius * 0.48),
        color: def.color,
        halfLife: def.halfLifeSec || 0.6,
        initialOpacity: def.hazard ? 0.88 : 0.72,
        radiationWeight: def.radiationWeight || 1.0
      });
    }

    /**
     * Emits a radial burst of half-life-decaying particles (e.g., capture or pulse).
     */
    emitDecayBurst(x, y, color, count = 14, halfLife = 0.55, radiationWeight = 1.2) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = 35 + Math.random() * 95;
        this.spawnParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 3 + Math.random() * 2.5,
          color,
          halfLife: halfLife * (0.75 + Math.random() * 0.5),
          initialOpacity: 0.9,
          radiationWeight
        });
      }
    }

    /**
     * Advances all trail particles on every requestAnimationFrame step,
     * computing half-life exponential decay for opacity, size, and intensity.
     */
    update(dt) {
      const drag = Math.exp(-this.config.DRAG_COEFF * dt);
      let intensitySum = 0;

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= drag;
        p.vy *= drag;

        // Half-life exponential decay: N(t) = N0 * 2^(-t / t_1/2)
        const decayFactor = Math.pow(0.5, p.age / p.halfLife);
        p.opacity = p.initialOpacity * decayFactor;
        p.radius = p.initialRadius * (0.35 + 0.65 * decayFactor);
        p.intensity = p.radiationWeight * decayFactor;

        if (p.age >= p.lifetime || p.opacity < this.config.MIN_OPACITY) {
          this.particles.splice(i, 1);
          continue;
        }

        intensitySum += p.intensity;
      }

      this.rawIntensity = intensitySum;
      this.displayIntensity = G1600.MathUtils.lerp(
        this.displayIntensity,
        this.rawIntensity,
        1 - Math.exp(-6 * dt)
      );
      this.intensityRatio = G1600.MathUtils.clamp(
        this.displayIntensity / this.config.REFERENCE_INTENSITY,
        0,
        1
      );
    }

    getTelemetry() {
      const microSievertsPerHr = this.displayIntensity * 0.12;
      return {
        count: this.particles.length,
        intensityRaw: this.displayIntensity,
        intensityPct: Math.round(this.intensityRatio * 100),
        microSievertsPerHr,
        ratio: this.intensityRatio
      };
    }

    render(ctx) {
      if (this.particles.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const p of this.particles) {
        if (p.opacity <= 0.01) continue;

        // Soft glowing radioactive halo
        ctx.globalAlpha = p.opacity * 0.42;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // Bright decaying core
        ctx.globalAlpha = p.opacity;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    /**
     * Renders a compact live Particle Intensity meter at the lower chamber rim.
     */
    renderIntensityMeter(ctx, width) {
      const telemetry = this.getTelemetry();
      const boxW = 256;
      const boxH = 24;
      const x = (width - boxW) / 2;
      const y = 568;

      ctx.save();

      ctx.fillStyle = 'rgba(4, 12, 24, 0.86)';
      ctx.strokeStyle =
        telemetry.ratio > 0.72
          ? 'rgba(251, 146, 60, 0.68)'
          : 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, boxW, boxH, 6);
      } else {
        ctx.rect(x, y, boxW, boxH);
      }
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 8.5px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#88a9c4';
      ctx.fillText('FLUX', x + 9, y + 15);

      // Smooth intensity fill bar
      const barX = x + 42;
      const barY = y + 9;
      const barW = 104;
      const barH = 6;
      ctx.fillStyle = 'rgba(10, 25, 48, 0.95)';
      ctx.fillRect(barX, barY, barW, barH);

      const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      barGrad.addColorStop(0, '#22d3ee');
      barGrad.addColorStop(0.7, '#fb923c');
      barGrad.addColorStop(1, '#f43f5e');
      ctx.fillStyle = barGrad;
      ctx.fillRect(barX, barY, barW * telemetry.ratio, barH);

      ctx.textAlign = 'right';
      ctx.fillStyle = telemetry.ratio > 0.72 ? '#fb923c' : '#67e8f9';
      ctx.fillText(
        `${telemetry.microSievertsPerHr.toFixed(1)} μSv/h (${telemetry.count})`,
        x + boxW - 9,
        y + 15
      );

      ctx.restore();
    }
  }

  G1600.RadioactiveTrails = RadioactiveTrails;
})();
