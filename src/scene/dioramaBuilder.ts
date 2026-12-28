import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WORLD_BY_ID } from '../core/catalog';
import { AttemptSimulation, CompanionId, CosmeticId, PuzzleInstance } from '../core/types';
import { CompanionRig, createCompanion } from './characters';
import {
  makeAwningStripeTexture,
  makeClayNoiseTexture,
  makeContactShadowTexture,
  makeLabelTileTexture,
} from './textures';
import {
  createProceduralScale,
  createProceduralTable,
  createProceduralTree,
  createProceduralWeight,
  ProceduralWeightHandle,
} from './proceduralAssets';

export interface ParticleEventPayload {
  kind: 'pan_dust' | 'victory' | 'heavy_sparks';
  pos: THREE.Vector3;
  mascotPos?: THREE.Vector3;
  dirSign?: number;
}

export interface SceneBuildContext {
  group: THREE.Group;
  companions: CompanionRig[];
  interactables: THREE.Object3D[];
  updaters: ((dt: number, elapsed: number, solved: boolean) => void)[];
  disposables: (THREE.BufferGeometry | THREE.Material)[];
  onSimulate?: (sim: AttemptSimulation) => void;
  onParticleEvent?: (event: ParticleEventPayload) => void;
}

/** Replaces a mesh material's map with a fresh labeled texture, disposing any prior swapped texture. */
function swapLabelTexture(
  mat: THREE.MeshStandardMaterial,
  label: string,
  bgHex: string,
  textHex: string,
  pattern: 'none' | 'dots' | 'stripes' | 'grid',
  maxAniso: number,
) {
  const prev = mat.map;
  mat.map = makeLabelTileTexture(label, bgHex, textHex, pattern, maxAniso);
  mat.needsUpdate = true;
  if (prev && prev !== mat.map) prev.dispose();
}

function addSoftTree(parent: THREE.Group, x: number, z: number, color = '#36B368', scale = 1, maxAniso = 4) {
  const seed = Math.abs(x * 3.17 + z * 5.73) + 1.1;
  const tree = createProceduralTree({
    foliageColor: color,
    trunkColor: '#7D4F2D',
    scale,
    seed,
    maxAniso,
  });
  tree.position.set(x, 0, z);
  parent.add(tree);
}

function addFloatingIslandBase(parent: THREE.Group, topHex: string, width = 8.4, depth = 6.2, maxAniso = 4) {
  const table = createProceduralTable({
    width,
    depth,
    topColor: topHex,
    trimColor: '#9C6B43',
    baseColor: '#7C5A40',
    maxAniso,
    seed: width * 0.4 + depth * 0.3,
  });
  parent.add(table);

  // Ambient shadow disc right underneath island
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.1, depth * 1.1),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -2.15;
  parent.add(shadow);
}

/**
 * Hero live 3D Title Screen island featuring all 5 expressive Peekamind companions,
 * floating toy blocks, miniature cottage, tree grove, and calm orbiting motion.
 */
export function buildTitleDiorama(
  selectedCompanion: CompanionId,
  selectedCosmetic: CosmeticId,
  maxAniso = 4,
): SceneBuildContext {
  const ctx: SceneBuildContext = { group: new THREE.Group(), companions: [], interactables: [], updaters: [], disposables: [] };
  addFloatingIslandBase(ctx.group, '#D4C2A3', 8.6, 6.4, maxAniso);

  // Cozy central pedestal stone (warm carved sandstone, zero pure white)
  const stone = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 2.05, 0.24, 18),
    new THREE.MeshStandardMaterial({ color: 0xe3d5bc, roughness: 0.85, envMapIntensity: 0.2 }),
  );
  stone.position.set(0, 0.12, 0);
  stone.castShadow = true;
  stone.receiveShadow = true;
  ctx.group.add(stone);

  // All 5 expressive companions arranged warmly in a semicircle
  const lineup: { id: CompanionId; x: number; z: number; rotY: number; scale: number }[] = [
    { id: 'piko', x: -2.0, z: 0.7, rotY: 0.35, scale: 0.92 },
    { id: 'momo', x: -1.0, z: 1.3, rotY: 0.2, scale: 0.88 },
    { id: 'bibi', x: 0, z: 0.15, rotY: 0, scale: 1.15 },
    { id: 'lumi', x: 1.15, z: 1.25, rotY: -0.25, scale: 0.88 },
    { id: 'nilo', x: 2.15, z: 0.65, rotY: -0.4, scale: 0.92 },
  ];
  for (const item of lineup) {
    const c = createCompanion(
      item.id,
      item.id === selectedCompanion ? selectedCosmetic : item.id === 'piko' ? 'sprout' : 'none',
      item.scale,
      maxAniso,
    );
    c.root.position.set(item.x, item.id === 'bibi' ? 0.24 : 0, item.z);
    c.targetPos.copy(c.root.position);
    c.root.rotation.y = item.rotY;
    ctx.group.add(c.root);
    ctx.companions.push(c);
  }

  // Toy trees framing the back with rich Dragon City greens & warm coral accent
  addSoftTree(ctx.group, -3.2, -1.6, '#36B368', 1.15, maxAniso);
  addSoftTree(ctx.group, -2.5, -2.2, '#4EC978', 0.85, maxAniso);
  addSoftTree(ctx.group, 3.1, -1.7, '#E87A64', 1.05, maxAniso);
  addSoftTree(ctx.group, 2.3, -2.3, '#F2B738', 0.78, maxAniso);

  // Cute toy cottage on back-left
  const house = new THREE.Group();
  house.position.set(-1.35, 0, -1.6);
  const walls = new THREE.Mesh(
    new RoundedBoxGeometry(1.15, 0.95, 1.0, 3, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xeae0ce, roughness: 0.85, envMapIntensity: 0.2 }),
  );
  walls.position.y = 0.48;
  walls.castShadow = true;
  walls.receiveShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 0.75, 4),
    new THREE.MeshStandardMaterial({ color: 0xeb6f52, roughness: 0.72, envMapIntensity: 0.2 }),
  );
  roof.position.y = 1.25;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  const door = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.48, 0.08, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x7c60df, roughness: 0.65, envMapIntensity: 0.2 }),
  );
  door.position.set(0, 0.24, 0.5);
  house.add(walls, roof, door);
  ctx.group.add(house);

  // Decorative number blocks on back-right
  const towerColors = ['#F2B738', '#3A9AD9', '#36B368'];
  towerColors.forEach((hex, idx) => {
    const blk = new THREE.Mesh(
      new RoundedBoxGeometry(0.58, 0.58, 0.58, 3, 0.1),
      new THREE.MeshStandardMaterial({
        map: makeLabelTileTexture(String(idx + 1), hex, '#F5EFE3', 'none', maxAniso),
        roughness: 0.55,
        envMapIntensity: 0.2,
      }),
    );
    blk.position.set(1.5 + idx * 0.62, 0.29 + idx * 0.22, -1.55);
    blk.castShadow = true;
    blk.receiveShadow = true;
    ctx.group.add(blk);
  });

  // Gently bobbing island
  ctx.updaters.push((_dt, elapsed) => {
    ctx.group.position.y = Math.sin(elapsed * 0.9) * 0.09;
    ctx.group.rotation.y = Math.sin(elapsed * 0.28) * 0.08;
  });

  return ctx;
}

/**
 * Builds the bespoke, interactive 3D miniature world diorama for ANY of the 10 Peekamind modes.
 */
export function buildPuzzleDiorama(
  puzzle: PuzzleInstance,
  selectedCompanion: CompanionId,
  selectedCosmetic: CosmeticId,
  colorblindPatterns: boolean,
  maxAniso = 4,
): SceneBuildContext {
  const world = WORLD_BY_ID[puzzle.mode];
  const ctx: SceneBuildContext = { group: new THREE.Group(), companions: [], interactables: [], updaters: [], disposables: [] };
  const pat = colorblindPatterns ? 'dots' : 'none';

  addFloatingIslandBase(ctx.group, world.groundColor, 8.8, 6.2, maxAniso);

  // Companion cheering / reacting alongside the diorama
  const comp = createCompanion(selectedCompanion, selectedCosmetic, 0.88, maxAniso);
  comp.root.position.set(-3.45, 0, 1.55);
  comp.targetPos.copy(comp.root.position);
  comp.root.rotation.y = 0.55;
  ctx.group.add(comp.root);
  ctx.companions.push(comp);

  // Shared ambient trees flanking the back horizon
  addSoftTree(ctx.group, -3.55, -2.05, world.primaryColor, 0.92, maxAniso);
  addSoftTree(ctx.group, 3.55, -1.95, world.accentColor, 0.88, maxAniso);

  if (puzzle.mode === 'number_tower' && puzzle.payload.towers) {
    const towers = puzzle.payload.towers;
    const missSet = new Set(puzzle.payload.missingIndices ?? []);
    const maxVal = Math.max(...towers, 1);
    const spacing = Math.min(1.22, 6.0 / Math.max(towers.length, 1));
    const startX = -((towers.length - 1) * spacing) / 2;

    const missingEntries: {
      group: THREE.Group;
      topMat: THREE.MeshStandardMaterial;
      bodyMats: THREE.MeshStandardMaterial[];
      baseHeight: number;
      targetScaleY: number;
      curScaleY: number;
      velScaleY: number;
      wobbleTimer: number;
      lastState: 'idle' | 'wrong' | 'correct';
    }[] = [];

    towers.forEach((val, idx) => {
      const isMissing = missSet.has(idx);
      const x = startX + idx * spacing;
      const height = isMissing ? 0.95 : 0.75 + (val / maxVal) * 2.5;
      const col = isMissing ? '#EB6F52' : ['#F2B738', '#36B368', '#3A9AD9', '#7C60DF', '#EB6F52'][idx % 5];

      // Stacked rounded cubes visual
      const layers = Math.max(1, Math.min(5, Math.round(height / 0.55)));
      const layerH = height / layers;
      const tGroup = new THREE.Group();
      tGroup.position.set(x, 0, -0.15);

      const bodyMats: THREE.MeshStandardMaterial[] = [];
      let topMat: THREE.MeshStandardMaterial | null = null;

      for (let l = 0; l < layers; l++) {
        const isTop = l === layers - 1;
        const geo = new RoundedBoxGeometry(0.84, layerH * 0.95, 0.84, 3, 0.1);
        const mat = new THREE.MeshStandardMaterial({
          map: isTop
            ? makeLabelTileTexture(isMissing ? '?' : String(val), isMissing ? '#E5C5B6' : col, isMissing ? '#A63A24' : '#F5EFE3', pat, maxAniso)
            : makeClayNoiseTexture(col, maxAniso),
          roughness: isMissing ? 0.68 : 0.54,
          envMapIntensity: 0.2,
          transparent: isMissing,
          opacity: isMissing ? 0.9 : 1,
        });
        if (isTop) topMat = mat;
        bodyMats.push(mat);
        const m = new THREE.Mesh(geo, mat);
        m.position.y = l * layerH + layerH / 2;
        m.castShadow = true;
        m.receiveShadow = true;
        tGroup.add(m);
      }

      if (isMissing && topMat) {
        missingEntries.push({
          group: tGroup,
          topMat,
          bodyMats,
          baseHeight: height,
          targetScaleY: 1,
          curScaleY: 1,
          velScaleY: 0,
          wobbleTimer: 0,
          lastState: 'idle',
        });
      }
      ctx.group.add(tGroup);
    });

    ctx.onSimulate = (sim) => {
      const guessed = Number(sim.answer);
      const desiredH = Number.isFinite(guessed)
        ? THREE.MathUtils.clamp(0.75 + (guessed / maxVal) * 2.5, 0.55, 3.85)
        : 2.0;
      for (const e of missingEntries) {
        e.targetScaleY = desiredH / e.baseHeight;
        e.wobbleTimer = sim.correct ? 0.85 : 1.0;
        e.lastState = sim.correct ? 'correct' : 'wrong';
        for (const bm of e.bodyMats) {
          bm.opacity = 1;
          bm.transparent = false;
          bm.emissive.setHex(sim.correct ? 0x22c55e : 0xf27158);
          bm.emissiveIntensity = sim.correct ? 0.24 : 0.16;
        }
        swapLabelTexture(
          e.topMat,
          sim.label || sim.answer,
          sim.correct ? '#2ED573' : '#FF8A65',
          '#FFFFFF',
          pat,
          maxAniso,
        );
      }
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      for (const e of missingEntries) {
        // Spring height transition so players visually feel "too short / too tall / exact!"
        const force = (e.targetScaleY - e.curScaleY) * 85;
        e.velScaleY = (e.velScaleY + force * dt) * Math.exp(-8 * dt);
        e.curScaleY = Math.max(0.45, e.curScaleY + e.velScaleY * dt);
        e.group.scale.y = e.curScaleY;

        if (e.wobbleTimer > 0) e.wobbleTimer = Math.max(0, e.wobbleTimer - dt);
        if (e.lastState === 'wrong' && e.wobbleTimer > 0) {
          e.group.rotation.z = Math.sin(e.wobbleTimer * 28) * 0.08 * e.wobbleTimer;
          e.group.position.y = 0;
        } else if (solved || e.lastState === 'correct') {
          e.group.rotation.z = 0;
          e.group.position.y = Math.sin(elapsed * 5.2) * 0.04;
          for (const bm of e.bodyMats) {
            bm.emissiveIntensity = 0.15 + Math.sin(elapsed * 5) * 0.08;
          }
        } else {
          e.group.rotation.z = 0;
          e.group.position.y = e.lastState === 'idle' ? Math.sin(elapsed * 3.5) * 0.08 + 0.08 : 0;
        }
      }
    });
  } else if (puzzle.mode === 'balance_master') {
    // Procedural Balance Scale: Lathe base/pillar/concave pans + Extrude beam/needle/protractor ticks!
    const scale = createProceduralScale(4.2, maxAniso);
    ctx.group.add(scale.group);

    const { beamPivot, leftPanMount, rightPanMount, panFloorY, beamMat, ringMat, pointerMat, centerTickMat } = scale;

    const hiddenItems: {
      handle: ProceduralWeightHandle;
      panMount: THREE.Group;
      baseY: number;
      baseColor: string;
      dropProgress: number;
      impactEmitted: boolean;
    }[] = [];

    const leftItemsData = puzzle.payload.leftItems ?? [];
    const rightItemsData = puzzle.payload.rightItems ?? [];

    const populatePan = (
      panMount: THREE.Group,
      items: NonNullable<PuzzleInstance['payload']['leftItems']>,
    ) => {
      items.forEach((it, idx) => {
        const ox = (idx - (items.length - 1) / 2) * 0.66;
        const w = createProceduralWeight({
          shape: it.shape,
          label: it.label,
          color: it.color,
          weight: it.weight,
          hidden: it.hidden,
          pattern: pat,
          maxAniso,
        });
        // Rest cleanly inside the concave Lathe pan floor (never floating!)
        const baseY = panFloorY + w.baseY - 0.015;
        w.group.position.set(ox, baseY, 0);
        panMount.add(w.group);
        if (it.hidden) {
          hiddenItems.push({
            handle: w,
            panMount,
            baseY,
            baseColor: it.color,
            dropProgress: 1,
            impactEmitted: true,
          });
        }
      });
    };

    populatePan(leftPanMount, leftItemsData);
    populatePan(rightPanMount, rightItemsData);

    // Compute initial known-only torque so the scale naturally leans toward the heavier known side!
    const knownLeft = leftItemsData.reduce((s, it) => s + (it.hidden ? 0 : it.weight), 0);
    const knownRight = rightItemsData.reduce((s, it) => s + (it.hidden ? 0 : it.weight), 0);
    const initialDiff = knownRight - knownLeft;
    let targetRot = THREE.MathUtils.clamp(-initialDiff * 0.06, -0.22, 0.22);
    if (Math.abs(targetRot) < 0.08) targetRot = 0.14;

    let beamRot = targetRot;
    let angularVel = 0;
    let simState: 'idle' | 'wrong' | 'balanced' = 'idle';
    let shakeTimer = 0;
    const tmpEvtPos = new THREE.Vector3();
    const tmpMascotPos = new THREE.Vector3();

    ctx.onSimulate = (sim) => {
      const guessVal = Number(sim.answer);
      const val = Number.isFinite(guessVal) ? guessVal : 0;

      const simLeft = leftItemsData.reduce((s, it) => s + (it.hidden ? val : it.weight), 0);
      const simRight = rightItemsData.reduce((s, it) => s + (it.hidden ? val : it.weight), 0);
      const diff = simRight - simLeft;

      // Positive diff (right heavier) => negative Z rotation (right pan drops down!)
      // Negative diff (left heavier)  => positive Z rotation (left pan drops down!)
      if (sim.correct || diff === 0) {
        targetRot = 0;
        simState = 'balanced';
        angularVel += beamRot >= 0 ? -2.2 : 2.2;
        ringMat.color.setHex(0x36b368);
        ringMat.emissive.setHex(0x36b368);
        ringMat.opacity = 0.88;
        pointerMat.color.setHex(0x36b368);
        pointerMat.emissive.setHex(0x36b368);
        pointerMat.emissiveIntensity = 0.22;
        centerTickMat.color.setHex(0x36b368);
        centerTickMat.emissive.setHex(0x36b368);
        beamMat.emissive.setHex(0x36b368);
        beamMat.emissiveIntensity = 0.08;
      } else {
        targetRot = THREE.MathUtils.clamp(-diff * 0.085, -0.34, 0.34);
        if (Math.abs(targetRot) < 0.15) targetRot = diff > 0 ? -0.17 : 0.17;
        simState = 'wrong';
        shakeTimer = 0.9;
        angularVel += diff > 0 ? -2.6 : 2.6;
        ringMat.color.setHex(0xeb6f52);
        ringMat.emissive.setHex(0xeb6f52);
        ringMat.opacity = 0.72;
        pointerMat.color.setHex(0xeb6f52);
        pointerMat.emissive.setHex(0xeb6f52);
        pointerMat.emissiveIntensity = 0.2;
        centerTickMat.color.setHex(0xeb6f52);
        centerTickMat.emissive.setHex(0xeb6f52);
        beamMat.emissive.setHex(0x000000);
        beamMat.emissiveIntensity = 0;
      }

      // Drop & swap the REAL 3D extruded digit + full PBR maps on every hidden weight!
      for (const h of hiddenItems) {
        h.dropProgress = 0;
        h.impactEmitted = false;
        h.handle.setDigit(`${val}`, '#F5EFE3');
        const nextBg = sim.correct ? '#36B368' : h.baseColor;
        h.handle.setColor(nextBg);
        h.handle.bodyMat.emissive.setHex(sim.correct ? 0x36b368 : 0xeb6f52);
        h.handle.bodyMat.emissiveIntensity = sim.correct ? 0.12 : 0.08;
      }

      if (sim.correct || diff === 0) {
        beamPivot.getWorldPosition(tmpEvtPos);
        if (ctx.companions[0]) {
          ctx.companions[0].root.getWorldPosition(tmpMascotPos);
          tmpMascotPos.y += 0.65;
          ctx.onParticleEvent?.({ kind: 'victory', pos: tmpEvtPos.clone(), mascotPos: tmpMascotPos.clone() });
        } else {
          ctx.onParticleEvent?.({ kind: 'victory', pos: tmpEvtPos.clone() });
        }
      } else {
        const heavyPan = diff > 0 ? rightPanMount : leftPanMount;
        heavyPan.getWorldPosition(tmpEvtPos);
        tmpEvtPos.y += 0.22;
        ctx.onParticleEvent?.({ kind: 'heavy_sparks', pos: tmpEvtPos.clone(), dirSign: diff > 0 ? 1 : -1 });
      }
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      // Responsive damped harmonic spring so pans & dial sweep crisply with lively Motion Blur
      const stiffness = simState === 'balanced' ? 68 : 62;
      const damping = simState === 'balanced' ? 6.2 : 5.6;
      const idleSway = simState === 'idle' && !solved ? Math.sin(elapsed * 1.4) * 0.025 : 0;
      const accel = (targetRot + idleSway - beamRot) * stiffness - angularVel * damping;
      angularVel += accel * dt;
      beamRot += angularVel * dt;
      beamPivot.rotation.z = beamRot;

      // Counter-rotate hinged pans so both concave dishes always stay perfectly level!
      leftPanMount.rotation.z = -beamRot;
      rightPanMount.rotation.z = -beamRot;

      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

      // Animate hidden weights dropping snugly into the concave pan with squash-and-stretch!
      for (const h of hiddenItems) {
        if (h.dropProgress < 1) {
          h.dropProgress = Math.min(1, h.dropProgress + dt * 3.1);
          const p = h.dropProgress;
          if (!h.impactEmitted && p >= 0.44) {
            h.impactEmitted = true;
            h.panMount.getWorldPosition(tmpEvtPos);
            tmpEvtPos.y += panFloorY + 0.08;
            ctx.onParticleEvent?.({ kind: 'pan_dust', pos: tmpEvtPos.clone() });
          }
          const dropOffset =
            p < 0.45
              ? (1 - (p / 0.45) ** 2) * 1.55
              : Math.abs(Math.sin(((p - 0.45) / 0.55) * Math.PI)) * 0.18 * (1 - p);
          h.handle.group.position.y = h.baseY + dropOffset;
          const squash =
            p >= 0.42 && p <= 0.62 ? 1 - Math.sin(((p - 0.42) / 0.2) * Math.PI) * 0.2 : 1;
          h.handle.group.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
        } else {
          h.handle.group.position.y = h.baseY;
          h.handle.group.scale.set(1, 1, 1);
        }
      }

      if (simState === 'balanced' || solved) {
        ringMat.emissiveIntensity = 0.45 + Math.sin(elapsed * 6) * 0.2;
        centerTickMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 6) * 0.25;
      } else if (simState === 'wrong') {
        ringMat.emissiveIntensity = shakeTimer > 0 ? 0.5 : 0.22;
        centerTickMat.emissiveIntensity = shakeTimer > 0 ? 0.55 : 0.2;
      }
    });
  } else if (puzzle.mode === 'puzzle_train' && puzzle.payload.trainCars) {
    // Miniature railway track + locomotive + carriages!
    const railMat = new THREE.MeshStandardMaterial({ color: 0x627382, metalness: 0.72, roughness: 0.35, envMapIntensity: 0.75 });
    for (const rz of [-0.34, 0.34]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 0.07), railMat);
      rail.position.set(0, 0.08, rz);
      rail.castShadow = true;
      rail.receiveShadow = true;
      ctx.group.add(rail);
    }
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x8a5e39, roughness: 0.85, envMapIntensity: 0.2 });
    for (let x = -3.8; x <= 3.8; x += 0.45) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.92), tieMat);
      tie.position.set(x, 0.025, 0);
      tie.receiveShadow = true;
      ctx.group.add(tie);
    }

    const trainGroup = new THREE.Group();
    ctx.group.add(trainGroup);

    // Cute locomotive on the left
    const loco = new THREE.Group();
    loco.position.set(-3.1, 0.22, 0);
    const lBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.95, 0.68, 0.68, 3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xeb6f52, roughness: 0.55, envMapIntensity: 0.2 }),
    );
    lBody.position.y = 0.34;
    lBody.castShadow = true;
    lBody.receiveShadow = true;
    const cab = new THREE.Mesh(
      new RoundedBoxGeometry(0.45, 0.55, 0.66, 2, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x3a9ad9, roughness: 0.52, envMapIntensity: 0.2 }),
    );
    cab.position.set(0.22, 0.82, 0);
    cab.castShadow = true;
    const chimney = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4856, metalness: 0.6, roughness: 0.35, envMapIntensity: 0.6 }),
    );
    chimney.position.set(-0.26, 0.84, 0);
    chimney.castShadow = true;
    loco.add(lBody, cab, chimney);
    trainGroup.add(loco);

    const cars = puzzle.payload.trainCars;
    const step = 1.04;
    const missingCargos: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseY: number; dropProgress: number }[] = [];

    cars.forEach((car, i) => {
      const cx = -1.9 + i * step;
      const cg = new THREE.Group();
      cg.position.set(cx, 0.14, 0);

      // Chassis
      const base = new THREE.Mesh(
        new RoundedBoxGeometry(0.84, 0.16, 0.64, 2, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x3d4854, roughness: 0.72, envMapIntensity: 0.2 }),
      );
      base.position.y = 0.14;
      base.castShadow = true;
      base.receiveShadow = true;
      cg.add(base);

      // Cargo shape
      const shapeColor = car.isMissing ? '#E5C5B6' : car.color ?? '#36B368';
      const label = car.isMissing ? '?' : car.value ? String(car.value) : '';
      const geo =
        car.shape === 'sphere'
          ? new THREE.SphereGeometry(0.32, 16, 12)
          : car.shape === 'cylinder'
            ? new THREE.CylinderGeometry(0.28, 0.28, 0.58, 14)
            : car.shape === 'cone'
              ? new THREE.ConeGeometry(0.32, 0.64, 14)
              : new RoundedBoxGeometry(0.62, 0.62, 0.56, 3, 0.09);
      const mat = new THREE.MeshStandardMaterial({
        map: label
          ? makeLabelTileTexture(label, shapeColor, car.isMissing ? '#A63A24' : '#F5EFE3', pat, maxAniso)
          : makeClayNoiseTexture(shapeColor, maxAniso),
        roughness: 0.55,
        envMapIntensity: 0.2,
      });
      const cargo = new THREE.Mesh(geo, mat);
      cargo.position.y = 0.54;
      cargo.castShadow = true;
      cargo.receiveShadow = true;
      cg.add(cargo);
      if (car.isMissing) {
        missingCargos.push({ mesh: cargo, mat, baseY: 0.54, dropProgress: 1 });
      }

      // Wheels
      const wMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.3, metalness: 0.75, envMapIntensity: 0.85 });
      for (const wx of [-0.26, 0.26]) {
        for (const wz of [-0.32, 0.32]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), wMat);
          w.rotation.x = Math.PI / 2;
          w.position.set(wx, 0.08, wz);
          w.castShadow = true;
          cg.add(w);
        }
      }
      trainGroup.add(cg);
    });

    let driveX = 0;
    let missJiggle = 0;
    let departing = false;

    ctx.onSimulate = (sim) => {
      const ch = puzzle.choices.find((c) => c.id === sim.answer);
      const hex = ch?.color ?? (sim.answer.startsWith('#') ? sim.answer.split(':')[0] : '#3F9DF2');
      const shortText = ch?.value !== undefined ? String(ch.value) : '';
      for (const mc of missingCargos) {
        mc.dropProgress = 0;
        if (shortText) {
          swapLabelTexture(mc.mat, shortText, hex, '#FFFFFF', pat, maxAniso);
        } else {
          const prev = mc.mat.map;
          mc.mat.map = makeClayNoiseTexture(hex, maxAniso);
          mc.mat.needsUpdate = true;
          if (prev) prev.dispose();
        }
        mc.mat.emissive.setHex(sim.correct ? 0x2ed573 : 0xff6b4a);
        mc.mat.emissiveIntensity = sim.correct ? 0.25 : 0.18;
      }
      if (sim.correct) {
        departing = true;
      } else {
        missJiggle = 0.95;
      }
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      for (const mc of missingCargos) {
        if (mc.dropProgress < 1) {
          mc.dropProgress = Math.min(1, mc.dropProgress + dt * 2.5);
          const p = mc.dropProgress;
          const off = p < 0.45 ? (1 - (p / 0.45) ** 2) * 1.4 : Math.abs(Math.sin(((p - 0.45) / 0.55) * Math.PI)) * 0.16;
          mc.mesh.position.y = mc.baseY + off;
        } else {
          mc.mesh.position.y = mc.baseY;
        }
      }
      if (departing || solved) {
        // Brief pause while cube drops, then roll smoothly along the tracks!
        const ready = missingCargos.every((m) => m.dropProgress > 0.55);
        if (ready) {
          driveX = Math.min(2.8, driveX + dt * 1.8);
          trainGroup.position.x = -driveX;
          trainGroup.position.y = Math.abs(Math.sin(elapsed * 14)) * 0.03;
        }
      } else if (missJiggle > 0) {
        missJiggle = Math.max(0, missJiggle - dt);
        trainGroup.position.x = Math.sin(missJiggle * 26) * 0.16 * missJiggle;
        trainGroup.position.y = Math.sin(elapsed * 4.5) * 0.012;
      } else {
        trainGroup.position.x = THREE.MathUtils.damp(trainGroup.position.x, 0, 8, dt);
        trainGroup.position.y = Math.sin(elapsed * 4.5) * 0.012;
      }
    });
  } else if (puzzle.mode === 'logic_village' && puzzle.payload.villagers) {
    // Cozy houses + clickable companion slots!
    const count = puzzle.payload.villagers.length;
    const spacing = 1.65;
    const startX = -((count - 1) * spacing) / 2;
    const villageMats: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];

    for (let i = 0; i < count; i++) {
      const x = startX + i * spacing;
      // House behind each slot
      const house = new THREE.Group();
      house.position.set(x, 0, -1.25);
      const body = new THREE.Mesh(
        new RoundedBoxGeometry(1.12, 0.9, 0.92, 3, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xeae0ce, roughness: 0.85, envMapIntensity: 0.2 }),
      );
      body.position.y = 0.45;
      body.castShadow = true;
      body.receiveShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.88, 0.65, 4),
        new THREE.MeshStandardMaterial({
          color: ['#EB6F52', '#3A9AD9', '#F2B738', '#7C60DF'][i % 4],
          roughness: 0.68,
          envMapIntensity: 0.2,
        }),
      );
      roof.position.y = 1.15;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      roof.receiveShadow = true;
      house.add(body, roof);
      ctx.group.add(house);

      // Stepping mat numbered 1..count
      const matMat = new THREE.MeshStandardMaterial({
        map: makeLabelTileTexture(String(i + 1), '#EAE0CE', '#231942', 'none', maxAniso),
        roughness: 0.78,
        envMapIntensity: 0.2,
      });
      const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.08, 18), matMat);
      mat.position.set(x, 0.04, 0.35);
      mat.receiveShadow = true;
      ctx.group.add(mat);
      villageMats.push({ mesh: mat, mat: matMat });
    }
    let villagePulse = 0;
    let villageOk = false;
    ctx.onSimulate = (sim) => {
      villagePulse = 1.0;
      villageOk = sim.correct;
      for (const vm of villageMats) {
        vm.mat.emissive.setHex(sim.correct ? 0x2ed573 : 0xff6b4a);
        vm.mat.emissiveIntensity = 0.35;
      }
    };
    ctx.updaters.push((dt, elapsed) => {
      if (villagePulse > 0) {
        villagePulse = Math.max(0, villagePulse - dt);
        villageMats.forEach((vm, idx) => {
          vm.mesh.position.y = villageOk
            ? 0.04 + Math.abs(Math.sin(elapsed * 8 + idx * 0.6)) * 0.14 * villagePulse
            : 0.04;
          vm.mesh.rotation.z = villageOk ? 0 : Math.sin(villagePulse * 24) * 0.08 * villagePulse;
          vm.mat.emissiveIntensity = villageOk ? 0.35 : 0.35 * villagePulse;
        });
      }
    });
  } else if (puzzle.mode === 'happy_market' && puzzle.payload.marketItems) {
    // Cozy market stall with striped awning, goods, and gold coin stacks!
    const stall = new THREE.Group();
    stall.position.set(0, 0, -0.3);
    const counter = new THREE.Mesh(
      new RoundedBoxGeometry(4.6, 0.95, 1.35, 3, 0.09),
      new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.85, envMapIntensity: 0.2 }),
    );
    counter.position.y = 0.475;
    counter.castShadow = true;
    counter.receiveShadow = true;
    stall.add(counter);

    // Posts + striped awning roof
    const postMat = new THREE.MeshStandardMaterial({ color: 0x7c4e2d, roughness: 0.85, envMapIntensity: 0.2 });
    for (const px of [-2.05, 2.05]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8), postMat);
      p.position.set(px, 1.1, -0.45);
      p.castShadow = true;
      stall.add(p);
    }
    const awning = new THREE.Mesh(
      new RoundedBoxGeometry(5.0, 0.16, 1.85, 2, 0.05),
      new THREE.MeshStandardMaterial({ map: makeAwningStripeTexture('#EB6F52', '#EAE0CE'), roughness: 0.78, envMapIntensity: 0.2 }),
    );
    awning.position.set(0, 2.25, -0.15);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    awning.receiveShadow = true;
    stall.add(awning);

    // Market goods on counter
    puzzle.payload.marketItems.forEach((it, idx) => {
      const gx = (idx - (puzzle.payload.marketItems!.length - 1) / 2) * 1.4;
      const box = new THREE.Mesh(
        new RoundedBoxGeometry(0.75, 0.65, 0.65, 3, 0.09),
        new THREE.MeshStandardMaterial({
          map: makeLabelTileTexture(`${it.price}`, it.color, '#F5EFE3', pat, maxAniso),
          roughness: 0.56,
          envMapIntensity: 0.2,
        }),
      );
      box.position.set(gx, 1.28, 0.05);
      box.castShadow = true;
      box.receiveShadow = true;
      stall.add(box);
    });

    // Shiny metallic gold coin stacks in front
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85 });
    const stacks: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const h = 0.12 + (i % 3) * 0.1;
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, h, 18), coinMat);
      stack.position.set(-1.3 + i * 0.85, h / 2, 1.25);
      stack.castShadow = true;
      stack.receiveShadow = true;
      stacks.push(stack);
      ctx.group.add(stack);
    }

    ctx.group.add(stall);

    let marketAnim = 0;
    let marketWin = false;
    ctx.onSimulate = (sim) => {
      marketAnim = 1.1;
      marketWin = sim.correct;
      coinMat.emissive.setHex(sim.correct ? 0x36b368 : 0xeb6f52);
      coinMat.emissiveIntensity = 0.22;
    };
    ctx.updaters.push((dt, elapsed) => {
      if (marketAnim > 0) {
        marketAnim = Math.max(0, marketAnim - dt);
        stacks.forEach((st, idx) => {
          st.scale.y = marketWin
            ? 1 + Math.abs(Math.sin(elapsed * 9 + idx * 0.5)) * 1.1 * marketAnim
            : 1 + Math.sin(marketAnim * 24) * 0.15;
        });
        coinMat.emissiveIntensity = marketWin ? 0.22 : 0.22 * marketAnim;
      } else {
        stacks.forEach((st) => {
          st.scale.y = THREE.MathUtils.damp(st.scale.y, 1, 8, dt);
        });
      }
    });
  } else if (puzzle.mode === 'cube_factory' && puzzle.payload.factoryExamples) {
    // Conveyor belt + spinning gears + central machine box!
    const belt = new THREE.Mesh(
      new RoundedBoxGeometry(6.8, 0.24, 1.35, 3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.82, envMapIntensity: 0.2 }),
    );
    belt.position.set(0, 0.12, 0);
    belt.castShadow = true;
    belt.receiveShadow = true;
    ctx.group.add(belt);

    const machineMat = new THREE.MeshStandardMaterial({ color: 0x3a9ad9, roughness: 0.52, metalness: 0.15, envMapIntensity: 0.2 });
    const machine = new THREE.Mesh(new RoundedBoxGeometry(2.1, 1.9, 1.65, 4, 0.16), machineMat);
    machine.position.set(0, 1.15, 0);
    machine.castShadow = true;
    machine.receiveShadow = true;
    ctx.group.add(machine);

    const gearMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85 });
    const g1 = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 8, 8), gearMat);
    g1.position.set(-0.52, 1.5, 0.85);
    g1.castShadow = true;
    const g2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 6), gearMat);
    g2.position.set(0.5, 1.15, 0.85);
    g2.castShadow = true;
    ctx.group.add(g1, g2);

    // Example input cube on left & glowing output cube on right
    const testIn = new THREE.Mesh(
      new RoundedBoxGeometry(0.75, 0.75, 0.75, 3, 0.1),
      new THREE.MeshStandardMaterial({
        map: makeLabelTileTexture(String(puzzle.payload.factoryTestInput ?? '?'), '#36B368', '#F5EFE3', pat, maxAniso),
        roughness: 0.55,
        envMapIntensity: 0.2,
      }),
    );
    testIn.position.set(-2.2, 0.62, 0);
    testIn.castShadow = true;
    testIn.receiveShadow = true;
    ctx.group.add(testIn);

    const outMat = new THREE.MeshStandardMaterial({
      map: makeLabelTileTexture('?', '#E5C5B6', '#A63A24', pat, maxAniso),
      roughness: 0.56,
      envMapIntensity: 0.2,
    });
    const outBox = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.75, 0.75, 3, 0.1), outMat);
    outBox.position.set(2.2, 0.62, 0);
    outBox.castShadow = true;
    outBox.receiveShadow = true;
    ctx.group.add(outBox);

    let factoryTimer = 0; // 1.0 -> 0.0 simulation window
    let factoryWin = false;
    let factoryRevealed = false;
    let pendingLabel = '?';

    ctx.onSimulate = (sim) => {
      factoryTimer = 1.0;
      factoryWin = sim.correct;
      factoryRevealed = false;
      pendingLabel = sim.label || sim.answer;
      testIn.position.x = -2.2;
      outBox.position.x = 0.2;
      outBox.scale.setScalar(0.15);
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      const activeRun = factoryTimer > 0;
      const spd = solved || activeRun ? 6.2 : 1.1;
      g1.rotation.z += dt * spd;
      g2.rotation.z -= dt * spd * 1.4;

      if (activeRun) {
        factoryTimer = Math.max(0, factoryTimer - dt * 1.05);
        const p = 1 - factoryTimer;
        if (p < 0.42) {
          // Input slides into the machine!
          const t = p / 0.42;
          testIn.position.x = THREE.MathUtils.lerp(-2.2, 0, t);
          machine.scale.set(1 + Math.sin(t * Math.PI) * 0.06, 1 - Math.sin(t * Math.PI) * 0.05, 1);
          machineMat.emissive.setHex(0xffe26a);
          machineMat.emissiveIntensity = Math.sin(t * Math.PI) * 0.32;
        } else {
          if (!factoryRevealed) {
            factoryRevealed = true;
            swapLabelTexture(
              outMat,
              pendingLabel,
              factoryWin ? '#2ED573' : '#FF8A65',
              '#FFFFFF',
              pat,
              maxAniso,
            );
          }
          const t = (p - 0.42) / 0.58;
          testIn.position.x = THREE.MathUtils.lerp(0, -2.2, t);
          outBox.position.x = THREE.MathUtils.lerp(0.2, 2.2, t);
          outBox.scale.setScalar(THREE.MathUtils.lerp(0.25, 1, Math.min(1, t * 1.6)));
          machine.scale.set(1, 1, 1);
          machineMat.emissive.setHex(factoryWin ? 0x2ed573 : 0xff6b4a);
          machineMat.emissiveIntensity = (1 - t) * 0.35;
          if (!factoryWin) {
            outBox.rotation.z = Math.sin(t * 22) * 0.14 * (1 - t);
          } else {
            outBox.rotation.z = 0;
          }
        }
      } else {
        testIn.position.x = THREE.MathUtils.damp(testIn.position.x, -2.2, 6, dt);
        outBox.position.x = THREE.MathUtils.damp(outBox.position.x, 2.2, 6, dt);
        outBox.scale.x = THREE.MathUtils.damp(outBox.scale.x, 1, 8, dt);
        outBox.scale.y = outBox.scale.x;
        outBox.scale.z = outBox.scale.x;
        outBox.rotation.z = THREE.MathUtils.damp(outBox.rotation.z, 0, 8, dt);
        machineMat.emissiveIntensity = solved ? 0.14 : 0;
        testIn.position.y = 0.62 + Math.sin(elapsed * 2.5) * 0.04;
        outBox.position.y = 0.62 + Math.cos(elapsed * 2.5) * 0.04;
      }
    });
  } else if (puzzle.mode === 'word_garden') {
    // Cozy raised flower beds with blooming swaying 3D flowers!
    const bed = new THREE.Mesh(
      new RoundedBoxGeometry(5.6, 0.32, 2.5, 3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x8a5e39, roughness: 0.88, envMapIntensity: 0.2 }),
    );
    bed.position.set(0, 0.16, -0.1);
    bed.castShadow = true;
    bed.receiveShadow = true;
    ctx.group.add(bed);

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.12, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x52372e, roughness: 0.94, envMapIntensity: 0.2 }),
    );
    soil.position.set(0, 0.34, -0.1);
    soil.receiveShadow = true;
    ctx.group.add(soil);

    const flowerHeads: THREE.Group[] = [];
    const petalColors = ['#E87A64', '#F2B738', '#7C60DF', '#4EC978'];
    for (let i = 0; i < 4; i++) {
      const fx = -1.8 + i * 1.2;
      const fg = new THREE.Group();
      fg.position.set(fx, 0.38, -0.1);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.055, 0.85, 8),
        new THREE.MeshStandardMaterial({ color: 0x36b368, roughness: 0.75, envMapIntensity: 0.2 }),
      );
      stem.position.y = 0.42;
      stem.castShadow = true;
      fg.add(stem);

      const head = new THREE.Group();
      head.position.y = 0.9;
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf2b738, roughness: 0.6, envMapIntensity: 0.2 }),
      );
      center.castShadow = true;
      head.add(center);
      const pMat = new THREE.MeshStandardMaterial({ color: petalColors[i], roughness: 0.62, envMapIntensity: 0.2 });
      for (let p = 0; p < 6; p++) {
        const ang = (p / 6) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), pMat);
        pet.position.set(Math.cos(ang) * 0.24, Math.sin(ang) * 0.24, 0);
        pet.castShadow = true;
        head.add(pet);
      }
      fg.add(head);
      flowerHeads.push(head);
      ctx.group.add(fg);
    }

    let gardenMissTimer = 0;
    ctx.onSimulate = (sim) => {
      if (!sim.correct) gardenMissTimer = 0.85;
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      if (gardenMissTimer > 0) gardenMissTimer = Math.max(0, gardenMissTimer - dt);
      flowerHeads.forEach((h, i) => {
        const targetScale = solved
          ? 1.38
          : gardenMissTimer > 0
            ? 0.72
            : 0.92 + Math.sin(elapsed * 2 + i) * 0.05;
        const s = THREE.MathUtils.damp(h.scale.x, targetScale, 6, dt);
        h.scale.setScalar(s);
        h.rotation.z =
          gardenMissTimer > 0
            ? Math.sin(gardenMissTimer * 26) * 0.24 * gardenMissTimer
            : Math.sin(elapsed * 1.8 + i) * 0.09;
      });
    });
  } else if (puzzle.mode === 'little_detective' && puzzle.payload.detectiveEvidence) {
    // Cozy mystery courtyard with glowing clue pedestals + magnifying glass prop!
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: 0xe3d5bc, roughness: 0.85, envMapIntensity: 0.2 }),
    );
    table.position.set(0, 0.11, 0.7);
    table.castShadow = true;
    table.receiveShadow = true;
    ctx.group.add(table);

    puzzle.payload.detectiveEvidence.forEach((ev) => {
      const ped = new THREE.Group();
      ped.position.set(ev.x, 0, ev.z);
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.52, 0.55, 14),
        new THREE.MeshStandardMaterial({ color: 0x6e7a8a, roughness: 0.85, envMapIntensity: 0.2 }),
      );
      col.position.y = 0.275;
      col.castShadow = true;
      col.receiveShadow = true;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 16, 12),
        new THREE.MeshStandardMaterial({ color: ev.color, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.2 }),
      );
      orb.position.y = 0.85;
      orb.castShadow = true;
      ped.add(col, orb);
      ctx.group.add(ped);
    });

    // Oversized brass magnifying glass hero prop
    const lensGroup = new THREE.Group();
    lensGroup.position.set(0, 0.7, 0.7);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.06, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85 }),
    );
    rim.castShadow = true;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 0.58, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4628, roughness: 0.85, envMapIntensity: 0.2 }),
    );
    handle.position.set(0.55, -0.5, 0);
    handle.rotation.z = Math.PI / 4;
    handle.castShadow = true;
    lensGroup.add(rim, handle);
    ctx.group.add(lensGroup);

    let lensTimer = 0;
    let lensWin = false;
    ctx.onSimulate = (sim) => {
      lensTimer = 0.95;
      lensWin = sim.correct;
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      if (lensTimer > 0) {
        lensTimer = Math.max(0, lensTimer - dt);
        lensGroup.position.y = lensWin ? 0.98 + Math.sin(elapsed * 8) * 0.08 : 0.72;
        lensGroup.rotation.z = lensWin ? 0 : Math.sin(lensTimer * 28) * 0.28 * lensTimer;
        lensGroup.scale.setScalar(lensWin ? 1.25 : 1.05);
      } else {
        lensGroup.position.y = 0.72 + Math.sin(elapsed * 1.8) * 0.08;
        lensGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.35;
        lensGroup.rotation.z = THREE.MathUtils.damp(lensGroup.rotation.z, 0, 8, dt);
        lensGroup.scale.setScalar(THREE.MathUtils.damp(lensGroup.scale.x, solved ? 1.22 : 1, 6, dt));
      }
    });
  } else if (puzzle.mode === 'smart_delivery' && puzzle.payload.routeNodes && puzzle.payload.routeEdges) {
    // 3D miniature road network + tiny delivery van that REALLY drives the chosen route!
    const nodeMap = new Map(puzzle.payload.routeNodes.map((n) => [n.id, n]));
    const edgeSegMap = new Map<string, THREE.MeshStandardMaterial>();
    const edgeKey = (a: string, b: string) => (a < b ? `${a}-${b}` : `${b}-${a}`);

    for (const e of puzzle.payload.routeEdges) {
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const segMat = new THREE.MeshStandardMaterial({ color: 0x525c6b, roughness: 0.85, envMapIntensity: 0.2 });
      const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.38), segMat);
      seg.position.set((a.x + b.x) / 2, 0.045, (a.z + b.z) / 2);
      seg.rotation.y = -Math.atan2(dz, dx);
      seg.receiveShadow = true;
      edgeSegMap.set(edgeKey(e.from, e.to), segMat);
      ctx.group.add(seg);
    }

    for (const n of puzzle.payload.routeNodes) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.5, 0.22, 16),
        new THREE.MeshStandardMaterial({
          map: makeLabelTileTexture(
            n.id,
            n.kind === 'start' ? '#36B368' : n.id === 'E' ? '#EB6F52' : '#3A9AD9',
            '#F5EFE3',
            'none',
            maxAniso,
          ),
          roughness: 0.62,
          envMapIntensity: 0.2,
        }),
      );
      pad.position.set(n.x, 0.11, n.z);
      pad.castShadow = true;
      pad.receiveShadow = true;
      ctx.group.add(pad);
    }

    // Cute miniature delivery van
    const van = new THREE.Group();
    const vBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.42, 0.4, 3, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf2b738, roughness: 0.52, envMapIntensity: 0.2 }),
    );
    vBody.position.y = 0.28;
    vBody.castShadow = true;
    const vCab = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.26, 0.36, 2, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xeae0ce, roughness: 0.48, envMapIntensity: 0.2 }),
    );
    vCab.position.set(0.24, 0.42, 0);
    vCab.castShadow = true;
    van.add(vBody, vCab);
    ctx.group.add(van);

    const startNode = nodeMap.get('D') ?? puzzle.payload.routeNodes[0];
    van.position.set(startNode.x, 0.08, startNode.z);

    let pathNodes: { x: number; z: number }[] = [startNode];
    let driveProgress = 0;
    let driving = false;
    let routeWin = false;
    let endWobble = 0;

    ctx.onSimulate = (sim) => {
      for (const m of edgeSegMap.values()) {
        m.color.setHex(0x4b5563);
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
      const ids = sim.answer.split('-').filter(Boolean);
      const pts = ids
        .map((id) => nodeMap.get(id))
        .filter((n): n is NonNullable<typeof n> => Boolean(n));
      pathNodes = pts.length >= 2 ? pts : [startNode, nodeMap.get('E') ?? startNode];

      for (let i = 0; i < ids.length - 1; i++) {
        const segMat = edgeSegMap.get(edgeKey(ids[i], ids[i + 1]));
        if (segMat) {
          segMat.color.setHex(sim.correct ? 0x2ed573 : 0xff7a59);
          segMat.emissive.setHex(sim.correct ? 0x2ed573 : 0xff6b4a);
          segMat.emissiveIntensity = 0.28;
        }
      }

      driveProgress = 0;
      driving = true;
      routeWin = sim.correct;
      endWobble = 0;
      van.position.set(pathNodes[0].x, 0.08, pathNodes[0].z);
    };

    ctx.updaters.push((dt, elapsed) => {
      if (driving && pathNodes.length >= 2) {
        driveProgress = Math.min(1, driveProgress + dt * 0.92);
        const segCount = pathNodes.length - 1;
        const scaled = driveProgress * segCount;
        const segIdx = Math.min(segCount - 1, Math.floor(scaled));
        const localT = scaled - segIdx;
        const a = pathNodes[segIdx];
        const b = pathNodes[segIdx + 1];
        van.position.x = THREE.MathUtils.lerp(a.x, b.x, localT);
        van.position.z = THREE.MathUtils.lerp(a.z, b.z, localT);
        van.position.y = 0.08 + Math.abs(Math.sin(elapsed * 16)) * 0.04;
        van.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        if (driveProgress >= 1) {
          driving = false;
          endWobble = routeWin ? 0.65 : 0.75;
        }
      } else if (endWobble > 0) {
        endWobble = Math.max(0, endWobble - dt);
        van.position.y = routeWin
          ? 0.08 + Math.abs(Math.sin(elapsed * 12)) * 0.14 * endWobble
          : 0.08;
        if (!routeWin) {
          van.rotation.z = Math.sin(endWobble * 28) * 0.16 * endWobble;
        }
      } else {
        van.position.y = 0.08 + Math.sin(elapsed * 5) * 0.02;
        van.rotation.z = THREE.MathUtils.damp(van.rotation.z, 0, 8, dt);
      }
    });
  } else if (puzzle.mode === 'shape_mystery' && puzzle.payload.shapeBlocks) {
    // Rotating futuristic geometric plinth with composite polycube sculpture!
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.35, 0.28, 24),
      new THREE.MeshStandardMaterial({ color: 0x6e7a8a, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.2 }),
    );
    plinth.position.y = 0.14;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    ctx.group.add(plinth);

    const sculpture = new THREE.Group();
    sculpture.position.y = 0.62;
    ctx.group.add(sculpture);

    const unit = 0.72;
    for (const b of puzzle.payload.shapeBlocks) {
      const m = new THREE.Mesh(
        new RoundedBoxGeometry(unit * 0.96, unit * 0.96, unit * 0.96, 3, 0.09),
        new THREE.MeshStandardMaterial({
          map: makeClayNoiseTexture(b.color, maxAniso),
          roughness: 0.54,
          metalness: 0.02,
          envMapIntensity: 0.2,
        }),
      );
      m.position.set(b.x * unit, b.y * unit, b.z * unit);
      m.castShadow = true;
      m.receiveShadow = true;
      sculpture.add(m);
    }

    let shapeTimer = 0;
    let shapeWin = false;
    ctx.onSimulate = (sim) => {
      shapeTimer = 0.9;
      shapeWin = sim.correct;
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      if (shapeTimer > 0) {
        shapeTimer = Math.max(0, shapeTimer - dt);
        sculpture.rotation.y += dt * (shapeWin ? 5.2 : 3.2);
        sculpture.rotation.z = shapeWin ? 0 : Math.sin(shapeTimer * 26) * 0.12 * shapeTimer;
        sculpture.position.y = shapeWin
          ? 0.62 + Math.abs(Math.sin(elapsed * 9)) * 0.22 * shapeTimer
          : 0.62;
      } else {
        sculpture.rotation.y += dt * (solved ? 1.6 : 0.35);
        sculpture.rotation.z = THREE.MathUtils.damp(sculpture.rotation.z, 0, 8, dt);
        sculpture.position.y = THREE.MathUtils.damp(sculpture.position.y, 0.62, 6, dt);
      }
    });
  }

  return ctx;
}
