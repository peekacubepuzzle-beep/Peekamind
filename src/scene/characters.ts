import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COMPANIONS } from '../core/catalog';
import { CompanionId, CosmeticId, ExpressionType } from '../core/types';
import { makeContactShadowTexture } from './textures';
import { createMascotFootGeo, createSquishyMascotBodyGeo } from './proceduralAssets';
import { createMascotBodyMaterial, createMascotEyeMaterial } from './pbrMaterials';

export interface CompanionRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftEye: THREE.Group;
  rightEye: THREE.Group;
  leftPupil: THREE.Mesh;
  rightPupil: THREE.Mesh;
  mouth: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  baseY: number;
  expression: ExpressionType;
  expressionTimer: number;
  blinkCooldown: number;
  phase: number;
  targetPos: THREE.Vector3;
}

const sharedBodyGeo = createSquishyMascotBodyGeo();
const sharedFootGeo = createMascotFootGeo();
const sharedEyeWhiteGeo = new THREE.SphereGeometry(0.135, 16, 12);
const sharedPupilGeo = new THREE.SphereGeometry(0.072, 12, 10);
const sharedGlintGeo = new THREE.SphereGeometry(0.026, 8, 8);
const sharedCheekGeo = new THREE.SphereGeometry(0.072, 14, 10);
sharedCheekGeo.scale(1.22, 0.72, 0.42);
const sharedMouthGeo = new THREE.TorusGeometry(0.072, 0.023, 10, 18, Math.PI);

const whiteMat = createMascotEyeMaterial('#F2EFE6', false);
const pupilMat = createMascotEyeMaterial('#181E28', true);
const mouthMat = new THREE.MeshStandardMaterial({ color: 0x1e192e, roughness: 0.55, metalness: 0.0, envMapIntensity: 0.1 });
const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf27d8c, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.15 });
const shadowMat = new THREE.MeshBasicMaterial({
  map: makeContactShadowTexture(),
  transparent: true,
  depthWrite: false,
  opacity: 0.5,
});

function buildCosmetic(id: CosmeticId): THREE.Group | null {
  if (id === 'none') return null;
  const g = new THREE.Group();

  if (id === 'sprout') {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.032, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0x2d8a4e, roughness: 0.68, envMapIntensity: 0.2 }),
    );
    stem.position.y = 0.1;
    stem.castShadow = true;
    g.add(stem);
    const leafGeo = new THREE.SphereGeometry(0.11, 10, 8);
    leafGeo.scale(1.4, 0.4, 0.7);
    const l1 = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x4ec978, roughness: 0.62, envMapIntensity: 0.2 }));
    l1.position.set(-0.11, 0.22, 0);
    l1.rotation.z = 0.35;
    l1.castShadow = true;
    const l2 = l1.clone();
    l2.position.set(0.11, 0.24, 0);
    l2.rotation.z = -0.35;
    g.add(l1, l2);
    g.position.set(0, 0.44, 0);
  } else if (id === 'party_hat') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.48, 16),
      new THREE.MeshStandardMaterial({ color: 0xf2b738, roughness: 0.5, envMapIntensity: 0.2 }),
    );
    cone.position.y = 0.24;
    cone.castShadow = true;
    const pom = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xeb6f52, roughness: 0.72, envMapIntensity: 0.2 }),
    );
    pom.position.y = 0.5;
    pom.castShadow = true;
    g.add(cone, pom);
    g.position.set(0, 0.42, 0);
    g.rotation.z = -0.14;
  } else if (id === 'gold_crown') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.16, 12), mat);
    band.position.y = 0.08;
    band.castShadow = true;
    g.add(band);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), mat);
      tip.position.set(Math.cos(ang) * 0.23, 0.22, Math.sin(ang) * 0.23);
      tip.castShadow = true;
      g.add(tip);
    }
    g.position.set(0, 0.42, 0);
  } else if (id === 'round_glasses') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2c3645, metalness: 0.65, roughness: 0.3, envMapIntensity: 0.6 });
    const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 8, 20), mat);
    lRing.position.set(-0.2, 0.085, 0.565);
    const rRing = lRing.clone();
    rRing.position.set(0.2, 0.085, 0.565);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.025), mat);
    bridge.position.set(0, 0.095, 0.565);
    g.add(lRing, rRing, bridge);
  } else if (id === 'bowtie') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xeb6f52, roughness: 0.55, envMapIntensity: 0.2 });
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 8), mat);
    l.rotation.z = -Math.PI / 2;
    l.position.set(-0.11, -0.25, 0.55);
    const r = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 8), mat);
    r.rotation.z = Math.PI / 2;
    r.position.set(0.11, -0.25, 0.55);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: 0xc84d37, roughness: 0.55, envMapIntensity: 0.2 }));
    knot.position.set(0, -0.25, 0.565);
    g.add(l, r, knot);
  } else if (id === 'scarf') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xf27d8c, roughness: 0.78, envMapIntensity: 0.2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.088, 10, 20), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.3;
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.34, 0.07, 2, 0.03), mat);
    tail.position.set(0.24, -0.44, 0.53);
    tail.rotation.z = 0.22;
    g.add(ring, tail);
  } else if (id === 'detective_cap') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x5c47a3, roughness: 0.72, envMapIntensity: 0.2 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.06, 18), mat);
    brim.position.y = 0.02;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    dome.position.y = 0.04;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.33, 0.05, 16),
      new THREE.MeshStandardMaterial({ color: 0xf2b738, roughness: 0.5, envMapIntensity: 0.2 }),
    );
    band.position.y = 0.08;
    g.add(brim, dome, band);
    g.position.set(0, 0.42, 0);
  }
  return g;
}

/**
 * Builds a composite 10+ part expressive clay Cube Companion grounded at bottom-center (y = 0).
 */
export function createCompanion(
  id: CompanionId,
  cosmetic: CosmeticId = 'none',
  scale = 1,
  maxAniso = 4,
): CompanionRig {
  const meta = COMPANIONS.find((c) => c.id === id) ?? COMPANIONS[0];
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Soft contact shadow directly at y = 0.01
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  // Capsule feet blended seamlessly into the sculpted lower body
  const footHex = `#${new THREE.Color(meta.color).multiplyScalar(0.8).getHexString()}`;
  const footMat = createMascotBodyMaterial(footHex, maxAniso);
  const leftFoot = new THREE.Mesh(sharedFootGeo, footMat);
  leftFoot.position.set(-0.22, 0.078, 0.06);
  leftFoot.castShadow = true;
  leftFoot.receiveShadow = true;
  const rightFoot = new THREE.Mesh(sharedFootGeo, footMat);
  rightFoot.position.set(0.22, 0.078, 0.06);
  rightFoot.castShadow = true;
  rightFoot.receiveShadow = true;
  root.add(leftFoot, rightFoot);

  // Main squishy clay body group
  const bodyGroup = new THREE.Group();
  const baseY = 0.52;
  bodyGroup.position.y = baseY;
  root.add(bodyGroup);

  const bodyMat = createMascotBodyMaterial(meta.color, maxAniso);
  const body = new THREE.Mesh(sharedBodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Eyes placed cleanly in front of the sculpted face plane (never sinking or fading)
  const makeEye = (xOffset: number) => {
    const eg = new THREE.Group();
    eg.position.set(xOffset, 0.085, 0.508);
    const white = new THREE.Mesh(sharedEyeWhiteGeo, whiteMat);
    white.scale.set(1.0, 1.08, 0.58);
    eg.add(white);
    const pupil = new THREE.Mesh(sharedPupilGeo, pupilMat);
    pupil.scale.set(1.08, 1.12, 0.72);
    pupil.position.set(0, 0, 0.056);
    const glint = new THREE.Mesh(sharedGlintGeo, whiteMat);
    glint.position.set(0.025, 0.026, 0.058);
    pupil.add(glint);
    eg.add(pupil);
    bodyGroup.add(eg);
    return { eg, pupil };
  };
  const left = makeEye(-0.195);
  const right = makeEye(0.195);

  // Domed rosy pink cheeks (#F27D8C) positioned cleanly in front of the puffed cheeks
  const lCheek = new THREE.Mesh(sharedCheekGeo, cheekMat);
  lCheek.position.set(-0.295, -0.078, 0.528);
  lCheek.rotation.y = -0.24;
  const rCheek = new THREE.Mesh(sharedCheekGeo, cheekMat);
  rCheek.position.set(0.295, -0.078, 0.528);
  rCheek.rotation.y = 0.24;
  bodyGroup.add(lCheek, rCheek);

  // Expressive dark smile clearly in front of the center face surface
  const mouth = new THREE.Mesh(sharedMouthGeo, mouthMat);
  mouth.position.set(0, -0.055, 0.538);
  mouth.rotation.z = Math.PI; // smile arc
  bodyGroup.add(mouth);

  // Optional cosmetic accessory
  const hat = buildCosmetic(cosmetic);
  if (hat) bodyGroup.add(hat);

  return {
    root,
    bodyGroup,
    leftEye: left.eg,
    rightEye: right.eg,
    leftPupil: left.pupil,
    rightPupil: right.pupil,
    mouth,
    leftFoot,
    rightFoot,
    baseY,
    expression: 'idle',
    expressionTimer: 0,
    blinkCooldown: 2 + Math.random() * 3,
    phase: Math.random() * Math.PI * 2,
    targetPos: root.position.clone(),
  };
}

export function triggerExpression(rig: CompanionRig, expr: ExpressionType, duration = 1.6) {
  rig.expression = expr;
  rig.expressionTimer = duration;
}

export function updateCompanion(
  rig: CompanionRig,
  dt: number,
  elapsed: number,
  pointerNDC: THREE.Vector2,
  reducedMotion: boolean,
) {
  // Smooth movement toward target position (Logic Village walking!)
  const distSq = rig.root.position.distanceToSquared(rig.targetPos);
  if (distSq > 0.002) {
    const k = 1 - Math.exp(-8 * dt);
    rig.root.position.lerp(rig.targetPos, k);
    if (!reducedMotion) {
      const step = Math.sin(elapsed * 16 + rig.phase);
      rig.leftFoot.position.z = 0.04 + step * 0.08;
      rig.rightFoot.position.z = 0.04 - step * 0.08;
      rig.bodyGroup.rotation.z = step * 0.07;
    }
  } else {
    rig.leftFoot.position.z = THREE.MathUtils.damp(rig.leftFoot.position.z, 0.04, 10, dt);
    rig.rightFoot.position.z = THREE.MathUtils.damp(rig.rightFoot.position.z, 0.04, 10, dt);
  }

  // Expression timer decay
  if (rig.expressionTimer > 0) {
    rig.expressionTimer -= dt;
    if (rig.expressionTimer <= 0) {
      rig.expression = 'idle';
    }
  }

  // Breathing + expression squash-and-stretch
  const breath = reducedMotion ? 0 : Math.sin(elapsed * 2.4 + rig.phase);
  let targetY = rig.baseY + breath * 0.028;
  let sx = 1 - breath * 0.015;
  let sy = 1 + breath * 0.022;
  let rotZ = 0;
  let rotX = 0;

  if (rig.expression === 'celebrate' || rig.expression === 'happy') {
    const bounce = reducedMotion ? 0.1 : Math.abs(Math.sin(elapsed * 8.5 + rig.phase));
    targetY = rig.baseY + bounce * 0.42;
    sy = 0.92 + bounce * 0.18;
    sx = 1.08 - bounce * 0.12;
    rotZ = reducedMotion ? 0 : Math.sin(elapsed * 11) * 0.12;
    rig.mouth.rotation.z = Math.PI;
    rig.mouth.scale.set(1.2, 1.25, 1);
  } else if (rig.expression === 'gentle_miss' || rig.expression === 'confused') {
    rotZ = reducedMotion ? 0.08 : Math.sin(elapsed * 6) * 0.1;
    rotX = 0.08;
    rig.mouth.rotation.z = 0;
    rig.mouth.scale.set(0.85, 0.7, 1);
  } else if (rig.expression === 'surprised' || rig.expression === 'curious') {
    targetY = rig.baseY + (reducedMotion ? 0.05 : 0.16);
    sy = 1.08;
    sx = 0.94;
    rig.mouth.rotation.z = Math.PI;
    rig.mouth.scale.set(0.65, 1.1, 1);
  } else {
    rig.mouth.rotation.z = Math.PI;
    rig.mouth.scale.set(1, 1, 1);
  }

  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetY, 12, dt);
  rig.bodyGroup.scale.x = THREE.MathUtils.damp(rig.bodyGroup.scale.x, sx, 12, dt);
  rig.bodyGroup.scale.y = THREE.MathUtils.damp(rig.bodyGroup.scale.y, sy, 12, dt);
  rig.bodyGroup.scale.z = rig.bodyGroup.scale.x;
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, rotZ, 10, dt);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, rotX, 10, dt);

  // Eye tracking gently toward pointer/touch
  const tx = THREE.MathUtils.clamp(pointerNDC.x * 0.032, -0.032, 0.032);
  const ty = THREE.MathUtils.clamp(pointerNDC.y * 0.025, -0.022, 0.022);
  rig.leftPupil.position.x = THREE.MathUtils.damp(rig.leftPupil.position.x, tx, 10, dt);
  rig.leftPupil.position.y = THREE.MathUtils.damp(rig.leftPupil.position.y, ty, 10, dt);
  rig.rightPupil.position.x = rig.leftPupil.position.x;
  rig.rightPupil.position.y = rig.leftPupil.position.y;

  // Periodic natural blinking
  rig.blinkCooldown -= dt;
  const isBlinking = rig.blinkCooldown <= 0 && rig.blinkCooldown > -0.14;
  if (rig.blinkCooldown <= -0.14) {
    rig.blinkCooldown = 2.6 + Math.random() * 3.4;
  }
  const eyeScaleY = isBlinking ? 0.12 : 1;
  rig.leftEye.scale.y = THREE.MathUtils.damp(rig.leftEye.scale.y, eyeScaleY, 24, dt);
  rig.rightEye.scale.y = rig.leftEye.scale.y;
}
