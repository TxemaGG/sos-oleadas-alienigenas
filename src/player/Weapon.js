import * as THREE from 'three';
import { WEAPON } from '../config.js';
import { Cooldown } from '../systems/cooldown.js';
import { Ammo } from './ammo.js';

const CENTER = new THREE.Vector2(0, 0);

/** Busca hacia arriba en la jerarquía un objeto que sepa reaccionar a un impacto. */
function findHitHandler(object) {
  for (let o = object; o; o = o.parent) {
    if (typeof o.userData.onHit === 'function') return o.userData.onHit;
  }
  return null;
}

/**
 * Arma de disparo instantáneo (hitscan): raycast desde el centro de la pantalla.
 * El modelo del arma vive en una escena aparte (viewScene) que se dibuja encima
 * de la escena principal, así nunca se mete dentro de las paredes.
 */
export class Weapon {
  constructor(camera, scene, input) {
    this.camera = camera;
    this.scene = scene;
    this.input = input;

    this.cooldown = new Cooldown(WEAPON.fireInterval);
    this.ammo = new Ammo();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = WEAPON.range;

    this.recoil = 0;
    this.flashTimer = 0;
    this.unlimitedTimer = 0;

    this.#buildViewModel();
    this.#buildEffects();
  }

  #buildViewModel() {
    this.viewScene = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 10);
    this.viewScene.add(new THREE.HemisphereLight(0xdde8ff, 0x403830, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(1, 2, 1);
    this.viewScene.add(key);

    const metal = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.6, roughness: 0.4 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.8 });

    const gun = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.35), metal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.25, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.28);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.07), grip);
    handle.position.set(0, -0.1, 0.09);
    handle.rotation.x = 0.3;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.04), metal);
    sight.position.set(0, 0.065, -0.1);
    gun.add(body, barrel, handle, sight);

    // Fogonazo: dos planos cruzados con mezcla aditiva en la boca del cañón.
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.flash = new THREE.Group();
    const plane = new THREE.PlaneGeometry(0.16, 0.16);
    const a = new THREE.Mesh(plane, flashMat);
    const b = new THREE.Mesh(plane, flashMat);
    b.rotation.y = Math.PI / 2;
    const c = new THREE.Mesh(plane, flashMat);
    c.rotation.x = Math.PI / 2;
    this.flash.add(a, b, c);
    this.flash.position.set(0, 0.02, -0.44);
    this.flash.visible = false;
    gun.add(this.flash);

    this.gunBase = new THREE.Vector3(0.2, -0.2, -0.45);
    gun.position.copy(this.gunBase);
    this.gun = gun;
    this.viewScene.add(gun);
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

  /** Deja el arma como al empezar una partida y borra las marcas de impacto. */
  reset() {
    this.cooldown.reset();
    this.ammo.reset();
    this.unlimitedTimer = 0;
    this.recoil = 0;
    this.flashTimer = 0;
    this.flash.visible = false;
    this.flashLight.intensity = 0;
    for (const decal of this.decals) this.scene.remove(decal);
    this.decals = [];
    this.decalIndex = 0;
  }

  /** Cargador lleno al instante y sin gastar balas durante `seconds`. */
  grantUnlimitedAmmo(seconds) {
    this.ammo.reset();
    this.unlimitedTimer = seconds;
  }

  onResize(aspect) {
    this.viewCamera.aspect = aspect;
    this.viewCamera.updateProjectionMatrix();
  }

  /**
   * Avanza el arma un frame. shootables: objetos contra los que se lanza el rayo.
   * Devuelve lo ocurrido para que el juego reproduzca sonidos, partículas y HUD:
   * { fired, empty, reloadStarted, reloaded, hitKind: null|'world'|'handled'|'ignored', hitPoint, hitNormal }
   */
  update(delta, shootables) {
    this.cooldown.update(delta);

    const result = {
      fired: false,
      empty: false,
      reloadStarted: false,
      reloaded: false,
      hitKind: null,
      hitPoint: null,
      hitNormal: null,
    };

    this.unlimitedTimer = Math.max(0, this.unlimitedTimer - delta);
    const unlimited = this.unlimitedTimer > 0;

    if (this.ammo.update(delta)) result.reloaded = true;
    if (!unlimited && this.input.wasPressed('KeyR') && this.ammo.startReload()) result.reloadStarted = true;

    if (this.input.mouseDown && !this.ammo.reloading && this.cooldown.tryTrigger()) {
      if (unlimited || this.ammo.consume()) {
        this.#fire(shootables, result);
      } else {
        // Cargador vacío: clic en seco y recarga automática.
        result.empty = true;
        if (this.ammo.startReload()) result.reloadStarted = true;
      }
    }

    // Retroceso, y durante la recarga el arma baja y gira un momento.
    this.recoil *= Math.exp(-WEAPON.recoilRecovery * delta);
    const dip = Math.sin(this.ammo.reloadProgress * Math.PI);
    this.gun.position.set(this.gunBase.x, this.gunBase.y - dip * 0.18, this.gunBase.z + this.recoil);
    this.gun.rotation.x = this.recoil * 4 - dip * 0.5;
    this.gun.rotation.z = dip * 0.6;

    this.flashTimer -= delta;
    if (this.flashTimer <= 0) {
      this.flash.visible = false;
      this.flashLight.intensity = 0;
    }

    return result;
  }

  #fire(shootables, result) {
    result.fired = true;
    this.recoil = Math.min(this.recoil + WEAPON.recoilKick, WEAPON.recoilKick * 1.5);

    this.flash.visible = true;
    this.flash.rotation.z = Math.random() * Math.PI;
    this.flashTimer = WEAPON.flashTime;
    this.flashLight.position.copy(this.camera.position);
    this.flashLight.intensity = 6;

    this.raycaster.setFromCamera(CENTER, this.camera);
    const hit = this.raycaster.intersectObjects(shootables, true)[0];
    if (!hit) return;

    result.hitPoint = hit.point;
    result.hitNormal = hit.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      : null;

    const onHit = findHitHandler(hit.object);
    if (onHit) {
      result.hitKind = onHit(hit, WEAPON.damage) !== false ? 'handled' : 'ignored';
      return;
    }

    result.hitKind = 'world';
    if (result.hitNormal) this.#placeDecal(hit.point, result.hitNormal);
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
