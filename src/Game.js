import * as THREE from 'three';
import { BARREL, DIFFICULTY, LOOP, MONSTER_TYPES, NAV, PICKUPS, PLAYER, SETTINGS, SHADOW_QUALITY, WEAPON } from './config.js';

const DEG = Math.PI / 180;
import { Barrels } from './world/Barrels.js';
import { Explosions } from './world/Explosions.js';
import { Level } from './world/Level.js';
import { Particles } from './world/Particles.js';
import { Pickups } from './world/Pickups.js';
import { Player } from './player/Player.js';
import { Weapon } from './player/Weapon.js';
import { Monster } from './enemies/Monster.js';
import { Projectiles } from './enemies/Projectiles.js';
import { Spawner } from './enemies/Spawner.js';
import { Input } from './systems/input.js';
import { Sfx } from './systems/audio.js';
import { groundHeight, hasLineOfSight3, moveCircle, separateCircles } from './systems/collision.js';
import { blastDamage, blastDistance } from './systems/blast.js';
import { NavGrid } from './systems/navgrid.js';
import { Score, loadBest, saveBest } from './systems/score.js';
import { loadSettings, saveSettings } from './systems/settings.js';
import { Hud } from './ui/Hud.js';
import { Radar } from './ui/Radar.js';

// Tras un game over el navegador no deja recapturar el ratón al instante.
const GAME_OVER_CLICK_DELAY = 1200; // ms

// Dos cuerpos solo se empujan si se solapan en altura.
const overlapY = (aMin, aMax, bMin, bMax) => aMin < bMax && bMin < aMax;

// Cómo se ve cada tipo en el radar.
const RADAR_STYLE = {
  grunt: { size: 4, color: '#ff4d3d' },
  runner: { size: 3, color: '#ffe14d' },
  tank: { size: 6, color: '#ff8a3d' },
  spitter: { size: 4, color: '#4dffd2' },
  boss: { size: 8, color: '#ff3df0' },
};

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Estados: 'menu' (antes de jugar), 'playing', 'paused', 'gameover'.
export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = 'menu';
    this.storage = getStorage();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // el suavizado lo da shadow.radius
    this.renderer.autoClear = false; // dos pasadas: mundo y luego el arma encima
    this.renderer.info.autoReset = false; // las estadísticas suman las dos pasadas

    this.scene = new THREE.Scene(); // fondo, niebla y luces los pone Level

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 200);
    this.camera.rotation.order = 'YXZ';

    this.input = new Input();
    this.level = new Level(this.scene);
    this.nav = new NavGrid(this.level.colliders); // solo geometría fija: los barriles se esquivan al chocar
    this.barrels = new Barrels(this.scene, this.level.barrelSpots);
    this.explosions = new Explosions(this.scene);
    this.colliders = this.level.colliders; // fijos + barriles que siguen en pie
    this.pathSearches = 0; // búsquedas A* desde la última lectura del contador de FPS
    this.player = new Player(this.camera, document.body, this.input);
    this.weapon = new Weapon(this.camera, this.scene, this.input);
    this.spawner = new Spawner();
    this.score = new Score();
    this.hud = new Hud();
    this.radar = new Radar(document.getElementById('radar'));
    this.particles = new Particles(this.scene);
    this.projectiles = new Projectiles(this.scene);
    this.pickups = new Pickups(this.scene);
    this.monsters = [];
    this.shootables = [];
    this.killedThisFrame = false;
    this._forward = new THREE.Vector3();

    this.settings = loadSettings(this.storage);
    this.sfx = new Sfx(this.settings.volume);
    this.#bindSettings();

    // Contador de FPS con ?debug en la URL.
    this.fpsEl = document.getElementById('fps');
    this.debug = new URLSearchParams(window.location.search).has('debug');
    this.fpsEl.hidden = !this.debug;
    this.fpsFrames = 0;
    this.fpsTime = 0;

    this.overlay = document.getElementById('overlay');
    this.overlayTitle = document.getElementById('overlay-title');
    this.overlayInfo = document.getElementById('overlay-info');
    this.overlayHint = document.getElementById('overlay-hint');
    this.overlayBlockedUntil = 0;

    this.timer = new THREE.Timer();
    this.timer.connect(document); // al volver a la pestaña no llega un delta enorme
    this.#bindEvents();
    this.reset();
  }

  #bindEvents() {
    window.addEventListener('resize', () => {
      const aspect = window.innerWidth / window.innerHeight;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      this.weapon.onResize(aspect);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Jugar / Continuar / Jugar de nuevo.
    this.playButton = document.getElementById('btn-play');
    this.menuButton = document.getElementById('btn-menu');
    this.playButton.addEventListener('click', () => {
      this.sfx.unlock(); // el audio solo puede arrancar tras un gesto del usuario
      if (performance.now() < this.overlayBlockedUntil) return;
      if (this.state === 'gameover') this.reset();
      this.overlayHint.textContent = '';
      this.player.controls.lock();
    });
    // Salir al menú: desde la pausa guarda el récord de la partida abandonada.
    this.menuButton.addEventListener('click', () => {
      if (this.state === 'paused') saveBest(this.storage, this.score.points, this.#difficultyKey);
      this.reset();
    });

    // Pestañas Opciones / Controles.
    const tabs = [...document.querySelectorAll('.tabs button')];
    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        for (const t of tabs) {
          const selected = t === tab;
          t.setAttribute('aria-selected', String(selected));
          document.getElementById(`tab-${t.dataset.tab}`).hidden = !selected;
        }
      });
    }

    document.addEventListener('pointerlockerror', () => {
      this.overlayHint.textContent = 'No se pudo capturar el ratón: espera un segundo y vuelve a pulsar.';
    });

    const { controls } = this.player;
    controls.addEventListener('lock', () => this.#setState('playing'));
    controls.addEventListener('unlock', () => {
      if (this.state === 'playing') this.#setState('paused');
    });
  }

  #bindSettings() {
    const save = (key, value) => {
      this.settings = saveSettings(this.storage, { ...this.settings, [key]: value });
    };

    // Deslizadores.
    const slider = (key, format, apply) => {
      const input = document.getElementById(`set-${key}`);
      const output = document.getElementById(`set-${key}-val`);
      input.min = SETTINGS[key].min;
      input.max = SETTINGS[key].max;
      input.value = this.settings[key];
      output.textContent = format(this.settings[key]);
      input.addEventListener('input', () => {
        save(key, Number(input.value));
        output.textContent = format(this.settings[key]);
        apply();
      });
    };
    slider('sensitivity', (v) => `${v.toFixed(2)}×`, () => this.#applySensitivity());
    slider('volume', (v) => `${Math.round(v * 100)} %`, () => this.sfx.setVolume(this.settings.volume));
    slider('fov', (v) => `${v}°`, () => this.#applyFov());

    // Selectores de tres opciones.
    this.choiceGroups = {};
    const choice = (key, onChange) => {
      const buttons = [...document.querySelectorAll(`#set-${key} button`)];
      this.choiceGroups[key] = buttons;
      for (const button of buttons) {
        button.addEventListener('click', () => {
          if (key === 'difficulty' && !this.#canChangeDifficulty) return;
          save(key, button.dataset.value);
          this.#refreshChoices();
          onChange();
        });
      }
    };
    choice('difficulty', () => {
      if (this.state === 'menu') {
        this.#applyDifficulty(); // la partida aún no ha empezado
        this.#setState('menu'); // récord de la nueva dificultad
      }
    });
    choice('shadows', () => this.#applyShadows());
    this.difficultyNote = document.getElementById('set-difficulty-note');

    this.#refreshChoices();
    this.sfx.setVolume(this.settings.volume);
    this.#applyFov();
    this.#applyShadows();
  }

  /** Marca la opción elegida en cada selector y bloquea la dificultad durante la partida. */
  #refreshChoices() {
    if (!this.choiceGroups) return;
    for (const [key, buttons] of Object.entries(this.choiceGroups)) {
      for (const button of buttons) {
        button.setAttribute('aria-checked', String(button.dataset.value === this.settings[key]));
      }
    }
    const locked = !this.#canChangeDifficulty;
    for (const button of this.choiceGroups.difficulty) button.disabled = locked;
    this.difficultyNote.hidden = !locked;
  }

  get #canChangeDifficulty() {
    return this.state === 'menu' || this.state === 'gameover';
  }

  get #difficulty() {
    return DIFFICULTY.levels[this.settings.difficulty];
  }

  /** Clave de la dificultad de la partida en curso (para el récord). */
  get #difficultyKey() {
    return DIFFICULTY.order.find((k) => DIFFICULTY.levels[k] === this.diff);
  }

  /** Fija la dificultad de la partida que empieza (oleadas, puntos y lo que va por partida). */
  #applyDifficulty() {
    this.diff = this.#difficulty;
    this.spawner.difficulty = this.diff;
    this.score.difficultyMul = this.diff.score;
  }

  #applyFov() {
    this.weapon.setBaseFov(this.settings.fov);
    this.#applySensitivity();
  }

  /**
   * Calidad de sombras. Activarlas o quitarlas obliga a recompilar los materiales;
   * cambiar la resolución, a rehacer el mapa de sombras del sol.
   */
  #applyShadows() {
    const quality = SHADOW_QUALITY[this.settings.shadows];
    const { shadowMap } = this.renderer;
    const needsRecompile = shadowMap.enabled !== Boolean(quality);
    shadowMap.enabled = Boolean(quality);
    if (quality) {
      const { shadow } = this.level.sun;
      shadow.radius = quality.radius;
      if (shadow.mapSize.x !== quality.mapSize) {
        shadow.mapSize.set(quality.mapSize, quality.mapSize);
        shadow.map?.dispose();
        shadow.map = null;
      }
    }
    if (needsRecompile) {
      this.scene.traverse((o) => {
        if (!o.material) return;
        for (const m of [o.material].flat()) m.needsUpdate = true;
      });
    }
  }

  /** Con zoom el ratón se frena en proporción al campo de visión, para apuntar con precisión. */
  #applySensitivity() {
    this.player.controls.pointerSpeed = this.settings.sensitivity * (this.camera.fov / this.weapon.baseFov);
  }

  /** Prepara una partida nueva y deja el juego en el menú. */
  reset() {
    for (const m of this.monsters) m.dispose();
    this.monsters = [];
    this.barrels.reset();
    this.explosions.reset();
    this.#refreshWorld(true);

    this.#applyDifficulty();
    this.player.reset();
    this.weapon.reset();
    this.spawner.reset();
    this.score.reset();
    this.particles.reset();
    this.projectiles.reset();
    this.pickups.reset();

    this.hud.setScore(0);
    this.#updateWeaponHud();
    this.hud.setWave(0);
    this.hud.setHealth(this.player.health);
    this.hud.setStreak(0, 1, 0);
    this.hud.setBoss(null);
    this.hud.hideBanner();
    this.overlayHint.textContent = '';
    this.#setState('menu');
  }

  /** Textos y botones del overlay según el estado. */
  #showOverlay({ title = '', info = '', play, menu = false }) {
    const isTitle = this.state === 'menu';
    this.overlay.classList.toggle('title', isTitle);
    document.getElementById('title-block').hidden = !isTitle;
    this.overlayTitle.textContent = title;
    this.overlayInfo.textContent = info;
    this.playButton.textContent = play;
    this.menuButton.hidden = !menu;
    this.#refreshChoices();
  }

  #setState(state) {
    this.state = state;
    const playing = state === 'playing';
    this.input.setEnabled(playing);
    this.overlay.hidden = playing;
    this.hud.setCrosshairVisible(playing);
    this.hud.setVisible(state !== 'menu');
    if (!playing) this.hud.hideScope();

    const fmt = (n) => n.toLocaleString('es-ES');
    if (state === 'menu') {
      const best = loadBest(this.storage, this.settings.difficulty);
      this.#showOverlay({
        info: `Dificultad: ${this.#difficulty.name}` + (best > 0 ? ` · Récord: ${fmt(best)}` : ''),
        play: 'Jugar',
      });
    } else if (state === 'paused') {
      this.#showOverlay({
        title: 'Pausa',
        info: `Puntos: ${fmt(this.score.points)} · Oleada: ${this.spawner.wave} · ${this.diff.name}`,
        play: 'Continuar',
        menu: true,
      });
    }

    if (playing) this.timer.update(); // descarta el tiempo pasado fuera del juego
  }

  #gameOver() {
    const { best, isNew } = saveBest(this.storage, this.score.points, this.#difficultyKey);
    const fmt = (n) => n.toLocaleString('es-ES');

    this.state = 'gameover';
    this.sfx.gameOver();
    this.#showOverlay({
      title: 'Game Over',
      info:
        `Puntos: ${fmt(this.score.points)} · Bajas: ${this.score.kills} · ` +
        `Mejor racha: ${this.score.bestStreak} · Oleada: ${this.spawner.wave} · ` +
        `${this.diff.name} · ` + (isNew ? '¡Nuevo récord!' : `Récord: ${fmt(best)}`),
      play: 'Jugar de nuevo',
      menu: true,
    });
    // El navegador no deja recapturar el ratón al instante: el botón espera un momento.
    this.overlayBlockedUntil = performance.now() + GAME_OVER_CLICK_DELAY;
    this.playButton.disabled = true;
    setTimeout(() => (this.playButton.disabled = false), GAME_OVER_CLICK_DELAY);
    this.hud.hideBanner();

    this.input.setEnabled(false);
    this.hud.setCrosshairVisible(false);
    this.hud.hideScope();
    this.overlay.hidden = false;
    this.player.controls.unlock();
  }

  start() {
    this.renderer.setAnimationLoop(() => this.#tick());
  }

  #tick() {
    this.timer.update();
    const rawDelta = this.timer.getDelta();
    const delta = Math.min(rawDelta, LOOP.maxDelta);
    if (this.state === 'playing') this.#update(delta);
    if (this.debug) this.#updateFps(rawDelta);

    this.level.update(this.camera);
    this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.state !== 'gameover') {
      this.renderer.clearDepth();
      this.renderer.render(this.weapon.viewScene, this.weapon.viewCamera);
    }
  }

  #update(delta) {
    const { player, level } = this;

    player.update(delta, this.colliders);
    const playerPos = { x: this.camera.position.x, z: this.camera.position.z };

    if (this.input.wasPressed('KeyM')) this.hud.setMuted(this.sfx.toggleMute());

    // Disparo.
    this.killedThisFrame = false;
    const motion = { speed: player.moveSpeed, onGround: player.onGround };
    this.#handleShot(this.weapon.update(delta, this.shootables, motion));
    this.#applySensitivity();
    this.#updateWeaponHud();

    // Oleadas.
    this.#handleWaves(delta, playerPos);

    // Monstruos: movimiento y ataques. Los daños se acumulan y se aplican al final.
    this.pendingHurt = { damage: 0, knockX: 0, knockZ: 0, knock: 0 };
    let budget = NAV.budgetPerFrame;
    const chest = { x: playerPos.x, y: this.camera.position.y - 0.5, z: playerPos.z };
    const ctx = {
      player: playerPos,
      playerY: this.camera.position.y,
      playerFeet: player.feet,
      colliders: this.colliders,
      nav: this.nav,
      requestPath: () => {
        if (budget <= 0) return false;
        budget--;
        this.pathSearches++;
        return true;
      },
      hasLineOfSight: (from) => hasLineOfSight3(from, chest, level.colliders),
      melee: (monster, damage, knockback) => {
        this.pendingHurt.damage += damage * this.diff.damage;
        if (knockback > 0) {
          this.pendingHurt.knockX += playerPos.x - monster.pos.x;
          this.pendingHurt.knockZ += playerPos.z - monster.pos.z;
          this.pendingHurt.knock = Math.max(this.pendingHurt.knock, knockback);
        }
      },
      shoot: (origin, dir, ranged) => {
        this.projectiles.spawn(origin, dir, ranged);
        this.sfx.spit();
      },
    };
    for (const m of this.monsters) m.update(delta, ctx);
    this.#separate(playerPos);

    // Barriles que estallan (por disparos de este frame o en cadena).
    for (const b of this.barrels.update(delta)) this.#explode(b);
    this.explosions.update(delta);
    this.#refreshWorld();

    // Retirar los que terminaron su animación de muerte.
    const dead = this.monsters.filter((m) => m.state === 'dead');
    if (dead.length) {
      for (const m of dead) m.dispose();
      this.monsters = this.monsters.filter((m) => m.state !== 'dead');
      this.#refreshShootables();
    }

    // Proyectiles.
    const { hits, splashes } = this.projectiles.update(delta, playerPos, this.camera.position.y, this.colliders);
    for (const h of hits) this.pendingHurt.damage += h.damage * this.diff.damage;
    for (const p of splashes) {
      this.particles.burst(p, { count: 10, color: 0x9dff4a, speed: 2, spread: 1, life: 0.5 });
    }
    if (hits.length) this.sfx.acidSplash();

    // Objetos.
    for (const kind of this.pickups.update(delta, playerPos, player.feet)) this.#collect(kind);

    // Racha, efectos y HUD continuo.
    this.score.update(delta);
    this.hud.setStreak(this.score.streak, this.score.multiplier, this.score.streakFraction);
    this.#updateBossHud();
    this.particles.update(delta, (x, z, y) => groundHeight(x, z, y, this.colliders, 0));
    this.#drawRadar(playerPos);

    this.#applyHurt();
  }

  #handleWaves(delta, playerPos) {
    const alive = this.monsters.filter((m) => m.isAlive).length;
    const events = this.spawner.update(delta, playerPos, alive);
    if (events.waveStarted) {
      this.hud.setWave(events.waveStarted);
      this.#respawnBarrels(playerPos);
      if (events.bossWave) {
        this.hud.showBanner(`Oleada ${events.waveStarted} — ¡Jefe!`, 2.5);
        this.sfx.bossRoar();
      } else {
        this.hud.showBanner(`Oleada ${events.waveStarted}`);
        this.sfx.waveStart();
      }
    }
    if (events.waveCompleted) {
      const bonus = this.score.addWaveBonus(events.waveCompleted);
      this.hud.setScore(this.score.points);
      this.hud.showBanner(`¡Oleada superada! +${bonus}`, 2.5);
      this.sfx.waveClear();
    }
    if (events.spawns.length) {
      for (const s of events.spawns) {
        const spawn = { ...s, rangedIntervalMul: this.diff.rangedInterval };
        this.monsters.push(new Monster(this.scene, spawn, (m) => this.#onMonsterKilled(m)));
      }
      this.#refreshShootables();
    }
  }

  #applyHurt() {
    const hurt = this.pendingHurt;
    if (hurt.damage <= 0) return;
    const { player } = this;
    player.takeDamage(Math.max(1, Math.round(hurt.damage))); // la dificultad deja decimales
    if (hurt.knock > 0) player.applyKnockback(hurt.knockX, hurt.knockZ, hurt.knock);
    this.score.breakStreak(); // recibir daño corta la racha
    this.hud.setHealth(player.health);
    this.hud.flashDamage();
    this.sfx.hurt();
    if (player.isDead) this.#gameOver();
  }

  #handleShot(shot) {
    if (shot.switched) this.sfx.weaponSwitch();
    if (shot.fired) this.sfx.shoot(shot.sound);
    if (shot.empty) this.sfx.empty();
    if (shot.reloadStarted) this.sfx.reload(this.weapon.def.reload);

    // Con perdigones hay muchos impactos: menos partículas por cada uno.
    const perHit = shot.worldHits.length + shot.targetHits.length > 2 ? 0.4 : 1;
    for (const { point, normal } of shot.worldHits) {
      this.particles.burst(point, {
        normal, count: Math.ceil(8 * perHit), color: 0xb8b0a0, speed: 2.5, spread: 0.8, life: 0.5,
      });
    }
    for (const { point, normal, head } of shot.targetHits) {
      this.particles.burst(point, {
        normal, count: Math.ceil((head ? 16 : 10) * perHit), color: 0x9b4fd0, speed: 2.5, spread: 1, life: 0.5,
      });
    }

    if (shot.targetHits.length) {
      const head = shot.targetHits.some((h) => h.head);
      this.hud.showHitMarker(head ? 'head' : this.killedThisFrame ? 'kill' : 'body');
      if (this.killedThisFrame) this.sfx.kill();
      if (head) this.sfx.headshot();
      else if (!this.killedThisFrame) this.sfx.hit();
    }
  }

  #updateWeaponHud() {
    const { weapon, hud } = this;
    const { ammo, unlimitedTimer } = weapon;
    hud.setWeapons(weapon.slots.map((s) => s.def.name), weapon.index);
    hud.setAmmo(ammo.rounds, ammo.size, ammo.reloading, unlimitedTimer);

    // Anillo de dispersión: tamaño en píxeles del cono de disparo en pantalla.
    const spread = weapon.currentSpread;
    const halfFov = (this.camera.fov / 2) * DEG;
    const ringPx = spread > 0 ? (Math.tan(spread) / Math.tan(halfFov)) * window.innerHeight : 0;
    hud.setCrosshair({
      ringPx,
      dim: ammo.reloading || weapon.switching,
      scope: weapon.zoomed,
    });
  }

  #updateBossHud() {
    const boss = this.monsters.find((m) => m.type === 'boss' && m.isAlive);
    this.hud.setBoss(boss ? boss.health / boss.maxHealth : null, MONSTER_TYPES.boss.name);
  }

  #onMonsterKilled(monster) {
    const prevMultiplier = this.score.multiplier;
    const base = monster.def.score * (monster.lastHitHead ? WEAPON.headshotKillBonus : 1);
    this.score.addKill(base);
    if (this.score.multiplier > prevMultiplier) {
      this.sfx.streakUp();
      this.hud.showPickup(`¡Racha ×${this.score.multiplier.toLocaleString('es-ES')}!`);
    }
    this.hud.setScore(this.score.points);
    this.killedThisFrame = true;

    const s = monster.def.scale;
    this.particles.burst(
      { x: monster.pos.x, y: monster.y + 0.9 * s, z: monster.pos.z },
      { count: Math.round(40 * Math.min(s, 2)), color: monster.color, speed: 4 * Math.sqrt(s), spread: 1.2, life: 0.9 },
    );
    this.#dropLoot(monster);
  }

  #dropLoot(monster) {
    const { x, z } = monster.pos;
    const { y } = monster;
    if (monster.type === 'boss') {
      this.pickups.spawn('medkit', x - 0.8, z, y);
      this.pickups.spawn('ammo', x + 0.8, z, y);
      return;
    }
    const r = Math.random();
    const medkit = PICKUPS.medkitChance * this.diff.loot;
    const ammo = PICKUPS.ammoChance * this.diff.loot;
    if (r < medkit) this.pickups.spawn('medkit', x, z, y);
    else if (r < medkit + ammo) this.pickups.spawn('ammo', x, z, y);
  }

  #collect(kind) {
    if (kind === 'medkit') {
      const healed = this.player.heal(PICKUPS.medkitHeal);
      this.hud.setHealth(this.player.health);
      this.hud.showPickup(healed > 0 ? `+${healed} de vida` : 'Vida al máximo');
      this.sfx.pickup();
    } else if (kind === 'ammo') {
      this.weapon.grantUnlimitedAmmo(PICKUPS.unlimitedAmmoTime);
      this.hud.showPickup(`¡Munición ilimitada ${PICKUPS.unlimitedAmmoTime} s!`);
      this.sfx.powerup();
    }
  }

  #drawRadar(playerPos) {
    this.camera.getWorldDirection(this._forward);
    const len = Math.hypot(this._forward.x, this._forward.z) || 1;
    const forward = { x: this._forward.x / len, z: this._forward.z / len };
    const monsters = this.monsters
      .filter((m) => m.isAlive)
      .map((m) => ({ x: m.pos.x, z: m.pos.z, ...RADAR_STYLE[m.type] }));
    this.radar.draw(playerPos, forward, monsters, this.level.colliders);
  }

  #updateFps(rawDelta) {
    this.fpsFrames++;
    this.fpsTime += rawDelta;
    if (this.fpsTime >= 0.5) {
      const info = this.renderer.info.render;
      this.fpsEl.textContent =
        `${Math.round(this.fpsFrames / this.fpsTime)} FPS · ${info.calls} draw calls · ` +
        `${this.monsters.length} monstruos · ${this.projectiles.list.length} proyectiles · ` +
        `${Math.round(this.pathSearches / this.fpsTime)} rutas/s`;
      this.pathSearches = 0;
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  }

  /**
   * Evita que los monstruos se amontonen o se metan dentro del jugador.
   * Entre monstruos, el más grande empuja más (reparto según el área).
   */
  #separate(playerPos) {
    const chasing = this.monsters.filter((m) => m.state === 'chasing');
    for (let i = 0; i < chasing.length; i++) {
      for (let j = i + 1; j < chasing.length; j++) {
        const a = chasing[i];
        const b = chasing[j];
        if (!overlapY(a.y, a.top, b.y, b.top)) continue; // uno encima de una plataforma
        const ma = a.radius * a.radius;
        const mb = b.radius * b.radius;
        separateCircles(a.pos, a.radius, b.pos, b.radius, mb / (ma + mb));
      }
    }

    // El jugador no atraviesa monstruos: se le empuja a él, no al monstruo.
    const feet = this.player.feet;
    let pushed = false;
    for (const m of chasing) {
      if (!overlapY(feet, feet + PLAYER.height, m.y, m.top)) continue;
      if (separateCircles(playerPos, PLAYER.radius, m.pos, m.radius, 1)) pushed = true;
    }
    if (pushed) {
      const fixed = moveCircle(playerPos, 0, 0, PLAYER.radius, this.colliders, feet);
      playerPos.x = this.camera.position.x = fixed.x;
      playerPos.z = this.camera.position.z = fixed.z;
    }

    // Que la separación no deje a ningún monstruo dentro de una pared.
    for (const m of chasing) {
      const fixed = moveCircle(m.pos, 0, 0, m.radius, this.colliders, m.y);
      m.pos.x = fixed.x;
      m.pos.z = fixed.z;
      m.syncPosition();
    }
  }

  #refreshShootables() {
    this.shootables = [...this.level.meshes, ...this.barrels.meshes, ...this.monsters.map((m) => m.root)];
  }

  /** Si cambiaron los barriles en pie, rehace las colisiones y los blancos. */
  #refreshWorld(force = false) {
    if (!this.barrels.consumeChanged() && !force) return;
    this.colliders = [...this.level.colliders, ...this.barrels.colliders];
    this.#refreshShootables();
  }

  /** Al empezar oleada vuelven los barriles, salvo donde haya alguien encima. */
  #respawnBarrels(playerPos) {
    const near = (b, x, z, r) => Math.hypot(b.x - x, b.z - z) < r + BARREL.respawnClearance;
    this.barrels.respawn(
      (b) => near(b, playerPos.x, playerPos.z, PLAYER.radius) ||
        this.monsters.some((m) => m.isAlive && near(b, m.pos.x, m.pos.z, m.radius)),
    );
    this.#refreshWorld();
  }

  /**
   * Explosión de un barril: daño con caída lineal a monstruos y al jugador (si no hay
   * pared en medio), empuje, barriles vecinos en cadena, efectos y sonido.
   */
  #explode(barrel) {
    const center = this.barrels.center(barrel);
    const R = BARREL.blastRadius;
    const walls = this.level.colliders;
    const reaches = (target) => hasLineOfSight3(center, target, walls);

    this.explosions.spawn(center);
    this.sfx.explosion();
    this.particles.burst(center, { count: 50, color: 0xffa030, speed: 7, spread: 1.2, life: 0.7 });
    this.particles.burst(center, { count: 25, color: 0xffe070, speed: 10, spread: 1.5, life: 1 });
    this.particles.burst(center, { count: 30, color: 0x3a3430, speed: 2.5, spread: 1.5, life: 1.4 });

    for (const m of this.monsters) {
      if (!m.isAlive) continue;
      const target = { x: m.pos.x, y: m.y + 0.75 * m.def.scale, z: m.pos.z };
      const damage = blastDamage(BARREL.monsterDamage, blastDistance(center, target, m.radius), R);
      if (damage > 0 && reaches(target)) m.takeDamage(damage);
    }

    const pos = this.camera.position;
    const chest = { x: pos.x, y: this.player.feet + 0.9, z: pos.z };
    const dist = blastDistance(center, chest, PLAYER.radius);
    const damage = blastDamage(BARREL.playerDamage, dist, R);
    if (damage > 0 && reaches(chest)) {
      const hurt = this.pendingHurt;
      hurt.damage += damage;
      hurt.knockX += pos.x - center.x;
      hurt.knockZ += pos.z - center.z;
      hurt.knock = Math.max(hurt.knock, BARREL.knockback * (1 - dist / R));
    }

    // En cadena: los barriles cercanos estallan poco después.
    for (const other of this.barrels.list) {
      if (other.state !== 'idle') continue;
      const c = this.barrels.center(other);
      if (blastDistance(center, c) < R * 0.75 && reaches(c)) {
        this.barrels.ignite(other, BARREL.chainDelay + Math.random() * 0.1);
      }
    }
  }
}
