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

export const LOOP = {
  maxDelta: 0.05, // evita saltos grandes tras cambiar de pestaña
};
