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

    async preloadAll() {
      const { DEFAULT_ISOTOPES } = G1600.CONFIG;
      await Promise.all([
        this.loadImage('emblem', 'assets/images/g1600-emblem.svg'),
        this.loadJson('isotopes', 'assets/data/isotopes.json', { isotopes: DEFAULT_ISOTOPES })
      ]);
      return this;
    }

    getIsotopeDefs() {
      const loaded = this.data.get('isotopes');
      if (loaded && Array.isArray(loaded.isotopes) && loaded.isotopes.length > 0) {
        const weightById = new Map(
          G1600.CONFIG.DEFAULT_ISOTOPES.map((item) => [item.id, item.weight])
        );
        return loaded.isotopes.map((iso) => ({
          ...iso,
          weight: iso.weight ?? weightById.get(iso.id) ?? 0.2
        }));
      }
      return G1600.CONFIG.DEFAULT_ISOTOPES;
    }
  }

  G1600.AssetLoader = AssetLoader;
})();
