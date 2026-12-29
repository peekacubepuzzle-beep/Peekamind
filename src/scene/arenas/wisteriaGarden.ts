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
 * Bright, dreamy pastel-spring sky preset tuned to match the Wisteria Garden
 * concept art: airy cerulean zenith softening into warm sunlit cream clouds.
 */
export const GARDEN_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.2, 8.6, 5.8).normalize(),
  rayleighCoeff: new THREE.Vector3(0.18, 0.5, 0.94),
  mieCoeff: 0.0085,
  mieDirectionalG: 0.78,
  atmosphereDensity: 0.9,
  aerialScale: 0.36,
  cloudCoverage: 0.48,
  cloudShadowStrength: 0.08,
  cloudWindSpeed: 0.74,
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

/** Organic rounded meadow garden island footprint (wide unobstructed center). */
function createGardenShape(halfW: number, halfD: number, radius: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = Math.min(radius, halfW * 0.48, halfD * 0.48);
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
 * Generates (and caches across level swaps) the sunlit spring-green lawn PBR
 * texture set with a winding diagonal sandstone stepping-stone path leading
 * softly toward the back-right koi pond.
 */
function getGardenFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `garden:floor:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(661945);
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

    // Bright sunlit pastel-spring lawn gradient
    const g = c.createRadialGradient(vw * 0.45, vh * 0.46, 50, vw * 0.5, vh * 0.5, vw * 0.62);
    g.addColorStop(0, '#B8DF78');
    g.addColorStop(0.58, '#9BCD62');
    g.addColorStop(1, '#7CAD4D');
    c.fillStyle = g;
    c.fillRect(0, 0, vw, vh);

    b.fillStyle = '#888888';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#E8E8E8';
    r.fillRect(0, 0, vw, vh);

    // Painterly soft sunlit meadow mottling
    for (let i = 0; i < 65; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      const rad = 28 + rand() * 58;
      const pg = c.createRadialGradient(px, py, 2, px, py, rad);
      pg.addColorStop(0, i % 2 === 0 ? 'rgba(218, 242, 152, 0.28)' : 'rgba(104, 152, 62, 0.16)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(px, py, rad, 0, Math.PI * 2);
      c.fill();
    }

    // Winding cream stepping-stone path curving from front-left toward back-right koi pond
    const stones: Array<[number, number, number, number, number]> = [
      [340, 560, 42, 26, -0.35],
      [405, 515, 38, 24, -0.25],
      [462, 468, 44, 28, -0.18],
      [518, 422, 36, 23, -0.22],
      [568, 376, 40, 26, -0.15],
      [612, 330, 34, 22, -0.1],
      [642, 285, 38, 24, 0.12],
      [655, 242, 30, 20, 0.2],
    ];
    for (const [sx, sy, rw, rh, rot] of stones) {
      c.save();
      c.translate(sx, sy);
      c.rotate(rot);
      c.fillStyle = '#B8A889';
      c.beginPath();
      c.ellipse(0, 4, rw, rh, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#EDE2CA';
      c.beginPath();
      c.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(130, 114, 86, 0.35)';
      c.lineWidth = 2;
      c.stroke();
      c.restore();

      b.save();
      b.translate(sx, sy);
      b.rotate(rot);
      b.fillStyle = '#C8C8C8';
      b.beginPath();
      b.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
      b.fill();
      b.restore();
    }

    // Soft grass blades & clover specks
    const specks = Math.round(1200 * scale);
    for (let i = 0; i < specks; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      c.fillStyle = i % 2 === 0 ? 'rgba(232,250,180,0.22)' : 'rgba(88,136,52,0.16)';
      c.fillRect(px, py, 2, 5);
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

/** Generates (and caches) a warm earthy soil cliff texture for the floating island underside. */
function getGardenSoilTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`garden:soil:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#AD7A52');
    g.addColorStop(0.5, '#8F5F3D');
    g.addColorStop(1, '#6C472D');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    const rand = mulberry32(33182);
    for (let i = 0; i < 62; i++) {
      const y = rand() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(220,178,136,0.16)' : 'rgba(56,36,22,0.18)';
      ctx.fillRect(0, y, 256, 4 + rand() * 8);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/**
 * Builds the Wisteria Garden (Taman Bunga Wisteria) 3D floating arena:
 * - Organic flat spring-green lawn island at exact y = 0 with stepping-stone path
 * - Curved honey-wood pergola trellis draped in pastel lavender & pink wisteria blossoms
 * - Back-right mossy koi pond with lily pads & two gently swimming coral-white koi fish
 * - White wooden picket fences, low front sandstone coping, colorful tulip beds,
 *   side garden benches with potted plants, underside wooden lattices & trailing vines
 * - Three softly fluttering pastel butterflies
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildWisteriaGarden(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'WisteriaGardenArena';
  ctx.group.add(root);

  const rand = mulberry32(20261488);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const floorTex = getGardenFloorTextures(maxAniso);
  const soilTex = getGardenSoilTexture(maxAniso);

  const lawnMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.03,
    roughnessMap: floorTex.roughnessMap,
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

  const whiteFenceMat = new THREE.MeshStandardMaterial({
    color: '#F4EFE4',
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#A97349',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: '#C5704A',
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const blossomMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.66,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const pondMat = new THREE.MeshStandardMaterial({
    color: '#5CC6D2',
    roughness: 0.16,
    metalness: 0.12,
    envMapIntensity: 0.72,
  });

  const koiMat = new THREE.MeshStandardMaterial({
    color: '#F26B48',
    roughness: 0.45,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });

  // Shared unit geometries batched cleanly
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const rockGeo = new THREE.DodecahedronGeometry(0.64, 0);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 9, 7);

  // ---- 1. Flat Organic Spring-Green Lawn Island (exact top surface y = 0) ----
  const deckW = 5.05;
  const deckD = 3.55;
  const deckShape = createGardenShape(deckW, deckD, 1.58);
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

  const deckMesh = new THREE.Mesh(deckGeo, [lawnMat, soilMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // ---- 2. Earthy Floating Island Underside, Mossy Rocks, Wood Lattices & Trailing Vines ----
  const cragGeo = new THREE.ConeGeometry(4.65, 2.35, 10, 3);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wob = 0.9 + rand() * 0.2;
    cPos.setX(i, x * wob * 1.1);
    cPos.setZ(i, z * wob * 0.76);
    if (y > -0.95) cPos.setY(i, y + (rand() - 0.5) * 0.14);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, soilMat);
  cragCore.position.y = -1.94;
  root.add(cragCore);

  const tint = new THREE.Color();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.15;
    const rx = 3.75 + (rand() - 0.5) * 0.55;
    const rz = 2.48 + (rand() - 0.5) * 0.42;
    const ry = -1.1 - rand() * 0.52;
    tint.set(i % 2 === 0 ? '#9B8A72' : '#7D6D58').offsetHSL(0, 0, (rand() - 0.5) * 0.06);
    batcher.add(rockGeo, stoneMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 1.5, rand() * 2, rand() * 1.1, 1.05 + rand() * 0.35, 0.7 + rand() * 0.25, 0.85 + rand() * 0.25, {
      color: tint,
      castShadow: false,
      receiveShadow: false,
      name: 'GardenUndersideRocks',
    });
  }

  // Wooden lattice support frames peeking underneath front rim
  for (const lx of [-2.45, 2.45]) {
    batcher.add(plainBoxGeo, woodMat, lx - 0.36, -1.22, 3.05, 0.16, 0, 0, 0.1, 1.05, 0.1);
    batcher.add(plainBoxGeo, woodMat, lx + 0.36, -1.22, 3.05, 0.16, 0, 0, 0.1, 1.05, 0.1);
    batcher.add(plainBoxGeo, woodMat, lx, -1.06, 3.08, 0.16, 0, 0, 0.92, 0.09, 0.09);
    batcher.add(plainBoxGeo, woodMat, lx, -1.36, 3.08, 0.16, 0, 0, 0.92, 0.09, 0.09);
  }

  // Trailing green ivy vines draping along the front rim
  for (const [vx, vz] of [[-3.15, 2.75], [-1.5, 3.45], [0.25, 3.55], [1.9, 3.38], [3.35, 2.65]]) {
    for (let s = 0; s < 4; s++) {
      tint.set(s % 2 === 0 ? '#6EA048' : '#85B856');
      batcher.add(sharedSphereGeo, foliageMat, vx + Math.sin(s * 1.1) * 0.18, -0.78 - s * 0.22, vz + 0.06, 0, 0, 0, 0.12 - s * 0.015, 0.1, 0.09, {
        color: tint,
        castShadow: false,
        receiveShadow: false,
      });
    }
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.0, 8.0),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.22,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.12;
  root.add(shadow);

  // ---- 3. White Wooden Picket Fence & Low Pale Sandstone Front Coping ----
  const addPicketFence = (x0: number, z0: number, x1: number, z1: number, pickets: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;
    for (let i = 0; i < pickets; i++) {
      const t = pickets === 1 ? 0.5 : i / (pickets - 1);
      batcher.add(plainBoxGeo, whiteFenceMat, THREE.MathUtils.lerp(x0, x1, t), 0.3, THREE.MathUtils.lerp(z0, z1, t), 0, angle, 0, 0.1, 0.58, 0.06, {
        castShadow: true,
        receiveShadow: true,
      });
    }
    batcher.add(plainBoxGeo, whiteFenceMat, mx, 0.18, mz, 0, angle, 0, len, 0.06, 0.05);
    batcher.add(plainBoxGeo, whiteFenceMat, mx, 0.42, mz, 0, angle, 0, len, 0.06, 0.05);
  };
  addPicketFence(-4.72, 1.35, -4.72, -1.55, 11);
  addPicketFence(4.72, 1.35, 4.72, -1.55, 11);
  addPicketFence(-3.65, -2.95, -2.15, -3.15, 6);
  addPicketFence(2.15, -3.15, 3.65, -2.95, 6);
  addPicketFence(-1.15, -3.35, 1.15, -3.35, 8);

  // Low rounded sandstone coping stones along front curved rim (keeps puzzles 100% clear)
  const frontStones = 13;
  for (let i = 0; i < frontStones; i++) {
    const t = i / (frontStones - 1);
    const sx = THREE.MathUtils.lerp(-3.15, 3.15, t);
    const sz = 3.22 + Math.sin(t * Math.PI) * 0.24;
    batcher.add(boxGeo, stoneMat, sx, 0.1, sz, 0, 0, 0, 0.46, 0.2, 0.3, {
      color: i % 2 === 0 ? '#E4D8C2' : '#D9CCB4',
      castShadow: false,
      receiveShadow: true,
    });
  }

  // ---- 4. Curved Back Honey-Wood Pergola Trellis Covered in Wisteria & Roses ----
  const postAngles = [Math.PI * 0.88, Math.PI * 0.62, Math.PI * 0.38, Math.PI * 0.12];
  const pergolaR = 2.68;
  const pergolaCenterZ = -1.62;
  for (const ang of postAngles) {
    const px = Math.cos(ang) * pergolaR;
    const pz = pergolaCenterZ - Math.sin(ang) * 1.48;
    batcher.add(boxGeo, woodMat, px, 1.04, pz, 0, 0, 0, 0.18, 2.08, 0.18, {
      castShadow: true,
      receiveShadow: true,
      name: 'GardenPergola',
    });
  }

  // Curved overhead pergola rafters & hanging lavender/pink wisteria blossom clusters
  const rafterCount = 13;
  const wisteriaColors = ['#C59AE0', '#D9A7DF', '#F0ABC6', '#B38FD6'];
  for (let i = 0; i < rafterCount; i++) {
    const t = i / (rafterCount - 1);
    const ang = THREE.MathUtils.lerp(Math.PI * 0.92, Math.PI * 0.08, t);
    const rx = Math.cos(ang) * pergolaR;
    const rz = pergolaCenterZ - Math.sin(ang) * 1.48;
    const ry = 2.12 + Math.sin(t * Math.PI) * 0.22;
    batcher.add(plainBoxGeo, woodMat, rx, ry, rz, 0, ang - Math.PI / 2, 0, 0.72, 0.11, 0.12, { castShadow: true });

    // Overhead pastel leaf tufts + cascading wisteria chains
    tint.set(i % 2 === 0 ? '#78AB54' : '#8DBD62');
    batcher.add(sharedSphereGeo, foliageMat, rx, ry + 0.14, rz, 0, 0, 0, 0.34, 0.18, 0.3, {
      color: tint,
      castShadow: false,
      receiveShadow: false,
    });
    if (i % 2 === 1) {
      const col = wisteriaColors[i % wisteriaColors.length];
      for (let d = 0; d < 3; d++) {
        batcher.add(sharedSphereGeo, blossomMat, rx + (rand() - 0.5) * 0.22, ry - 0.16 - d * 0.18, rz + 0.18, 0, 0, 0, 0.14 - d * 0.025, 0.15, 0.12, {
          color: col,
          castShadow: false,
          receiveShadow: false,
          name: 'GardenWisteria',
        });
      }
    }
  }

  // ---- 5. Back-Right Mossy Koi Pond, Lily Pads & Swimming Koi Fish ----
  const pondX = 0.88;
  const pondZ = -2.42;
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(1.18, 22), pondMat);
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.scale.set(1.15, 0.68, 1);
  pondWater.position.set(pondX, 0.022, pondZ);
  pondWater.receiveShadow = true;
  root.add(pondWater);

  // Mossy boulders framing the pond & pergola back arch
  const boulderSpots: Array<[number, number, number]> = [
    [-0.25, -2.55, 0.42],
    [-0.65, -2.85, 0.58],
    [1.82, -2.82, 0.56],
    [2.12, -2.45, 0.38],
    [0.05, -2.02, 0.2],
    [1.62, -2.04, 0.22],
    [0.85, -3.02, 0.32],
  ];
  for (const [bx, bz, sc] of boulderSpots) {
    batcher.add(rockGeo, stoneMat, bx, sc * 0.42, bz, rand() * 0.8, rand() * 2, rand() * 0.5, sc * 1.15, sc * 0.9, sc, {
      color: '#958C7B',
      castShadow: true,
      receiveShadow: true,
    });
    if (sc > 0.4) {
      batcher.add(sharedSphereGeo, foliageMat, bx, sc * 0.78, bz, 0, 0, 0, sc * 0.68, sc * 0.24, sc * 0.62, {
        color: '#82B054',
      });
    }
  }

  // Green floating lily pads
  for (const [lx, lz, sc] of [[0.42, -2.32, 0.22], [1.32, -2.54, 0.24], [0.95, -2.18, 0.16]]) {
    batcher.add(cylGeo, foliageMat, lx, 0.036, lz, 0, 0, 0, sc, 0.025, sc, {
      color: '#7CB34E',
      castShadow: false,
      receiveShadow: true,
    });
  }

  // Two tiny swimming coral-orange koi fish gliding smoothly in an oval inside the pond
  const koiList: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < 2; i++) {
    const koi = new THREE.Mesh(sharedSphereGeo, koiMat);
    koi.scale.set(0.14, 0.045, 0.06);
    koi.position.set(pondX, 0.04, pondZ);
    root.add(koi);
    koiList.push({ mesh: koi, phase: i * Math.PI });
  }

  // ---- 6. Colorful Tulip Flower Beds & Side Garden Benches with Potted Plants ----
  const tulipColors = ['#EC7AA0', '#F4D258', '#E56958', '#F29AB8'];
  for (const bedX of [-2.85, 2.85]) {
    batcher.add(boxGeo, stoneMat, bedX, 0.09, -2.35, 0, 0, 0, 1.48, 0.18, 0.78, {
      color: '#DDD0B8',
      castShadow: false,
      receiveShadow: true,
    });
    for (let i = 0; i < 8; i++) {
      const tx = bedX - 0.56 + (i % 4) * 0.37;
      const tz = -2.48 + Math.floor(i / 4) * 0.28;
      batcher.add(cylGeo, foliageMat, tx, 0.28, tz, 0, 0, 0, 0.025, 0.26, 0.025, { color: '#5A9642' });
      batcher.add(sharedSphereGeo, blossomMat, tx, 0.44, tz, 0, 0, 0, 0.095, 0.12, 0.095, {
        color: tulipColors[(i + (bedX > 0 ? 1 : 0)) % tulipColors.length],
        castShadow: false,
        receiveShadow: false,
        name: 'GardenTulips',
      });
    }
  }

  // Side wooden benches & terracotta potted plants
  const addBench = (bx: number, bz: number, rotY: number) => {
    batcher.addInRotatedFrame(plainBoxGeo, woodMat, bx, 0, bz, rotY, 0, 0.26, 0, 0, 0, 0, 0.96, 0.08, 0.36, { castShadow: true, receiveShadow: true });
    batcher.addInRotatedFrame(plainBoxGeo, woodMat, bx, 0, bz, rotY, 0, 0.48, -0.15, -0.14, 0, 0, 0.96, 0.24, 0.07, { castShadow: true });
    batcher.addInRotatedFrame(plainBoxGeo, woodMat, bx, 0, bz, rotY, -0.36, 0.13, 0, 0, 0, 0, 0.08, 0.26, 0.3);
    batcher.addInRotatedFrame(plainBoxGeo, woodMat, bx, 0, bz, rotY, 0.36, 0.13, 0, 0, 0, 0, 0.08, 0.26, 0.3);
  };
  addBench(-4.15, -0.35, Math.PI / 2);
  addBench(4.15, -0.35, -Math.PI / 2);

  for (const [px, pz] of [[-4.12, 0.42], [4.12, 0.42]]) {
    batcher.add(cylGeo, terracottaMat, px, 0.16, pz, 0, 0, 0, 0.18, 0.32, 0.18, { castShadow: true });
    batcher.add(sharedSphereGeo, foliageMat, px, 0.42, pz, 0, 0, 0, 0.24, 0.18, 0.24, { color: '#6AA64A' });
  }

  batcher.flush(root);

  // ---- 7. Three Gently Fluttering Pastel Butterflies ----
  const wingGeo = new THREE.PlaneGeometry(0.16, 0.11);
  const butterflySpecs: Array<{ ox: number; oy: number; oz: number; col: string; phase: number }> = [
    { ox: -3.25, oy: 1.05, oz: -1.95, col: '#F29AB8', phase: 0 },
    { ox: 3.15, oy: 1.18, oz: -1.85, col: '#F6DA68', phase: 2.1 },
    { ox: 2.45, oy: 0.92, oz: -1.25, col: '#7AC4E8', phase: 4.2 },
  ];
  const butterflies: Array<{ group: THREE.Group; lw: THREE.Mesh; rw: THREE.Mesh; spec: typeof butterflySpecs[0] }> = [];
  for (const spec of butterflySpecs) {
    const bg = new THREE.Group();
    const wMat = new THREE.MeshBasicMaterial({ color: spec.col, side: THREE.DoubleSide });
    wMat.userData.__skipAtmo = true;
    const lw = new THREE.Mesh(wingGeo, wMat);
    lw.position.x = -0.07;
    const rw = new THREE.Mesh(wingGeo, wMat);
    rw.position.x = 0.07;
    bg.add(lw, rw);
    bg.position.set(spec.ox, spec.oy, spec.oz);
    root.add(bg);
    butterflies.push({ group: bg, lw, rw, spec });
  }

  // ---- 8. Soft Sunlit Cream Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'GardenCloudSea';
  root.add(cloudLayer);

  const cloudWhiteMat = new THREE.MeshStandardMaterial({
    color: '#FFFBF2',
    emissive: '#F2E4CE',
    emissiveIntensity: 0.14,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudWhiteMat.userData.__skipAtmo = true;
  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#F5E8D6',
    emissive: '#E0CBB2',
    emissiveIntensity: 0.12,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudCreamMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.5, -2.6, -3.5, 1.5],
    [-4.9, -3.45, 1.6, 1.35],
    [-2.5, -3.85, -5.6, 1.7],
    [2.6, -3.75, -5.2, 1.65],
    [6.1, -2.7, -3.4, 1.55],
    [5.0, -3.35, 1.6, 1.32],
    [0.0, -4.1, -2.6, 1.84],
  ];
  for (const [cx, cy, cz, sc] of cloudClusters) {
    for (let i = 0; i < 5; i++) {
      const r = (0.65 + rand() * 0.5) * sc;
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
        { castShadow: false, receiveShadow: false, name: 'GardenClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 9. Ultra-Lean Ambient Animation (koi oval swim, butterfly flutter & cloud drift) ----
  ctx.updaters.push((_dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    for (let i = 0; i < koiList.length; i++) {
      const k = koiList[i];
      const a = elapsed * 0.68 + k.phase;
      const rx = 0.58;
      const rz = 0.34;
      k.mesh.position.set(pondX + Math.cos(a) * rx, 0.04, pondZ + Math.sin(a) * rz);
      k.mesh.rotation.y = -Math.atan2(Math.cos(a) * rz, -Math.sin(a) * rx);
    }

    for (let i = 0; i < butterflies.length; i++) {
      const b = butterflies[i];
      const t = elapsed * 1.15 + b.spec.phase;
      const flap = Math.sin(elapsed * 14 + b.spec.phase) * 0.68;
      b.lw.rotation.y = flap;
      b.rw.rotation.y = -flap;
      b.group.position.set(
        b.spec.ox + Math.sin(t * 0.75) * 0.36,
        b.spec.oy + Math.sin(t * 1.4) * 0.14,
        b.spec.oz + Math.cos(t * 0.6) * 0.24,
      );
      b.group.rotation.y = Math.cos(t * 0.75) * 0.45;
    }

    cloudLayer.position.y = Math.sin(elapsed * 0.34) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.17) * 0.12;
  });
}
