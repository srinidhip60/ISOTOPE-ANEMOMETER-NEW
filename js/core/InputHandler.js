(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Captures keyboard and pointer/touch input mapped to logical canvas space,
   * supporting probe steering, rotor mouse dragging, and rotor keyboard controls.
   */
  class InputHandler {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.pointerEnabled = true;
      this.pointer = {
        active: false,
        isDown: false,
        justPressed: false,
        justReleased: false,
        x: G1600.CONFIG.LOGICAL_WIDTH / 2,
        y: G1600.CONFIG.LOGICAL_HEIGHT / 2
      };
      this.actions = {
        pulseRequested: false,
        pauseRequested: false,
        muteRequested: false,
        cycleRotorRequested: false,
        resetRotorRequested: false,
        selectRotorIndex: null
      };

      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onPointerMove = this._handlePointerMove.bind(this);
      this._onPointerDown = this._handlePointerDown.bind(this);
      this._onPointerUp = this._handlePointerUp.bind(this);
      this._onBlur = this._handleBlur.bind(this);

      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('pointerup', this._onPointerUp);
      window.addEventListener('pointercancel', this._onPointerUp);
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

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        event.preventDefault();
      }
      this.keys.add(code);

      if (event.repeat) return;

      if (code === 'Space') {
        this.actions.pulseRequested = true;
      } else if (code === 'KeyP' || code === 'Escape') {
        this.actions.pauseRequested = true;
      } else if (code === 'KeyM') {
        this.actions.muteRequested = true;
      } else if (code === 'Tab') {
        this.actions.cycleRotorRequested = true;
      } else if (code === 'KeyR') {
        this.actions.resetRotorRequested = true;
      } else if (code === 'Digit1') {
        this.actions.selectRotorIndex = 0;
      } else if (code === 'Digit2') {
        this.actions.selectRotorIndex = 1;
      } else if (code === 'Digit3') {
        this.actions.selectRotorIndex = 2;
      } else if (code === 'Digit4') {
        this.actions.selectRotorIndex = 3;
      } else if (code === 'Digit5') {
        this.actions.selectRotorIndex = 4;
      } else if (code === 'Digit6') {
        this.actions.selectRotorIndex = 5;
      }
    }

    _handleKeyUp(event) {
      this.keys.delete(event.code);
    }

    _handlePointerMove(event) {
      const coords = this._toCanvasCoords(event.clientX, event.clientY);
      this.pointer.x = coords.x;
      this.pointer.y = coords.y;
      if (this.pointerEnabled) {
        this.pointer.active = true;
      }
    }

    _handlePointerDown(event) {
      const coords = this._toCanvasCoords(event.clientX, event.clientY);
      this.pointer.x = coords.x;
      this.pointer.y = coords.y;
      this.pointer.isDown = true;
      this.pointer.justPressed = true;
      if (this.pointerEnabled) {
        this.pointer.active = true;
      }
    }

    _handlePointerUp() {
      if (this.pointer.isDown) {
        this.pointer.isDown = false;
        this.pointer.justReleased = true;
      }
    }

    _handleBlur() {
      this.keys.clear();
      this._handlePointerUp();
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

    /**
     * Returns -1 (CCW), +1 (CW), or 0 for keyboard rotor rotation (Q/E or [/]).
     */
    getRotorRotationDirection() {
      let dir = 0;
      if (this.keys.has('KeyQ') || this.keys.has('BracketLeft')) dir -= 1;
      if (this.keys.has('KeyE') || this.keys.has('BracketRight')) dir += 1;
      return dir;
    }

    consumePointerPress() {
      const pressed = this.pointer.justPressed;
      this.pointer.justPressed = false;
      return pressed;
    }

    consumePointerRelease() {
      const released = this.pointer.justReleased;
      this.pointer.justReleased = false;
      return released;
    }

    consumeSelectRotorIndex() {
      const idx = this.actions.selectRotorIndex;
      this.actions.selectRotorIndex = null;
      return idx;
    }

    consumeAction(name) {
      const value = Boolean(this.actions[name]);
      this.actions[name] = false;
      return value;
    }

    clearActions() {
      this.pointer.justPressed = false;
      this.pointer.justReleased = false;
      this.pointer.isDown = false;
      this.pointer.active = false;
      this.actions.pulseRequested = false;
      this.actions.pauseRequested = false;
      this.actions.cycleRotorRequested = false;
      this.actions.resetRotorRequested = false;
      this.actions.selectRotorIndex = null;
    }

    destroy() {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('pointerup', this._onPointerUp);
      window.removeEventListener('pointercancel', this._onPointerUp);
      window.removeEventListener('blur', this._onBlur);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    }
  }

  G1600.InputHandler = InputHandler;
})();
