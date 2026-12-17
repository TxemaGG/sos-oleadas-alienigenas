// Zonas del cuerpo de los monstruos (modelo a escala 1, pies en y = 0).
// Cada tipo define en MONSTER_TYPES[tipo].look.headY desde qué altura empieza su cabeza;
// HEAD_Y es el valor por defecto.

export const HEAD_Y = 0.95;

/** ¿Un impacto a altura hitY es en la cabeza? baseY = altura actual de los pies (bote). */
export function isHeadshot(hitY, baseY, scale, headY = HEAD_Y) {
  return hitY - baseY >= headY * scale;
}
