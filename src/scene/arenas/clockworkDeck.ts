import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AtmosphereConfig } from '../atmosphere';
import type { SceneBuildContext } from '../dioramaBuilder';
import { makeContactShadowTexture } from '../textures';
import {
  ArenaBatcher,
  getOrCreateArenaTexture,
  resolveArenaTexSize,
} from './arenaResources';

/**
 * Crisp teal-blue to sunlit amber sky preset matched to the Clockwork Deck
 * concept art: serene industrial sky-workshop floating over warm peach clouds.
 */
export const CLOCKWORK_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.4, 6.2, 5.8).normalize(),
  rayleighCoeff: new THREE.Vector3(0.2, 0.48, 0.92),
  mieCoeff: 0.0095,
  mieDirectionalG: 0.78,
  atmosphereDensity: 0.94,
  aerialScale: 0.4,
  cloudCoverage: 0.52,
  cloudShadowStrength: 0.09,
  cloudWindSpeed: 0.76,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rounded rectangular sky-deck footprint. */
function createRoundedDeckShape(halfW: number, halfD: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = Math.min(radius, halfW * 0.4, halfD * 0.4);
  s.moveTo(-halfW + r, -halfD);
  s.lineTo(halfW - r, -halfD);
  s.quadraticCurveTo(halfW, -halfD, halfW, -halfD + r);
  s.lineTo(halfW, halfD - r);
  s.quadraticCurveTo(halfW, halfD, halfW - r, halfD);
  s.lineTo(-halfW + r, halfD);
  s.quadraticCurveTo(-halfW, halfD, -halfW, halfD - r);
  s.lineTo(-halfW, -halfD + r);
  s.quadraticCurveTo(-halfW, -halfD, -halfW + r, -halfD);
  s.closePath();
  return s;
}

/** Builds a clean extruded toothed brass cogwheel geometry shared by all spinning gears. */
function createGearGeometry(outerR: number, rootR: number, teeth: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.2;
    const a2 = a0 + step * 0.32;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.74;
    if (i === 0) shape.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
    else shape.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  // Center axle hole
  const hole = new THREE.Path();
  hole.absarc(0, 0, rootR * 0.36, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

/**
 * Generates (and caches across level swaps) the slate-steel checkerboard
 * workshop floor PBR texture set with riveted brushed-brass edge framing.
 */
function getClockworkFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `clockwork:deck:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(404917);
    const colorCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    colorCanvas.width = bumpCanvas.width = roughCanvas.width = w;
    colorCanvas.height = bumpCanvas.height = roughCanvas.height = h;

    const c = colorCanvas.getContext('2d')!;
    const b = bumpCanvas.getContext('2d')!;
    const r = roughCanvas.getContext('2d')!;
    c.scale(scale, scale);
    b.scale(scale, scale);
    r.scale(scale, scale);

    const vw = 1024;
    const vh = 768;

    // Outer riveted brushed-brass deck rim border
    const brassG = c.createLinearGradient(0, 0, vw, vh);
    brassG.addColorStop(0, '#D4AB65');
    brassG.addColorStop(0.5, '#C1934D');
    brassG.addColorStop(1, '#A47838');
    c.fillStyle = brassG;
    c.fillRect(0, 0, vw, vh);
    b.fillStyle = '#B8B8B8';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#707070';
    r.fillRect(0, 0, vw, vh);

    // Subtle inset dark seam
    const padX = 76;
    const padY = 72;
    c.fillStyle = '#2F3841';
    c.fillRect(padX - 6, padY - 6, vw - (padX - 6) * 2, vh - (padY - 6) * 2);

    // Checkerboard slate-steel floor tiles
    const cols = 10;
    const rows = 8;
    const tw = (vw - padX * 2) / cols;
    const th = (vh - padY * 2) / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = padX + col * tw;
        const y = padY + row * th;
        const light = (row + col) % 2 === 0;
        const jitter = (rand() - 0.5) * 14;
        const baseR = (light ? 116 : 82) + jitter;
        const baseG = (light ? 131 : 94) + jitter;
        const baseB = (light ? 144 : 107) + jitter;
        c.fillStyle = `rgb(${Math.round(baseR)},${Math.round(baseG)},${Math.round(baseB)})`;
        c.fillRect(x + 2, y + 2, tw - 4, th - 4);

        // Top-left bevel sheen
        c.strokeStyle = light ? 'rgba(220,234,244,0.22)' : 'rgba(180,198,214,0.14)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + 4, y + th - 4);
        c.lineTo(x + 4, y + 4);
        c.lineTo(x + tw - 4, y + 4);
        c.stroke();

        // Bump & roughness variation per metal tile
        const bv = light ? 185 : 158;
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.fillRect(x + 2, y + 2, tw - 4, th - 4);

        const rv = light ? 142 : 168;
        r.fillStyle = `rgb(${rv},${rv},${rv})`;
        r.fillRect(x + 2, y + 2, tw - 4, th - 4);
      }
    }

    // Small brass rivets running around outer deck perimeter
    c.fillStyle = '#805A27';
    for (let x = 44; x <= vw - 44; x += 68) {
      for (const y of [32, vh - 32]) {
        c.beginPath();
        c.arc(x, y, 5, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (let y = 96; y <= vh - 96; y += 68) {
      for (const x of [36, vw - 36]) {
        c.beginPath();
        c.arc(x, y, 5, 0, Math.PI * 2);
        c.fill();
      }
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAniso;
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.anisotropy = maxAniso;
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.anisotropy = maxAniso;

    createdSet = { map, bumpMap, roughnessMap };
    return createdSet;
  };

  return {
    map: getOrCreateArenaTexture(`${keyPrefix}:map`, () => ensureCreated().map),
    bumpMap: getOrCreateArenaTexture(`${keyPrefix}:bump`, () => ensureCreated().bumpMap),
    roughnessMap: getOrCreateArenaTexture(`${keyPrefix}:rough`, () => ensureCreated().roughnessMap),
  };
}

/** Generates (and caches) a crisp vintage analog pressure-gauge dial texture. */
function getGaugeDialTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('clockwork:dial:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#F2E7D0';
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6B4C26';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Tick marks & needle
    ctx.strokeStyle = '#3B342E';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(32 + Math.cos(a) * 18, 32 + Math.sin(a) * 18);
      ctx.lineTo(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 24);
      ctx.stroke();
    }
    ctx.strokeStyle = '#C64732';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(32, 32);
    ctx.lineTo(46, 20);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Generates (and caches) a soft radial amber glow sprite texture for dome lamps. */
function getLampHaloTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('clockwork:halo:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 232, 162, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 184, 78, 0.45)');
    g.addColorStop(1, 'rgba(255, 150, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Generates (and caches) a soft translucent white steam puff sprite texture. */
function getSteamPuffTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('clockwork:steam:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 252, 246, 0.9)');
    g.addColorStop(0.55, 'rgba(232, 236, 240, 0.44)');
    g.addColorStop(1, 'rgba(232, 236, 240, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Builds the Clockwork Deck (Dek Mesin Awan) 3D floating arena:
 * - Wide flat checkerboard slate-steel deck at exact y = 0 with riveted brass rim
 * - Patina teal-blue riveted lower hull lined with copper pipes & interlocking
 *   smoothly spinning brass cogwheels
 * - Back-rim boiler chimney, pressure gauges, wooden workbench, gear housing,
 *   secondary steam chimney, wooden crates, oil cans & tubular teal handrails
 * - Glowing amber corner dome lamps (zero PointLights!) & soft white steam puffs
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildClockworkDeck(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'ClockworkDeckArena';
  ctx.group.add(root);

  const rand = mulberry32(20261337);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getClockworkFloorTextures(maxAniso);
  const dialTex = getGaugeDialTexture();
  const haloTex = getLampHaloTexture();
  const steamTex = getSteamPuffTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.032,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.62,
    metalness: 0.25,
    envMapIntensity: 0.55,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#C89B50',
    roughness: 0.36,
    metalness: 0.72,
    envMapIntensity: 0.85,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    color: '#B86E42',
    roughness: 0.38,
    metalness: 0.68,
    envMapIntensity: 0.78,
  });

  const tealSteelMat = new THREE.MeshStandardMaterial({
    color: '#5B8993',
    roughness: 0.52,
    metalness: 0.35,
    envMapIntensity: 0.45,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#9C6B42',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#3E4852',
    roughness: 0.48,
    metalness: 0.62,
    envMapIntensity: 0.52,
  });

  const dialMat = new THREE.MeshStandardMaterial({
    map: dialTex,
    roughness: 0.45,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const lampGlassMat = new THREE.MeshStandardMaterial({
    color: '#FFE6A2',
    emissive: '#FFAE38',
    emissiveIntensity: 1.48,
    roughness: 0.22,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  lampGlassMat.userData.__skipAtmo = true;

  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
  });
  haloMat.userData.__skipAtmo = true;

  // Shared unit geometries
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  const gearGeo = createGearGeometry(0.68, 0.54, 12, 0.16);

  // ---- 1. Flat Checkerboard Slate-Steel Deck (exact top surface y = 0) ----
  const deckW = 4.9;
  const deckD = 3.45;
  const deckShape = createRoundedDeckShape(deckW, deckD, 0.78);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.computeBoundingBox();
  if (deckGeo.boundingBox) deckGeo.translate(0, -deckGeo.boundingBox.max.y, 0);

  const dPos = deckGeo.attributes.position as THREE.BufferAttribute;
  const dUv = deckGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < dPos.count; i++) {
    dUv.setXY(i, (dPos.getX(i) + deckW) / (deckW * 2), 1 - (dPos.getZ(i) + deckD) / (deckD * 2));
  }
  dUv.needsUpdate = true;
  deckGeo.computeVertexNormals();

  const deckMesh = new THREE.Mesh(deckGeo, [floorMat, brassMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Patina Teal-Blue Riveted Steel Underside Hull & Copper Piping ----
  const hullGeo = new RoundedBoxGeometry(8.9, 1.15, 6.05, 3, 0.24);
  const hullMesh = new THREE.Mesh(hullGeo, tealSteelMat);
  hullMesh.position.y = -0.96;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  root.add(hullMesh);

  // Front & side warm copper steam pipes running underneath the deck rim
  batcher.add(cylGeo, copperMat, -3.15, -1.25, 3.16, 0, 0, Math.PI / 2, 0.09, 2.15, 0.09);
  batcher.add(cylGeo, copperMat, 3.15, -1.25, 3.16, 0, 0, Math.PI / 2, 0.09, 2.15, 0.09);
  batcher.add(cylGeo, copperMat, 0, -1.48, 3.12, 0, 0, Math.PI / 2, 0.08, 7.6, 0.08);
  batcher.add(cylGeo, copperMat, 4.62, -1.18, 0, Math.PI / 2, 0, 0, 0.09, 4.8, 0.09);
  batcher.add(cylGeo, copperMat, -4.62, -1.18, 0, Math.PI / 2, 0, 0, 0.09, 4.8, 0.09);

  // Front safety brass bumper bars with inset amber glowing pips
  for (const bx of [-2.45, 2.45]) {
    batcher.add(boxGeo, brassMat, bx, 0.16, 3.24, 0, 0, 0, 2.1, 0.3, 0.24, { castShadow: true, receiveShadow: true });
    batcher.add(sharedSphereGeo, lampGlassMat, bx - 0.72, 0.16, 3.37, 0, 0, 0, 0.065, 0.065, 0.05);
    batcher.add(sharedSphereGeo, lampGlassMat, bx + 0.72, 0.16, 3.37, 0, 0, 0, 0.065, 0.065, 0.05);
  }

  // Soft floating contact shadow underneath machinery
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.0, 8.2),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.26,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -2.35;
  root.add(shadow);

  // ---- 3. Spinning Brass Cogwheels (Underside Front + Right Side + Back-Right Housing) ----
  const gears: Array<{ mesh: THREE.Mesh; speed: number }> = [];
  const addSpinningGear = (gx: number, gy: number, gz: number, scale: number, ry: number, speed: number) => {
    const m = new THREE.Mesh(gearGeo, brassMat);
    m.position.set(gx, gy, gz);
    m.rotation.y = ry;
    m.scale.setScalar(scale);
    m.castShadow = true;
    root.add(m);
    gears.push({ mesh: m, speed });
  };
  // 3 interlocking front chassis gears
  addSpinningGear(-1.62, -1.04, 3.16, 1.0, 0, 0.55);
  addSpinningGear(-0.18, -0.96, 3.12, 0.72, 0, -0.78);
  addSpinningGear(1.08, -1.06, 3.16, 0.96, 0, 0.58);
  // 2 right-side visible gears
  addSpinningGear(4.56, -1.02, -0.72, 0.85, Math.PI / 2, 0.62);
  addSpinningGear(4.56, -1.04, 0.82, 0.92, Math.PI / 2, -0.58);
  // 2 smaller gears inside back-right gear housing
  addSpinningGear(2.58, 0.48, -2.68, 0.44, 0, 0.95);
  addSpinningGear(2.96, 0.66, -2.68, 0.3, 0, -1.35);

  // ---- 4. Tubular Teal-Blue Handrails along Back & Sides ----
  const addHandrail = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    batcher.add(plainBoxGeo, tealSteelMat, mx, 0.52, mz, 0, angle, 0, len, 0.08, 0.08, { castShadow: true });
    batcher.add(plainBoxGeo, tealSteelMat, mx, 0.28, mz, 0, angle, 0, len, 0.06, 0.06);
    for (const [px, pz] of [[x0, z0], [x1, z1]]) {
      batcher.add(cylGeo, brassMat, px, 0.26, pz, 0, 0, 0, 0.055, 0.52, 0.055, { castShadow: true });
    }
  };
  addHandrail(-4.58, -1.65, -4.58, 1.35);
  addHandrail(-4.05, -3.12, -2.4, -3.12);
  addHandrail(3.45, -3.12, 4.35, -2.65);
  addHandrail(4.58, -1.65, 4.58, 1.35);

  // ---- 5. Back-Rim Workshop Props: Crates, Boiler Chimney, Gauges, Workbench, Gear Box ----
  // Back-left stacked wooden cargo crates & brass oil cans
  batcher.add(boxGeo, woodMat, -3.55, 0.26, -2.68, 0, 0.14, 0, 0.52, 0.52, 0.52, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, woodMat, -2.98, 0.26, -2.72, 0, -0.1, 0, 0.48, 0.48, 0.48, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, woodMat, -3.28, 0.72, -2.7, 0, 0.06, 0, 0.44, 0.44, 0.44, { castShadow: true });
  batcher.add(cylGeo, brassMat, -4.08, 0.16, -2.45, 0, 0, 0, 0.1, 0.32, 0.1);
  batcher.add(cylGeo, brassMat, -3.86, 0.14, -2.32, 0, 0, 0, 0.085, 0.28, 0.085);

  // Back-center-left brass boiler tank + tall flared steam chimney + copper feed pipes + gauges
  const ch1X = -1.25;
  const ch1Z = -2.86;
  batcher.add(cylGeo, brassMat, ch1X, 0.46, ch1Z, 0, 0, 0, 0.42, 0.92, 0.42, { castShadow: true, receiveShadow: true });
  batcher.add(cylGeo, copperMat, ch1X, 1.28, ch1Z, 0, 0, 0, 0.18, 0.95, 0.18, { castShadow: true });
  batcher.add(cylGeo, brassMat, ch1X, 1.76, ch1Z, 0, 0, 0, 0.26, 0.16, 0.26, { castShadow: true });
  batcher.add(cylGeo, copperMat, ch1X - 0.62, 0.36, ch1Z, 0, 0, Math.PI / 2, 0.11, 0.85, 0.11);
  batcher.add(cylGeo, copperMat, ch1X + 0.52, 0.36, ch1Z, 0, 0, Math.PI / 2, 0.11, 0.72, 0.11);
  // Two round pressure gauges with cached dial faces
  for (const [gx, gy] of [[-0.68, 0.98], [-0.28, 0.84]]) {
    batcher.add(cylGeo, brassMat, gx, gy, ch1Z, Math.PI / 2, 0, 0, 0.18, 0.08, 0.18, { castShadow: true });
    batcher.add(cylGeo, dialMat, gx, gy, ch1Z + 0.045, Math.PI / 2, 0, 0, 0.14, 0.02, 0.14);
  }

  // Back-center-right cozy wooden workbench & pegboard
  const wbx = 0.95;
  const wbz = -2.86;
  batcher.add(boxGeo, woodMat, wbx, 0.46, wbz, 0, 0, 0, 1.38, 0.1, 0.68, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, woodMat, wbx, 0.86, wbz - 0.28, 0, 0, 0, 1.32, 0.72, 0.09, { castShadow: true });
  for (const lx of [-0.58, 0.58]) {
    for (const lz of [-0.24, 0.24]) {
      batcher.add(plainBoxGeo, woodMat, wbx + lx, 0.22, wbz + lz, 0, 0, 0, 0.09, 0.44, 0.09);
    }
  }

  // Back-right gear housing arch & secondary slender steam chimney
  batcher.add(boxGeo, darkSteelMat, 2.74, 0.52, -2.86, 0, 0, 0, 1.05, 1.02, 0.34, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, brassMat, 2.74, 1.06, -2.86, 0, 0, 0, 1.12, 0.12, 0.4);
  const ch2X = 3.55;
  const ch2Z = -2.86;
  batcher.add(cylGeo, brassMat, ch2X, 0.76, ch2Z, 0, 0, 0, 0.13, 1.52, 0.13, { castShadow: true });
  batcher.add(cylGeo, brassMat, ch2X, 1.52, ch2Z, 0, 0, 0, 0.2, 0.12, 0.2);

  // ---- 6. Glowing Amber Corner Dome Lamps (Zero PointLights!) ----
  const lamps: Array<[number, number, number]> = [
    [-4.35, 0.24, 2.95],
    [4.35, 0.24, 2.95],
    [-4.35, 0.24, -2.95],
    [4.35, 0.24, -2.95],
    [3.28, 0.84, -2.55],
  ];
  for (const [lx, ly, lz] of lamps) {
    batcher.add(cylGeo, brassMat, lx, ly - 0.12, lz, 0, 0, 0, 0.14, 0.12, 0.14);
    batcher.add(sharedSphereGeo, lampGlassMat, lx, ly + 0.02, lz, 0, 0, 0, 0.12, 0.14, 0.12);
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, ly + 0.04, lz);
    halo.scale.setScalar(0.88);
    halo.userData.__skipAtmo = true;
    root.add(halo);
  }

  batcher.flush(root);

  // ---- 7. Soft Rising White Steam Puffs (5 sprites) ----
  const steamPuffs: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; ox: number; oy: number; oz: number; phase: number; scale: number }> = [];
  for (let i = 0; i < 3; i++) {
    const smMat = new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0.45 });
    smMat.userData.__skipAtmo = true;
    const sp = new THREE.Sprite(smMat);
    root.add(sp);
    steamPuffs.push({ sprite: sp, mat: smMat, ox: ch1X, oy: 1.9, oz: ch1Z, phase: i * 0.33, scale: 1.0 });
  }
  for (let i = 0; i < 2; i++) {
    const smMat = new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0.42 });
    smMat.userData.__skipAtmo = true;
    const sp = new THREE.Sprite(smMat);
    root.add(sp);
    steamPuffs.push({ sprite: sp, mat: smMat, ox: ch2X, oy: 1.62, oz: ch2Z, phase: i * 0.5 + 0.18, scale: 0.72 });
  }

  // ---- 8. Warm Peach-Cream Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'ClockworkCloudSea';
  root.add(cloudLayer);

  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#FFF2DF',
    emissive: '#EED0AA',
    emissiveIntensity: 0.14,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudCreamMat.userData.__skipAtmo = true;
  const cloudPeachMat = new THREE.MeshStandardMaterial({
    color: '#EBC89E',
    emissive: '#D6A472',
    emissiveIntensity: 0.12,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudPeachMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.6, -2.55, -3.4, 1.5],
    [-5.0, -3.35, 1.6, 1.35],
    [-2.5, -3.75, -5.6, 1.7],
    [2.6, -3.65, -5.2, 1.65],
    [6.1, -2.65, -3.4, 1.55],
    [5.0, -3.3, 1.6, 1.34],
    [0.0, -4.05, -2.6, 1.85],
  ];
  for (const [cx, cy, cz, sc] of cloudClusters) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.5) * sc;
      const angle = (i / 5) * Math.PI * 2 + rand() * 0.6;
      const dist = i === 0 ? 0 : (0.55 + rand() * 0.55) * sc;
      cloudBatcher.add(
        sharedSphereGeo,
        i % 2 === 0 ? cloudCreamMat : cloudPeachMat,
        cx + Math.cos(angle) * dist,
        cy + (rand() - 0.5) * 0.28 * sc + (i === 0 ? 0.16 * sc : 0),
        cz + Math.sin(angle) * dist * 0.72,
        0,
        0,
        0,
        r * 1.25,
        r * 0.78,
        r * 1.05,
        { castShadow: false, receiveShadow: false, name: 'ClockworkClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 9. Ultra-Lean Ambient Animation (spinning gears, steam puffs, gentle lamp pulse & cloud drift) ----
  ctx.updaters.push((dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    for (let i = 0; i < gears.length; i++) {
      const g = gears[i];
      g.mesh.rotation.z += dt * g.speed;
    }

    for (let i = 0; i < steamPuffs.length; i++) {
      const p = steamPuffs[i];
      const u = (elapsed * 0.28 + p.phase) % 1;
      p.sprite.position.set(
        p.ox + Math.sin(elapsed * 1.1 + i * 2.0) * 0.1 + u * 0.26,
        p.oy + u * 1.15,
        p.oz - u * 0.1,
      );
      p.sprite.scale.setScalar((0.28 + u * 0.56) * p.scale);
      p.mat.opacity = Math.sin(u * Math.PI) * 0.44;
    }

    const pulse = 1 + Math.sin(elapsed * 3.8) * 0.08;
    lampGlassMat.emissiveIntensity = 1.48 * pulse;
    haloMat.opacity = 0.54 * pulse;

    cloudLayer.position.y = Math.sin(elapsed * 0.34) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.17) * 0.12;
  });
}
