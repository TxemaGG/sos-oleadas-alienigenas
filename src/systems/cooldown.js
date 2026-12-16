// Temporizador de cadencia: permite disparar (o atacar) como mucho una vez por intervalo.
// Conserva la fracción de frame sobrante para que la cadencia no dependa de los FPS,
// pero sin acumular "disparos guardados" mientras no se usa.

export class Cooldown {
  constructor(interval) {
    this.interval = interval;
    this.remaining = 0;
  }

  update(delta) {
    this.remaining = Math.max(this.remaining - delta, -delta);
  }

  ready() {
    return this.remaining <= 0;
  }

  /** Si está listo, consume el turno y devuelve true. */
  tryTrigger() {
    if (!this.ready()) return false;
    this.remaining += this.interval;
    return true;
  }

  reset() {
    this.remaining = 0;
  }
}
