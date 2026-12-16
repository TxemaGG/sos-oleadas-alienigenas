// Matemática de los disparos instantáneos, sin Three.js (vectores como {x, y, z}).

/**
 * Dirección aleatoria dentro de un cono de semiángulo `spread` (radianes) alrededor de forward.
 * right y up deben ser perpendiculares a forward y unitarios (la base de la cámara).
 * Reparto uniforme sobre el disco: no se concentra en el centro ni en el borde.
 */
export function spreadDirection(forward, right, up, spread, rng = Math.random) {
  if (spread <= 0) return { ...forward };
  const r = Math.tan(spread) * Math.sqrt(rng());
  const theta = rng() * Math.PI * 2;
  const ox = Math.cos(theta) * r;
  const oy = Math.sin(theta) * r;
  const x = forward.x + right.x * ox + up.x * oy;
  const y = forward.y + right.y * ox + up.y * oy;
  const z = forward.z + right.z * ox + up.z * oy;
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
}

/**
 * Recorre las intersecciones de un rayo (ordenadas por distancia) y decide qué recibe la bala.
 * findHandler(object) devuelve el manejador del objetivo o null si es escenario.
 * Cada objetivo cuenta una sola vez aunque el rayo toque varias de sus piezas.
 * El escenario detiene la bala (blocker); maxTargets limita cuántos objetivos atraviesa.
 */
export function collectHits(intersections, findHandler, maxTargets) {
  const targets = [];
  const seen = new Set();
  for (const hit of intersections) {
    const handler = findHandler(hit.object);
    if (!handler) return { targets, blocker: hit };
    if (seen.has(handler)) continue;
    seen.add(handler);
    targets.push({ hit, handler });
    if (targets.length >= maxTargets) break;
  }
  return { targets, blocker: null };
}

/** Siguiente índice al girar la rueda (dir = ±1), dando la vuelta. */
export function cycleIndex(index, dir, count) {
  return (((index + dir) % count) + count) % count;
}
