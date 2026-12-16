// Ajustes del jugador (sensibilidad del ratón, volumen) persistidos en el almacenamiento.
import { SETTINGS } from '../config.js';

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));

function sanitize(raw) {
  const pick = (key) => {
    const value = Number(raw?.[key]);
    return Number.isFinite(value) ? clamp(value, SETTINGS[key]) : SETTINGS[key].default;
  };
  return { sensitivity: pick('sensitivity'), volume: pick('volume') };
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
