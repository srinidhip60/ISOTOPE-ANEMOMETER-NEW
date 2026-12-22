(() => {
  'use strict';

  /**
   * Central namespace for the G1600 Isotope Anemometer game modules.
   */
  const G1600 = (window.G1600 = window.G1600 || {});

  G1600.CONFIG = Object.freeze({
    LOGICAL_WIDTH: 960,
    LOGICAL_HEIGHT: 600,
    GRID_STEP: 48,
    MAX_DELTA_SEC: 0.05,

    PROBE: {
      BASE_RADIUS: 22,
      CAPTURE_RADIUS: 34,
      PULSE_RADIUS: 118,
      PULSE_COOLDOWN_SEC: 3.0,
      PULSE_DURATION_SEC: 0.45,
      KEYBOARD_SPEED: 340,
      DAMPING: 10
    },

    CHAMBER: {
      INITIAL_STABILITY: 100,
      PASSIVE_DRIFT_PER_SEC: 1.4,
      POINTS_PER_LEVEL: 250,
      BASE_SPAWN_INTERVAL: 0.85,
      MIN_SPAWN_INTERVAL: 0.28,
      MAX_ISOTOPES: 38
    },

    PUZZLE: {
      TARGET_TOLERANCE_MS: 1.0,
      INTER_TOWER_TOLERANCE_MS: 1.2,
      HOLD_DURATION_SEC: 2.5,
      MIN_ELAPSED_SEC: 3.0,
      SETTLE_VELOCITY_RAD_SEC: 0.25,
      INITIAL_ROTOR_ANGLES_DEG: [-98, 92, -108, 102],
      VICTORY_SCORE_BONUS: 300
    },

    THERMAL: {
      MIN_TEMP_C: 18.0,
      MAX_TEMP_C: 84.0,
      NOMINAL_TEMP_C: 42.0,
      CYCLE_PERIOD_SEC: 24.0,
      PULSE_HEAT_IMPULSE_C: 4.5
    },

    TRAILS: {
      MAX_PARTICLES: 420,
      LIFETIME_MULTIPLIER: 4.5,
      MIN_OPACITY: 0.02,
      DRAG_COEFF: 2.1,
      REFERENCE_INTENSITY: 95.0
    },

    OBSTACLES: {
      WARMUP_SEC: 1.5,
      HALF_LIFE_SEC: 3.4,
      ACTIVE_THRESHOLD: 0.24,
      DISSIPATE_THRESHOLD: 0.06,
      CORRIDOR_RADIUS: 22,
      SPAWN_INTERVAL_SEC: 5.5,
      COLLISION_STABILITY_COST: 5,
      COLLISION_GRACE_SEC: 1.05
    },

    SECTORS: [
      {
        id: 'sector-01',
        code: 'SECTOR 01',
        name: 'Tutorial Room',
        difficulty: 'TUTORIAL',
        isTutorial: true,
        splitLanes: false,
        startLevel: 1,
        driftMultiplier: 0.45,
        turbulenceScale: 0.55,
        targetToleranceMs: 1.35,
        interTowerToleranceMs: 1.2,
        holdDurationSec: 1.6,
        minElapsedSec: 2.0,
        timeLimitSec: null,
        thermalCycleSec: 24.0,
        thermalAmplitudeScale: 0.85,
        initialRotorAnglesDeg: [-58, 64, -68, 54],
        laneTargetRatios: [0.78, 0.86, 0.84, 0.80],
        allowHazards: false,
        allowObstacles: false,
        description: 'Guided calibration room: learn rotor controls & tower balance with calm airflow.'
      },
      {
        id: 'sector-02',
        code: 'SECTOR 02',
        name: 'Split-Lane Sync',
        difficulty: 'MODERATE',
        isTutorial: false,
        splitLanes: true,
        startLevel: 2,
        driftMultiplier: 1.15,
        turbulenceScale: 1.05,
        targetToleranceMs: 0.85,
        interTowerToleranceMs: 1.0,
        holdDurationSec: 2.8,
        minElapsedSec: 3.0,
        timeLimitSec: 75,
        thermalCycleSec: 14.0,
        thermalAmplitudeScale: 1.25,
        initialRotorAnglesDeg: [-112, 104, 96, -104],
        laneTargetRatios: [0.92, 0.66, 0.92, 0.66],
        allowHazards: true,
        allowObstacles: true,
        description: 'Split shear lanes with dual targets, faster thermal cycles & 75s timer.'
      },
      {
        id: 'sector-03',
        code: 'SECTOR 03',
        name: 'Vortex Chamber',
        difficulty: 'TURBULENT',
        isTutorial: false,
        splitLanes: true,
        startLevel: 3,
        driftMultiplier: 1.3,
        turbulenceScale: 1.1,
        targetToleranceMs: 0.85,
        interTowerToleranceMs: 1.0,
        holdDurationSec: 2.8,
        minElapsedSec: 3.0,
        timeLimitSec: 65,
        thermalCycleSec: 12.0,
        thermalAmplitudeScale: 1.35,
        laneTargetRatios: [0.90, 0.68, 0.90, 0.68],
        allowHazards: true,
        allowObstacles: true,
        description: 'Swirling eddies requiring rapid pulse calibration before timer expiry.'
      },
      {
        id: 'sector-04',
        code: 'SECTOR 04',
        name: 'Critical Core',
        difficulty: 'EXTREME',
        isTutorial: false,
        splitLanes: true,
        startLevel: 4,
        driftMultiplier: 1.5,
        turbulenceScale: 1.18,
        targetToleranceMs: 0.78,
        interTowerToleranceMs: 0.95,
        holdDurationSec: 3.0,
        minElapsedSec: 3.0,
        timeLimitSec: 60,
        thermalCycleSec: 10.5,
        thermalAmplitudeScale: 1.45,
        laneTargetRatios: [0.94, 0.64, 0.94, 0.64],
        allowHazards: true,
        allowObstacles: true,
        description: 'High-velocity streams, dense Po²¹⁰ bursts & strict 60s countdown.'
      }
    ],

    DEFAULT_SETTINGS: {
      audioEnabled: true,
      volume: 80,
      streamlinesEnabled: true,
      inputMode: 'hybrid'
    },

    COLORS: {
      BACKGROUND: '#030814',
      GRID: 'rgba(34, 211, 238, 0.11)',
      GRID_MAJOR: 'rgba(34, 211, 238, 0.2)',
      ACCENT_ORANGE: 'rgba(251, 146, 60, 0.28)',
      STREAMLINE: 'rgba(34, 211, 238, 0.26)',
      PROBE_CORE: '#22d3ee',
      PROBE_RING: '#67e8f9',
      PULSE_RING: '#fb923c'
    },

    DEFAULT_ISOTOPES: [
      {
        id: 'He-4',
        name: 'Helium-4',
        symbol: 'He⁴',
        color: '#38bdf8',
        radius: 8,
        points: 10,
        stabilityDelta: 4,
        weight: 0.42,
        halfLifeSec: 0.42,
        emissionRate: 14,
        radiationWeight: 0.55,
        hazard: false
      },
      {
        id: 'C-14',
        name: 'Carbon-14',
        symbol: 'C¹⁴',
        color: '#22d3ee',
        radius: 10,
        points: 25,
        stabilityDelta: 6,
        weight: 0.28,
        halfLifeSec: 0.62,
        emissionRate: 18,
        radiationWeight: 0.95,
        hazard: false
      },
      {
        id: 'Rn-222',
        name: 'Radon-222',
        symbol: 'Rn²²²',
        color: '#fb923c',
        radius: 11,
        points: 45,
        stabilityDelta: 9,
        weight: 0.14,
        halfLifeSec: 0.82,
        emissionRate: 22,
        radiationWeight: 1.45,
        hazard: false
      },
      {
        id: 'Po-210',
        name: 'Polonium-210',
        symbol: 'Po²¹⁰',
        color: '#f43f5e',
        radius: 12,
        points: -20,
        stabilityDelta: -18,
        weight: 0.16,
        halfLifeSec: 1.0,
        emissionRate: 26,
        radiationWeight: 2.1,
        hazard: true
      }
    ]
  });
})();
