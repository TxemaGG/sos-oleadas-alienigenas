import * as THREE from 'three';
import { PARTICLES } from '../config.js';

const HIDDEN_Y = -1000;

/**
 * Sistema de partículas sencillo con un único THREE.Points y un pool fijo:
 * esquirlas al impactar en paredes y salpicaduras al herir o matar monstruos.
 */
export class Particles {
  constructor(scene) {
    const n = PARTICLES.max;
    this.positions = new Float32Array(n * 3);
    this.colors = new Float32Array(n * 3);
    this.velocities = new Float32Array(n * 3);
    this.life = new Float32Array(n); // segundos restantes; <= 0 = libre
    this.next = 0;

    for (let i = 0; i < n; i++) this.positions[i * 3 + 1] = HIDDEN_Y;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); // nunca se recorta

    this.points = new THREE.Points(
      this.geometry,
      new THREE.PointsMaterial({ size: 0.09, vertexColors: true, sizeAttenuation: true }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);

    this._color = new THREE.Color();
  }

  /**
   * Emite count partículas desde point, abiertas alrededor de normal (o hacia arriba).
   * spread: dispersión lateral; speed: velocidad media.
   */
  burst(point, { normal = null, count = 10, color = 0xcccccc, speed = 3, spread = 1, life = 0.6 }) {
    this._color.set(color);
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % PARTICLES.max;

      const nx = normal ? normal.x : 0;
      const ny = normal ? normal.y : 1;
      const nz = normal ? normal.z : 0;
      const s = speed * (0.5 + Math.random());
      this.velocities[i * 3] = (nx + (Math.random() * 2 - 1) * spread) * s;
      this.velocities[i * 3 + 1] = (ny + Math.random() * spread) * s;
      this.velocities[i * 3 + 2] = (nz + (Math.random() * 2 - 1) * spread) * s;

      this.positions[i * 3] = point.x;
      this.positions[i * 3 + 1] = point.y;
      this.positions[i * 3 + 2] = point.z;

      const shade = 0.75 + Math.random() * 0.25;
      this.colors[i * 3] = this._color.r * shade;
      this.colors[i * 3 + 1] = this._color.g * shade;
      this.colors[i * 3 + 2] = this._color.b * shade;

      this.life[i] = life * (0.6 + Math.random() * 0.4);
    }
    this.geometry.attributes.color.needsUpdate = true;
  }

  /** groundAt(x, z, y): altura del suelo bajo un punto a altura y (por defecto, el suelo a 0). */
  update(delta, groundAt = null) {
    const p = this.positions;
    const v = this.velocities;
    let active = false;
    for (let i = 0; i < PARTICLES.max; i++) {
      if (this.life[i] <= 0) continue;
      active = true;
      this.life[i] -= delta;
      if (this.life[i] <= 0) {
        p[i * 3 + 1] = HIDDEN_Y;
        continue;
      }
      const prevY = p[i * 3 + 1];
      v[i * 3 + 1] -= PARTICLES.gravity * delta;
      p[i * 3] += v[i * 3] * delta;
      p[i * 3 + 1] += v[i * 3 + 1] * delta;
      p[i * 3 + 2] += v[i * 3 + 2] * delta;
      // Suelo bajo la posición anterior: así rebotan en plataformas y cajas, no en paredes.
      const floor = (groundAt ? groundAt(p[i * 3], p[i * 3 + 2], prevY) : 0) + 0.02;
      if (p[i * 3 + 1] < floor) {
        // Rebote amortiguado contra el suelo.
        p[i * 3 + 1] = floor;
        v[i * 3 + 1] *= -0.3;
        v[i * 3] *= 0.6;
        v[i * 3 + 2] *= 0.6;
      }
    }
    if (active) this.geometry.attributes.position.needsUpdate = true;
  }

  reset() {
    this.life.fill(0);
    for (let i = 0; i < PARTICLES.max; i++) this.positions[i * 3 + 1] = HIDDEN_Y;
    this.geometry.attributes.position.needsUpdate = true;
  }
}
