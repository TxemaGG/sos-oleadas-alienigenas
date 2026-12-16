import * as THREE from 'three';
import { LOOP, MONSTER, PLAYER, SETTINGS, WEAPON } from './config.js';
import { Level } from './world/Level.js';
import { Particles } from './world/Particles.js';
import { Player } from './player/Player.js';
import { Weapon } from './player/Weapon.js';
import { Monster } from './enemies/Monster.js';
import { Spawner } from './enemies/Spawner.js';
import { Input } from './systems/input.js';
import { Sfx } from './systems/audio.js';
import { moveCircle, separateCircles } from './systems/collision.js';
import { Score, loadBest, saveBest } from './systems/score.js';
import { loadSettings, saveSettings } from './systems/settings.js';
import { Hud } from './ui/Hud.js';
import { Radar } from './ui/Radar.js';

// Tras un game over el navegador no deja recapturar el ratón al instante.
const GAME_OVER_CLICK_DELAY = 1200; // ms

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
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false; // dos pasadas: mundo y luego el arma encima
    this.renderer.info.autoReset = false; // las estadísticas suman las dos pasadas

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8fa6bf);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 200);
    this.camera.rotation.order = 'YXZ';

    this.input = new Input();
    this.level = new Level(this.scene);
    this.player = new Player(this.camera, document.body, this.input);
    this.weapon = new Weapon(this.camera, this.scene, this.input);
    this.spawner = new Spawner();
    this.score = new Score();
    this.hud = new Hud();
    this.radar = new Radar(document.getElementById('radar'));
    this.particles = new Particles(this.scene);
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

    this.clock = new THREE.Clock();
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

    this.overlay.addEventListener('click', (e) => {
      if (e.target.closest('.settings')) return; // tocar los ajustes no arranca el juego
      this.sfx.unlock(); // el audio solo puede arrancar tras un gesto del usuario
      if (performance.now() < this.overlayBlockedUntil) return;
      if (this.state === 'gameover') this.reset();
      this.overlayHint.textContent = '';
      this.player.controls.lock();
    });

    document.addEventListener('pointerlockerror', () => {
      this.overlayHint.textContent = 'No se pudo capturar el ratón: espera un segundo y vuelve a hacer clic.';
    });

    const { controls } = this.player;
    controls.addEventListener('lock', () => this.#setState('playing'));
    controls.addEventListener('unlock', () => {
      if (this.state === 'playing') this.#setState('paused');
    });
  }

  #bindSettings() {
    const bind = (key, format) => {
      const input = document.getElementById(`set-${key}`);
      const output = document.getElementById(`set-${key}-val`);
      input.min = SETTINGS[key].min;
      input.max = SETTINGS[key].max;
      input.value = this.settings[key];
      output.textContent = format(this.settings[key]);
      input.addEventListener('input', () => {
        this.settings = saveSettings(this.storage, { ...this.settings, [key]: Number(input.value) });
        output.textContent = format(this.settings[key]);
        this.#applySettings();
      });
    };
    bind('sensitivity', (v) => `${v.toFixed(2)}×`);
    bind('volume', (v) => `${Math.round(v * 100)} %`);
    this.#applySettings();
  }

  #applySettings() {
    this.player.controls.pointerSpeed = this.settings.sensitivity;
    this.sfx.setVolume(this.settings.volume);
  }

  /** Prepara una partida nueva y deja el juego en el menú. */
  reset() {
    for (const m of this.monsters) m.dispose();
    this.monsters = [];
    this.#refreshShootables();

    this.player.reset();
    this.weapon.reset();
    this.spawner.reset();
    this.score.reset();
    this.particles.reset();

    this.hud.setScore(0);
    this.hud.setAmmo(this.weapon.ammo.rounds, this.weapon.ammo.size, false);
    this.hud.setWave(0);
    this.hud.setHealth(this.player.health);
    this.hud.hideBanner();
    this.#setState('menu');
  }

  #setState(state) {
    this.state = state;
    const playing = state === 'playing';
    this.input.setEnabled(playing);
    this.overlay.hidden = playing;
    this.hud.setCrosshairVisible(playing);
    this.hud.setVisible(state !== 'menu');

    if (state === 'menu') {
      const best = loadBest(this.storage);
      this.overlayTitle.textContent = 'Haz clic para jugar';
      this.overlayInfo.textContent = best > 0 ? `Récord: ${best.toLocaleString('es-ES')}` : '';
    } else if (state === 'paused') {
      this.overlayTitle.textContent = 'Pausa — haz clic para continuar';
      this.overlayInfo.textContent = `Puntos: ${this.score.points.toLocaleString('es-ES')}`;
    }

    if (playing) this.clock.getDelta(); // descarta el tiempo pasado fuera del juego
  }

  #gameOver() {
    const { best, isNew } = saveBest(this.storage, this.score.points);
    const fmt = (n) => n.toLocaleString('es-ES');

    this.state = 'gameover';
    this.sfx.gameOver();
    this.overlayTitle.textContent = 'Game Over';
    this.overlayInfo.textContent =
      `Puntos: ${fmt(this.score.points)} · Bajas: ${this.score.kills} · Oleada: ${this.spawner.wave} · ` +
      (isNew ? '¡Nuevo récord!' : `Récord: ${fmt(best)}`);
    this.overlayHint.textContent = 'Haz clic para jugar de nuevo';
    this.overlayBlockedUntil = performance.now() + GAME_OVER_CLICK_DELAY;
    this.hud.hideBanner();

    this.input.setEnabled(false);
    this.hud.setCrosshairVisible(false);
    this.overlay.hidden = false;
    this.player.controls.unlock();
  }

  start() {
    this.renderer.setAnimationLoop(() => this.#tick());
  }

  #tick() {
    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, LOOP.maxDelta);
    if (this.state === 'playing') this.#update(delta);
    if (this.debug) this.#updateFps(rawDelta);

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

    player.update(delta, level.colliders);
    const playerPos = { x: this.camera.position.x, z: this.camera.position.z };

    if (this.input.wasPressed('KeyM')) this.hud.setMuted(this.sfx.toggleMute());

    // Disparo.
    this.killedThisFrame = false;
    this.#handleShot(this.weapon.update(delta, this.shootables));

    // Oleadas.
    const alive = this.monsters.filter((m) => m.isAlive).length;
    const events = this.spawner.update(delta, playerPos, alive);
    if (events.waveStarted) {
      this.hud.setWave(events.waveStarted);
      this.hud.showBanner(`Oleada ${events.waveStarted}`);
      this.sfx.waveStart();
    }
    if (events.waveCompleted) {
      const bonus = this.score.addWaveBonus(events.waveCompleted);
      this.hud.setScore(this.score.points);
      this.hud.showBanner(`¡Oleada superada! +${bonus}`, 2.5);
      this.sfx.waveClear();
    }
    if (events.spawns.length) {
      for (const s of events.spawns) {
        this.monsters.push(new Monster(this.scene, s, (m) => this.#onMonsterKilled(m)));
      }
      this.#refreshShootables();
    }

    // Monstruos: movimiento y ataques.
    let damage = 0;
    for (const m of this.monsters) damage += m.update(delta, playerPos, level.colliders);
    this.#separate(playerPos);

    // Retirar los que terminaron su animación de muerte.
    const dead = this.monsters.filter((m) => m.state === 'dead');
    if (dead.length) {
      for (const m of dead) m.dispose();
      this.monsters = this.monsters.filter((m) => m.state !== 'dead');
      this.#refreshShootables();
    }

    this.particles.update(delta);
    this.#drawRadar(playerPos);

    if (damage > 0) {
      player.takeDamage(damage);
      this.hud.setHealth(player.health);
      this.hud.flashDamage();
      this.sfx.hurt();
      if (player.isDead) this.#gameOver();
    }
  }

  #handleShot(shot) {
    const { ammo } = this.weapon;
    if (shot.fired) this.sfx.shoot();
    if (shot.empty) this.sfx.empty();
    if (shot.reloadStarted) this.sfx.reload(WEAPON.reloadTime);
    if (shot.fired || shot.reloadStarted || shot.reloaded) {
      this.hud.setAmmo(ammo.rounds, ammo.size, ammo.reloading);
    }

    if (shot.hitKind === 'world') {
      this.particles.burst(shot.hitPoint, {
        normal: shot.hitNormal, count: 8, color: 0xb8b0a0, speed: 2.5, spread: 0.8, life: 0.5,
      });
    } else if (shot.hitKind === 'handled') {
      this.particles.burst(shot.hitPoint, {
        normal: shot.hitNormal, count: 10, color: 0x9b4fd0, speed: 2.5, spread: 1, life: 0.5,
      });
      this.hud.showHitMarker(this.killedThisFrame);
      if (this.killedThisFrame) this.sfx.kill();
      else this.sfx.hit();
    }
  }

  #onMonsterKilled(monster) {
    this.score.addKill();
    this.hud.setScore(this.score.points);
    this.killedThisFrame = true;
    this.particles.burst(
      { x: monster.pos.x, y: 0.9, z: monster.pos.z },
      { count: 40, color: monster.bodyMat.color.getHex(), speed: 4, spread: 1.2, life: 0.9 },
    );
  }

  #drawRadar(playerPos) {
    this.camera.getWorldDirection(this._forward);
    const len = Math.hypot(this._forward.x, this._forward.z) || 1;
    const forward = { x: this._forward.x / len, z: this._forward.z / len };
    const monsters = this.monsters.filter((m) => m.isAlive).map((m) => m.pos);
    this.radar.draw(playerPos, forward, monsters, this.level.colliders);
  }

  #updateFps(rawDelta) {
    this.fpsFrames++;
    this.fpsTime += rawDelta;
    if (this.fpsTime >= 0.5) {
      const info = this.renderer.info.render;
      this.fpsEl.textContent =
        `${Math.round(this.fpsFrames / this.fpsTime)} FPS · ${info.calls} draw calls · ${this.monsters.length} monstruos`;
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  }

  /** Evita que los monstruos se amontonen entre sí o se metan dentro del jugador. */
  #separate(playerPos) {
    const chasing = this.monsters.filter((m) => m.state === 'chasing');
    for (let i = 0; i < chasing.length; i++) {
      for (let j = i + 1; j < chasing.length; j++) {
        separateCircles(chasing[i].pos, MONSTER.radius, chasing[j].pos, MONSTER.radius);
      }
    }

    // El jugador no atraviesa monstruos: se le empuja a él, no al monstruo.
    let pushed = false;
    for (const m of chasing) {
      if (separateCircles(playerPos, PLAYER.radius, m.pos, MONSTER.radius, 1)) pushed = true;
    }
    if (pushed) {
      const fixed = moveCircle(playerPos, 0, 0, PLAYER.radius, this.level.colliders);
      this.camera.position.x = fixed.x;
      this.camera.position.z = fixed.z;
    }

    // Que la separación no deje a ningún monstruo dentro de una pared.
    for (const m of chasing) {
      const fixed = moveCircle(m.pos, 0, 0, MONSTER.radius, this.level.colliders);
      m.pos.x = fixed.x;
      m.pos.z = fixed.z;
      m.syncPosition();
    }
  }

  #refreshShootables() {
    this.shootables = [...this.level.meshes, ...this.monsters.map((m) => m.root)];
  }
}
