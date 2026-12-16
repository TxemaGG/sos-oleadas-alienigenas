import { describe, it, expect } from 'vitest';
import { Cooldown } from '../src/systems/cooldown.js';

/** Simula mantener el gatillo pulsado durante `seconds` a un frame fijo. */
function holdTrigger(cooldown, seconds, frame) {
  let shots = 0;
  const frames = Math.round(seconds / frame);
  for (let i = 0; i < frames; i++) {
    cooldown.update(frame);
    if (cooldown.tryTrigger()) shots++;
  }
  return shots;
}

describe('Cooldown', () => {
  it('dispara en el primer frame', () => {
    const c = new Cooldown(0.12);
    c.update(1 / 60);
    expect(c.tryTrigger()).toBe(true);
  });

  it('no permite dos disparos dentro del mismo intervalo', () => {
    const c = new Cooldown(0.12);
    c.update(0.01);
    expect(c.tryTrigger()).toBe(true);
    c.update(0.05);
    expect(c.tryTrigger()).toBe(false);
    c.update(0.07);
    expect(c.tryTrigger()).toBe(true);
  });

  it('la cadencia es la misma a 30, 60 y 144 FPS', () => {
    // 2 s a 0.12 s/disparo => ~17 disparos (el primero en t=0).
    for (const fps of [30, 60, 144]) {
      const shots = holdTrigger(new Cooldown(0.12), 2, 1 / fps);
      expect(shots).toBeGreaterThanOrEqual(16);
      expect(shots).toBeLessThanOrEqual(17);
    }
  });

  it('no acumula disparos mientras no se usa', () => {
    const c = new Cooldown(0.12);
    for (let i = 0; i < 300; i++) c.update(1 / 60); // 5 s sin disparar
    expect(c.tryTrigger()).toBe(true);
    c.update(1 / 60);
    expect(c.tryTrigger()).toBe(false);
  });
});
