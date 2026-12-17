// Mapa del nivel como datos puros (sin Three.js) para poder validarlo con tests.
// Ejes: X hacia el este, Z hacia el sur (norte = -Z). El jugador empieza en (0, 0).
//
// Distribución: dos plataformas elevadas en esquinas opuestas (NE y SO), cada una con una
// rampa y una escalera; dos bloques de pasillos (NO y SE); coberturas en el centro.
// La mitad SO/SE es la simétrica de NE/NO respecto al centro.
import { LEVEL } from '../config.js';
import { makeBox, makeRamp } from '../systems/collision.js';

export const PLATFORM_HEIGHT = 2.5;
const PARAPET = 0.9; // altura del pretil sobre la plataforma: no se sube andando
const STAIR_RISERS = 8; // 0,3125 m por peldaño, menos que un escalón (PHYSICS.stepHeight)
const STAIR_DEPTH = 0.5;

const box = (kind, x, z, w, d, h) => ({ kind, ...makeBox(x, z, w, d, h) });

/** Simétrico respecto al centro del mapa: (x, z) → (-x, -z). */
function mirror(c) {
  const out = { ...c, minX: -c.maxX, maxX: -c.minX, minZ: -c.maxZ, maxZ: -c.minZ };
  if (c.slope) out.slope = { ...c.slope, y0: c.slope.y1, y1: c.slope.y0 };
  return out;
}

/**
 * Escalera que baja desde el borde de una plataforma. Peldaños de x0 a x1 (en X),
 * empezando en z = zStart y avanzando en `dir` (+1 = hacia el sur).
 */
function stairs(x0, x1, zStart, dir, height) {
  const steps = [];
  for (let k = 1; k < STAIR_RISERS; k++) {
    const za = zStart + dir * (k - 1) * STAIR_DEPTH;
    const zb = za + dir * STAIR_DEPTH;
    steps.push({
      kind: 'stairs',
      minX: x0,
      maxX: x1,
      minZ: Math.min(za, zb),
      maxZ: Math.max(za, zb),
      maxY: height * (1 - k / STAIR_RISERS),
    });
  }
  return steps;
}

/** Mitad norte/este del mapa; la otra mitad es su simétrica. */
function half() {
  const H = PLATFORM_HEIGHT;
  const top = H + PARAPET;
  return [
    // Plataforma NE: x 10..20, z -20..-12.
    box('platform', 15, -16, 10, 8, H),
    // Rampa al oeste: sube hacia +X hasta el borde de la plataforma.
    { kind: 'ramp', ...makeRamp(2, 10, -18, -15, 'x', 0, H) },
    // Escalera al sur, de x 15 a 18.
    ...stairs(15, 18, -12, 1, H),
    // Pretiles: norte entero y la mitad norte del lado este.
    box('parapet', 15, -19.85, 10, 0.3, top),
    box('parapet', 19.85, -17.35, 0.3, 4.7, top),

    // Pasillos NO: muros de 3 m en L.
    box('corridor', -16, -20.7, 16, 0.6, 3),
    box('corridor', -18, -15.3, 12, 0.6, 3),
    box('corridor', -12.3, -10.5, 0.6, 9, 3),

    // Coberturas del centro.
    box('crate', -5, -4, 2, 2, 1.5),
    box('crate', 9, -3, 2, 2, 1.5),
    box('concrete', 0, -9, 6, 0.6, 2),
    box('concrete', 18, 0, 1.5, 6, 2),
  ];
}

function perimeter() {
  const { size, wallHeight: h, wallThickness: t } = LEVEL;
  const edge = size / 2 + t / 2;
  const span = size + t * 2;
  return [
    box('wall', 0, -edge, span, t, h), // norte
    box('wall', 0, edge, span, t, h), // sur
    box('wall', -edge, 0, t, size, h), // oeste
    box('wall', edge, 0, t, size, h), // este
  ];
}

// Barriles explosivos [x, z] de la mitad norte/este; la otra mitad es su simétrica.
const BARRELS_HALF = [
  [8, -8],
  [14, -15], // encima de la plataforma NE
  [-16, -18], // dentro del pasillo NO
  [-3, -12],
  [22, -3],
];

/** Posiciones [x, z] de todos los barriles. */
export const BARREL_SPOTS = [...BARRELS_HALF, ...BARRELS_HALF.map(([x, z]) => [-x, -z])];

/** Colisionadores del nivel: cajas y rampas, cada uno con `kind` para elegir el material. */
export function buildMap() {
  const north = half();
  return [...perimeter(), ...north, ...north.map(mirror)];
}
