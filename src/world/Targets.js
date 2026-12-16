import * as THREE from 'three';
import { TARGETS } from '../config.js';

// Dianas de prueba (temporales, se sustituirán por monstruos en la Fase 3).
// Dos de ellas están detrás de coberturas para comprobar que las balas no atraviesan paredes.
const POSITIONS = [
  [0, -10],
  [0, -17], // detrás del muro (0, -15)
  [6, -5],
  [-6, 4],
  [14, 14],
  [-14, -14],
  [25, 0], // detrás del muro (18, 0)
];

const FALL_SPEED = 8; // rad/s
const RISE_SPEED = 3;
const DOWN_ANGLE = -Math.PI / 2;

function makeRingTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const colors = ['#d8322a', '#f4f1ea'];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = colors[i % 2];
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, (size / 2) * (1 - i / 5), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Targets {
  constructor(scene) {
    this.scene = scene;
    this.objects = []; // raíces para el raycast
    this.targets = [];

    const faceMat = new THREE.MeshStandardMaterial({ map: makeRingTexture(), roughness: 0.7 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4e32, roughness: 0.9 });
    const postGeo = new THREE.BoxGeometry(0.08, 1.2, 0.08);
    const faceGeo = new THREE.CircleGeometry(0.4, 32);
    const backGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.04, 32);

    for (const [x, z] of POSITIONS) {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      root.lookAt(0, 0, 0); // de cara al punto de inicio del jugador

      const pivot = new THREE.Group(); // bisagra a ras de suelo
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.y = 0.6;
      const back = new THREE.Mesh(backGeo, woodMat);
      back.rotation.x = Math.PI / 2;
      back.position.y = 1.5;
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.set(0, 1.5, 0.021);
      for (const m of [post, back, face]) m.castShadow = true;
      pivot.add(post, back, face);
      root.add(pivot);

      const target = { root, pivot, state: 'up', timer: 0 };
      root.userData.onHit = () => this.#hit(target);

      this.scene.add(root);
      this.objects.push(root);
      this.targets.push(target);
    }
  }

  #hit(target) {
    if (target.state !== 'up') return false;
    target.state = 'falling';
    return true;
  }

  update(delta) {
    for (const t of this.targets) {
      const angle = t.pivot.rotation.x;
      if (t.state === 'falling') {
        t.pivot.rotation.x = Math.max(angle - FALL_SPEED * delta, DOWN_ANGLE);
        if (t.pivot.rotation.x === DOWN_ANGLE) {
          t.state = 'down';
          t.timer = TARGETS.resetTime;
        }
      } else if (t.state === 'down') {
        t.timer -= delta;
        if (t.timer <= 0) t.state = 'rising';
      } else if (t.state === 'rising') {
        t.pivot.rotation.x = Math.min(angle + RISE_SPEED * delta, 0);
        if (t.pivot.rotation.x === 0) t.state = 'up';
      }
    }
  }
}
