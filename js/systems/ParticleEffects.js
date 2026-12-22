(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  /**
   * Transient visual bursts, expanding rings, and floating score popups.
   */
  class ParticleEffects {
    constructor() {
      this.sparks = [];
      this.labels = [];
    }

    reset() {
      this.sparks.length = 0;
      this.labels.length = 0;
    }

    emitBurst(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 45 + Math.random() * 115;
        this.sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2 + Math.random() * 2.5,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          color
        });
      }
    }

    emitLabel(x, y, text, color) {
      this.labels.push({
        x,
        y,
        text,
        color,
        life: 0.85,
        maxLife: 0.85
      });
    }

    update(dt) {
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.94;
        s.vy *= 0.94;
        s.life -= dt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
        }
      }

      for (let i = this.labels.length - 1; i >= 0; i--) {
        const lbl = this.labels[i];
        lbl.y -= 28 * dt;
        lbl.life -= dt;
        if (lbl.life <= 0) {
          this.labels.splice(i, 1);
        }
      }
    }

    render(ctx) {
      ctx.save();
      for (const s of this.sparks) {
        const alpha = Math.max(0, s.life / s.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = 'bold 13px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      for (const lbl of this.labels) {
        const alpha = Math.max(0, lbl.life / lbl.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, lbl.x, lbl.y);
      }
      ctx.restore();
    }
  }

  G1600.ParticleEffects = ParticleEffects;
})();
