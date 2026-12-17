import * as THREE from 'three';
import { WEAPON, WEAPONS, WEAPON_ORDER } from '../config.js';
import { Cooldown } from '../systems/cooldown.js';
import { Ammo } from './ammo.js';
import { collectHits, cycleIndex, spreadDirection } from './hitscan.js';
import { VIEW_MODELS, makeMuzzleFlash } from './viewModels.js';

/** Busca hacia arriba en la jerarquía una función `key` de userData (onHit, onImpact). */
function findUserHandler(object, key) {
  for (let o = object; o; o = o.parent) {
    if (typeof o.userData[key] === 'function') return o.userData[key];
  }
  return null;
}

// onHit: objetivos que la bala puede atravesar (monstruos).
const findHitHandler = (object) => findUserHandler(object, 'onHit');

const SWITCH_KEYS = WEAPON_ORDER.map((_, i) => `Digit${i + 1}`);

/**
 * Arsenal de armas de disparo instantáneo (hitscan). Cada arma tiene su cargador y cadencia.
 * Los modelos viven en una escena aparte (viewScene) que se dibuja encima de la principal,
 * así nunca se meten dentro de las paredes.
 */
export class Weapon {
  constructor(camera, scene, input) {
    this.camera = camera;
    this.scene = scene;
    this.input = input;

    this.baseFov = WEAPON.baseFov; // campo de visión sin zoom (ajuste del jugador)
    this.raycaster = new THREE.Raycaster();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._dir = new THREE.Vector3();

    this.#buildViewScene();
    this.slots = WEAPON_ORDER.map((id) => {
      const def = WEAPONS[id];
      const { group, muzzle } = VIEW_MODELS[id]();
      group.visible = false;
      this.gunRoot.add(group);
      return {
        id,
        def,
        group,
        muzzle,
        ammo: new Ammo(def.magazine, def.reload),
        cooldown: new Cooldown(def.interval),
      };
    });
    this.#buildEffects();
    this.reset();
  }

  #buildViewScene() {
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 10);
    // Luz cálida a juego con el atardecer.
    this.viewScene.add(new THREE.HemisphereLight(0xffd8c0, 0x40303a, 1.2));
    const key = new THREE.DirectionalLight(0xffc896, 1.5);
    key.position.set(1, 2, 1);
    this.viewScene.add(key);

    this.gunBase = new THREE.Vector3(0.2, -0.2, -0.45);
    this.gunRoot = new THREE.Group(); // se mueve con retroceso, balanceo, recarga y cambio
    this.viewScene.add(this.gunRoot);

    this.flash = makeMuzzleFlash();
    this.gunRoot.add(this.flash);
  }

  #buildEffects() {
    // Luz del fogonazo en el mundo: siempre presente (intensidad 0) para no recompilar shaders.
    this.flashLight = new THREE.PointLight(0xffc870, 0, 8, 2);
    this.scene.add(this.flashLight);

    this.decalGeometry = new THREE.CircleGeometry(0.06, 10);
    this.decalMaterial = new THREE.MeshBasicMaterial({
      color: 0x111111,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.decals = [];
    this.decalIndex = 0;
  }

  get current() {
    return this.slots[this.index];
  }

  get def() {
    return this.current.def;
  }

  get ammo() {
    return this.current.ammo;
  }

  get switching() {
    return this.switchTimer > 0;
  }

  /** 0 = sin zoom, 1 = zoom completo. */
  get zoomed() {
    return this.zoom > 0.9;
  }

  /** Dispersión actual en radianes (para el retículo). */
  get currentSpread() {
    const { spread, hipSpread = 0 } = this.def;
    return spread + hipSpread * (1 - this.zoom);
  }

  /** Deja el arsenal como al empezar una partida y borra las marcas de impacto. */
  reset() {
    for (const slot of this.slots) {
      slot.ammo.reset();
      slot.cooldown.reset();
    }
    this.index = 0;
    this.previousIndex = 1;
    this.switchTimer = 0;
    this.unlimitedTimer = 0;
    this.recoil = 0;
    this.flashTimer = 0;
    this.zoom = 0;
    this.bobPhase = 0;
    this.bobAmount = 0;
    this.needsRelease = false;
    this.#showModel();
    this.#applyFov();
    this.flash.visible = false;
    this.flashLight.intensity = 0;
    for (const decal of this.decals) this.scene.remove(decal);
    this.decals = [];
    this.decalIndex = 0;
  }

  /** Cargadores llenos al instante y sin gastar balas durante `seconds` (todas las armas). */
  grantUnlimitedAmmo(seconds) {
    for (const slot of this.slots) slot.ammo.reset();
    this.unlimitedTimer = seconds;
  }

  /** Cambia el campo de visión sin zoom (el zoom del fusil de precisión no cambia). */
  setBaseFov(fov) {
    this.baseFov = fov;
    this.#applyFov();
  }

  onResize(aspect) {
    this.viewCamera.aspect = aspect;
    this.viewCamera.updateProjectionMatrix();
  }

  /** Cambia al arma i. Devuelve true si cambió. */
  switchTo(i) {
    if (i === this.index || i < 0 || i >= this.slots.length) return false;
    this.current.ammo.cancelReload();
    this.previousIndex = this.index;
    this.index = i;
    this.switchTimer = WEAPON.switchTime;
    this.needsRelease = false;
    this.#showModel();
    return true;
  }

  #showModel() {
    this.slots.forEach((slot, i) => (slot.group.visible = i === this.index));
    this.flash.position.copy(this.current.muzzle);
  }

  #applyFov() {
    const target = this.def.zoomFov ?? this.baseFov;
    const fov = this.baseFov + (target - this.baseFov) * this.zoom;
    if (Math.abs(this.camera.fov - fov) > 1e-3) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  #handleSwitchInput() {
    const { input } = this;
    let target = null;
    SWITCH_KEYS.forEach((code, i) => {
      if (input.wasPressed(code)) target = i;
    });
    if (input.wasPressed('KeyQ')) target = this.previousIndex;
    const wheel = input.consumeWheel();
    if (wheel !== 0) target = cycleIndex(this.index, wheel, this.slots.length);
    return target !== null && this.switchTo(target);
  }

  /**
   * Avanza el arma un frame. shootables: objetos contra los que se lanza el rayo.
   * motion: { speed, onGround } del jugador para el balanceo.
   * Devuelve lo ocurrido para que el juego reproduzca sonidos, partículas y HUD.
   */
  update(delta, shootables, motion = { speed: 0, onGround: true }) {
    const result = {
      fired: false,
      sound: null,
      empty: false,
      reloadStarted: false,
      reloaded: false,
      switched: this.#handleSwitchInput(),
      worldHits: [], // [{ point, normal }]
      targetHits: [], // [{ point, normal, head }]
    };

    for (const slot of this.slots) slot.cooldown.update(delta);
    this.switchTimer = Math.max(0, this.switchTimer - delta);
    this.unlimitedTimer = Math.max(0, this.unlimitedTimer - delta);
    const unlimited = this.unlimitedTimer > 0;
    const { ammo, cooldown } = this.current;
    const def = this.def;

    if (ammo.update(delta)) result.reloaded = true;
    if (!unlimited && this.input.wasPressed('KeyR') && ammo.startReload()) result.reloadStarted = true;

    // Zoom (solo armas con mira, sin recargar ni cambiar).
    const wantZoom = def.zoomFov && this.input.rightDown && !ammo.reloading && !this.switching;
    const zoomStep = WEAPON.zoomSpeed * delta;
    this.zoom = wantZoom ? Math.min(1, this.zoom + zoomStep) : Math.max(0, this.zoom - zoomStep);
    this.#applyFov();

    // Gatillo: las armas no automáticas exigen soltar entre disparo y disparo.
    if (!this.input.mouseDown) this.needsRelease = false;
    const triggerReady = this.input.mouseDown && !(this.needsRelease && !def.auto);
    if (triggerReady && !this.switching && !ammo.reloading && cooldown.tryTrigger()) {
      if (unlimited || ammo.consume()) {
        this.#fire(shootables, result);
        this.needsRelease = true;
      } else {
        // Cargador vacío: clic en seco y recarga automática.
        result.empty = true;
        if (ammo.startReload()) result.reloadStarted = true;
      }
    }

    this.#animate(delta, motion);
    return result;
  }

  #animate(delta, motion) {
    const { ammo } = this.current;

    // Retroceso.
    this.recoil *= Math.exp(-WEAPON.recoilRecovery * delta);

    // Balanceo al andar: la amplitud sigue a la velocidad con suavidad.
    const { bob } = WEAPON;
    const moving = motion.onGround && motion.speed > 0;
    const targetAmp = moving ? (motion.speed > 6 ? bob.runAmp : bob.walkAmp) : 0;
    this.bobAmount += (targetAmp - this.bobAmount) * Math.min(1, delta * 10);
    if (moving) this.bobPhase += (delta * motion.speed * Math.PI) / bob.stride; // medio ciclo por paso
    const bobX = Math.sin(this.bobPhase) * this.bobAmount;
    const bobY = -Math.abs(Math.cos(this.bobPhase)) * this.bobAmount;

    // Recarga y cambio de arma: el arma baja.
    const dip = Math.sin(ammo.reloadProgress * Math.PI);
    const switchDip = this.switchTimer / WEAPON.switchTime;

    // Con zoom el arma se centra y baja hasta desaparecer tras la mira.
    const z = this.zoom;
    this.gunRoot.position.set(
      this.gunBase.x * (1 - z) + bobX * (1 - z),
      this.gunBase.y - dip * 0.18 - switchDip * 0.35 + bobY - z * 0.15,
      this.gunBase.z + this.recoil,
    );
    this.gunRoot.rotation.set(this.recoil * 4 - dip * 0.5 - switchDip * 0.6, 0, dip * 0.6);
    this.gunRoot.visible = z < 0.9;

    this.flashTimer -= delta;
    if (this.flashTimer <= 0) {
      this.flash.visible = false;
      this.flashLight.intensity = 0;
    }
  }

  #fire(shootables, result) {
    const def = this.def;
    result.fired = true;
    result.sound = def.sound;

    this.recoil = Math.min(this.recoil + def.recoil, def.recoil * 1.5);
    this.flash.visible = true;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flash.scale.setScalar(def.pellets > 1 ? 1.6 : 1);
    this.flashTimer = WEAPON.flashTime;
    this.flashLight.position.copy(this.camera.position);
    this.flashLight.intensity = def.pellets > 1 ? 10 : 6;

    // Base de la cámara para repartir los perdigones.
    this.camera.getWorldDirection(this._forward);
    this._right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.raycaster.far = def.range;

    for (let p = 0; p < def.pellets; p++) {
      const d = spreadDirection(this._forward, this._right, this._up, this.currentSpread);
      this._dir.set(d.x, d.y, d.z);
      this.raycaster.set(this.camera.position, this._dir);
      const hits = this.raycaster.intersectObjects(shootables, true);
      const { targets, blocker } = collectHits(hits, findHitHandler, def.pierce);

      for (const { hit, handler } of targets) {
        const outcome = handler(hit, def.damage);
        if (outcome) {
          result.targetHits.push({ point: hit.point, normal: this.#worldNormal(hit), head: outcome === 'head' });
        }
      }
      if (blocker) {
        const normal = this.#worldNormal(blocker);
        result.worldHits.push({ point: blocker.point, normal });
        // onImpact: escenario que reacciona al impacto (barriles). Sin marca: va a desaparecer.
        const impact = findUserHandler(blocker.object, 'onImpact');
        if (impact) impact(blocker, def.damage);
        else if (normal) this.#placeDecal(blocker.point, normal);
      }
    }
  }

  #worldNormal(hit) {
    return hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : null;
  }

  #placeDecal(point, normal) {
    let decal = this.decals[this.decalIndex];
    if (!decal) {
      decal = new THREE.Mesh(this.decalGeometry, this.decalMaterial);
      this.decals.push(decal);
      this.scene.add(decal);
    }
    this.decalIndex = (this.decalIndex + 1) % WEAPON.maxDecals;

    decal.position.copy(point).addScaledVector(normal, 0.005);
    decal.lookAt(point.clone().add(normal));
    decal.rotation.z = Math.random() * Math.PI * 2;
  }
}
