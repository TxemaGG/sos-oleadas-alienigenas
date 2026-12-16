import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { PLAYER } from '../config.js';
import { moveCircle } from '../systems/collision.js';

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
  }

  get isDead() {
    return this.health <= 0;
  }

  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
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
    if (this._move.lengthSq() > 0) {
      const speed = input.isDown('ShiftLeft', 'ShiftRight') ? PLAYER.runSpeed : PLAYER.walkSpeed;
      this._move.normalize().multiplyScalar(speed * delta); // sin ventaja en diagonal
      const pos = this.camera.position;
      const next = moveCircle({ x: pos.x, z: pos.z }, this._move.x, this._move.z, PLAYER.radius, colliders);
      pos.x = next.x;
      pos.z = next.z;
    }

    // Salto y gravedad.
    if (this.onGround && input.isDown('Space')) {
      this.velocityY = PLAYER.jumpSpeed;
      this.onGround = false;
    }
    this.velocityY -= PLAYER.gravity * delta;
    this.camera.position.y += this.velocityY * delta;
    if (this.camera.position.y <= PLAYER.height) {
      this.camera.position.y = PLAYER.height;
      this.velocityY = 0;
      this.onGround = true;
    }
  }
}
