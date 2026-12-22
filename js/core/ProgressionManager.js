(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});
  const PROGRESS_KEY = 'g1600_isotope_progress_v1';

  /**
   * Persists level unlocking, per-sector completion status, best scores,
   * and campaign completion metrics.
   */
  class ProgressionManager {
    constructor(sectors = G1600.CONFIG.SECTORS) {
      this.sectors = sectors;
      this.state = this._load();
    }

    _defaultState() {
      return {
        highestUnlockedIndex: 0,
        sandboxUnlocked: false,
        completed: {}
      };
    }

    _load() {
      const defaults = this._defaultState();
      try {
        const raw = window.localStorage.getItem(PROGRESS_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        return {
          highestUnlockedIndex: Math.max(
            0,
            Math.min(this.sectors.length - 1, Number(parsed.highestUnlockedIndex) || 0)
          ),
          sandboxUnlocked: Boolean(parsed.sandboxUnlocked),
          completed: parsed.completed && typeof parsed.completed === 'object' ? parsed.completed : {}
        };
      } catch {
        return defaults;
      }
    }

    _save() {
      try {
        window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(this.state));
      } catch {
        // Ignore storage errors in restricted environments
      }
    }

    isUnlocked(sectorId) {
      if (this.state.sandboxUnlocked) return true;
      const idx = this.sectors.findIndex((s) => s.id === sectorId);
      return idx >= 0 && idx <= this.state.highestUnlockedIndex;
    }

    isCompleted(sectorId) {
      return Boolean(this.state.completed[sectorId]);
    }

    getRecord(sectorId) {
      return this.state.completed[sectorId] || null;
    }

    getCompletedCount() {
      return this.sectors.reduce(
        (count, s) => count + (this.isCompleted(s.id) ? 1 : 0),
        0
      );
    }

    isSandboxUnlocked() {
      return this.state.sandboxUnlocked;
    }

    toggleSandboxUnlock() {
      this.state.sandboxUnlocked = !this.state.sandboxUnlocked;
      this._save();
      return this.state.sandboxUnlocked;
    }

    resetProgress() {
      this.state = this._defaultState();
      this._save();
    }

    recordCompletion(sectorId, { score, elapsedSec, towerDelta }) {
      const idx = this.sectors.findIndex((s) => s.id === sectorId);
      if (idx >= 0 && idx + 1 < this.sectors.length) {
        this.state.highestUnlockedIndex = Math.max(
          this.state.highestUnlockedIndex,
          idx + 1
        );
      }

      const prev = this.state.completed[sectorId];
      const isNewBest = !prev || score > prev.bestScore;
      this.state.completed[sectorId] = {
        bestScore: prev ? Math.max(prev.bestScore, score) : score,
        bestTimeSec: prev ? Math.min(prev.bestTimeSec, elapsedSec) : elapsedSec,
        bestDeltaMs: prev ? Math.min(prev.bestDeltaMs, towerDelta) : towerDelta,
        completions: (prev ? prev.completions : 0) + 1
      };

      this._save();
      return {
        isNewBest,
        unlockedNext: idx >= 0 && idx + 1 < this.sectors.length
      };
    }
  }

  G1600.ProgressionManager = ProgressionManager;
})();
