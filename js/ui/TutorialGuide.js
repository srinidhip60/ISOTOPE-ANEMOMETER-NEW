(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Non-blocking interactive guide for Sector 01 (Tutorial Room).
   * Teaches players how to rotate cup rotors, read target wind speeds,
   * and equalize TOWER-A and TOWER-B gauges.
   */
  class TutorialGuide {
    constructor() {
      this.active = false;
      this.dismissed = false;
      this.step = 1;

      this.card = document.getElementById('tutorial-card');
      this.stepBadge = document.getElementById('tutorial-step-badge');
      this.titleEl = document.getElementById('tutorial-title');
      this.bodyEl = document.getElementById('tutorial-body');
      this.targetsEl = document.getElementById('tutorial-targets');
      this.dismissBtn = document.getElementById('btn-dismiss-tutorial');

      if (this.dismissBtn) {
        this.dismissBtn.addEventListener('click', () => {
          this.dismissed = true;
          this._syncVisibility();
          this.dismissBtn.blur();
        });
      }
    }

    start(sector) {
      this.active = Boolean(sector && sector.isTutorial);
      this.dismissed = false;
      this.step = 1;
      this._syncVisibility();
    }

    hide() {
      this.active = false;
      this._syncVisibility();
    }

    _syncVisibility() {
      if (!this.card) return;
      this.card.hidden = !(this.active && !this.dismissed);
    }

    update(puzzleSnapshot, gauges, hasAdjustedRotor) {
      if (!this.active || this.dismissed || !puzzleSnapshot) return;

      if (!hasAdjustedRotor) {
        this.step = 1;
        this.stepBadge.textContent = 'TUTORIAL · STEP 1 OF 3';
        this.titleEl.textContent = 'Rotate the Cup Rotors';
        this.bodyEl.innerHTML =
          'Drag any rotor (<strong>R-01..R-04</strong>) with your mouse, or press <strong>1–4</strong> and hold <strong>Q / E</strong> to turn it.';
      } else if (!puzzleSnapshot.allGaugesBalanced) {
        this.step = 2;
        this.stepBadge.textContent = 'TUTORIAL · STEP 2 OF 3';
        this.titleEl.textContent = 'Match Tower Target Readings';
        this.bodyEl.innerHTML =
          `Adjust rotors until all 4 tower gauges (<strong>${puzzleSnapshot.balancedGauges}/4</strong>) hit their <strong>TGT</strong> mark within <strong>±1.4 m/s</strong>.`;
      } else {
        this.step = 3;
        this.stepBadge.textContent = 'TUTORIAL · STEP 3 OF 3';
        this.titleEl.textContent = 'Equalize Towers & Hold';
        this.bodyEl.innerHTML =
          `Keep <strong>TOWER-A</strong> &amp; <strong>TOWER-B</strong> balanced (<strong>Δ ${puzzleSnapshot.towerDelta.toFixed(1)} m/s</strong>) briefly to lock equilibrium!`;
      }

      // Live target readings summary for beginners
      if (this.targetsEl && gauges && gauges.length > 0) {
        this.targetsEl.innerHTML = gauges
          .map((g) => {
            const cls = g.isBalanced ? 'tgt-chip is-ok' : 'tgt-chip';
            return `<span class="${cls}">${g.label}: ${g.displaySpeed.toFixed(1)} / <strong>${g.targetSpeed.toFixed(1)}</strong></span>`;
          })
          .join('');
      }
    }

    /**
     * Renders a gentle pulsing highlight cue around R-01 on Step 1
     * so beginners immediately spot the interactive rotor gimbal.
     */
    renderCanvasCue(ctx, rotors, time) {
      if (!this.active || this.dismissed || this.step !== 1 || !rotors || rotors.length === 0) {
        return;
      }

      const target = rotors[0];
      const pulse = 0.55 + Math.sin(time * 5) * 0.4;

      ctx.save();
      ctx.translate(target.x, target.y);

      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.55 + 0.35 * pulse).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 38 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fb923c';
      ctx.fillText('DRAG OR Q/E', 0, -42);

      ctx.restore();
    }
  }

  G1600.TutorialGuide = TutorialGuide;
})();
