import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Modelos alienígenas hechos con formas geométricas (escala 1, pies en y = 0, mirando a +Z).
// Cada constructor devuelve un "rig":
//   { group, flashMats, glowColor, mouth: {y, z}, animate(params) }
// animate recibe { t, delta, walk (0..1), stride (fase de los pasos), attack (0..1, golpe en
// curso), charge (0..1, carga del disparo), health (0..1) } y mueve las piezas.

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();

// Geometrías unitarias compartidas: cada pieza las escala.
const UNIT = {
  sphere: new THREE.SphereGeometry(1, 18, 12),
  cone: new THREE.ConeGeometry(1, 1, 10), // alto 1 centrado: la punta en +0.5
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  taper: new THREE.CylinderGeometry(0.55, 1, 1, 10), // más estrecho arriba
};

// Materiales comunes a todos los monstruos.
const SHARED = {
  bone: new THREE.MeshStandardMaterial({ color: 0xd9ceb4, roughness: 0.45 }),
  void: new THREE.MeshStandardMaterial({ color: 0x07060a, roughness: 0.3 }),
};

const TAU = Math.PI * 2;

/** Malla con una geometría unitaria, posición, escala y giro (Euler XYZ). */
function mesh(geo, mat, pos, scale, rot = [0, 0, 0], shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = shadow;
  return m;
}

/** Cilindro (o cono truncado) de radio r entre los puntos a y b. */
function segment(a, b, r, mat, { geo = UNIT.cyl, shadow = true } = {}) {
  const dir = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const m = new THREE.Mesh(geo, mat);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.scale.set(r, len, r);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = shadow;
  return m;
}

/** Pincho (cono) que nace en `base` y apunta hacia `dir`. */
function spike(base, dir, length, r, mat, shadow = false) {
  const d = new THREE.Vector3(...dir).normalize();
  const m = new THREE.Mesh(UNIT.cone, mat);
  m.position.set(base[0] + d.x * length / 2, base[1] + d.y * length / 2, base[2] + d.z * length / 2);
  m.scale.set(r, length, r);
  m.quaternion.setFromUnitVectors(UP, d);
  m.castShadow = shadow;
  return m;
}

/** Grupo vacío que sirve de articulación (se gira para mover lo que cuelga de él). */
function pivot(x, y, z, ...children) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (children.length) g.add(...children);
  return g;
}

/** Ojo o detalle luminoso (sin sombra). */
const glowDot = (mat, pos, r) => mesh(UNIT.sphere, mat, pos, [r, r, r], [0, 0, 0], false);

function makeMaterials(look) {
  const skinColor = new THREE.Color(look.skin).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.03);
  return {
    skin: new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.35, metalness: 0.15 }),
    glow: new THREE.MeshStandardMaterial({
      color: look.glow, emissive: look.glow, emissiveIntensity: 1.5, roughness: 0.3,
    }),
  };
}

/** Golpe: 0 → 1 → 0 a lo largo del ataque. */
const swing = (attack) => Math.sin(attack * Math.PI);

// ---------------------------------------------------------------------------
// Acechador (grunt): encorvado, cráneo alargado, tres ojos, mandíbula partida, garras.
function grunt(look) {
  const { skin, glow } = makeMaterials(look);
  const group = new THREE.Group();

  const legs = [-1, 1].map((side) => pivot(side * 0.2, 0.55, -0.02,
    segment([0, 0, 0], [0, -0.28, 0.07], 0.09, skin),
    segment([0, -0.28, 0.07], [0, -0.52, -0.03], 0.07, skin),
    mesh(UNIT.sphere, skin, [0, -0.53, 0.04], [0.08, 0.04, 0.15]),
  ));

  const torso = mesh(UNIT.sphere, skin, [0, 0.95, 0], [0.4, 0.48, 0.32], [0.35, 0, 0]);
  const spines = [0, 1, 2].map((k) => spike([0, 1.22 - k * 0.2, -0.2 - k * 0.05], [0, 0.7, -1], 0.16, 0.035, SHARED.bone));

  const head = pivot(0, 1.3, 0.22,
    mesh(UNIT.sphere, skin, [0, 0.1, -0.16], [0.19, 0.18, 0.38], [-0.6, 0, 0]), // cráneo hacia atrás
    mesh(UNIT.sphere, skin, [0, 0, 0.05], [0.18, 0.16, 0.19]), // cara
    glowDot(glow, [-0.08, 0.04, 0.2], 0.042),
    glowDot(glow, [0.08, 0.04, 0.2], 0.042),
    glowDot(glow, [0, 0.12, 0.18], 0.036),
  );
  const jaws = [-1, 1].map((side) => {
    const jaw = pivot(side * 0.06, -0.08, 0.14,
      spike([0, 0, 0], [side * 0.2, -0.35, 1], 0.22, 0.05, skin, true),
      spike([side * 0.01, -0.03, 0.08], [0, -1, 0.3], 0.08, 0.015, SHARED.bone),
      spike([side * 0.02, -0.05, 0.15], [0, -1, 0.3], 0.07, 0.013, SHARED.bone),
    );
    head.add(jaw);
    return jaw;
  });

  const arms = [-1, 1].map((side) => {
    const hand = [side * 0.05, -0.72, 0.16];
    return pivot(side * 0.4, 1.12, 0.12,
      segment([0, 0, 0], [side * 0.08, -0.36, 0.04], 0.07, skin),
      segment([side * 0.08, -0.36, 0.04], hand, 0.055, skin),
      ...[-1, 0, 1].map((k) => spike(hand, [side * 0.1 + k * 0.25, -1, 0.45], 0.2, 0.025, SHARED.bone)),
    );
  });

  group.add(...legs, torso, ...spines, head, ...arms);

  return {
    group,
    flashMats: [skin],
    glowColor: look.glow,
    mouth: { y: 1.2, z: 0.45 },
    animate({ t, walk, stride, attack }) {
      const s = Math.sin(stride);
      const hit = swing(attack);
      legs[0].rotation.x = s * 0.6 * walk;
      legs[1].rotation.x = -s * 0.6 * walk;
      arms[0].rotation.x = -s * 0.45 * walk - hit * 1.7;
      arms[1].rotation.x = s * 0.45 * walk - hit * 1.7;
      const open = 0.12 + hit * 0.55 + Math.sin(t * 2.3) * 0.04;
      jaws[0].rotation.y = -open;
      jaws[1].rotation.y = open;
      head.rotation.x = Math.sin(t * 1.7) * 0.06 - hit * 0.25;
      glow.emissiveIntensity = 1.4 + Math.sin(t * 3) * 0.4;
    },
  };
}

// ---------------------------------------------------------------------------
// Corredor: arácnido bajo de cuatro patas con un único ojo enorme y cola.
function runner(look) {
  const { skin, glow } = makeMaterials(look);
  const group = new THREE.Group();

  const body = pivot(0, 0, 0,
    mesh(UNIT.sphere, skin, [0, 0.8, 0], [0.32, 0.24, 0.42]),
    spike([0, 0.82, -0.36], [0, 0.35, -1], 0.5, 0.13, skin, true), // cola
    glowDot(glow, [0, 0.86, 0.34], 0.15),
    mesh(UNIT.cyl, SHARED.void, [0, 0.86, 0.485], [0.022, 0.2, 0.01], [0, 0, 0], false), // pupila
    spike([-0.1, 0.68, 0.36], [-0.2, -0.6, 1], 0.16, 0.03, SHARED.bone),
    spike([0.1, 0.68, 0.36], [0.2, -0.6, 1], 0.16, 0.03, SHARED.bone),
  );

  const legs = [];
  for (const side of [-1, 1]) {
    for (const front of [1, -1]) {
      const fz = front * 0.18;
      const knee = [side * 0.32, 0.28, front * 0.12];
      const foot = [side * 0.5, -0.8, front * 0.28];
      const leg = pivot(side * 0.22, 0.8, fz,
        segment([0, 0, 0], knee, 0.04, skin),
        segment(knee, foot, 0.028, skin),
      );
      leg.userData.phase = side === front ? 0 : Math.PI; // patas en diagonal a la vez
      legs.push(leg);
    }
  }
  group.add(body, ...legs);

  return {
    group,
    flashMats: [skin],
    glowColor: look.glow,
    mouth: { y: 0.7, z: 0.45 },
    animate({ t, walk, stride, attack }) {
      for (const leg of legs) {
        const s = Math.sin(stride * 1.6 + leg.userData.phase);
        leg.rotation.y = s * 0.45 * walk;
        leg.rotation.z = Math.max(0, s) * 0.25 * walk * Math.sign(leg.position.x);
      }
      body.position.y = Math.abs(Math.sin(stride * 1.6)) * 0.04 * walk;
      body.rotation.x = -swing(attack) * 0.35; // embiste con la cabeza
      glow.emissiveIntensity = 1.6 + Math.sin(t * 5) * 0.5;
    },
  };
}

// ---------------------------------------------------------------------------
// Tanque: mole con caparazón de placas, cabeza hundida, racimo de ojos y brazos-maza.
function tank(look) {
  const { skin, glow } = makeMaterials(look);
  const shell = new THREE.MeshStandardMaterial({ color: look.shell, roughness: 0.3, metalness: 0.35 });
  const group = new THREE.Group();

  const legs = [-1, 1].map((side) => pivot(side * 0.3, 0.45, 0,
    segment([0, 0, 0], [0, -0.42, 0.04], 0.15, skin),
    mesh(UNIT.sphere, skin, [0, -0.43, 0.08], [0.15, 0.06, 0.2]),
  ));

  const parts = [mesh(UNIT.sphere, skin, [0, 0.88, 0], [0.62, 0.55, 0.5])];
  for (let k = 0; k < 4; k++) {
    parts.push(mesh(UNIT.sphere, shell, [0, 1.22 - k * 0.14, -0.04 - k * 0.16], [0.62 - k * 0.05, 0.15, 0.3], [-0.45 - k * 0.3, 0, 0]));
    parts.push(spike([0, 1.33 - k * 0.15, -0.08 - k * 0.18], [0, 1, -0.4 - k * 0.35], 0.3 - k * 0.03, 0.07, SHARED.bone, true));
  }
  for (const side of [-1, 1]) {
    parts.push(mesh(UNIT.sphere, shell, [side * 0.55, 1.12, 0.02], [0.24, 0.16, 0.26], [0, 0, side * 0.5])); // hombreras
    parts.push(spike([side * 0.62, 1.2, 0], [side, 0.8, -0.2], 0.22, 0.06, SHARED.bone));
  }
  // Cabeza hundida entre los hombros con un racimo de ojos.
  parts.push(mesh(UNIT.sphere, skin, [0, 1.0, 0.42], [0.24, 0.2, 0.2]));
  const eyes = [[-0.1, 0.05, 0.035], [0.1, 0.05, 0.035], [0, 0.11, 0.03], [-0.05, -0.02, 0.03],
    [0.05, -0.02, 0.03], [-0.17, 0, 0.025], [0.17, 0, 0.025]];
  for (const [x, y, r] of eyes) parts.push(glowDot(glow, [x, 1.02 + y, 0.6 - Math.abs(x) * 0.3], r));

  const arms = [-1, 1].map((side) => {
    const fist = [side * 0.06, -0.62, 0.14];
    return pivot(side * 0.68, 1.05, 0.05,
      segment([0, 0, 0], [side * 0.05, -0.42, 0.1], 0.14, skin),
      mesh(UNIT.sphere, skin, fist, [0.21, 0.21, 0.21]),
      spike(fist, [side, -0.3, 0.3], 0.16, 0.05, SHARED.bone),
      spike(fist, [0, -1, 0.5], 0.16, 0.05, SHARED.bone),
      spike(fist, [side * 0.3, 0.2, 1], 0.16, 0.05, SHARED.bone),
    );
  });
  group.add(...legs, ...parts, ...arms);

  return {
    group,
    flashMats: [skin, shell],
    glowColor: look.glow,
    mouth: { y: 0.95, z: 0.55 },
    animate({ t, walk, stride, attack }) {
      const s = Math.sin(stride * 0.8);
      const hit = swing(attack);
      legs[0].rotation.x = s * 0.35 * walk;
      legs[1].rotation.x = -s * 0.35 * walk;
      arms[0].rotation.x = -s * 0.3 * walk - hit * 2.2; // golpe con las dos mazas
      arms[1].rotation.x = s * 0.3 * walk - hit * 2.2;
      group.rotation.z = s * 0.04 * walk; // se bambolea
      glow.emissiveIntensity = 1.5 + Math.sin(t * 2) * 0.5;
    },
  };
}

// ---------------------------------------------------------------------------
// Escupidor: cuerpo bulboso, saco de ácido que se hincha antes de disparar, tentáculos, trompa.
function spitter(look) {
  const { skin, glow } = makeMaterials(look);
  const sacMat = new THREE.MeshStandardMaterial({
    color: look.sac, emissive: look.sac, emissiveIntensity: 0.9,
    transparent: true, opacity: 0.75, roughness: 0.15,
  });
  const group = new THREE.Group();

  const body = mesh(UNIT.sphere, skin, [0, 0.82, 0], [0.42, 0.46, 0.42]);
  const sac = mesh(UNIT.sphere, sacMat, [0, 1.06, -0.3], [0.3, 0.34, 0.28], [0, 0, 0], false);
  body.userData.animated = sac.userData.animated = true; // se escalan: no se fusionan
  const trunk = segment([0, 0.82, 0.36], [0, 0.76, 0.72], 0.1, skin, { geo: UNIT.taper });
  const parts = [
    body, sac, trunk,
    glowDot(glow, [0, 0.76, 0.73], 0.045), // boca luminosa
    glowDot(glow, [-0.16, 1.02, 0.34], 0.05),
    glowDot(glow, [0.16, 1.02, 0.34], 0.05),
    glowDot(glow, [0, 1.12, 0.3], 0.03),
  ];

  const tentacles = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3;
    const cx = Math.sin(a);
    const cz = Math.cos(a);
    const mid = [cx * 0.1, -0.22, cz * 0.1];
    const tip = [cx * 0.06, -0.44, cz * 0.06];
    const t = pivot(cx * 0.26, 0.46, cz * 0.26,
      segment([0, 0, 0], mid, 0.055, skin),
      segment(mid, tip, 0.035, skin),
    );
    t.userData.phase = k * 1.1;
    tentacles.push(t);
  }
  group.add(...parts, ...tentacles);

  return {
    group,
    flashMats: [skin],
    glowColor: look.glow,
    mouth: { y: 0.76, z: 0.75 },
    animate({ t, walk, attack, charge }) {
      for (const tn of tentacles) {
        const p = t * (3 + walk * 3) + tn.userData.phase;
        tn.rotation.x = Math.sin(p) * (0.2 + walk * 0.25);
        tn.rotation.z = Math.cos(p * 0.8) * 0.2;
      }
      // El saco se hincha y brilla más según se acerca el disparo.
      const breath = Math.sin(t * 2.5) * 0.03;
      const k = 1 + charge * charge * 0.4 + breath;
      sac.scale.set(0.3 * k, 0.34 * k, 0.28 * k);
      sacMat.emissiveIntensity = 0.8 + charge * 1.6;
      body.scale.y = 0.46 * (1 + swing(attack) * 0.12);
      glow.emissiveIntensity = 1.4 + Math.sin(t * 3.5) * 0.4;
    },
  };
}

// ---------------------------------------------------------------------------
// Jefe: enorme, corona de púas, tentáculos en la boca y venas que laten más rápido herido.
function boss(look) {
  const { skin, glow } = makeMaterials(look);
  const group = new THREE.Group();

  const legs = [-1, 1].map((side) => pivot(side * 0.3, 0.5, 0,
    segment([0, 0, 0], [0, -0.25, 0.08], 0.14, skin),
    segment([0, -0.25, 0.08], [0, -0.49, -0.02], 0.12, skin),
    mesh(UNIT.sphere, skin, [0, -0.5, 0.06], [0.13, 0.05, 0.2]),
  ));

  const parts = [mesh(UNIT.sphere, skin, [0, 0.88, 0], [0.55, 0.55, 0.45], [0.2, 0, 0])];
  // Venas luminosas sobre el cuerpo.
  const veinDirs = [[0.6, 0.2, 0.8], [-0.6, 0.1, 0.8], [0.9, -0.2, 0.3], [-0.9, 0.3, 0.2], [0.3, 0.7, 0.6], [-0.3, -0.5, 0.8]];
  veinDirs.forEach(([x, y, z], i) => {
    const d = new THREE.Vector3(x, y, z).normalize();
    parts.push(mesh(UNIT.sphere, glow, [d.x * 0.55, 0.88 + d.y * 0.55, d.z * 0.45], [0.025, 0.2, 0.025], [0.4 * i, 0, 0.7 * (i - 2.5)], false));
  });

  const head = pivot(0, 1.34, 0.18, mesh(UNIT.sphere, skin, [0, 0, 0], [0.32, 0.28, 0.32]));
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU;
    const x = Math.sin(a);
    const z = Math.cos(a);
    head.add(spike([x * 0.22, 0.16, z * 0.2 - 0.04], [x * 0.55, 1, z * 0.55 - 0.25], 0.38 + (k % 2) * 0.12, 0.05, SHARED.bone, true));
  }
  head.add(
    glowDot(glow, [-0.12, 0.06, 0.27], 0.06),
    glowDot(glow, [0.12, 0.06, 0.27], 0.06),
    glowDot(glow, [-0.21, 0, 0.2], 0.035),
    glowDot(glow, [0.21, 0, 0.2], 0.035),
  );
  const tentacles = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    const cx = Math.cos(a);
    const mid = [cx * 0.05, -0.12, 0.12];
    const tip = [cx * 0.07, -0.3, 0.17];
    const tn = pivot(cx * 0.1, -0.15 + Math.sin(a) * 0.07, 0.25,
      segment([0, 0, 0], mid, 0.035, skin),
      segment(mid, tip, 0.022, skin),
    );
    tn.userData.phase = k * 1.3;
    head.add(tn);
    tentacles.push(tn);
  }

  const arms = [-1, 1].map((side) => {
    const hand = [side * 0.08, -0.8, 0.2];
    return pivot(side * 0.58, 1.08, 0.1,
      segment([0, 0, 0], [side * 0.1, -0.4, 0.05], 0.12, skin),
      segment([side * 0.1, -0.4, 0.05], hand, 0.1, skin),
      ...[-1, 0, 1].map((k) => spike(hand, [side * 0.1 + k * 0.3, -1, 0.5], 0.28, 0.035, SHARED.bone)),
    );
  });
  group.add(...legs, ...parts, head, ...arms);

  return {
    group,
    flashMats: [skin],
    glowColor: look.glow,
    mouth: { y: 1.19, z: 0.5 },
    animate({ t, walk, stride, attack, health }) {
      const s = Math.sin(stride * 0.8);
      const hit = swing(attack);
      legs[0].rotation.x = s * 0.4 * walk;
      legs[1].rotation.x = -s * 0.4 * walk;
      arms[0].rotation.x = -s * 0.35 * walk - hit * 1.9;
      arms[1].rotation.x = s * 0.35 * walk - hit * 1.9;
      head.rotation.x = Math.sin(t * 1.2) * 0.05 - hit * 0.2;
      for (const tn of tentacles) {
        const p = t * 2.5 + tn.userData.phase;
        tn.rotation.x = Math.sin(p) * 0.35;
        tn.rotation.z = Math.cos(p * 0.7) * 0.25;
      }
      // Latido: más rápido e intenso cuanta menos vida le queda.
      const rate = 2 + (1 - health) * 8;
      glow.emissiveIntensity = 1.1 + Math.max(0, Math.sin(t * rate)) * (0.8 + (1 - health) * 1.2);
    },
  };
}

const BUILDERS = { grunt, runner, tank, spitter, boss };

// Geometrías fusionadas por tipo: la primera vez se calculan y luego se reutilizan.
const mergedCache = new Map();

/**
 * Reduce las llamadas de dibujo: dentro de cada articulación (grupo), las piezas fijas con
 * el mismo material y la misma sombra se funden en una sola malla. Las piezas que se animan
 * por separado (userData.animated) y los grupos hijos se dejan como están. El orden de
 * recorrido es siempre el mismo para un tipo, así que la caché se lee en ese orden.
 */
function mergeStatic(group, cached) {
  const created = [];
  let index = 0;
  group.traverse((node) => {
    const buckets = new Map();
    for (const child of node.children) {
      if (!child.isMesh || child.userData.animated) continue;
      const key = `${child.material.uuid}|${child.castShadow}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(child);
    }
    for (const meshes of buckets.values()) {
      if (meshes.length < 2) continue;
      let geo = cached?.[index];
      if (!geo) {
        geo = mergeGeometries(meshes.map((m) => {
          m.updateMatrix();
          return m.geometry.clone().applyMatrix4(m.matrix);
        }));
        created.push(geo);
      }
      index++;
      const merged = new THREE.Mesh(geo, meshes[0].material);
      merged.castShadow = meshes[0].castShadow;
      node.remove(...meshes);
      node.add(merged);
    }
  });
  return created;
}

/** Construye el modelo del tipo `type` con su aspecto `look` (MONSTER_TYPES[type].look). */
export function buildModel(type, look) {
  const rig = BUILDERS[type](look);
  const cached = mergedCache.get(type);
  const created = mergeStatic(rig.group, cached);
  if (!cached) mergedCache.set(type, created);
  return rig;
}

/** Libera los materiales propios de un modelo (las geometrías son compartidas). */
export function disposeModel(rig) {
  const seen = new Set(Object.values(SHARED));
  rig.group.traverse((o) => {
    if (o.material && !seen.has(o.material)) {
      seen.add(o.material);
      o.material.dispose();
    }
  });
}
