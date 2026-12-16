// Cargador con recarga temporizada. Lógica pura, sin Three.js.

export class Ammo {
  constructor(size, reloadTime) {
    this.size = size;
    this.reloadTime = reloadTime;
    this.reset();
  }

  reset() {
    this.rounds = this.size;
    this.reloading = false;
    this.reloadTimer = 0;
  }

  get canFire() {
    return !this.reloading && this.rounds > 0;
  }

  /** Progreso de la recarga de 0 a 1 (0 si no recarga). */
  get reloadProgress() {
    return this.reloading ? 1 - this.reloadTimer / this.reloadTime : 0;
  }

  /** Gasta una bala. Devuelve false si no se podía disparar. */
  consume() {
    if (!this.canFire) return false;
    this.rounds--;
    return true;
  }

  /** Empieza a recargar si tiene sentido. Devuelve true si empezó. */
  startReload() {
    if (this.reloading || this.rounds === this.size) return false;
    this.reloading = true;
    this.reloadTimer = this.reloadTime;
    return true;
  }

  /** Interrumpe la recarga sin rellenar (por ejemplo, al cambiar de arma). */
  cancelReload() {
    this.reloading = false;
    this.reloadTimer = 0;
  }

  /** Avanza el tiempo. Devuelve true en el frame en que termina la recarga. */
  update(delta) {
    if (!this.reloading) return false;
    this.reloadTimer -= delta;
    if (this.reloadTimer > 0) return false;
    this.reloading = false;
    this.reloadTimer = 0;
    this.rounds = this.size;
    return true;
  }
}
