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
    this.weapons = $('hud-weapons');
    this.weaponName = $('hud-weapon-name');
    this.ring = $('crosshair-ring');
    this.scope = $('scope');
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

  /** names: nombres de las armas en orden; active: índice de la equipada. */
  setWeapons(names, active) {
    if (!this.#changed('weapons', `${names.join()}|${active}`)) return;
    this.weapons.replaceChildren(
      ...names.map((name, i) => {
        const slot = document.createElement('span');
        slot.className = i === active ? 'slot active' : 'slot';
        const key = document.createElement('b');
        key.textContent = i + 1;
        slot.append(key, name);
        return slot;
      }),
    );
    this.weaponName.textContent = names[active];
  }

  /**
   * ringPx: diámetro del anillo de dispersión (0 = oculto); dim: mira atenuada
   * (recargando o cambiando de arma); scope: mostrar la mira telescópica.
   */
  setCrosshair({ ringPx = 0, dim = false, scope = false }) {
    const ring = Math.round(ringPx);
    if (this.#changed('ring', ring)) {
      this.ring.hidden = ring < 8;
      this.ring.style.width = this.ring.style.height = `${ring}px`;
    }
    if (this.#changed('dim', dim)) this.crosshair.classList.toggle('dim', dim);
    if (this.#changed('scope', scope)) {
      this.scope.hidden = !scope;
      this.crosshair.style.visibility = scope ? 'hidden' : '';
    }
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

  /** kind: 'body' | 'head' | 'kill' (la baja tiene prioridad visual sobre la cabeza). */
  showHitMarker(kind = 'body') {
    this.crosshair.classList.add('hit');
    this.crosshair.classList.toggle('kill', kind === 'kill');
    this.crosshair.classList.toggle('head', kind === 'head');
    clearTimeout(this.hitTimeout);
    this.hitTimeout = setTimeout(
      () => this.crosshair.classList.remove('hit', 'kill', 'head'),
      kind === 'body' ? 120 : 220,
    );
  }

  hideScope() {
    this.setCrosshair({ scope: false });
  }
}
