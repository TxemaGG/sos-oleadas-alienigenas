// Colisiones entre círculos (en planta, XZ) y cajas alineadas a ejes con altura.
// Funciones puras: no dependen de Three.js para poder probarlas con Vitest.
//
// Una caja va del suelo (y = 0) hasta su cara superior. La cara superior es plana
// (maxY) o, en las rampas, sube en línea recta a lo largo de un eje (slope).
// Si se pasa la altura de los pies, lo que está a menos de un escalón se puede pisar
// y no bloquea: así se suben rampas, escaleras y plataformas.
import { PHYSICS } from '../config.js';

/** Crea una AABB a partir de su centro y tamaño (ancho en X, fondo en Z). */
export function aabbFromCenter(x, z, width, depth) {
  return {
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2,
  };
}

/** Caja de altura `height` con la cara superior plana. */
export function makeBox(x, z, width, depth, height) {
  return { ...aabbFromCenter(x, z, width, depth), maxY: height };
}

/**
 * Rampa: la cara superior sube en línea recta a lo largo de `axis` ('x' o 'z').
 * y0 es la altura en el borde mínimo de ese eje e y1 en el máximo.
 */
export function makeRamp(minX, maxX, minZ, maxZ, axis, y0, y1) {
  return { minX, maxX, minZ, maxZ, maxY: Math.max(y0, y1), slope: { axis, y0, y1 } };
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/** Altura de la cara superior de la caja en (x, z) (se recorta a los bordes). Sin maxY: infinita. */
export function surfaceY(box, x, z) {
  const s = box.slope;
  if (!s) return box.maxY ?? Infinity;
  const [v, min, max] = s.axis === 'x' ? [x, box.minX, box.maxX] : [z, box.minZ, box.maxZ];
  const t = clamp((v - min) / (max - min), 0, 1);
  return s.y0 + (s.y1 - s.y0) * t;
}

/** ¿El círculo (cx, cz, r) solapa la caja? Tocar justo el borde no cuenta. */
export function circleIntersectsAabb(cx, cz, r, box) {
  const dx = cx - clamp(cx, box.minX, box.maxX);
  const dz = cz - clamp(cz, box.minZ, box.maxZ);
  return dx * dx + dz * dz < r * r;
}

/**
 * Devuelve la posición del centro del círculo empujada fuera de la caja.
 * Si no hay solape devuelve la misma posición con hit = false.
 */
export function resolveCircleAabb(cx, cz, r, box) {
  const qx = clamp(cx, box.minX, box.maxX);
  const qz = clamp(cz, box.minZ, box.maxZ);
  const dx = cx - qx;
  const dz = cz - qz;
  const d2 = dx * dx + dz * dz;

  if (d2 >= r * r) return { x: cx, z: cz, hit: false };

  if (d2 > 0) {
    // Centro fuera de la caja: empujar desde el punto más cercano.
    const d = Math.sqrt(d2);
    return { x: qx + (dx / d) * r, z: qz + (dz / d) * r, hit: true };
  }

  // Centro dentro de la caja: salir por el lado de menor penetración.
  const exits = [
    { dist: cx - box.minX, x: box.minX - r, z: cz },
    { dist: box.maxX - cx, x: box.maxX + r, z: cz },
    { dist: cz - box.minZ, x: cx, z: box.minZ - r },
    { dist: box.maxZ - cz, x: cx, z: box.maxZ + r },
  ];
  const best = exits.reduce((a, b) => (b.dist < a.dist ? b : a));
  return { x: best.x, z: best.z, hit: true };
}

/**
 * ¿La caja frena a un círculo cuyos pies están a feetY? Se mira la altura de la caja en
 * su punto más cercano al centro: si se puede subir de un paso, no frena.
 */
function blocksAt(box, cx, cz, feetY, step) {
  if (feetY === -Infinity) return true;
  const qx = clamp(cx, box.minX, box.maxX);
  const qz = clamp(cz, box.minZ, box.maxZ);
  return surfaceY(box, qx, qz) > feetY + step;
}

function resolveAgainstAll(x, z, r, boxes, feetY, step) {
  let hit = false;
  for (const box of boxes) {
    if (!circleIntersectsAabb(x, z, r, box) || !blocksAt(box, x, z, feetY, step)) continue;
    const res = resolveCircleAabb(x, z, r, box);
    x = res.x;
    z = res.z;
    hit = true;
  }
  return { x, z, hit };
}

/** Intervalo [tMin, tMax] del segmento (x1,z1)→(x2,z2) dentro de la caja en planta, o null. */
function clipSegment(x1, z1, x2, z2, box) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tMin = 0;
  let tMax = 1;
  for (const [p, d, min, max] of [[x1, dx, box.minX, box.maxX], [z1, dz, box.minZ, box.maxZ]]) {
    if (Math.abs(d) < 1e-12) {
      if (p < min || p > max) return null; // paralelo y fuera de la franja
    } else {
      let t1 = (min - p) / d;
      let t2 = (max - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return [tMin, tMax];
}

/**
 * ¿El segmento (x1,z1)→(x2,z2) atraviesa la caja? Método de las franjas (slab).
 * Sirve para la línea de visión en planta.
 */
export function segmentIntersectsAabb(x1, z1, x2, z2, box) {
  return clipSegment(x1, z1, x2, z2, box) !== null;
}

/** ¿Hay vía libre en planta entre a y b? */
export function hasLineOfSight(a, b, boxes) {
  return !boxes.some((box) => segmentIntersectsAabb(a.x, a.z, b.x, b.z, box));
}

/**
 * ¿El segmento 3D a→b ({x, y, z}) pasa por debajo de la cara superior de la caja?
 * Dentro de la caja tanto la altura del segmento como la de la cara (plana o rampa)
 * cambian en línea recta, así que basta con mirar la entrada y la salida.
 */
export function segmentBlockedByBox(a, b, box) {
  const clip = clipSegment(a.x, a.z, b.x, b.z, box);
  if (!clip) return false;
  return clip.some((t) => {
    const y = a.y + (b.y - a.y) * t;
    return y < surfaceY(box, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
  });
}

/** ¿Hay vía libre en 3D entre a y b? Se puede ver por encima de coberturas bajas. */
export function hasLineOfSight3(a, b, boxes) {
  return !boxes.some((box) => segmentBlockedByBox(a, b, box));
}

/** ¿El punto 3D está dentro de la caja? La altura va de 0 a la cara superior en ese punto. */
export function pointInAabb3(x, y, z, box) {
  return (
    x >= box.minX && x <= box.maxX &&
    z >= box.minZ && z <= box.maxZ &&
    y >= 0 && y <= surfaceY(box, x, z)
  );
}

/**
 * Altura del suelo bajo (x, z) para unos pies a feetY: la cara más alta que no quede
 * por encima de un escalón (lo que está más arriba es una pared, no suelo). 0 = el suelo.
 */
export function groundHeight(x, z, feetY, boxes, step = PHYSICS.stepHeight) {
  let ground = 0;
  for (const box of boxes) {
    if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) continue;
    const s = surfaceY(box, x, z);
    if (s <= feetY + step && s > ground) ground = s;
  }
  return ground;
}

/**
 * Separa dos círculos solapados ({x, z} mutables). ratio es la parte del empuje
 * que absorbe a (1 = solo se mueve a, 0.5 = a partes iguales). Devuelve si había solape.
 */
export function separateCircles(a, ra, b, rb, ratio = 0.5) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const d = Math.hypot(dx, dz);
  const minDist = ra + rb;
  if (d >= minDist) return false;
  const overlap = minDist - d;
  // Centros coincidentes: cualquier dirección vale, se usa +X.
  const nx = d === 0 ? 1 : dx / d;
  const nz = d === 0 ? 0 : dz / d;
  a.x += nx * overlap * ratio;
  a.z += nz * overlap * ratio;
  b.x -= nx * overlap * (1 - ratio);
  b.z -= nz * overlap * (1 - ratio);
  return true;
}

/**
 * Mueve un círculo desde pos ({x, z}) con desplazamiento (dx, dz) resolviendo
 * colisiones por ejes por separado, de modo que se desliza a lo largo de paredes.
 * feetY: altura de los pies; sin ella toda caja bloquea (colisión solo en planta).
 * Devuelve la nueva posición {x, z}.
 */
export function moveCircle(pos, dx, dz, r, boxes, feetY = -Infinity, step = PHYSICS.stepHeight) {
  let x = pos.x;
  let z = pos.z;

  x += dx;
  ({ x, z } = resolveAgainstAll(x, z, r, boxes, feetY, step));

  z += dz;
  ({ x, z } = resolveAgainstAll(x, z, r, boxes, feetY, step));

  return { x, z };
}

/**
 * Avanza la altura de un cuerpo { y (pies), vy, onGround } hacia el suelo `ground`.
 * Si está apoyado y el suelo baja poco (rampa, escalón) se pega a él en vez de caer;
 * si el suelo sube un escalón, lo sube. En otro caso, gravedad.
 */
export function updateVertical(body, ground, delta, gravity, snapDown = PHYSICS.snapDown) {
  if (body.onGround && body.vy <= 0 && body.y - ground <= snapDown) {
    body.y = ground;
    body.vy = 0;
    return;
  }
  body.vy -= gravity * delta;
  body.y += body.vy * delta;
  if (body.y <= ground) {
    body.y = ground;
    body.vy = 0;
    body.onGround = true;
  } else {
    body.onGround = false;
  }
}
