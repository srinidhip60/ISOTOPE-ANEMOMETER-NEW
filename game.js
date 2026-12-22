(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  function updateLoadingScreen(pct, message) {
    const fill = document.getElementById('loading-bar-fill');
    const status = document.getElementById('loading-status');
    const pctLabel = document.getElementById('loading-percent');
    if (fill) fill.style.width = `${pct}%`;
    if (status && message) status.textContent = message;
    if (pctLabel) pctLabel.textContent = `${Math.round(pct)}%`;
  }

  function dismissLoadingScreen() {
    const overlay = document.getElementById('overlay-loading');
    if (!overlay) return;
    overlay.classList.add('is-fade-out');
    window.setTimeout(() => {
      overlay.hidden = true;
    }, 320);
  }

  /**
   * Bootstrap entry point for the G1600 Isotope Anemometer game.
   */
  async function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
      throw new Error('G1600 initialization failed: #game-canvas not found.');
    }

    const startTime = performance.now();
    updateLoadingScreen(8, 'Initializing G1600 subsystems...');

    const assets = new G1600.AssetLoader();
    await assets.preloadAll((pct, label) => {
      updateLoadingScreen(pct, label);
    });

    const game = new G1600.Game(canvas, assets);
    updateLoadingScreen(100, 'Chamber systems online.');
    game.start();

    // Ensure loading screen shows briefly for smooth visual handoff
    const elapsed = performance.now() - startTime;
    const minDisplayMs = 450;
    if (elapsed < minDisplayMs) {
      await new Promise((resolve) => window.setTimeout(resolve, minDisplayMs - elapsed));
    }
    dismissLoadingScreen();

    // Expose active instance for debugging and future extensions
    G1600.instance = game;
  }

  window.addEventListener('DOMContentLoaded', () => {
    bootstrap().catch((err) => {
      updateLoadingScreen(100, 'Initialization error — check console.');
      console.error(err);
    });
  });
})();
