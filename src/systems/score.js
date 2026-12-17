// Puntuación de la partida, rachas de bajas y récord persistente. Sin dependencias de
// Three.js ni del DOM: el almacenamiento se inyecta (localStorage en el juego, uno falso en los tests).
import { SCORE } from '../config.js';

export class Score {
  /** difficultyMul: multiplicador de puntos de la dificultad (se fija al empezar la partida). */
  constructor(difficultyMul = 1) {
    this.difficultyMul = difficultyMul;
    this.reset();
  }

  reset() {
    this.points = 0;
    this.kills = 0;
    this.streak = 0;
    this.streakTimer = 0;
    this.bestStreak = 0;
  }

  /** Multiplicador actual: ×1, ×1.5 a las 5 bajas seguidas, ×2 a las 10… hasta el máximo. */
  get multiplier() {
    return Math.min(1 + Math.floor(this.streak / SCORE.streakStep) * 0.5, SCORE.maxMultiplier);
  }

  /** Fracción de tiempo que queda para encadenar la siguiente baja (0..1). */
  get streakFraction() {
    return this.streak > 0 ? this.streakTimer / SCORE.streakWindow : 0;
  }

  /** Suma una baja con su valor base y el multiplicador de racha. Devuelve los puntos ganados. */
  addKill(base = SCORE.kill) {
    this.kills++;
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.streakTimer = SCORE.streakWindow;
    const gained = Math.round(base * this.multiplier * this.difficultyMul);
    this.points += gained;
    return gained;
  }

  addWaveBonus(wave) {
    const bonus = Math.round(SCORE.waveBonus * wave * this.difficultyMul);
    this.points += bonus;
    return bonus;
  }

  /** Recibir daño corta la racha. */
  breakStreak() {
    this.streak = 0;
    this.streakTimer = 0;
  }

  update(delta) {
    if (this.streak === 0) return;
    this.streakTimer -= delta;
    if (this.streakTimer <= 0) this.breakStreak();
  }
}

/**
 * Clave del récord de cada dificultad. La de medio es la de siempre: así el récord que
 * había antes de existir las dificultades se conserva como el de medio.
 */
export function bestKey(difficulty = 'medium') {
  return difficulty === 'medium' ? SCORE.storageKey : `${SCORE.storageKey}-${difficulty}`;
}

export function loadBest(storage, difficulty = 'medium') {
  try {
    const value = Number(storage?.getItem(bestKey(difficulty)));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0; // almacenamiento bloqueado (modo privado, permisos…)
  }
}

/** Guarda points si supera el récord de esa dificultad. Devuelve { best, isNew }. */
export function saveBest(storage, points, difficulty = 'medium') {
  const best = loadBest(storage, difficulty);
  if (points <= best) return { best, isNew: false };
  try {
    storage?.setItem(bestKey(difficulty), String(points));
  } catch {
    // si no se puede guardar, el récord vale solo para esta sesión
  }
  return { best: points, isNew: true };
}
