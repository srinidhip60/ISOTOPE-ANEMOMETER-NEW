(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Math helpers for 2D vector kinematics and interpolation.
   */
  G1600.MathUtils = {
    clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    },

    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    randomRange(min, max) {
      return min + Math.random() * (max - min);
    },

    distance(x1, y1, x2, y2) {
      return Math.hypot(x2 - x1, y2 - y1);
    },

    magnitude(x, y) {
      return Math.hypot(x, y);
    },

    weightedPick(items) {
      const total = items.reduce((sum, item) => sum + (item.weight || 1), 0);
      let roll = Math.random() * total;
      for (const item of items) {
        roll -= item.weight || 1;
        if (roll <= 0) return item;
      }
      return items[items.length - 1];
    }
  };
})();
