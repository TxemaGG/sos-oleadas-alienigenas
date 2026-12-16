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
    this.bannerTimeout = null;
    this.hitTimeout = null;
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

  setAmmo(rounds, size, reloading) {
    this.ammo.textContent = rounds;
    this.ammoSize.textContent = `/ ${size}`;
    this.ammo.classList.toggle('low', rounds <= size * 0.2);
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
