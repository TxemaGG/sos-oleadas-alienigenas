// Estado del teclado por event.code (independiente de la distribución: WASD = ZQSD en AZERTY).

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space',
]);

export class Input {
  constructor() {
    this.pressed = new Set();
    this.enabled = false;

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (GAME_KEYS.has(e.code)) e.preventDefault(); // evita scroll con Espacio/flechas
      this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.pressed.delete(e.code));
    window.addEventListener('blur', () => this.clear());
  }

  isDown(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  clear() {
    this.pressed.clear();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.clear();
  }
}
