import { describe, it, expect } from 'vitest';
import { blastDamage, blastDistance } from '../src/systems/blast.js';

describe('explosiones', () => {
  it('daño máximo en el centro y nada desde el borde', () => {
    expect(blastDamage(40, 0, 6)).toBe(40);
    expect(blastDamage(40, 6, 6)).toBe(0);
    expect(blastDamage(40, 10, 6)).toBe(0);
  });

  it('cae en línea recta y redondea hacia arriba', () => {
    expect(blastDamage(40, 3, 6)).toBe(20);
    expect(blastDamage(14, 5.9, 6)).toBe(1);
  });

  it('la distancia descuenta el radio del objetivo y no es negativa', () => {
    const c = { x: 0, y: 0, z: 0 };
    expect(blastDistance(c, { x: 3, y: 4, z: 0 })).toBe(5);
    expect(blastDistance(c, { x: 3, y: 4, z: 0 }, 1)).toBe(4);
    expect(blastDistance(c, { x: 0.5, y: 0, z: 0 }, 1)).toBe(0);
  });
});
