import { describe, it, expect } from 'vitest';
import { Score, loadBest, saveBest } from '../src/systems/score.js';
import { SCORE } from '../src/config.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
  };
}

describe('Score', () => {
  it('empieza a cero', () => {
    const s = new Score();
    expect(s.points).toBe(0);
    expect(s.kills).toBe(0);
  });

  it('suma puntos y bajas por cada monstruo', () => {
    const s = new Score();
    s.addKill();
    s.addKill();
    expect(s.kills).toBe(2);
    expect(s.points).toBe(2 * SCORE.kill);
  });

  it('el bonus de oleada crece con el número de oleada', () => {
    const s = new Score();
    expect(s.addWaveBonus(1)).toBe(SCORE.waveBonus);
    expect(s.addWaveBonus(3)).toBe(SCORE.waveBonus * 3);
    expect(s.points).toBe(SCORE.waveBonus * 4);
  });

  it('reset vuelve a cero', () => {
    const s = new Score();
    s.addKill();
    s.reset();
    expect(s.points).toBe(0);
    expect(s.kills).toBe(0);
  });
});

describe('rachas', () => {
  it('el multiplicador sube cada streakStep bajas seguidas', () => {
    const s = new Score();
    for (let i = 0; i < SCORE.streakStep - 1; i++) s.addKill();
    expect(s.multiplier).toBe(1);
    s.addKill();
    expect(s.multiplier).toBe(1.5);
    for (let i = 0; i < SCORE.streakStep; i++) s.addKill();
    expect(s.multiplier).toBe(2);
  });

  it('el multiplicador se aplica a los puntos de la baja', () => {
    const s = new Score();
    for (let i = 0; i < SCORE.streakStep - 1; i++) s.addKill(100);
    expect(s.addKill(100)).toBe(150); // la quinta ya va a ×1.5
  });

  it('no pasa del máximo', () => {
    const s = new Score();
    for (let i = 0; i < 200; i++) s.addKill();
    expect(s.multiplier).toBe(SCORE.maxMultiplier);
  });

  it('se pierde si pasa streakWindow sin bajas', () => {
    const s = new Score();
    s.addKill();
    s.addKill();
    s.update(SCORE.streakWindow * 0.5);
    expect(s.streak).toBe(2);
    expect(s.streakFraction).toBeCloseTo(0.5);
    s.update(SCORE.streakWindow * 0.6);
    expect(s.streak).toBe(0);
  });

  it('cada baja renueva el tiempo de la racha', () => {
    const s = new Score();
    s.addKill();
    s.update(SCORE.streakWindow * 0.9);
    s.addKill();
    s.update(SCORE.streakWindow * 0.9);
    expect(s.streak).toBe(2);
  });

  it('breakStreak la corta pero recuerda la mejor', () => {
    const s = new Score();
    for (let i = 0; i < 7; i++) s.addKill();
    s.breakStreak();
    expect(s.streak).toBe(0);
    expect(s.multiplier).toBe(1);
    expect(s.bestStreak).toBe(7);
  });
});

describe('récord', () => {
  it('sin récord guardado devuelve 0', () => {
    expect(loadBest(fakeStorage())).toBe(0);
    expect(loadBest(null)).toBe(0);
  });

  it('ignora valores corruptos', () => {
    expect(loadBest(fakeStorage({ [SCORE.storageKey]: 'abc' }))).toBe(0);
    expect(loadBest(fakeStorage({ [SCORE.storageKey]: '-50' }))).toBe(0);
  });

  it('guarda solo si se supera el récord', () => {
    const storage = fakeStorage();
    expect(saveBest(storage, 500)).toEqual({ best: 500, isNew: true });
    expect(saveBest(storage, 300)).toEqual({ best: 500, isNew: false });
    expect(saveBest(storage, 500)).toEqual({ best: 500, isNew: false });
    expect(saveBest(storage, 800)).toEqual({ best: 800, isNew: true });
    expect(loadBest(storage)).toBe(800);
  });

  it('no falla si el almacenamiento lanza errores', () => {
    const broken = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
    };
    expect(loadBest(broken)).toBe(0);
    expect(saveBest(broken, 100)).toEqual({ best: 100, isNew: true });
  });
});
