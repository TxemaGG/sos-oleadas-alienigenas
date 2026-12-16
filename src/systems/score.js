// Puntuación de la partida y récord persistente. Sin dependencias de Three.js ni del DOM:
// el almacenamiento se inyecta (localStorage en el juego, un objeto falso en los tests).
import { SCORE } from '../config.js';

export class Score {
  constructor() {
    this.reset();
  }

  reset() {
    this.points = 0;
    this.kills = 0;
  }

  addKill() {
    this.kills++;
    this.points += SCORE.kill;
    return SCORE.kill;
  }

  addWaveBonus(wave) {
    const bonus = SCORE.waveBonus * wave;
    this.points += bonus;
    return bonus;
  }
}

export function loadBest(storage) {
  try {
    const value = Number(storage?.getItem(SCORE.storageKey));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0; // almacenamiento bloqueado (modo privado, permisos…)
  }
}

/** Guarda points si supera el récord. Devuelve { best, isNew }. */
export function saveBest(storage, points) {
  const best = loadBest(storage);
  if (points <= best) return { best, isNew: false };
  try {
    storage?.setItem(SCORE.storageKey, String(points));
  } catch {
    // si no se puede guardar, el récord vale solo para esta sesión
  }
  return { best: points, isNew: true };
}
