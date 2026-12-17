import { RADAR } from '../config.js';

const WALKABLE = new Set(['platform', 'ramp', 'stairs']);

/**
 * Radar circular dibujado en un canvas 2D. Gira con el jugador: arriba = hacia donde mira.
 * Muestra coberturas/paredes en gris y monstruos en rojo.
 */
export class Radar {
  constructor(canvas) {
    this.canvas = canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = RADAR.sizePx * dpr;
    canvas.style.width = canvas.style.height = `${RADAR.sizePx}px`;
    this.ctx = canvas.getContext('2d');
    this.ctx.scale(dpr, dpr);
    this.radius = RADAR.sizePx / 2;
    this.scale = (this.radius - 4) / RADAR.range;
  }

  /**
   * player: {x, z}; forward: dirección horizontal normalizada {x, z};
   * monsters: [{x, z, size?, color?}]; colliders: AABBs del nivel.
   */
  draw(player, forward, monsters, colliders) {
    const { ctx, radius: r, scale } = this;
    // right = forward × up  →  (-fz, fx)
    const rx = -forward.z;
    const rz = forward.x;
    const toScreen = (x, z) => {
      const dx = x - player.x;
      const dz = z - player.z;
      return [r + (dx * rx + dz * rz) * scale, r - (dx * forward.x + dz * forward.z) * scale];
    };

    ctx.clearRect(0, 0, r * 2, r * 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
    ctx.clip();

    // Anillos de distancia.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    for (const f of [1 / 3, 2 / 3]) {
      ctx.beginPath();
      ctx.arc(r, r, (r - 4) * f, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Geometría del nivel: lo que se pisa (plataformas, rampas, escaleras) en tono cálido.
    for (const b of colliders) {
      ctx.fillStyle = WALKABLE.has(b.kind) ? 'rgba(230, 190, 130, 0.3)' : 'rgba(200, 205, 215, 0.45)';
      ctx.beginPath();
      const corners = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]];
      corners.forEach(([x, z], i) => {
        const [sx, sy] = toScreen(x, z);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Monstruos (los que quedan fuera de alcance se pegan al borde).
    // Cada uno puede traer size (px) y color; por defecto, punto rojo de 4 px.
    for (const m of monsters) {
      ctx.fillStyle = m.color ?? '#ff4d3d';
      let [sx, sy] = toScreen(m.x, m.z);
      const dx = sx - r;
      const dy = sy - r;
      const d = Math.hypot(dx, dy);
      const max = r - 6;
      if (d > max) {
        sx = r + (dx / d) * max;
        sy = r + (dy / d) * max;
      }
      ctx.beginPath();
      ctx.arc(sx, sy, d > max ? 2.5 : (m.size ?? 4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Jugador: triángulo apuntando arriba.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(r, r - 7);
    ctx.lineTo(r - 5, r + 5);
    ctx.lineTo(r + 5, r + 5);
    ctx.closePath();
    ctx.fill();
  }
}
