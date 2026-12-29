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
 * Bright, sunlit desert-canyon sky preset tuned to match the Canyon Mesa
 * concept art: clear sky blue softening into warm cream-peach horizon clouds.
 */
export const CANYON_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.4, 8.2, 5.8).normalize(),
  rayleighCoeff: new THREE.Vector3(0.18, 0.48, 0.94),
  mieCoeff: 0.0085,
  mieDirectionalG: 0.78,
  atmosphereDensity: 0.92,
  aerialScale: 0.38,
  cloudCoverage: 0.5,
  cloudShadowStrength: 0.09,
  cloudWindSpeed: 0.75,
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

/** Organic rounded rectangular desert canyon mesa footprint. */
function createMesaShape(halfW: number, halfD: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = Math.min(radius, halfW * 0.42, halfD * 0.42);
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

/**
 * Generates (and caches across level swaps) the sunlit sandy ochre desert mesa
 * PBR texture set featuring crisp cream dashed figure-8 route markings.
 */
function getMesaFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `canyon:floor:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(442091);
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

    // Warm sunlit sandy mesa top transitioning slightly darker near canyon edges
    const g = c.createRadialGradient(vw * 0.48, vh * 0.48, 80, vw * 0.5, vh * 0.5, vw * 0.62);
    g.addColorStop(0, '#E8C594');
    g.addColorStop(0.62, '#DBB07E');
    g.addColorStop(1, '#C58A58');
    c.fillStyle = g;
    c.fillRect(0, 0, vw, vh);

    b.fillStyle = '#888888';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#EEEEEE';
    r.fillRect(0, 0, vw, vh);

    // Subtle wind-swept sandstone & dust patches
    for (let i = 0; i < 65; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      const rad = 28 + rand() * 58;
      const pg = c.createRadialGradient(px, py, 2, px, py, rad);
      pg.addColorStop(0, i % 2 === 0 ? 'rgba(255, 232, 194, 0.24)' : 'rgba(164, 96, 52, 0.16)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(px, py, rad, 0, Math.PI * 2);
      c.fill();
    }

    // Dual-loop cream dashed delivery route painted cleanly across center sand
    c.save();
    c.strokeStyle = 'rgba(248, 240, 222, 0.86)';
    c.lineWidth = 14;
    c.lineCap = 'round';
    c.setLineDash([36, 22]);
    // Left rounded route loop
    c.beginPath();
    c.roundRect(182, 236, 310, 290, 68);
    c.stroke();
    // Right rounded route loop
    c.beginPath();
    c.roundRect(532, 236, 310, 290, 68);
    c.stroke();
    c.restore();

    // Subtle connector dashed line between loops
    c.save();
    c.strokeStyle = 'rgba(248, 240, 222, 0.86)';
    c.lineWidth = 14;
    c.setLineDash([24, 16]);
    c.beginPath();
    c.moveTo(492, 382);
    c.lineTo(532, 382);
    c.stroke();
    c.restore();

    // Fine sand grain flecks
    const specks = Math.round(1300 * scale);
    for (let i = 0; i < specks; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      c.fillStyle = i % 2 === 0 ? 'rgba(255,244,218,0.22)' : 'rgba(130,72,38,0.16)';
      c.fillRect(px, py, 2.5, 2.5);
      b.fillStyle = i % 2 === 0 ? '#AAAAAA' : '#6E6E6E';
      b.fillRect(px, py, 2.5, 2.5);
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

/** Generates (and caches) a stratified terracotta canyon rock cliff texture. */
function getStrataCliffTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`canyon:strata:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const bands: Array<[number, number, string]> = [
      [0, 34, '#D9935E'],
      [34, 62, '#BA663A'],
      [62, 98, '#D28650'],
      [98, 130, '#A2502E'],
      [130, 174, '#CE814E'],
      [174, 212, '#994B2B'],
      [212, 256, '#7C3E26'],
    ];
    for (const [y0, y1, col] of bands) {
      ctx.fillStyle = col;
      ctx.fillRect(0, y0, 256, y1 - y0);
    }

    const rand = mulberry32(60122);
    for (let i = 0; i < 48; i++) {
      const y = rand() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,212,168,0.16)' : 'rgba(68,30,16,0.2)';
      ctx.fillRect(0, y, 256, 3 + rand() * 6);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Generates (and caches) a bright coral-and-gold striped hot air balloon texture. */
function getBalloonStripeTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('canyon:balloon:128', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#D9644A';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#F2C65A';
    ctx.fillRect(0, 32, 128, 32);
    ctx.fillStyle = '#E58D4E';
    ctx.fillRect(0, 64, 128, 30);
    ctx.fillStyle = '#C9543E';
    ctx.fillRect(0, 94, 128, 34);
    // Subtle vertical gore seams
    ctx.strokeStyle = 'rgba(110,44,24,0.24)';
    ctx.lineWidth = 3;
    for (let x = 16; x < 128; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Builds the Canyon Mesa (Ngarai Balon Udara) 3D floating arena:
 * - Flat sunlit sandy terracotta mesa top at exact y = 0 with cream dashed dual-loop markings
 * - Stratified red-rock floating canyon underside braced by crossed timber trestles
 * - Back-left mesa shelf with classic saguaro cacti & wooden directional signpost
 * - Back-right raised wooden mail deck with twin rural mailboxes, shipping crates & barrel
 * - Gently bobbing coral-and-gold striped hot air balloon floating in the back-right sky
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildCanyonMesa(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'CanyonMesaArena';
  ctx.group.add(root);

  const rand = mulberry32(20261666);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getMesaFloorTextures(maxAniso);
  const strataTex = getStrataCliffTexture(maxAniso);
  const balloonTex = getBalloonStripeTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.032,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const strataMat = new THREE.MeshStandardMaterial({
    map: strataTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#9C6942',
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#6C462A',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const cactusMat = new THREE.MeshStandardMaterial({
    color: '#699B4E',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const scrubMat = new THREE.MeshStandardMaterial({
    color: '#99A159',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: '#B6BCC2',
    roughness: 0.42,
    metalness: 0.58,
    envMapIntensity: 0.6,
  });

  const flagRedMat = new THREE.MeshStandardMaterial({
    color: '#D94D3B',
    roughness: 0.55,
    metalness: 0.05,
    envMapIntensity: 0.2,
  });

  // Shared unit geometries batched cleanly
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const rockGeo = new THREE.DodecahedronGeometry(0.66, 0);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 9, 7);

  // ---- 1. Flat Sunlit Terracotta Desert Mesa Top (exact top surface y = 0) ----
  const deckW = 5.05;
  const deckD = 3.55;
  const deckShape = createMesaShape(deckW, deckD, 1.22);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.78,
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

  const deckMesh = new THREE.Mesh(deckGeo, [floorMat, strataMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Stratified Red-Rock Floating Underside & Wooden Trestle Braces ----
  const cragGeo = new THREE.ConeGeometry(4.85, 2.75, 11, 4);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wob = 0.88 + rand() * 0.24;
    cPos.setX(i, x * wob * 1.12);
    cPos.setZ(i, z * wob * 0.78);
    if (y > -1.0) cPos.setY(i, y + (rand() - 0.5) * 0.16);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, strataMat);
  cragCore.position.y = -2.14;
  root.add(cragCore);

  const tint = new THREE.Color();
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + 0.12;
    const rx = 3.85 + (rand() - 0.5) * 0.6;
    const rz = 2.55 + (rand() - 0.5) * 0.45;
    const ry = -1.2 - rand() * 0.6;
    tint.set(i % 2 === 0 ? '#C97B4C' : '#A85B36').offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    batcher.add(rockGeo, rockMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 1.5, rand() * 2, rand() * 1.0, 1.15 + rand() * 0.35, 0.75 + rand() * 0.3, 0.9 + rand() * 0.25, {
      color: tint,
      castShadow: false,
      receiveShadow: false,
      name: 'CanyonUndersideRocks',
    });
  }

  // Wooden trestle support braces tucked beneath the front canyon walls
  for (const [tx, tz] of [[-2.95, 2.85], [0, 3.45], [2.95, 2.85]]) {
    batcher.add(plainBoxGeo, darkWoodMat, tx - 0.42, -1.22, tz, 0.12, 0, -0.08, 0.14, 1.25, 0.14);
    batcher.add(plainBoxGeo, darkWoodMat, tx + 0.42, -1.22, tz, 0.12, 0, 0.08, 0.14, 1.25, 0.14);
    batcher.add(plainBoxGeo, darkWoodMat, tx, -1.06, tz + 0.05, 0, 0, 0, 1.05, 0.12, 0.12);
    batcher.add(plainBoxGeo, darkWoodMat, tx, -1.36, tz + 0.05, 0, 0, 0.45, 1.05, 0.1, 0.1);
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 8.2),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.24,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.48;
  root.add(shadow);

  // ---- 3. Raised Back Terracotta Ridges, Saguaro Cacti & Road Signpost ----
  const ridgeStones: Array<[number, number, number, number, number]> = [
    [-2.15, 0.34, -2.75, 1.85, 0.95],
    [-1.1, 0.42, -2.85, 2.1, 1.15],
    [-0.1, 0.3, -2.82, 1.45, 0.85],
    [1.1, 0.28, -2.78, 1.65, 0.85],
    [3.35, 0.46, -2.42, 1.55, 1.15],
    [3.78, 0.86, -2.58, 1.05, 0.92],
    [-4.18, 0.26, -1.45, 1.15, 0.72],
    [4.15, 0.26, -1.35, 1.15, 0.72],
  ];
  for (const [rx, ry, rz, sx, sy] of ridgeStones) {
    tint.set('#CE8252').offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    batcher.add(rockGeo, rockMat, rx, ry, rz, rand() * 0.4, rand() * 2, rand() * 0.2, sx, sy, 1.05, {
      color: tint,
      castShadow: true,
      receiveShadow: true,
      name: 'CanyonRidges',
    });
  }

  // Stylized ribbed saguaro cactus helper (all batched into 2 draw calls!)
  const addCactus = (cx: number, cy: number, cz: number, sc: number, rotY = 0) => {
    batcher.add(cylGeo, cactusMat, cx, cy + 0.52 * sc, cz, 0, rotY, 0, 0.14 * sc, 1.04 * sc, 0.14 * sc, {
      castShadow: true,
      receiveShadow: true,
      name: 'CanyonCacti',
    });
    batcher.add(sharedSphereGeo, cactusMat, cx, cy + 1.04 * sc, cz, 0, 0, 0, 0.14 * sc, 0.14 * sc, 0.14 * sc);
    // Left & right elbow arms
    batcher.addInRotatedFrame(boxGeo, cactusMat, cx, cy, cz, rotY, -0.22 * sc, 0.52 * sc, 0, 0, 0, 0, 0.24 * sc, 0.16 * sc, 0.16 * sc);
    batcher.addInRotatedFrame(cylGeo, cactusMat, cx, cy, cz, rotY, -0.3 * sc, 0.72 * sc, 0, 0, 0, 0, 0.095 * sc, 0.42 * sc, 0.095 * sc);
    batcher.addInRotatedFrame(boxGeo, cactusMat, cx, cy, cz, rotY, 0.22 * sc, 0.64 * sc, 0, 0, 0, 0, 0.24 * sc, 0.16 * sc, 0.16 * sc);
    batcher.addInRotatedFrame(cylGeo, cactusMat, cx, cy, cz, rotY, 0.3 * sc, 0.84 * sc, 0, 0, 0, 0, 0.095 * sc, 0.42 * sc, 0.095 * sc);
  };
  addCactus(-1.95, 0.62, -2.75, 0.92, 0.22);
  addCactus(-0.08, 0.58, -2.78, 0.78, -0.28);
  addCactus(-4.28, 0, -0.78, 0.88, 0.4);
  addCactus(4.32, 0, -0.72, 0.86, -0.35);

  // Wooden directional road signpost atop back-left ridge
  const spx = -1.02;
  const spy = 0.78;
  const spz = -2.82;
  batcher.add(cylGeo, darkWoodMat, spx, spy + 0.52, spz, 0, 0, 0, 0.06, 1.04, 0.06, { castShadow: true });
  batcher.add(plainBoxGeo, woodMat, spx + 0.06, spy + 0.88, spz, 0, 0.1, 0, 0.68, 0.16, 0.06, { castShadow: true });
  batcher.add(plainBoxGeo, woodMat, spx - 0.08, spy + 0.64, spz, 0, -0.14, 0, 0.64, 0.16, 0.06, { castShadow: true });

  // ---- 4. Back-Right Wooden Mail Deck, Twin Mailboxes, Crates & Barrel ----
  const mdx = 2.02;
  const mdz = -2.62;
  batcher.add(boxGeo, woodMat, mdx, 0.46, mdz, 0, -0.12, 0, 1.56, 0.14, 0.96, {
    castShadow: true,
    receiveShadow: true,
  });
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.36, 0.36]) {
      batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, mdx, 0, mdz, -0.12, lx, 0.22, lz, 0, 0, 0, 0.1, 0.46, 0.1);
    }
  }
  // Low wooden back rail on mail deck
  batcher.addInRotatedFrame(plainBoxGeo, woodMat, mdx, 0, mdz, -0.12, 0, 0.76, -0.42, 0, 0, 0, 1.48, 0.07, 0.06);
  // Twin silver rural mailboxes with tiny red flags
  for (const mx of [-0.32, 0.32]) {
    batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, mdx, 0, mdz, -0.12, mx, 0.74, 0.16, 0, 0, 0, 0.07, 0.48, 0.07);
    batcher.addInRotatedFrame(boxGeo, metalMat, mdx, 0, mdz, -0.12, mx, 1.0, 0.16, 0, 0, 0, 0.24, 0.2, 0.42, { castShadow: true });
    batcher.addInRotatedFrame(plainBoxGeo, flagRedMat, mdx, 0, mdz, -0.12, mx + 0.13, 1.05, 0.12, 0, 0, 0, 0.04, 0.14, 0.08);
  }
  // Taller wooden drop box beside mailboxes
  batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, mdx, 0, mdz, -0.12, -0.56, 0.88, -0.18, 0, 0, 0, 0.08, 0.76, 0.08);
  batcher.addInRotatedFrame(boxGeo, woodMat, mdx, 0, mdz, -0.12, -0.56, 1.24, -0.18, 0, 0, 0, 0.32, 0.22, 0.24);

  // Stacked wooden shipping crates & barrel on flanks
  batcher.add(boxGeo, woodMat, -3.55, 0.24, -1.78, 0, 0.18, 0, 0.48, 0.48, 0.48, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, woodMat, 3.22, 0.24, -1.65, 0, -0.15, 0, 0.48, 0.48, 0.48, { castShadow: true, receiveShadow: true });
  batcher.add(cylGeo, darkWoodMat, 3.74, 0.25, -1.55, 0, 0, 0, 0.21, 0.5, 0.21, { castShadow: true });

  // Scattered desert scrub tufts
  const scrubSpots: Array<[number, number, number]> = [
    [-3.95, 0, -0.35],
    [-2.72, 0, -2.15],
    [-1.45, 0, -2.18],
    [0.65, 0, -2.15],
    [3.92, 0, -0.25],
    [-3.25, 0, 2.35],
    [3.25, 0, 2.25],
  ];
  for (const [sx, sy, sz] of scrubSpots) {
    batcher.add(sharedSphereGeo, scrubMat, sx, sy + 0.08, sz, 0, 0, 0, 0.24, 0.14, 0.2, {
      castShadow: false,
      receiveShadow: false,
    });
  }

  batcher.flush(root);

  // ---- 5. Gently Bobbing Coral-and-Gold Hot Air Balloon (Back-Right Sky) ----
  const balloon = new THREE.Group();
  balloon.name = 'CanyonHotAirBalloon';
  balloon.position.set(3.85, 2.75, -3.55);

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.24, -0.68),
    new THREE.Vector2(0.42, -0.45),
    new THREE.Vector2(0.68, -0.05),
    new THREE.Vector2(0.76, 0.34),
    new THREE.Vector2(0.66, 0.68),
    new THREE.Vector2(0.4, 0.92),
    new THREE.Vector2(0.01, 1.0),
  ];
  const envGeo = new THREE.LatheGeometry(profile, 18);
  const envMat = new THREE.MeshStandardMaterial({
    map: balloonTex,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const envMesh = new THREE.Mesh(envGeo, envMat);
  envMesh.castShadow = true;
  balloon.add(envMesh);

  const basket = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.28, 0.36, 2, 0.04), darkWoodMat);
  basket.position.y = -1.18;
  basket.castShadow = true;
  balloon.add(basket);

  const tetherGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.42, 5);
  for (const [rx, rz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
    const tMesh = new THREE.Mesh(tetherGeo, darkWoodMat);
    tMesh.position.set(rx, -0.92, rz);
    balloon.add(tMesh);
  }
  root.add(balloon);

  // ---- 6. Warm Sunny Cream-Peach Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'CanyonCloudSea';
  root.add(cloudLayer);

  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#FFF6E8',
    emissive: '#F2DCC2',
    emissiveIntensity: 0.14,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudCreamMat.userData.__skipAtmo = true;
  const cloudPeachMat = new THREE.MeshStandardMaterial({
    color: '#F2D8BC',
    emissive: '#DFBA98',
    emissiveIntensity: 0.12,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudPeachMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.6, -2.65, -3.5, 1.55],
    [-5.0, -3.45, 1.6, 1.38],
    [-2.5, -3.95, -5.6, 1.72],
    [2.6, -3.85, -5.2, 1.65],
    [6.1, -2.75, -3.5, 1.55],
    [5.1, -3.35, 1.6, 1.34],
    [0.0, -4.3, -2.6, 1.85],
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
        { castShadow: false, receiveShadow: false, name: 'CanyonClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 7. Ultra-Lean Ambient Animation (gentle hot-air balloon float & cloud drift) ----
  ctx.updaters.push((_dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    balloon.position.y = 2.75 + Math.sin(elapsed * 0.72) * 0.24;
    balloon.position.x = 3.85 + Math.cos(elapsed * 0.36) * 0.16;
    balloon.rotation.y = Math.sin(elapsed * 0.28) * 0.14;
    balloon.rotation.z = Math.cos(elapsed * 0.54) * 0.04;

    cloudLayer.position.y = Math.sin(elapsed * 0.32) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.16) * 0.12;
  });
}
