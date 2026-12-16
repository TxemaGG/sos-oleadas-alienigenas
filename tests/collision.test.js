import { describe, it, expect } from 'vitest';
import {
  aabbFromCenter,
  circleIntersectsAabb,
  resolveCircleAabb,
  moveCircle,
  separateCircles,
  segmentIntersectsAabb,
  hasLineOfSight,
  pointInAabb3,
} from '../src/systems/collision.js';

describe('línea de visión', () => {
  const wall = aabbFromCenter(0, 0, 2, 2); // x,z en [-1, 1]

  it('detecta un segmento que atraviesa la caja', () => {
    expect(segmentIntersectsAabb(-5, 0, 5, 0, wall)).toBe(true);
    expect(segmentIntersectsAabb(-5, -5, 5, 5, wall)).toBe(true);
  });

  it('no detecta segmentos que pasan por fuera o se quedan antes', () => {
    expect(segmentIntersectsAabb(-5, 3, 5, 3, wall)).toBe(false); // por encima
    expect(segmentIntersectsAabb(-5, 0, -2, 0, wall)).toBe(false); // se queda corto
    expect(segmentIntersectsAabb(-5, -2.5, 2.5, 5, wall)).toBe(false); // diagonal que roza fuera
  });

  it('segmentos paralelos a un eje', () => {
    expect(segmentIntersectsAabb(0, -5, 0, 5, wall)).toBe(true);
    expect(segmentIntersectsAabb(3, -5, 3, 5, wall)).toBe(false);
  });

  it('hasLineOfSight con varias cajas', () => {
    const boxes = [wall, aabbFromCenter(10, 10, 2, 2)];
    expect(hasLineOfSight({ x: -5, z: 0 }, { x: 5, z: 0 }, boxes)).toBe(false);
    expect(hasLineOfSight({ x: -5, z: 5 }, { x: 5, z: 5 }, boxes)).toBe(true);
  });

  it('pointInAabb3 respeta la altura de la caja', () => {
    const box = { ...wall, maxY: 1.5 };
    expect(pointInAabb3(0, 1, 0, box)).toBe(true);
    expect(pointInAabb3(0, 2, 0, box)).toBe(false); // pasa por encima
    expect(pointInAabb3(0, 50, 0, wall)).toBe(true); // sin maxY = altura infinita
    expect(pointInAabb3(3, 1, 0, box)).toBe(false);
  });
});

describe('separateCircles', () => {
  it('no toca círculos que no se solapan', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 3, z: 0 };
    expect(separateCircles(a, 1, b, 1)).toBe(false);
    expect(a).toEqual({ x: 0, z: 0 });
  });

  it('reparte el empuje a partes iguales por defecto', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 1, z: 0 };
    expect(separateCircles(a, 1, b, 1)).toBe(true);
    expect(a.x).toBeCloseTo(-0.5);
    expect(b.x).toBeCloseTo(1.5);
  });

  it('con ratio 1 solo se mueve el primero', () => {
    const a = { x: 0, z: 1 };
    const b = { x: 0, z: 0 };
    separateCircles(a, 0.5, b, 0.5, 1);
    expect(a.z).toBeCloseTo(1); // ya estaban justo en contacto: sin cambio
    const c = { x: 0, z: 0.5 };
    separateCircles(c, 0.5, b, 0.5, 1);
    expect(c.z).toBeCloseTo(1);
    expect(b).toEqual({ x: 0, z: 0 });
  });

  it('separa círculos con el mismo centro', () => {
    const a = { x: 2, z: 2 };
    const b = { x: 2, z: 2 };
    separateCircles(a, 0.5, b, 0.5);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1);
  });
});

// Caja de 2x2 centrada en el origen: x,z en [-1, 1].
const box = aabbFromCenter(0, 0, 2, 2);
const R = 0.5;

describe('aabbFromCenter', () => {
  it('calcula los límites a partir del centro y el tamaño', () => {
    expect(aabbFromCenter(3, -2, 4, 1)).toEqual({ minX: 1, maxX: 5, minZ: -2.5, maxZ: -1.5 });
  });
});

describe('circleIntersectsAabb', () => {
  it('no hay contacto lejos de la caja', () => {
    expect(circleIntersectsAabb(5, 5, R, box)).toBe(false);
  });

  it('tocar justo el borde no cuenta como solape', () => {
    expect(circleIntersectsAabb(1.5, 0, R, box)).toBe(false);
  });

  it('detecta solape lateral y en esquina', () => {
    expect(circleIntersectsAabb(1.3, 0, R, box)).toBe(true);
    expect(circleIntersectsAabb(1.2, 1.2, R, box)).toBe(true);
    expect(circleIntersectsAabb(1.4, 1.4, R, box)).toBe(false); // distancia ~0.57 > 0.5
  });
});

describe('resolveCircleAabb', () => {
  it('sin contacto devuelve la misma posición', () => {
    expect(resolveCircleAabb(5, 5, R, box)).toEqual({ x: 5, z: 5, hit: false });
  });

  it('contacto lateral empuja fuera por ese lado', () => {
    const res = resolveCircleAabb(1.3, 0.2, R, box);
    expect(res.hit).toBe(true);
    expect(res.x).toBeCloseTo(1.5);
    expect(res.z).toBeCloseTo(0.2);
  });

  it('contacto en esquina empuja en diagonal hasta distancia r', () => {
    const res = resolveCircleAabb(1.2, 1.2, R, box);
    expect(res.hit).toBe(true);
    expect(Math.hypot(res.x - 1, res.z - 1)).toBeCloseTo(R);
    expect(res.x).toBeCloseTo(res.z);
  });

  it('centro dentro de la caja sale por el lado más cercano', () => {
    const res = resolveCircleAabb(0.1, 0.8, R, box); // más cerca de maxZ
    expect(res.hit).toBe(true);
    expect(res.x).toBeCloseTo(0.1);
    expect(res.z).toBeCloseTo(1.5);
    expect(circleIntersectsAabb(res.x, res.z, R, box)).toBe(false);
  });
});

describe('moveCircle', () => {
  it('se mueve libremente sin obstáculos', () => {
    expect(moveCircle({ x: 0, z: 0 }, 1, -2, R, [])).toEqual({ x: 1, z: -2 });
  });

  it('se desliza a lo largo de una pared con movimiento diagonal', () => {
    // Pared vertical en x ∈ [2, 3]; el círculo empieza pegado a ella.
    const wall = aabbFromCenter(2.5, 0, 1, 20);
    const res = moveCircle({ x: 1.5, z: 0 }, 0.3, 0.3, R, [wall]);
    expect(res.x).toBeCloseTo(1.5); // no avanza hacia la pared
    expect(res.z).toBeCloseTo(0.3); // pero sí a lo largo de ella
  });

  it('no atraviesa una pared con un paso grande', () => {
    const wall = aabbFromCenter(2.5, 0, 1, 20);
    const res = moveCircle({ x: 1.0, z: 0 }, 0.45, 0, R, [wall]);
    expect(res.x).toBeLessThanOrEqual(1.5 + 1e-9);
  });

  it('se detiene en la esquina entre dos paredes', () => {
    const east = aabbFromCenter(2.5, 0, 1, 20);
    const north = aabbFromCenter(0, -2.5, 20, 1);
    const res = moveCircle({ x: 1.5, z: -1.5 }, 0.3, -0.3, R, [east, north]);
    expect(res.x).toBeCloseTo(1.5);
    expect(res.z).toBeCloseTo(-1.5);
  });
});
