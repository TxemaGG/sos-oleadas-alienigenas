import { describe, it, expect } from 'vitest';
import { collectHits, cycleIndex, spreadDirection } from '../src/player/hitscan.js';
import { HEAD_Y, isHeadshot } from '../src/enemies/anatomy.js';
import { MONSTER_TYPES, WEAPONS, WEAPON_ORDER } from '../src/config.js';

const FORWARD = { x: 0, y: 0, z: -1 };
const RIGHT = { x: 1, y: 0, z: 0 };
const UP = { x: 0, y: 1, z: 0 };
const angleTo = (a, b) => Math.acos(Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));

describe('spreadDirection', () => {
  it('sin dispersión devuelve la dirección de la cámara', () => {
    expect(spreadDirection(FORWARD, RIGHT, UP, 0)).toEqual(FORWARD);
  });

  it('siempre queda dentro del cono y es unitaria', () => {
    for (let i = 0; i < 500; i++) {
      const d = spreadDirection(FORWARD, RIGHT, UP, 0.1);
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1);
      expect(angleTo(d, FORWARD)).toBeLessThanOrEqual(0.1 + 1e-9);
    }
  });

  it('rng en el máximo llega al borde del cono', () => {
    const d = spreadDirection(FORWARD, RIGHT, UP, 0.1, () => 0.999999);
    expect(angleTo(d, FORWARD)).toBeCloseTo(0.1, 3);
  });

  it('se reparte por todo el cono (no solo en el centro)', () => {
    let outer = 0;
    for (let i = 0; i < 2000; i++) {
      if (angleTo(spreadDirection(FORWARD, RIGHT, UP, 0.1), FORWARD) > 0.07) outer++;
    }
    // Uniforme en el disco: ~51 % fuera de r = 0.7·R.
    expect(outer / 2000).toBeGreaterThan(0.4);
    expect(outer / 2000).toBeLessThan(0.62);
  });
});

describe('collectHits', () => {
  // Objetos falsos: los monstruos llevan .handler; el escenario no.
  const a = { handler: 'A' };
  const a2 = { handler: 'A' }; // otra pieza del mismo monstruo
  const b = { handler: 'B' };
  const c = { handler: 'C' };
  const wall = {};
  const find = (o) => o.handler ?? null;
  const hits = (...objs) => objs.map((object, i) => ({ object, distance: i }));

  it('una bala normal se queda en el primer monstruo', () => {
    const { targets, blocker } = collectHits(hits(a, b, wall), find, 1);
    expect(targets.map((t) => t.handler)).toEqual(['A']);
    expect(blocker).toBe(null);
  });

  it('la pared detiene la bala', () => {
    const { targets, blocker } = collectHits(hits(wall, a), find, 3);
    expect(targets).toEqual([]);
    expect(blocker.object).toBe(wall);
  });

  it('la bala perforante atraviesa varios monstruos hasta la pared', () => {
    const { targets, blocker } = collectHits(hits(a, b, wall, c), find, 3);
    expect(targets.map((t) => t.handler)).toEqual(['A', 'B']);
    expect(blocker.object).toBe(wall);
  });

  it('dos piezas del mismo monstruo cuentan una vez', () => {
    const { targets } = collectHits(hits(a, a2, b), find, 3);
    expect(targets.map((t) => t.handler)).toEqual(['A', 'B']);
  });

  it('respeta el límite de perforación', () => {
    const { targets } = collectHits(hits(a, b, c), find, 2);
    expect(targets.map((t) => t.handler)).toEqual(['A', 'B']);
  });

  it('sin intersecciones no hay nada', () => {
    expect(collectHits([], find, 1)).toEqual({ targets: [], blocker: null });
  });
});

describe('cycleIndex', () => {
  it('avanza y retrocede dando la vuelta', () => {
    expect(cycleIndex(0, 1, 3)).toBe(1);
    expect(cycleIndex(2, 1, 3)).toBe(0);
    expect(cycleIndex(0, -1, 3)).toBe(2);
  });
});

describe('isHeadshot', () => {
  it('distingue cabeza y cuerpo a escala 1', () => {
    expect(isHeadshot(1.1, 0, 1)).toBe(true); // ojos
    expect(isHeadshot(0.6, 0, 1)).toBe(false); // tripa
  });

  it('tiene en cuenta la escala y el bote', () => {
    expect(isHeadshot(1.1, 0, MONSTER_TYPES.boss.scale)).toBe(false); // el jefe es más alto
    expect(isHeadshot(HEAD_Y * 2.6 + 0.1, 0, 2.6)).toBe(true);
    expect(isHeadshot(1.0, 0.1, 1)).toBe(false); // botando, la cabeza sube
  });
});

describe('arsenal', () => {
  it('cada arma del orden existe y tiene valores coherentes', () => {
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      expect(w, id).toBeDefined();
      expect(w.interval).toBeGreaterThan(0);
      expect(w.magazine).toBeGreaterThan(0);
      expect(w.pellets).toBeGreaterThanOrEqual(1);
      expect(w.pierce).toBeGreaterThanOrEqual(1);
    }
  });

  it('cada arma tiene su papel: la escopeta pega fuerte de cerca, la de precisión de un tiro', () => {
    const { rifle, shotgun, sniper } = WEAPONS;
    expect(shotgun.pellets * shotgun.damage).toBeGreaterThan(rifle.damage * 4);
    expect(shotgun.range).toBeLessThan(rifle.range);
    expect(sniper.damage).toBeGreaterThanOrEqual(MONSTER_TYPES.grunt.healthBase * 2);
    expect(sniper.pierce).toBeGreaterThan(1);
    expect(sniper.zoomFov).toBeLessThan(75);
  });
});
