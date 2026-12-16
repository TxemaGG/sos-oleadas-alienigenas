// Estado del teclado por event.code (independiente de la distribución: WASD = ZQSD en AZERTY).

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space',
]);

export class Input {
  constructor() {
    this.pressed = new Set();
    this.justPressed = new Set(); // pulsaciones pendientes de consumir (sin autorrepetición)
    this.mouseDown = false; // botón izquierdo
    this.enabled = false;

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (GAME_KEYS.has(e.code)) e.preventDefault(); // evita scroll con Espacio/flechas
      this.pressed.add(e.code);
      if (!e.repeat) this.justPressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.pressed.delete(e.code));

    // El clic que captura el ratón llega con enabled = false, así que no dispara.
    document.addEventListener('mousedown', (e) => {
      if (this.enabled && e.button === 0) this.mouseDown = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });

    window.addEventListener('blur', () => this.clear());
  }

  isDown(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  /** true una sola vez por pulsación de la tecla. */
  wasPressed(code) {
    return this.justPressed.delete(code);
  }

  clear() {
    this.pressed.clear();
    this.justPressed.clear();
    this.mouseDown = false;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.clear();
  }
}
