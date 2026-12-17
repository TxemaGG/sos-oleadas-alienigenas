// Ajustes del jugador persistidos en el almacenamiento: sensibilidad del ratón, volumen,
// campo de visión (números con rango), dificultad y calidad de sombras (opciones fijas).
import { SETTINGS } from '../config.js';

const NUMBERS = ['sensitivity', 'volume', 'fov'];
const CHOICES = ['difficulty', 'shadows'];

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));

function sanitize(raw) {
  const clean = {};
  for (const key of NUMBERS) {
    const value = Number(raw?.[key]);
    clean[key] = Number.isFinite(value) ? clamp(value, SETTINGS[key]) : SETTINGS[key].default;
  }
  for (const key of CHOICES) {
    const { options, default: fallback } = SETTINGS[key];
    clean[key] = options.includes(raw?.[key]) ? raw[key] : fallback;
  }
  return clean;
}

export function loadSettings(storage) {
  try {
    return sanitize(JSON.parse(storage?.getItem(SETTINGS.storageKey) ?? 'null'));
  } catch {
    return sanitize(null);
  }
}

/** Guarda los ajustes (corrigiendo valores fuera de rango) y devuelve los guardados. */
export function saveSettings(storage, settings) {
  const clean = sanitize(settings);
  try {
    storage?.setItem(SETTINGS.storageKey, JSON.stringify(clean));
  } catch {
    // sin almacenamiento: los ajustes valen solo para esta sesión
  }
  return clean;
}
