import * as THREE from 'three';
import { MONSTER, PLAYER } from '../config.js';
import { Cooldown } from '../systems/cooldown.js';
import { moveCircle } from '../systems/collision.js';

// Geometrías compartidas por todos los monstruos.
const GEO = {
  body: new THREE.CapsuleGeometry(0.5, 0.5, 4, 16), // alto total 1.5
  eye: new THREE.SphereGeometry(0.12, 12, 8),
  pupil: new THREE.SphereGeometry(0.06, 8, 6),
  horn: new THREE.ConeGeometry(0.07, 0.25, 8),
  mouth: new THREE.BoxGeometry(0.32, 0.06, 0.05),
};
const MAT = {
  eye: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }),
  horn: new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.5 }),
};

const ATTACK_REACH = MONSTER.radius + PLAYER.radius + 0.1;

/**
 * Monstruo que persigue al jugador en línea recta, se desliza por las paredes y,
 * si se atasca, rodea el obstáculo durante un momento. Ataca al contacto.
 */
export class Monster {
  constructor(scene, { x, z, speed, health }, onKilled) {
    this.scene = scene;
    this.onKilled = onKilled;
    this.health = health;
    this.speed = speed * (1 + (Math.random() * 2 - 1) * MONSTER.speedJitter);
    this.state = 'spawning'; // spawning → chasing → dying → dead
    this.timer = MONSTER.spawnTime;
    this.flashTimer = 0;
    this.avoidTimer = 0;
    this.avoidSide = 1;
    this.age = Math.random() * 10; // desfase de la animación
    this.attack = new Cooldown(MONSTER.attackInterval);
    this.pos = { x, z };

    this.#build();
    this.root.position.set(x, 0, z);
    this.root.scale.setScalar(0.01);
    scene.add(this.root);
  }

  #build() {
    const hue = 0.72 + (Math.random() - 0.5) * 0.12; // morados variados
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(hue, 0.5, 0.42),
      roughness: 0.7,
    });

    this.root = new THREE.Group();
    this.model = new THREE.Group(); // se anima (bote) sin tocar la posición lógica
    const body = new THREE.Mesh(GEO.body, this.bodyMat);
    body.position.y = 0.75;

    const parts = [body];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(GEO.eye, MAT.eye);
      eye.position.set(side * 0.18, 1.1, 0.4);
      const pupil = new THREE.Mesh(GEO.pupil, MAT.dark);
      pupil.position.set(side * 0.18, 1.1, 0.5);
      const horn = new THREE.Mesh(GEO.horn, MAT.horn);
      horn.position.set(side * 0.25, 1.45, 0);
      horn.rotation.z = -side * 0.35;
      parts.push(eye, pupil, horn);
    }
    const mouth = new THREE.Mesh(GEO.mouth, MAT.dark);
    mouth.position.set(0, 0.8, 0.47);
    parts.push(mouth);

    for (const p of parts) p.castShadow = true;
    this.model.add(...parts);
    this.root.add(this.model);
    this.root.userData.onHit = (_hit, damage = 1) => this.takeDamage(damage);
  }

  get isAlive() {
    return this.state === 'spawning' || this.state === 'chasing';
  }

  /** Devuelve true si el impacto cuenta (para el marcador de la mira). */
  takeDamage(amount) {
    if (!this.isAlive) return false;
    this.health -= amount;
    this.flashTimer = MONSTER.hitFlash;
    if (this.health <= 0) {
      this.state = 'dying';
      this.timer = MONSTER.deathTime;
      this.onKilled?.(this);
    }
    return true;
  }

  /** Avanza un frame. Devuelve el daño infligido al jugador en este frame. */
  update(delta, player, colliders) {
    this.age += delta;

    // Parpadeo rojo al recibir daño.
    this.flashTimer -= delta;
    this.bodyMat.emissive.setHex(this.flashTimer > 0 ? 0xaa0000 : 0x000000);

    if (this.state === 'spawning') {
      this.timer -= delta;
      this.root.scale.setScalar(Math.max(0.01, 1 - this.timer / MONSTER.spawnTime));
      if (this.timer <= 0) {
        this.root.scale.setScalar(1);
        this.state = 'chasing';
      }
      return 0;
    }

    if (this.state === 'dying') {
      this.timer -= delta;
      const t = Math.max(this.timer / MONSTER.deathTime, 0);
      this.root.scale.set(1 + (1 - t) * 0.3, t, 1 + (1 - t) * 0.3); // se aplasta
      if (this.timer <= 0) this.state = 'dead';
      return 0;
    }

    if (this.state !== 'chasing') return 0;
    return this.#chase(delta, player, colliders);
  }

  #chase(delta, player, colliders) {
    this.attack.update(delta);

    const dx = player.x - this.pos.x;
    const dz = player.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > ATTACK_REACH) {
      let dirX = dx / dist;
      let dirZ = dz / dist;

      if (this.avoidTimer > 0) {
        // Rodear: sobre todo de lado, algo hacia el jugador.
        this.avoidTimer -= delta;
        const sx = -dirZ * this.avoidSide + dirX * 0.3;
        const sz = dirX * this.avoidSide + dirZ * 0.3;
        const len = Math.hypot(sx, sz);
        dirX = sx / len;
        dirZ = sz / len;
      }

      const step = Math.min(this.speed * delta, dist - ATTACK_REACH);
      const next = moveCircle(this.pos, dirX * step, dirZ * step, MONSTER.radius, colliders);
      const moved = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
      this.pos.x = next.x;
      this.pos.z = next.z;

      if (this.avoidTimer <= 0 && step > 1e-4 && moved < step * 0.3) {
        this.avoidTimer = 0.5 + Math.random() * 0.5;
        this.avoidSide = Math.random() < 0.5 ? -1 : 1;
      }
    }

    // Mirar al jugador y botar al andar.
    this.root.position.set(this.pos.x, 0, this.pos.z);
    this.root.rotation.y = Math.atan2(dx, dz);
    this.model.position.y = Math.abs(Math.sin(this.age * this.speed * 2.5)) * 0.12;

    if (dist <= ATTACK_REACH + 0.15 && this.attack.tryTrigger()) {
      return MONSTER.damage;
    }
    return 0;
  }

  /** Vuelve a colocar el modelo tras correcciones externas de posición (separación). */
  syncPosition() {
    this.root.position.x = this.pos.x;
    this.root.position.z = this.pos.z;
  }

  dispose() {
    this.scene.remove(this.root);
    this.bodyMat.dispose();
  }
}
