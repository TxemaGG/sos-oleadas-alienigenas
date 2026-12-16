import { PLAYER } from '../config.js';

const $ = (id) => document.getElementById(id);

/** Capa HTML sobre el canvas: puntos, oleada, vida, avisos y efecto de daño. */
export class Hud {
  constructor() {
    this.root = $('hud');
    this.score = $('hud-score');
    this.wave = $('hud-wave');
    this.healthText = $('hud-health');
    this.healthFill = $('hud-health-fill');
    this.banner = $('hud-banner');
    this.vignette = $('damage-vignette');
    this.crosshair = $('crosshair');
    this.ammo = $('hud-ammo');
    this.ammoSize = $('hud-ammo-size');
    this.reload = $('hud-reload');
    this.muted = $('hud-muted');
    this.streak = $('hud-streak');
    this.streakCount = $('hud-streak-count');
    this.multiplier = $('hud-multiplier');
    this.streakFill = $('hud-streak-fill');
    this.boss = $('hud-boss');
    this.bossName = $('hud-boss-name');
    this.bossFill = $('hud-boss-fill');
    this.pickup = $('hud-pickup');
    this.bannerTimeout = null;
    this.hitTimeout = null;
    this.pickupTimeout = null;
    this.last = {}; // últimos valores escritos, para no tocar el DOM si no cambian
  }

  /** Escribe en el DOM solo si el valor cambió (algunas cosas se actualizan cada frame). */
  #changed(key, value) {
    if (this.last[key] === value) return false;
    this.last[key] = value;
    return true;
  }

  setStreak(streak, multiplier, fraction) {
    const visible = streak >= 2;
    if (this.#changed('streakVisible', visible)) this.streak.hidden = !visible;
    if (!visible) return;
    if (this.#changed('streak', streak)) this.streakCount.textContent = streak;
    if (this.#changed('multiplier', multiplier)) {
      this.multiplier.textContent = `×${multiplier.toLocaleString('es-ES')}`;
    }
    this.streakFill.style.width = `${Math.round(fraction * 100)}%`;
  }

  /** fraction = vida restante del jefe (0..1), o null para ocultar la barra. */
  setBoss(fraction, name = 'Jefe') {
    const visible = fraction !== null;
    if (this.#changed('bossVisible', visible)) this.boss.hidden = !visible;
    if (!visible) return;
    if (this.#changed('bossName', name)) this.bossName.textContent = name;
    if (this.#changed('boss', fraction)) this.bossFill.style.width = `${Math.max(0, fraction) * 100}%`;
  }

  showPickup(text) {
    this.pickup.textContent = text;
    this.pickup.classList.add('visible');
    clearTimeout(this.pickupTimeout);
    this.pickupTimeout = setTimeout(() => this.pickup.classList.remove('visible'), 1500);
  }

  setVisible(visible) {
    this.root.hidden = !visible;
  }

  setCrosshairVisible(visible) {
    this.crosshair.hidden = !visible;
  }

  setScore(points) {
    this.score.textContent = points.toLocaleString('es-ES');
  }

  setWave(wave) {
    this.wave.textContent = wave > 0 ? wave : '–';
  }

  setHealth(health) {
    const pct = Math.max(0, health / PLAYER.maxHealth) * 100;
    this.healthText.textContent = Math.ceil(health);
    this.healthFill.style.width = `${pct}%`;
    this.healthFill.classList.toggle('low', pct <= 30);
  }

  /** unlimited: segundos restantes de munición ilimitada (0 si no hay). */
  setAmmo(rounds, size, reloading, unlimited = 0) {
    const key = `${rounds}|${size}|${reloading}|${Math.ceil(unlimited)}`;
    if (!this.#changed('ammo', key)) return;
    if (unlimited > 0) {
      this.ammo.textContent = '∞';
      this.ammoSize.textContent = `${Math.ceil(unlimited)} s`;
    } else {
      this.ammo.textContent = rounds;
      this.ammoSize.textContent = `/ ${size}`;
    }
    this.ammo.classList.toggle('unlimited', unlimited > 0);
    this.ammo.classList.toggle('low', unlimited === 0 && rounds <= size * 0.2);
    this.reload.hidden = !reloading;
  }

  setMuted(muted) {
    this.muted.hidden = !muted;
  }

  showBanner(text, seconds = 2) {
    this.banner.textContent = text;
    this.banner.classList.add('visible');
    clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => this.banner.classList.remove('visible'), seconds * 1000);
  }

  hideBanner() {
    clearTimeout(this.bannerTimeout);
    this.banner.classList.remove('visible');
  }

  flashDamage() {
    // Reinicia la animación CSS aunque se reciban golpes seguidos.
    this.vignette.classList.remove('active');
    void this.vignette.offsetWidth;
    this.vignette.classList.add('active');
  }

  showHitMarker(kill = false) {
    this.crosshair.classList.add('hit');
    this.crosshair.classList.toggle('kill', kill);
    clearTimeout(this.hitTimeout);
    this.hitTimeout = setTimeout(() => this.crosshair.classList.remove('hit', 'kill'), kill ? 220 : 120);
  }
}
