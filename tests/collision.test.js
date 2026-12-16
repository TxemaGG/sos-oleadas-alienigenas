import { describe, it, expect } from 'vitest';
import {
  aabbFromCenter,
  circleIntersectsAabb,
  resolveCircleAabb,
  moveCircle,
} from '../src/systems/collision.js';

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
