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
