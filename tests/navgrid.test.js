import { describe, it, expect } from 'vitest';
import { NavGrid } from '../src/systems/navgrid.js';
import { makeBox, makeRamp } from '../src/systems/collision.js';
import { buildMap, PLATFORM_HEIGHT } from '../src/world/map.js';
import { WAVES } from '../src/config.js';

// Rejilla pequeña de 20 x 20 m (celdas de 1 m) centrada en el origen.
const small = (boxes) => new NavGrid(boxes, { size: 20 });

describe('NavGrid: celdas', () => {
  it('mide la altura y bloquea las celdas pegadas a obstáculos', () => {
    const nav = small([makeBox(0, 0, 4, 4, 2)]); // x,z en [-2, 2]
    const inside = nav.indexAt(0.5, 0.5);
    expect(nav.height[inside]).toBe(2);
    expect(nav.walkable[nav.indexAt(-2.5, 0.5)]).toBe(1); // a 0,5 m del borde: libre
    expect(nav.walkable[nav.indexAt(5.5, 5.5)]).toBe(1);
    // Una caja estrecha que no cubre ningún centro bloquea por cercanía.
    const thin = small([makeBox(3, 0.5, 0.3, 1, 2)]);
    expect(thin.walkable[thin.indexAt(3.5, 0.5)]).toBe(0);
  });

  it('una caja baja (escalón) no bloquea las celdas vecinas', () => {
    const nav = small([makeBox(0, 0, 2, 2, 0.3)]);
    expect(nav.walkable[nav.indexAt(1.5, 0.5)]).toBe(1);
  });

  it('nearestWalkable encuentra la celda libre más cercana', () => {
    // Muro fino en x [0.9, 1.1] (no cubre ningún centro): bloquea por cercanía las celdas
    // de x = 0.5 y x = 1.5. Si una caja cubre el centro, la celda es su cara superior.
    const nav = small([makeBox(1, 0, 0.2, 20, 3)]);
    const i = nav.indexAt(0.5, 0.5);
    expect(nav.walkable[i]).toBe(0);
    const j = nav.nearestWalkable(i);
    expect(nav.centerOf(j)).toMatchObject({ x: -0.5, z: 0.5 });
    expect(nav.nearestWalkable(nav.indexAt(-3.5, 0.5))).toBe(nav.indexAt(-3.5, 0.5));
  });
});

describe('NavGrid: findPath', () => {
  it('va recto sin obstáculos', () => {
    const nav = small([]);
    const path = nav.findPath({ x: -5.5, z: 0.5 }, { x: 4.5, z: 0.5 });
    expect(path).toHaveLength(10);
    expect(path.at(-1)).toMatchObject({ x: 4.5, z: 0.5 });
  });

  it('rodea una pared sin atravesarla ni cortar esquinas', () => {
    const wall = makeBox(0, -2, 1, 12, 3); // x [-0.5, 0.5], z [-8, 4]
    const nav = small([wall]);
    const path = nav.findPath({ x: -4.5, z: 0.5 }, { x: 4.5, z: 0.5 });
    expect(path).not.toBeNull();
    for (const p of path) expect(nav.walkable[nav.indexAt(p.x, p.z)]).toBe(1);
    expect(Math.max(...path.map((p) => p.z))).toBeGreaterThan(4); // pasa por el extremo sur
  });

  it('devuelve null si el destino está aislado', () => {
    // Recinto cerrado alrededor de (5, 5).
    const walls = [
      makeBox(5, 2, 6, 0.6, 3), makeBox(5, 8, 6, 0.6, 3),
      makeBox(2, 5, 0.6, 6, 3), makeBox(8, 5, 0.6, 6, 3),
    ];
    const nav = small(walls);
    expect(nav.findPath({ x: -5.5, z: -5.5 }, { x: 5.5, z: 5.5 })).toBeNull();
  });

  it('sube a una plataforma por la rampa y no trepa por la pared', () => {
    const platform = makeBox(5, 0, 6, 6, 2); // x [2, 8], z [-3, 3]
    const ramp = makeRamp(-6, 2, -1, 1.5, 'x', 0, 2); // sube hacia +X por z [-1, 1.5]
    const nav = small([platform, ramp]);
    const path = nav.findPath({ x: 5.5, z: 7.5 }, { x: 5.5, z: 0.5 });
    expect(path).not.toBeNull();
    expect(path.at(-1).y).toBe(2);
    // Tiene que haber pasado por la rampa (al oeste de la plataforma).
    expect(Math.min(...path.map((p) => p.x))).toBeLessThan(0);
  });

  it('se baja de la plataforma saltando por el borde', () => {
    const platform = makeBox(5, 0, 6, 6, 2);
    const nav = small([platform]);
    const path = nav.findPath({ x: 5.5, z: 0.5 }, { x: 5.5, z: 7.5 });
    expect(path).not.toBeNull();
    expect(path.length).toBeLessThanOrEqual(8); // directo, sin rodeos
  });
});

describe('NavGrid: lineWalkable', () => {
  const platform = makeBox(5, 0, 6, 6, 2);
  const nav = small([platform]);

  it('en llano es recta', () => {
    expect(nav.lineWalkable({ x: -8, z: -8 }, { x: -8, z: 8 })).toBe(true);
  });

  it('no sube a la plataforma pero sí baja de ella', () => {
    expect(nav.lineWalkable({ x: 5, z: 8 }, { x: 5, z: 0 })).toBe(false);
    expect(nav.lineWalkable({ x: 5, z: 0 }, { x: 5, z: 8 })).toBe(true);
  });
});

describe('NavGrid sobre el mapa real', () => {
  const map = buildMap();
  const nav = new NavGrid(map);

  it('desde cada punto de aparición se llega al centro y a lo alto de las dos plataformas', () => {
    const goals = [
      { x: 0, z: 0, y: 0 },
      { x: 15, z: -15, y: PLATFORM_HEIGHT },
      { x: -15, z: 15, y: PLATFORM_HEIGHT },
    ];
    for (const [x, z] of WAVES.spawnPoints) {
      for (const goal of goals) {
        const path = nav.findPath({ x, z }, goal);
        expect(path, `(${x}, ${z}) → (${goal.x}, ${goal.z})`).not.toBeNull();
        expect(path.at(-1).y).toBe(goal.y);
      }
    }
  });

  it('la búsqueda es rápida', () => {
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) nav.findPath({ x: -26, z: -26 }, { x: 15, z: -15 });
    expect((performance.now() - t0) / 50).toBeLessThan(5); // ms por búsqueda
  });
});
