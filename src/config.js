// Constantes ajustables del juego. Unidades: metros y segundos.

export const PLAYER = {
  height: 1.7, // altura de los ojos sobre el suelo
  radius: 0.4, // radio de colisión en planta
  walkSpeed: 5,
  runSpeed: 9,
  jumpSpeed: 6,
  gravity: 20,
  mouseSensitivity: 1, // multiplicador de PointerLockControls.pointerSpeed
  maxHealth: 100,
};

export const LEVEL = {
  size: 60, // lado del suelo jugable
  wallHeight: 4,
  wallThickness: 1,
};

export const WEAPON = {
  fireInterval: 0.12, // segundos entre disparos (~8 por segundo manteniendo pulsado)
  range: 100,
  damage: 1,
  recoilKick: 0.06, // retroceso visual del arma (m)
  recoilRecovery: 12, // velocidad de recuperación del retroceso
  flashTime: 0.05, // duración del fogonazo
  maxDecals: 60, // marcas de impacto simultáneas
  magazineSize: 30, // munición por cargador (reserva infinita)
  reloadTime: 1.4,
};

export const SETTINGS = {
  storageKey: 'sos-fps-settings',
  sensitivity: { min: 0.2, max: 3, default: 1 },
  volume: { min: 0, max: 1, default: 0.6 },
};

export const RADAR = {
  range: 30, // metros que cubre el radio del radar
  sizePx: 150,
};

export const PARTICLES = {
  max: 400,
  gravity: 9,
};

export const MONSTER = {
  radius: 0.55,
  baseHealth: 3, // impactos para matarlo en la oleada 1
  baseSpeed: 2.5,
  speedPerWave: 0.3,
  maxSpeed: 6, // por debajo de la carrera del jugador: siempre se puede huir
  speedJitter: 0.15, // ±15 % de variación individual
  damage: 10,
  attackInterval: 0.8,
  hitFlash: 0.1,
  spawnTime: 0.5,
  deathTime: 0.5,
};

export const WAVES = {
  firstDelay: 2, // segundos antes de la primera oleada
  interWaveDelay: 4,
  baseCount: 4,
  countPerWave: 2,
  healthEvery: 3, // +1 de vida a los monstruos cada 3 oleadas
  spawnInterval: 0.7, // separación entre apariciones dentro de una oleada
  maxAlive: 24,
  minSpawnDistance: 15, // no aparecen cerca del jugador
  spawnPoints: [
    [-26, -26], [0, -26], [26, -26],
    [-26, 0], [26, 0],
    [-26, 26], [0, 26], [26, 26],
  ],
};

export const SCORE = {
  kill: 100,
  waveBonus: 50, // × número de oleada al completarla
  storageKey: 'sos-fps-best',
};

export const LOOP = {
  maxDelta: 0.05, // evita saltos grandes tras cambiar de pestaña
};
