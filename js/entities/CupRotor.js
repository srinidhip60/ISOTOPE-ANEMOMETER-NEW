(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  const DEG_TO_RAD = Math.PI / 180;
  const RAD_TO_DEG = 180 / Math.PI;

  /**
   * Independent interactive anemometer cup rotor mounted on a cyclotron gimbal.
   * Supports mouse-drag and keyboard rotation, smooth angle interpolation,
   * mechanical hard-stop limits, and wind-driven CW/CCW cup spin.
   */
  class CupRotor {
    constructor({ id, x, y, baseAngle, minDeg = -135, maxDeg = 135, initialDeg = 0, phase = 0 }) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.defaultBaseAngle = baseAngle;
      this.baseAngle = baseAngle;
      this.invertedMount = false;

      this.minOffset = minDeg * DEG_TO_RAD;
      this.maxOffset = maxDeg * DEG_TO_RAD;

      this.targetOffset = G1600.MathUtils.clamp(initialDeg * DEG_TO_RAD, this.minOffset, this.maxOffset);
      this.currentOffset = this.targetOffset;
      this.offsetVelocity = 0;

      // Independent cup rotor spin state & direction (+1 = CW, -1 = CCW)
      this.cupAngle = phase;
      this.spinDirection = 1;
      this.spinSpeed = 2.0;
      this.manualBoost = 0;
      this.rpm = 0;
      this.captureFactor = 0.6;
      this.rawMeasuredMs = 5.0;
      this.measuredWindMs = 5.0;

      // Interactive & visual feedback state
      this.hitRadius = 30;
      this.phase = phase;
      this.isHovered = false;
      this.isDragging = false;
      this.isSelected = false;
      this.alignment = 0;
      this.limitHitSide = 0; // -1 = min limit, +1 = max limit, 0 = none
      this.limitHitTimer = 0;
    }

    getWorldAngle() {
      return this.baseAngle + this.currentOffset;
    }

    getTargetWorldAngle() {
      return this.baseAngle + this.targetOffset;
    }

    getAngleDegrees() {
      return Math.round(this.currentOffset * RAD_TO_DEG);
    }

    reset(initialDeg = 0, inverted = false) {
      this.invertedMount = Boolean(inverted);
      this.baseAngle = this.invertedMount ? this.defaultBaseAngle + Math.PI : this.defaultBaseAngle;
      this.setTargetOffset(initialDeg * DEG_TO_RAD);
      this.isDragging = false;
      this.isHovered = false;
      this.limitHitTimer = 0;
      this.limitHitSide = 0;
      this.manualBoost = 0;
    }

    /**
     * Adjusts target deflection by deltaRad, enforcing mechanical rotation limits.
     * Returns true if a rotation limit hard-stop was newly struck.
     */
    rotateBy(deltaRad) {
      return this.setTargetOffset(this.targetOffset + deltaRad);
    }

    setTargetOffset(nextOffset) {
      const prevTarget = this.targetOffset;
      const clamped = G1600.MathUtils.clamp(nextOffset, this.minOffset, this.maxOffset);
      this.targetOffset = clamped;

      // Add subtle tactile momentum to the cup rotor when player turns the gimbal
      const appliedDelta = clamped - prevTarget;
      if (Math.abs(appliedDelta) > 0.0001) {
        this.manualBoost = G1600.MathUtils.clamp(
          this.manualBoost + appliedDelta * 10,
          -9,
          9
        );
      }

      const hitMin = nextOffset <= this.minOffset + 0.0001 && appliedDelta <= 0;
      const hitMax = nextOffset >= this.maxOffset - 0.0001 && appliedDelta >= 0;
      if (hitMin || hitMax) {
        const side = hitMin ? -1 : 1;
        const newlyHit = this.limitHitTimer <= 0.05 || this.limitHitSide !== side;
        this.limitHitSide = side;
        this.limitHitTimer = 0.28;
        return newlyHit;
      }
      return false;
    }

    containsPoint(px, py) {
      return Math.hypot(px - this.x, py - this.y) <= this.hitRadius;
    }

    update(dt, windField, level = 1, sector = null, thermalState = null) {
      if (this.limitHitTimer > 0) {
        this.limitHitTimer = Math.max(0, this.limitHitTimer - dt);
      }

      // Smooth exponential angle interpolation modulated by thermal bearing stiffness
      const prevOffset = this.currentOffset;
      const stiffness = thermalState ? thermalState.rotorStiffness : 14;
      const smoothing = 1 - Math.exp(-stiffness * dt);
      this.currentOffset = G1600.MathUtils.lerp(this.currentOffset, this.targetOffset, smoothing);
      if (Math.abs(this.targetOffset - this.currentOffset) < 0.0005) {
        this.currentOffset = this.targetOffset;
      }
      this.offsetVelocity = (this.currentOffset - prevOffset) / Math.max(dt, 0.001);

      // Decay manual drag/key torque boost
      this.manualBoost *= Math.exp(-4.5 * dt);

      // Delegate wind-rotor aerodynamic coupling to unified WindPhysics solver
      const flow = windField.sampleAt(this.x, this.y);
      const kinematics = G1600.WindPhysics.computeRotorKinematics({
        flow,
        rotorAngle: this.getWorldAngle(),
        manualBoost: this.manualBoost,
        offsetVelocity: this.offsetVelocity,
        currentSpinSpeed: this.spinSpeed,
        currentMeasuredMs: this.measuredWindMs,
        level,
        sector,
        thermalState,
        dt
      });

      this.alignment = kinematics.alignment;
      this.captureFactor = kinematics.captureFactor;
      this.spinSpeed = kinematics.spinSpeed;
      this.spinDirection = kinematics.spinDirection;
      this.rpm = kinematics.rpm;
      this.rawMeasuredMs = kinematics.rawMeasuredMs;
      this.measuredWindMs = kinematics.measuredWindMs;

      this.cupAngle = (this.cupAngle + this.spinSpeed * dt) % (Math.PI * 2);
    }

    render(ctx, centerX, centerY, time) {
      const worldAngle = this.getWorldAngle();
      const targetWorldAngle = this.getTargetWorldAngle();
      const aligned = this.alignment >= 0.82;

      ctx.save();

      // Calibration sightline to cyclotron center
      ctx.strokeStyle = aligned
        ? 'rgba(34, 211, 238, 0.28)'
        : 'rgba(136, 169, 196, 0.11)';
      ctx.lineWidth = aligned ? 1.4 : 1;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(centerX, centerY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(this.x, this.y);

      // Selection / hover outer halo
      if (this.isDragging || this.isSelected || this.isHovered) {
        ctx.save();
        ctx.strokeStyle = this.isDragging
          ? 'rgba(251, 146, 60, 0.85)'
          : this.isSelected
            ? 'rgba(34, 211, 238, 0.72)'
            : 'rgba(103, 232, 249, 0.45)';
        ctx.lineWidth = this.isDragging ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 29, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Mechanical rotation limit arc & hard-stop bumpers
      const arcStart = this.baseAngle + this.minOffset;
      const arcEnd = this.baseAngle + this.maxOffset;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24, arcStart, arcEnd);
      ctx.stroke();

      // Limit hard-stop end caps
      this._renderLimitStop(ctx, arcStart, this.limitHitSide === -1 && this.limitHitTimer > 0);
      this._renderLimitStop(ctx, arcEnd, this.limitHitSide === 1 && this.limitHitTimer > 0);

      // Ghost target angle tick (shows interpolation lead when rotating fast)
      if (Math.abs(this.targetOffset - this.currentOffset) > 0.015) {
        ctx.save();
        ctx.rotate(targetWorldAngle);
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(27, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Gimbal housing base
      ctx.fillStyle = 'rgba(5, 14, 28, 0.9)';
      ctx.strokeStyle = aligned
        ? 'rgba(34, 211, 238, 0.75)'
        : 'rgba(34, 211, 238, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotatable directional vane & orientation needle
      ctx.save();
      ctx.rotate(worldAngle);
      ctx.strokeStyle = aligned ? '#22d3ee' : '#fb923c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(23, 0);
      ctx.stroke();

      // Vane arrowhead
      ctx.fillStyle = aligned ? '#67e8f9' : '#fb923c';
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(19, -4);
      ctx.lineTo(19, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Spinning 3-cup rotor assembly with velocity motion-trail arcs
      const speedNorm = Math.min(1, Math.abs(this.spinSpeed) / 9);
      ctx.save();
      ctx.rotate(this.cupAngle);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / 3);

        // Motion blur trail behind each cup matching independent spinDirection
        if (speedNorm > 0.15) {
          const trailSpan = 0.25 + speedNorm * 0.45;
          ctx.strokeStyle =
            this.spinDirection > 0
              ? `rgba(34, 211, 238, ${(0.28 * speedNorm).toFixed(2)})`
              : `rgba(251, 146, 60, ${(0.28 * speedNorm).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (this.spinDirection > 0) {
            ctx.arc(0, 0, 13, -trailSpan, 0);
          } else {
            ctx.arc(0, 0, 13, 0, trailSpan);
          }
          ctx.stroke();
        }

        // Cup arm
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(13, 0);
        ctx.stroke();

        // Anemometer cup hemisphere oriented to spin direction
        ctx.fillStyle = i === 0 ? '#fb923c' : '#22d3ee';
        ctx.beginPath();
        const cupStart = this.spinDirection > 0 ? -Math.PI * 0.65 : Math.PI * 0.35;
        ctx.arc(13, 0, 3.2, cupStart, cupStart + Math.PI);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
      ctx.restore();

      // Central bearing cap
      ctx.fillStyle = this.isDragging ? '#fb923c' : '#e8f4fc';
      ctx.beginPath();
      ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing status ring on active/selected rotor
      if (this.isSelected) {
        const pulse = 0.45 + Math.sin(time * 5) * 0.25;
        ctx.strokeStyle = `rgba(34, 211, 238, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 33, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Live telemetry label: ID, deflection angle, spin direction
      const deg = this.getAngleDegrees();
      const degText = `${deg >= 0 ? '+' : ''}${deg}°`;
      const dirText = this.spinDirection >= 0 ? 'CW' : 'CCW';
      const invSuffix = this.invertedMount ? ' INV' : '';
      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = this.isDragging || this.limitHitTimer > 0
        ? '#fb923c'
        : this.isSelected || aligned
          ? '#67e8f9'
          : 'rgba(136, 169, 196, 0.85)';
      ctx.fillText(`${this.id} ${degText} ${dirText}${invSuffix}`, 0, 42);

      ctx.restore();
    }

    _renderLimitStop(ctx, angle, isFlashing) {
      const rx = Math.cos(angle) * 24;
      const ry = Math.sin(angle) * 24;
      ctx.save();
      ctx.fillStyle = isFlashing ? '#f43f5e' : 'rgba(251, 146, 60, 0.72)';
      ctx.beginPath();
      ctx.arc(rx, ry, isFlashing ? 4.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  G1600.CupRotor = CupRotor;
})();
