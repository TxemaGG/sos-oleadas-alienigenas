// Colisiones en planta (XZ) entre círculos y cajas alineadas a ejes.
// Funciones puras: no dependen de Three.js para poder probarlas con Vitest.

/** Crea una AABB a partir de su centro y tamaño (ancho en X, fondo en Z). */
export function aabbFromCenter(x, z, width, depth) {
  return {
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2,
  };
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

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

function resolveAgainstAll(x, z, r, boxes) {
  let hit = false;
  for (const box of boxes) {
    const res = resolveCircleAabb(x, z, r, box);
    if (res.hit) {
      x = res.x;
      z = res.z;
      hit = true;
    }
  }
  return { x, z, hit };
}

/**
 * ¿El segmento (x1,z1)→(x2,z2) atraviesa la caja? Método de las franjas (slab).
 * Sirve para la línea de visión en planta.
 */
export function segmentIntersectsAabb(x1, z1, x2, z2, box) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tMin = 0;
  let tMax = 1;
  for (const [p, d, min, max] of [[x1, dx, box.minX, box.maxX], [z1, dz, box.minZ, box.maxZ]]) {
    if (Math.abs(d) < 1e-12) {
      if (p < min || p > max) return false; // paralelo y fuera de la franja
    } else {
      let t1 = (min - p) / d;
      let t2 = (max - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return false;
    }
  }
  return true;
}

/** ¿Hay vía libre en planta entre a y b? */
export function hasLineOfSight(a, b, boxes) {
  return !boxes.some((box) => segmentIntersectsAabb(a.x, a.z, b.x, b.z, box));
}

/** ¿El punto 3D está dentro de la caja? La altura llega de 0 a box.maxY (infinita si no hay). */
export function pointInAabb3(x, y, z, box) {
  return (
    x >= box.minX && x <= box.maxX &&
    z >= box.minZ && z <= box.maxZ &&
    y >= 0 && y <= (box.maxY ?? Infinity)
  );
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
 * Devuelve la nueva posición {x, z}.
 */
export function moveCircle(pos, dx, dz, r, boxes) {
  let x = pos.x;
  let z = pos.z;

  x += dx;
  ({ x, z } = resolveAgainstAll(x, z, r, boxes));

  z += dz;
  ({ x, z } = resolveAgainstAll(x, z, r, boxes));

  return { x, z };
}
