(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Unified custom wind physics calculation system for the G1600 Cyclotron Lab.
   * Ensures consistent unit conversions (px/s <-> m/s), aerodynamic rotor-angle
   * coupling, critically-damped reading smoothing, and reachable balance targets.
   */
  const WindPhysics = {
    CONSTANTS: Object.freeze({
      PX_PER_MS: 12.0,
      MAX_GAUGE_MS: 18.0,
      MIN_CAPTURE_EFFICIENCY: 0.26,
      CAPTURE_EXPONENT: 1.2,
      ROTOR_GEAR_RATIO: 6.0,
      PROBE_GEAR_RATIO: 8.0,
      NEEDLE_STIFFNESS: 52.0,
      NEEDLE_DAMPING: 14.0,
      READING_SMOOTH_RATE: 7.5
    }),

    pxToMs(speedPx) {
      return speedPx / this.CONSTANTS.PX_PER_MS;
    },

    msToPx(speedMs) {
      return speedMs * this.CONSTANTS.PX_PER_MS;
    },

    shortestAngleDiff(targetAngle, sourceAngle) {
      return Math.atan2(
        Math.sin(targetAngle - sourceAngle),
        Math.cos(targetAngle - sourceAngle)
      );
    },

    /**
     * Second-order critically-damped spring integrator for smooth, realistic
     * instrument needle and wind-reading transitions without abrupt jumps.
     */
    stepSpringDamper(value, velocity, target, dt, stiffness = this.CONSTANTS.NEEDLE_STIFFNESS, damping = this.CONSTANTS.NEEDLE_DAMPING) {
      const accel = (target - value) * stiffness - velocity * damping;
      const nextVelocity = velocity + accel * dt;
      const nextValue = value + nextVelocity * dt;
      return { value: nextValue, velocity: nextVelocity };
    },

    /**
     * Computes environmental airflow conditions (m/s, wind angle, air density factor)
     * from a WindField sample, active chamber level/sector, and thermal state.
     */
    computeEnvironment(flow, level = 1, sector = null, thermalState = null) {
      const envSpeedMs = this.pxToMs(flow.speed);
      const windAngle = Math.atan2(flow.vy, flow.vx);
      const driftMult = sector && sector.driftMultiplier ? sector.driftMultiplier : 1.0;
      const thermalDensity = thermalState ? thermalState.densityFactor : 1.0;
      const thermalWindMult = thermalState ? thermalState.windMultiplier : 1.0;

      // Combine sector pressure & ideal-gas thermal expansion/contraction density
      const airDensity =
        (1.0 + (level - 1) * 0.025 + (driftMult - 1.0) * 0.08) * thermalDensity;
      const nominalSpeedMs = this.pxToMs((72 + (level - 1) * 14) * thermalWindMult);

      return {
        envSpeedMs,
        windAngle,
        airDensity,
        nominalSpeedMs
      };
    },

    /**
     * Computes rotor capture efficiency, spin torque/direction, RPM, and instantaneous
     * wind speed reading based on rotor orientation relative to local wind & temperature.
     */
    computeRotorKinematics({
      flow,
      rotorAngle,
      manualBoost = 0,
      offsetVelocity = 0,
      currentSpinSpeed = 0,
      currentMeasuredMs = 0,
      level = 1,
      sector = null,
      thermalState = null,
      dt = 0.016
    }) {
      const env = this.computeEnvironment(flow, level, sector, thermalState);
      const angleDiff = this.shortestAngleDiff(env.windAngle, rotorAngle);

      // Alignment (0..1): 1 when facing directly along local flow vector
      const alignment = (Math.cos(angleDiff) + 1) * 0.5;
      const captureFactor =
        this.CONSTANTS.MIN_CAPTURE_EFFICIENCY +
        (1 - this.CONSTANTS.MIN_CAPTURE_EFFICIENCY) *
          Math.pow(alignment, this.CONSTANTS.CAPTURE_EXPONENT);

      // Tangential aerodynamic torque sets spin direction (+1 CW, -1 CCW)
      const spinResp = thermalState ? thermalState.spinResponsiveness : 1.0;
      const cross = Math.sin(angleDiff);
      const spinSign = cross >= -0.18 ? 1 : -1;
      const windTorque =
        (1.4 + env.envSpeedMs * 0.52 * captureFactor * env.airDensity) * spinResp * spinSign;
      const targetSpinSpeed = windTorque + manualBoost;

      const spinSmoothing = 1 - Math.exp(-8.5 * dt);
      const spinSpeed = G1600.MathUtils.lerp(currentSpinSpeed, targetSpinSpeed, spinSmoothing);
      const spinDirection = Math.abs(spinSpeed) > 0.06 ? (spinSpeed >= 0 ? 1 : -1) : spinSign;

      const rpm = Math.round(
        (Math.abs(spinSpeed) / (Math.PI * 2)) * 60 * this.CONSTANTS.ROTOR_GEAR_RATIO
      );

      // Effective wind reading at this rotor including air density & subtle drag transient
      const transient = Math.min(0.45, Math.abs(offsetVelocity) * 0.06);
      const rawMeasuredMs = G1600.MathUtils.clamp(
        env.envSpeedMs * captureFactor * env.airDensity + transient,
        0,
        this.CONSTANTS.MAX_GAUGE_MS
      );

      // Smooth exponential filter so wind readings respond smoothly to rotor adjustments
      const readingAlpha = 1 - Math.exp(-this.CONSTANTS.READING_SMOOTH_RATE * dt);
      const measuredWindMs = G1600.MathUtils.lerp(currentMeasuredMs, rawMeasuredMs, readingAlpha);

      return {
        env,
        angleDiff,
        alignment,
        captureFactor,
        spinSpeed,
        spinDirection,
        rpm,
        rawMeasuredMs,
        measuredWindMs
      };
    },

    /**
     * Computes a physically reachable target wind speed (m/s) for a tower gauge
     * given the current chamber level, sector, thermal state, and bay ratio.
     */
    computeReachableTargetMs({ flow, level = 1, sector = null, thermalState = null, targetRatio = 0.8 }) {
      const env = this.computeEnvironment(flow, level, sector, thermalState);
      const blendedEnvMs = env.nominalSpeedMs * 0.65 + env.envSpeedMs * 0.35;
      const minReachable = blendedEnvMs * this.CONSTANTS.MIN_CAPTURE_EFFICIENCY * env.airDensity;
      const maxReachable = blendedEnvMs * env.airDensity;

      const nominalTarget = env.nominalSpeedMs * env.airDensity * targetRatio;
      const safeMin = Math.min(maxReachable, minReachable + 0.35);
      const safeMax = Math.max(safeMin, maxReachable - 0.25);

      return G1600.MathUtils.clamp(
        nominalTarget,
        Math.max(1.8, safeMin),
        Math.min(this.CONSTANTS.MAX_GAUGE_MS - 1.5, safeMax)
      );
    },

    /**
     * Unified kinematics for the player-piloted G1600 Anemometer probe.
     */
    computeProbeKinematics({ flow, probeVx, probeVy, vaneAngle, isPulsing, currentRpm, dt }) {
      const relVx = flow.vx - probeVx * 0.35;
      const relVy = flow.vy - probeVy * 0.35;
      const relSpeedPx = Math.hypot(relVx, relVy);
      const relSpeedMs = this.pxToMs(relSpeedPx);

      const targetVaneAngle = Math.atan2(flow.vy, flow.vx);
      const angleDiff = this.shortestAngleDiff(targetVaneAngle, vaneAngle);
      const nextVaneAngle = vaneAngle + angleDiff * Math.min(1, dt * 6);

      const angularSpeed = 2.0 + relSpeedMs * 1.02 + (isPulsing ? 10 : 0);
      const instantRpm = Math.round(
        (angularSpeed / (Math.PI * 2)) * 60 * this.CONSTANTS.PROBE_GEAR_RATIO
      );
      const rpm = Math.round(
        G1600.MathUtils.lerp(currentRpm, instantRpm, 1 - Math.exp(-8 * dt))
      );

      return {
        relSpeedPx,
        relSpeedMs,
        vaneAngle: nextVaneAngle,
        angularSpeed,
        rpm
      };
    }
  };

  G1600.WindPhysics = WindPhysics;
})();
