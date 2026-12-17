import * as THREE from 'three';
import { LEVEL } from '../config.js';
import { groundHeight } from '../systems/collision.js';
import { BARREL_SPOTS, buildMap } from './map.js';

// Atardecer: sol bajo al oeste-noroeste, cielo de azul a naranja y niebla cálida.
const SUNSET = {
  sunDir: new THREE.Vector3(-40, 17, -27).normalize(), // hacia el sol (unos 20° de altura)
  sunColor: 0xffa060,
  sunIntensity: 2.6,
  skyTop: 0x27325e,
  horizon: 0xf08a5a,
  below: 0x4a2f45,
  hemiSky: 0xffc2a0,
  hemiGround: 0x3e2c48,
  hemiIntensity: 0.85,
  fogNear: 35,
  fogFar: 110,
};
const SKY_RADIUS = 150; // dentro del plano lejano de la cámara (200); sigue a la cámara

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 below;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = d.y > 0.0
      ? mix(horizon, top, pow(smoothstep(0.0, 0.65, d.y), 0.6))
      : mix(horizon, below, smoothstep(0.0, 0.2, -d.y));
    float s = max(dot(d, sunDir), 0.0);
    col += sunColor * (pow(s, 900.0) * 3.0 + pow(s, 40.0) * 0.5 + pow(s, 6.0) * 0.25);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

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

    // Barriles: apoyados sobre lo más alto que haya en su sitio (suelo o plataforma).
    this.barrelSpots = BARREL_SPOTS.map(([x, z]) => ({ x, y: groundHeight(x, z, Infinity, this.colliders), z }));

    this.#buildLights();
    this.#buildSky();
    this.#buildFloor();
    for (const c of this.colliders) this.#addPiece(c);
  }

  #buildLights() {
    const S = SUNSET;
    this.scene.add(new THREE.HemisphereLight(S.hemiSky, S.hemiGround, S.hemiIntensity));

    // Sol bajo: sombras largas. La cámara de sombras cubre todo el recinto visto desde el sol.
    const sun = new THREE.DirectionalLight(S.sunColor, S.sunIntensity);
    sun.position.copy(S.sunDir).multiplyScalar(60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const half = LEVEL.size * 0.72;
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 140 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.sun = sun; // la calidad de sombras se ajusta desde las opciones

    const fogColor = new THREE.Color(S.horizon);
    this.scene.fog = new THREE.Fog(fogColor, S.fogNear, S.fogFar);
    this.scene.background = fogColor;
  }

  #buildSky() {
    const S = SUNSET;
    const color = (hex) => new THREE.Color(hex);
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(SKY_RADIUS, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: {
          top: { value: color(S.skyTop) },
          horizon: { value: color(S.horizon) },
          below: { value: color(S.below) },
          sunColor: { value: color(0xffd9a0) },
          sunDir: { value: S.sunDir.clone() },
        },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  /** El cielo acompaña a la cámara para que nunca lo recorte el plano lejano. */
  update(camera) {
    this.sky.position.copy(camera.position);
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
