(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Bootstrap entry point for the G1600 Isotope Anemometer game.
   */
  async function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
      throw new Error('G1600 initialization failed: #game-canvas not found.');
    }

    const assets = new G1600.AssetLoader();
    await assets.preloadAll();

    const game = new G1600.Game(canvas, assets);
    game.start();

    // Expose active instance for debugging and future extensions
    G1600.instance = game;
  }

  window.addEventListener('DOMContentLoaded', () => {
    bootstrap().catch((err) => {
      console.error(err);
    });
  });
})();
