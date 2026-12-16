import * as THREE from 'three';
import { LOOP, MONSTER, PLAYER } from './config.js';
import { Level } from './world/Level.js';
import { Player } from './player/Player.js';
import { Weapon } from './player/Weapon.js';
import { Monster } from './enemies/Monster.js';
import { Spawner } from './enemies/Spawner.js';
import { Input } from './systems/input.js';
import { moveCircle, separateCircles } from './systems/collision.js';
import { Score, loadBest, saveBest } from './systems/score.js';
import { Hud } from './ui/Hud.js';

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
    this.monsters = [];
    this.shootables = [];
    this.killedThisFrame = false;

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

    this.overlay.addEventListener('click', () => {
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

  /** Prepara una partida nueva y deja el juego en el menú. */
  reset() {
    for (const m of this.monsters) m.dispose();
    this.monsters = [];
    this.#refreshShootables();

    this.player.reset();
    this.weapon.reset();
    this.spawner.reset();
    this.score.reset();

    this.hud.setScore(0);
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
    const delta = Math.min(this.clock.getDelta(), LOOP.maxDelta);
    if (this.state === 'playing') this.#update(delta);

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

    // Disparo.
    this.killedThisFrame = false;
    const shot = this.weapon.update(delta, this.shootables);
    if (shot.hitHandled) this.hud.showHitMarker(this.killedThisFrame);

    // Oleadas.
    const alive = this.monsters.filter((m) => m.isAlive).length;
    const events = this.spawner.update(delta, playerPos, alive);
    if (events.waveStarted) {
      this.hud.setWave(events.waveStarted);
      this.hud.showBanner(`Oleada ${events.waveStarted}`);
    }
    if (events.waveCompleted) {
      const bonus = this.score.addWaveBonus(events.waveCompleted);
      this.hud.setScore(this.score.points);
      this.hud.showBanner(`¡Oleada superada! +${bonus}`, 2.5);
    }
    if (events.spawns.length) {
      for (const s of events.spawns) {
        this.monsters.push(new Monster(this.scene, s, () => this.#onMonsterKilled()));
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

    if (damage > 0) {
      player.takeDamage(damage);
      this.hud.setHealth(player.health);
      this.hud.flashDamage();
      if (player.isDead) this.#gameOver();
    }
  }

  #onMonsterKilled() {
    this.score.addKill();
    this.hud.setScore(this.score.points);
    this.killedThisFrame = true;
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
