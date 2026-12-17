// Rejilla de navegación y búsqueda de camino A*, sin Three.js.
//
// El mapa no tiene suelos superpuestos (nada pasa por debajo de nada), así que cada celda
// tiene una sola altura: la de la cara más alta en su centro. Entre celdas vecinas se puede
// pasar si la subida no supera `climb` y la bajada no supera `drop` (los monstruos se tiran
// desde las plataformas pero no trepan por ellas). Una celda no es transitable si a menos de
// `clearance` de su centro hay algo que no se sube de un paso.
import { LEVEL, NAV, PHYSICS } from '../config.js';
import { circleIntersectsAabb, surfaceY } from './collision.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// Vecinos: [dx, dz, coste].
const NEIGHBORS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];
const CLIMB_COST = 0.5; // coste extra por metro de subida: prefiere caminos llanos

/** Montículo binario mínimo de índices con su prioridad. */
class MinHeap {
  constructor() {
    this.keys = [];
    this.vals = [];
  }

  get size() {
    return this.vals.length;
  }

  clear() {
    this.keys.length = 0;
    this.vals.length = 0;
  }

  push(key, val) {
    const { keys, vals } = this;
    let i = vals.length;
    keys.push(key);
    vals.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      keys[i] = keys[p];
      vals[i] = vals[p];
      i = p;
    }
    keys[i] = key;
    vals[i] = val;
  }

  pop() {
    const { keys, vals } = this;
    const top = vals[0];
    const lastKey = keys.pop();
    const lastVal = vals.pop();
    const n = vals.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && keys[r] < keys[l] ? r : l;
        if (keys[c] >= lastKey) break;
        keys[i] = keys[c];
        vals[i] = vals[c];
        i = c;
      }
      keys[i] = lastKey;
      vals[i] = lastVal;
    }
    return top;
  }
}

export class NavGrid {
  /**
   * boxes: colisionadores fijos del nivel. Por defecto cubre el suelo jugable
   * (LEVEL.size centrado en el origen).
   */
  constructor(boxes, {
    size = LEVEL.size,
    minX = -size / 2,
    minZ = -size / 2,
    cell = NAV.cell,
    clearance = NAV.clearance,
    climb = NAV.climb,
    drop = NAV.drop,
    step = PHYSICS.stepHeight,
  } = {}) {
    Object.assign(this, { minX, minZ, cell, climb, drop });
    this.cols = Math.round(size / cell);
    this.rows = this.cols;
    const n = this.cols * this.rows;
    this.height = new Float32Array(n);
    this.walkable = new Uint8Array(n);

    for (let i = 0; i < n; i++) {
      const { x, z } = this.centerOf(i);
      let h = 0;
      for (const b of boxes) {
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) h = Math.max(h, surfaceY(b, x, z));
      }
      this.height[i] = h;
      const blocked = boxes.some((b) => {
        if (!circleIntersectsAabb(x, z, clearance, b)) return false;
        return surfaceY(b, clamp(x, b.minX, b.maxX), clamp(z, b.minZ, b.maxZ)) > h + step;
      });
      this.walkable[i] = blocked ? 0 : 1;
    }

    // Memoria del A*, reutilizada en cada búsqueda (stamp evita borrarla).
    this.g = new Float32Array(n);
    this.parent = new Int32Array(n);
    this.openStamp = new Uint32Array(n);
    this.closedStamp = new Uint32Array(n);
    this.search = 0;
    this.heap = new MinHeap();
  }

  cellX(x) {
    return clamp(Math.floor((x - this.minX) / this.cell), 0, this.cols - 1);
  }

  cellZ(z) {
    return clamp(Math.floor((z - this.minZ) / this.cell), 0, this.rows - 1);
  }

  /** Índice de la celda que contiene (x, z) (los puntos de fuera van a la del borde). */
  indexAt(x, z) {
    return this.cellZ(z) * this.cols + this.cellX(x);
  }

  /** Centro de la celda i con su altura: {x, y, z}. */
  centerOf(i) {
    const cx = i % this.cols;
    const cz = (i - cx) / this.cols;
    return {
      x: this.minX + (cx + 0.5) * this.cell,
      y: this.height?.[i] ?? 0,
      z: this.minZ + (cz + 0.5) * this.cell,
    };
  }

  heightAt(x, z) {
    return this.height[this.indexAt(x, z)];
  }

  /** ¿Se puede pasar de la celda i a la j (vecinas)? No exige que i sea transitable. */
  canStep(i, j) {
    if (!this.walkable[j]) return false;
    const dh = this.height[j] - this.height[i];
    return dh <= this.climb && -dh <= this.drop;
  }

  /**
   * Celda transitable más cercana a i dentro de `maxRadius` celdas, o -1.
   * Con `nearY` desempata a favor de las de altura parecida (no saltar de piso).
   */
  nearestWalkable(i, maxRadius = 4, nearY = null) {
    if (this.walkable[i]) return i;
    const cx = i % this.cols;
    const cz = (i - cx) / this.cols;
    let best = -1;
    let bestScore = Infinity;
    for (let r = 1; r <= maxRadius && best < 0; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // solo el anillo
          const x = cx + dx;
          const z = cz + dz;
          if (x < 0 || z < 0 || x >= this.cols || z >= this.rows) continue;
          const j = z * this.cols + x;
          if (!this.walkable[j]) continue;
          const score = Math.hypot(dx, dz) + (nearY === null ? 0 : Math.abs(this.height[j] - nearY) * 2);
          if (score < bestScore) {
            bestScore = score;
            best = j;
          }
        }
      }
    }
    return best;
  }

  /**
   * Camino de `from` a `to` ({x, z}, con y opcional para elegir piso al buscar celda libre).
   * Devuelve los centros de celda a recorrer [{x, y, z}] sin la de salida, o null si no hay.
   */
  findPath(from, to) {
    const start = this.nearestWalkable(this.indexAt(from.x, from.z), 4, from.y ?? null);
    const goal = this.nearestWalkable(this.indexAt(to.x, to.z), 4, to.y ?? null);
    if (start < 0 || goal < 0) return null;
    if (start === goal) return [this.centerOf(goal)];

    const { cols, rows, g, parent, openStamp, closedStamp, heap, height } = this;
    const s = ++this.search;
    const gx = goal % cols;
    const gz = (goal - gx) / cols;
    const heuristic = (i) => {
      const x = i % cols;
      const dx = Math.abs(x - gx);
      const dz = Math.abs((i - x) / cols - gz);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); // octil
    };

    heap.clear();
    g[start] = 0;
    parent[start] = -1;
    openStamp[start] = s;
    heap.push(heuristic(start), start);

    while (heap.size > 0) {
      const i = heap.pop();
      if (closedStamp[i] === s) continue; // entrada repetida y ya cerrada
      closedStamp[i] = s;
      if (i === goal) break;

      const cx = i % cols;
      const cz = (i - cx) / cols;
      for (const [dx, dz, cost] of NEIGHBORS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        const j = nz * cols + nx;
        if (closedStamp[j] === s || !this.canStep(i, j)) continue;
        // En diagonal no se cortan esquinas: las dos celdas laterales también deben valer.
        if (dx !== 0 && dz !== 0 && (!this.canStep(i, cz * cols + nx) || !this.canStep(i, nz * cols + cx))) continue;

        const ng = g[i] + cost + Math.max(0, height[j] - height[i]) * CLIMB_COST;
        if (openStamp[j] !== s || ng < g[j]) {
          openStamp[j] = s;
          g[j] = ng;
          parent[j] = i;
          heap.push(ng + heuristic(j), j);
        }
      }
    }

    if (closedStamp[goal] !== s) return null;
    const path = [];
    for (let i = goal; i !== start; i = parent[i]) path.push(this.centerOf(i));
    return path.reverse();
  }

  /**
   * ¿Se puede ir en línea recta de a a b ({x, z}) por la rejilla? Recorre las celdas que
   * cruza la línea: todas transitables y sin subidas ni caídas excesivas entre ellas.
   */
  lineWalkable(a, b) {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const samples = Math.max(1, Math.ceil(dist / (this.cell * 0.25)));
    let prev = this.indexAt(a.x, a.z);
    for (let k = 1; k <= samples; k++) {
      const t = k / samples;
      const i = this.indexAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      if (i === prev) continue;
      if (!this.canStep(prev, i)) return false;
      // Cambio en diagonal: que no corte la esquina de una celda bloqueada.
      const px = prev % this.cols;
      const ix = i % this.cols;
      if (px !== ix && (prev - px) !== (i - ix)) {
        if (!this.canStep(prev, i - ix + px) || !this.canStep(prev, prev - px + ix)) return false;
      }
      prev = i;
    }
    return true;
  }
}
