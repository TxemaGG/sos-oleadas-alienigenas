import { describe, it, expect } from 'vitest';
import { BARREL, MONSTER, MONSTER_TYPES, PHYSICS, PLAYER, WAVES } from '../src/config.js';
import { BARREL_SPOTS, buildMap, PLATFORM_HEIGHT } from '../src/world/map.js';
import { circleIntersectsAabb, groundHeight, moveCircle, surfaceY, updateVertical } from '../src/systems/collision.js';

const map = buildMap();
const maxMonsterRadius = MONSTER.baseRadius * Math.max(...Object.values(MONSTER_TYPES).map((t) => t.scale));

/** Simula al jugador andando en línea recta de `from` a `to` y devuelve su posición y altura final. */
function walk(from, to, seconds = 6, dt = 1 / 60) {
  const pos = { x: from.x, z: from.z };
  const body = { y: groundHeight(from.x, from.z, from.y ?? 0, map), vy: 0, onGround: true };
  for (let t = 0; t < seconds; t += dt) {
    const dx = to.x - pos.x;
    const dz = to.z - pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) break;
    const step = Math.min(PLAYER.walkSpeed * dt, d);
    Object.assign(pos, moveCircle(pos, (dx / d) * step, (dz / d) * step, PLAYER.radius, map, body.y));
    updateVertical(body, groundHeight(pos.x, pos.z, body.y, map), dt, PLAYER.gravity);
  }
  return { ...pos, y: body.y };
}

describe('mapa', () => {
  it('el inicio del jugador está libre', () => {
    expect(map.some((b) => circleIntersectsAabb(0, 0, PLAYER.radius + 1, b))).toBe(false);
  });

  it('los puntos de aparición están libres incluso para el jefe y a ras de suelo', () => {
    for (const [x, z] of WAVES.spawnPoints) {
      expect(map.some((b) => circleIntersectsAabb(x, z, maxMonsterRadius, b))).toBe(false);
      expect(groundHeight(x, z, 0, map)).toBe(0);
    }
  });

  it('los peldaños de la escalera se suben sin saltar', () => {
    const steps = map.filter((b) => b.kind === 'stairs').map((b) => b.maxY);
    expect(steps.length).toBeGreaterThan(0);
    for (const h of steps) expect(PLATFORM_HEIGHT - h).toBeGreaterThan(0);
    const sorted = [...new Set(steps)].sort((a, b) => a - b);
    let prev = 0;
    for (const h of [...sorted, PLATFORM_HEIGHT]) {
      expect(h - prev).toBeLessThanOrEqual(PHYSICS.stepHeight);
      prev = h;
    }
  });

  it('las rampas terminan a la altura de las plataformas', () => {
    const ramps = map.filter((b) => b.kind === 'ramp');
    expect(ramps).toHaveLength(2);
    for (const r of ramps) expect(r.maxY).toBe(PLATFORM_HEIGHT);
  });

  it('se sube a la plataforma NE por la rampa', () => {
    const end = walk({ x: 0, z: -16.5 }, { x: 14, z: -16.5 });
    expect(end.x).toBeCloseTo(14, 1);
    expect(end.y).toBeCloseTo(PLATFORM_HEIGHT);
  });

  it('se sube a la plataforma SO por la escalera', () => {
    const end = walk({ x: -16.5, z: 4 }, { x: -16.5, z: 15 });
    expect(end.z).toBeCloseTo(15, 1);
    expect(end.y).toBeCloseTo(PLATFORM_HEIGHT);
  });

  it('desde el suelo la plataforma es una pared', () => {
    const end = walk({ x: 15, z: -5 }, { x: 13, z: -14 }); // de frente al borde sur, fuera de la escalera
    expect(end.z).toBeGreaterThan(-12);
    expect(end.y).toBe(0);
  });

  it('el pretil impide caerse por el norte de la plataforma', () => {
    const end = walk({ x: 14, y: PLATFORM_HEIGHT, z: -16 }, { x: 14, z: -25 });
    expect(end.z).toBeGreaterThan(-19.7);
    expect(end.y).toBeCloseTo(PLATFORM_HEIGHT);
  });

  it('al salir por un borde sin pretil se cae al suelo', () => {
    const end = walk({ x: 12, y: PLATFORM_HEIGHT, z: -14 }, { x: 12, z: -9 });
    expect(end.y).toBe(0);
    expect(surfaceY(map.find((b) => b.kind === 'platform'), 12, -14)).toBe(PLATFORM_HEIGHT);
  });

  it('los barriles se apoyan en algo y no se meten en paredes ni en zonas de aparición', () => {
    expect(BARREL_SPOTS.length).toBeGreaterThan(0);
    for (const [x, z] of BARREL_SPOTS) {
      const y = groundHeight(x, z, Infinity, map);
      // Nada que suba por encima de su base lo toca (con un margen para poder rodearlo).
      const touching = map.filter((b) => circleIntersectsAabb(x, z, BARREL.radius + 0.5, b));
      for (const b of touching) expect(surfaceY(b, x, z)).toBeLessThanOrEqual(y);
      for (const [sx, sz] of WAVES.spawnPoints) {
        expect(Math.hypot(sx - x, sz - z)).toBeGreaterThan(BARREL.blastRadius * 0.5);
      }
      expect(Math.hypot(x, z)).toBeGreaterThan(BARREL.blastRadius); // lejos del inicio
    }
  });
});
