import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { PLAYER } from '../config.js';
import { groundHeight, moveCircle, updateVertical } from '../systems/collision.js';

const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(camera, domElement, input) {
    this.camera = camera;
    this.input = input;
    this.controls = new PointerLockControls(camera, domElement);
    this.controls.pointerSpeed = PLAYER.mouseSensitivity;

    this.velocityY = 0;
    this.onGround = true;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._move = new THREE.Vector3();

    this.reset();
  }

  reset() {
    this.camera.position.set(0, PLAYER.height, 0);
    this.camera.rotation.set(0, 0, 0);
    this.velocityY = 0;
    this.onGround = true;
    this.health = PLAYER.maxHealth;
    this.knockback = { x: 0, z: 0 };
  }

  /** Altura de los pies. */
  get feet() {
    return this.camera.position.y - PLAYER.height;
  }

  get isDead() {
    return this.health <= 0;
  }

  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
  }

  /** Cura hasta el máximo. Devuelve la vida realmente recuperada. */
  heal(amount) {
    const before = this.health;
    this.health = Math.min(PLAYER.maxHealth, this.health + amount);
    return this.health - before;
  }

  /** Empuje horizontal en la dirección (dx, dz) con velocidad inicial `strength` (m/s). */
  applyKnockback(dx, dz, strength) {
    const len = Math.hypot(dx, dz) || 1;
    this.knockback.x += (dx / len) * strength;
    this.knockback.z += (dz / len) * strength;
    if (this.onGround) {
      this.velocityY = Math.max(this.velocityY, strength * 0.35); // pequeño salto
      this.onGround = false;
    }
  }

  update(delta, colliders) {
    const { input } = this;

    // Dirección horizontal según hacia dónde mira la cámara.
    this.camera.getWorldDirection(this._forward);
    this._forward.y = 0;
    this._forward.normalize();
    this._right.crossVectors(this._forward, UP).normalize();

    const f = (input.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (input.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    const s = (input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);

    this._move.set(0, 0, 0).addScaledVector(this._forward, f).addScaledVector(this._right, s);
    this.moveSpeed = 0; // velocidad horizontal pedida este frame (para el balanceo del arma)
    if (this._move.lengthSq() > 0) {
      const speed = input.isDown('ShiftLeft', 'ShiftRight') ? PLAYER.runSpeed : PLAYER.walkSpeed;
      this.moveSpeed = speed;
      this._move.normalize().multiplyScalar(speed * delta); // sin ventaja en diagonal
      const pos = this.camera.position;
      const next = moveCircle({ x: pos.x, z: pos.z }, this._move.x, this._move.z, PLAYER.radius, colliders, this.feet);
      pos.x = next.x;
      pos.z = next.z;
    }

    // Empuje recibido: se aplica con colisiones y se frena rápido.
    const kb = this.knockback;
    if (Math.abs(kb.x) + Math.abs(kb.z) > 0.01) {
      const pos = this.camera.position;
      const next = moveCircle({ x: pos.x, z: pos.z }, kb.x * delta, kb.z * delta, PLAYER.radius, colliders, this.feet);
      pos.x = next.x;
      pos.z = next.z;
      const decay = Math.exp(-6 * delta);
      kb.x *= decay;
      kb.z *= decay;
    } else {
      kb.x = kb.z = 0;
    }

    // Salto, gravedad y suelo (rampas, escalones y plataformas).
    const pos = this.camera.position;
    const body = { y: this.feet, vy: this.velocityY, onGround: this.onGround };
    if (body.onGround && input.isDown('Space')) {
      body.vy = PLAYER.jumpSpeed;
      body.onGround = false;
    }
    const ground = groundHeight(pos.x, pos.z, body.y, colliders);
    updateVertical(body, ground, delta, PLAYER.gravity);
    pos.y = body.y + PLAYER.height;
    this.velocityY = body.vy;
    this.onGround = body.onGround;
  }
}
