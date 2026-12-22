(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});
  const STORAGE_KEY = 'g1600_isotope_settings_v1';

  /**
   * Manages the futuristic main menu navigation, sector/level selection,
   * field manual view, and persistent instrument settings.
   */
  class MenuController {
    constructor({ onStartGame, onSettingsChanged, progression = null }) {
      this.onStartGame = onStartGame;
      this.onSettingsChanged = onSettingsChanged;
      this.progression = progression || new G1600.ProgressionManager();

      this.sectors = G1600.CONFIG.SECTORS;
      this.selectedSectorId = this.sectors[0].id;
      this.settings = this._loadSettings();

      this._cacheDom();
      this._renderSectorCards();
      this._syncSettingsUi();
      this._syncSelectedSectorLabel();
      this._bindEvents();
    }

    _cacheDom() {
      this.views = {
        home: document.getElementById('menu-view-home'),
        levels: document.getElementById('menu-view-levels'),
        instructions: document.getElementById('menu-view-instructions'),
        settings: document.getElementById('menu-view-settings'),
        credits: document.getElementById('menu-view-credits')
      };

      this.levelGrid = document.getElementById('level-grid');
      this.levelProgressSummary = document.getElementById('level-progress-summary');
      this.btnUnlockAll = document.getElementById('btn-unlock-all');
      this.btnResetProgress = document.getElementById('btn-reset-progress');
      this.selectedSectorLabel = document.getElementById('selected-sector-label');

      this.settingAudio = document.getElementById('setting-audio');
      this.settingVolume = document.getElementById('setting-volume');
      this.settingVolumeValue = document.getElementById('setting-volume-value');
      this.settingStreamlines = document.getElementById('setting-streamlines');
      this.settingInputMode = document.getElementById('setting-input-mode');
    }

    _loadSettings() {
      const defaults = { ...G1600.CONFIG.DEFAULT_SETTINGS };
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaults;
        return { ...defaults, ...JSON.parse(raw) };
      } catch {
        return defaults;
      }
    }

    _saveSettings() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch {
        // Ignore storage errors in restricted environments
      }
    }

    _bindEvents() {
      document.getElementById('btn-start').addEventListener('click', () => {
        this.onStartGame(this.getSelectedSector());
      });

      document.getElementById('btn-open-levels').addEventListener('click', () => {
        this.showView('levels');
      });

      document.getElementById('btn-open-instructions').addEventListener('click', () => {
        this.showView('instructions');
      });

      document.getElementById('btn-open-settings').addEventListener('click', () => {
        this.showView('settings');
      });

      document.getElementById('btn-open-credits').addEventListener('click', () => {
        this.showView('credits');
      });

      document.getElementById('btn-launch-selected').addEventListener('click', () => {
        this.onStartGame(this.getSelectedSector());
      });

      document.getElementById('btn-start-from-manual').addEventListener('click', () => {
        this.onStartGame(this.getSelectedSector());
      });

      document.getElementById('btn-start-from-credits').addEventListener('click', () => {
        this.onStartGame(this.getSelectedSector());
      });

      document.querySelectorAll('[data-menu-back]').forEach((btn) => {
        btn.addEventListener('click', () => this.showView('home'));
      });

      this.settingAudio.addEventListener('change', () => {
        this.settings.audioEnabled = this.settingAudio.checked;
        this._commitSettings();
      });

      this.settingVolume.addEventListener('input', () => {
        this.settings.volume = Number(this.settingVolume.value);
        this.settingVolumeValue.textContent = `${this.settings.volume}%`;
        this._commitSettings();
      });

      this.settingStreamlines.addEventListener('change', () => {
        this.settings.streamlinesEnabled = this.settingStreamlines.checked;
        this._commitSettings();
      });

      this.settingInputMode.addEventListener('change', () => {
        this.settings.inputMode = this.settingInputMode.value;
        this._commitSettings();
      });

      this.btnUnlockAll.addEventListener('click', () => {
        this.progression.toggleSandboxUnlock();
        this.refreshProgression();
      });

      this.btnResetProgress.addEventListener('click', () => {
        this.progression.resetProgress();
        this.selectedSectorId = this.sectors[0].id;
        this.refreshProgression();
      });

      document.getElementById('btn-reset-settings').addEventListener('click', () => {
        this.settings = { ...G1600.CONFIG.DEFAULT_SETTINGS };
        this._syncSettingsUi();
        this._commitSettings();
      });
    }

    _commitSettings() {
      this._saveSettings();
      this.onSettingsChanged(this.getSettings());
    }

    _syncSettingsUi() {
      this.settingAudio.checked = this.settings.audioEnabled;
      this.settingVolume.value = String(this.settings.volume);
      this.settingVolumeValue.textContent = `${this.settings.volume}%`;
      this.settingStreamlines.checked = this.settings.streamlinesEnabled;
      this.settingInputMode.value = this.settings.inputMode;
    }

    syncAudioToggle(audioEnabled) {
      this.settings.audioEnabled = Boolean(audioEnabled);
      this.settingAudio.checked = this.settings.audioEnabled;
      this._saveSettings();
    }

    refreshProgression() {
      if (!this.progression.isUnlocked(this.selectedSectorId)) {
        this.selectedSectorId = this.sectors[0].id;
      }
      this._renderSectorCards();
      this._syncSelectedSectorLabel();
    }

    _renderSectorCards() {
      this.levelGrid.innerHTML = '';
      if (this.levelProgressSummary) {
        const done = this.progression.getCompletedCount();
        this.levelProgressSummary.textContent = `${done}/${this.sectors.length} COMPLETED`;
      }
      if (this.btnUnlockAll) {
        this.btnUnlockAll.textContent = this.progression.isSandboxUnlocked()
          ? 'Sandbox: All Unlocked'
          : 'Unlock All Levels';
      }

      for (const sector of this.sectors) {
        const unlocked = this.progression.isUnlocked(sector.id);
        const record = this.progression.getRecord(sector.id);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = sector.isFinalLevel ? 'level-card is-omega' : 'level-card';
        if (!unlocked) card.classList.add('is-locked');
        card.disabled = !unlocked;
        card.dataset.sectorId = sector.id;
        card.setAttribute('role', 'radio');
        const isSelected = unlocked && sector.id === this.selectedSectorId;
        card.setAttribute('aria-checked', String(isSelected));
        if (isSelected) card.classList.add('is-selected');

        const statusClass = record
          ? 'is-complete'
          : unlocked
            ? 'is-unlocked'
            : 'is-locked';
        const statusText = record
          ? '✓ COMPLETED'
          : unlocked
            ? '● UNLOCKED'
            : '🔒 LOCKED';
        const bestText = record ? `BEST ${record.bestScore}` : '';

        card.innerHTML = `
          <div class="level-card-top">
            <span class="level-code">${sector.code}</span>
            <span class="level-diff">${sector.difficulty}</span>
          </div>
          <div class="level-name">${sector.name}</div>
          <div class="level-desc">${sector.description}</div>
          <div class="level-card-footer">
            <span class="level-status ${statusClass}">${statusText}</span>
            <span class="level-best">${bestText}</span>
          </div>
        `;

        card.addEventListener('click', () => {
          if (!unlocked) return;
          this.selectSector(sector.id);
        });

        this.levelGrid.appendChild(card);
      }
    }

    selectSector(sectorId) {
      if (!this.progression.isUnlocked(sectorId)) return;
      this.selectedSectorId = sectorId;
      this.levelGrid.querySelectorAll('.level-card').forEach((card) => {
        const active = card.dataset.sectorId === sectorId;
        card.classList.toggle('is-selected', active);
        card.setAttribute('aria-checked', String(active));
      });
      this._syncSelectedSectorLabel();
    }

    _syncSelectedSectorLabel() {
      const sector = this.getSelectedSector();
      const num = String(sector.startLevel).padStart(2, '0');
      this.selectedSectorLabel.textContent = `${num} · ${sector.name.toUpperCase()}`;
    }

    getSelectedSector() {
      return this.sectors.find((s) => s.id === this.selectedSectorId) || this.sectors[0];
    }

    getSettings() {
      return { ...this.settings };
    }

    showView(viewName) {
      Object.entries(this.views).forEach(([key, el]) => {
        const active = key === viewName;
        el.hidden = !active;
        el.classList.toggle('is-active', active);
      });
    }
  }

  G1600.MenuController = MenuController;
})();
