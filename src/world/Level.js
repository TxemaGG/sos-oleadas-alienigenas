import * as THREE from 'three';
import { LEVEL } from '../config.js';
import { aabbFromCenter } from '../systems/collision.js';

// Coberturas fijas: [x, z, ancho, fondo, alto]. Altura >= 1.2 para que no se puedan saltar.
const OBSTACLES = [
  [-10, -8, 3, 3, 1.5],
  [10, -8, 3, 3, 1.5],
  [-10, 8, 3, 3, 1.5],
  [10, 8, 3, 3, 1.5],
  [0, -15, 8, 1.5, 2],
  [0, 15, 8, 1.5, 2],
  [-18, 0, 1.5, 8, 2],
  [18, 0, 1.5, 8, 2],
  [-20, -20, 1.5, 1.5, 3.5],
  [20, -20, 1.5, 1.5, 3.5],
  [-20, 20, 1.5, 1.5, 3.5],
  [20, 20, 1.5, 1.5, 3.5],
];

function makeGridTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5b6470';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#48505a';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(LEVEL.size / 2, LEVEL.size / 2); // una celda cada 2 m
  tex.anisotropy = 8;
  return tex;
}

export class Level {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.meshes = [];

    this.#buildLights();
    this.#buildFloor();
    this.#buildWalls();
    this.#buildObstacles();
  }

  #buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x3a3328, 0.8));

    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(20, 35, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const half = LEVEL.size / 2 + 2;
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 100 });
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    this.scene.fog = new THREE.Fog(0x8fa6bf, 30, 90);
  }

  #buildFloor() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(LEVEL.size, LEVEL.size),
      new THREE.MeshStandardMaterial({ map: makeGridTexture(), roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.meshes.push(floor);
  }

  #addBox(x, z, width, depth, height, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.meshes.push(mesh);
    this.colliders.push({ ...aabbFromCenter(x, z, width, depth), maxY: height });
  }

  #buildWalls() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a7f72, roughness: 0.9 });
    const { size, wallHeight: h, wallThickness: t } = LEVEL;
    const edge = size / 2 + t / 2;
    const span = size + t * 2;
    this.#addBox(0, -edge, span, t, h, mat); // norte
    this.#addBox(0, edge, span, t, h, mat); // sur
    this.#addBox(-edge, 0, t, size, h, mat); // oeste
    this.#addBox(edge, 0, t, size, h, mat); // este
  }

  #buildObstacles() {
    const crate = new THREE.MeshStandardMaterial({ color: 0xb5793f, roughness: 0.8 });
    const concrete = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.85 });
    for (const [x, z, w, d, h] of OBSTACLES) {
      this.#addBox(x, z, w, d, h, h > 1.5 ? concrete : crate);
    }
  }
}
