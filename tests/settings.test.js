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
  fov: SETTINGS.fov.default,
  difficulty: SETTINGS.difficulty.default,
  shadows: SETTINGS.shadows.default,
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

  it('campo de visión: se guarda y se recorta a su rango', () => {
    const storage = fakeStorage();
    expect(saveSettings(storage, { ...DEFAULTS, fov: 90 }).fov).toBe(90);
    expect(loadSettings(storage).fov).toBe(90);
    expect(saveSettings(storage, { ...DEFAULTS, fov: 200 }).fov).toBe(SETTINGS.fov.max);
    expect(saveSettings(storage, { ...DEFAULTS, fov: 10 }).fov).toBe(SETTINGS.fov.min);
  });

  it('sombras: solo valen las opciones conocidas', () => {
    const storage = fakeStorage();
    for (const option of SETTINGS.shadows.options) {
      expect(saveSettings(storage, { ...DEFAULTS, shadows: option }).shadows).toBe(option);
    }
    expect(saveSettings(storage, { ...DEFAULTS, shadows: 'ultra' }).shadows).toBe(SETTINGS.shadows.default);
  });

  it('los ajustes guardados antes de existir los nuevos se conservan', () => {
    const old = fakeStorage({ [SETTINGS.storageKey]: JSON.stringify({ sensitivity: 1.5, volume: 0.2 }) });
    expect(loadSettings(old)).toEqual({ ...DEFAULTS, sensitivity: 1.5, volume: 0.2 });
  });
});
