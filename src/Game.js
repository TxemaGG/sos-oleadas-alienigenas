import * as THREE from 'three';
import { LOOP } from './config.js';
import { Level } from './world/Level.js';
import { Player } from './player/Player.js';
import { Weapon } from './player/Weapon.js';
import { Targets } from './world/Targets.js';
import { Input } from './systems/input.js';

// Estados: 'menu' (antes de la primera partida), 'playing', 'paused'.
export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = 'menu';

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
    this.targets = new Targets(this.scene);
    this.shootables = [...this.level.meshes, ...this.targets.objects];
    this.hitMarkerTimeout = null;

    this.overlay = document.getElementById('overlay');
    this.overlayTitle = document.getElementById('overlay-title');
    this.crosshair = document.getElementById('crosshair');

    this.clock = new THREE.Clock();
    this.#bindEvents();
  }

  #bindEvents() {
    window.addEventListener('resize', () => {
      const aspect = window.innerWidth / window.innerHeight;
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
      this.weapon.onResize(aspect);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.overlay.addEventListener('click', () => this.player.controls.lock());

    const { controls } = this.player;
    controls.addEventListener('lock', () => this.#setState('playing'));
    controls.addEventListener('unlock', () => this.#setState('paused'));
  }

  #setState(state) {
    this.state = state;
    const playing = state === 'playing';
    this.input.setEnabled(playing);
    this.overlay.hidden = playing;
    this.crosshair.hidden = !playing;
    if (state === 'paused') this.overlayTitle.textContent = 'Pausa — haz clic para continuar';
    if (playing) this.clock.getDelta(); // descarta el tiempo pasado en pausa
  }

  start() {
    this.renderer.setAnimationLoop(() => this.#tick());
  }

  #tick() {
    const delta = Math.min(this.clock.getDelta(), LOOP.maxDelta);
    if (this.state === 'playing') {
      this.player.update(delta, this.level.colliders);
      const shot = this.weapon.update(delta, this.shootables);
      if (shot.hitHandled) this.#showHitMarker();
    }
    this.targets.update(delta);

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.weapon.viewScene, this.weapon.viewCamera);
  }

  #showHitMarker() {
    this.crosshair.classList.add('hit');
    clearTimeout(this.hitMarkerTimeout);
    this.hitMarkerTimeout = setTimeout(() => this.crosshair.classList.remove('hit'), 120);
  }
}
