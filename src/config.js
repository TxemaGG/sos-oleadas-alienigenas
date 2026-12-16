// Constantes ajustables del juego. Unidades: metros y segundos.

export const PLAYER = {
  height: 1.7, // altura de los ojos sobre el suelo
  radius: 0.4, // radio de colisión en planta
  walkSpeed: 5,
  runSpeed: 9,
  jumpSpeed: 6,
  gravity: 20,
  mouseSensitivity: 1, // multiplicador de PointerLockControls.pointerSpeed
};

export const LEVEL = {
  size: 60, // lado del suelo jugable
  wallHeight: 4,
  wallThickness: 1,
};

export const WEAPON = {
  fireInterval: 0.12, // segundos entre disparos (~8 por segundo manteniendo pulsado)
  range: 100,
  recoilKick: 0.06, // retroceso visual del arma (m)
  recoilRecovery: 12, // velocidad de recuperación del retroceso
  flashTime: 0.05, // duración del fogonazo
  maxDecals: 60, // marcas de impacto simultáneas
};

export const TARGETS = {
  resetTime: 2.5, // segundos que tarda una diana en levantarse
};

export const LOOP = {
  maxDelta: 0.05, // evita saltos grandes tras cambiar de pestaña
};
