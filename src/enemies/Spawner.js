// Lógica de oleadas, sin Three.js: decide cuándo y dónde aparece cada monstruo.
// El juego crea los monstruos a partir de las peticiones que devuelve update().
import { MONSTER, WAVES } from '../config.js';

/** Parámetros de la oleada n (empezando en 1). */
export function waveConfig(n) {
  return {
    count: WAVES.baseCount + (n - 1) * WAVES.countPerWave,
    speed: Math.min(MONSTER.baseSpeed + (n - 1) * MONSTER.speedPerWave, MONSTER.maxSpeed),
    health: MONSTER.baseHealth + Math.floor((n - 1) / WAVES.healthEvery),
  };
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
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.current = null;
  }

  /**
   * player: {x, z}; aliveCount: monstruos vivos ahora mismo.
   * Devuelve { spawns: [{x, z, speed, health}], waveStarted, waveCompleted }.
   */
  update(delta, player, aliveCount) {
    const events = { spawns: [], waveStarted: null, waveCompleted: null };

    if (this.phase === 'intermission') {
      this.timer -= delta;
      if (this.timer <= 0) {
        this.wave++;
        this.current = waveConfig(this.wave);
        this.toSpawn = this.current.count;
        this.spawnTimer = 0;
        this.phase = 'spawning';
        events.waveStarted = this.wave;
      }
    } else if (this.phase === 'spawning') {
      this.spawnTimer -= delta;
      while (
        this.spawnTimer <= 0 &&
        this.toSpawn > 0 &&
        aliveCount + events.spawns.length < WAVES.maxAlive
      ) {
        const [x, z] = pickSpawnPoint(this.points, player, WAVES.minSpawnDistance, this.rng);
        events.spawns.push({ x, z, speed: this.current.speed, health: this.current.health });
        this.toSpawn--;
        this.spawnTimer += WAVES.spawnInterval;
      }
      if (this.toSpawn === 0) this.phase = 'fighting';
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
