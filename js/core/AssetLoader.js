(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Loads optional image and JSON assets cleanly with safe fallbacks
   * when running from file:// or offline environments.
   */
  class AssetLoader {
    constructor() {
      this.images = new Map();
      this.data = new Map();
    }

    loadImage(key, src) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          this.images.set(key, img);
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }

    async loadJson(key, src, fallbackValue) {
      // Avoid noisy CORS errors when opened directly over file://
      if (window.location.protocol === 'file:') {
        this.data.set(key, fallbackValue);
        return fallbackValue;
      }
      try {
        const response = await fetch(src);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();
        this.data.set(key, json);
        return json;
      } catch {
        this.data.set(key, fallbackValue);
        return fallbackValue;
      }
    }

    async preloadAll(onProgress = null) {
      const { DEFAULT_ISOTOPES } = G1600.CONFIG;
      const report = (pct, label) => {
        if (typeof onProgress === 'function') onProgress(pct, label);
      };

      report(15, 'Loading chamber emblem...');
      await this.loadImage('emblem', 'assets/images/g1600-emblem.svg');

      report(50, 'Loading isotope decay catalog...');
      await this.loadJson('isotopes', 'assets/data/isotopes.json', { isotopes: DEFAULT_ISOTOPES });

      report(82, 'Calibrating cyclotron telemetry...');
      return this;
    }

    getIsotopeDefs() {
      const loaded = this.data.get('isotopes');
      if (loaded && Array.isArray(loaded.isotopes) && loaded.isotopes.length > 0) {
        const defaultsById = new Map(
          G1600.CONFIG.DEFAULT_ISOTOPES.map((item) => [item.id, item])
        );
        return loaded.isotopes.map((iso) => {
          const fallback = defaultsById.get(iso.id) || {};
          return {
            ...fallback,
            ...iso,
            weight: iso.weight ?? fallback.weight ?? 0.2,
            halfLifeSec: iso.halfLifeSec ?? fallback.halfLifeSec ?? 0.6,
            emissionRate: iso.emissionRate ?? fallback.emissionRate ?? 16,
            radiationWeight: iso.radiationWeight ?? fallback.radiationWeight ?? 1.0
          };
        });
      }
      return G1600.CONFIG.DEFAULT_ISOTOPES;
    }
  }

  G1600.AssetLoader = AssetLoader;
})();
