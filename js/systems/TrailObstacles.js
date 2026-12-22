(() => {
  'use strict';

  const G1600 = (window.G1600 = window.G1600 || {});

  // Named chamber routes clear of R-01..R-06 rotor hubs and central spawn
  const ROUTE_CORRIDORS = Object.freeze([
    { id: 'NORTH ROUTE', x1: 350, y1: 162, x2: 610, y2: 162 },
    { id: 'SOUTH ROUTE', x1: 350, y1: 438, x2: 610, y2: 438 },
    { id: 'WEST ROUTE', x1: 248, y1: 215, x2: 248, y2: 385 },
    { id: 'EAST ROUTE', x1: 712, y1: 215, x2: 712, y2: 385 },
    { id: 'NW CHORD', x1: 325, y1: 215, x2: 405, y2: 295 },
    { id: 'SE CHORD', x1: 555, y1: 305, x2: 635, y2: 385 },
    { id: 'NE CHORD', x1: 635, y1: 215, x2: 555, y2: 295 },
    { id: 'SW CHORD', x1: 405, y1: 305, x2: 325, y2: 385 }
  ]);

  /**
   * Manages decaying radioactive particle-trail obstacle corridors that block
   * selected chamber routes, provide clear pre-activation visual warnings,
   * and resolve collisions smoothly without erratic behavior.
   */
  class TrailObstacles {
    constructor(config = G1600.CONFIG.OBSTACLES) {
      this.config = config;
      this.obstacles = [];
      this.spawnTimer = 2.6;
      this.probeGraceTimer = 0;
      this.nextRouteCursor = 0;
    }

    reset(sector = null) {
      this.obstacles.length = 0;
      this.spawnTimer = sector && sector.maxObstacles >= 4 ? 1.1 : 2.6;
      this.probeGraceTimer = 0;
      this.nextRouteCursor = 0;
    }

    _getMaxConcurrent(level, sector = null) {
      if (sector && typeof sector.maxObstacles === 'number') {
        return sector.maxObstacles;
      }
      return level >= 2 ? 2 : 1;
    }

    _pickAvailableRoute(maxConcurrent) {
      const activeIds = new Set(this.obstacles.map((o) => o.routeId));
      const poolSize =
        maxConcurrent >= 4 ? ROUTE_CORRIDORS.length : maxConcurrent >= 3 ? 6 : 4;
      for (let i = 0; i < poolSize; i++) {
        const idx = (this.nextRouteCursor + i) % poolSize;
        const route = ROUTE_CORRIDORS[idx];
        if (!activeIds.has(route.id)) {
          this.nextRouteCursor = (idx + 1) % poolSize;
          return route;
        }
      }
      return null;
    }

    spawnRouteObstacle(level = 1, sector = null) {
      const maxConcurrent = this._getMaxConcurrent(level, sector);
      if (this.obstacles.length >= maxConcurrent) return null;
      const route = this._pickAvailableRoute(maxConcurrent);
      if (!route) return null;

      const obs = {
        routeId: route.id,
        x1: route.x1,
        y1: route.y1,
        x2: route.x2,
        y2: route.y2,
        radius: this.config.CORRIDOR_RADIUS,
        age: 0,
        activeAge: 0,
        warmupSec: this.config.WARMUP_SEC,
        halfLife: (sector && sector.obstacleHalfLifeSec) ?? this.config.HALF_LIFE_SEC,
        strength: 1.0,
        phase: 'WARNING', // WARNING | ACTIVE | DISSIPATING
        emitTimer: 0,
        purged: false
      };

      this.obstacles.push(obs);
      return obs;
    }

    update(dt, level = 1, trails = null, isInteractive = true, sector = null) {
      if (this.probeGraceTimer > 0) {
        this.probeGraceTimer = Math.max(0, this.probeGraceTimer - dt);
      }

      let spawnedWarning = false;
      if (isInteractive) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const spawned = this.spawnRouteObstacle(level, sector);
          if (spawned) {
            spawnedWarning = true;
          }
          const baseInterval =
            (sector && sector.obstacleIntervalSec) ?? this.config.SPAWN_INTERVAL_SEC;
          this.spawnTimer = Math.max(3.2, baseInterval - (level - 1) * 0.25);
        }
      }

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const obs = this.obstacles[i];
        obs.age += dt;

        if (obs.age < obs.warmupSec) {
          obs.phase = 'WARNING';
          obs.strength = 1.0;
          if (trails) {
            this._emitTrailParticles(obs, trails, dt, 10, 0.35);
          }
        } else {
          obs.activeAge += dt;
          // Half-life exponential decay governs barrier strength & opacity
          obs.strength = Math.pow(0.5, obs.activeAge / obs.halfLife);

          if (obs.strength > this.config.ACTIVE_THRESHOLD) {
            obs.phase = 'ACTIVE';
            if (trails) {
              this._emitTrailParticles(obs, trails, dt, 28, 0.72 * obs.strength);
            }
          } else if (obs.strength > this.config.DISSIPATE_THRESHOLD) {
            obs.phase = 'DISSIPATING';
          } else {
            this.obstacles.splice(i, 1);
          }
        }
      }

      return { spawnedWarning };
    }

    _emitTrailParticles(obs, trails, dt, rateHz, opacityScale) {
      obs.emitTimer += dt;
      const interval = 1 / rateHz;
      while (obs.emitTimer >= interval) {
        obs.emitTimer -= interval;
        const t = Math.random();
        const px = G1600.MathUtils.lerp(obs.x1, obs.x2, t);
        const py = G1600.MathUtils.lerp(obs.y1, obs.y2, t);
        const jitterAngle = Math.random() * Math.PI * 2;
        const jitterDist = Math.random() * (obs.radius * 0.7);
        trails.spawnParticle({
          x: px + Math.cos(jitterAngle) * jitterDist,
          y: py + Math.sin(jitterAngle) * jitterDist,
          vx: Math.cos(jitterAngle) * 14,
          vy: Math.sin(jitterAngle) * 14,
          radius: 3.5 + Math.random() * 2.5,
          color: obs.phase === 'WARNING' ? '#fb923c' : '#f43f5e',
          halfLife: obs.phase === 'WARNING' ? 0.35 : 0.65,
          initialOpacity: opacityScale,
          radiationWeight: obs.phase === 'WARNING' ? 0.6 : 1.5
        });
      }
    }

    /**
     * Resolves collision between the G1600 probe and active decaying obstacle corridors.
     * Uses smooth normal push-out and a fairness grace timer so gameplay never stalls.
     */
    resolveProbeCollision(probe) {
      const hitResult = {
        collided: false,
        penalized: false,
        routeId: null,
        contactX: probe.x,
        contactY: probe.y
      };

      const probeRadius = G1600.CONFIG.PROBE.BASE_RADIUS;
      for (const obs of this.obstacles) {
        if (obs.phase !== 'ACTIVE') continue;

        const closest = G1600.MathUtils.closestPointOnSegment(
          probe.x,
          probe.y,
          obs.x1,
          obs.y1,
          obs.x2,
          obs.y2
        );
        const dx = probe.x - closest.x;
        const dy = probe.y - closest.y;
        const dist = Math.hypot(dx, dy);
        const minDist = obs.radius + probeRadius;

        if (dist < minDist) {
          // Normal vector pushing probe smoothly outside the blocked corridor
          let nx;
          let ny;
          if (dist > 0.001) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            // Fallback perpendicular to corridor segment
            const segLen = Math.hypot(obs.x2 - obs.x1, obs.y2 - obs.y1) || 1;
            nx = -(obs.y2 - obs.y1) / segLen;
            ny = (obs.x2 - obs.x1) / segLen;
          }

          const overlap = minDist - dist;
          probe.x += nx * (overlap + 1.5);
          probe.y += ny * (overlap + 1.5);

          // Clamp safely inside chamber walls
          const pad = probeRadius + 8;
          probe.x = G1600.MathUtils.clamp(probe.x, pad, G1600.CONFIG.LOGICAL_WIDTH - pad);
          probe.y = G1600.MathUtils.clamp(probe.y, pad, G1600.CONFIG.LOGICAL_HEIGHT - pad);

          // Remove inward velocity component cleanly without harsh bounce oscillation
          const inwardDot = probe.vx * nx + probe.vy * ny;
          if (inwardDot < 0) {
            probe.vx -= 1.05 * inwardDot * nx;
            probe.vy -= 1.05 * inwardDot * ny;
          }

          hitResult.collided = true;
          hitResult.routeId = obs.routeId;
          hitResult.contactX = closest.x;
          hitResult.contactY = closest.y;

          if (this.probeGraceTimer <= 0) {
            this.probeGraceTimer = this.config.COLLISION_GRACE_SEC;
            hitResult.penalized = true;
          }
          break;
        }
      }

      return hitResult;
    }

    /**
     * Smoothly deflects drifting isotopes around active obstacle corridors.
     */
    resolveIsotopeCollision(iso) {
      for (const obs of this.obstacles) {
        if (obs.phase !== 'ACTIVE') continue;

        const closest = G1600.MathUtils.closestPointOnSegment(
          iso.x,
          iso.y,
          obs.x1,
          obs.y1,
          obs.x2,
          obs.y2
        );
        const dx = iso.x - closest.x;
        const dy = iso.y - closest.y;
        const dist = Math.hypot(dx, dy);
        const minDist = obs.radius + iso.radius;

        if (dist < minDist) {
          const nx = dist > 0.001 ? dx / dist : 0;
          const ny = dist > 0.001 ? dy / dist : -1;
          const overlap = minDist - dist;
          iso.x += nx * overlap;
          iso.y += ny * overlap;
          return true;
        }
      }
      return false;
    }

    /**
     * Calibration Pulse accelerates decay of overlapping obstacle corridors.
     */
    disperseNearPoint(px, py, pulseRadius) {
      let clearedCount = 0;
      for (const obs of this.obstacles) {
        if (obs.purged || obs.phase === 'DISSIPATING') continue;
        const closest = G1600.MathUtils.closestPointOnSegment(
          px,
          py,
          obs.x1,
          obs.y1,
          obs.x2,
          obs.y2
        );
        const dist = Math.hypot(px - closest.x, py - closest.y);
        if (dist <= pulseRadius + obs.radius) {
          obs.purged = true;
          obs.age = Math.max(obs.age, obs.warmupSec);
          obs.activeAge += obs.halfLife * 2.2;
          clearedCount += 1;
        }
      }
      return clearedCount;
    }

    disperseAll(trails = null) {
      for (const obs of this.obstacles) {
        if (trails) {
          trails.emitDecayBurst(
            (obs.x1 + obs.x2) / 2,
            (obs.y1 + obs.y2) / 2,
            '#67e8f9',
            14,
            0.55,
            1.1
          );
        }
      }
      this.obstacles.length = 0;
    }

    hasActiveWarning() {
      return this.obstacles.some((o) => o.phase === 'WARNING');
    }

    render(ctx, time) {
      for (const obs of this.obstacles) {
        this._renderObstacle(ctx, obs, time);
      }
    }

    _renderObstacle(ctx, obs, time) {
      const { x1, y1, x2, y2, radius, phase, strength } = obs;
      const isWarning = phase === 'WARNING';
      const isDissipating = phase === 'DISSIPATING';
      const pulse = 0.55 + Math.sin(time * 9) * 0.35;

      ctx.save();
      ctx.lineCap = 'round';

      if (isWarning) {
        // Clear pre-activation visual warning corridor
        const remaining = Math.max(0, obs.warmupSec - obs.age);
        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.22 * pulse).toFixed(2)})`;
        ctx.lineWidth = radius * 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.65 + 0.3 * pulse).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        this._renderBannerLabel(
          ctx,
          (x1 + x2) / 2,
          (y1 + y2) / 2,
          `⚠ ${obs.routeId} BLOCKING (${remaining.toFixed(1)}s)`,
          '#fb923c'
        );
      } else {
        // Active or dissipating decaying particle trail barrier
        const alpha = isDissipating ? strength * 1.4 : Math.max(0.28, strength);
        ctx.strokeStyle = `rgba(244, 63, 94, ${(0.24 * alpha).toFixed(2)})`;
        ctx.lineWidth = radius * 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(251, 146, 60, ${(0.65 * alpha).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (phase === 'ACTIVE') {
          this._renderBannerLabel(
            ctx,
            (x1 + x2) / 2,
            (y1 + y2) / 2,
            `⛔ ${obs.routeId} BLOCKED (${Math.round(strength * 100)}%)`,
            '#fda4af'
          );
        }
      }

      ctx.restore();
    }

    _renderBannerLabel(ctx, cx, cy, text, color) {
      ctx.font = 'bold 9px "Cascadia Mono", Consolas, monospace';
      const padX = 8;
      const w = ctx.measureText(text).width + padX * 2;
      const h = 16;

      ctx.fillStyle = 'rgba(4, 10, 20, 0.88)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 4);
      } else {
        ctx.rect(cx - w / 2, cy - h / 2, w, h);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 0.5);
    }
  }

  G1600.TrailObstacles = TrailObstacles;
})();
