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

    COLORS: {
      BACKGROUND: '#040a10',
      GRID: 'rgba(30, 78, 104, 0.22)',
      GRID_MAJOR: 'rgba(45, 212, 191, 0.14)',
      STREAMLINE: 'rgba(56, 189, 248, 0.26)',
      PROBE_CORE: '#2dd4bf',
      PROBE_RING: '#38bdf8',
      PULSE_RING: '#99f6e4'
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
        hazard: false
      },
      {
        id: 'C-14',
        name: 'Carbon-14',
        symbol: 'C¹⁴',
        color: '#2dd4bf',
        radius: 10,
        points: 25,
        stabilityDelta: 6,
        weight: 0.28,
        hazard: false
      },
      {
        id: 'Rn-222',
        name: 'Radon-222',
        symbol: 'Rn²²²',
        color: '#fbbf24',
        radius: 11,
        points: 45,
        stabilityDelta: 9,
        weight: 0.14,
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
        hazard: true
      }
    ]
  });
})();
