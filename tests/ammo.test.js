import { describe, it, expect } from 'vitest';
import { Ammo } from '../src/player/ammo.js';

describe('Ammo', () => {
  it('empieza con el cargador lleno', () => {
    const a = new Ammo(5, 1);
    expect(a.rounds).toBe(5);
    expect(a.canFire).toBe(true);
  });

  it('gasta balas hasta vaciar el cargador', () => {
    const a = new Ammo(3, 1);
    expect(a.consume()).toBe(true);
    expect(a.consume()).toBe(true);
    expect(a.consume()).toBe(true);
    expect(a.consume()).toBe(false);
    expect(a.rounds).toBe(0);
    expect(a.canFire).toBe(false);
  });

  it('no recarga con el cargador lleno', () => {
    const a = new Ammo(3, 1);
    expect(a.startReload()).toBe(false);
    expect(a.reloading).toBe(false);
  });

  it('la recarga tarda reloadTime y rellena el cargador', () => {
    const a = new Ammo(3, 1);
    a.consume();
    expect(a.startReload()).toBe(true);
    expect(a.canFire).toBe(false); // no se dispara mientras recarga
    expect(a.update(0.6)).toBe(false);
    expect(a.reloadProgress).toBeCloseTo(0.6);
    expect(a.update(0.5)).toBe(true);
    expect(a.rounds).toBe(3);
    expect(a.reloading).toBe(false);
    expect(a.update(1)).toBe(false); // no vuelve a avisar
  });

  it('no reinicia una recarga en curso', () => {
    const a = new Ammo(3, 1);
    a.consume();
    a.startReload();
    a.update(0.5);
    expect(a.startReload()).toBe(false);
    expect(a.update(0.5)).toBe(true);
  });

  it('reset deja el cargador lleno y cancela la recarga', () => {
    const a = new Ammo(3, 1);
    a.consume();
    a.startReload();
    a.reset();
    expect(a.rounds).toBe(3);
    expect(a.reloading).toBe(false);
  });
});
