(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  // Offscreen halo cache avoids creating radial gradients every frame per isotope
  const HALO_CACHE = new Map();

  function getHaloSprite(color, baseRadius) {
    const key = `${color}_${baseRadius}`;
    let sprite = HALO_CACHE.get(key);
    if (sprite) return sprite;

    const maxR = Math.ceil(baseRadius * 2.5);
    const size = maxR * 2;
    sprite = document.createElement('canvas');
    sprite.width = size;
    sprite.height = size;
    const sctx = sprite.getContext('2d');
    const grad = sctx.createRadialGradient(maxR, maxR, maxR * 0.1, maxR, maxR, maxR);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(maxR, maxR, maxR, 0, Math.PI * 2);
    sctx.fill();

    HALO_CACHE.set(key, sprite);
    return sprite;
  }

  /**
   * Represents an airborne isotope drifting along the chamber wind field.
   */
  class IsotopeParticle {
    constructor(def, x, y) {
      this.def = def;
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.radius = def.radius;
      this.phase = Math.random() * Math.PI * 2;
      this.age = 0;
      this.trailAccumulator = Math.random() * 0.05;
      this.active = true;
    }

    update(dt, windField, trails = null) {
      this.age += dt;
      const flow = windField.sampleAt(this.x, this.y);
      const jitterX = Math.cos(this.age * 3.1 + this.phase) * 14;
      const jitterY = Math.sin(this.age * 2.7 + this.phase) * 14;

      // Lighter isotopes drift slightly faster in the airstream
      const massFactor = this.def.hazard ? 0.92 : 1.05;
      this.vx = (flow.vx * massFactor) + jitterX;
      this.vy = (flow.vy * massFactor) + jitterY;

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (trails) {
        const interval = 1 / (this.def.emissionRate || 16);
        this.trailAccumulator += dt;
        if (this.trailAccumulator >= interval) {
          this.trailAccumulator -= interval;
          trails.emitFromIsotope(this);
        }
      }

      const margin = 40;
      if (
        this.x < -margin ||
        this.x > G1600.CONFIG.LOGICAL_WIDTH + margin ||
        this.y < -margin ||
        this.y > G1600.CONFIG.LOGICAL_HEIGHT + margin
      ) {
        this.active = false;
      }
    }

    render(ctx) {
      const pulse = 1 + Math.sin(this.age * 5 + this.phase) * 0.12;
      const r = this.radius * pulse;
      const halo = getHaloSprite(this.def.color, this.radius);
      const haloRadius = r * 2.25;

      ctx.save();
      ctx.translate(this.x, this.y);

      // Cached outer glow halo
      ctx.drawImage(halo, -haloRadius, -haloRadius, haloRadius * 2, haloRadius * 2);

      // Core nucleus
      ctx.fillStyle = this.def.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      if (this.def.hazard) {
        ctx.strokeStyle = '#ffe4e6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Isotope symbol label
      ctx.fillStyle = '#040a10';
      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.def.id, 0, 0.5);

      ctx.restore();
    }
  }

  G1600.IsotopeParticle = IsotopeParticle;
})();
