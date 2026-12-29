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
 * Bright ethereal pastel-sky preset tuned to match the Prism Star concept art:
 * soft periwinkle-blue zenith drifting into dusty lavender-pink horizon clouds.
 */
export const PRISM_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.2, 8.6, 5.4).normalize(),
  rayleighCoeff: new THREE.Vector3(0.32, 0.44, 0.92),
  mieCoeff: 0.0085,
  mieDirectionalG: 0.8,
  atmosphereDensity: 0.94,
  aerialScale: 0.36,
  cloudCoverage: 0.48,
  cloudShadowStrength: 0.07,
  cloudWindSpeed: 0.65,
};

const STAR_RX_OUT = 5.45;
const STAR_RZ_OUT = 4.18;
const STAR_RX_IN = 4.32;
const STAR_RZ_IN = 3.32;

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

/** Returns the 2D star vertex coordinates in (x, z) world space for index 0..15. */
function starPoint(index: number, scaleOut = 1, scaleIn = 1): [number, number] {
  const i = ((index % 16) + 16) % 16;
  const ang = (i * Math.PI) / 8;
  const isTip = i % 2 === 0;
  const rx = isTip ? STAR_RX_OUT * scaleOut : STAR_RX_IN * scaleIn;
  const rz = isTip ? STAR_RZ_OUT * scaleOut : STAR_RZ_IN * scaleIn;
  return [Math.cos(ang) * rx, Math.sin(ang) * rz];
}

/** Creates an 8-pointed star (octagram) THREE.Shape or THREE.Path. */
function buildStarShape(scaleOut = 1, scaleIn = 1): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const [x, z] = starPoint(i, scaleOut, scaleIn);
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  shape.closePath();
  return shape;
}

function buildStarHole(scaleOut: number, scaleIn: number): THREE.Path {
  const path = new THREE.Path();
  for (let i = 15; i >= 0; i--) {
    const [x, z] = starPoint(i, scaleOut, scaleIn);
    if (i === 15) path.moveTo(x, z);
    else path.lineTo(x, z);
  }
  path.closePath();
  return path;
}

/**
 * Generates (and caches across level swaps) the alabaster pearl marble floor
 * inlaid with symmetrical pastel stained-glass geometric star triangles.
 */
function getPrismFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = resolveArenaTexSize(1024, maxAniso);
  const scale = size / 1024;
  const keyPrefix = `prism:floor:${size}`;

  let created: { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null;
  const ensure = () => {
    if (created) return created;
    const rand = mulberry32(918273);
    const colCanvas = document.createElement('canvas');
    const rghCanvas = document.createElement('canvas');
    colCanvas.width = rghCanvas.width = size;
    colCanvas.height = rghCanvas.height = size;
    const c = colCanvas.getContext('2d')!;
    const r = rghCanvas.getContext('2d')!;
    c.scale(scale, scale);
    r.scale(scale, scale);

    const s = 1024;
    const cx = s * 0.5;
    const cy = s * 0.5;

    // Soft pearl-alabaster marble base
    const baseGrad = c.createRadialGradient(cx, cy, 40, cx, cy, 560);
    baseGrad.addColorStop(0, '#F5F0F3');
    baseGrad.addColorStop(0.6, '#EDE5EC');
    baseGrad.addColorStop(1, '#E0D6E4');
    c.fillStyle = baseGrad;
    c.fillRect(0, 0, s, s);

    r.fillStyle = '#E6E6E6';
    r.fillRect(0, 0, s, s);

    // Subtle pastel marble veining
    for (let i = 0; i < 42; i++) {
      c.strokeStyle = i % 2 === 0 ? 'rgba(205,192,218,0.22)' : 'rgba(255,250,252,0.34)';
      c.lineWidth = 1.5 + rand() * 3.5;
      c.beginPath();
      const x0 = rand() * s;
      const y0 = rand() * s;
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + (rand() - 0.5) * 190, y0 + (rand() - 0.5) * 190, x0 + (rand() - 0.5) * 320, y0 + (rand() - 0.5) * 320);
      c.stroke();
    }

    // Helper for drawing pastel inlaid geometric triangles
    const fillTri = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, hex: string, roughHex = '#B8B8B8') => {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.lineTo(x3, y3);
      c.closePath();
      c.fillStyle = hex;
      c.fill();
      c.strokeStyle = '#ACA0B2';
      c.lineWidth = 2.6;
      c.stroke();

      r.beginPath();
      r.moveTo(x1, y1);
      r.lineTo(x2, y2);
      r.lineTo(x3, y3);
      r.closePath();
      r.fillStyle = roughHex;
      r.fill();
    };

    // Orthogonal & diagonal tile grid lines across the star marble surface
    c.strokeStyle = 'rgba(154, 140, 162, 0.58)';
    c.lineWidth = 2.8;
    const step = 128;
    for (let k = 0; k <= s; k += step) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k, s);
      c.stroke();
      c.beginPath();
      c.moveTo(0, k);
      c.lineTo(s, k);
      c.stroke();
    }

    // Radial pastel diamond & star tile ring around clean cream center
    const pastelRing = [
      '#CFC0EC', // soft lavender
      '#F2CADB', // blush rose
      '#C0E5DD', // mint aqua
      '#EBD9B7', // champagne gold
    ];

    const innerR = 165;
    const midR = 290;
    const outerR = 408;

    for (let i = 0; i < 8; i++) {
      const a0 = (i * Math.PI) / 4;
      const aMid = a0 + Math.PI / 8;
      const a1 = a0 + Math.PI / 4;

      const x0i = cx + Math.cos(a0) * innerR;
      const y0i = cy + Math.sin(a0) * innerR;
      const x1i = cx + Math.cos(a1) * innerR;
      const y1i = cy + Math.sin(a1) * innerR;
      const xm = cx + Math.cos(aMid) * midR;
      const ym = cy + Math.sin(aMid) * midR;

      // Inner star facet accents (subtle pastel halo framing the central playfield)
      fillTri(x0i, y0i, xm, ym, x1i, y1i, pastelRing[i % 4]);

      // Outer star tip jewel triangles (near the 8 gold points)
      const xt0 = cx + Math.cos(a0 - 0.14) * 320;
      const yt0 = cy + Math.sin(a0 - 0.14) * 320;
      const xt1 = cx + Math.cos(a0 + 0.14) * 320;
      const yt1 = cy + Math.sin(a0 + 0.14) * 320;
      const xTip = cx + Math.cos(a0) * outerR;
      const yTip = cy + Math.sin(a0) * outerR;
      fillTri(xt0, yt0, xTip, yTip, xt1, yt1, pastelRing[(i + 2) % 4]);
    }

    // Crisp clean alabaster central diamond so puzzle pieces always read effortlessly
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x = cx + Math.cos(a) * innerR;
      const y = cy + Math.sin(a) * innerR;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fillStyle = '#F4EEF1';
    c.fill();
    c.strokeStyle = '#A89CB0';
    c.lineWidth = 3.2;
    c.stroke();

    // Soft cross hairlines inside the central diamond
    c.strokeStyle = 'rgba(168, 156, 176, 0.38)';
    c.lineWidth = 2.0;
    c.beginPath();
    c.moveTo(cx - innerR * 0.96, cy);
    c.lineTo(cx + innerR * 0.96, cy);
    c.moveTo(cx, cy - innerR * 0.96);
    c.lineTo(cx, cy + innerR * 0.96);
    c.stroke();

    // Diagonal seams across central octagon
    c.beginPath();
    c.moveTo(cx - innerR * 0.68, cy - innerR * 0.68);
    c.lineTo(cx + innerR * 0.68, cy + innerR * 0.68);
    c.moveTo(cx + innerR * 0.68, cy - innerR * 0.68);
    c.lineTo(cx - innerR * 0.68, cy + innerR * 0.68);
    c.stroke();

    const map = new THREE.CanvasTexture(colCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAniso;
    const roughnessMap = new THREE.CanvasTexture(rghCanvas);
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.anisotropy = maxAniso;
    created = { map, roughnessMap };
    return created;
  };

  return {
    map: getOrCreateArenaTexture(`${keyPrefix}:map`, () => ensure().map),
    roughnessMap: getOrCreateArenaTexture(`${keyPrefix}:rough`, () => ensure().roughnessMap),
  };
}

/** Generates (and caches) pastel layered rock cliff bands for the island underside. */
function getPastelStrataTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`prism:strata:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const bands: Array<[number, number, string]> = [
      [0, 38, '#DED2EB'],
      [38, 72, '#EBCAD9'],
      [72, 108, '#F0E4CC'],
      [108, 148, '#C8DFEB'],
      [148, 196, '#C2ADD8'],
      [196, 256, '#9F8AB8'],
    ];
    for (const [y0, y1, col] of bands) {
      ctx.fillStyle = col;
      ctx.fillRect(0, y0, 256, y1 - y0);
    }

    const rand = mulberry32(44109);
    for (let i = 0; i < 36; i++) {
      const y = rand() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,255,0.22)' : 'rgba(116,90,148,0.16)';
      ctx.fillRect(0, y, 256, 2 + rand() * 5);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Generates (and caches) a pearlescent pastel prism gradient texture for geometric finials. */
function getRainbowPrismTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('prism:gem:128', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#A5E3F5');
    g.addColorStop(0.35, '#F5C4DF');
    g.addColorStop(0.68, '#F8E3B5');
    g.addColorStop(1, '#CBB6F2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Builds the Prism Star (Pulau Bintang Kristal) 3D floating arena:
 * - Eight-pointed alabaster marble star deck at exact y = 0 with pastel stained-glass inlays
 * - Continuous beveled brushed-gold perimeter rim tracing all 16 star edges
 * - Pastel stratified low-poly floating underside encircled by a gently gliding golden orbital ring
 * - Translucent aqua & amethyst crystal clusters on the star points and cliff underside
 * - Back-edge golden cross-braced balustrades, prism finial posts, and faceted crystal orbs
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildPrismStar(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'PrismStarArena';
  ctx.group.add(root);

  const rand = mulberry32(20261777);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getPrismFloorTextures(maxAniso);
  const strataTex = getPastelStrataTexture(maxAniso);
  const prismGemTex = getRainbowPrismTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.25,
  });

  const strataMat = new THREE.MeshStandardMaterial({
    map: strataTex,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.22,
    flatShading: true,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#CFA964',
    roughness: 0.3,
    metalness: 0.78,
    envMapIntensity: 0.78,
  });

  const ringGoldMat = new THREE.MeshStandardMaterial({
    color: '#E2C07A',
    emissive: '#B8893E',
    emissiveIntensity: 0.14,
    roughness: 0.24,
    metalness: 0.86,
    envMapIntensity: 0.9,
  });

  const gemFinialMat = new THREE.MeshStandardMaterial({
    map: prismGemTex,
    emissive: '#D8C8F0',
    emissiveIntensity: 0.16,
    roughness: 0.22,
    metalness: 0.16,
    flatShading: true,
    envMapIntensity: 0.65,
  });

  const aquaCrystalMat = new THREE.MeshStandardMaterial({
    color: '#73D7ED',
    emissive: '#3CA4C4',
    emissiveIntensity: 0.2,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
    envMapIntensity: 0.7,
  });

  const violetCrystalMat = new THREE.MeshStandardMaterial({
    color: '#BE89F0',
    emissive: '#8953C7',
    emissiveIntensity: 0.2,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
    envMapIntensity: 0.7,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
    envMapIntensity: 0.18,
  });

  // Shared unit geometries
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const spireGeo = new THREE.ConeGeometry(0.18, 0.92, 6);
  const octGeo = new THREE.OctahedronGeometry(0.22, 0);
  const icoGeo = new THREE.IcosahedronGeometry(0.23, 0);
  const rockGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 9, 7);

  // ---- 1. Eight-Pointed Alabaster Star Deck (exact top surface y = 0) ----
  const starShape = buildStarShape(1.0, 1.0);
  const deckGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.64,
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
    const x = dPos.getX(i);
    const z = dPos.getZ(i);
    dUv.setXY(i, (x + STAR_RX_OUT) / (STAR_RX_OUT * 2), 1 - (z + STAR_RZ_OUT) / (STAR_RZ_OUT * 2));
  }
  dUv.needsUpdate = true;
  deckGeo.computeVertexNormals();

  const deckMesh = new THREE.Mesh(deckGeo, [floorMat, strataMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Continuous Brushed-Gold Beveled Star Perimeter Molding ----
  const rimShape = buildStarShape(1.015, 1.015);
  rimShape.holes.push(buildStarHole(0.955, 0.945));
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.computeBoundingBox();
  if (rimGeo.boundingBox) rimGeo.translate(0, -rimGeo.boundingBox.min.y - 0.02, 0);
  const rimMesh = new THREE.Mesh(rimGeo, goldMat);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  root.add(rimMesh);

  // ---- 3. Faceted Pastel-Strata Underside Cliff ----
  const cragGeo = new THREE.ConeGeometry(4.65, 3.05, 16, 4);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const ang = Math.atan2(z, x);
    const starMod = 0.88 + Math.cos(ang * 8) * 0.12;
    const wob = 0.92 + rand() * 0.16;
    cPos.setX(i, x * starMod * wob * 1.12);
    cPos.setZ(i, z * starMod * wob * 0.84);
    if (y > -1.2) cPos.setY(i, y + (rand() - 0.5) * 0.14);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, strataMat);
  cragCore.position.y = -2.14;
  root.add(cragCore);

  // Clustered pastel rock facets along underside waist
  const rockTint = new THREE.Color();
  const pastelRocks = ['#DDD2EA', '#EACAD8', '#C8DFEB', '#C0ABD8'];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.08;
    const isTip = i % 2 === 0;
    const rx = Math.cos(ang) * (isTip ? 4.15 : 3.45);
    const rz = Math.sin(ang) * (isTip ? 3.12 : 2.65);
    const ry = -1.08 - rand() * 0.65;
    rockTint.set(pastelRocks[i % 4]).offsetHSL(0, 0, (rand() - 0.5) * 0.04);
    batcher.add(rockGeo, rockMat, rx, ry, rz, rand() * 1.2, rand() * 2, rand() * 0.8, 0.95 + rand() * 0.35, 0.7 + rand() * 0.25, 0.85 + rand() * 0.25, {
      color: rockTint,
      castShadow: false,
      receiveShadow: false,
      name: 'PrismUndersideRocks',
    });
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.6, 8.6),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.2,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.72;
  root.add(shadow);

  // ---- 4. Floating Brushed-Gold Orbital Ring ----
  const orbitalRingGroup = new THREE.Group();
  orbitalRingGroup.name = 'PrismOrbitalRing';
  orbitalRingGroup.position.set(0, -1.62, 0);
  const ringGeo = new THREE.TorusGeometry(4.92, 0.075, 10, 64);
  const ringMesh = new THREE.Mesh(ringGeo, ringGoldMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.scale.set(1.12, 0.86, 1.0);
  orbitalRingGroup.add(ringMesh);
  root.add(orbitalRingGroup);

  // ---- 5. Gold Cross-Braced Balustrades Along Back Star Edges ----
  const addFenceOnEdge = (idxA: number, idxB: number, fracStart = 0.16, fracEnd = 0.84) => {
    const [ax, az] = starPoint(idxA, 0.985, 0.985);
    const [bx, bz] = starPoint(idxB, 0.985, 0.985);
    const sx = ax + (bx - ax) * fracStart;
    const sz = az + (bz - az) * fracStart;
    const ex = ax + (bx - ax) * fracEnd;
    const ez = az + (bz - az) * fracEnd;
    const mx = (sx + ex) * 0.5;
    const mz = (sz + ez) * 0.5;
    const len = Math.hypot(ex - sx, ez - sz);
    const rotY = -Math.atan2(ez - sz, ex - sx);

    // End posts & horizontal top/bottom rails
    batcher.addInRotatedFrame(boxGeo, goldMat, mx, 0, mz, rotY, -len * 0.5, 0.34, 0, 0, 0, 0, 0.1, 0.56, 0.1, { castShadow: true });
    batcher.addInRotatedFrame(boxGeo, goldMat, mx, 0, mz, rotY, len * 0.5, 0.34, 0, 0, 0, 0, 0.1, 0.56, 0.1, { castShadow: true });
    batcher.addInRotatedFrame(boxGeo, goldMat, mx, 0, mz, rotY, 0, 0.54, 0, 0, 0, 0, len + 0.08, 0.075, 0.085, { castShadow: true });
    batcher.addInRotatedFrame(boxGeo, goldMat, mx, 0, mz, rotY, 0, 0.18, 0, 0, 0, 0, len + 0.04, 0.06, 0.07);
    // Decorative X cross-braces
    const braceLen = Math.hypot(len * 0.5, 0.36);
    const braceTilt = Math.atan2(0.36, len * 0.5);
    for (const half of [-1, 1]) {
      const cx = half * len * 0.25;
      batcher.addInRotatedFrame(boxGeo, goldMat, mx, 0, mz, rotY, cx, 0.36, 0, 0, 0, braceTilt, braceLen, 0.05, 0.05);
      batcher.addInRotatedFrame(boxGeo, goldMat, mx, 0, mz, rotY, cx, 0.36, 0, 0, 0, -braceTilt, braceLen, 0.05, 0.05);
    }
  };
  // Four symmetrical back-facing edges matching the concept art
  addFenceOnEdge(8, 9, 0.18, 0.88);
  addFenceOnEdge(10, 11, 0.16, 0.86);
  addFenceOnEdge(13, 14, 0.14, 0.84);
  addFenceOnEdge(15, 16, 0.12, 0.82);

  // ---- 6. Golden Pedestal Finial Posts with Faceted Pastel Gems ----
  const addFinialPost = (x: number, z: number, height: number, useIco: boolean) => {
    batcher.add(cylGeo, goldMat, x, 0.12, z, 0, 0, 0, 0.14, 0.08, 0.14, { castShadow: true });
    batcher.add(cylGeo, goldMat, x, 0.12 + height * 0.5, z, 0, 0, 0, 0.036, height, 0.036, { castShadow: true });
    batcher.add(useIco ? icoGeo : octGeo, gemFinialMat, x, 0.12 + height + 0.18, z, 0.2, 0.5, 0.15, 1.0, 1.15, 1.0, {
      castShadow: true,
      name: 'PrismFinialGems',
    });
  };
  addFinialPost(-4.35, -1.05, 0.72, false);
  addFinialPost(-3.45, -2.55, 0.86, false);
  addFinialPost(-2.45, -2.95, 0.92, true);
  addFinialPost(2.45, -2.95, 0.92, false);
  addFinialPost(3.45, -2.55, 0.88, true);
  addFinialPost(4.35, -1.05, 0.72, false);

  // Twin low resting faceted aqua crystal orbs beside the back railings
  batcher.add(icoGeo, aquaCrystalMat, -2.25, 0.23, -2.65, 0.2, 0.4, 0.1, 1.05, 1.05, 1.05, { castShadow: true });
  batcher.add(icoGeo, aquaCrystalMat, 2.25, 0.23, -2.65, -0.2, 0.8, 0.2, 1.05, 1.05, 1.05, { castShadow: true });

  // ---- 7. Translucent Aqua & Amethyst Crystal Clusters (Top Points + Underside) ----
  const addCrystalCluster = (cx: number, cy: number, cz: number, mat: THREE.Material, sc: number, invertY = false) => {
    const dir = invertY ? -1 : 1;
    const baseTiltX = invertY ? Math.PI : 0;
    batcher.add(spireGeo, mat, cx, cy + dir * 0.44 * sc, cz, baseTiltX + dir * 0.08, rand() * Math.PI, dir * -0.1, sc, sc * 1.12, sc, {
      castShadow: !invertY,
      receiveShadow: false,
      name: mat === aquaCrystalMat ? 'PrismAquaCrystals' : 'PrismVioletCrystals',
    });
    batcher.add(spireGeo, mat, cx + 0.2 * sc, cy + dir * 0.3 * sc, cz + 0.08 * sc, baseTiltX + dir * 0.22, rand() * Math.PI, dir * -0.45, sc * 0.72, sc * 0.78, sc * 0.72, {
      castShadow: false,
      receiveShadow: false,
    });
    batcher.add(spireGeo, mat, cx - 0.18 * sc, cy + dir * 0.26 * sc, cz - 0.06 * sc, baseTiltX - dir * 0.18, rand() * Math.PI, dir * 0.42, sc * 0.64, sc * 0.68, sc * 0.64, {
      castShadow: false,
      receiveShadow: false,
    });
  };

  // Top star-tip crystal clusters (kept cleanly away from central puzzle board)
  addCrystalCluster(-4.65, 0.02, -0.1, aquaCrystalMat, 0.92);
  addCrystalCluster(-4.22, 0.02, -0.52, violetCrystalMat, 0.62);
  addCrystalCluster(4.65, 0.02, -0.1, aquaCrystalMat, 0.92);
  addCrystalCluster(4.22, 0.02, -0.52, violetCrystalMat, 0.62);
  addCrystalCluster(-1.25, 0.02, -3.18, aquaCrystalMat, 0.88);
  addCrystalCluster(1.25, 0.02, -3.18, violetCrystalMat, 0.88);

  // Underside jutting crystal clusters gleaming around the pastel cliffs
  addCrystalCluster(-3.85, -0.95, 0.95, violetCrystalMat, 0.86, true);
  addCrystalCluster(-2.25, -1.55, 2.35, aquaCrystalMat, 0.82, true);
  addCrystalCluster(0.72, -1.95, 2.45, violetCrystalMat, 0.88, true);
  addCrystalCluster(1.45, -2.05, 1.95, aquaCrystalMat, 0.76, true);
  addCrystalCluster(3.75, -1.05, 1.15, aquaCrystalMat, 0.84, true);

  batcher.flush(root);

  // ---- 8. Soft Cotton-Candy Pastel Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'PrismCloudSea';
  root.add(cloudLayer);

  const cloudPearlMat = new THREE.MeshStandardMaterial({
    color: '#FFF4FA',
    emissive: '#F2DCEB',
    emissiveIntensity: 0.14,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudPearlMat.userData.__skipAtmo = true;
  const cloudLavenderMat = new THREE.MeshStandardMaterial({
    color: '#EAD6F0',
    emissive: '#D4B8E0',
    emissiveIntensity: 0.13,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudLavenderMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.7, -2.55, -3.5, 1.55],
    [-5.1, -3.55, 1.8, 1.4],
    [-2.4, -4.0, -5.6, 1.72],
    [2.5, -3.9, -5.3, 1.68],
    [6.2, -2.65, -3.5, 1.55],
    [5.2, -3.45, 1.8, 1.38],
    [0.0, -4.4, -2.5, 1.88],
  ];
  for (const [cx, cy, cz, sc] of cloudClusters) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.48) * sc;
      const angle = (i / 5) * Math.PI * 2 + rand() * 0.6;
      const dist = i === 0 ? 0 : (0.55 + rand() * 0.55) * sc;
      cloudBatcher.add(
        sharedSphereGeo,
        i % 2 === 0 ? cloudPearlMat : cloudLavenderMat,
        cx + Math.cos(angle) * dist,
        cy + (rand() - 0.5) * 0.28 * sc + (i === 0 ? 0.16 * sc : 0),
        cz + Math.sin(angle) * dist * 0.72,
        0,
        0,
        0,
        r * 1.25,
        r * 0.76,
        r * 1.05,
        { castShadow: false, receiveShadow: false, name: 'PrismClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 9. Ultra-Lean Ambient Animation (gentle golden orbital ring glide & cloud drift) ----
  ctx.updaters.push((_dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    orbitalRingGroup.rotation.z = Math.sin(elapsed * 0.42) * 0.045;
    orbitalRingGroup.rotation.x = Math.cos(elapsed * 0.34) * 0.032;
    orbitalRingGroup.position.y = -1.62 + Math.sin(elapsed * 0.68) * 0.1;

    cloudLayer.position.y = Math.sin(elapsed * 0.3) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.15) * 0.12;
  });
}
