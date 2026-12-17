import * as THREE from 'three';
import { BARREL } from '../config.js';
import { makeBox } from '../systems/collision.js';

const { radius: R, height: H } = BARREL;
const GEO = {
  body: new THREE.CylinderGeometry(R, R, H, 18).translate(0, H / 2, 0),
  ring: new THREE.CylinderGeometry(R * 1.04, R * 1.04, 0.07, 18),
  band: new THREE.CylinderGeometry(R * 1.02, R * 1.02, 0.16, 18),
};
const MAT = {
  body: new THREE.MeshStandardMaterial({ color: 0xb0261c, roughness: 0.45, metalness: 0.3 }),
  ring: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.6, metalness: 0.5 }),
  band: new THREE.MeshStandardMaterial({ color: 0xffc83a, emissive: 0x3a2800, roughness: 0.5 }),
};

/**
 * Barriles explosivos. Detienen las balas y, tras recibir BARREL.health impactos, estallan.
 * Los vecinos alcanzados se encienden con un pequeño retardo (explosión en cadena).
 * Los que estallaron reaparecen al empezar la siguiente oleada.
 *
 * Estados: 'idle' (entero) → 'fuse' (va a estallar) → 'gone' (estalló).
 */
export class Barrels {
  /** spots: [{x, y, z}] con y = altura del suelo donde se apoya. */
  constructor(scene, spots) {
    this.scene = scene;
    this.list = spots.map((s) => this.#create(s));
    this.changed = true;
  }

  #create({ x, y, z }) {
    const mesh = new THREE.Group();
    const parts = [new THREE.Mesh(GEO.body, MAT.body)];
    for (const h of [0.12, H - 0.12]) {
      const ring = new THREE.Mesh(GEO.ring, MAT.ring);
      ring.position.y = h;
      parts.push(ring);
    }
    const band = new THREE.Mesh(GEO.band, MAT.band);
    band.position.y = H * 0.55;
    parts.push(band);
    for (const p of parts) {
      p.castShadow = true;
      p.receiveShadow = true;
    }
    mesh.add(...parts);
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(mesh);

    const barrel = {
      x, y, z, mesh,
      health: BARREL.health,
      state: 'idle',
      fuse: 0,
      // Caja de colisión desde el suelo (0) hasta la tapa, aunque esté sobre una plataforma.
      collider: { kind: 'barrel', ...makeBox(x, z, R * 2, R * 2, y + H) },
    };
    // Las balas se paran en el barril (es escenario) y le hacen daño.
    mesh.userData.onImpact = (hit, damage) => this.damage(barrel, damage);
    return barrel;
  }

  /** Mallas contra las que se dispara (solo las de barriles que siguen ahí). */
  get meshes() {
    return this.list.filter((b) => b.state !== 'gone').map((b) => b.mesh);
  }

  get colliders() {
    return this.list.filter((b) => b.state !== 'gone').map((b) => b.collider);
  }

  /** Centro del barril (para medir la distancia de las explosiones). */
  center(b) {
    return { x: b.x, y: b.y + H / 2, z: b.z };
  }

  damage(b, amount) {
    if (b.state !== 'idle') return;
    b.health -= amount;
    if (b.health <= 0) this.ignite(b, 0);
  }

  /** Hace que estalle dentro de `delay` segundos. */
  ignite(b, delay) {
    if (b.state !== 'idle') return;
    b.state = 'fuse';
    b.fuse = delay;
  }

  /** Devuelve los barriles que estallan en este frame. */
  update(delta) {
    const exploded = [];
    for (const b of this.list) {
      if (b.state !== 'fuse') continue;
      b.fuse -= delta;
      // Tiembla un instante antes de estallar.
      b.mesh.position.x = b.x + (Math.random() - 0.5) * 0.06;
      b.mesh.position.z = b.z + (Math.random() - 0.5) * 0.06;
      if (b.fuse <= 0) {
        b.state = 'gone';
        b.mesh.visible = false;
        this.changed = true;
        exploded.push(b);
      }
    }
    return exploded;
  }

  /** Vuelve a colocar los barriles que estallaron, salvo donde isBlocked(barril) sea true. */
  respawn(isBlocked = () => false) {
    for (const b of this.list) {
      if (b.state !== 'gone' || isBlocked(b)) continue;
      b.state = 'idle';
      b.health = BARREL.health;
      b.mesh.visible = true;
      b.mesh.position.set(b.x, b.y, b.z);
      this.changed = true;
    }
  }

  reset() {
    for (const b of this.list) {
      if (b.state === 'fuse') b.state = 'gone';
    }
    this.respawn();
  }

  /** ¿Cambió qué barriles hay desde la última llamada? (para rehacer colisiones y blancos) */
  consumeChanged() {
    const c = this.changed;
    this.changed = false;
    return c;
  }
}
