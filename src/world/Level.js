import * as THREE from 'three';
import { LEVEL } from '../config.js';
import { buildMap } from './map.js';

// Material de cada tipo de pieza del mapa.
const MATERIALS = {
  wall: { color: 0x8a7f72, roughness: 0.9 },
  corridor: { color: 0x9c7a62, roughness: 0.9 },
  crate: { color: 0xb5793f, roughness: 0.8 },
  concrete: { color: 0x9aa3ad, roughness: 0.85 },
  platform: { color: 0x7f8894, roughness: 0.85 },
  parapet: { color: 0x9aa3ad, roughness: 0.85 },
  stairs: { color: 0x8d96a1, roughness: 0.85 },
  ramp: { color: 0x737c88, roughness: 0.8 },
};

// La punta baja de una rampa se levanta un poco para no parpadear contra el suelo.
const RAMP_LIP = 0.02;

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

/** Caja con la cara superior inclinada a lo largo de slope.axis (cuña). Centrada en X/Z, base en y = 0. */
function makeRampGeometry(c) {
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const h = c.maxY;
  const { axis, y0, y1 } = c.slope;
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, h / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < h / 2) continue; // solo los vértices de arriba
    const t = axis === 'x' ? pos.getX(i) / w + 0.5 : pos.getZ(i) / d + 0.5;
    pos.setY(i, Math.max(RAMP_LIP, y0 + (y1 - y0) * t));
  }
  geo.computeVertexNormals();
  return geo;
}

export class Level {
  constructor(scene) {
    this.scene = scene;
    this.colliders = buildMap();
    this.meshes = [];
    this.materials = Object.fromEntries(
      Object.entries(MATERIALS).map(([kind, def]) => [kind, new THREE.MeshStandardMaterial(def)]),
    );

    this.#buildLights();
    this.#buildFloor();
    for (const c of this.colliders) this.#addPiece(c);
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

  #addPiece(c) {
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const geo = c.slope ? makeRampGeometry(c) : new THREE.BoxGeometry(w, c.maxY, d).translate(0, c.maxY / 2, 0);
    const mesh = new THREE.Mesh(geo, this.materials[c.kind]);
    mesh.position.set((c.minX + c.maxX) / 2, 0, (c.minZ + c.maxZ) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.meshes.push(mesh);
  }
}
