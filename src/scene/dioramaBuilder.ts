import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WORLD_BY_ID } from '../core/catalog';
import { AttemptSimulation, ArenaId, CompanionId, CosmeticId, LocaleCode, PuzzleInstance } from '../core/types';
import { coinTotal, routeCost, routeReady, routeUnit, type SceneDraft } from '../core/sceneInteraction';
import { addActionTile, addChoiceTray, addSceneLabel, bindChoiceLabels, bindCheckLabel, cargoGeometry, registerSceneTarget } from './scenePieces';
import { CompanionRig, createCompanion } from './characters';
import { createCompanionActivity, type CompanionActivity } from './companionActivities';
import { buildCloudspireCitadel } from './arenas/cloudspireCitadel';
import { buildCascadeAmphitheater } from './arenas/cascadeAmphitheater';
import { buildMeadowRailway } from './arenas/meadowRailway';
import { buildVillageSquare } from './arenas/villageSquare';
import { buildHarborPier } from './arenas/harborPier';
import { buildClockworkDeck } from './arenas/clockworkDeck';
import { buildWisteriaGarden } from './arenas/wisteriaGarden';
import { buildMysteryCourtyard } from './arenas/mysteryCourtyard';
import { buildCanyonMesa } from './arenas/canyonMesa';
import { buildPrismStar } from './arenas/prismStar';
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
  disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[];
  draftUpdaters: ((draft: SceneDraft) => void)[];
  attemptUiUpdaters: ((sim: AttemptSimulation) => void)[];
  companionActivity?: CompanionActivity;
  onSimulate?: (sim: AttemptSimulation) => void;
  onParticleEvent?: (event: ParticleEventPayload) => void;
  /** Optional stage hook allowing arenas to pause decorative loops during reducedMotion/menus. */
  isAmbientPaused?: () => boolean;
}

/** Replaces a mesh material's map with a shared labeled texture. */
function swapLabelTexture(
  mat: THREE.MeshStandardMaterial,
  label: string,
  bgHex: string,
  textHex: string,
  pattern: 'none' | 'dots' | 'stripes' | 'grid',
  maxAniso: number,
) {
  mat.map = makeLabelTileTexture(label, bgHex, textHex, pattern, maxAniso);
  mat.needsUpdate = true;
  // Textures from the shared cache are released when the diorama is retired.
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
  arenaId: ArenaId = 'classic',
): SceneBuildContext {
  const ctx: SceneBuildContext = { group: new THREE.Group(), companions: [], interactables: [], updaters: [], draftUpdaters: [], attemptUiUpdaters: [], disposables: [] };
  if (arenaId === 'cloudspire') {
    buildCloudspireCitadel(ctx, maxAniso);
  } else if (arenaId === 'amphitheater') {
    buildCascadeAmphitheater(ctx, maxAniso);
  } else if (arenaId === 'meadow') {
    buildMeadowRailway(ctx, maxAniso);
  } else if (arenaId === 'village') {
    buildVillageSquare(ctx, maxAniso);
  } else if (arenaId === 'harbor') {
    buildHarborPier(ctx, maxAniso);
  } else if (arenaId === 'clockwork') {
    buildClockworkDeck(ctx, maxAniso);
  } else if (arenaId === 'garden') {
    buildWisteriaGarden(ctx, maxAniso);
  } else if (arenaId === 'courtyard') {
    buildMysteryCourtyard(ctx, maxAniso);
  } else if (arenaId === 'canyon') {
    buildCanyonMesa(ctx, maxAniso);
  } else if (arenaId === 'prism') {
    buildPrismStar(ctx, maxAniso);
  } else {
    addFloatingIslandBase(ctx.group, '#D4C2A3', 8.6, 6.4, maxAniso);
  }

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

  // Toy trees framing the back on Classic Island (themed arenas provide their own framing)
  if (arenaId === 'classic') {
    addSoftTree(ctx.group, -3.2, -1.6, '#36B368', 1.15, maxAniso);
    addSoftTree(ctx.group, -2.5, -2.2, '#4EC978', 0.85, maxAniso);
    addSoftTree(ctx.group, 3.1, -1.7, '#E87A64', 1.05, maxAniso);
    addSoftTree(ctx.group, 2.3, -2.3, '#F2B738', 0.78, maxAniso);
  }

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
  locale: LocaleCode = 'en-US',
  arenaId: ArenaId = 'classic',
): SceneBuildContext {
  const world = WORLD_BY_ID[puzzle.mode];
  const ctx: SceneBuildContext = { group: new THREE.Group(), companions: [], interactables: [], updaters: [], draftUpdaters: [], attemptUiUpdaters: [], disposables: [] };
  const pat = colorblindPatterns ? 'dots' : 'none';
  const isId = locale === 'id-ID';

  if (arenaId === 'cloudspire') {
    buildCloudspireCitadel(ctx, maxAniso);
  } else if (arenaId === 'amphitheater') {
    buildCascadeAmphitheater(ctx, maxAniso);
  } else if (arenaId === 'meadow') {
    buildMeadowRailway(ctx, maxAniso);
  } else if (arenaId === 'village') {
    buildVillageSquare(ctx, maxAniso);
  } else if (arenaId === 'harbor') {
    buildHarborPier(ctx, maxAniso);
  } else if (arenaId === 'clockwork') {
    buildClockworkDeck(ctx, maxAniso);
  } else if (arenaId === 'garden') {
    buildWisteriaGarden(ctx, maxAniso);
  } else if (arenaId === 'courtyard') {
    buildMysteryCourtyard(ctx, maxAniso);
  } else if (arenaId === 'canyon') {
    buildCanyonMesa(ctx, maxAniso);
  } else if (arenaId === 'prism') {
    buildPrismStar(ctx, maxAniso);
  } else {
    addFloatingIslandBase(ctx.group, world.groundColor, 8.8, 6.2, maxAniso);
  }

  // The actual selected mascot is the guide, including in Logic Village.
  let guide: CompanionRig | undefined;
  let guideIsVillager = false;
  const spawnGuide = () => {
    const comp = createCompanion(selectedCompanion, selectedCosmetic, 0.88, maxAniso);
    comp.root.position.set(-3.45, 0, 1.55);
    comp.targetPos.copy(comp.root.position);
    comp.root.rotation.y = 0.55;
    ctx.group.add(comp.root);
    ctx.companions.push(comp);
    registerSceneTarget(ctx, comp.bodyGroup, { type: 'companion_touch' }, .035);
    guide = comp;
  };
  if (puzzle.mode !== 'logic_village') spawnGuide();

  // Shared ambient trees flanking the back horizon on Classic Island
  if (arenaId === 'classic') {
    addSoftTree(ctx.group, -3.55, -2.05, world.primaryColor, 0.92, maxAniso);
    addSoftTree(ctx.group, 3.55, -1.95, world.accentColor, 0.88, maxAniso);
  }

  if (puzzle.mode === 'number_tower' && puzzle.payload.towers) {
    const towers = puzzle.payload.towers;
    const missSet = new Set(puzzle.payload.missingIndices ?? []);
    const maxVal = Math.max(...towers.filter((_, i) => !missSet.has(i)), ...puzzle.choices.map(c => Number(c.value) || 0), 1);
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
      registerSceneTarget(ctx, tGroup, { type: 'tower', index: idx });
    });
    addChoiceTray(ctx, puzzle);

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
      side: 'left' | 'right',
    ) => {
      items.forEach((it, idx) => {
        const ox = (idx - (items.length - 1) / 2) * 0.66;
        const w = createProceduralWeight({
          shape: it.shape,
          label: it.label,
          color: it.color,
          weight: it.hidden ? 5 : it.weight,
          hidden: it.hidden,
          pattern: pat,
          maxAniso,
        });
        // Rest cleanly inside the concave Lathe pan floor (never floating!)
        const baseY = panFloorY + w.baseY - 0.015;
        w.group.position.set(ox, baseY, 0);
        panMount.add(w.group);
        registerSceneTarget(ctx, w.group, { type: 'weight', side, index: idx });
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

    populatePan(leftPanMount, leftItemsData, 'left');
    populatePan(rightPanMount, rightItemsData, 'right');
    addChoiceTray(ctx, puzzle, 2.15);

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
    const step = Math.min(1.04, 5.4 / Math.max(1, cars.length - 1));
    const missingCargos: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseY: number; dropProgress: number }[] = [];

    cars.forEach((car, i) => {
      const cx = -2.05 + i * step;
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
        car.isMissing ? new RoundedBoxGeometry(0.62, 0.62, 0.56, 2, 0.07) : car.shape === 'sphere'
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
      registerSceneTarget(ctx, cg, { type: 'car', index: i }, .04);
    });
    addChoiceTray(ctx, puzzle, 2.1);

    let driveX = 0;
    let missJiggle = 0;
    let departing = false;

    ctx.onSimulate = (sim) => {
      const ch = puzzle.choices.find((c) => c.id === sim.answer);
      const hex = ch?.color ?? (sim.answer.startsWith('#') ? sim.answer.split(':')[0] : '#3F9DF2');
      const shortText = ch?.value !== undefined ? String(ch.value) : '';
      for (const mc of missingCargos) {
        mc.dropProgress = 0;
        if (ch?.shape) {
          const oldGeometry = mc.mesh.geometry;
          mc.mesh.geometry = cargoGeometry(ch.shape, .62);
          oldGeometry.dispose();
        }
        if (shortText) {
          swapLabelTexture(mc.mat, shortText, hex, '#FFFFFF', pat, maxAniso);
        } else {
          mc.mat.map = makeClayNoiseTexture(hex, maxAniso);
          mc.mat.needsUpdate = true;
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
      registerSceneTarget(ctx, house, { type: 'place_villager', index: i });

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
      registerSceneTarget(ctx, mat, { type: 'place_villager', index: i }, .11);
    }
    const villagers = puzzle.payload.villagers.map((villager, index) => {
      const rig = createCompanion(villager.id as CompanionId, villager.id === selectedCompanion ? selectedCosmetic : 'none', .68, maxAniso);
      const waiting = new THREE.Vector3(startX + index * spacing, 0, 2.02);
      rig.root.position.copy(waiting); rig.targetPos.copy(waiting);
      ctx.group.add(rig.root); ctx.companions.push(rig);
      if (villager.id === selectedCompanion) { guide = rig; guideIsVillager = true; }
      const label = addSceneLabel(ctx, rig.root, villager.name, [0, 1.37, 0], 1.6);
      registerSceneTarget(ctx, rig.root, { type: 'select_villager', id: villager.id }, .08);
      return { rig, villager, label, waiting };
    });
    ctx.draftUpdaters.push(draft => {
      villagers.forEach(({ rig, villager, label, waiting }) => {
        const slot = draft.villageOrder.indexOf(villager.id);
        if (slot < 0) rig.targetPos.copy(waiting);
        else rig.targetPos.set(startX + slot * spacing, .11, .35);
        label.setTone(draft.selectedVillager === villager.id ? 'selected' : 'normal');
      });
    });
    const orderResult = addSceneLabel(ctx, ctx.group, isId ? 'Susunan' : 'Order', [0, 2.25, 0], 1.48, 'normal', false);
    orderResult.sprite.visible = false;
    ctx.draftUpdaters.push(() => { orderResult.sprite.visible = false; });
    ctx.attemptUiUpdaters.push(sim => {
      orderResult.setTone(sim.correct ? 'correct' : 'wrong');
      orderResult.sprite.visible = true;
    });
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
      addSceneLabel(ctx, box, `${it.qty} × ${it.price}`, [0, .53, 0], 1.12);
      registerSceneTarget(ctx, box, { type: 'market_item', index: idx });
    });

    // Denomination-labelled coin stacks; visual height tracks the actual
    // player's coin draft, without creating a mesh for every coin.
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85 });
    const coinGeometry = new THREE.CylinderGeometry(.31, .31, .16, 16);
    const stacks: THREE.Mesh[] = [];
    const denoms = puzzle.payload.coinDenoms ?? [];
    const stackScale = denoms.map(() => 1);
    denoms.forEach((value, i) => {
      const base = new THREE.Group();
      base.position.set(-2.62 + i * 1.04, 0, 1.95);
      ctx.group.add(base);
      const stack = new THREE.Mesh(coinGeometry, coinMat);
      stack.position.y = .10;
      stack.castShadow = true;
      stacks.push(stack); base.add(stack);
      addSceneLabel(ctx, base, `+${value}`, [0, .48, 0], .88, 'coin', true);
      registerSceneTarget(ctx, base, { type: 'add_coin', value }, .09);
    });
    const register = addActionTile(ctx, { type: 'submit_coins' }, isId ? 'Cek: 0' : 'Check: 0', 2.72, 1.55, '#39784f', () => true, undefined, 1.45);
    ctx.draftUpdaters.push(draft => {
      denoms.forEach((value, i) => {
        stackScale[i] = 1 + Math.min(5, draft.coinCounts[value] ?? 0) * .45;
        stacks[i].position.y = .08 * stackScale[i] + .02;
      });
      register.label.setText(`${isId ? 'Cek' : 'Check'}: ${coinTotal(draft)}`);
    });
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
            ? stackScale[idx] + Math.abs(Math.sin(elapsed * 9 + idx * 0.5)) * .7 * marketAnim
            : stackScale[idx] + Math.sin(marketAnim * 24) * 0.15;
        });
        coinMat.emissiveIntensity = marketWin ? 0.22 : 0.22 * marketAnim;
      } else {
        stacks.forEach((st, idx) => {
          st.scale.y = THREE.MathUtils.damp(st.scale.y, stackScale[idx], 8, dt);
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
    addSceneLabel(ctx, machine, isId ? 'Contoh ▶' : 'Example ▶', [0, 1.1, .2], 1.4, 'normal', true);
    registerSceneTarget(ctx, machine, { type: 'factory_example' }, .04);
    registerSceneTarget(ctx, testIn, { type: 'factory_test' }, .09);
    registerSceneTarget(ctx, outBox, { type: 'commit_choice' }, .09);
    addChoiceTray(ctx, puzzle, 2.15);
    const inputMat = testIn.material as THREE.MeshStandardMaterial;
    let lastFactoryRun = -1;
    let exampleRun = false;

    let factoryTimer = 0; // 1.0 -> 0.0 simulation window
    let factoryWin = false;
    let factoryRevealed = false;
    let pendingLabel = '?';

    const resetMachine = () => {
      factoryTimer = 0;
      testIn.position.x = -2.2;
      outBox.position.x = 2.2;
      outBox.scale.setScalar(1);
      outBox.rotation.z = 0;
      machine.scale.setScalar(1);
      machineMat.emissiveIntensity = 0;
      swapLabelTexture(inputMat, String(puzzle.payload.factoryTestInput ?? '?'), '#36B368', '#F5EFE3', pat, maxAniso);
      swapLabelTexture(outMat, '?', '#E5C5B6', '#A63A24', pat, maxAniso);
    };
    ctx.draftUpdaters.push(draft => {
      if (draft.factoryRun === lastFactoryRun) return;
      lastFactoryRun = draft.factoryRun;
      const sample = puzzle.payload.factoryExamples?.[draft.factoryExample];
      resetMachine();
      if (!sample) return;
      exampleRun = true;
      factoryTimer = 1;
      factoryRevealed = false;
      pendingLabel = String(sample.output);
      swapLabelTexture(inputMat, String(sample.input), '#36B368', '#F5EFE3', pat, maxAniso);
      outBox.position.x = .2; outBox.scale.setScalar(.15);
    });
    ctx.onSimulate = (sim) => {
      resetMachine();
      exampleRun = false;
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
              exampleRun ? '#3A9AD9' : factoryWin ? '#2ED573' : '#FF8A65',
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
          machineMat.emissive.setHex(exampleRun ? 0x3a9ad9 : factoryWin ? 0x2ed573 : 0xff6b4a);
          machineMat.emissiveIntensity = (1 - t) * 0.35;
          if (!factoryWin && !exampleRun) {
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
    const flowerLabels: ReturnType<typeof addSceneLabel>[] = [];
    let pickedFlower = -1;
    let testedFlower = -1;
    const petalColors = ['#E87A64', '#F2B738', '#7C60DF', '#4EC978', '#EAF3FF'];
    const flowerSpacing = Math.min(1.24, 5.8 / Math.max(1,puzzle.choices.length));
    for (let i = 0; i < puzzle.choices.length; i++) {
      const fx = (i - (puzzle.choices.length - 1) / 2) * flowerSpacing;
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
      const pMat = new THREE.MeshStandardMaterial({ color: petalColors[i % petalColors.length], roughness: 0.62, envMapIntensity: 0.2 });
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
      flowerLabels.push(addSceneLabel(ctx, fg, puzzle.choices[i].label, [0, 1.48, 0], Math.min(1.18, flowerSpacing * .94)));
      registerSceneTarget(ctx, fg, { type: 'pick_choice', id: puzzle.choices[i].id }, .04);
    }
    addActionTile(ctx, { type: 'word_context' }, isId ? 'Konteks' : 'Context', -1.25, 1.8);
    addActionTile(ctx, { type: 'commit_choice' }, isId ? 'Cek kata' : 'Check word', 1.25, 1.8, '#39784f');
    bindChoiceLabels(ctx, new Map(puzzle.choices.map((choice, i) => [choice.id, flowerLabels[i]])));
    ctx.draftUpdaters.push(draft => { pickedFlower = puzzle.choices.findIndex(c => c.id === draft.choice); });

    let gardenMissTimer = 0;
    ctx.onSimulate = (sim) => {
      testedFlower = puzzle.choices.findIndex(c => c.id === sim.answer);
      if (!sim.correct) gardenMissTimer = 0.85;
    };

    ctx.updaters.push((dt, elapsed, solved) => {
      if (gardenMissTimer > 0) gardenMissTimer = Math.max(0, gardenMissTimer - dt);
      flowerHeads.forEach((h, i) => {
        const targetScale = solved && i === testedFlower
          ? 1.38
          : gardenMissTimer > 0 && i === testedFlower
            ? 0.72
            : (i === pickedFlower ? 1.16 : .96) + Math.sin(elapsed * 2 + i) * .03;
        const s = THREE.MathUtils.damp(h.scale.x, targetScale, 6, dt);
        h.scale.setScalar(s);
        h.rotation.z =
          gardenMissTimer > 0 && i === testedFlower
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

    const witnessLabels = new Map<string, ReturnType<typeof addSceneLabel>>();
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
      const plaque = addSceneLabel(ctx, ped, ev.speaker, [0, 1.32, 0], 1.15);
      witnessLabels.set(ev.id, plaque);
      registerSceneTarget(ctx, ped, { type: 'evidence', id: ev.id }, .07);
    });
    ctx.draftUpdaters.push(draft => {
      for (const evidence of puzzle.payload.detectiveEvidence ?? []) {
        witnessLabels.get(evidence.id)?.setText(draft.evidenceSeen.includes(evidence.id) ? '✓ ' + evidence.speaker : evidence.speaker, 'normal');
      }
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
    const concludeLabel = addSceneLabel(ctx, lensGroup, isId ? 'Simpulkan' : 'Conclude', [0, .64, 0], 1.45, 'disabled', false);
    bindCheckLabel(ctx, concludeLabel, draft => Boolean(draft.choice));
    registerSceneTarget(ctx, lensGroup, { type: 'commit_choice' }, .06);
    addChoiceTray(ctx, puzzle, 2.12);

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
      registerSceneTarget(ctx, seg, { type: 'route_edge', from: e.from, to: e.to }, .07);
      const cost = puzzle.payload.costMetric === 'minutes' ? e.minutes : e.distance;
      const badge = addSceneLabel(ctx, ctx.group, String(cost), [(a.x + b.x) / 2, .37, (a.z + b.z) / 2], .56, 'normal', false);
      registerSceneTarget(ctx, badge.sprite, { type: 'route_edge', from: e.from, to: e.to }, .025);
    }

    const nodeMats = new Map<string, THREE.MeshStandardMaterial>();
    const nodeLabels = new Map<string, ReturnType<typeof addSceneLabel>>();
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
      nodeMats.set(n.id, pad.material as THREE.MeshStandardMaterial);
      nodeLabels.set(n.id, addSceneLabel(ctx, pad, n.id, [0, .48, 0], .67));
      registerSceneTarget(ctx, pad, { type: 'route_node', id: n.id }, .12);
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

    const startNode = nodeMap.get(puzzle.payload.routeStart ?? 'D') ?? puzzle.payload.routeNodes[0];
    van.position.set(startNode.x, 0.08, startNode.z);

    let pathNodes: { x: number; z: number }[] = [startNode];
    let driveProgress = 0;
    let driving = false;
    let routeWin = false;
    let endWobble = 0;
    const dispatch = addActionTile(ctx, { type: 'submit_route' }, isId ? 'Cek rute' : 'Check route', 1.25, 2.2, '#39784f', draft => routeReady(puzzle, draft), undefined, 1.55);
    let lastPath = '';
    ctx.draftUpdaters.push(draft => {
      const key = draft.route.join('-');
      if (key === lastPath) return;
      lastPath = key;
      const pathEdges = new Set(draft.route.slice(1).map((id, i) => edgeKey(draft.route[i], id)));
      for (const [edge, material] of edgeSegMap) {
        const selected = pathEdges.has(edge);
        material.color.setHex(selected ? 0x408fd8 : 0x525c6b);
        material.emissive.setHex(selected ? 0x408fd8 : 0);
        material.emissiveIntensity = selected ? .18 : 0;
      }
      for (const [id, material] of nodeMats) {
        const selected = draft.route.includes(id);
        nodeLabels.get(id)?.setTone(selected ? 'selected' : 'normal');
        material.emissive.setHex(selected ? 0x408fd8 : 0);
        material.emissiveIntensity = selected ? .22 : 0;
      }
      dispatch.label.setText(`${routeCost(puzzle, draft.route) ?? 0} ${routeUnit(puzzle, locale)} · ${isId ? 'Cek' : 'Check'}`);
    });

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
    registerSceneTarget(ctx, plinth, { type: 'shape_turn' }, .02);

    const sculpture = new THREE.Group();
    sculpture.position.y = 0.62;
    ctx.group.add(sculpture);

    const unit = 0.72;
    const shapeMats: THREE.MeshStandardMaterial[] = [];
    for (const [index, b] of puzzle.payload.shapeBlocks.entries()) {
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
      shapeMats.push(m.material as THREE.MeshStandardMaterial);
      registerSceneTarget(ctx, m, { type: 'shape_block', index }, .004);
    }
    let targetTurn = 0;
    let plane: THREE.Mesh | undefined;
    if (puzzle.payload.shapeTask === 'symmetry') {
      const blocks = puzzle.payload.shapeBlocks;
      const h = Math.max(...blocks.map(b => b.y)) * unit + unit;
      const extent = Math.max(...blocks.map(b => Math.abs(b.z))) * unit * 2 + unit * 1.5;
      plane = new THREE.Mesh(new THREE.PlaneGeometry(extent, h), new THREE.MeshBasicMaterial({
        color: '#b8e4ff', transparent: true, opacity: .24, depthWrite: false, side: THREE.DoubleSide,
      }));
      plane.rotation.y = Math.PI / 2; plane.position.y = h / 2 - unit / 2;
      plane.visible = false; sculpture.add(plane);
      const mirror = addActionTile(ctx, { type: 'shape_plane' }, isId ? 'Cermin' : 'Mirror', -2.85, -.25, '#6e52b6', undefined, 'normal');
      ctx.draftUpdaters.push(draft => mirror.label.setTone(draft.shapePlane ? 'selected' : 'normal'));
    }
    addChoiceTray(ctx, puzzle, 2.65);
    addActionTile(ctx, { type: 'commit_choice' }, isId ? 'Cek' : 'Check', 2.85, 1.45, '#39784f');
    let lastMarked = new Set<number>();
    ctx.draftUpdaters.push(draft => {
      targetTurn = draft.shapeTurns * Math.PI / 2;
      if (plane) plane.visible = draft.shapePlane;
      const next = new Set(draft.markedBlocks);
      for (const index of lastMarked) if (!next.has(index)) shapeMats[index].emissiveIntensity = 0;
      for (const index of next) if (!lastMarked.has(index)) {
        const material = shapeMats[index];
        material.emissive.setHex(0xf8cb43); material.emissiveIntensity = .65;
      }
      lastMarked = next;
    });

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
        if (solved) sculpture.rotation.y += dt * 1.6;
        else sculpture.rotation.y = THREE.MathUtils.damp(sculpture.rotation.y, targetTurn, 7, dt);
        sculpture.rotation.z = THREE.MathUtils.damp(sculpture.rotation.z, 0, 8, dt);
        sculpture.position.y = THREE.MathUtils.damp(sculpture.position.y, 0.62, 6, dt);
      }
    });
  }

  if (!guide) spawnGuide();
  if (guide) ctx.companionActivity = createCompanionActivity(guide, selectedCompanion, puzzle.mode, guideIsVillager, ctx.group);

  // Compose visual feedback with the existing physical simulation. No
  // grading path is introduced and the tutorial never invokes this callback.
  const simulate = ctx.onSimulate;
  ctx.onSimulate = sim => {
    simulate?.(sim);
    for (const update of ctx.attemptUiUpdaters) update(sim);
  };

  return ctx;
}
