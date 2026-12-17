import * as THREE from 'three';
import { MONSTER, MONSTER_TYPES, NAV, PHYSICS, PLAYER, WEAPON } from '../config.js';
import { isHeadshot } from './anatomy.js';
import { Cooldown } from '../systems/cooldown.js';
import { groundHeight, moveCircle, updateVertical } from '../systems/collision.js';

// Geometrías compartidas por todos los monstruos (modelo a escala 1).
const GEO = {
  body: new THREE.CapsuleGeometry(0.5, 0.5, 4, 16), // alto total 1.5
  eye: new THREE.SphereGeometry(0.12, 12, 8),
  pupil: new THREE.SphereGeometry(0.06, 8, 6),
  horn: new THREE.ConeGeometry(0.07, 0.25, 8),
  mouth: new THREE.BoxGeometry(0.32, 0.06, 0.05),
  tube: new THREE.CylinderGeometry(0.07, 0.1, 0.25, 10),
};
const MAT = {
  eye: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }),
  horn: new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.5 }),
};

const MOUTH_Y = 0.8; // altura de la boca con escala 1
const BODY_H = 1.5; // altura del cuerpo con escala 1
const VERTICAL_SLACK = 0.3; // margen para alcanzar al jugador algo por encima o por debajo

/**
 * Monstruo configurable por tipo (ver MONSTER_TYPES). Persigue al jugador en línea recta
 * si la rejilla de navegación lo permite y, si no, siguiendo una ruta A* (rampas, escaleras,
 * pasillos). Se desliza por las paredes y rodea obstáculos si se atasca. Ataca cuerpo a
 * cuerpo y, si el tipo lo tiene, a distancia con proyectiles.
 *
 * update() recibe un contexto con callbacks:
 *   { player: {x,z}, playerY (ojos), playerFeet, colliders, hasLineOfSight(from: {x,y,z}),
 *     nav: NavGrid, requestPath(): bool (si queda presupuesto de A* en este frame),
 *     melee(monster, damage, knockback),
 *     shoot(origin: Vector3, dir: Vector3, ranged) }
 */
export class Monster {
  constructor(scene, { x, z, type = 'grunt', speed, health }, onKilled) {
    this.scene = scene;
    this.onKilled = onKilled;
    this.type = type;
    this.def = MONSTER_TYPES[type];
    this.radius = MONSTER.baseRadius * this.def.scale;
    this.reach = this.radius + PLAYER.radius + 0.1;
    this.health = health;
    this.maxHealth = health;
    this.speed = speed * (1 + (Math.random() * 2 - 1) * MONSTER.speedJitter);
    this.state = 'spawning'; // spawning → chasing → dying → dead
    this.timer = MONSTER.spawnTime;
    this.flashTimer = 0;
    this.avoidTimer = 0;
    this.avoidSide = 1;
    this.age = Math.random() * 10; // desfase de la animación
    this.attack = new Cooldown(this.def.attackInterval);
    if (this.def.ranged) {
      this.rangedCooldown = new Cooldown(this.def.ranged.interval);
      this.rangedCooldown.remaining = this.def.ranged.interval * (0.5 + Math.random() * 0.5);
    }
    this.pos = { x, z };
    // Altura de los pies y caída: suben rampas y escaleras y se tiran desde las plataformas.
    this.y = 0;
    this.vy = 0;
    this.onGround = true;
    // Ruta A* hacia el jugador: centros de celda y el siguiente al que se dirige.
    this.path = null;
    this.pathIndex = 0;
    this.goalCell = -1;
    this.repathTimer = 0;

    this._origin = new THREE.Vector3();
    this._dir = new THREE.Vector3();

    this.#build();
    this.root.position.set(x, 0, z);
    this.root.scale.setScalar(0.01);
    scene.add(this.root);
  }

  #build() {
    const { look } = this.def;
    const hue = look.hue + (Math.random() - 0.5) * 0.06;
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(hue, look.sat, look.light),
      roughness: 0.7,
    });

    this.root = new THREE.Group(); // escala de aparición/muerte
    this.model = new THREE.Group(); // escala del tipo y bote al andar
    this.model.scale.setScalar(this.def.scale);

    const body = new THREE.Mesh(GEO.body, this.bodyMat);
    body.position.y = 0.75;
    body.scale.x = look.widen ?? 1;
    const parts = [body];

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(GEO.eye, MAT.eye);
      eye.position.set(side * 0.18, 1.1, 0.4);
      eye.scale.setScalar(look.eyeScale);
      const pupil = new THREE.Mesh(GEO.pupil, MAT.dark);
      pupil.position.set(side * 0.18, 1.1, 0.4 + 0.1 * look.eyeScale);
      pupil.scale.setScalar(look.eyeScale);
      parts.push(eye, pupil);
    }

    // Cuernos: 2 arriba; con 4, otros 2 más abiertos.
    const hornSets = look.horns >= 2 ? [[0.25, 1.45, -0.35]] : [];
    if (look.horns >= 4) hornSets.push([0.4, 1.3, -0.9]);
    for (const [hx, hy, tilt] of hornSets) {
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(GEO.horn, MAT.horn);
        horn.position.set(side * hx * (look.widen ?? 1), hy, 0);
        horn.rotation.z = side * tilt;
        parts.push(horn);
      }
    }

    if (look.tube) {
      // Boca en forma de tubo: escupe proyectiles.
      const tube = new THREE.Mesh(GEO.tube, MAT.dark);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, MOUTH_Y, 0.52);
      parts.push(tube);
    } else {
      const mouth = new THREE.Mesh(GEO.mouth, MAT.dark);
      mouth.position.set(0, MOUTH_Y, 0.47);
      parts.push(mouth);
    }

    for (const p of parts) p.castShadow = true;
    this.model.add(...parts);
    this.root.add(this.model);
    // Devuelve 'head', 'body' o false (si ya estaba muriendo).
    this.root.userData.onHit = (hit, damage = 1) => {
      const head = isHeadshot(hit.point.y, this.y + this.model.position.y, this.def.scale);
      const amount = head ? damage * WEAPON.headshotMultiplier : damage;
      if (!this.takeDamage(amount, head)) return false;
      return head ? 'head' : 'body';
    };
  }

  get isAlive() {
    return this.state === 'spawning' || this.state === 'chasing';
  }

  /** Altura de la cabeza (para partículas y objetos que suelta). */
  get top() {
    return this.y + BODY_H * this.def.scale;
  }

  get color() {
    return this.bodyMat.color.getHex();
  }

  /** Devuelve true si el impacto cuenta (para el marcador de la mira). */
  takeDamage(amount, head = false) {
    if (!this.isAlive) return false;
    this.health -= amount;
    this.lastHitHead = head;
    this.flashTimer = MONSTER.hitFlash;
    if (this.health <= 0) {
      this.state = 'dying';
      this.timer = MONSTER.deathTime;
      this.onKilled?.(this);
    }
    return true;
  }

  update(delta, ctx) {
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
      return;
    }

    if (this.state === 'dying') {
      this.timer -= delta;
      const t = Math.max(this.timer / MONSTER.deathTime, 0);
      this.root.scale.set(1 + (1 - t) * 0.3, t, 1 + (1 - t) * 0.3); // se aplasta
      if (this.timer <= 0) this.state = 'dead';
      return;
    }

    if (this.state === 'chasing') {
      this.#chase(delta, ctx);
      const ground = groundHeight(this.pos.x, this.pos.z, this.y, ctx.colliders);
      updateVertical(this, ground, delta, PHYSICS.gravity);
      this.root.position.y = this.y;
    }
  }

  /** ¿El jugador (pies a playerFeet) está a una altura a la que llega el golpe? */
  #inVerticalReach(playerFeet) {
    return (
      playerFeet <= this.top + VERTICAL_SLACK &&
      playerFeet + PLAYER.height >= this.y - VERTICAL_SLACK
    );
  }

  #chase(delta, ctx) {
    const { player } = ctx;
    const ranged = this.def.ranged;
    this.attack.update(delta);
    this.rangedCooldown?.update(delta);

    const dx = player.x - this.pos.x;
    const dz = player.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1e-6;
    const mouth = { x: this.pos.x, y: this.y + MOUTH_Y * this.def.scale, z: this.pos.z };
    const los = ranged ? ctx.hasLineOfSight(mouth) : false;
    const inReach = dist <= this.reach + 0.15 && this.#inVerticalReach(ctx.playerFeet);

    // ¿En línea recta o por la ruta? null = directo al jugador.
    let waypoint = null;
    if (ctx.nav.lineWalkable(this.pos, player)) this.path = null;
    else waypoint = this.#followPath(delta, ctx);

    // ¿Avanzar, quedarse a distancia o retroceder?
    let moveSign = (waypoint && !inReach) || dist > this.reach ? 1 : 0;
    if (ranged?.stopToShoot && los) {
      if (dist < ranged.minRange) moveSign = -1;
      else if (dist <= ranged.maxRange) moveSign = 0;
    }

    let faceX = dx;
    let faceZ = dz;
    if (moveSign > 0 && waypoint) {
      const wx = waypoint.x - this.pos.x;
      const wz = waypoint.z - this.pos.z;
      const wd = Math.hypot(wx, wz) || 1e-6;
      this.#move(delta, wx / wd, wz / wd, Infinity, 1, ctx.colliders);
      if (!los) [faceX, faceZ] = [wx, wz]; // mira hacia donde va salvo que te esté apuntando
    } else if (moveSign !== 0) {
      const maxStep = moveSign > 0 ? dist - this.reach : Infinity;
      this.#move(delta, dx / dist, dz / dist, maxStep, moveSign, ctx.colliders);
    }

    // Orientarse y botar al andar.
    this.root.position.set(this.pos.x, this.y, this.pos.z);
    this.root.rotation.y = Math.atan2(faceX, faceZ);
    const bob = moveSign !== 0 ? Math.abs(Math.sin(this.age * this.speed * 2.5)) * 0.12 : 0;
    this.model.position.y = bob * this.def.scale;

    // Ataque a distancia.
    if (ranged && los && dist <= ranged.maxRange && dist >= ranged.minRange && this.rangedCooldown.tryTrigger()) {
      this.#shoot(ctx, ranged);
    }

    // Cuerpo a cuerpo.
    if (inReach && this.attack.tryTrigger()) {
      ctx.melee(this, this.def.damage, this.def.knockback);
    }
  }

  /**
   * Ruta A* hacia el jugador: la recalcula si el jugador cambió de celda (o cada cierto
   * tiempo) y quedan búsquedas en este frame. Devuelve el punto al que dirigirse o null
   * si no hay ruta o ya se acabó (entonces va directo).
   */
  #followPath(delta, ctx) {
    const { nav, player } = ctx;
    this.repathTimer -= delta;
    const goal = nav.indexAt(player.x, player.z);
    const due =
      this.path === null ||
      (this.repathTimer <= 0 && (goal !== this.goalCell || this.repathTimer <= -NAV.maxPathAge));
    if (due && ctx.requestPath()) {
      const from = { x: this.pos.x, y: this.y, z: this.pos.z };
      const to = { x: player.x, y: ctx.playerFeet, z: player.z };
      this.path = nav.findPath(from, to) ?? []; // [] = sin ruta; no reintentar hasta el temporizador
      this.pathIndex = 0;
      this.goalCell = goal;
      this.repathTimer = NAV.repathMin + Math.random() * NAV.repathJitter;
    }

    const path = this.path;
    if (!path || this.pathIndex >= path.length) return null;
    const wp = path[this.pathIndex];
    const reached = Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < NAV.waypointReach;
    // Atajo: si ya se ve en línea recta el siguiente punto, se salta este.
    const next = path[this.pathIndex + 1];
    if (reached || (next && nav.lineWalkable(this.pos, next))) this.pathIndex++;
    return path[this.pathIndex] ?? null;
  }

  #move(delta, dirX, dirZ, maxStep, sign, colliders) {
    dirX *= sign;
    dirZ *= sign;

    if (sign > 0 && this.avoidTimer > 0) {
      // Rodear: sobre todo de lado, algo hacia el jugador.
      this.avoidTimer -= delta;
      const sx = -dirZ * this.avoidSide + dirX * 0.3;
      const sz = dirX * this.avoidSide + dirZ * 0.3;
      const len = Math.hypot(sx, sz);
      dirX = sx / len;
      dirZ = sz / len;
    }

    const step = Math.max(0, Math.min(this.speed * delta, maxStep));
    const next = moveCircle(this.pos, dirX * step, dirZ * step, this.radius, colliders, this.y);
    const moved = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
    this.pos.x = next.x;
    this.pos.z = next.z;

    if (sign > 0 && this.avoidTimer <= 0 && step > 1e-4 && moved < step * 0.3) {
      this.avoidTimer = 0.5 + Math.random() * 0.5;
      this.avoidSide = Math.random() < 0.5 ? -1 : 1;
    }
  }

  #shoot(ctx, ranged) {
    const s = this.def.scale;
    const yaw = this.root.rotation.y;
    this._origin.set(
      this.pos.x + Math.sin(yaw) * 0.6 * s,
      this.y + MOUTH_Y * s + this.model.position.y,
      this.pos.z + Math.cos(yaw) * 0.6 * s,
    );
    // Apunta al pecho del jugador.
    const targetY = ctx.playerY - 0.5;
    for (let i = 0; i < ranged.volley; i++) {
      const offset = (i - (ranged.volley - 1) / 2) * ranged.spread;
      this._dir.set(ctx.player.x - this._origin.x, targetY - this._origin.y, ctx.player.z - this._origin.z);
      this._dir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, offset).normalize();
      ctx.shoot(this._origin, this._dir, ranged);
    }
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
