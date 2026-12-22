(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * The G1600 Isotope Anemometer probe: three rotating cup-vanes whose angular
   * velocity tracks local wind speed + probe motion, plus a calibration pulse.
   */
  class Anemometer {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.rotorAngle = 0;
      this.vaneAngle = 0;
      this.rpm = 0;
      this.peakRpm = 0;
      this.pulseCooldown = 0;
      this.pulseTimer = 0;
      this.deflectFlashTimer = 0;
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.rotorAngle = 0;
      this.rpm = 0;
      this.peakRpm = 0;
      this.pulseCooldown = 0;
      this.pulseTimer = 0;
      this.deflectFlashTimer = 0;
    }

    triggerDeflectFlash() {
      this.deflectFlashTimer = 0.42;
    }

    triggerPulse() {
      if (this.pulseCooldown > 0) return false;
      this.pulseCooldown = G1600.CONFIG.PROBE.PULSE_COOLDOWN_SEC;
      this.pulseTimer = G1600.CONFIG.PROBE.PULSE_DURATION_SEC;
      return true;
    }

    isPulsing() {
      return this.pulseTimer > 0;
    }

    getPulseProgress() {
      if (this.pulseTimer <= 0) return 0;
      return 1 - this.pulseTimer / G1600.CONFIG.PROBE.PULSE_DURATION_SEC;
    }

    update(dt, input, windField, isInteractive = true) {
      const cfg = G1600.CONFIG;
      const { clamp, lerp } = G1600.MathUtils;

      if (this.pulseCooldown > 0) {
        this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
      }
      if (this.pulseTimer > 0) {
        this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      }
      if (this.deflectFlashTimer > 0) {
        this.deflectFlashTimer = Math.max(0, this.deflectFlashTimer - dt);
      }

      if (isInteractive) {
        const moveVec = input.getMovementVector();
        if (moveVec.x !== 0 || moveVec.y !== 0) {
          const kAlpha = 1 - Math.exp(-cfg.PROBE.DAMPING * dt);
          this.vx = lerp(this.vx, moveVec.x * cfg.PROBE.KEYBOARD_SPEED, kAlpha);
          this.vy = lerp(this.vy, moveVec.y * cfg.PROBE.KEYBOARD_SPEED, kAlpha);
          this.x += this.vx * dt;
          this.y += this.vy * dt;
        } else if (input.pointer.active) {
          const prevX = this.x;
          const prevY = this.y;
          const pAlpha = 1 - Math.exp(-14 * dt);
          this.x = lerp(this.x, input.pointer.x, pAlpha);
          this.y = lerp(this.y, input.pointer.y, pAlpha);
          this.vx = (this.x - prevX) / Math.max(dt, 0.001);
          this.vy = (this.y - prevY) / Math.max(dt, 0.001);
        } else {
          const decay = Math.exp(-9 * dt);
          this.vx *= decay;
          this.vy *= decay;
        }

        const pad = cfg.PROBE.BASE_RADIUS + 8;
        this.x = clamp(this.x, pad, cfg.LOGICAL_WIDTH - pad);
        this.y = clamp(this.y, pad, cfg.LOGICAL_HEIGHT - pad);
      }

      // Compute relative wind kinematics using the unified WindPhysics solver
      const flow = windField.sampleAt(this.x, this.y);
      const kinematics = G1600.WindPhysics.computeProbeKinematics({
        flow,
        probeVx: this.vx,
        probeVy: this.vy,
        vaneAngle: this.vaneAngle,
        isPulsing: this.isPulsing(),
        currentRpm: this.rpm,
        dt
      });

      this.vaneAngle = kinematics.vaneAngle;
      this.rotorAngle = (this.rotorAngle + kinematics.angularSpeed * dt) % (Math.PI * 2);
      this.rpm = kinematics.rpm;
      if (this.rpm > this.peakRpm) {
        this.peakRpm = this.rpm;
      }

      return flow;
    }

    render(ctx) {
      const cfg = G1600.CONFIG;
      ctx.save();
      ctx.translate(this.x, this.y);

      // Active Calibration Pulse shockwave
      if (this.isPulsing()) {
        const progress = this.getPulseProgress();
        const radius = cfg.PROBE.CAPTURE_RADIUS + progress * (cfg.PROBE.PULSE_RADIUS - cfg.PROBE.CAPTURE_RADIUS);
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = cfg.COLORS.PULSE_RING;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Deflection barrier feedback ring
      if (this.deflectFlashTimer > 0) {
        const flashAlpha = Math.min(1, this.deflectFlashTimer / 0.42);
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, cfg.PROBE.BASE_RADIUS + 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Sampling field reticle
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, cfg.PROBE.CAPTURE_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional wind-vane tail
      ctx.save();
      ctx.rotate(this.vaneAngle);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(28, 0);
      ctx.stroke();
      // Arrowhead pointing downwind
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(31, 0);
      ctx.lineTo(23, -4);
      ctx.lineTo(23, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 3-Cup Anemometer Rotor Arms
      ctx.save();
      ctx.rotate(this.rotorAngle);
      for (let i = 0; i < 3; i++) {
        const armAngle = (Math.PI * 2 * i) / 3;
        ctx.save();
        ctx.rotate(armAngle);

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(cfg.PROBE.BASE_RADIUS, 0);
        ctx.stroke();

        // Hemispherical sensor cup
        ctx.fillStyle = i === 0 ? '#fbbf24' : '#2dd4bf';
        ctx.beginPath();
        ctx.arc(cfg.PROBE.BASE_RADIUS, 0, 5.5, -Math.PI * 0.6, Math.PI * 0.6);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
      ctx.restore();

      // Central G1600 sensor hub
      const hubGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
      hubGrad.addColorStop(0, '#99f6e4');
      hubGrad.addColorStop(1, '#0f766e');
      ctx.fillStyle = hubGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e2f1f8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();
    }
  }

  G1600.Anemometer = Anemometer;
})();
