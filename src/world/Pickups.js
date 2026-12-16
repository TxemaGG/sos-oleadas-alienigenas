import * as THREE from 'three';
import { PICKUPS } from '../config.js';

// Geometrías y materiales compartidos: cada objeto solo crea sus mallas.
const GEO = {
  medkit: new THREE.BoxGeometry(0.5, 0.35, 0.5),
  crossA: new THREE.BoxGeometry(0.34, 0.37, 0.1),
  crossB: new THREE.BoxGeometry(0.1, 0.37, 0.34),
  ammo: new THREE.BoxGeometry(0.55, 0.35, 0.4),
  stripe: new THREE.BoxGeometry(0.57, 0.08, 0.42),
};
const MAT = {
  white: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, emissive: 0x333333, roughness: 0.5 }),
  red: new THREE.MeshStandardMaterial({ color: 0xe0302a, emissive: 0x501010 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x5a6b2e, emissive: 0x1a2008, roughness: 0.7 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xffc83a, emissive: 0x664400 }),
};

function makeMedkit() {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(GEO.medkit, MAT.white),
    new THREE.Mesh(GEO.crossA, MAT.red),
    new THREE.Mesh(GEO.crossB, MAT.red),
  );
  return g;
}

function makeAmmoBox() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(GEO.ammo, MAT.olive), new THREE.Mesh(GEO.stripe, MAT.yellow));
  return g;
}

const FACTORIES = { medkit: makeMedkit, ammo: makeAmmoBox };

/** Objetos que sueltan los monstruos: flotan, giran y se recogen al pasar por encima. */
export class Pickups {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  spawn(kind, x, z) {
    const mesh = FACTORIES[kind]();
    mesh.position.set(x, 0.5, z);
    mesh.traverse((o) => (o.castShadow = true));
    this.scene.add(mesh);
    this.list.push({ kind, mesh, life: PICKUPS.lifetime, phase: Math.random() * Math.PI * 2 });
  }

  /** Devuelve los tipos recogidos en este frame. */
  update(delta, playerPos) {
    const collected = [];
    this.list = this.list.filter((p) => {
      p.life -= delta;
      p.phase += delta * 3;
      p.mesh.position.y = 0.5 + Math.sin(p.phase) * 0.12;
      p.mesh.rotation.y += delta * 1.5;
      // Parpadea cuando está a punto de desaparecer.
      p.mesh.visible = p.life > PICKUPS.blinkTime || Math.sin(p.life * 20) > 0;

      const dist = Math.hypot(p.mesh.position.x - playerPos.x, p.mesh.position.z - playerPos.z);
      if (dist < PICKUPS.radius) {
        collected.push(p.kind);
        this.scene.remove(p.mesh);
        return false;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        return false;
      }
      return true;
    });
    return collected;
  }

  reset() {
    for (const p of this.list) this.scene.remove(p.mesh);
    this.list = [];
  }
}
