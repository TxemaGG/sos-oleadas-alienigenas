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

// Movimiento vertical compartido por jugador y monstruos.
export const PHYSICS = {
  stepHeight: 0.4, // lo que se sube andando sin saltar (escalones, rampas)
  snapDown: 0.45, // al bajar escalones o rampas se pega al suelo en vez de caer
  gravity: 20, // monstruos (el jugador usa PLAYER.gravity)
};

// Rejilla de navegación para el A* de los monstruos (solo geometría fija).
export const NAV = {
  cell: 1, // metros por celda
  clearance: 0.45, // celdas a menos de esto de un obstáculo no son transitables
  climb: 0.7, // subida máxima entre celdas vecinas (la escalera sube 0,625 por metro)
  drop: 3, // bajada máxima: se tiran desde las plataformas
  repathMin: 0.5, // segundos entre recálculos si el jugador cambia de celda
  repathJitter: 0.3,
  maxPathAge: 2.5, // recalcula aunque el jugador no cambie de celda (por si lo empujan)
  budgetPerFrame: 6, // búsquedas A* como mucho por frame
  waypointReach: 0.6, // distancia a la que se da por alcanzado un punto de la ruta
};

// Comportamiento común de todas las armas.
export const WEAPON = {
  baseFov: 75,
  recoilRecovery: 12, // velocidad de recuperación del retroceso
  flashTime: 0.05, // duración del fogonazo
  maxDecals: 60, // marcas de impacto simultáneas
  switchTime: 0.35, // segundos para cambiar de arma
  zoomSpeed: 8, // velocidad de entrada/salida del zoom
  headshotMultiplier: 2,
  headshotKillBonus: 1.5, // multiplicador de puntos si la baja es a la cabeza
  bob: { walkAmp: 0.012, runAmp: 0.022, stride: 1.8 }, // balanceo al andar (m; metros por paso)
};

/**
 * Armas, en el orden de las teclas 1, 2, 3. Reserva de munición infinita.
 * spread: dispersión en radianes (cono). hipSpread: extra si el arma tiene zoom y no se usa.
 * pierce: cuántos monstruos atraviesa cada bala. auto: dispara manteniendo pulsado.
 */
export const WEAPONS = {
  rifle: {
    name: 'Fusil', auto: true,
    interval: 0.12, damage: 1, pellets: 1, spread: 0, range: 100, pierce: 1,
    magazine: 30, reload: 1.4, recoil: 0.06, sound: 'rifle',
  },
  shotgun: {
    name: 'Escopeta', auto: false,
    interval: 0.85, damage: 1, pellets: 8, spread: 0.075, range: 25, pierce: 1,
    magazine: 6, reload: 2, recoil: 0.14, sound: 'shotgun',
  },
  sniper: {
    name: 'Precisión', auto: false,
    interval: 1.1, damage: 6, pellets: 1, spread: 0, hipSpread: 0.035, range: 150, pierce: 3,
    magazine: 5, reload: 2.2, recoil: 0.2, sound: 'sniper', zoomFov: 28,
  },
};

export const WEAPON_ORDER = ['rifle', 'shotgun', 'sniper'];

export const BARREL = {
  radius: 0.4,
  height: 1.1,
  health: 3, // impactos de fusil para que estalle
  blastRadius: 6,
  monsterDamage: 14, // en el centro; baja en línea recta hasta 0 en el borde
  playerDamage: 45,
  knockback: 11,
  chainDelay: 0.15, // retardo antes de que estalle un barril vecino (más un poco al azar)
  respawnClearance: 2, // no reaparece si hay alguien a menos de esto
};

export const SETTINGS = {
  storageKey: 'sos-fps-settings',
  sensitivity: { min: 0.2, max: 3, default: 1 },
  volume: { min: 0, max: 1, default: 0.6 },
  fov: { min: 60, max: 100, default: 75 }, // campo de visión vertical en grados
  difficulty: { options: ['low', 'medium', 'high'], default: 'medium' },
  shadows: { options: ['off', 'low', 'high'], default: 'high' },
};

// Calidad de sombras: resolución del mapa de sombras del sol y radio de suavizado del borde.
export const SHADOW_QUALITY = {
  off: null,
  low: { mapSize: 1024, radius: 1 },
  high: { mapSize: 2048, radius: 3 },
};

/**
 * Niveles de dificultad: multiplicadores sobre los valores del juego (medio = tal cual).
 * health: vida de los monstruos · damage: daño de golpes y ácido · speed: velocidad
 * count: monstruos por oleada · rangedInterval: tiempo entre disparos de escupidores y jefe
 * loot: probabilidad de botiquín y munición · score: puntos.
 */
export const DIFFICULTY = {
  order: ['low', 'medium', 'high'],
  maxSpeed: 8.5, // ningún monstruo corre más que el jugador (PLAYER.runSpeed = 9)
  levels: {
    low: { name: 'Bajo', health: 0.75, damage: 0.6, speed: 0.85, count: 0.75, rangedInterval: 1.3, loot: 1.5, score: 0.75 },
    medium: { name: 'Medio', health: 1, damage: 1, speed: 1, count: 1, rangedInterval: 1, loot: 1, score: 1 },
    high: { name: 'Alto', health: 1.3, damage: 1.4, speed: 1.15, count: 1.25, rangedInterval: 0.8, loot: 0.6, score: 1.5 },
  },
};

export const RADAR = {
  range: 30, // metros que cubre el radio del radar
  sizePx: 150,
};

export const PARTICLES = {
  max: 400,
  gravity: 9,
};

// Valores comunes y progresión del monstruo básico (grunt).
export const MONSTER = {
  baseRadius: 0.55, // radio con escala 1; cada tipo lo multiplica por su escala
  baseHealth: 3, // impactos para matar a un grunt en la oleada 1
  baseSpeed: 2.5,
  speedPerWave: 0.3,
  maxSpeed: 6, // por debajo de la carrera del jugador: siempre se puede huir
  speedJitter: 0.15, // ±15 % de variación individual
  hitFlash: 0.1,
  spawnTime: 0.5,
  deathTime: 0.5,
};

/**
 * Tipos de monstruo (alienígenas). look: piel oscura, color de lo que brilla (ojos, venas),
 * altura del modelo y altura desde la que un impacto cuenta como cabeza (ambas a escala 1;
 * el modelo de cada tipo está en enemies/models.js).
 * health = healthBase + healthPerTier × tier, donde tier sube cada
 * WAVES.healthEvery oleadas (el jefe usa healthPerBoss por cada jefe anterior).
 * speed = min(velocidad de la oleada × speedMul, maxSpeed).
 * ranged: ataque a distancia; stopToShoot = se para a disparar a distancia media.
 */
export const MONSTER_TYPES = {
  grunt: {
    name: 'Grunt',
    healthBase: 3, healthPerTier: 1,
    speedMul: 1, maxSpeed: 6,
    damage: 10, attackInterval: 0.8, knockback: 0,
    score: 100, scale: 1,
    look: { skin: 0x2a2433, glow: 0x8dff5a, height: 1.7, headY: 1.08 },
  },
  runner: {
    name: 'Corredor',
    healthBase: 1, healthPerTier: 1,
    speedMul: 1.6, maxSpeed: 8,
    damage: 6, attackInterval: 0.6, knockback: 0,
    score: 150, scale: 0.7,
    look: { skin: 0x3a3320, glow: 0xffd23a, height: 1.05, headY: 0.82 },
  },
  tank: {
    name: 'Tanque',
    healthBase: 12, healthPerTier: 4,
    speedMul: 0.55, maxSpeed: 3.5,
    damage: 25, attackInterval: 1.3, knockback: 9,
    score: 300, scale: 1.7,
    look: { skin: 0x3a1f1a, glow: 0xff3a2a, shell: 0x22140f, height: 1.6, headY: 0.95 },
  },
  spitter: {
    name: 'Escupidor',
    healthBase: 2, healthPerTier: 1,
    speedMul: 0.85, maxSpeed: 5,
    damage: 8, attackInterval: 1, knockback: 0,
    score: 200, scale: 0.9,
    look: { skin: 0x1f3330, glow: 0x4dffd2, sac: 0x7dff3a, height: 1.4, headY: 0.92 },
    ranged: { minRange: 8, maxRange: 18, interval: 2.2, damage: 12, speed: 12, volley: 1, spread: 0, stopToShoot: true },
  },
  boss: {
    name: 'Jefe',
    healthBase: 60, healthPerBoss: 25,
    speedMul: 0.8, maxSpeed: 3,
    damage: 35, attackInterval: 1.4, knockback: 12,
    score: 2000, scale: 2.6,
    look: { skin: 0x2e1530, glow: 0xff3df0, height: 1.95, headY: 1.08 },
    ranged: { minRange: 0, maxRange: 25, interval: 3, damage: 15, speed: 11, volley: 3, spread: 0.25, stopToShoot: false },
  },
};

export const PROJECTILE = {
  radius: 0.18,
  lifetime: 4,
};

export const PICKUPS = {
  medkitChance: 0.1,
  ammoChance: 0.07,
  medkitHeal: 30,
  unlimitedAmmoTime: 8, // segundos de munición ilimitada
  radius: 1.2, // distancia para recogerlo
  lifetime: 15,
  blinkTime: 3, // parpadea los últimos segundos
};

export const WAVES = {
  firstDelay: 2, // segundos antes de la primera oleada
  interWaveDelay: 4,
  baseCount: 4,
  countPerWave: 2,
  healthEvery: 3, // los monstruos ganan vida cada 3 oleadas
  bossEvery: 5, // una oleada de jefe cada 5
  // Proporción de cada tipo (sobre los esbirros) y oleada desde la que aparece.
  mix: {
    runner: { from: 2, share: 0.25 },
    spitter: { from: 3, share: 0.15 },
    tank: { from: 4, share: 0.1, min: 1 },
  },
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
  streakWindow: 3, // segundos para encadenar la siguiente baja
  streakStep: 5, // cada 5 bajas seguidas el multiplicador sube 0,5
  maxMultiplier: 3,
  storageKey: 'sos-fps-best',
};

export const LOOP = {
  maxDelta: 0.05, // evita saltos grandes tras cambiar de pestaña
};
