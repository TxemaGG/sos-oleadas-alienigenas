import * as THREE from 'three';

// Modelos de las armas en primera persona (espacio de la cámara de vista: -Z hacia delante).
// Cada modelo devuelve { group, muzzle } donde muzzle es la boca del cañón para el fogonazo.

const MAT = {
  metal: new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.6, roughness: 0.4 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.7, roughness: 0.35 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.75 }),
  grip: new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.8 }),
  lens: new THREE.MeshStandardMaterial({ color: 0x3a6a9a, metalness: 0.2, roughness: 0.1, emissive: 0x0a1a2a }),
};

function box(w, h, d, mat, x, y, z, rx = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  return m;
}

function tube(r, len, mat, x, y, z, segments = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segments), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

function rifle() {
  const group = new THREE.Group();
  group.add(
    box(0.08, 0.1, 0.35, MAT.metal, 0, 0, 0),
    tube(0.018, 0.25, MAT.metal, 0, 0.02, -0.28),
    box(0.06, 0.14, 0.07, MAT.grip, 0, -0.1, 0.09, 0.3),
    box(0.05, 0.12, 0.05, MAT.darkMetal, 0, -0.1, -0.06, -0.15), // cargador
    box(0.02, 0.03, 0.04, MAT.metal, 0, 0.065, -0.1),
  );
  return { group, muzzle: new THREE.Vector3(0, 0.02, -0.44) };
}

function shotgun() {
  const group = new THREE.Group();
  group.add(
    box(0.1, 0.09, 0.3, MAT.darkMetal, 0, 0, 0),
    tube(0.022, 0.42, MAT.metal, -0.024, 0.02, -0.33),
    tube(0.022, 0.42, MAT.metal, 0.024, 0.02, -0.33),
    box(0.09, 0.06, 0.22, MAT.wood, 0, -0.04, -0.26), // guardamanos
    box(0.07, 0.13, 0.2, MAT.wood, 0, -0.06, 0.2, 0.25), // culata
  );
  return { group, muzzle: new THREE.Vector3(0, 0.02, -0.56) };
}

function sniper() {
  const group = new THREE.Group();
  const scope = tube(0.03, 0.22, MAT.darkMetal, 0, 0.09, -0.06, 16);
  const lens = tube(0.026, 0.005, MAT.lens, 0, 0.09, -0.172, 16);
  group.add(
    box(0.07, 0.09, 0.4, MAT.wood, 0, 0, 0.02),
    tube(0.015, 0.45, MAT.darkMetal, 0, 0.02, -0.4),
    box(0.06, 0.13, 0.06, MAT.grip, 0, -0.09, 0.12, 0.3),
    box(0.02, 0.05, 0.02, MAT.metal, 0, 0.055, -0.1),
    box(0.02, 0.05, 0.02, MAT.metal, 0, 0.055, 0.02),
    scope,
    lens,
  );
  return { group, muzzle: new THREE.Vector3(0, 0.02, -0.64) };
}

export const VIEW_MODELS = { rifle, shotgun, sniper };

/** Fogonazo: tres planos cruzados con mezcla aditiva. */
export function makeMuzzleFlash() {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flash = new THREE.Group();
  const plane = new THREE.PlaneGeometry(0.16, 0.16);
  const a = new THREE.Mesh(plane, mat);
  const b = new THREE.Mesh(plane, mat);
  b.rotation.y = Math.PI / 2;
  const c = new THREE.Mesh(plane, mat);
  c.rotation.x = Math.PI / 2;
  flash.add(a, b, c);
  flash.visible = false;
  return flash;
}
