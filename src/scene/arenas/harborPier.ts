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
 * Bright, breezy sunlit coastal sky preset tuned to match the Harbor Pier
 * concept art: crisp turquoise zenith softening into warm peach-white clouds.
 */
export const HARBOR_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.2, 8.8, 6.2).normalize(),
  rayleighCoeff: new THREE.Vector3(0.18, 0.52, 0.94),
  mieCoeff: 0.0075,
  mieDirectionalG: 0.78,
  atmosphereDensity: 0.92,
  aerialScale: 0.4,
  cloudCoverage: 0.48,
  cloudShadowStrength: 0.09,
  cloudWindSpeed: 0.8,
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

/** Chamfered hexagonal main pier footprint (flat, wide play center). */
function createHexPierShape(halfW: number, halfD: number, cutX: number, cutZ: number): THREE.Shape {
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
 * Generates (and caches across level swaps) the warm honey-oak planked pier
 * deck PBR texture set with crisp board seams and subtle nail details.
 */
function getDeckPlankTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `harbor:deck:${w}x${h}`;

  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(77319);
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

    c.fillStyle = '#7C502E';
    c.fillRect(0, 0, vw, vh);
    b.fillStyle = '#505050';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#E0E0E0';
    r.fillRect(0, 0, vw, vh);

    // Horizontal honey-oak wooden planks with varied warmth & joints
    const plankH = 64;
    for (let y = 0; y < vh; y += plankH) {
      const row = Math.floor(y / plankH);
      let x = -((row * 173) % 240);
      while (x < vw) {
        const pw = 250 + Math.round(rand() * 210);
        const lum = 0.9 + rand() * 0.16;
        const cr = Math.min(255, Math.round(202 * lum));
        const cg = Math.min(255, Math.round(148 * lum));
        const cb = Math.min(255, Math.round(98 * lum));
        c.fillStyle = `rgb(${cr},${cg},${cb})`;
        c.fillRect(x + 2, y + 3, pw - 4, plankH - 6);

        // Soft wood grain streaks
        for (let s = 0; s < 5; s++) {
          const gy = y + 9 + rand() * (plankH - 18);
          c.fillStyle = s % 2 === 0 ? 'rgba(255,228,186,0.14)' : 'rgba(98,58,28,0.13)';
          c.fillRect(x + 4, gy, pw - 8, 2 + rand() * 2);
        }

        // Top highlight edge
        c.fillStyle = 'rgba(255,232,192,0.28)';
        c.fillRect(x + 3, y + 3, pw - 6, 3);

        // Nail heads at plank ends
        c.fillStyle = 'rgba(72,44,24,0.65)';
        for (const nx of [x + 14, x + pw - 16]) {
          if (nx > 4 && nx < vw - 4) {
            c.beginPath();
            c.arc(nx, y + 16, 3, 0, Math.PI * 2);
            c.arc(nx, y + plankH - 16, 3, 0, Math.PI * 2);
            c.fill();
          }
        }

        const bv = Math.round(170 + rand() * 38);
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.fillRect(x + 2, y + 3, pw - 4, plankH - 6);

        const rv = Math.round(188 + rand() * 36);
        r.fillStyle = `rgb(${rv},${rv},${rv})`;
        r.fillRect(x + 2, y + 3, pw - 4, plankH - 6);

        x += pw;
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

/** Generates (and caches) a repeating turquoise ripple & caustic water surface texture. */
function getWaterRippleTexture(maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`harbor:water:${size}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    ctx.fillStyle = '#48BAC9';
    ctx.fillRect(0, 0, 256, 256);

    const rand = mulberry32(99021);
    for (let i = 0; i < 42; i++) {
      const cx = rand() * 256;
      const cy = rand() * 256;
      const r = 14 + rand() * 34;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(202, 248, 252, 0.36)' : 'rgba(28, 126, 152, 0.24)');
      g.addColorStop(1, 'rgba(72, 186, 201, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft bright caustic arcs
    ctx.strokeStyle = 'rgba(232, 252, 255, 0.32)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 20; i++) {
      const sx = rand() * 256;
      const sy = rand() * 256;
      ctx.beginPath();
      ctx.arc(sx, sy, 10 + rand() * 18, 0, Math.PI * 0.85);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Generates (and caches) a crisp red-and-cream striped lifebuoy ring texture. */
function getLifebuoyTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('harbor:buoy:128', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#D9533F' : '#F4EBDC';
      ctx.fillRect(i * 16, 0, 16, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Generates (and caches) a warm coral-and-cream striped sailboat sail texture. */
function getSailStripeTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('harbor:sail:128', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#F7EFE0' : '#E37A68';
      ctx.fillRect(0, i * 16, 128, 16);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Generates (and caches) a soft radial amber glow sprite texture for lanterns. */
function getLanternHaloTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('harbor:halo:64', () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 240, 184, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 198, 96, 0.45)');
    g.addColorStop(1, 'rgba(255, 168, 64, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/**
 * Builds the Harbor Pier (Dermaga Mercusuar) 3D floating arena:
 * - Wide flat hexagonal honey-oak wooden pier deck at exact y = 0 (clear for all 10 puzzles)
 * - Crystal-clear turquoise cutaway water block over a sandy seabed with corals & pebbles
 * - Back-right red-and-cream striped lighthouse with softly rotating warm light beam halo,
 *   cargo crates, wooden barrel & coiled rope
 * - Back-left pier deck with X-brace railing, warm post lanterns & lifebuoy rings
 * - Back-center jetty & gently bobbing coral-striped sailboat in the turquoise cove
 * - Built strictly with `ArenaBatcher` + `getOrCreateArenaTexture` for zero leaks & low draw calls.
 */
export function buildHarborPier(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'HarborPierArena';
  ctx.group.add(root);

  const rand = mulberry32(20261207);
  const batcher = new ArenaBatcher();

  // ---- Shared Cached Textures & Materials ----
  const deckTex = getDeckPlankTextures(maxAniso);
  const waterTex = getWaterRippleTexture(maxAniso);
  const buoyTex = getLifebuoyTexture();
  const sailTex = getSailStripeTexture();
  const haloTex = getLanternHaloTexture();

  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex.map,
    bumpMap: deckTex.bumpMap,
    bumpScale: 0.032,
    roughnessMap: deckTex.roughnessMap,
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#A77246',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#734B2E',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: '#C8A776',
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const sandMat = new THREE.MeshStandardMaterial({
    color: '#D8BD93',
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: '#5ED2DF',
    transparent: true,
    opacity: 0.62,
    roughness: 0.16,
    metalness: 0.08,
    depthWrite: false,
    envMapIntensity: 0.65,
  });

  const foamMat = new THREE.MeshStandardMaterial({
    color: '#E9FBFC',
    transparent: true,
    opacity: 0.58,
    roughness: 0.8,
    metalness: 0.0,
    depthWrite: false,
  });

  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#9BA0A2',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const buoyMat = new THREE.MeshStandardMaterial({
    map: buoyTex,
    roughness: 0.58,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const coralMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#FFE8AA',
    emissive: '#FFBA49',
    emissiveIntensity: 1.48,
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
  const boxGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.07);
  const plainBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  const buoyGeo = new THREE.TorusGeometry(0.28, 0.085, 8, 16);
  const ringGeo = new THREE.TorusGeometry(0.24, 0.04, 6, 12);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 9, 7);

  // ---- 1. Flat Hexagonal Main Wooden Pier Deck (exact top surface y = 0) ----
  const deckShape = createHexPierShape(4.85, 3.2, 1.45, 1.15);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.computeBoundingBox();
  if (deckGeo.boundingBox) deckGeo.translate(0, -deckGeo.boundingBox.max.y, 0);

  const dPos = deckGeo.attributes.position as THREE.BufferAttribute;
  const dUv = deckGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < dPos.count; i++) {
    dUv.setXY(i, (dPos.getX(i) + 4.9) / 9.8, 1 - (dPos.getZ(i) + 3.25) / 6.5);
  }
  dUv.needsUpdate = true;
  deckGeo.computeVertexNormals();

  const deckMesh = new THREE.Mesh(deckGeo, [deckMat, darkWoodMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // Braided hemp rope border framing the flat front playable edge
  const addRopeSeg = (x0: number, z0: number, x1: number, z1: number, y = 0.03) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const angle = -Math.atan2(z1 - z0, x1 - x0);
    batcher.add(plainBoxGeo, ropeMat, (x0 + x1) * 0.5, y, (z0 + z1) * 0.5, 0, angle, 0, len, 0.07, 0.07);
  };
  addRopeSeg(-3.2, 2.95, 3.2, 2.95);
  addRopeSeg(-3.2, 2.95, -4.55, 1.85);
  addRopeSeg(3.2, 2.95, 4.55, 1.85);
  addRopeSeg(-4.55, 1.85, -4.55, -1.75);
  addRopeSeg(4.55, 1.85, 4.55, -1.75);

  // ---- 2. Back Pier Wings (Left Observation Deck, Right Lighthouse Deck, Center Jetty) ----
  // Left wing
  batcher.add(boxGeo, woodMat, -3.35, -0.14, -2.55, 0, 0, 0, 2.75, 0.28, 1.95, {
    castShadow: true,
    receiveShadow: true,
  });
  // Right wing
  batcher.add(boxGeo, woodMat, 3.35, -0.14, -2.55, 0, 0, 0, 2.85, 0.28, 2.15, {
    castShadow: true,
    receiveShadow: true,
  });
  // Back center short jetty extending over the turquoise cove
  batcher.add(boxGeo, woodMat, 0.42, -0.22, -3.65, 0, 0, 0, 1.28, 0.2, 1.15, {
    castShadow: true,
    receiveShadow: true,
  });
  for (const jx of [-0.12, 0.96]) {
    batcher.add(cylGeo, darkWoodMat, jx, -0.62, -4.18, 0, 0, 0, 0.14, 1.48, 0.14, { castShadow: true });
    batcher.add(cylGeo, darkWoodMat, jx, -0.62, -3.22, 0, 0, 0, 0.14, 1.48, 0.14);
  }

  // ---- 3. Translucent Cutaway Ocean Block & Sandy Seabed Base ----
  const seabedMesh = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.36, 8.6),
    [darkWoodMat, darkWoodMat, sandMat, darkWoodMat, darkWoodMat, darkWoodMat],
  );
  seabedMesh.position.set(0, -1.96, -0.35);
  seabedMesh.receiveShadow = true;
  root.add(seabedMesh);

  const waterMesh = new THREE.Mesh(new THREE.BoxGeometry(10.52, 1.1, 8.52), waterMat);
  waterMesh.position.set(0, -1.23, -0.35);
  waterMesh.renderOrder = 2;
  root.add(waterMesh);

  // Subtle floating contact shadow underneath the ocean tray
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.4, 9.2),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.22,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -2.95, -0.35);
  root.add(shadow);

  // ---- 4. Sturdy Wooden Pier Pilings + Water-line Foam Rings + Lifebuoys ----
  const pilings: Array<[number, number, boolean]> = [
    [-3.15, 2.85, true],
    [-1.1, 3.02, false],
    [1.1, 3.02, false],
    [3.15, 2.85, true],
    [-4.35, 1.65, true],
    [-4.35, -0.15, false],
    [-4.35, -1.85, false],
    [-4.55, -3.3, false],
    [-2.25, -3.3, false],
    [2.25, -3.3, false],
    [4.55, -3.3, false],
    [4.35, -1.85, false],
    [4.35, -0.15, false],
    [4.35, 1.65, true],
  ];
  for (const [px, pz, withBollardTop] of pilings) {
    const topY = withBollardTop ? 0.92 : 0.22;
    const h = topY + 1.82;
    batcher.add(cylGeo, darkWoodMat, px, topY - h * 0.5, pz, 0, 0, 0, 0.16, h, 0.16, {
      castShadow: true,
      receiveShadow: true,
    });
    // Crisp foam ring right on the water surface (y = -0.66)
    batcher.add(ringGeo, foamMat, px, -0.66, pz, Math.PI / 2, 0, 0, 1.15, 1.15, 1);
    if (withBollardTop) {
      batcher.add(ringGeo, ropeMat, px, 0.62, pz, Math.PI / 2, 0, 0, 0.85, 0.85, 1.2);
    }
  }

  // Hanging red-and-white lifebuoy rings on front side pilings + left railing
  const addLifebuoy = (lx: number, ly: number, lz: number, ry: number) => {
    batcher.add(buoyGeo, buoyMat, lx, ly, lz, 0, ry, 0, 1, 1, 1, {
      castShadow: true,
      receiveShadow: false,
      name: 'HarborLifebuoys',
    });
  };
  addLifebuoy(-4.58, -0.02, 1.65, Math.PI / 2);
  addLifebuoy(-3.15, -0.02, 3.08, 0);
  addLifebuoy(3.15, -0.02, 3.08, 0);
  addLifebuoy(4.58, -0.02, 1.65, Math.PI / 2);
  addLifebuoy(-3.45, 0.56, -3.26, 0);

  // ---- 5. Underwater Corals, Rounded Seabed Pebbles & Seagrass ----
  const coralPalette = ['#E38275', '#E8CE9C', '#69C4BA', '#76A654'];
  const seabedSpots: Array<[number, number, number]> = [
    [-3.75, 2.55, 0.24],
    [-2.1, 3.25, 0.28],
    [0.2, 3.45, 0.22],
    [2.1, 3.3, 0.26],
    [3.85, 2.45, 0.24],
    [-4.65, 0.75, 0.22],
    [4.65, 0.65, 0.24],
    [-2.9, -3.65, 0.26],
    [2.8, -3.6, 0.24],
  ];
  for (let i = 0; i < seabedSpots.length; i++) {
    const [cx, cz, sc] = seabedSpots[i];
    // Cluster of tiny coral lobes & pebbles resting on sand top (y = -1.78)
    for (let k = 0; k < 3; k++) {
      const col = k === 0 ? coralPalette[i % coralPalette.length] : coralPalette[(i + k) % coralPalette.length];
      batcher.add(
        sharedSphereGeo,
        coralMat,
        cx + (rand() - 0.5) * 0.6,
        -1.72 + (k === 0 ? sc * 0.65 : sc * 0.25),
        cz + (rand() - 0.5) * 0.5,
        0,
        0,
        0,
        sc * (0.7 + rand() * 0.35),
        sc * (k === 0 ? 1.3 : 0.55),
        sc * (0.7 + rand() * 0.35),
        { color: col, castShadow: false, receiveShadow: false, name: 'HarborCorals' },
      );
    }
  }

  // ---- 6. Back-Left Observation Pier Railing & Post Lanterns ----
  const addPostLantern = (lx: number, lz: number, baseH = 0.88) => {
    batcher.add(plainBoxGeo, darkWoodMat, lx, baseH * 0.5, lz, 0, 0, 0, 0.16, baseH, 0.16, { castShadow: true });
    batcher.add(boxGeo, darkWoodMat, lx, baseH + 0.34, lz, 0, 0, 0, 0.24, 0.08, 0.24);
    batcher.add(boxGeo, lanternGlassMat, lx, baseH + 0.16, lz, 0, 0, 0, 0.16, 0.24, 0.16);
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, baseH + 0.16, lz);
    halo.scale.setScalar(0.9);
    halo.userData.__skipAtmo = true;
    root.add(halo);
  };
  addPostLantern(-4.52, -1.78, 0.92);
  addPostLantern(-4.52, -3.32, 0.92);
  // X-brace wooden railing along back-left wing
  batcher.add(plainBoxGeo, woodMat, -3.45, 0.72, -3.32, 0, 0, 0, 2.2, 0.09, 0.09);
  batcher.add(plainBoxGeo, woodMat, -3.45, 0.24, -3.32, 0, 0, 0, 2.2, 0.08, 0.08);
  batcher.add(plainBoxGeo, woodMat, -4.52, 0.72, -2.55, 0, 0, 0, 0.09, 0.09, 1.56);
  batcher.add(plainBoxGeo, woodMat, -3.45, 0.48, -3.32, 0, 0, 0.22, 2.1, 0.06, 0.06);
  batcher.add(plainBoxGeo, woodMat, -3.45, 0.48, -3.32, 0, 0, -0.22, 2.1, 0.06, 0.06);

  // ---- 7. Back-Right Red-and-Cream Striped Lighthouse, Crates & Barrel ----
  const lhx = 3.12;
  const lhz = -2.58;
  // Stone plinth + small front step
  batcher.add(cylGeo, stoneMat, lhx, 0.18, lhz, 0, 0, 0, 0.78, 0.36, 0.78, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, stoneMat, lhx - 0.15, 0.08, lhz + 0.78, 0, 0, 0, 0.56, 0.16, 0.36);

  // 5 alternating cream & coral-red lighthouse bands
  const bands = [
    { y: 0.56, r: 0.62, h: 0.42, c: '#F3EBDC' },
    { y: 0.98, r: 0.56, h: 0.42, c: '#CF513C' },
    { y: 1.4, r: 0.5, h: 0.42, c: '#F3EBDC' },
    { y: 1.82, r: 0.44, h: 0.42, c: '#CF513C' },
    { y: 2.24, r: 0.39, h: 0.42, c: '#F3EBDC' },
  ];
  for (const b of bands) {
    batcher.add(cylGeo, stripeMat, lhx, b.y, lhz, 0, 0, 0, b.r, b.h, b.r, {
      color: b.c,
      castShadow: true,
      receiveShadow: true,
      name: 'HarborLighthouse',
    });
  }
  // Wooden arched door
  batcher.add(boxGeo, darkWoodMat, lhx - 0.12, 0.56, lhz + 0.58, 0, 0, 0, 0.28, 0.44, 0.12);
  // Balcony platform + red cap dome + lantern room
  batcher.add(cylGeo, stripeMat, lhx, 2.52, lhz, 0, 0, 0, 0.52, 0.12, 0.52, { color: '#C94B37', castShadow: true });
  batcher.add(cylGeo, lanternGlassMat, lhx, 2.78, lhz, 0, 0, 0, 0.28, 0.42, 0.28);
  batcher.add(sharedSphereGeo, stripeMat, lhx, 3.04, lhz, 0, 0, 0, 0.38, 0.28, 0.38, { color: '#CF513C', castShadow: true });
  batcher.add(cylGeo, stripeMat, lhx, 3.36, lhz, 0, 0, 0, 0.05, 0.22, 0.05, { color: '#B63E2C' });

  const lhHalo = new THREE.Sprite(haloMat);
  lhHalo.position.set(lhx, 2.78, lhz);
  lhHalo.scale.setScalar(1.45);
  lhHalo.userData.__skipAtmo = true;
  root.add(lhHalo);

  // Softly rotating lighthouse beam cone (additive, zero PointLights!)
  const beamPivot = new THREE.Group();
  beamPivot.position.set(lhx, 2.78, lhz);
  const beamGeo = new THREE.ConeGeometry(0.95, 4.4, 14, 1, true);
  beamGeo.rotateZ(-Math.PI / 2);
  beamGeo.translate(2.2, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#FFE9A8',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  beamMat.userData.__skipAtmo = true;
  beamPivot.add(new THREE.Mesh(beamGeo, beamMat));
  root.add(beamPivot);

  // Stacked wooden cargo crates, barrel & coiled hemp rope on right deck
  batcher.add(boxGeo, woodMat, 4.18, 0.26, -2.35, 0, 0.14, 0, 0.5, 0.5, 0.5, { castShadow: true, receiveShadow: true });
  batcher.add(boxGeo, woodMat, 4.02, 0.72, -2.42, 0, -0.22, 0, 0.42, 0.42, 0.42, { castShadow: true });
  batcher.add(boxGeo, woodMat, 3.92, 0.22, -1.85, 0, -0.08, 0, 0.44, 0.44, 0.44, { castShadow: true });
  batcher.add(cylGeo, darkWoodMat, 4.48, 0.26, -1.82, 0, 0, 0, 0.21, 0.52, 0.21, { castShadow: true });
  batcher.add(ringGeo, ropeMat, 3.65, 0.06, -1.72, Math.PI / 2, 0, 0, 1.05, 1.05, 1.3);

  batcher.flush(root);

  // ---- 8. Gently Bobbing Miniature Sailboat in the Back-Left Turquoise Cove ----
  const boat = new THREE.Group();
  boat.name = 'HarborSailboat';
  boat.position.set(-1.35, -0.62, -3.55);
  boat.rotation.y = 0.28;

  const hull = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.34, 0.62, 2, 0.1), darkWoodMat);
  hull.position.y = 0.12;
  hull.castShadow = true;
  const deckStrip = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.48), woodMat);
  deckStrip.position.y = 0.29;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.65, 8), darkWoodMat);
  mast.position.set(0.06, 1.08, 0);
  mast.castShadow = true;

  const sailMat = new THREE.MeshStandardMaterial({
    map: sailTex,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.2,
  });
  const mainSailShape = new THREE.Shape();
  mainSailShape.moveTo(0, 0);
  mainSailShape.lineTo(0.76, 0);
  mainSailShape.lineTo(0, 1.34);
  mainSailShape.closePath();
  const mainSail = new THREE.Mesh(new THREE.ShapeGeometry(mainSailShape), sailMat);
  mainSail.position.set(-0.72, 0.42, 0);
  mainSail.castShadow = true;

  const jibShape = new THREE.Shape();
  jibShape.moveTo(0, 0);
  jibShape.lineTo(0.56, 0);
  jibShape.lineTo(0, 1.08);
  jibShape.closePath();
  const jib = new THREE.Mesh(new THREE.ShapeGeometry(jibShape), sailMat);
  jib.position.set(0.12, 0.46, 0);
  jib.rotation.y = 0.08;

  boat.add(hull, deckStrip, mast, mainSail, jib);
  root.add(boat);

  // ---- 9. Soft Warm Cream-Peach Cloud Sea (2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'HarborCloudSea';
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
    color: '#F3DFC8',
    emissive: '#DFC0A0',
    emissiveIntensity: 0.12,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  cloudPeachMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudClusters: Array<[number, number, number, number]> = [
    [-6.8, -2.55, -3.5, 1.5],
    [-5.1, -3.45, 1.6, 1.35],
    [-2.5, -3.85, -5.8, 1.7],
    [2.8, -3.75, -5.4, 1.65],
    [6.3, -2.65, -3.5, 1.55],
    [5.2, -3.35, 1.6, 1.32],
    [0.0, -4.15, -2.8, 1.82],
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
        { castShadow: false, receiveShadow: false, name: 'HarborClouds' },
      );
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 10. Ultra-Lean Ambient Animation (gentle water scroll, boat bob, lighthouse beam & cloud drift) ----
  ctx.updaters.push((dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    waterTex.offset.x = (elapsed * 0.03) % 1;
    waterTex.offset.y = (elapsed * 0.018) % 1;

    boat.position.y = -0.62 + Math.sin(elapsed * 1.65) * 0.055;
    boat.rotation.z = Math.sin(elapsed * 1.25) * 0.055;
    boat.rotation.x = Math.cos(elapsed * 1.05) * 0.025;

    beamPivot.rotation.y += dt * 0.42;

    const flicker = 1 + Math.sin(elapsed * 4.4) * 0.07;
    lanternGlassMat.emissiveIntensity = 1.48 * flicker;
    haloMat.opacity = 0.54 * flicker;

    cloudLayer.position.y = Math.sin(elapsed * 0.34) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.17) * 0.12;
  });
}
