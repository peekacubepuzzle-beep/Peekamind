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
 * Bright Mediterranean turquoise-to-apricot sunlight preset tuned for
 * Cascade Amphitheater: clear azure sky blending into sunlit golden horizon clouds.
 */
export const AMPHITHEATER_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.4, 8.2, 5.4).normalize(),
  rayleighCoeff: new THREE.Vector3(0.14, 0.56, 0.94),
  mieCoeff: 0.0085,
  mieDirectionalG: 0.76,
  atmosphereDensity: 0.88,
  aerialScale: 0.42,
  cloudCoverage: 0.52,
  cloudShadowStrength: 0.1,
  cloudWindSpeed: 0.72,
};

interface LanternEntry {
  glassMat: THREE.MeshStandardMaterial;
  haloMat: THREE.SpriteMaterial;
  phase: number;
}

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

/** Creates an oval shape (used for the flat central deck and stepped lower terrace). */
function createOvalShape(rx: number, rz: number, segments = 48): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * rz;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Creates a curved arc slab shape (used for rear amphitheater seating tiers & architraves). */
function createArcBandShape(
  innerRx: number,
  innerRz: number,
  outerRx: number,
  outerRz: number,
  startAng: number,
  endAng: number,
  segments = 20,
): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = startAng + (i / segments) * (endAng - startAng);
    const x = Math.cos(a) * outerRx;
    const y = Math.sin(a) * outerRz;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startAng + (i / segments) * (endAng - startAng);
    s.lineTo(Math.cos(a) * innerRx, Math.sin(a) * innerRz);
  }
  s.closePath();
  return s;
}

/**
 * Generates (and caches across levels) the Mediterranean amphitheater floor PBR maps:
 * - Warm cream limestone & sunlit terracotta checkerboard inside a carved ring
 * - Diamond-lattice terracotta border molding
 * - Outer flagstone apron
 */
function getAmphitheaterFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `amphitheater:floor:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(55210);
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
    const cx = vw * 0.5;
    const cy = vh * 0.5;

    // Outer terracotta stone mortar & warm base
    c.fillStyle = '#B88964';
    c.fillRect(0, 0, vw, vh);
    b.fillStyle = '#484848';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#EDEDED';
    r.fillRect(0, 0, vw, vh);

    // Subtle sunlit checkerboard flagstone grid across outer ring + inner oval
    const tile = 74;
    for (let gx = -9; gx <= 9; gx++) {
      for (let gy = -7; gy <= 7; gy++) {
        const tx = cx + gx * tile - tile * 0.5;
        const ty = cy + gy * tile - tile * 0.5;
        const isCream = (gx + gy) % 2 === 0;
        const lum = (rand() - 0.5) * 14;
        const rr = isCream ? 236 + lum : 220 + lum;
        const gg = isCream ? 216 + lum * 0.92 : 150 + lum * 0.85;
        const bb = isCream ? 184 + lum * 0.82 : 108 + lum * 0.72;

        c.fillStyle = `rgb(${Math.round(Math.min(255, Math.max(0, rr)))},${Math.round(Math.min(255, Math.max(0, gg)))},${Math.round(Math.min(255, Math.max(0, bb)))})`;
        c.beginPath();
        c.roundRect(tx + 3, ty + 3, tile - 6, tile - 6, 7);
        c.fill();

        c.strokeStyle = 'rgba(255,248,232,0.3)';
        c.lineWidth = 2.5;
        c.beginPath();
        c.roundRect(tx + 5, ty + 5, tile - 10, tile - 10, 6);
        c.stroke();

        const bv = Math.round(186 + (rand() - 0.5) * 24);
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.beginPath();
        b.roundRect(tx + 3, ty + 3, tile - 6, tile - 6, 7);
        b.fill();

        const rv = isCream ? 196 : 214;
        r.fillStyle = `rgb(${rv},${rv},${rv})`;
        r.beginPath();
        r.roundRect(tx + 3, ty + 3, tile - 6, tile - 6, 7);
        r.fill();
      }
    }

    // Carved oval diamond-lattice border band framing the central puzzle floor
    c.save();
    b.save();
    c.translate(cx, cy);
    b.translate(cx, cy);
    c.scale(1.22, 0.92);
    b.scale(1.22, 0.92);

    c.strokeStyle = '#EFE0C4';
    c.lineWidth = 34;
    c.beginPath();
    c.arc(0, 0, 290, 0, Math.PI * 2);
    c.stroke();

    c.strokeStyle = '#D2865E';
    c.lineWidth = 20;
    c.beginPath();
    c.arc(0, 0, 290, 0, Math.PI * 2);
    c.stroke();

    // Diamond lattice motif along the border ring
    c.strokeStyle = '#F5E7CE';
    c.lineWidth = 3.2;
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 0.5) / steps) * Math.PI * 2;
      const a2 = ((i + 1) / steps) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(a0) * 280, Math.sin(a0) * 280);
      c.lineTo(Math.cos(a1) * 300, Math.sin(a1) * 300);
      c.lineTo(Math.cos(a2) * 280, Math.sin(a2) * 280);
      c.stroke();
    }

    b.strokeStyle = '#CCCCCC';
    b.lineWidth = 26;
    b.beginPath();
    b.arc(0, 0, 290, 0, Math.PI * 2);
    b.stroke();
    c.restore();
    b.restore();

    // Fine warm stone speckles
    const speckles = Math.round(1200 * scale);
    for (let i = 0; i < speckles; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      c.fillStyle = i % 2 === 0 ? 'rgba(255,250,235,0.14)' : 'rgba(130,86,52,0.1)';
      c.fillRect(px, py, 2, 2);
    }

    // Gentle sunlit vignette near perimeter walls
    const edgeGrad = c.createRadialGradient(cx, cy, vh * 0.28, cx, cy, vw * 0.54);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(116,78,48,0.2)');
    c.fillStyle = edgeGrad;
    c.fillRect(0, 0, vw, vh);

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

/** Generates (and caches) scrolling turquoise-white waterfall cascade streaks. */
function getWaterfallTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`amphitheater:waterfall:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const vs = 256;
    const g = ctx.createLinearGradient(0, 0, vs, 0);
    g.addColorStop(0, '#44A7C2');
    g.addColorStop(0.5, '#7ED4E6');
    g.addColorStop(1, '#44A7C2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vs, vs);

    const rand = mulberry32(77312);
    for (let i = 0; i < 42; i++) {
      const x = rand() * vs;
      const y = rand() * vs;
      const w = 4 + rand() * 14;
      const h = 38 + rand() * 88;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.68)' : 'rgba(218,248,255,0.42)';
      // Wrap vertically for seamless infinite scrolling
      ctx.fillRect(x, y, w, h);
      if (y + h > vs) ctx.fillRect(x, y - vs, w, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Generates (and caches) subtle fluted limestone texture for classical columns. */
function getFlutedStoneTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(128, maxAniso);
  return getOrCreateArenaTexture(`amphitheater:fluted:${size}`, () => {
    const scale = size / 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const vs = 128;
    ctx.fillStyle = '#EAE0C9';
    ctx.fillRect(0, 0, vs, vs);
    const flutes = 10;
    const fw = vs / flutes;
    for (let i = 0; i < flutes; i++) {
      const g = ctx.createLinearGradient(i * fw, 0, (i + 1) * fw, 0);
      g.addColorStop(0, '#CAB696');
      g.addColorStop(0.5, '#F4EAD5');
      g.addColorStop(1, '#CAB696');
      ctx.fillStyle = g;
      ctx.fillRect(i * fw, 0, fw, vs);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Cached soft warm amber radial halo texture for garden lanterns. */
function getGardenHaloTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('amphitheater:lantern-halo', () => {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 3, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255, 232, 148, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 186, 82, 0.42)');
    g.addColorStop(1, 'rgba(255, 152, 54, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Sculpted Mediterranean terracotta amphora urn geometry (LatheGeometry). */
function createAmphoraGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.14, 0.06),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.25, 0.42),
    new THREE.Vector2(0.16, 0.58),
    new THREE.Vector2(0.11, 0.68),
    new THREE.Vector2(0.16, 0.74),
    new THREE.Vector2(0.12, 0.75),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted tall slender Mediterranean cypress canopy geometry (LatheGeometry). */
function createCypressGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.34, 0.35),
    new THREE.Vector2(0.38, 0.75),
    new THREE.Vector2(0.32, 1.25),
    new THREE.Vector2(0.2, 1.72),
    new THREE.Vector2(0.08, 2.04),
    new THREE.Vector2(0.0, 2.18),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Cascade Amphitheater 3D floating arena:
 * - Zero VRAM leak: all textures cached via `getOrCreateArenaTexture` & disposed on switch.
 * - Ultra-low draw calls: steps, columns, capitals, rim pavers, wooden brackets, amphoras,
 *   ivy clusters, rocks, and sunset clouds batched into `InstancedMesh`es.
 * - Smooth animated twin waterfalls using zero-allocation scrolling texture offset.
 * - Flat unobstructed oval checkerboard deck at y = 0 fitting all 10 puzzle modes.
 */
export function buildCascadeAmphitheater(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'CascadeAmphitheaterArena';
  ctx.group.add(root);

  const rand = mulberry32(20260888);
  const batcher = new ArenaBatcher();
  const lanterns: LanternEntry[] = [];

  // ---- Shared Cached PBR Textures & Materials ----
  const floorTex = getAmphitheaterFloorTextures(maxAniso);
  const waterfallTex = getWaterfallTexture(maxAniso);
  const flutedTex = getFlutedStoneTexture(maxAniso);
  const haloTex = getGardenHaloTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.04,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.25,
  });

  const creamStoneMat = new THREE.MeshStandardMaterial({
    color: '#EFE1C5',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const columnMat = new THREE.MeshStandardMaterial({
    map: flutedTex,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });

  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: '#DFC59B',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: '#D47F56',
    roughness: 0.74,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#9C7856',
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const rockDarkMat = new THREE.MeshStandardMaterial({
    color: '#7A5B40',
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7E5434',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const cypressMat = new THREE.MeshStandardMaterial({
    color: '#5C8A3F',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const ivyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#C99843',
    roughness: 0.34,
    metalness: 0.78,
    envMapIntensity: 0.85,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    color: '#A8EDF7',
    emissive: '#3EA3BA',
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    envMapIntensity: 0.6,
  });
  waterMat.userData.__skipAtmo = true;

  const poolMat = new THREE.MeshStandardMaterial({
    color: '#4BB8CB',
    emissive: '#287B91',
    emissiveIntensity: 0.18,
    roughness: 0.12,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 0.72,
  });
  poolMat.userData.__skipAtmo = true;

  const foamMat = new THREE.MeshBasicMaterial({
    color: '#F2FBFF',
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  foamMat.userData.__skipAtmo = true;

  // Shared unit & sculpted geometries
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.1);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  const sharedCylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  const rockGeo = new THREE.DodecahedronGeometry(0.66, 0);
  const amphoraGeo = createAmphoraGeometry();
  const cypressGeo = createCypressGeometry();
  const potGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.3, 10);

  // ---- 1. Main Oval Playable Deck (exact top surface y = 0) ----
  const deckRx = 4.65;
  const deckRz = 3.25;
  const deckShape = createOvalShape(deckRx, deckRz, 48);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.computeBoundingBox();
  if (deckGeo.boundingBox) deckGeo.translate(0, -deckGeo.boundingBox.max.y, 0);

  const dPos = deckGeo.attributes.position as THREE.BufferAttribute;
  const dUv = deckGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < dPos.count; i++) {
    dUv.setXY(i, (dPos.getX(i) + deckRx) / (deckRx * 2), 1 - (dPos.getZ(i) + deckRz) / (deckRz * 2));
  }
  dUv.needsUpdate = true;
  deckGeo.computeVertexNormals();

  const deckMesh = new THREE.Mesh(deckGeo, [floorMat, warmStoneMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Lower Wrap-Around Apron Ledge, Pavers, Front Steps & Timber Brackets ----
  const apronShape = createOvalShape(5.22, 3.82, 48);
  const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
    depth: 0.4,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  apronGeo.rotateX(Math.PI / 2);
  apronGeo.computeBoundingBox();
  if (apronGeo.boundingBox) apronGeo.translate(0, -apronGeo.boundingBox.max.y - 0.34, 0);
  const apronMesh = new THREE.Mesh(apronGeo, warmStoneMat);
  apronMesh.receiveShadow = true;
  apronMesh.castShadow = true;
  root.add(apronMesh);

  // Alternating cream/terracotta rim paving blocks + wooden support brackets underneath
  const paverTint = new THREE.Color();
  const rimCount = 26;
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * Math.PI * 2;
    const sinA = Math.sin(a);
    // Keep front & sides crisp; rear is backed by seating tiers & waterfall rocks
    if (sinA < -0.58) continue;
    const px = Math.cos(a) * 5.0;
    const pz = Math.sin(a) * 3.6;
    const isCream = i % 2 === 0;
    paverTint.set(isCream ? '#EFE1C5' : '#D98E66').offsetHSL(0, 0, (rand() - 0.5) * 0.04);
    batcher.add(boxGeo, creamStoneMat, px, -0.35, pz, 0, -a + Math.PI * 0.5, 0, 0.72, 0.16, 0.52, {
      color: paverTint,
      castShadow: false,
      receiveShadow: true,
      name: 'AmphitheaterRimPavers',
    });

    // Timber cantilever brackets along front underside
    if (sinA > 0.25 && i % 2 === 0) {
      batcher.add(boxGeo, woodMat, px * 0.98, -0.78, pz * 0.98, 0.28, -a + Math.PI * 0.5, 0, 0.16, 0.48, 0.24, {
        castShadow: false,
        receiveShadow: false,
        name: 'AmphitheaterBrackets',
      });
    }
  }

  // Symmetrical left & right front descending staircases
  for (const side of [-1, 1]) {
    const sx = side * 3.12;
    const sz = 2.66;
    const srot = side * -0.54;
    batcher.addInRotatedFrame(boxGeo, creamStoneMat, sx, -0.1, sz, srot, 0, 0, 0, 0, 0, 0, 1.08, 0.2, 0.42, {
      castShadow: false,
      receiveShadow: true,
    });
    batcher.addInRotatedFrame(boxGeo, creamStoneMat, sx, -0.24, sz, srot, 0, 0, 0.34, 0, 0, 0, 1.08, 0.18, 0.42, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ---- 3. Tapered Floating Limestone Cliff Underside ----
  const cragGeo = new THREE.ConeGeometry(4.85, 2.55, 11, 3);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wobble = 0.88 + rand() * 0.22;
    cPos.setX(i, x * wobble * 1.1);
    cPos.setZ(i, z * wobble * 0.8);
    if (y > -1.0) cPos.setY(i, y + (rand() - 0.5) * 0.18);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, rockMat);
  cragCore.position.y = -2.02;
  root.add(cragCore);

  for (let i = 0; i < 24; i++) {
    const layer = i < 15 ? 0 : 1;
    const ang = (i / (layer === 0 ? 15 : 9)) * Math.PI * 2 + rand() * 0.4;
    const rx = (layer === 0 ? 3.85 : 2.1) + (rand() - 0.5) * 0.55;
    const rz = (layer === 0 ? 2.65 : 1.5) + (rand() - 0.5) * 0.45;
    const ry = layer === 0 ? -1.25 - rand() * 0.42 : -2.05 - rand() * 0.45;
    const sc = layer === 0 ? 0.95 + rand() * 0.5 : 0.8 + rand() * 0.45;
    paverTint.set(layer === 0 ? '#A07A57' : '#7F5E42').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    batcher.add(rockGeo, rockDarkMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 2, rand() * 2, rand() * 2, sc * 1.25, sc * 0.85, sc, {
      color: paverTint,
      castShadow: false,
      receiveShadow: false,
      name: 'AmphitheaterUndersideRocks',
    });
  }

  // Contact grounding disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(10.8, 7.8),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.22,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.32;
  root.add(shadow);

  // ---- 4. Split Rear Curved Amphitheater Seating + Classical Ionic Colonnades ----
  const addArcWing = (startAng: number, endAng: number, colAngles: number[]) => {
    // 3 rising semicircular stone step tiers
    for (let step = 0; step < 3; step++) {
      const innerRx = 3.72 + step * 0.34;
      const innerRz = 2.48 + step * 0.28;
      const outerRx = innerRx + 0.42;
      const outerRz = innerRz + 0.36;
      const stepShape = createArcBandShape(innerRx, innerRz, outerRx, outerRz, startAng, endAng, 16);
      const stepGeo = new THREE.ExtrudeGeometry(stepShape, {
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 1,
      });
      stepGeo.rotateX(Math.PI / 2);
      stepGeo.computeBoundingBox();
      if (stepGeo.boundingBox) {
        stepGeo.translate(0, -stepGeo.boundingBox.min.y + step * 0.24, 0);
      }
      const stepMesh = new THREE.Mesh(stepGeo, step % 2 === 0 ? creamStoneMat : warmStoneMat);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      root.add(stepMesh);
    }

    // Fluted classical Ionic columns on top terrace
    const colY = 0.72;
    const colH = 1.65;
    for (const a of colAngles) {
      const cx = Math.cos(a) * 4.46;
      const cz = Math.sin(a) * 3.12;
      batcher.add(boxGeo, creamStoneMat, cx, colY + 0.09, cz, 0, -a, 0, 0.48, 0.18, 0.48, {
        castShadow: true,
        receiveShadow: true,
        name: 'AmphitheaterColumnBases',
      });
      batcher.add(sharedCylGeo, columnMat, cx, colY + 0.18 + colH * 0.5, cz, 0, 0, 0, 0.17, colH, 0.17, {
        castShadow: true,
        receiveShadow: true,
        name: 'AmphitheaterColumns',
      });
      batcher.add(boxGeo, creamStoneMat, cx, colY + 0.18 + colH + 0.08, cz, 0, -a, 0, 0.5, 0.16, 0.5, {
        castShadow: true,
        receiveShadow: true,
        name: 'AmphitheaterCapitals',
      });
    }

    // Curved entablature architrave beam capping the colonnade
    const beamShape = createArcBandShape(4.16, 2.86, 4.78, 3.38, startAng - 0.03, endAng + 0.03, 18);
    const beamGeo = new THREE.ExtrudeGeometry(beamShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    });
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.computeBoundingBox();
    if (beamGeo.boundingBox) {
      beamGeo.translate(0, -beamGeo.boundingBox.min.y + colY + 0.18 + colH + 0.16, 0);
    }
    const beamMesh = new THREE.Mesh(beamGeo, creamStoneMat);
    beamMesh.castShadow = true;
    beamMesh.receiveShadow = true;
    root.add(beamMesh);

    // Draped ivy tufts clinging gracefully across the curved entablature
    for (let i = 0; i < 6; i++) {
      const a = startAng + 0.06 + (i / 5) * (endAng - startAng - 0.12);
      const ix = Math.cos(a) * 4.46;
      const iz = Math.sin(a) * 3.12;
      const iy = colY + 0.18 + colH + 0.44 + (rand() - 0.5) * 0.08;
      paverTint.set(i % 2 === 0 ? '#5D9B45' : '#79BA56');
      batcher.add(sharedSphereGeo, ivyMat, ix, iy, iz, 0, 0, 0, 0.24, 0.15, 0.22, {
        color: paverTint,
        castShadow: false,
        receiveShadow: false,
        name: 'AmphitheaterIvy',
      });
    }
  };

  // Remember: Extrude rotated +Math.PI/2 around X maps shape +Y -> world +Z, so rear is negative angles!
  // Left rear wing (angles ~ -2.62 .. -1.88 rad) & Right rear wing (~ -1.16 .. -0.52 rad),
  // leaving a dramatic open gap at center-rear (-1.88 .. -1.16) for the twin waterfalls!
  addArcWing(-2.62, -1.86, [-2.54, -2.24, -1.94]);
  addArcWing(-1.18, -0.52, [-1.1, -0.82, -0.58]);

  // ---- 5. Hero Center-Rear Twin Waterfall Grotto ----
  const rockClusterSpecs: Array<[number, number, number, number, number, number]> = [
    [0.52, 0.92, -3.28, 1.38, 1.85, 1.02],
    [-0.45, 0.62, -3.25, 0.95, 1.25, 0.85],
    [1.35, 0.82, -3.02, 1.08, 1.62, 0.95],
    [0.05, 1.15, -3.48, 1.25, 2.05, 1.0],
    [0.88, 1.65, -3.38, 0.82, 0.78, 0.78],
    [-0.86, 0.42, -3.08, 0.68, 0.82, 0.68],
  ];
  for (const [rx, ry, rz, sx, sy, sz] of rockClusterSpecs) {
    paverTint.set('#A57E59').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    batcher.add(rockGeo, rockMat, rx, ry, rz, rand() * 0.6, rand() * 2, rand() * 0.4, sx, sy, sz, {
      color: paverTint,
      castShadow: true,
      receiveShadow: true,
      name: 'AmphitheaterGrottoRocks',
    });
  }

  // Turquoise upper spring pool + main lower splash basin
  const poolGeo = new THREE.CylinderGeometry(0.92, 0.95, 0.14, 18);
  const lowerPool = new THREE.Mesh(poolGeo, poolMat);
  lowerPool.position.set(0.28, 0.07, -2.56);
  lowerPool.scale.set(1.38, 1, 0.82);
  root.add(lowerPool);

  const upperPool = new THREE.Mesh(poolGeo, poolMat);
  upperPool.position.set(0.45, 1.54, -3.12);
  upperPool.scale.set(0.75, 0.7, 0.58);
  root.add(upperPool);

  // Main broad cascade + smaller side cascade (single shared scrolling texture!)
  const fallGeo = new THREE.PlaneGeometry(0.92, 1.56, 1, 4);
  const mainFall = new THREE.Mesh(fallGeo, waterMat);
  mainFall.position.set(0.46, 0.82, -2.66);
  mainFall.rotation.x = -0.18;
  root.add(mainFall);

  const sideFall = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.96, 1, 3), waterMat);
  sideFall.position.set(-0.34, 0.52, -2.74);
  sideFall.rotation.x = -0.26;
  sideFall.rotation.z = -0.16;
  root.add(sideFall);

  // Whitewater splash foam clouds gently pulsing at cascade bases
  const foamGroup = new THREE.Group();
  foamGroup.position.set(0.28, 0.16, -2.42);
  const foamSpecs: Array<[number, number, number, number]> = [
    [0.18, 0.04, 0, 0.24],
    [0.36, 0.06, -0.08, 0.2],
    [0.02, 0.05, 0.06, 0.18],
    [-0.56, -0.02, -0.12, 0.18],
    [-0.68, 0.0, -0.06, 0.14],
  ];
  for (const [fx, fy, fz, fr] of foamSpecs) {
    const fm = new THREE.Mesh(sharedSphereGeo, foamMat);
    fm.position.set(fx, fy, fz);
    fm.scale.set(fr * 1.4, fr * 0.65, fr);
    foamGroup.add(fm);
  }
  root.add(foamGroup);

  // ---- 6. Mediterranean Cypress Trees, Terracotta Amphoras & Glowing Lanterns ----
  const addLantern = (x: number, y: number, z: number, phase: number) => {
    batcher.add(boxGeo, brassMat, x, y + 0.04, z, 0, 0, 0, 0.22, 0.06, 0.22);
    batcher.add(boxGeo, brassMat, x, y + 0.36, z, 0, 0, 0, 0.24, 0.06, 0.24);
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#FFE9A8',
      emissive: '#FFBA4A',
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.0,
      envMapIntensity: 0.1,
    });
    glassMat.userData.__skipAtmo = true;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.24, 6), glassMat);
    glass.position.set(x, y + 0.2, z);
    root.add(glass);

    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
    });
    haloMat.userData.__skipAtmo = true;
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(x, y + 0.2, z);
    halo.scale.setScalar(0.95);
    halo.userData.__skipAtmo = true;
    root.add(halo);
    lanterns.push({ glassMat, haloMat, phase });
  };

  for (const side of [-1, 1]) {
    // Tall slender Mediterranean cypress framing outer wing
    const cx = side * 4.22;
    const cz = -0.35;
    batcher.add(potGeo, terracottaMat, cx, 0.15, cz, 0, 0, 0, 1.15, 1.0, 1.15, {
      castShadow: false,
      receiveShadow: true,
    });
    batcher.add(cypressGeo, cypressMat, cx, 0.36, cz, 0, rand() * Math.PI, 0, 1.0, 1.08, 1.0, {
      castShadow: true,
      receiveShadow: true,
      name: 'AmphitheaterCypress',
    });

    // Small potted olive shrub beside cypress
    batcher.add(potGeo, terracottaMat, side * 4.62, 0.12, 0.18, 0, 0, 0, 0.85, 0.85, 0.85);
    batcher.add(sharedSphereGeo, ivyMat, side * 4.62, 0.42, 0.18, 0, 0, 0, 0.32, 0.28, 0.3, {
      color: '#6CA24A',
      castShadow: false,
      receiveShadow: true,
    });

    // Paired terracotta amphora urns
    batcher.add(amphoraGeo, terracottaMat, side * 3.74, 0, -0.78, 0, 0, 0, 1.0, 1.05, 1.0, {
      castShadow: false,
      receiveShadow: true,
      name: 'AmphitheaterAmphoras',
    });
    batcher.add(amphoraGeo, terracottaMat, side * 3.92, 0, -0.25, 0, 0, 0, 0.72, 0.74, 0.72, {
      castShadow: false,
      receiveShadow: true,
    });

    // Warm golden brass garden lantern right at foot of colonnade steps
    addLantern(side * 3.38, 0, -0.96, side > 0 ? 1.7 : 0.4);
  }

  // Soft trailing leaf clusters along front cliff edges
  const edgeIvyCoords: Array<[number, number, number, number]> = [
    [-4.75, -0.35, 1.48, 0.36],
    [-4.32, -0.58, 1.88, 0.28],
    [4.75, -0.35, 1.48, 0.36],
    [4.32, -0.58, 1.88, 0.28],
    [-1.45, -0.52, 3.68, 0.25],
    [1.62, -0.52, 3.62, 0.25],
  ];
  for (const [ix, iy, iz, sc] of edgeIvyCoords) {
    paverTint.set('#64A446').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    batcher.add(sharedSphereGeo, ivyMat, ix, iy, iz, 0, 0, 0, sc * 1.2, sc * 0.65, sc, {
      color: paverTint,
      castShadow: false,
      receiveShadow: false,
    });
  }

  batcher.flush(root);

  // ---- 7. Warm Golden Cloud Sea (batched into 2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'AmphitheaterCloudSea';
  root.add(cloudLayer);

  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#FFF1D9',
    emissive: '#F2C084',
    emissiveIntensity: 0.14,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  cloudCreamMat.userData.__skipAtmo = true;
  const cloudWarmMat = new THREE.MeshStandardMaterial({
    color: '#F5CEA0',
    emissive: '#E09D64',
    emissiveIntensity: 0.12,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  cloudWarmMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudPositions: Array<[number, number, number, number]> = [
    [-6.5, -2.75, -3.6, 1.55],
    [-5.2, -3.55, 1.2, 1.38],
    [-2.6, -4.05, -5.6, 1.75],
    [2.8, -3.95, -5.2, 1.7],
    [6.1, -2.9, -3.2, 1.62],
    [5.1, -3.55, 1.4, 1.32],
    [0.0, -4.45, -2.4, 1.9],
  ];
  for (const [cx, cy, cz, sc] of cloudPositions) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.55) * sc;
      const angle = (i / 5) * Math.PI * 2 + rand() * 0.6;
      const dist = i === 0 ? 0 : (0.55 + rand() * 0.55) * sc;
      cloudBatcher.add(
        sharedSphereGeo,
        i % 2 === 0 ? cloudCreamMat : cloudWarmMat,
        cx + Math.cos(angle) * dist,
        cy + (rand() - 0.5) * 0.28 * sc + (i === 0 ? 0.16 * sc : 0),
        cz + Math.sin(angle) * dist * 0.72,
        0,
        0,
        0,
        r * 1.25,
        r * 0.78,
        r * 1.05,
        { castShadow: false, receiveShadow: false, name: 'AmphitheaterClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 8. Ultra-Lean Ambient Animation (scrolling water UV + foam pulse + lantern + cloud bob) ----
  ctx.updaters.push((dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    waterfallTex.offset.y -= dt * 0.52;
    const foamPulse = 1 + Math.sin(elapsed * 4.4) * 0.08;
    foamGroup.scale.set(foamPulse, 1 + Math.cos(elapsed * 5.2) * 0.06, foamPulse);

    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      const flicker = 1 + Math.sin(elapsed * 4.6 + l.phase) * 0.07 + Math.cos(elapsed * 6.9 + l.phase) * 0.04;
      l.glassMat.emissiveIntensity = 1.4 * flicker;
      l.haloMat.opacity = 0.54 * flicker;
    }

    cloudLayer.position.y = Math.sin(elapsed * 0.36) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.19) * 0.12;
  });
}
