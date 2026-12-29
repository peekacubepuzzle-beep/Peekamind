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
 * Bright, crisp sunny-day meadow sky preset for Meadow Railway.
 */
export const MEADOW_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-7.6, 10.6, 6.8).normalize(),
  rayleighCoeff: new THREE.Vector3(0.16, 0.5, 0.98),
  mieCoeff: 0.0055,
  mieDirectionalG: 0.78,
  atmosphereDensity: 0.94,
  aerialScale: 0.45,
  cloudCoverage: 0.46,
  cloudShadowStrength: 0.12,
  cloudWindSpeed: 0.85,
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

/** Organic rounded rectangular meadow plateau footprint. */
function createMeadowShape(halfW: number, halfD: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = Math.min(radius, halfW * 0.45, halfD * 0.45);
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
 * Generates (and caches across levels) the sunlit meadow grass & sandy gravel
 * railway ballast bed PBR texture set.
 */
function getMeadowFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `meadow:floor:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(314159);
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

    // Lush sunlit meadow gradient
    const g = c.createRadialGradient(vw * 0.5, vh * 0.44, 50, vw * 0.5, vh * 0.5, vw * 0.62);
    g.addColorStop(0, '#9AD263');
    g.addColorStop(0.55, '#83BE4F');
    g.addColorStop(1, '#689E3D');
    c.fillStyle = g;
    c.fillRect(0, 0, vw, vh);

    b.fillStyle = '#909090';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#E6E6E6';
    r.fillRect(0, 0, vw, vh);

    // Soft painterly grass patches
    for (let i = 0; i < 65; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      const rad = 28 + rand() * 58;
      const pg = c.createRadialGradient(px, py, 2, px, py, rad);
      const bright = i % 2 === 0;
      pg.addColorStop(0, bright ? 'rgba(182, 224, 114, 0.28)' : 'rgba(84, 134, 48, 0.2)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(px, py, rad, 0, Math.PI * 2);
      c.fill();
    }

    // Winding sandy footpath leading from front-back barn hill down toward center meadow
    c.save();
    c.strokeStyle = '#C9A272';
    c.lineWidth = 54;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(vw * 0.44, vh * 0.14);
    c.quadraticCurveTo(vw * 0.46, vh * 0.28, vw * 0.52, vh * 0.36);
    c.stroke();
    c.strokeStyle = '#DFC092';
    c.lineWidth = 34;
    c.stroke();
    c.restore();

    // Horizontal sandy gravel ballast track bed across center (z = 0 -> y = 50% of canvas)
    const railY = vh * 0.5;
    const bedGrad = c.createLinearGradient(0, railY - 68, 0, railY + 68);
    bedGrad.addColorStop(0, 'rgba(196, 158, 108, 0)');
    bedGrad.addColorStop(0.18, '#C89E68');
    bedGrad.addColorStop(0.5, '#DFBF8E');
    bedGrad.addColorStop(0.82, '#C89E68');
    bedGrad.addColorStop(1, 'rgba(196, 158, 108, 0)');
    c.fillStyle = bedGrad;
    c.fillRect(0, railY - 68, vw, 136);

    // Subtle gravel bump & matte roughness strip along track bed
    b.fillStyle = '#B8B8B8';
    b.fillRect(0, railY - 48, vw, 96);
    r.fillStyle = '#F5F5F5';
    r.fillRect(0, railY - 48, vw, 96);

    // Fine grass flecks & tiny pebbles
    const flecks = Math.round(1400 * scale);
    for (let i = 0; i < flecks; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      const onTrack = Math.abs(py - railY) < 48;
      if (onTrack) {
        c.fillStyle = i % 2 === 0 ? 'rgba(255,244,218,0.28)' : 'rgba(128,92,52,0.22)';
        c.fillRect(px, py, 2.5, 2.5);
        b.fillStyle = i % 2 === 0 ? '#D4D4D4' : '#707070';
        b.fillRect(px, py, 2.5, 2.5);
      } else {
        c.fillStyle = i % 2 === 0 ? 'rgba(220,248,160,0.2)' : 'rgba(66,112,38,0.16)';
        c.fillRect(px, py, 2, 5);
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

/**
 * Generates (and caches) a warm earthy soil-and-rock cliff texture for island edges.
 */
function getSoilCliffTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`meadow:soil:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const vs = 256;
    const g = ctx.createLinearGradient(0, 0, 0, vs);
    g.addColorStop(0, '#B07D50');
    g.addColorStop(0.5, '#8F623E');
    g.addColorStop(1, '#6C4A31');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vs, vs);

    const rand = mulberry32(88201);
    for (let i = 0; i < 65; i++) {
      const y = rand() * vs;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(218,176,128,0.14)' : 'rgba(64,42,26,0.18)';
      ctx.fillRect(0, y, vs, 4 + rand() * 8);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/**
 * Builds the Meadow Railway 3D floating arena:
 * - Flat unobstructed lush green plateau at y = 0 with a low-profile timber-and-steel
 *   railway track running through left & right tunnel portals (clear of all 10 puzzle modes!)
 * - Raised back hill terrace with a red gambrel barn, spinning wooden windmill, ranch fences,
 *   layered pine trees, hay bales, boulders, and wildflowers
 * - Earthy floating island underside braced by heavy crossed timber trestle trusses
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildMeadowRailway(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'MeadowRailwayArena';
  ctx.group.add(root);

  const rand = mulberry32(20260999);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getMeadowFloorTextures(maxAniso);
  const soilTex = getSoilCliffTexture(maxAniso);

  const grassMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.032,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const hillGrassMat = new THREE.MeshStandardMaterial({
    color: '#86C14F',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    map: soilTex,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#8E7963',
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#96653E',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#634025',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#6C7D8E',
    roughness: 0.36,
    metalness: 0.72,
    envMapIntensity: 0.78,
  });

  const barnRedMat = new THREE.MeshStandardMaterial({
    color: '#C24634',
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });

  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: '#F3ECE0',
    roughness: 0.65,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const roofShingleMat = new THREE.MeshStandardMaterial({
    color: '#6B5849',
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.2,
  });

  const hayMat = new THREE.MeshStandardMaterial({
    color: '#E5BD60',
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const sailMat = new THREE.MeshStandardMaterial({
    color: '#F4DFB8',
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.18,
  });

  const tunnelDarkMat = new THREE.MeshStandardMaterial({
    color: '#2B221E',
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });

  const pineMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.65,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  // Shared unit geometries batched through ArenaBatcher
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const coneGeo = new THREE.ConeGeometry(1, 1, 7);
  const rockGeo = new THREE.DodecahedronGeometry(0.66, 0);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8);

  // ---- 1. Main Flat Meadow Plateau (exact top surface y = 0) ----
  const deckW = 5.05;
  const deckD = 3.55;
  const deckShape = createMeadowShape(deckW, deckD, 1.35);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.68,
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

  const deckMesh = new THREE.Mesh(deckGeo, [grassMat, soilMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Earthy Floating Island Underside & Crossed Timber Trestle Trusses ----
  const cragGeo = new THREE.ConeGeometry(4.85, 2.5, 11, 3);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wobble = 0.88 + rand() * 0.22;
    cPos.setX(i, x * wobble * 1.12);
    cPos.setZ(i, z * wobble * 0.78);
    if (y > -1.0) cPos.setY(i, y + (rand() - 0.5) * 0.16);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, soilMat);
  cragCore.position.y = -1.92;
  root.add(cragCore);

  // Layered rocky chunks beneath soil lip
  const tint = new THREE.Color();
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2 + rand() * 0.35;
    const rx = 3.6 + (rand() - 0.5) * 0.85;
    const rz = 2.4 + (rand() - 0.5) * 0.65;
    const ry = -1.15 - rand() * 0.68;
    const sc = 0.88 + rand() * 0.55;
    tint.set(i % 2 === 0 ? '#8E7963' : '#735B45').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    batcher.add(rockGeo, rockMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 2, rand() * 2, rand() * 2, sc * 1.25, sc * 0.85, sc, {
      color: tint,
      castShadow: false,
      receiveShadow: false,
      name: 'MeadowUndersideRocks',
    });
  }

  // Heavy crossed wooden trestle support trusses under the front rim
  for (const tx of [-2.4, 0.2, 2.55]) {
    const tz = 3.12;
    batcher.add(plainBoxGeo, woodMat, tx - 0.58, -1.28, tz, 0.22, 0, -0.1, 0.18, 1.38, 0.18);
    batcher.add(plainBoxGeo, woodMat, tx + 0.58, -1.28, tz, 0.22, 0, 0.1, 0.18, 1.38, 0.18);
    batcher.add(plainBoxGeo, darkWoodMat, tx, -1.15, tz + 0.04, 0, 0, 0, 1.52, 0.16, 0.16);
    batcher.add(plainBoxGeo, darkWoodMat, tx, -1.35, tz + 0.04, 0, 0, 0.68, 1.25, 0.12, 0.12);
    batcher.add(plainBoxGeo, darkWoodMat, tx, -1.35, tz + 0.04, 0, 0, -0.68, 1.25, 0.12, 0.12);
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.0, 7.8),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.22,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.22;
  root.add(shadow);

  // ---- 3. Low-Profile Recessed Railway Track across Center (y <= 0.026 so puzzle_train never clips!) ----
  const tieCount = 24;
  for (let i = 0; i < tieCount; i++) {
    const tx = -4.25 + (i / (tieCount - 1)) * 8.5;
    batcher.add(plainBoxGeo, darkWoodMat, tx, 0.008, 0, 0, 0, 0, 0.14, 0.016, 0.88, {
      castShadow: false,
      receiveShadow: true,
      name: 'MeadowRailTies',
    });
  }
  for (const rz of [-0.3, 0.3]) {
    batcher.add(plainBoxGeo, steelMat, 0, 0.018, rz, 0, 0, 0, 8.9, 0.022, 0.06, {
      castShadow: false,
      receiveShadow: true,
      name: 'MeadowRails',
    });
  }

  // ---- 4. Left & Right Grassy Tunnel Hills + Heavy Timber Tunnel Portals ----
  for (const side of [-1, 1]) {
    const px = side * 4.42;
    const facing = side * -1; // mouth faces inward toward playable center
    // Heavy timber portal frame (left post, right post, lintel cap, recessed dark mouth)
    batcher.add(boxGeo, woodMat, px + facing * 0.08, 0.68, -0.58, 0, 0, 0, 0.26, 1.36, 0.26, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(boxGeo, woodMat, px + facing * 0.08, 0.68, 0.58, 0, 0, 0, 0.26, 1.36, 0.26, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(boxGeo, woodMat, px + facing * 0.08, 1.42, 0, 0, 0, 0, 0.34, 0.26, 1.56, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(plainBoxGeo, tunnelDarkMat, px - facing * 0.02, 0.64, 0, 0, 0, 0, 0.24, 1.24, 0.98);

    // Rock mound & grassy top wrapping behind each tunnel portal
    batcher.add(rockGeo, rockMat, px - facing * 0.36, 0.72, -0.15, 0.2, 0.4, 0.1, 1.05, 1.35, 1.65, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(rockGeo, rockMat, px - facing * 0.28, 0.38, 0.78, 0.4, 1.1, 0.2, 0.72, 0.75, 0.72);
    batcher.add(sharedSphereGeo, hillGrassMat, px - facing * 0.36, 1.32, -0.15, 0, 0, 0, 0.76, 0.34, 1.08, {
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ---- 5. Raised Scenic Back Hill Terrace (behind z = -2.25) ----
  const hillShape = createMeadowShape(3.95, 1.08, 0.72);
  const hillGeo = new THREE.ExtrudeGeometry(hillShape, {
    depth: 0.86,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  hillGeo.rotateX(Math.PI / 2);
  hillGeo.computeBoundingBox();
  if (hillGeo.boundingBox) hillGeo.translate(0, -hillGeo.boundingBox.min.y, 0);
  const hillMesh = new THREE.Mesh(hillGeo, [hillGrassMat, soilMat]);
  hillMesh.position.set(0.2, 0, -2.92);
  hillMesh.castShadow = true;
  hillMesh.receiveShadow = true;
  root.add(hillMesh);

  // Accent rocks along hill cliff face
  const cliffRocks: Array<[number, number, number, number]> = [
    [-2.55, 0.38, -2.02, 0.56],
    [-1.65, 0.42, -1.96, 0.48],
    [0.82, 0.4, -1.98, 0.52],
    [2.15, 0.36, -1.98, 0.58],
    [3.12, 0.34, -2.14, 0.46],
  ];
  for (const [rx, ry, rz, sc] of cliffRocks) {
    tint.set('#967F67').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    batcher.add(rockGeo, rockMat, rx, ry, rz, rand() * 1.4, rand() * 2, rand() * 0.5, sc * 1.15, sc * 0.85, sc, {
      color: tint,
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ---- 6. Hero Red Gambrel Barn + Hay Bales (hilltop left-center) ----
  const hillTopY = 0.96;
  const bx = -0.82;
  const bz = -2.95;

  batcher.add(boxGeo, barnRedMat, bx, hillTopY + 0.55, bz, 0, 0, 0, 1.38, 1.1, 1.06, {
    castShadow: true,
    receiveShadow: true,
    name: 'MeadowBarn',
  });
  // Pitched barn roof + cupola
  batcher.add(coneGeo, roofShingleMat, bx, hillTopY + 1.38, bz, 0, Math.PI / 4, 0, 1.18, 0.72, 1.18, {
    castShadow: true,
    receiveShadow: true,
  });
  batcher.add(boxGeo, barnRedMat, bx, hillTopY + 1.72, bz, 0, 0, 0, 0.34, 0.28, 0.34);
  batcher.add(coneGeo, roofShingleMat, bx, hillTopY + 1.96, bz, 0, Math.PI / 4, 0, 0.32, 0.22, 0.32);

  // Crisp white barn door frame + X braces + loft window
  batcher.add(plainBoxGeo, whiteTrimMat, bx, hillTopY + 0.36, bz + 0.54, 0, 0, 0, 0.62, 0.68, 0.05);
  batcher.add(plainBoxGeo, barnRedMat, bx, hillTopY + 0.36, bz + 0.555, 0, 0, 0, 0.52, 0.58, 0.04);
  batcher.add(plainBoxGeo, whiteTrimMat, bx, hillTopY + 0.36, bz + 0.57, 0, 0, 0.78, 0.66, 0.055, 0.04);
  batcher.add(plainBoxGeo, whiteTrimMat, bx, hillTopY + 0.36, bz + 0.57, 0, 0, -0.78, 0.66, 0.055, 0.04);
  batcher.add(plainBoxGeo, whiteTrimMat, bx, hillTopY + 0.86, bz + 0.54, 0, 0, 0, 0.28, 0.24, 0.05);
  // Hay bales beside barn
  batcher.add(boxGeo, hayMat, bx + 0.92, hillTopY + 0.14, bz + 0.24, 0, 0.2, 0, 0.36, 0.24, 0.26);
  batcher.add(boxGeo, hayMat, bx - 0.88, hillTopY + 0.12, bz + 0.32, 0, -0.3, 0, 0.34, 0.22, 0.24);

  // ---- 7. Country Windmill with Smoothly Spinning Sails (hilltop right-center) ----
  const wx = 1.48;
  const wz = -2.92;
  batcher.add(cylGeo, rockMat, wx, hillTopY + 0.22, wz, 0, 0, 0, 0.42, 0.44, 0.42, {
    castShadow: true,
    receiveShadow: true,
  });
  batcher.add(cylGeo, woodMat, wx, hillTopY + 0.92, wz, 0, 0, 0, 0.28, 1.12, 0.28, {
    castShadow: true,
    receiveShadow: true,
  });
  batcher.add(coneGeo, roofShingleMat, wx, hillTopY + 1.66, wz, 0, 0, 0, 0.38, 0.46, 0.38, {
    castShadow: true,
    receiveShadow: true,
  });
  batcher.add(plainBoxGeo, darkWoodMat, wx, hillTopY + 0.22, wz + 0.36, 0, 0, 0, 0.24, 0.36, 0.12);

  // Spinning 4-blade sail hub (single lightweight Group rotated by 1 float write/frame!)
  const windmillHub = new THREE.Group();
  windmillHub.position.set(wx, hillTopY + 1.38, wz + 0.34);
  const hubCap = new THREE.Mesh(cylGeo, darkWoodMat);
  hubCap.rotation.x = Math.PI / 2;
  hubCap.scale.set(0.11, 0.18, 0.11);
  windmillHub.add(hubCap);

  const sparGeo = new THREE.BoxGeometry(0.08, 1.05, 0.05);
  const clothGeo = new THREE.BoxGeometry(0.24, 0.84, 0.025);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    const spar = new THREE.Mesh(sparGeo, darkWoodMat);
    spar.position.y = 0.56;
    const sail = new THREE.Mesh(clothGeo, sailMat);
    sail.position.set(0.14, 0.64, 0.01);
    blade.add(spar, sail);
    windmillHub.add(blade);
  }
  root.add(windmillHub);

  // ---- 8. Wooden Ranch Fences along hilltop perimeter ----
  const addFenceSpan = (x0: number, z0: number, x1: number, z1: number, posts: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    for (let i = 0; i < posts; i++) {
      const t = posts === 1 ? 0.5 : i / (posts - 1);
      batcher.add(plainBoxGeo, woodMat, THREE.MathUtils.lerp(x0, x1, t), hillTopY + 0.2, THREE.MathUtils.lerp(z0, z1, t), 0, angle, 0, 0.09, 0.4, 0.09);
    }
    batcher.add(plainBoxGeo, woodMat, mx, hillTopY + 0.14, mz, 0, angle, 0, len, 0.06, 0.05);
    batcher.add(plainBoxGeo, woodMat, mx, hillTopY + 0.3, mz, 0, angle, 0, len, 0.06, 0.05);
  };
  addFenceSpan(-2.85, -2.35, -1.78, -2.35, 3);
  addFenceSpan(1.95, -2.25, 3.45, -2.25, 4);

  // ---- 9. Stylized Layered Pine Trees (ALL batched into 2 draw calls!) ----
  const addPineTree = (x: number, y: number, z: number, sc: number) => {
    batcher.add(cylGeo, darkWoodMat, x, y + 0.2 * sc, z, 0, 0, 0, 0.09 * sc, 0.42 * sc, 0.09 * sc, {
      castShadow: false,
      receiveShadow: true,
    });
    const tiers = [
      { ty: 0.56, r: 0.42, h: 0.62, c: '#3C8E42' },
      { ty: 0.92, r: 0.33, h: 0.54, c: '#4DA54D' },
      { ty: 1.24, r: 0.22, h: 0.46, c: '#65BA5C' },
    ];
    for (const tier of tiers) {
      batcher.add(coneGeo, pineMat, x, y + tier.ty * sc, z, 0, rand() * Math.PI, 0, tier.r * sc, tier.h * sc, tier.r * sc, {
        color: tier.c,
        castShadow: true,
        receiveShadow: true,
        name: 'MeadowPines',
      });
    }
  };
  // Hilltop pines framing barn & windmill
  addPineTree(-2.78, hillTopY, -3.15, 0.85);
  addPineTree(-1.82, hillTopY, -3.28, 1.0);
  addPineTree(0.28, hillTopY, -3.25, 0.9);
  addPineTree(2.45, hillTopY, -3.18, 0.95);
  addPineTree(3.25, hillTopY, -2.85, 0.78);
  // Lower side edge pines
  addPineTree(-4.25, 0, 1.48, 0.72);
  addPineTree(-3.45, 0, -1.92, 0.78);
  addPineTree(3.65, 0, -1.58, 0.86);
  addPineTree(4.12, 0, -0.95, 0.68);

  // ---- 10. Bright Meadow Wildflowers (1 batched draw call!) ----
  const flowerColors = ['#F25C4D', '#F7CB46', '#F8F4EA', '#F58A42'];
  const flowerClusters: Array<[number, number, number]> = [
    [-3.85, 0, 1.88],
    [-3.42, 0, 2.15],
    [-3.12, 0, -1.52],
    [2.85, 0, 2.25],
    [3.35, 0, 1.98],
    [2.42, hillTopY, -2.42],
    [-2.25, hillTopY, -2.48],
  ];
  for (const [fx, fy, fz] of flowerClusters) {
    for (let i = 0; i < 4; i++) {
      const ox = (rand() - 0.5) * 0.62;
      const oz = (rand() - 0.5) * 0.5;
      batcher.add(sharedSphereGeo, flowerMat, fx + ox, fy + 0.08, fz + oz, 0, 0, 0, 0.085, 0.06, 0.085, {
        color: flowerColors[(i + Math.floor(rand() * 4)) % flowerColors.length],
        castShadow: false,
        receiveShadow: false,
        name: 'MeadowWildflowers',
      });
    }
  }

  batcher.flush(root);

  // ---- 11. Fluffy Sunny White-Cream Cloud Sea (2 draw calls in 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'MeadowCloudSea';
  root.add(cloudLayer);

  const cloudWhiteMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    emissive: '#DCECF7',
    emissiveIntensity: 0.14,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudWhiteMat.userData.__skipAtmo = true;
  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#F3EEE4',
    emissive: '#D8CFC2',
    emissiveIntensity: 0.1,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudCreamMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudPositions: Array<[number, number, number, number]> = [
    [-6.6, -2.8, -3.8, 1.5],
    [-5.0, -3.6, 1.2, 1.35],
    [-2.8, -4.1, -5.8, 1.72],
    [2.8, -4.0, -5.2, 1.65],
    [6.1, -2.9, -3.4, 1.58],
    [5.2, -3.55, 1.2, 1.32],
    [0.0, -4.45, -2.4, 1.85],
  ];
  for (const [cx, cy, cz, sc] of cloudPositions) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.55) * sc;
      const angle = (i / 5) * Math.PI * 2 + rand() * 0.6;
      const dist = i === 0 ? 0 : (0.55 + rand() * 0.55) * sc;
      cloudBatcher.add(
        sharedSphereGeo,
        i % 2 === 0 ? cloudWhiteMat : cloudCreamMat,
        cx + Math.cos(angle) * dist,
        cy + (rand() - 0.5) * 0.28 * sc + (i === 0 ? 0.16 * sc : 0),
        cz + Math.sin(angle) * dist * 0.72,
        0,
        0,
        0,
        r * 1.25,
        r * 0.78,
        r * 1.05,
        { castShadow: false, receiveShadow: false, name: 'MeadowClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 12. Ultra-Lean Ambient Animation (spinning windmill + gentle cloud drift) ----
  ctx.updaters.push((dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    windmillHub.rotation.z -= dt * 0.68;
    cloudLayer.position.y = Math.sin(elapsed * 0.35) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.18) * 0.12;
  });
}
