import { describe, it, expect } from 'vitest';
import {
  Spawner,
  waveConfig,
  pickSpawnPoint,
  waveComposition,
  monsterStats,
  isBossWave,
} from '../src/enemies/Spawner.js';
import { MONSTER, MONSTER_TYPES, WAVES } from '../src/config.js';

const countBy = (list) => list.reduce((acc, t) => ({ ...acc, [t]: (acc[t] ?? 0) + 1 }), {});

describe('waveComposition', () => {
  it('la oleada 1 son solo grunts', () => {
    expect(waveComposition(1)).toEqual(Array(WAVES.baseCount).fill('grunt'));
  });

  it('cada tipo aparece a partir de su oleada', () => {
    for (const [type, { from }] of Object.entries(WAVES.mix)) {
      expect(waveComposition(from - 1)).not.toContain(type);
      expect(waveComposition(from)).toContain(type);
    }
  });

  it('el total de una oleada normal coincide con waveConfig', () => {
    for (let n = 1; n <= 30; n++) {
      if (isBossWave(n)) continue;
      expect(waveComposition(n)).toHaveLength(waveConfig(n).count);
    }
  });

  it('las oleadas de jefe empiezan por el jefe, con un único jefe y la mitad de esbirros', () => {
    const n = WAVES.bossEvery;
    const list = waveComposition(n);
    expect(list[0]).toBe('boss');
    expect(countBy(list).boss).toBe(1);
    expect(list.length - 1).toBe(Math.ceil(waveConfig(n).count / 2));
  });

  it('solo hay jefe en las oleadas múltiplo de bossEvery', () => {
    for (let n = 1; n <= 20; n++) {
      expect(waveComposition(n).includes('boss')).toBe(n % WAVES.bossEvery === 0);
    }
  });

  it('siempre quedan grunts y nunca cantidades negativas', () => {
    for (let n = 1; n <= 40; n++) {
      const counts = countBy(waveComposition(n));
      for (const c of Object.values(counts)) expect(c).toBeGreaterThan(0);
      expect(counts.grunt).toBeGreaterThan(0);
    }
  });
});

describe('monsterStats', () => {
  it('el grunt de la oleada 1 usa los valores base', () => {
    expect(monsterStats('grunt', 1)).toEqual({ speed: MONSTER.baseSpeed, health: MONSTER.baseHealth });
  });

  it('cada tipo respeta su velocidad máxima', () => {
    for (const [type, def] of Object.entries(MONSTER_TYPES)) {
      expect(monsterStats(type, 100).speed).toBeLessThanOrEqual(def.maxSpeed);
    }
  });

  it('ningún tipo corre más que el jugador esprintando', () => {
    for (const type of Object.keys(MONSTER_TYPES)) {
      expect(monsterStats(type, 100).speed).toBeLessThan(9);
    }
  });

  it('el corredor es más rápido y frágil que el grunt; el tanque, al revés', () => {
    const grunt = monsterStats('grunt', 4);
    expect(monsterStats('runner', 4).speed).toBeGreaterThan(grunt.speed);
    expect(monsterStats('runner', 4).health).toBeLessThan(grunt.health);
    expect(monsterStats('tank', 4).speed).toBeLessThan(grunt.speed);
    expect(monsterStats('tank', 4).health).toBeGreaterThan(grunt.health);
  });

  it('cada jefe tiene más vida que el anterior', () => {
    const b1 = monsterStats('boss', WAVES.bossEvery).health;
    const b2 = monsterStats('boss', WAVES.bossEvery * 2).health;
    expect(b1).toBe(MONSTER_TYPES.boss.healthBase);
    expect(b2).toBe(b1 + MONSTER_TYPES.boss.healthPerBoss);
  });
});

const ORIGIN = { x: 0, z: 0 };

/** Avanza el spawner frame a frame hasta que se cumpla `until` o se agote el tiempo. */
function run(spawner, { seconds, alive = () => 0, until = () => false, frame = 1 / 60 }) {
  const log = { spawns: [], started: [], completed: [] };
  for (let t = 0; t < seconds; t += frame) {
    const ev = spawner.update(frame, ORIGIN, alive(log));
    log.spawns.push(...ev.spawns);
    if (ev.waveStarted) log.started.push(ev.waveStarted);
    if (ev.waveCompleted) log.completed.push(ev.waveCompleted);
    if (until(log)) break;
  }
  return log;
}

describe('waveConfig', () => {
  it('la oleada 1 usa los valores base', () => {
    expect(waveConfig(1)).toEqual({
      count: WAVES.baseCount,
      speed: MONSTER.baseSpeed,
      health: MONSTER.baseHealth,
    });
  });

  it('cada oleada tiene más monstruos y no más lentos', () => {
    for (let n = 1; n < 30; n++) {
      const a = waveConfig(n);
      const b = waveConfig(n + 1);
      expect(b.count).toBeGreaterThan(a.count);
      expect(b.speed).toBeGreaterThanOrEqual(a.speed);
      expect(b.health).toBeGreaterThanOrEqual(a.health);
    }
  });

  it('la velocidad nunca supera el máximo', () => {
    expect(waveConfig(100).speed).toBe(MONSTER.maxSpeed);
  });

  it('la vida sube cada healthEvery oleadas', () => {
    expect(waveConfig(WAVES.healthEvery).health).toBe(MONSTER.baseHealth);
    expect(waveConfig(WAVES.healthEvery + 1).health).toBe(MONSTER.baseHealth + 1);
  });
});

describe('pickSpawnPoint', () => {
  const points = [[0, 5], [0, 20], [20, 0], [-25, -25]];

  it('nunca elige un punto demasiado cerca del jugador', () => {
    for (let i = 0; i < 50; i++) {
      const [x, z] = pickSpawnPoint(points, ORIGIN, 15, Math.random);
      expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(15);
    }
  });

  it('si todos están cerca, elige el más lejano', () => {
    expect(pickSpawnPoint(points, ORIGIN, 1000)).toEqual([-25, -25]);
  });

  it('rng = 0.9999 no se sale de la lista', () => {
    expect(pickSpawnPoint(points, ORIGIN, 15, () => 0.9999)).toEqual([-25, -25]);
  });
});

describe('Spawner', () => {
  it('espera firstDelay antes de la primera oleada', () => {
    const s = new Spawner();
    const early = run(s, { seconds: WAVES.firstDelay - 0.1 });
    expect(early.started).toEqual([]);
    const later = run(s, { seconds: 0.2 });
    expect(later.started).toEqual([1]);
  });

  it('la oleada 1 hace aparecer exactamente baseCount monstruos, escalonados', () => {
    const s = new Spawner();
    const log = run(s, { seconds: 30, alive: (l) => l.spawns.length });
    expect(log.spawns).toHaveLength(WAVES.baseCount);
    expect(log.spawns[0]).toMatchObject({ type: 'grunt', speed: MONSTER.baseSpeed, health: MONSTER.baseHealth });
    expect(log.completed).toEqual([]); // siguen vivos: la oleada no termina
  });

  it('completa la oleada cuando mueren todos y empieza la siguiente', () => {
    const s = new Spawner();
    // Todos mueren al instante (alive siempre 0).
    const log = run(s, { seconds: 60, until: (l) => l.started.length >= 2 });
    expect(log.completed).toEqual([1]);
    expect(log.started).toEqual([1, 2]);
    expect(s.current.count).toBe(WAVES.baseCount + WAVES.countPerWave);
  });

  it('respeta el máximo de monstruos vivos', () => {
    const s = new Spawner();
    s.wave = 49; // oleada enorme
    const log = run(s, { seconds: 120, alive: (l) => l.spawns.length });
    expect(log.spawns.length).toBe(WAVES.maxAlive);
  });

  it('avisa de las oleadas de jefe y hace aparecer al jefe primero', () => {
    const s = new Spawner();
    s.wave = WAVES.bossEvery - 1;
    const log = { spawns: [], bossWave: false };
    for (let i = 0; i < 600 && log.spawns.length === 0; i++) {
      const ev = s.update(1 / 60, ORIGIN, 0);
      if (ev.waveStarted) log.bossWave = ev.bossWave;
      log.spawns.push(...ev.spawns);
    }
    expect(log.bossWave).toBe(true);
    expect(log.spawns[0].type).toBe('boss');
  });

  it('reset vuelve al estado inicial', () => {
    const s = new Spawner();
    run(s, { seconds: 60, until: (l) => l.started.length >= 2 });
    s.reset();
    expect(s.wave).toBe(0);
    expect(s.phase).toBe('intermission');
  });
});
