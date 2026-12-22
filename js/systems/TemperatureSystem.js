(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  const PHASES = Object.freeze({
    EXPANSION: 'EXPANSION',
    CONTRACTION: 'CONTRACTION'
  });

  /**
   * Simulates dynamic chamber temperature cycling between EXPANSION (heating,
   * lower gas density, faster convective flow & lively rotors) and CONTRACTION
   * (cryogenic cooling, higher density, damped airflow & heavier rotor inertia).
   */
  class TemperatureSystem {
    constructor(config = G1600.CONFIG.THERMAL) {
      this.config = config;
      this.reset();
    }

    reset(sector = null) {
      this.time = 0;
      this.cyclePeriodSec =
        (sector && sector.thermalCycleSec) ?? this.config.CYCLE_PERIOD_SEC;
      this.amplitudeScale = (sector && sector.thermalAmplitudeScale) ?? 1.0;
      this.advancedThermal = Boolean(sector && sector.advancedThermal);
      this.tempC = this.config.NOMINAL_TEMP_C;
      this.displayTempC = this.config.NOMINAL_TEMP_C;
      this.heatImpulseC = 0;
      this.rateCPerSec = 1.0;
      this.phase = PHASES.EXPANSION;
      this.normalized = this._normalizeTemp(this.displayTempC);
    }

    _normalizeTemp(tempC) {
      const span = this.config.MAX_TEMP_C - this.config.MIN_TEMP_C;
      return G1600.MathUtils.clamp((tempC - this.config.MIN_TEMP_C) / span, 0, 1);
    }

    addPulseHeat() {
      this.heatImpulseC = Math.min(12, this.heatImpulseC + this.config.PULSE_HEAT_IMPULSE_C);
    }

    update(dt, level = 1, balancedGaugeCount = 0) {
      this.time += dt;
      this.heatImpulseC *= Math.exp(-0.55 * dt);

      const { MIN_TEMP_C, MAX_TEMP_C, NOMINAL_TEMP_C } = this.config;
      const omega = (Math.PI * 2) / this.cyclePeriodSec;

      // Balanced gauges gently moderate extreme thermal swings
      const damping = 1 - balancedGaugeCount * 0.05;
      const amplitude = (17 + (level - 1) * 2.5) * this.amplitudeScale * damping;
      const levelBias = (level - 1) * 2.2;

      const harmonic = this.advancedThermal
        ? Math.sin(this.time * omega) +
          0.38 * Math.sin(this.time * omega * 2.4) +
          0.2 * Math.cos(this.time * omega * 4.1)
        : Math.sin(this.time * omega) + 0.22 * Math.sin(this.time * omega * 2.1);

      const targetTempC = G1600.MathUtils.clamp(
        NOMINAL_TEMP_C + levelBias + amplitude * harmonic + this.heatImpulseC,
        MIN_TEMP_C,
        MAX_TEMP_C
      );

      const responseRate = this.advancedThermal ? 5.2 : 3.2;
      const prevTempC = this.tempC;
      this.tempC = G1600.MathUtils.lerp(this.tempC, targetTempC, 1 - Math.exp(-responseRate * dt));
      this.displayTempC = G1600.MathUtils.lerp(
        this.displayTempC,
        this.tempC,
        1 - Math.exp(-6.0 * dt)
      );

      const instantRate = (this.tempC - prevTempC) / Math.max(dt, 0.001);
      this.rateCPerSec = G1600.MathUtils.lerp(
        this.rateCPerSec,
        instantRate,
        1 - Math.exp(-4.0 * dt)
      );

      // Hysteresis avoids rapid phase flicker at turnaround peaks/troughs
      if (this.rateCPerSec >= 0.08) {
        this.phase = PHASES.EXPANSION;
      } else if (this.rateCPerSec <= -0.08) {
        this.phase = PHASES.CONTRACTION;
      }

      this.normalized = this._normalizeTemp(this.displayTempC);
      return this.getState();
    }

    getState() {
      const tempKelvin = this.displayTempC + 273.15;
      const nominalKelvin = this.config.NOMINAL_TEMP_C + 273.15;
      const isExpansion = this.phase === PHASES.EXPANSION;

      // Ideal-gas density ratio (T_ref / T): lower in expansion, higher in contraction
      const densityFactor = G1600.MathUtils.clamp(nominalKelvin / tempKelvin, 0.86, 1.12);

      // Convective wind velocity boost in expansion, contraction damping when cooling
      const thermalShift = (this.normalized - 0.36) * 0.28;
      const phaseBias = isExpansion ? 0.05 : -0.05;
      const windMultiplier = G1600.MathUtils.clamp(1.0 + thermalShift + phaseBias, 0.84, 1.18);

      // Rotor mechanical bearing reactivity & angular stiffness
      const rotorStiffness = isExpansion ? 16.5 : 10.8;
      const spinResponsiveness = G1600.MathUtils.clamp(
        (isExpansion ? 1.1 : 0.9) + (this.normalized - 0.4) * 0.14,
        0.84,
        1.18
      );

      return {
        tempC: this.displayTempC,
        tempKelvin,
        normalized: this.normalized,
        phase: this.phase,
        isExpansion,
        densityFactor,
        windMultiplier,
        rotorStiffness,
        spinResponsiveness
      };
    }
  }

  G1600.TemperatureSystem = TemperatureSystem;
})();
