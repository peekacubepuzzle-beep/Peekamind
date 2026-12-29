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
 * Romantic twilight-dusk sky & lighting preset matched to the Mystery Courtyard
 * concept art: dusty violet-indigo zenith warming into rosy apricot sunset clouds.
 */
export const COURTYARD_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-9.0, 3.6, 4.8).normalize(),
  rayleighCoeff: new THREE.Vector3(0.32, 0.36, 0.78),
  mieCoeff: 0.0135,
  mieDirectionalG: 0.8,
  atmosphereDensity: 0.98,
  aerialScale: 0.42,
  cloudCoverage: 0.56,
  cloudShadowStrength: 0.09,
  cloudWindSpeed: 0.65,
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

/** Chamfered octagonal twilight courtyard footprint (flat, wide play center). */
function createCourtyardShape(halfW: number, halfD: number, cutX: number, cutZ: number): THREE.Shape {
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
 * Generates (and caches across level swaps) the weathered mauve-taupe flagstone
 * courtyard PBR texture set featuring an inlaid golden-brass 8-point compass rose.
 */
function getCourtyardFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `courtyard:floor:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(991204);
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

    // Mortar base tone (warm dusk plum-brown)
    c.fillStyle = '#564748';
    c.fillRect(0, 0, vw, vh);
    b.fillStyle = '#555555';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#EEEEEE';
    r.fillRect(0, 0, vw, vh);

    // Hand-laid weathered taupe-lavender stone flagstones
    const tileW = 64;
    const tileH = 54;
    for (let y = 0; y < vh; y += tileH) {
      const row = Math.floor(y / tileH);
      let x = -((row * 29) % tileW);
      while (x < vw) {
        const pw = tileW + (rand() > 0.72 ? 22 : 0) - 4;
        const lum = 0.9 + rand() * 0.16;
        const cr = Math.min(255, Math.round(146 * lum));
        const cg = Math.min(255, Math.round(124 * lum));
        const cb = Math.min(255, Math.round(118 * lum));
        c.fillStyle = `rgb(${cr},${cg},${cb})`;
        c.beginPath();
        c.roundRect(x + 2, y + 2, pw, tileH - 4, 6);
        c.fill();

        c.strokeStyle = 'rgba(235, 206, 184, 0.2)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + 6, y + tileH - 6);
        c.lineTo(x + 6, y + 5);
        c.lineTo(x + pw - 4, y + 5);
        c.stroke();

        const bv = Math.round(160 + rand() * 44);
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.beginPath();
        b.roundRect(x + 2, y + 2, pw, tileH - 4, 6);
        b.fill();

        const rv = Math.round(190 + rand() * 42);
        r.fillStyle = `rgb(${rv},${rv},${rv})`;
        r.beginPath();
        r.roundRect(x + 2, y + 2, pw, tileH - 4, 6);
        r.fill();

        x += pw + 4;
      }
    }

    // Soft radial twilight vignette glow around center
    const vig = c.createRadialGradient(vw * 0.5, vh * 0.48, 80, vw * 0.5, vh * 0.5, vw * 0.58);
    vig.addColorStop(0, 'rgba(255, 212, 168, 0.14)');
    vig.addColorStop(0.65, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(34, 24, 42, 0.28)');
    c.fillStyle = vig;
    c.fillRect(0, 0, vw, vh);

    // Inlaid golden-brass 8-point compass rose medallion in the courtyard center
    const cx = vw * 0.5;
    const cy = vh * 0.5;
    c.save();
    c.translate(cx, cy);
    // Concentric stone & brass rings
    c.strokeStyle = '#564748';
    c.lineWidth = 10;
    c.beginPath();
    c.arc(0, 0, 146, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#C69D58';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 0, 146, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 118, 0, Math.PI * 2);
    c.stroke();

    // 4 minor diagonal rays
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate(Math.PI / 4 + (i * Math.PI) / 2);
      c.fillStyle = '#9D793F';
      c.beginPath();
      c.moveTo(0, -106);
      c.lineTo(18, -16);
      c.lineTo(0, 0);
      c.closePath();
      c.fill();
      c.fillStyle = '#C69D58';
      c.beginPath();
      c.moveTo(0, -106);
      c.lineTo(-18, -16);
      c.lineTo(0, 0);
      c.closePath();
      c.fill();
      c.restore();
    }

    // 4 major cardinal points
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i * Math.PI) / 2);
      c.fillStyle = '#9D793F';
      c.beginPath();
      c.moveTo(0, -162);
      c.lineTo(28, -22);
      c.lineTo(0, 0);
      c.closePath();
      c.fill();
      c.fillStyle = '#DEBA72';
      c.beginPath();
      c.moveTo(0, -162);
      c.lineTo(-28, -22);
      c.lineTo(0, 0);
      c.closePath();
      c.fill();
      c.restore();
    }

    // Center brass ring cap
    c.fillStyle = '#6E5A54';
    c.beginPath();
    c.arc(0, 0, 26, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#DEBA72';
    c.lineWidth = 6;
    c.stroke();
    c.restore();

    // Metallic roughness reduction on brass compass rose
    r.save();
    r.translate(cx, cy);
    r.fillStyle = '#666666';
    r.beginPath();
    r.arc(0, 0, 152, 0, Math.PI * 2);
    r.fill();
    r.restore();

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

/** Generates (and caches) a weathered stone/earth cliff texture for the island underside. */
function getCliffTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`courtyard:rock:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#8A6C5E');
    g.addColorStop(0.5, '#6B5044');
    g.addColorStop(1, '#4A362E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    const rand = mulberry32(19841);
    for (let i = 0; i < 60; i++) {
      const y = rand() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(182,148,132,0.14)' : 'rgba(32,20,18,0.2)';
      ctx.fillRect(0, y, 256, 4 + rand() * 9);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Generates (and caches) a soft radial amber glow sprite texture for twilight lanterns. */
function getLanternHaloTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('courtyard:halo:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 224, 152, 0.96)');
    g.addColorStop(0.35, 'rgba(255, 168, 70, 0.48)');
    g.addColorStop(1, 'rgba(240, 120, 42, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Builds the Mystery Courtyard (Halaman Misteri Senja) 3D floating arena:
 * - Flat octagonal twilight stone plaza at exact y = 0 with golden inlaid compass rose
 * - Curved back classical stone balustrade wall wrapped in green ivy vines
 * - Central wrought-iron archway gate with open ironwork swinging doors
 * - Warm glowing amber pillar lanterns & wall sconces (zero PointLights!)
 * - Vintage leather trunks, shipping crates, tied parcels, stone bench & potted shrubs
 * - Craggy rocky underside braced with dark timber beams over rosy-lavender sunset clouds
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildMysteryCourtyard(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'MysteryCourtyardArena';
  ctx.group.add(root);

  const rand = mulberry32(20261577);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getCourtyardFloorTextures(maxAniso);
  const cliffTex = getCliffTexture(maxAniso);
  const haloTex = getLanternHaloTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.036,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.84,
    metalness: 0.08,
    envMapIntensity: 0.28,
  });

  const cliffMat = new THREE.MeshStandardMaterial({
    map: cliffTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#3A343A',
    roughness: 0.44,
    metalness: 0.68,
    envMapIntensity: 0.55,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#8D5F3C',
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#6B422D',
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 0.22,
  });

  const parcelMat = new THREE.MeshStandardMaterial({
    color: '#C39C72',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: '#9C5B42',
    roughness: 0.8,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#FFE6A0',
    emissive: '#FFAA3B',
    emissiveIntensity: 1.55,
    roughness: 0.22,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  glassMat.userData.__skipAtmo = true;

  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
  });
  haloMat.userData.__skipAtmo = true;

  // Shared unit geometries batched cleanly
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const rockGeo = new THREE.DodecahedronGeometry(0.66, 0);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 9, 7);
  const archGeo = new THREE.TorusGeometry(0.84, 0.055, 8, 22, Math.PI);

  // ---- 1. Flat Octagonal Twilight Stone Courtyard (exact top surface y = 0) ----
  const deckW = 5.05;
  const deckD = 3.55;
  const deckShape = createCourtyardShape(deckW, deckD, 1.38, 1.05);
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

  const deckMesh = new THREE.Mesh(deckGeo, [floorMat, cliffMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Craggy Floating Underside, Timber Braces & Trailing Ivy Vines ----
  const cragGeo = new THREE.ConeGeometry(4.75, 2.55, 10, 3);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wob = 0.9 + rand() * 0.2;
    cPos.setX(i, x * wob * 1.1);
    cPos.setZ(i, z * wob * 0.76);
    if (y > -0.98) cPos.setY(i, y + (rand() - 0.5) * 0.16);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, cliffMat);
  cragCore.position.y = -2.02;
  root.add(cragCore);

  const tint = new THREE.Color();
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + 0.16;
    const rx = 3.85 + (rand() - 0.5) * 0.55;
    const rz = 2.55 + (rand() - 0.5) * 0.42;
    const ry = -1.16 - rand() * 0.58;
    tint.set(i % 2 === 0 ? '#8E756B' : '#6F5852').offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    batcher.add(rockGeo, stoneMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 1.6, rand() * 2, rand() * 1.1, 1.08 + rand() * 0.35, 0.75 + rand() * 0.28, 0.88 + rand() * 0.25, {
      color: tint,
      castShadow: false,
      receiveShadow: false,
      name: 'CourtyardUndersideRocks',
    });
  }

  // Dark wooden brace beams supporting front courtyard rim
  for (const bx of [-2.4, -0.85, 0.85, 2.4]) {
    batcher.add(plainBoxGeo, woodMat, bx, -1.12, 3.32, 0.16, 0, 0, 0.18, 0.96, 0.18);
  }
  batcher.add(plainBoxGeo, woodMat, 0, -1.28, 3.42, 0, 0, 0, 5.4, 0.14, 0.16);

  // Trailing green ivy vines draping along outer stone lip
  for (const [vx, vz] of [[-4.35, 1.85], [-2.5, 3.35], [0, 3.55], [2.5, 3.35], [4.35, 1.85]]) {
    for (let s = 0; s < 4; s++) {
      tint.set(s % 2 === 0 ? '#5F8448' : '#739B54');
      batcher.add(sharedSphereGeo, foliageMat, vx + Math.sin(s * 1.2) * 0.18, -0.58 - s * 0.24, vz + 0.08, 0, 0, 0, 0.13 - s * 0.015, 0.11, 0.1, {
        color: tint,
        castShadow: false,
        receiveShadow: false,
      });
    }
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 8.2),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.28;
  root.add(shadow);

  // ---- 3. Curved Back Stone Balustrade Wall & Corner Piers ----
  const addBalustradeSpan = (x0: number, z0: number, x1: number, z1: number, balusters: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    batcher.add(boxGeo, stoneMat, mx, 0.34, mz, 0, angle, 0, len, 0.68, 0.28, {
      color: '#9C8C84',
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(boxGeo, stoneMat, mx, 1.18, mz, 0, angle, 0, len + 0.08, 0.14, 0.34, {
      color: '#B5A59B',
      castShadow: true,
      receiveShadow: true,
    });
    for (let i = 0; i < balusters; i++) {
      const t = (i + 0.5) / balusters;
      batcher.add(cylGeo, stoneMat, THREE.MathUtils.lerp(x0, x1, t), 0.9, THREE.MathUtils.lerp(z0, z1, t), 0, 0, 0, 0.065, 0.44, 0.065, {
        color: '#A7968D',
        castShadow: true,
      });
    }
  };
  addBalustradeSpan(-3.45, -3.22, -0.96, -3.22, 6);
  addBalustradeSpan(0.96, -3.22, 3.45, -3.22, 6);
  addBalustradeSpan(-4.65, -2.02, -3.45, -3.22, 4);
  addBalustradeSpan(3.45, -3.22, 4.65, -2.02, 4);

  // Low front-side sandstone coping lip along outer sides
  batcher.add(boxGeo, stoneMat, -4.85, 0.14, 0.35, 0, 0, 0, 0.28, 0.28, 4.5, { color: '#9E8F86', receiveShadow: true });
  batcher.add(boxGeo, stoneMat, 4.85, 0.14, 0.35, 0, 0, 0, 0.28, 0.28, 4.5, { color: '#9E8F86', receiveShadow: true });

  // Classical square stone piers
  const pierPositions: Array<[number, number, number]> = [
    [-0.92, -3.22, 1.56],
    [0.92, -3.22, 1.56],
    [-3.52, -3.18, 1.42],
    [3.52, -3.18, 1.42],
    [-4.72, -1.96, 1.28],
    [4.72, -1.96, 1.28],
    [-4.72, 2.38, 0.72],
    [4.72, 2.38, 0.72],
  ];
  for (const [px, pz, h] of pierPositions) {
    batcher.add(boxGeo, stoneMat, px, h * 0.5, pz, 0, 0, 0, 0.44, h, 0.44, {
      color: '#9F8E85',
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(boxGeo, stoneMat, px, h + 0.06, pz, 0, 0, 0, 0.52, 0.12, 0.52, {
      color: '#BEB0A6',
    });
  }

  // ---- 4. Central Wrought-Iron Archway Gate & Open Ironwork Doors ----
  batcher.add(archGeo, ironMat, 0, 1.68, -3.22, 0, 0, 0, 1.0, 1.0, 1.0, {
    castShadow: true,
    name: 'CourtyardGateArch',
  });
  // Swinging open wrought-iron gate leaves flanking arch
  for (const side of [-1, 1]) {
    const gx = side * 0.74;
    batcher.add(plainBoxGeo, ironMat, gx, 0.86, -2.96, 0, side * 0.9, 0, 0.52, 1.56, 0.05, { castShadow: true });
    // Ivy leaves climbing stone gatepost
    for (let k = 0; k < 4; k++) {
      batcher.add(sharedSphereGeo, foliageMat, side * 0.92 + (rand() - 0.5) * 0.2, 1.15 + k * 0.22, -3.0 + (rand() - 0.5) * 0.14, 0, 0, 0, 0.14, 0.12, 0.11, {
        color: k % 2 === 0 ? '#5D8146' : '#739856',
      });
    }
  }

  // ---- 5. Warm Glowing Amber Pillar Lanterns & Wall Sconces (Zero PointLights!) ----
  const addLantern = (lx: number, ly: number, lz: number, scale = 1) => {
    batcher.add(boxGeo, ironMat, lx, ly - 0.16 * scale, lz, 0, 0, 0, 0.14 * scale, 0.12 * scale, 0.14 * scale);
    batcher.add(boxGeo, glassMat, lx, ly + 0.02 * scale, lz, 0, 0, 0, 0.16 * scale, 0.24 * scale, 0.16 * scale);
    batcher.add(boxGeo, ironMat, lx, ly + 0.18 * scale, lz, 0, 0, 0, 0.24 * scale, 0.09 * scale, 0.24 * scale);
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, ly + 0.02 * scale, lz);
    halo.scale.setScalar(0.95 * scale);
    halo.userData.__skipAtmo = true;
    root.add(halo);
  };
  addLantern(-0.92, 1.88, -3.22, 1.0);
  addLantern(0.92, 1.88, -3.22, 1.0);
  addLantern(-3.52, 1.74, -3.18, 0.92);
  addLantern(3.52, 1.74, -3.18, 0.92);
  addLantern(-4.72, 1.04, 2.38, 0.92);
  addLantern(4.72, 1.04, 2.38, 0.92);
  // Two warm wall sconces flanking inner courtyard walls
  addLantern(-3.12, 0.96, -2.92, 0.78);
  addLantern(3.12, 0.96, -2.92, 0.78);

  // ---- 6. Vintage Detective Trunks, Crates, Parcels, Bench & Potted Shrubs ----
  // Back-left cluster: stacked shipping crates, dark leather trunk, stone bench & potted bush
  batcher.add(boxGeo, woodMat, -1.75, 0.28, -2.65, 0, 0.12, 0, 0.54, 0.54, 0.54, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, woodMat, -1.68, 0.74, -2.68, 0, -0.08, 0, 0.44, 0.42, 0.44, { castShadow: true });
  batcher.add(boxGeo, leatherMat, -1.35, 0.18, -2.32, 0, 0.22, 0, 0.62, 0.34, 0.38, { castShadow: true });
  batcher.add(boxGeo, stoneMat, -3.62, 0.22, -2.28, 0, 0.42, 0, 0.86, 0.12, 0.36, { color: '#9E9088', castShadow: true });
  batcher.add(cylGeo, terracottaMat, -2.42, 0.16, -2.58, 0, 0, 0, 0.2, 0.32, 0.2, { castShadow: true });
  batcher.add(sharedSphereGeo, foliageMat, -2.42, 0.44, -2.58, 0, 0, 0, 0.28, 0.22, 0.28, { color: '#618449' });

  // Back-right cluster: leather trunks, tied parcels, wooden crate & conical potted shrub
  batcher.add(boxGeo, leatherMat, 1.55, 0.2, -2.52, 0, -0.18, 0, 0.66, 0.38, 0.42, { castShadow: true });
  batcher.add(boxGeo, parcelMat, 1.62, 0.52, -2.52, 0, 0.14, 0, 0.46, 0.28, 0.34, { castShadow: true });
  batcher.add(boxGeo, parcelMat, 1.98, 0.14, -2.18, 0, -0.24, 0, 0.34, 0.24, 0.28, { castShadow: true });
  batcher.add(boxGeo, woodMat, 2.28, 0.26, -2.62, 0, -0.06, 0, 0.52, 0.52, 0.52, { castShadow: true });
  batcher.add(cylGeo, terracottaMat, 2.86, 0.16, -2.48, 0, 0, 0, 0.19, 0.32, 0.19, { castShadow: true });
  batcher.add(sharedSphereGeo, foliageMat, 2.86, 0.52, -2.48, 0, 0, 0, 0.2, 0.38, 0.2, { color: '#5A7B44' });

  batcher.flush(root);

  // ---- 7. Rosy-Lavender Twilight Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'CourtyardCloudSea';
  root.add(cloudLayer);

  const cloudRoseMat = new THREE.MeshStandardMaterial({
    color: '#D8B0AE',
    emissive: '#B87C78',
    emissiveIntensity: 0.18,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudRoseMat.userData.__skipAtmo = true;
  const cloudVioletMat = new THREE.MeshStandardMaterial({
    color: '#A2889E',
    emissive: '#6E5674',
    emissiveIntensity: 0.16,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudVioletMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.6, -2.65, -3.6, 1.55],
    [-5.0, -3.45, 1.6, 1.38],
    [-2.5, -3.95, -5.6, 1.72],
    [2.6, -3.85, -5.2, 1.65],
    [6.1, -2.75, -3.5, 1.55],
    [5.1, -3.35, 1.6, 1.34],
    [0.0, -4.25, -2.6, 1.85],
  ];
  for (const [cx, cy, cz, sc] of cloudClusters) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.5) * sc;
      const angle = (i / 5) * Math.PI * 2 + rand() * 0.6;
      const dist = i === 0 ? 0 : (0.55 + rand() * 0.55) * sc;
      cloudBatcher.add(
        sharedSphereGeo,
        i % 2 === 0 ? cloudRoseMat : cloudVioletMat,
        cx + Math.cos(angle) * dist,
        cy + (rand() - 0.5) * 0.28 * sc + (i === 0 ? 0.16 * sc : 0),
        cz + Math.sin(angle) * dist * 0.72,
        0,
        0,
        0,
        r * 1.25,
        r * 0.78,
        r * 1.05,
        { castShadow: false, receiveShadow: false, name: 'CourtyardClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 8. Ultra-Lean Ambient Animation (gentle candle-like lantern flicker & cloud drift) ----
  ctx.updaters.push((_dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    const flicker = 1 + Math.sin(elapsed * 4.2) * 0.08 + Math.cos(elapsed * 6.9) * 0.04;
    glassMat.emissiveIntensity = 1.55 * flicker;
    haloMat.opacity = 0.6 * flicker;

    cloudLayer.position.y = Math.sin(elapsed * 0.32) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.16) * 0.12;
  });
}
