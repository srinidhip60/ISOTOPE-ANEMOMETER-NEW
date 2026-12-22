(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Captures keyboard and pointer/touch input mapped to logical canvas space.
   */
  class InputHandler {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.pointerEnabled = true;
      this.pointer = {
        active: false,
        x: G1600.CONFIG.LOGICAL_WIDTH / 2,
        y: G1600.CONFIG.LOGICAL_HEIGHT / 2
      };
      this.actions = {
        pulseRequested: false,
        pauseRequested: false,
        muteRequested: false
      };

      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onPointerMove = this._handlePointerMove.bind(this);
      this._onPointerDown = this._handlePointerDown.bind(this);
      this._onBlur = this._handleBlur.bind(this);

      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
    }

    setPointerEnabled(enabled) {
      this.pointerEnabled = Boolean(enabled);
      if (!this.pointerEnabled) {
        this.pointer.active = false;
      }
    }

    _toCanvasCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = G1600.CONFIG.LOGICAL_WIDTH / rect.width;
      const scaleY = G1600.CONFIG.LOGICAL_HEIGHT / rect.height;
      return {
        x: G1600.MathUtils.clamp((clientX - rect.left) * scaleX, 0, G1600.CONFIG.LOGICAL_WIDTH),
        y: G1600.MathUtils.clamp((clientY - rect.top) * scaleY, 0, G1600.CONFIG.LOGICAL_HEIGHT)
      };
    }

    _handleKeyDown(event) {
      const code = event.code;
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      this.keys.add(code);

      if (code === 'Space' && !event.repeat) {
        this.actions.pulseRequested = true;
      } else if ((code === 'KeyP' || code === 'Escape') && !event.repeat) {
        this.actions.pauseRequested = true;
      } else if (code === 'KeyM' && !event.repeat) {
        this.actions.muteRequested = true;
      }
    }

    _handleKeyUp(event) {
      this.keys.delete(event.code);
    }

    _handlePointerMove(event) {
      if (!this.pointerEnabled) return;
      const coords = this._toCanvasCoords(event.clientX, event.clientY);
      this.pointer.x = coords.x;
      this.pointer.y = coords.y;
      this.pointer.active = true;
    }

    _handlePointerDown(event) {
      if (!this.pointerEnabled) return;
      const coords = this._toCanvasCoords(event.clientX, event.clientY);
      this.pointer.x = coords.x;
      this.pointer.y = coords.y;
      this.pointer.active = true;
      this.actions.pulseRequested = true;
    }

    _handleBlur() {
      this.keys.clear();
    }

    getMovementVector() {
      let dx = 0;
      let dy = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;

      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        this.pointer.active = false;
        return { x: dx / len, y: dy / len };
      }
      return { x: 0, y: 0 };
    }

    consumeAction(name) {
      const value = Boolean(this.actions[name]);
      this.actions[name] = false;
      return value;
    }

    destroy() {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    }
  }

  G1600.InputHandler = InputHandler;
})();
