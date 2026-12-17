// Cálculos de las explosiones, sin Three.js.

/**
 * Daño a `distance` metros del centro (ya descontado el radio del objetivo):
 * máximo en el centro y bajando en línea recta hasta 0 en el borde. Redondea hacia arriba.
 */
export function blastDamage(maxDamage, distance, radius) {
  if (distance >= radius) return 0;
  return Math.ceil(maxDamage * (1 - Math.max(0, distance) / radius));
}

/** Distancia 3D entre {x, y, z} menos el radio del objetivo (nunca negativa). */
export function blastDistance(center, target, targetRadius = 0) {
  const d = Math.hypot(target.x - center.x, target.y - center.y, target.z - center.z);
  return Math.max(0, d - targetRadius);
}
