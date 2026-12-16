// Lógica de oleadas, sin Three.js: decide cuándo, dónde y qué monstruo aparece.
// El juego crea los monstruos a partir de las peticiones que devuelve update().
import { MONSTER, MONSTER_TYPES, WAVES } from '../config.js';

/** Parámetros base de la oleada n (empezando en 1): tamaño y progresión del grunt. */
export function waveConfig(n) {
  return {
    count: WAVES.baseCount + (n - 1) * WAVES.countPerWave,
    speed: Math.min(MONSTER.baseSpeed + (n - 1) * MONSTER.speedPerWave, MONSTER.maxSpeed),
    health: MONSTER.baseHealth + Math.floor((n - 1) / WAVES.healthEvery),
  };
}

export const isBossWave = (n) => n > 0 && n % WAVES.bossEvery === 0;

/** Vida y velocidad de un monstruo de tipo `type` en la oleada n. */
export function monsterStats(type, n) {
  const def = MONSTER_TYPES[type];
  const waveSpeed = MONSTER.baseSpeed + (n - 1) * MONSTER.speedPerWave;
  const speed = Math.min(waveSpeed * def.speedMul, def.maxSpeed);
  let health;
  if (type === 'boss') {
    const bossIndex = Math.max(1, Math.floor(n / WAVES.bossEvery));
    health = def.healthBase + (bossIndex - 1) * def.healthPerBoss;
  } else {
    health = def.healthBase + Math.floor((n - 1) / WAVES.healthEvery) * def.healthPerTier;
  }
  return { speed, health };
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Lista de tipos que forman la oleada n, en orden de aparición.
 * En oleadas de jefe aparece primero el jefe y la mitad de esbirros.
 */
export function waveComposition(n, rng = Math.random) {
  const boss = isBossWave(n);
  let minions = waveConfig(n).count;
  if (boss) minions = Math.ceil(minions / 2);

  const counts = {};
  let special = 0;
  for (const [type, { from, share, min = 0 }] of Object.entries(WAVES.mix)) {
    counts[type] = n >= from ? Math.max(min, Math.floor(minions * share)) : 0;
    special += counts[type];
  }
  counts.grunt = Math.max(0, minions - special);

  const list = [];
  for (const [type, count] of Object.entries(counts)) {
    for (let i = 0; i < count; i++) list.push(type);
  }
  shuffle(list, rng);
  return boss ? ['boss', ...list] : list;
}

/**
 * Elige al azar un punto a minDistance o más del jugador.
 * Si ninguno cumple, devuelve el más lejano.
 */
export function pickSpawnPoint(points, player, minDistance, rng = Math.random) {
  const dist = ([x, z]) => Math.hypot(x - player.x, z - player.z);
  const far = points.filter((p) => dist(p) >= minDistance);
  if (far.length > 0) return far[Math.floor(rng() * far.length) % far.length];
  return points.reduce((a, b) => (dist(b) > dist(a) ? b : a));
}

export class Spawner {
  constructor(points = WAVES.spawnPoints, rng = Math.random) {
    this.points = points;
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.wave = 0;
    this.phase = 'intermission'; // intermission → spawning → fighting → intermission…
    this.timer = WAVES.firstDelay;
    this.queue = [];
    this.spawnTimer = 0;
    this.current = null;
  }

  get toSpawn() {
    return this.queue.length;
  }

  /**
   * player: {x, z}; aliveCount: monstruos vivos ahora mismo.
   * Devuelve { spawns: [{x, z, type, speed, health}], waveStarted, waveCompleted, bossWave }.
   */
  update(delta, player, aliveCount) {
    const events = { spawns: [], waveStarted: null, waveCompleted: null, bossWave: false };

    if (this.phase === 'intermission') {
      this.timer -= delta;
      if (this.timer <= 0) {
        this.wave++;
        this.current = waveConfig(this.wave);
        this.queue = waveComposition(this.wave, this.rng);
        this.spawnTimer = 0;
        this.phase = 'spawning';
        events.waveStarted = this.wave;
        events.bossWave = isBossWave(this.wave);
      }
    } else if (this.phase === 'spawning') {
      this.spawnTimer -= delta;
      while (
        this.spawnTimer <= 0 &&
        this.queue.length > 0 &&
        aliveCount + events.spawns.length < WAVES.maxAlive
      ) {
        const type = this.queue.shift();
        const [x, z] = pickSpawnPoint(this.points, player, WAVES.minSpawnDistance, this.rng);
        events.spawns.push({ x, z, type, ...monsterStats(type, this.wave) });
        this.spawnTimer += WAVES.spawnInterval;
      }
      if (this.queue.length === 0) this.phase = 'fighting';
    } else if (this.phase === 'fighting') {
      if (aliveCount === 0) {
        events.waveCompleted = this.wave;
        this.phase = 'intermission';
        this.timer = WAVES.interWaveDelay;
      }
    }

    return events;
  }
}
