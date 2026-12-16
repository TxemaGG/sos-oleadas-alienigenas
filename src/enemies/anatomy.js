// Zonas del cuerpo de los monstruos (modelo a escala 1, pies en y = 0).
// Los ojos están a 1.1 m y el cuerpo llega a 1.5 m: la "cabeza" empieza a 0.95 m.

export const HEAD_Y = 0.95;

/** ¿Un impacto a altura hitY es en la cabeza? baseY = altura actual de los pies (bote). */
export function isHeadshot(hitY, baseY, scale) {
  return hitY - baseY >= HEAD_Y * scale;
}
