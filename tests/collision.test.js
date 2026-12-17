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
  makeBox,
  makeRamp,
  surfaceY,
  groundHeight,
  hasLineOfSight3,
  updateVertical,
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

// Rampa de x 0 a 8 (z -1..1) que sube de 0 a 2; plataforma de 2 m pegada a su extremo alto.
const ramp = makeRamp(0, 8, -1, 1, 'x', 0, 2);
const platform = makeBox(10, 0, 4, 4, 2); // x 8..12

describe('superficies con altura', () => {
  it('surfaceY: plana o interpolada en la rampa y recortada a sus bordes', () => {
    expect(surfaceY(platform, 10, 0)).toBe(2);
    expect(surfaceY(ramp, 0, 0)).toBe(0);
    expect(surfaceY(ramp, 4, 0)).toBeCloseTo(1);
    expect(surfaceY(ramp, 20, 0)).toBe(2);
    expect(surfaceY(aabbFromCenter(0, 0, 1, 1), 0, 0)).toBe(Infinity);
  });

  it('una rampa en Z con la parte alta al norte', () => {
    const r = makeRamp(-1, 1, 0, 4, 'z', 3, 0);
    expect(surfaceY(r, 0, 1)).toBeCloseTo(2.25);
  });

  it('groundHeight solo cuenta lo que está a un escalón o menos', () => {
    expect(groundHeight(4, 0, 0.9, [ramp])).toBeCloseTo(1); // pisando la rampa
    expect(groundHeight(10, 0, 0, [platform])).toBe(0); // la plataforma es pared desde abajo
    expect(groundHeight(10, 0, 1.8, [platform])).toBe(2); // pero suelo si se llega de un paso
    expect(groundHeight(20, 0, 5, [platform])).toBe(0); // fuera: suelo
  });

  it('pointInAabb3 sigue la inclinación de la rampa', () => {
    expect(pointInAabb3(6, 1, 0, ramp)).toBe(true); // superficie 1.5
    expect(pointInAabb3(2, 1, 0, ramp)).toBe(false); // superficie 0.5
  });
});

describe('moveCircle con altura', () => {
  const r = 0.4;

  it('sin altura de pies toda caja bloquea (como antes)', () => {
    const low = makeBox(2, 0, 2, 2, 0.2);
    expect(moveCircle({ x: 0, z: 0 }, 1, 0, r, [low]).x).toBeCloseTo(0.6);
  });

  it('sube a una caja baja (escalón) pero no a una alta', () => {
    const step = makeBox(2, 0, 2, 2, 0.3);
    const wall = makeBox(2, 0, 2, 2, 1.5);
    expect(moveCircle({ x: 0, z: 0 }, 1, 0, r, [step], 0).x).toBeCloseTo(1);
    expect(moveCircle({ x: 0, z: 0 }, 1, 0, r, [wall], 0).x).toBeCloseTo(0.6);
  });

  it('entra en la rampa por su extremo bajo', () => {
    expect(moveCircle({ x: -1, z: 0 }, 1, 0, r, [ramp], 0).x).toBeCloseTo(0);
  });

  it('el lateral alto de la rampa bloquea desde el suelo', () => {
    // A mitad de rampa (altura 1) acercándose por el sur.
    const res = moveCircle({ x: 4, z: 2 }, 0, -1, r, [ramp], 0);
    expect(res.z).toBeCloseTo(1 + r);
  });

  it('desde lo alto de la rampa se pasa a la plataforma', () => {
    const res = moveCircle({ x: 7.5, z: 0 }, 1, 0, r, [ramp, platform], 1.9);
    expect(res.x).toBeCloseTo(8.5);
  });

  it('desde encima de una plataforma no bloquea lo que queda por debajo', () => {
    const crate = makeBox(2, 0, 2, 2, 1.5);
    expect(moveCircle({ x: 0, z: 0 }, 1, 0, r, [crate], 1.5).x).toBeCloseTo(1);
  });
});

describe('hasLineOfSight3', () => {
  const crate = makeBox(0, 0, 2, 2, 1.5);

  it('se ve por encima de una cobertura baja y no a través de ella', () => {
    expect(hasLineOfSight3({ x: -5, y: 1.7, z: 0 }, { x: 5, y: 1.7, z: 0 }, [crate])).toBe(true);
    expect(hasLineOfSight3({ x: -5, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }, [crate])).toBe(false);
  });

  it('una línea inclinada que entra por debajo de la cara superior', () => {
    expect(hasLineOfSight3({ x: -5, y: 0.5, z: 0 }, { x: 5, y: 2, z: 0 }, [crate])).toBe(false); // 1.1 m al entrar
    expect(hasLineOfSight3({ x: -5, y: 2, z: 0 }, { x: 5, y: 4, z: 0 }, [crate])).toBe(true);
  });

  it('desde la plataforma hacia el suelo, el borde tapa lo que queda pegado a ella', () => {
    const eye = { x: 10, y: 2 + 1.7, z: 0 };
    expect(hasLineOfSight3(eye, { x: 20, y: 1, z: 0 }, [platform])).toBe(true);
    expect(hasLineOfSight3(eye, { x: 12.5, y: 0.3, z: 0 }, [platform])).toBe(false);
  });

  it('sigue la superficie de una rampa', () => {
    // Rasante a 1.2 m: pasa sobre la parte baja (x < 4.8) y choca con la alta.
    expect(hasLineOfSight3({ x: 1, y: 1.2, z: -3 }, { x: 1, y: 1.2, z: 3 }, [ramp])).toBe(true);
    expect(hasLineOfSight3({ x: 7, y: 1.2, z: -3 }, { x: 7, y: 1.2, z: 3 }, [ramp])).toBe(false);
  });
});

describe('updateVertical', () => {
  it('cae con gravedad y se apoya en el suelo', () => {
    const body = { y: 2, vy: 0, onGround: false };
    for (let i = 0; i < 60; i++) updateVertical(body, 0, 1 / 60, 20);
    expect(body.y).toBe(0);
    expect(body.onGround).toBe(true);
  });

  it('se pega al suelo al bajar un escalón y lo sube al subir', () => {
    const body = { y: 1, vy: 0, onGround: true };
    updateVertical(body, 0.7, 1 / 60, 20);
    expect(body.y).toBe(0.7);
    updateVertical(body, 1.0, 1 / 60, 20);
    expect(body.y).toBe(1.0);
  });

  it('al salir de una plataforma empieza a caer', () => {
    const body = { y: 2.5, vy: 0, onGround: true };
    updateVertical(body, 0, 1 / 60, 20);
    expect(body.onGround).toBe(false);
    expect(body.y).toBeLessThan(2.5);
    expect(body.y).toBeGreaterThan(2.4);
  });

  it('un salto no se pega al suelo', () => {
    const body = { y: 0, vy: 6, onGround: false };
    updateVertical(body, 0, 1 / 60, 20);
    expect(body.y).toBeGreaterThan(0);
  });
});
