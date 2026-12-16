import * as THREE from 'three';
import { PLAYER, PROJECTILE } from '../config.js';
import { pointInAabb3 } from '../systems/collision.js';

const GEO_CORE = new THREE.SphereGeometry(PROJECTILE.radius, 12, 8);
const GEO_GLOW = new THREE.SphereGeometry(PROJECTILE.radius * 1.9, 12, 8);
const MAT_CORE = new THREE.MeshBasicMaterial({ color: 0xd8ff6a });
const MAT_GLOW = new THREE.MeshBasicMaterial({
  color: 0x7cff3a,
  transparent: true,
  opacity: 0.35,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

/** Bolas de ácido que escupen los monstruos: van en línea recta y se pueden esquivar. */
export class Projectiles {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  spawn(origin, dir, { speed, damage }) {
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(GEO_CORE, MAT_CORE), new THREE.Mesh(GEO_GLOW, MAT_GLOW));
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.list.push({
      mesh,
      velocity: dir.clone().multiplyScalar(speed),
      damage,
      life: PROJECTILE.lifetime,
    });
  }

  /**
   * Mueve los proyectiles. Devuelve los impactos contra el jugador:
   * [{ damage, point }] (point sirve para partículas). También informa de los que chocan
   * contra el escenario en `splashes` para poder dibujar salpicaduras.
   */
  update(delta, playerPos, playerY, colliders) {
    const hits = [];
    const splashes = [];
    const r = PROJECTILE.radius;

    this.list = this.list.filter((p) => {
      p.life -= delta;
      const pos = p.mesh.position;
      pos.addScaledVector(p.velocity, delta);
      p.mesh.rotation.y += delta * 8;

      // Jugador: cilindro vertical de radio PLAYER.radius desde los pies hasta la cabeza.
      const feet = playerY - PLAYER.height;
      const horiz = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
      if (horiz < PLAYER.radius + r && pos.y > feet - r && pos.y < playerY + 0.2 + r) {
        hits.push({ damage: p.damage, point: pos.clone() });
        this.scene.remove(p.mesh);
        return false;
      }

      const hitWorld = pos.y <= r || colliders.some((b) => pointInAabb3(pos.x, pos.y, pos.z, b));
      if (hitWorld || p.life <= 0) {
        if (hitWorld) splashes.push(pos.clone());
        this.scene.remove(p.mesh);
        return false;
      }
      return true;
    });

    return { hits, splashes };
  }

  reset() {
    for (const p of this.list) this.scene.remove(p.mesh);
    this.list = [];
  }
}
