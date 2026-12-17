import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MONSTER_TYPES } from '../src/config.js';
import { buildModel, disposeModel } from '../src/enemies/models.js';
import { isHeadshot } from '../src/enemies/anatomy.js';

const POSES = [
  { t: 0, walk: 0, stride: 0, attack: 0, charge: 0, health: 1 },
  { t: 1.3, walk: 1, stride: 2.1, attack: 0.5, charge: 1, health: 0.2 },
];

function bounds(rig) {
  rig.group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(rig.group);
}

/**
 * Altura (a escala 1) de lo más alto que brilla: los ojos. Se mide la caja de las mallas
 * luminosas porque las piezas fijas están fusionadas (su origen ya no es el del ojo).
 */
function highestGlow(rig) {
  rig.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  rig.group.traverse((o) => {
    if (o.isMesh && o.material.emissive && o.material.emissive.getHex() === rig.glowColor) {
      box.expandByObject(o);
    }
  });
  return box.max.y;
}

describe('modelos alienígenas', () => {
  for (const [type, def] of Object.entries(MONSTER_TYPES)) {
    describe(type, () => {
      const rig = buildModel(type, def.look);

      it('mide lo que dice su configuración y apoya los pies en el suelo', () => {
        const box = bounds(rig);
        expect(box.min.y).toBeGreaterThan(-0.06);
        expect(box.min.y).toBeLessThan(0.06);
        expect(Math.abs(box.max.y - def.look.height)).toBeLessThan(0.2);
      });

      it('la zona de la cabeza empieza por encima de la cintura e incluye los ojos', () => {
        expect(def.look.headY).toBeLessThan(def.look.height);
        expect(def.look.headY).toBeGreaterThan(def.look.height * 0.45);
        const eyes = highestGlow(rig);
        expect(isHeadshot(eyes, 0, 1, def.look.headY)).toBe(true);
      });

      it('la boca está dentro del cuerpo', () => {
        const box = bounds(rig);
        expect(rig.mouth.y).toBeGreaterThan(box.min.y);
        expect(rig.mouth.y).toBeLessThan(box.max.y);
        expect(rig.mouth.z).toBeGreaterThan(0); // por delante
      });

      it('se anima sin despegarse del suelo ni crecer de más', () => {
        for (const pose of POSES) {
          rig.animate({ delta: 1 / 60, ...pose });
          const box = bounds(rig);
          expect(box.min.y).toBeGreaterThan(-0.25);
          expect(box.max.y).toBeLessThan(def.look.height + 0.4);
        }
      });

      it('cada monstruo tiene sus propios materiales (parpadeo y brillo independientes)', () => {
        const other = buildModel(type, def.look);
        expect(other.flashMats[0]).not.toBe(rig.flashMats[0]);
        disposeModel(other);
      });
    });
  }
});
