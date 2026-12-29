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
 * Warm golden-hour sunset sky & lighting preset matched to the Village Square
 * concept art: dusty teal-blue zenith softening into honey-apricot horizon clouds.
 */
export const VILLAGE_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.4, 4.9, 5.4).normalize(),
  rayleighCoeff: new THREE.Vector3(0.24, 0.43, 0.88),
  mieCoeff: 0.0115,
  mieDirectionalG: 0.79,
  atmosphereDensity: 0.96,
  aerialScale: 0.38,
  cloudCoverage: 0.56,
  cloudShadowStrength: 0.08,
  cloudWindSpeed: 0.72,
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

/** Chamfered octagonal village plaza footprint (keeps the entire play center spacious). */
function createOctagonShape(halfW: number, halfD: number, cutX: number, cutZ: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW + cutX, -halfD);
  s.lineTo(halfW - cutX, -halfD);
  s.lineTo(halfW, -halfD + cutZ);
  s.lineTo(halfW, halfD - cutZ);
  s.lineTo(halfW - cutX, halfD);
  s.lineTo(-halfW + cutX, halfD);
  s.lineTo(-halfW, halfD - cutZ);
  s.lineTo(-halfW, -halfD + cutZ);
  s.closePath();
  return s;
}

/**
 * Generates (and caches across level swaps) the warm sandy cobblestone plaza
 * PBR texture set: outer moss-grass verge, paved corner walkways, stone curb
 * ring, and hand-laid staggered flagstones across the central square.
 */
function getVillageFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `village:floor:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(551923);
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

    // Warm mossy-olive grass verge surrounding the octagonal cobblestone square
    const verge = c.createRadialGradient(vw * 0.5, vh * 0.5, 180, vw * 0.5, vh * 0.5, vw * 0.6);
    verge.addColorStop(0, '#96A85E');
    verge.addColorStop(0.72, '#83984F');
    verge.addColorStop(1, '#6C7E40');
    c.fillStyle = verge;
    c.fillRect(0, 0, vw, vh);

    b.fillStyle = '#7E7E7E';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#ECECEC';
    r.fillRect(0, 0, vw, vh);

    // Wide paved entry aprons leading toward the front-left & front-right corners
    const drawApron = (cx: number, cy: number, ang: number) => {
      c.save();
      c.translate(cx, cy);
      c.rotate(ang);
      c.fillStyle = '#9D8362';
      c.fillRect(-72, -130, 144, 260);
      c.fillStyle = '#D9BE98';
      c.fillRect(-62, -124, 124, 248);
      for (let row = -3; row <= 3; row++) {
        for (let col = -1; col <= 1; col++) {
          const sx = col * 39 + (row % 2 === 0 ? -4 : 4);
          const sy = row * 34;
          const lum = 0.94 + rand() * 0.1;
          c.fillStyle = `rgb(${Math.round(218 * lum)}, ${Math.round(189 * lum)}, ${Math.round(148 * lum)})`;
          c.fillRect(sx - 17, sy - 14, 34, 28);
          c.strokeStyle = 'rgba(130, 99, 68, 0.45)';
          c.lineWidth = 2;
          c.strokeRect(sx - 17, sy - 14, 34, 28);
        }
      }
      c.restore();
    };
    drawApron(vw * 0.2, vh * 0.82, 0.56);
    drawApron(vw * 0.8, vh * 0.82, -0.56);

    // Central octagonal plaza cutout (clipping mask for cobblestones)
    const tracePlaza = (inset: number) => {
      const lx = 112 + inset;
      const rx = vw - 112 - inset;
      const ty = 88 + inset;
      const by = vh - 88 - inset;
      const ch = 128 - inset * 0.45;
      c.beginPath();
      c.moveTo(lx + ch, ty);
      c.lineTo(rx - ch, ty);
      c.lineTo(rx, ty + ch);
      c.lineTo(rx, by - ch);
      c.lineTo(rx - ch, by);
      c.lineTo(lx + ch, by);
      c.lineTo(lx, by - ch);
      c.lineTo(lx, ty + ch);
      c.closePath();
    };

    // Subtle mortar curb border around the plaza
    tracePlaza(-14);
    c.fillStyle = '#9D8362';
    c.fill();
    tracePlaza(-6);
    c.fillStyle = '#DFC6A1';
    c.fill();

    // Inner cobblestone floor base (mortar tone)
    tracePlaza(14);
    c.fillStyle = '#A88A65';
    c.fill();

    c.save();
    tracePlaza(16);
    c.clip();

    // Warm golden sunlit gradient base
    const baseG = c.createRadialGradient(vw * 0.45, vh * 0.46, 40, vw * 0.5, vh * 0.5, vw * 0.45);
    baseG.addColorStop(0, '#E8CFA8');
    baseG.addColorStop(0.65, '#D7B88E');
    baseG.addColorStop(1, '#C19F74');
    c.fillStyle = baseG;
    c.fillRect(0, 0, vw, vh);

    // Hand-laid staggered rectangular flagstones
    const tileW = 46;
    const tileH = 38;
    for (let y = 76; y < vh - 76; y += tileH) {
      const row = Math.floor(y / tileH);
      const offset = (row % 2) * (tileW * 0.48);
      for (let x = 90 - tileW; x < vw - 80; x += tileW) {
        const px = x + offset;
        const lum = 0.92 + rand() * 0.14;
        const warm = rand() * 14 - 5;
        const cr = Math.min(255, Math.round((219 + warm) * lum));
        const cg = Math.min(255, Math.round((190 + warm * 0.6) * lum));
        const cb = Math.min(255, Math.round(148 * lum));
        c.fillStyle = `rgb(${cr},${cg},${cb})`;
        c.beginPath();
        c.roundRect(px + 2.5, y + 2.5, tileW - 5, tileH - 5, 5);
        c.fill();

        // Top-left bevel highlight
        c.strokeStyle = 'rgba(255, 244, 218, 0.34)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(px + 6, y + tileH - 6);
        c.lineTo(px + 6, y + 5);
        c.lineTo(px + tileW - 6, y + 5);
        c.stroke();

        // Bump & roughness variation per stone
        const bVal = Math.round(150 + rand() * 55);
        b.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        b.beginPath();
        b.roundRect(px + 2.5, y + 2.5, tileW - 5, tileH - 5, 5);
        b.fill();

        const rVal = Math.round(196 + rand() * 40);
        r.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        r.beginPath();
        r.roundRect(px + 2.5, y + 2.5, tileW - 5, tileH - 5, 5);
        r.fill();
      }
    }
    c.restore();

    // Subtle stone speckles across plaza
    const specks = Math.round(1200 * scale);
    for (let i = 0; i < specks; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      c.fillStyle = i % 2 === 0 ? 'rgba(255,244,218,0.18)' : 'rgba(98,70,44,0.14)';
      c.fillRect(px, py, 2.5, 2.5);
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

/**
 * Generates (and caches) a layered warm terracotta-soil cliff texture for the
 * octagonal floating island underside.
 */
function getVillageSoilTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`village:soil:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const vs = 256;
    const g = ctx.createLinearGradient(0, 0, 0, vs);
    g.addColorStop(0, '#A86F43');
    g.addColorStop(0.5, '#8A5633');
    g.addColorStop(1, '#684027');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vs, vs);

    const rand = mulberry32(41772);
    for (let i = 0; i < 64; i++) {
      const y = rand() * vs;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(218,166,112,0.16)' : 'rgba(54,32,18,0.2)';
      ctx.fillRect(0, y, vs, 4 + rand() * 9);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Generates (and caches) a soft radial amber glow sprite texture for lanterns. */
function getLanternHaloTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('village:halo:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 232, 168, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 190, 92, 0.45)');
    g.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Generates (and caches) a soft translucent smoke puff texture for the cottage chimney. */
function getSmokePuffTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('village:smoke:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 248, 236, 0.85)');
    g.addColorStop(0.55, 'rgba(244, 234, 218, 0.42)');
    g.addColorStop(1, 'rgba(244, 234, 218, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Builds the Village Square (Alun-Alun Desa) 3D floating arena:
 * - Flat unobstructed octagonal golden-hour cobblestone plaza at exact y = 0
 * - Half-timbered stone cottage with terracotta shingle roof, chimney smoke puffs,
 *   glowing windows, plank door, wall lantern, barrels & flower boxes on back-right
 * - Circular stone wishing well with timber frame & shingled roof on back-left
 * - Iron lamppost lanterns (zero PointLights — emissive glass + additive halo sprites)
 * - Low wooden fences, trimmed green flower hedges, benches, and warm autumn trees
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildVillageSquare(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'VillageSquareArena';
  ctx.group.add(root);

  const rand = mulberry32(20261114);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getVillageFloorTextures(maxAniso);
  const soilTex = getVillageSoilTexture(maxAniso);
  const haloTex = getLanternHaloTexture();
  const smokeTex = getSmokePuffTexture();

  const plazaMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.036,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    map: soilTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#9A693F',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#634128',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    color: '#DFCEB2',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.2,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#47433E',
    roughness: 0.45,
    metalness: 0.65,
    envMapIntensity: 0.5,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    color: '#3B6F85',
    roughness: 0.16,
    metalness: 0.15,
    envMapIntensity: 0.75,
  });

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: '#FFE5A6',
    emissive: '#FFAA3B',
    emissiveIntensity: 0.72,
    roughness: 0.35,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  windowGlowMat.userData.__skipAtmo = true;

  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#FFE6A3',
    emissive: '#FFB340',
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  lanternGlassMat.userData.__skipAtmo = true;

  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
  });
  haloMat.userData.__skipAtmo = true;

  // Shared unit geometries batched cleanly via ArenaBatcher
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 10, 8);

  // ---- 1. Flat Octagonal Cobblestone Plaza (exact top surface y = 0) ----
  const deckW = 5.15;
  const deckD = 3.65;
  const cutX = 1.48;
  const cutZ = 1.18;
  const deckShape = createOctagonShape(deckW, deckD, cutX, cutZ);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.72,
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

  const deckMesh = new THREE.Mesh(deckGeo, [plazaMat, soilMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Earthy Floating Island Underside, Stone Blocks, Timber Corbels & Trailing Vines ----
  const cragGeo = new THREE.ConeGeometry(4.65, 2.35, 8, 3);
  cragGeo.rotateY(Math.PI / 8);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wob = 0.9 + rand() * 0.2;
    cPos.setX(i, x * wob * 1.12);
    cPos.setZ(i, z * wob * 0.76);
    if (y > -0.95) cPos.setY(i, y + (rand() - 0.5) * 0.14);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, soilMat);
  cragCore.position.y = -1.92;
  root.add(cragCore);

  const tint = new THREE.Color();
  // Carved masonry blocks & rocky chunks ringing the lower island lip
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + 0.18;
    const rx = 3.95 + (rand() - 0.5) * 0.55;
    const rz = 2.65 + (rand() - 0.5) * 0.45;
    const ry = -1.08 - rand() * 0.52;
    tint.set(i % 2 === 0 ? '#BCA68B' : '#9E856A').offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    batcher.add(rockGeo, stoneMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 1.6, rand() * 2, rand() * 1.2, 1.05 + rand() * 0.4, 0.72 + rand() * 0.28, 0.85 + rand() * 0.3, {
      color: tint,
      castShadow: false,
      receiveShadow: false,
      name: 'VillageUndersideRocks',
    });
  }

  // Heavy wooden vertical support corbel beams braced under the front rim
  const corbelAngles: Array<[number, number, number]> = [
    [-2.15, 3.35, 0],
    [-0.7, 3.55, 0],
    [0.7, 3.55, 0],
    [2.15, 3.35, 0],
    [-4.35, 1.95, 0.62],
    [4.35, 1.95, -0.62],
  ];
  for (const [cx, cz, ry] of corbelAngles) {
    batcher.add(plainBoxGeo, woodMat, cx, -1.06, cz, 0.14, ry, 0, 0.22, 0.92, 0.22, {
      castShadow: false,
      receiveShadow: false,
    });
  }

  // Trailing green ivy vines draping along the front soil & rock rim
  const vineSpots: Array<[number, number]> = [
    [-2.9, 3.05],
    [-1.4, 3.58],
    [0.1, 3.62],
    [1.6, 3.52],
    [3.1, 3.02],
  ];
  for (const [vx, vz] of vineSpots) {
    for (let s = 0; s < 4; s++) {
      tint.set(s % 2 === 0 ? '#6A8F41' : '#7CA34A');
      batcher.add(sharedSphereGeo, foliageMat, vx + Math.sin(s * 1.2) * 0.18, -0.78 - s * 0.22, vz + 0.08, 0, 0, 0, 0.12 - s * 0.015, 0.1, 0.09, {
        color: tint,
        castShadow: false,
        receiveShadow: false,
      });
    }
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.2, 8.0),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.24,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.14;
  root.add(shadow);

  // ---- 3. Low Wooden Ranch Fences & Trimmed Flower Hedges around the Octagon Rim ----
  const addFenceAndHedge = (x0: number, z0: number, x1: number, z1: number, posts: number, withHedge = true, hedgeSide = 0) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    for (let i = 0; i < posts; i++) {
      const t = posts === 1 ? 0.5 : i / (posts - 1);
      batcher.add(plainBoxGeo, woodMat, THREE.MathUtils.lerp(x0, x1, t), 0.2, THREE.MathUtils.lerp(z0, z1, t), 0, angle, 0, 0.1, 0.4, 0.1, {
        castShadow: true,
        receiveShadow: true,
      });
    }
    batcher.add(plainBoxGeo, woodMat, mx, 0.13, mz, 0, angle, 0, len, 0.065, 0.055, { castShadow: false, receiveShadow: true });
    batcher.add(plainBoxGeo, woodMat, mx, 0.29, mz, 0, angle, 0, len, 0.065, 0.055, { castShadow: false, receiveShadow: true });

    if (withHedge) {
      // Offset trimmed green hedge slightly inward from fence
      const nx = -Math.sin(angle) * hedgeSide * 0.28;
      const nz = -Math.cos(angle) * hedgeSide * 0.28;
      const puffs = Math.max(3, Math.round(len / 0.55));
      for (let i = 0; i < puffs; i++) {
        const t = puffs === 1 ? 0.5 : i / (puffs - 1);
        const hx = THREE.MathUtils.lerp(x0, x1, t) + nx;
        const hz = THREE.MathUtils.lerp(z0, z1, t) + nz;
        tint.set(i % 2 === 0 ? '#749A48' : '#85AA52').offsetHSL(0, 0, (rand() - 0.5) * 0.05);
        batcher.add(sharedSphereGeo, foliageMat, hx, 0.18, hz, 0, 0, 0, 0.34, 0.22, 0.28, {
          color: tint,
          castShadow: false,
          receiveShadow: true,
          name: 'VillageHedges',
        });
        if (i % 2 === 0) {
          batcher.add(sharedSphereGeo, flowerMat, hx + (rand() - 0.5) * 0.18, 0.34, hz + (rand() - 0.5) * 0.12, 0, 0, 0, 0.055, 0.045, 0.055, {
            color: i % 4 === 0 ? '#E86A54' : '#F4C95D',
            castShadow: false,
            receiveShadow: false,
          });
        }
      }
    }
  };

  // Front low edge segments (leaves open diagonal corners for visual pathways)
  addFenceAndHedge(-2.35, 3.36, -0.25, 3.36, 4, true, -1);
  addFenceAndHedge(0.25, 3.36, 2.35, 3.36, 4, true, -1);
  // Left & right side edges
  addFenceAndHedge(-4.8, 1.35, -4.8, -1.55, 5, true, 1);
  addFenceAndHedge(4.8, 1.35, 4.8, -1.55, 5, true, -1);
  // Back edge behind well & bench
  addFenceAndHedge(-1.4, -3.32, 0.9, -3.32, 4, true, 1);
  addFenceAndHedge(3.75, -2.55, 4.65, -1.85, 3, false, 0);

  // ---- 4. Hero Back-Right Half-Timbered Cozy Cottage ----
  const hx = 2.15;
  const hz = -2.62;
  const hr = -0.34;

  // Stone foundation & cream plaster walls
  batcher.addInRotatedFrame(boxGeo, stoneMat, hx, 0, hz, hr, 0, 0.12, 0, 0, 0, 0, 2.08, 0.24, 1.56, {
    color: '#BAA58B',
    castShadow: true,
    receiveShadow: true,
  });
  batcher.addInRotatedFrame(boxGeo, wallMat, hx, 0, hz, hr, 0, 0.86, 0, 0, 0, 0, 1.94, 1.28, 1.42, {
    castShadow: true,
    receiveShadow: true,
    name: 'VillageCottage',
  });
  // Half-timber dark wood corner & cross beams
  for (const bx of [-0.96, 0.96]) {
    for (const bz of [-0.7, 0.7]) {
      batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, hx, 0, hz, hr, bx, 0.86, bz, 0, 0, 0, 0.11, 1.32, 0.11);
    }
  }
  batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, hx, 0, hz, hr, 0, 1.48, 0.71, 0, 0, 0, 2.02, 0.1, 0.1);
  batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, hx, 0, hz, hr, 0, 0.84, 0.71, 0, 0, 0, 2.02, 0.08, 0.08);
  // Gable pitched terracotta shingle roof (two sloped thick slabs + ridge cap)
  batcher.addInRotatedFrame(boxGeo, terracottaMat, hx, 0, hz, hr, -0.58, 1.88, 0, 0, 0, 0.62, 1.48, 0.18, 1.72, {
    color: '#C96D46',
    castShadow: true,
    receiveShadow: true,
  });
  batcher.addInRotatedFrame(boxGeo, terracottaMat, hx, 0, hz, hr, 0.58, 1.88, 0, 0, 0, -0.62, 1.48, 0.18, 1.72, {
    color: '#BA603B',
    castShadow: true,
    receiveShadow: true,
  });
  batcher.addInRotatedFrame(boxGeo, terracottaMat, hx, 0, hz, hr, 0, 2.28, 0, 0, 0, 0, 0.24, 0.16, 1.78, {
    color: '#A5502F',
    castShadow: true,
    receiveShadow: false,
  });
  // Gable attic fill triangles approximated neatly via a stepped wall gable block
  batcher.addInRotatedFrame(plainBoxGeo, wallMat, hx, 0, hz, hr, 0, 1.72, 0, 0, 0, 0, 1.12, 0.54, 1.38);
  // Front wooden plank door + stone step
  batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, hx, 0, hz, hr, -0.38, 0.56, 0.72, 0, 0, 0, 0.44, 0.72, 0.06);
  batcher.addInRotatedFrame(boxGeo, stoneMat, hx, 0, hz, hr, -0.38, 0.12, 0.84, 0, 0, 0, 0.58, 0.14, 0.26, {
    color: '#B8A286',
  });
  // Warm glowing front & side mullioned windows + flower boxes
  batcher.addInRotatedFrame(plainBoxGeo, windowGlowMat, hx, 0, hz, hr, 0.42, 0.82, 0.72, 0, 0, 0, 0.42, 0.36, 0.05);
  batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, hx, 0, hz, hr, 0.42, 0.58, 0.78, 0, 0, 0, 0.5, 0.12, 0.18);
  batcher.addInRotatedFrame(plainBoxGeo, windowGlowMat, hx, 0, hz, hr, 0, 1.72, 0.7, 0, 0, 0, 0.3, 0.28, 0.05);
  batcher.addInRotatedFrame(plainBoxGeo, windowGlowMat, hx, 0, hz, hr, 0.98, 0.82, 0.05, 0, 0, 0, 0.05, 0.36, 0.4);
  // Blossoms in window flower box
  for (let i = -1; i <= 1; i++) {
    batcher.addInRotatedFrame(sharedSphereGeo, flowerMat, hx, 0, hz, hr, 0.42 + i * 0.13, 0.68, 0.8, 0, 0, 0, 0.065, 0.055, 0.065, {
      color: i === 0 ? '#F4C95D' : '#E86A54',
    });
  }
  // Brick chimney on left-back roof slope
  const chX = hx - 0.65;
  const chZ = hz - 0.12;
  batcher.addInRotatedFrame(boxGeo, stoneMat, hx, 0, hz, hr, -0.68, 2.28, -0.1, 0, 0, 0, 0.38, 0.72, 0.38, {
    color: '#B87B5A',
    castShadow: true,
    receiveShadow: true,
  });
  batcher.addInRotatedFrame(boxGeo, stoneMat, hx, 0, hz, hr, -0.68, 2.68, -0.1, 0, 0, 0, 0.46, 0.12, 0.46, {
    color: '#9F6A4C',
  });
  // Wooden barrels & terracotta flower pot beside cottage
  batcher.addInRotatedFrame(cylGeo, darkWoodMat, hx, 0, hz, hr, -1.24, 0.26, 0.25, 0, 0, 0, 0.22, 0.5, 0.22, { castShadow: true });
  batcher.addInRotatedFrame(cylGeo, darkWoodMat, hx, 0, hz, hr, 1.22, 0.22, 0.42, 0, 0, 0, 0.19, 0.44, 0.19, { castShadow: true });
  batcher.addInRotatedFrame(boxGeo, terracottaMat, hx, 0, hz, hr, -0.82, 0.14, 0.92, 0, 0, 0, 0.24, 0.26, 0.24, { color: '#C26B46' });

  // Soft rising chimney smoke puffs (3 sprites)
  const smokePuffs: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; phase: number }> = [];
  for (let i = 0; i < 3; i++) {
    const smMat = new THREE.SpriteMaterial({
      map: smokeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    });
    smMat.userData.__skipAtmo = true;
    const sp = new THREE.Sprite(smMat);
    sp.position.set(chX, 2.85 + i * 0.42, chZ);
    sp.scale.setScalar(0.42 + i * 0.18);
    root.add(sp);
    smokePuffs.push({ sprite: sp, mat: smMat, phase: i * 0.33 });
  }

  // ---- 5. Back-Left Circular Stone Wishing Well ----
  const wx = -2.25;
  const wz = -2.55;
  batcher.add(cylGeo, stoneMat, wx, 0.34, wz, 0, 0, 0, 0.62, 0.68, 0.62, {
    color: '#BAA58E',
    castShadow: true,
    receiveShadow: true,
    name: 'VillageWell',
  });
  batcher.add(cylGeo, waterMat, wx, 0.69, wz, 0, 0, 0, 0.48, 0.04, 0.48, {
    castShadow: false,
    receiveShadow: false,
  });
  // Twin roof posts + pitched shingled roof + crank handle
  for (const px of [-0.52, 0.52]) {
    batcher.add(plainBoxGeo, woodMat, wx + px, 0.98, wz, 0, 0, 0, 0.12, 1.32, 0.12, { castShadow: true });
  }
  batcher.add(boxGeo, terracottaMat, wx, 1.62, wz - 0.28, 0.58, 0, 0, 1.44, 0.14, 0.72, {
    color: '#BA6D43',
    castShadow: true,
    receiveShadow: true,
  });
  batcher.add(boxGeo, terracottaMat, wx, 1.62, wz + 0.28, -0.58, 0, 0, 1.44, 0.14, 0.72, {
    color: '#C77A4D',
    castShadow: true,
    receiveShadow: true,
  });
  batcher.add(plainBoxGeo, darkWoodMat, wx, 1.18, wz, 0, 0, 0, 1.18, 0.07, 0.07);
  batcher.add(cylGeo, darkWoodMat, wx, 0.9, wz, 0, 0, 0, 0.12, 0.22, 0.12);

  // ---- 6. Warm Glowing Iron Lampposts & Cottage Wall Lantern (Zero PointLights!) ----
  const addLamppost = (lx: number, lz: number) => {
    batcher.add(cylGeo, ironMat, lx, 0.85, lz, 0, 0, 0, 0.06, 1.7, 0.06, { castShadow: true });
    batcher.add(boxGeo, ironMat, lx, 0.1, lz, 0, 0, 0, 0.22, 0.2, 0.22);
    batcher.add(boxGeo, ironMat, lx, 1.92, lz, 0, 0, 0, 0.28, 0.12, 0.28);
    batcher.add(boxGeo, lanternGlassMat, lx, 1.74, lz, 0, 0, 0, 0.18, 0.24, 0.18);
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, 1.74, lz);
    halo.scale.setScalar(1.02);
    halo.userData.__skipAtmo = true;
    root.add(halo);
  };
  addLamppost(-3.28, -1.96);
  addLamppost(-1.02, -2.78);

  // Cottage front wall lantern
  const wlCos = Math.cos(hr);
  const wlSin = Math.sin(hr);
  const wlX = hx - 0.82 * wlCos + 0.82 * wlSin;
  const wlZ = hz + 0.82 * wlSin + 0.82 * wlCos;
  batcher.add(boxGeo, lanternGlassMat, wlX, 0.95, wlZ, 0, 0, 0, 0.14, 0.2, 0.14);
  const wlHalo = new THREE.Sprite(haloMat);
  wlHalo.position.set(wlX, 0.95, wlZ);
  wlHalo.scale.setScalar(0.75);
  wlHalo.userData.__skipAtmo = true;
  root.add(wlHalo);

  // ---- 7. Wooden Slatted Village Benches ----
  const addBench = (bx: number, bz: number, rotY: number) => {
    batcher.addInRotatedFrame(plainBoxGeo, woodMat, bx, 0, bz, rotY, 0, 0.26, 0, 0, 0, 0, 0.96, 0.08, 0.36, { castShadow: true, receiveShadow: true });
    batcher.addInRotatedFrame(plainBoxGeo, woodMat, bx, 0, bz, rotY, 0, 0.5, -0.15, -0.14, 0, 0, 0.96, 0.26, 0.07, { castShadow: true, receiveShadow: true });
    batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, bx, 0, bz, rotY, -0.38, 0.13, 0, 0, 0, 0, 0.08, 0.26, 0.3);
    batcher.addInRotatedFrame(plainBoxGeo, darkWoodMat, bx, 0, bz, rotY, 0.38, 0.13, 0, 0, 0, 0, 0.08, 0.26, 0.3);
  };
  addBench(-4.2, 0.18, Math.PI / 2);
  addBench(-0.08, -2.86, 0);
  addBench(4.2, 0.18, -Math.PI / 2);

  // ---- 8. Warm Autumn-Kissed Broadleaf Trees (all batched!) ----
  const addAutumnTree = (tx: number, tz: number, sc: number, palette: string[]) => {
    batcher.add(cylGeo, darkWoodMat, tx, 0.58 * sc, tz, 0, 0, 0, 0.14 * sc, 1.18 * sc, 0.14 * sc, {
      castShadow: true,
      receiveShadow: true,
    });
    const puffs: Array<[number, number, number, number]> = [
      [0, 1.48, 0, 0.56],
      [-0.4, 1.24, 0.14, 0.4],
      [0.42, 1.26, -0.1, 0.42],
      [0.12, 1.28, 0.38, 0.36],
      [-0.14, 1.68, -0.22, 0.38],
      [0.2, 1.66, 0.16, 0.34],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [ox, oy, oz, r] = puffs[i];
      tint.set(palette[i % palette.length]).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
      batcher.add(sharedSphereGeo, foliageMat, tx + ox * sc, oy * sc, tz + oz * sc, 0, 0, 0, r * sc, r * sc * 0.88, r * sc, {
        color: tint,
        castShadow: true,
        receiveShadow: true,
        name: 'VillageAutumnTrees',
      });
    }
  };
  addAutumnTree(-4.35, -1.2, 1.0, ['#B6A44B', '#9CA14C', '#C9B157']);
  addAutumnTree(-0.55, -3.12, 1.08, ['#A7AA4E', '#B9A446', '#8FA050']);
  addAutumnTree(3.52, -2.32, 0.92, ['#88A352', '#9DB059', '#739149']);
  addAutumnTree(4.38, -0.42, 0.98, ['#DDA044', '#C98338', '#E5B257']);
  addAutumnTree(4.22, 1.42, 0.82, ['#C98A3A', '#DC9E42', '#B77631']);

  batcher.flush(root);

  // ---- 9. Warm Golden-Hour Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'VillageCloudSea';
  root.add(cloudLayer);

  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#FFF2DC',
    emissive: '#F2C182',
    emissiveIntensity: 0.16,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudCreamMat.userData.__skipAtmo = true;
  const cloudPeachMat = new THREE.MeshStandardMaterial({
    color: '#EFC392',
    emissive: '#D9925A',
    emissiveIntensity: 0.14,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudPeachMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.6, -2.75, -3.6, 1.55],
    [-4.9, -3.5, 1.4, 1.38],
    [-2.5, -4.05, -5.6, 1.72],
    [2.6, -3.95, -5.2, 1.65],
    [6.1, -2.85, -3.5, 1.55],
    [5.1, -3.45, 1.4, 1.34],
    [0.0, -4.4, -2.6, 1.85],
  ];
  for (const [cx, cy, cz, sc] of cloudClusters) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.52) * sc;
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
        { castShadow: false, receiveShadow: false, name: 'VillageClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 10. Ultra-Lean Ambient Animation (gentle lantern flicker, chimney smoke & cloud drift) ----
  ctx.updaters.push((_dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    const flicker = 1 + Math.sin(elapsed * 4.5) * 0.08 + Math.cos(elapsed * 7.1) * 0.04;
    lanternGlassMat.emissiveIntensity = 1.4 * flicker;
    haloMat.opacity = 0.54 * flicker;

    for (let i = 0; i < smokePuffs.length; i++) {
      const p = smokePuffs[i];
      const u = (elapsed * 0.24 + p.phase) % 1;
      p.sprite.position.set(
        chX + Math.sin(elapsed * 0.9 + i * 2.1) * 0.12 + u * 0.28,
        2.78 + u * 1.25,
        chZ - u * 0.12,
      );
      p.sprite.scale.setScalar(0.32 + u * 0.55);
      p.mat.opacity = Math.sin(u * Math.PI) * 0.42;
    }

    cloudLayer.position.y = Math.sin(elapsed * 0.34) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.17) * 0.12;
  });
}
