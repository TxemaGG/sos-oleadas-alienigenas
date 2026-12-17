import { describe, it, expect } from 'vitest';
import { loadSettings, saveSettings } from '../src/systems/settings.js';
import { SETTINGS } from '../src/config.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => (data[k] = v) };
}

const DEFAULTS = {
  sensitivity: SETTINGS.sensitivity.default,
  volume: SETTINGS.volume.default,
  difficulty: SETTINGS.difficulty.default,
};

describe('ajustes', () => {
  it('sin nada guardado usa los valores por defecto', () => {
    expect(loadSettings(fakeStorage())).toEqual(DEFAULTS);
    expect(loadSettings(null)).toEqual(DEFAULTS);
  });

  it('guarda y vuelve a cargar', () => {
    const storage = fakeStorage();
    saveSettings(storage, { sensitivity: 1.8, volume: 0.25 });
    expect(loadSettings(storage)).toEqual({ ...DEFAULTS, sensitivity: 1.8, volume: 0.25 });
  });

  it('recorta valores fuera de rango', () => {
    const storage = fakeStorage();
    const saved = saveSettings(storage, { sensitivity: 99, volume: -1 });
    expect(saved).toEqual({ ...DEFAULTS, sensitivity: SETTINGS.sensitivity.max, volume: SETTINGS.volume.min });
  });

  it('ignora JSON corrupto o campos no numéricos', () => {
    expect(loadSettings(fakeStorage({ [SETTINGS.storageKey]: '{roto' }))).toEqual(DEFAULTS);
    const storage = fakeStorage({ [SETTINGS.storageKey]: JSON.stringify({ sensitivity: 'x', volume: 0.3 }) });
    expect(loadSettings(storage)).toEqual({ ...DEFAULTS, volume: 0.3 });
  });
});
