import * as THREE from 'three';
import { BARREL } from '../config.js';

const DURATION = 0.45; // segundos de la bola de fuego
const LIGHT_TIME = 0.35;
const LIGHT_PEAK = 90;

const GEO = new THREE.SphereGeometry(1, 20, 14);
const BASE_MAT = new THREE.MeshBasicMaterial({
  color: 0xffa040,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

/** Bola de fuego que crece y se desvanece, y un destello de luz anaranjada. */
export class Explosions {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    // Luz siempre presente (intensidad 0) para no recompilar shaders al estallar.
    this.light = new THREE.PointLight(0xff9a40, 0, 18, 2);
    scene.add(this.light);
    this.lightTimer = 0;
  }

  spawn(center) {
    const mesh = new THREE.Mesh(GEO, BASE_MAT.clone());
    mesh.position.set(center.x, center.y, center.z);
    this.scene.add(mesh);
    this.list.push({ mesh, t: 0 });
    this.light.position.set(center.x, center.y + 0.5, center.z);
    this.lightTimer = LIGHT_TIME;
  }

  update(delta) {
    this.list = this.list.filter((e) => {
      e.t += delta;
      const k = Math.min(e.t / DURATION, 1);
      const grow = 1 - (1 - k) ** 3; // rápido al principio
      e.mesh.scale.setScalar(0.4 + grow * BARREL.blastRadius * 0.45);
      e.mesh.material.opacity = 0.9 * (1 - k);
      e.mesh.material.color.setHSL(0.08 - 0.06 * k, 1, 0.6 - 0.25 * k); // amarillo → rojo
      if (k >= 1) {
        this.scene.remove(e.mesh);
        e.mesh.material.dispose();
        return false;
      }
      return true;
    });

    this.lightTimer = Math.max(0, this.lightTimer - delta);
    this.light.intensity = LIGHT_PEAK * (this.lightTimer / LIGHT_TIME) ** 2;
  }

  reset() {
    for (const e of this.list) {
      this.scene.remove(e.mesh);
      e.mesh.material.dispose();
    }
    this.list = [];
    this.lightTimer = 0;
    this.light.intensity = 0;
  }
}
