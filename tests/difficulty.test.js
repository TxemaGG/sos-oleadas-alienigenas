import { describe, it, expect } from 'vitest';
import { DIFFICULTY, MONSTER_TYPES, PLAYER, SCORE, SETTINGS } from '../src/config.js';
import { monsterStats, waveComposition, waveConfig, Spawner } from '../src/enemies/Spawner.js';
import { Score, bestKey, loadBest, saveBest } from '../src/systems/score.js';
import { loadSettings, saveSettings } from '../src/systems/settings.js';

const { low, medium, high } = DIFFICULTY.levels;

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => (data[k] = String(v)) };
}

describe('dificultad: niveles', () => {
  it('medio deja el juego como estaba', () => {
    for (const value of Object.values(medium)) if (typeof value === 'number') expect(value).toBe(1);
  });

  it('bajo es más fácil y alto más difícil en todo', () => {
    for (const key of ['health', 'damage', 'speed', 'count']) {
      expect(low[key]).toBeLessThan(1);
      expect(high[key]).toBeGreaterThan(1);
    }
    expect(low.rangedInterval).toBeGreaterThan(1); // dispara menos a menudo
    expect(high.rangedInterval).toBeLessThan(1);
    expect(low.loot).toBeGreaterThan(1);
    expect(high.loot).toBeLessThan(1);
    expect(low.score).toBeLessThan(high.score);
  });

  it('las opciones del ajuste coinciden con los niveles definidos', () => {
    expect(SETTINGS.difficulty.options).toEqual(DIFFICULTY.order);
    expect(Object.keys(DIFFICULTY.levels).sort()).toEqual([...DIFFICULTY.order].sort());
  });

  it('el tope de velocidad queda por debajo de la carrera del jugador', () => {
    expect(DIFFICULTY.maxSpeed).toBeLessThan(PLAYER.runSpeed);
  });
});

describe('dificultad: monstruos y oleadas', () => {
  it('en medio las estadísticas no cambian', () => {
    for (const type of Object.keys(MONSTER_TYPES)) {
      for (const n of [1, 5, 12]) expect(monsterStats(type, n, medium)).toEqual(monsterStats(type, n));
    }
  });

  it('la vida se escala, se redondea y nunca baja de 1', () => {
    expect(monsterStats('tank', 4, high).health).toBe(Math.round(monsterStats('tank', 4).health * high.health));
    expect(monsterStats('runner', 1, low).health).toBe(1);
    for (const type of Object.keys(MONSTER_TYPES)) {
      expect(Number.isInteger(monsterStats(type, 7, low).health)).toBe(true);
    }
  });

  it('en alto ningún monstruo corre más que el jugador', () => {
    for (const type of Object.keys(MONSTER_TYPES)) {
      expect(monsterStats(type, 100, high).speed).toBeLessThanOrEqual(DIFFICULTY.maxSpeed);
    }
    expect(monsterStats('grunt', 1, high).speed).toBeGreaterThan(monsterStats('grunt', 1).speed);
  });

  it('el número de monstruos por oleada sigue la dificultad', () => {
    const n = 6;
    const base = waveConfig(n).count;
    expect(waveComposition(n, Math.random, low.count)).toHaveLength(Math.round(base * low.count));
    expect(waveComposition(n, Math.random, high.count)).toHaveLength(Math.round(base * high.count));
    expect(waveComposition(1, Math.random, 0.01).length).toBeGreaterThanOrEqual(1);
  });

  it('el Spawner usa la dificultad que se le fija', () => {
    const spawner = new Spawner([[20, 20]], () => 0.5);
    spawner.difficulty = high;
    spawner.reset();
    const events = spawner.update(100, { x: 0, z: 0 }, 0); // empieza la oleada 1
    expect(events.waveStarted).toBe(1);
    expect(spawner.toSpawn).toBe(Math.round(waveConfig(1).count * high.count));
  });
});

describe('dificultad: puntos y récord', () => {
  it('los puntos se multiplican por la dificultad', () => {
    const s = new Score(high.score);
    expect(s.addKill(100)).toBe(150);
    expect(s.addWaveBonus(2)).toBe(Math.round(SCORE.waveBonus * 2 * high.score));
    expect(new Score().addKill(100)).toBe(100);
  });

  it('un récord por dificultad; el de medio es el récord de siempre', () => {
    const storage = fakeStorage({ [SCORE.storageKey]: '5000' });
    expect(bestKey('medium')).toBe(SCORE.storageKey);
    expect(loadBest(storage, 'medium')).toBe(5000);
    expect(loadBest(storage, 'high')).toBe(0);

    expect(saveBest(storage, 800, 'high')).toEqual({ best: 800, isNew: true });
    expect(loadBest(storage, 'high')).toBe(800);
    expect(loadBest(storage, 'medium')).toBe(5000); // no lo pisa
    expect(saveBest(storage, 3000, 'low')).toEqual({ best: 3000, isNew: true });
    expect(saveBest(storage, 3000, 'medium')).toEqual({ best: 5000, isNew: false });
  });
});

describe('dificultad: ajustes', () => {
  it('por defecto medio, se guarda y se ignoran valores desconocidos', () => {
    expect(loadSettings(null).difficulty).toBe(SETTINGS.difficulty.default);
    const storage = fakeStorage();
    saveSettings(storage, { ...loadSettings(null), difficulty: 'high' });
    expect(loadSettings(storage).difficulty).toBe('high');
    expect(saveSettings(storage, { difficulty: 'imposible' }).difficulty).toBe('medium');
  });
});
