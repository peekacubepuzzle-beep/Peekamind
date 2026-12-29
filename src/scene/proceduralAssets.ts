import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createBarkMaterial,
  createCarvedStoneMaterial,
  createCeramicPanMaterial,
  createDigitMaterial,
  createFoliageMaterial,
  createGameTableMaterial,
  createGoldMaterial,
  createGrassMaterial,
  createStylizedTexture,
  createTableTrimMaterial,
  createWeightBodyMaterial,
} from './pbrMaterials';

/* -------------------------------------------------------------------------- */
/*  Pure-Math 3D Noise & fBM (zero external dependencies)                     */
/* -------------------------------------------------------------------------- */

function hash3(ix: number, iy: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return (n - Math.floor(n)) * 2 - 1;
}

function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth 3D value noise returning values in approximately [-1, 1]. */
export function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = quintic(x - ix);
  const fy = quintic(y - iy);
  const fz = quintic(z - iz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * fx;
  const nx10 = n010 + (n110 - n010) * fx;
  const nx01 = n001 + (n101 - n001) * fx;
  const nx11 = n011 + (n111 - n011) * fx;

  const nxy0 = nx00 + (nx10 - nx00) * fy;
  const nxy1 = nx01 + (nx11 - nx01) * fy;

  return nxy0 + (nxy1 - nxy0) * fz;
}

/** Multi-octave fractional Brownian motion in 3D space. */
export function fbm3D(x: number, y: number, z: number, octaves = 3): number {
  let value = 0;
  let amp = 0.52;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3D(x * freq, y * freq, z * freq);
    freq *= 2.07;
    amp *= 0.48;
  }
  return value;
}

/** Utility: softly shifts a hex color toward warm light or cool shadow. */
function tintColor(hex: string, lightnessDelta: number): THREE.Color {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, lightnessDelta);
  return c;
}

/* -------------------------------------------------------------------------- */
/*  1. Decorative Procedural Tree (Curved Tapered Trunk + Fluffy Noise Crown) */
/* -------------------------------------------------------------------------- */

export interface ProceduralTreeOptions {
  trunkColor?: string;
  foliageColor?: string;
  scale?: number;
  seed?: number;
  maxAniso?: number;
}

/**
 * Builds a tapered, root-flared curved trunk using TubeGeometry along a
 * CatmullRomCurve3, modifying every ring vertex radially against its spline
 * centerline before calling computeVertexNormals().
 */
function buildTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  baseRadius: number,
  topRadiusRatio: number,
  rootFlareStrength: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, baseRadius, radialSegments, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const radial = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, center);

    // Smooth taper upward + organic flared root buttresses at bottom
    const taper = THREE.MathUtils.lerp(1.0, topRadiusRatio, Math.pow(u, 0.85));
    const rootMask = u < 0.28 ? Math.pow(1 - u / 0.28, 2.2) : 0;

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      const theta = (j / radialSegments) * Math.PI * 2;

      radial.set(
        pos.getX(idx) - center.x,
        pos.getY(idx) - center.y,
        pos.getZ(idx) - center.z,
      );

      // Buttress roots widen in 4 soft lobes; bark adds micro-variation
      const rootWave = 1 + 0.24 * Math.sin(theta * 4 + seed * 1.7);
      const flare = 1 + rootFlareStrength * rootMask * rootWave;
      const barkRipple = 1 + 0.045 * noise3D(theta * 1.6 + seed, u * 5.2, seed * 0.5);
      const scaleFactor = taper * flare * barkRipple;

      pos.setXYZ(
        idx,
        center.x + radial.x * scaleFactor,
        center.y + radial.y * scaleFactor,
        center.z + radial.z * scaleFactor,
      );
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Indexed SphereGeometry displaced via 3D fBM noise so foliage puffs have
 * genuinely smooth rounded vertex normals (flatShading: false, never faceted!).
 */
function buildFluffyCanopyGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 24, 18);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uvArr = geo.attributes.uv as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length() || 1;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;

    // Multi-octave organic puffiness using unit direction so the sphere seam stays seamless
    const n = fbm3D(nx * 2.0 + seed * 1.9, ny * 2.0 + seed * 0.7, nz * 2.0 - seed * 1.3, 3);
    const puff = 1 + n * 0.22 + 0.06 * Math.sin(nx * 3.8 + seed) * Math.cos(nz * 3.8 - seed);

    // Gently flatten underside for a plush storybook cloud silhouette
    const ySquash = ny < 0 ? 0.82 : 0.96;
    pos.setXYZ(i, nx * radius * puff, ny * radius * puff * ySquash, nz * radius * puff);

    // Smooth top-to-bottom UVs so sunlit crown highlight faces upward
    uvArr.setXY(i, uvArr.getX(i), THREE.MathUtils.clamp(ny * 0.5 + 0.5, 0, 1));
  }

  uvArr.needsUpdate = true;
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createProceduralTree({
  trunkColor = '#7D4F2D',
  foliageColor = '#36B368',
  scale = 1,
  seed = 1,
  maxAniso = 4,
}: ProceduralTreeOptions = {}): THREE.Group {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const leanX = Math.sin(seed * 3.1) * 0.085;
  const leanZ = Math.cos(seed * 2.3) * 0.065;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(leanX * 0.6, 0.24, leanZ * 0.4),
    new THREE.Vector3(-leanX * 0.45, 0.56, leanZ * 0.8),
    new THREE.Vector3(leanX * 0.35, 0.88, -leanZ * 0.25),
  ]);

  const trunkMat = createBarkMaterial(trunkColor, maxAniso);

  const trunkMesh = new THREE.Mesh(
    buildTaperedBranchGeometry(trunkCurve, 20, 14, 0.115, 0.42, 0.72, seed),
    trunkMat,
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // Two small organic branch stubs branching into the foliage puffs
  const branchConfigs = [
    { startT: 0.56, dir: new THREE.Vector3(0.24, 0.16, 0.08), r: 0.048 },
    { startT: 0.66, dir: new THREE.Vector3(-0.22, 0.14, -0.09), r: 0.042 },
  ];
  // Smooth organic branch stubs with shadows
  for (let b = 0; b < branchConfigs.length; b++) {
    const cfg = branchConfigs[b];
    const start = trunkCurve.getPointAt(cfg.startT);
    const mid = start.clone().addScaledVector(cfg.dir, 0.52);
    mid.y += 0.04;
    const end = start.clone().add(cfg.dir);
    const bCurve = new THREE.CatmullRomCurve3([start, mid, end]);
    const branch = new THREE.Mesh(
      buildTaperedBranchGeometry(bCurve, 8, 8, cfg.r, 0.38, 0.15, seed + b * 4.7),
      trunkMat,
    );
    branch.castShadow = true;
    branch.receiveShadow = true;
    group.add(branch);
  }

  // Smooth rounded foliage clusters with rich depth tints
  const topPt = trunkCurve.getPointAt(0.95);
  const clusters = [
    { pos: new THREE.Vector3(topPt.x, topPt.y + 0.16, topPt.z), r: 0.43, tint: 0.02, s: seed + 1.2 },
    { pos: new THREE.Vector3(topPt.x + 0.24, topPt.y - 0.01, topPt.z + 0.11), r: 0.30, tint: 0.05, s: seed + 5.7 },
    { pos: new THREE.Vector3(topPt.x - 0.23, topPt.y + 0.02, topPt.z - 0.08), r: 0.29, tint: -0.045, s: seed + 9.4 },
    { pos: new THREE.Vector3(topPt.x + 0.04, topPt.y + 0.36, topPt.z - 0.05), r: 0.25, tint: 0.07, s: seed + 13.1 },
  ];

  for (const c of clusters) {
    const clusterHex = `#${tintColor(foliageColor, c.tint).getHexString()}`;
    const mat = createFoliageMaterial(clusterHex, maxAniso);
    const puff = new THREE.Mesh(buildFluffyCanopyGeometry(c.r, c.s), mat);
    puff.position.copy(c.pos);
    puff.rotation.set(0, c.s * 1.1, 0);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  }

  // Tiny soft amber blossom dots for green trees (Dragon City charm)
  const colCheck = new THREE.Color(foliageColor);
  if (colCheck.g > colCheck.r * 1.1) {
    const blossomMat = new THREE.MeshStandardMaterial({
      color: 0xf2b738,
      roughness: 0.65,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });
    const bGeo = new THREE.SphereGeometry(0.048, 8, 8);
    const bOffsets = [
      new THREE.Vector3(-0.24, 0.24, 0.26),
      new THREE.Vector3(0.26, 0.16, 0.28),
      new THREE.Vector3(0.02, 0.42, 0.24),
    ];
    for (const off of bOffsets) {
      const fl = new THREE.Mesh(bGeo, blossomMat);
      fl.position.copy(topPt).add(off);
      fl.castShadow = true;
      group.add(fl);
    }
  }

  // Soft mossy root base anchoring tree cleanly to the island
  const moundGeo = new THREE.CylinderGeometry(0.19, 0.28, 0.06, 16);
  const mound = new THREE.Mesh(moundGeo, createGrassMaterial('#49B056', maxAniso));
  mound.position.y = 0.025;
  mound.castShadow = true;
  mound.receiveShadow = true;
  group.add(mound);

  return group;
}

/* -------------------------------------------------------------------------- */
/*  2. Procedural Game Table / Island (Rounded ExtrudeGeometry + Stepped Trim)*/
/* -------------------------------------------------------------------------- */

function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = depth / 2;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function applyMicroDisplacement(
  geo: THREE.BufferGeometry,
  width: number,
  depth: number,
  amount: number,
  seed: number,
  protectTopY?: number,
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Keep the top playing deck level so blocks, pans, and mascots rest cleanly at y = 0
    if (protectTopY !== undefined && y > protectTopY - 0.025) continue;

    // Stronger subtle warmth on outer border edges
    const edgeFactor = THREE.MathUtils.clamp(
      Math.max(Math.abs(x) / (width * 0.5), Math.abs(z) / (depth * 0.5)),
      0,
      1,
    );
    const n = fbm3D(x * 0.9 + seed, y * 1.4, z * 0.9 - seed, 2) * amount * (0.35 + edgeFactor * 0.65);
    pos.setXYZ(i, x + n * 0.7, y + n * 0.45, z + n * 0.7);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

function normalizePlanarTopUVs(geo: THREE.BufferGeometry, width: number, depth: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  if (!uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / width + 0.5, z / depth + 0.5);
  }
  uv.needsUpdate = true;
}

export interface ProceduralTableOptions {
  width?: number;
  depth?: number;
  topColor?: string;
  trimColor?: string;
  baseColor?: string;
  maxAniso?: number;
  seed?: number;
}

export function createProceduralTable({
  width = 8.6,
  depth = 6.2,
  topColor = '#D4C2A3',
  trimColor = '#9C6B43',
  baseColor = '#7C5A40',
  maxAniso = 4,
  seed = 3,
}: ProceduralTableOptions = {}): THREE.Group {
  const group = new THREE.Group();

  // Top playing surface slab: warm matte sandstone tiles (roughness: 0.85, flat y = 0 deck)
  const topShape = createRoundedRectShape(width - 0.14, depth - 0.14, 0.82);
  const topGeo = new THREE.ExtrudeGeometry(topShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.09,
    bevelOffset: 0,
    bevelSegments: 4,
    curveSegments: 20,
  });
  topGeo.rotateX(-Math.PI / 2);
  topGeo.computeBoundingBox();
  const topMaxY = topGeo.boundingBox!.max.y;
  topGeo.translate(0, -topMaxY, 0); // Exact top deck surface at y = 0!
  applyMicroDisplacement(topGeo, width, depth, 0.02, seed, 0);
  normalizePlanarTopUVs(topGeo, width, depth);

  const topMat = createGameTableMaterial(topColor, maxAniso);
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  group.add(topMesh);

  // Warm oak wood perimeter beams hugging the sandstone edge (Dragon City diorama frame)
  const oakMat = createTableTrimMaterial(trimColor, maxAniso);
  const railH = 0.18;
  const railT = 0.34;
  const frontRail = new THREE.Mesh(new RoundedBoxGeometry(width - 0.55, railH, railT, 3, 0.06), oakMat);
  frontRail.position.set(0, -0.02, depth * 0.5 - 0.08);
  frontRail.castShadow = true;
  frontRail.receiveShadow = true;
  const backRail = frontRail.clone();
  backRail.position.z = -(depth * 0.5 - 0.08);
  const leftRail = new THREE.Mesh(new RoundedBoxGeometry(railT, railH, depth - 0.55, 3, 0.06), oakMat);
  leftRail.position.set(-(width * 0.5 - 0.08), -0.02, 0);
  leftRail.castShadow = true;
  leftRail.receiveShadow = true;
  const rightRail = leftRail.clone();
  rightRail.position.x = width * 0.5 - 0.08;
  group.add(frontRail, backRail, leftRail, rightRail);

  // Carved sandstone corner blocks capping the oak rails
  const cornerMat = createCarvedStoneMaterial('#C5B190', maxAniso);
  const cornerGeo = new RoundedBoxGeometry(0.56, 0.28, 0.56, 3, 0.07);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(cornerGeo, cornerMat);
      cap.position.set(sx * (width * 0.5 - 0.16), 0.01, sz * (depth * 0.5 - 0.16));
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);
    }
  }

  // Soft green grass border cushions around the back & side corners (flush, never blocking gameplay)
  const grassMat = createGrassMaterial('#49B056', maxAniso);
  const tuftGeo = new THREE.SphereGeometry(0.32, 14, 10);
  tuftGeo.scale(1.6, 0.22, 1.0);
  const grassSpots: [number, number, number][] = [
    [-3.55, -2.15, 1.15],
    [-2.85, -2.55, 0.9],
    [3.55, -2.05, 1.12],
    [2.8, -2.52, 0.88],
    [-3.65, 2.25, 0.78],
    [3.62, 2.2, 0.82],
  ];
  for (const [gx, gz, gs] of grassSpots) {
    const tuft = new THREE.Mesh(tuftGeo, grassMat);
    tuft.position.set(gx, 0.01, gz);
    tuft.scale.setScalar(gs);
    tuft.castShadow = true;
    tuft.receiveShadow = true;
    group.add(tuft);
  }

  // Stepped decorative beveled wooden apron underneath the deck
  const trimShape = createRoundedRectShape(width - 0.38, depth - 0.38, 0.96);
  const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.14,
    bevelOffset: 0,
    bevelSegments: 4,
    curveSegments: 20,
  });
  trimGeo.rotateX(-Math.PI / 2);
  trimGeo.computeBoundingBox();
  trimGeo.translate(0, -0.45 - trimGeo.boundingBox!.max.y, 0);
  applyMicroDisplacement(trimGeo, width, depth, 0.03, seed + 4.1);

  const trimMesh = new THREE.Mesh(trimGeo, oakMat);
  trimMesh.receiveShadow = true;
  trimMesh.castShadow = true;
  group.add(trimMesh);

  // Lower sculpted earthen rock plinth underside via LatheGeometry
  const rScale = Math.min(width, depth) * 0.43;
  const pedProfile = [
    new THREE.Vector2(0.01, -1.65),
    new THREE.Vector2(rScale * 0.42, -1.65),
    new THREE.Vector2(rScale * 0.52, -1.52),
    new THREE.Vector2(rScale * 0.68, -1.26),
    new THREE.Vector2(rScale * 0.88, -1.02),
    new THREE.Vector2(rScale * 0.96, -0.88),
    new THREE.Vector2(0.01, -0.88),
  ];
  const pedGeo = new THREE.LatheGeometry(pedProfile, 32);
  pedGeo.scale((width / Math.min(width, depth)) * 0.72, 1, (depth / Math.min(width, depth)) * 0.72);
  pedGeo.computeVertexNormals();

  const pedMesh = new THREE.Mesh(pedGeo, createCarvedStoneMaterial(baseColor, maxAniso));
  pedMesh.castShadow = true;
  pedMesh.receiveShadow = true;
  group.add(pedMesh);

  return group;
}

/* -------------------------------------------------------------------------- */
/*  3. Real 3D Extruded Vector Digits (pure THREE.Shape + ExtrudeGeometry)    */
/* -------------------------------------------------------------------------- */

type Pt2 = [number, number];

// Rounded toy-font strokes in normalized glyph coordinates: x in [-0.34, 0.34], y in [-0.5, 0.5]
const DIGIT_STROKES: Record<string, Pt2[][]> = {
  '0': [[[-0.24, 0.3], [-0.14, 0.45], [0.14, 0.45], [0.24, 0.3], [0.24, -0.3], [0.14, -0.45], [-0.14, -0.45], [-0.24, -0.3], [-0.24, 0.3]]],
  '1': [[[-0.14, 0.31], [0.02, 0.45], [0.02, -0.45]], [[-0.2, -0.45], [0.22, -0.45]]],
  '2': [[[-0.22, 0.28], [-0.12, 0.44], [0.14, 0.44], [0.23, 0.28], [0.22, 0.1], [-0.23, -0.44], [0.24, -0.44]]],
  '3': [[[-0.22, 0.32], [-0.1, 0.45], [0.14, 0.45], [0.23, 0.28], [0.21, 0.1], [0.0, 0.01], [0.22, -0.09], [0.24, -0.29], [0.12, -0.45], [-0.12, -0.45], [-0.23, -0.31]]],
  '4': [[[0.12, -0.45], [0.12, 0.45], [-0.25, -0.14], [0.26, -0.14]]],
  '5': [[[0.21, 0.44], [-0.2, 0.44], [-0.22, 0.06], [0.12, 0.08], [0.24, -0.06], [0.24, -0.28], [0.11, -0.45], [-0.13, -0.45], [-0.23, -0.3]]],
  '6': [[[0.18, 0.36], [0.04, 0.45], [-0.15, 0.38], [-0.24, 0.14], [-0.24, -0.28], [-0.12, -0.45], [0.12, -0.45], [0.24, -0.28], [0.22, -0.06], [0.08, 0.05], [-0.14, 0.04], [-0.23, -0.08]]],
  '7': [[[-0.24, 0.44], [0.24, 0.44], [-0.08, -0.45]]],
  '8': [
    [[0, 0.02], [-0.18, 0.11], [-0.21, 0.28], [-0.1, 0.45], [0.1, 0.45], [0.21, 0.28], [0.18, 0.11], [0, 0.02]],
    [[0, 0.02], [-0.22, -0.09], [-0.24, -0.28], [-0.12, -0.45], [0.12, -0.45], [0.24, -0.28], [0.22, -0.09], [0, 0.02]],
  ],
  '9': [[[-0.18, -0.36], [-0.04, -0.45], [0.15, -0.38], [0.24, -0.14], [0.24, 0.28], [0.12, 0.45], [-0.12, 0.45], [-0.24, 0.28], [-0.22, 0.06], [-0.08, -0.05], [0.14, -0.04], [0.23, 0.08]]],
  '?': [[[-0.21, 0.28], [-0.11, 0.45], [0.14, 0.45], [0.24, 0.29], [0.21, 0.11], [0.01, -0.04], [0.0, -0.19]]],
  '-': [[[-0.2, 0], [0.2, 0]]],
};

const capsuleGeoCache = new Map<string, THREE.ExtrudeGeometry>();

function getStrokeSegmentGeometry(dx: number, dy: number, thickness: number, depth: number): THREE.ExtrudeGeometry {
  const len = Math.hypot(dx, dy);
  const key = `${len.toFixed(3)}:${thickness.toFixed(3)}:${depth.toFixed(3)}`;
  const cached = capsuleGeoCache.get(key);
  if (cached) return cached;

  const r = thickness * 0.5;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r, Math.PI * 0.5, Math.PI * 1.5, false);
  shape.absarc(len, 0, r, -Math.PI * 0.5, Math.PI * 0.5, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.28,
    bevelSize: r * 0.22,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  geo.userData.sharedSceneResource = true;
  capsuleGeoCache.set(key, geo);
  return geo;
}

const dotGeoCache = new Map<string, THREE.ExtrudeGeometry>();

function getDotGeometry(radius: number, depth: number): THREE.ExtrudeGeometry {
  const key = `${radius.toFixed(3)}:${depth.toFixed(3)}`;
  const cached = dotGeoCache.get(key);
  if (cached) return cached;

  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.3,
    bevelSize: radius * 0.24,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  geo.userData.sharedSceneResource = true;
  dotGeoCache.set(key, geo);
  return geo;
}

/**
 * Generates real 3D extruded rounded toy-block digits (`0–9`, `?`, `-`)
 * built strictly from vector THREE.Shape paths + THREE.ExtrudeGeometry.
 */
export function createExtrudedDigitGroup(
  text: string,
  colorHex = '#FFFFFF',
  height = 0.26,
  extrudeDepth = 0.048,
): THREE.Group {
  const group = new THREE.Group();
  const clean = text.trim() || '?';
  const mat = createDigitMaterial(colorHex);

  const charSpacing = 0.68;
  const strokeThickness = 0.145;
  const totalW = Math.max(0, (clean.length - 1) * charSpacing);

  for (let ci = 0; ci < clean.length; ci++) {
    const ch = clean[ci];
    const strokes = DIGIT_STROKES[ch] ?? DIGIT_STROKES['?'];
    const charGroup = new THREE.Group();
    charGroup.position.x = ci * charSpacing - totalW * 0.5;

    for (const poly of strokes) {
      for (let i = 0; i < poly.length - 1; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[i + 1];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const segGeo = getStrokeSegmentGeometry(dx, dy, strokeThickness, extrudeDepth / height);
        const segMesh = new THREE.Mesh(segGeo, mat);
        segMesh.position.set(x1, y1, 0);
        segMesh.rotation.z = Math.atan2(dy, dx);
        segMesh.castShadow = true;
        charGroup.add(segMesh);
      }
    }

    if (ch === '?') {
      const dotMesh = new THREE.Mesh(getDotGeometry(0.088, extrudeDepth / height), mat);
      dotMesh.position.set(0, -0.4, 0);
      dotMesh.castShadow = true;
      charGroup.add(dotMesh);
    }

    group.add(charGroup);
  }

  // Fit wide multi-digit values comfortably onto the face of any weight
  const fitScale = clean.length >= 3 ? height * 0.68 : clean.length === 2 ? height * 0.84 : height;
  group.scale.setScalar(fitScale);
  group.userData.digitMaterial = mat;
  return group;
}

/* -------------------------------------------------------------------------- */
/*  4. Procedural Numbered Weights (Beveled Edges + Carved Grooves + 3D Text) */
/* -------------------------------------------------------------------------- */

export interface ProceduralWeightOptions {
  shape: 'cube' | 'sphere' | 'cylinder' | 'cone';
  label: string;
  color: string;
  weight: number;
  hidden?: boolean;
  pattern?: 'none' | 'dots' | 'stripes' | 'grid';
  maxAniso?: number;
}

export interface ProceduralWeightHandle {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  size: number;
  baseY: number;
  setDigit: (text: string, digitColor?: string) => void;
  setColor: (hex: string) => void;
}

function buildWeightGeometry(shape: ProceduralWeightOptions['shape'], size: number): THREE.BufferGeometry {
  if (shape === 'sphere') {
    const r = size * 0.54;
    const geo = new THREE.SphereGeometry(r, 28, 22);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Soft equatorial molded groove for toy tactile detail
      const eqGroove = Math.exp(-(y * y) / (r * r * 0.012)) * 0.018 * r;
      const rad = Math.hypot(x, z) || 1;
      // Only groove back & sides so the 3D front digit sits cleanly
      if (z < r * 0.55) {
        const s = (rad - eqGroove) / rad;
        x *= s;
        z *= s;
      }
      // Subtle flat seating base so the sphere rests stably in the concave pan
      if (y < -r * 0.78) {
        y = THREE.MathUtils.lerp(y, -r * 0.78, 0.62);
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  if (shape === 'cylinder') {
    const r = size * 0.46;
    const h = size * 0.92;
    const geo = new THREE.CylinderGeometry(r, r, h, 36, 20);
    const pos = geo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);
      const rad = Math.hypot(x, z);
      if (rad > 0.001) {
        const ny = y / (h * 0.5); // -1..+1
        // Smooth chamfered bevel on top & bottom rims
        const rimDist = 1 - Math.abs(ny);
        const bevel = rimDist < 0.14 ? 1 - Math.pow(1 - rimDist / 0.14, 2.0) * 0.14 : 1.0;

        // Carved horizontal grooves (ukiran) wrapping the cylinder
        const g1 = Math.exp(-Math.pow((ny - 0.62) / 0.085, 2)) * 0.085;
        const g2 = Math.exp(-Math.pow((ny + 0.62) / 0.085, 2)) * 0.085;
        const scaleR = bevel - g1 - g2;

        x *= scaleR;
        z *= scaleR;
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  if (shape === 'cone') {
    const r = size * 0.52;
    const h = size * 0.98;
    const geo = new THREE.CylinderGeometry(r * 0.14, r, h, 28, 16);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);
      const ny = y / (h * 0.5);
      const rad = Math.hypot(x, z);
      if (rad > 0.001) {
        const bottomBevel = ny < -0.82 ? 1 - Math.pow((-0.82 - ny) / 0.18, 2) * 0.11 : 1.0;
        const bandGroove = Math.exp(-Math.pow((ny + 0.45) / 0.09, 2)) * 0.055;
        const s = bottomBevel - bandGroove;
        x *= s;
        z *= s;
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // Cube: subdivided RoundedBoxGeometry sculpted with gentle pillow bevels & recessed face frame
  const geo = new RoundedBoxGeometry(size, size, size, 6, size * 0.18);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const half = size * 0.5;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x) / half;
    const ay = Math.abs(y) / half;
    const az = Math.abs(z) / half;

    // Gentle cushion pillow puff across center of each face
    const puff = 0.025 * size * (1 - ax * ax * 0.4) * (1 - ay * ay * 0.4) * (1 - az * az * 0.4);
    if (ax >= ay && ax >= az) x += Math.sign(x) * puff;
    else if (ay >= ax && ay >= az) y += Math.sign(y) * puff;
    else z += Math.sign(z) * puff;

    // Subtle beveled square recess framing the front digit face
    if (az > 0.94 && ax < 0.72 && ay < 0.72) {
      const edgeRing = Math.max(ax, ay);
      if (edgeRing > 0.56) {
        z -= Math.sign(z) * 0.018 * size;
      }
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createProceduralWeight({
  shape,
  label,
  color,
  weight,
  hidden = false,
  maxAniso = 4,
}: ProceduralWeightOptions): ProceduralWeightHandle {
  const group = new THREE.Group();
  const size = 0.48 + Math.min(0.28, weight * 0.026);
  const bodyGeo = buildWeightGeometry(shape, size);

  const bodyMat = createWeightBodyMaterial(color, maxAniso);

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Compute exact front surface Z so real 3D extruded digits sit embossed, never floating
  const frontZ =
    shape === 'sphere'
      ? size * 0.53
      : shape === 'cylinder'
        ? size * 0.46
        : shape === 'cone'
          ? size * 0.36
          : size * 0.51;
  const digitY = shape === 'cone' ? -size * 0.14 : 0;

  const digitMount = new THREE.Group();
  digitMount.position.set(0, digitY, frontZ);
  group.add(digitMount);

  const setDigit = (text: string, digitColor = '#F5EFE3') => {
    while (digitMount.children.length > 0) {
      const child = digitMount.children[0];
      digitMount.remove(child);
      if (child.userData.digitMaterial instanceof THREE.Material) {
        child.userData.digitMaterial.dispose();
      }
    }
    const digitHeight = shape === 'cone' ? size * 0.4 : size * 0.48;
    const digitGroup = createExtrudedDigitGroup(text, digitColor, digitHeight, 0.042);
    digitMount.add(digitGroup);
  };

  const setColor = (hex: string) => {
    const tex = createStylizedTexture({
      baseColor: hex,
      grainAmount: 0.55,
      type: 'toy_wood',
      maxAniso,
    });
    bodyMat.map = tex.map;
    bodyMat.roughnessMap = tex.roughnessMap;
    bodyMat.bumpMap = tex.bumpMap;
    bodyMat.needsUpdate = true;
  };

  setDigit(hidden ? '?' : label, '#F5EFE3');

  const baseYOffset =
    shape === 'sphere'
      ? size * 0.44
      : shape === 'cylinder'
        ? size * 0.46
        : shape === 'cone'
          ? size * 0.49
          : size * 0.5;

  return { group, bodyMat, size, baseY: baseYOffset, setDigit, setColor };
}

/* -------------------------------------------------------------------------- */
/*  5. Procedural Balance Scale (Lathe Base/Pillar/Pans + Extrude Needle/Arc) */
/* -------------------------------------------------------------------------- */

export interface ProceduralScaleHandle {
  group: THREE.Group;
  beamPivot: THREE.Group;
  leftPanMount: THREE.Group;
  rightPanMount: THREE.Group;
  panFloorY: number;
  beamMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  pointerMat: THREE.MeshStandardMaterial;
  centerTickMat: THREE.MeshStandardMaterial;
}

/**
 * Concave weighing pan sculpted with THREE.LatheGeometry:
 * - Rounded rolled lip rising upward so weights nest snugly inside
 * - Mechanical hinge socket + curved yoke cradle underneath
 */
export function createProceduralPan(outerRadius = 0.96, accentColor = '#D99B26', maxAniso = 4): {
  group: THREE.Group;
  floorY: number;
} {
  const group = new THREE.Group();

  // Concave bowl cross-section (inner floor sits cleanly at y = 0.145)
  const panProfile = [
    new THREE.Vector2(0.01, 0.02),
    new THREE.Vector2(outerRadius * 0.24, 0.02),
    new THREE.Vector2(outerRadius * 0.52, 0.045),
    new THREE.Vector2(outerRadius * 0.78, 0.105),
    new THREE.Vector2(outerRadius * 0.94, 0.19),
    new THREE.Vector2(outerRadius * 1.0, 0.255),
    new THREE.Vector2(outerRadius * 0.975, 0.285), // rolled lip crest
    new THREE.Vector2(outerRadius * 0.915, 0.275),
    new THREE.Vector2(outerRadius * 0.85, 0.215),
    new THREE.Vector2(outerRadius * 0.68, 0.16),
    new THREE.Vector2(outerRadius * 0.42, 0.145),
    new THREE.Vector2(0.01, 0.145),
  ];

  const dishGeo = new THREE.LatheGeometry(panProfile, 36);
  dishGeo.computeVertexNormals();
  // Warm ivory ceramic finish (#EAE0CE, roughness: 0.45, envMapIntensity: 0.2)
  const dishMat = createCeramicPanMaterial('#EAE0CE', maxAniso);
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.castShadow = true;
  dish.receiveShadow = true;
  group.add(dish);

  // Decorative metallic gold rim band hugging the raised lip
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(outerRadius * 0.955, 0.028, 10, 42),
    createGoldMaterial(accentColor, maxAniso),
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.268;
  rimRing.castShadow = true;
  rimRing.receiveShadow = true;
  group.add(rimRing);

  // Under-pan mechanical brushed gold collar, twin support arms, and pivot hinge
  const brassMat = createGoldMaterial('#D99B26', maxAniso);
  const collarProfile = [
    new THREE.Vector2(0.01, -0.09),
    new THREE.Vector2(0.11, -0.09),
    new THREE.Vector2(0.14, -0.04),
    new THREE.Vector2(0.24, 0.015),
    new THREE.Vector2(0.32, 0.035),
    new THREE.Vector2(0.01, 0.035),
  ];
  const collarGeo = new THREE.LatheGeometry(collarProfile, 24);
  collarGeo.computeVertexNormals();
  const collar = new THREE.Mesh(collarGeo, brassMat);
  collar.castShadow = true;
  collar.receiveShadow = true;
  group.add(collar);

  // Twin curved support struts spreading from collar up under bowl rim
  for (const sx of [-1, 1]) {
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.08, -0.04, 0),
      new THREE.Vector3(sx * outerRadius * 0.34, 0.01, 0),
      new THREE.Vector3(sx * outerRadius * 0.62, 0.08, 0),
    ]);
    const strut = new THREE.Mesh(
      buildTaperedBranchGeometry(strutCurve, 8, 8, 0.032, 0.72, 0.0, 1.0),
      brassMat,
    );
    strut.castShadow = true;
    strut.receiveShadow = true;
    group.add(strut);
  }

  // Hinge yoke pin connecting down into the beam tip
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 14), brassMat);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(0, -0.1, 0);
  pin.castShadow = true;
  group.add(pin);

  return { group, floorY: 0.145 };
}

/**
 * Builds the entire mechanical pastel Balance Scale:
 * - Stepped base & turned central brass pillar via LatheGeometry
 * - Sculpted beveled beam via ExtrudeGeometry
 * - Tapered moving pointer needle via ExtrudeGeometry
 * - Curved protractor arc + procedural radial tick marks
 * - Concave pans with raised rim + under-pan hinge brackets
 */
export function createProceduralScale(beamWidth = 4.25, maxAniso = 4): ProceduralScaleHandle {
  const group = new THREE.Group();
  const pivotY = 1.78;
  const halfBeam = beamWidth * 0.5;

  // 1. Stepped weighted base (Stylized Carved Stone LatheGeometry)
  const baseProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.42, 0),
    new THREE.Vector2(1.42, 0.075),
    new THREE.Vector2(1.32, 0.135),
    new THREE.Vector2(1.16, 0.155),
    new THREE.Vector2(1.06, 0.23),
    new THREE.Vector2(0.84, 0.275),
    new THREE.Vector2(0.54, 0.305),
    new THREE.Vector2(0.42, 0.36),
    new THREE.Vector2(0.01, 0.36),
  ];
  const baseGeo = new THREE.LatheGeometry(baseProfile, 40);
  baseGeo.computeVertexNormals();
  const baseMat = createCarvedStoneMaterial('#6E7A8A', maxAniso);
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Status ring seated snugly on base step (toned-down emissive so it never burns white)
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    emissive: 0xd99b26,
    emissiveIntensity: 0.08,
    roughness: 0.3,
    metalness: 0.75,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0.72,
  });
  const balanceRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.055, 14, 48), ringMat);
  balanceRing.rotation.x = Math.PI / 2;
  balanceRing.position.y = 0.145;
  balanceRing.castShadow = true;
  balanceRing.receiveShadow = true;
  group.add(balanceRing);

  // 2. Turned decorative metallic gold central pillar (metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85)
  const pillarProfile = [
    new THREE.Vector2(0.01, 0.34),
    new THREE.Vector2(0.37, 0.34),
    new THREE.Vector2(0.33, 0.44),
    new THREE.Vector2(0.24, 0.52),
    new THREE.Vector2(0.29, 0.58), // lower decorative bead ring
    new THREE.Vector2(0.21, 0.65),
    new THREE.Vector2(0.18, 0.96),
    new THREE.Vector2(0.24, 1.04), // mid decorative collar
    new THREE.Vector2(0.17, 1.12),
    new THREE.Vector2(0.155, 1.48),
    new THREE.Vector2(0.23, 1.56), // upper capital ring
    new THREE.Vector2(0.19, 1.65),
    new THREE.Vector2(0.22, 1.76),
    new THREE.Vector2(0.01, 1.76),
  ];
  const pillarGeo = new THREE.LatheGeometry(pillarProfile, 32);
  pillarGeo.computeVertexNormals();
  const brassMat = createGoldMaterial('#D99B26', maxAniso);
  const pillarMesh = new THREE.Mesh(pillarGeo, brassMat);
  pillarMesh.castShadow = true;
  pillarMesh.receiveShadow = true;
  group.add(pillarMesh);

  // Mechanical yoke saddle cheeks cradling the pivot axle
  for (const sz of [-0.17, 0.17]) {
    const cheek = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.28, 0.08, 3, 0.03), brassMat);
    cheek.position.set(0, pivotY, sz);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    group.add(cheek);
  }

  // 3. Curved degree protractor arc plate + procedural tick marks mounted stationary above pivot
  const arcRInner = 0.58;
  const arcROuter = 0.74;
  const arcStart = Math.PI * 0.5 - 0.66;
  const arcEnd = Math.PI * 0.5 + 0.66;
  const arcShape = new THREE.Shape();
  arcShape.absarc(0, 0, arcROuter, arcStart, arcEnd, false);
  arcShape.absarc(0, 0, arcRInner, arcEnd, arcStart, true);
  arcShape.closePath();

  const arcGeo = new THREE.ExtrudeGeometry(arcShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 28,
  });
  arcGeo.translate(0, 0, -0.025);
  arcGeo.computeVertexNormals();

  const arcGroup = new THREE.Group();
  arcGroup.position.set(0, pivotY, -0.04);
  const arcPlate = new THREE.Mesh(
    arcGeo,
    createCeramicPanMaterial('#EAE0CE', maxAniso),
  );
  arcPlate.castShadow = true;
  arcPlate.receiveShadow = true;
  arcGroup.add(arcPlate);

  // Supporting curved wire holding protractor plate cleanly to the pillar
  const archWire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, arcRInner, 10),
    brassMat,
  );
  archWire.position.set(0, arcRInner * 0.5, -0.025);
  archWire.castShadow = true;
  arcGroup.add(archWire);

  // Procedural radial tick marks across the protractor arc
  const centerTickMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    emissive: 0xd99b26,
    emissiveIntensity: 0.14,
    roughness: 0.3,
    metalness: 0.75,
    envMapIntensity: 0.85,
  });
  const sideTickMat = new THREE.MeshStandardMaterial({
    color: 0x454f5e,
    roughness: 0.65,
    metalness: 0.1,
    envMapIntensity: 0.2,
  });

  const tickCount = 10;
  for (let i = -tickCount / 2; i <= tickCount / 2; i++) {
    const isCenter = i === 0;
    const isMajor = Math.abs(i) === 5 || isCenter;
    const ang = Math.PI * 0.5 + (i / (tickCount / 2)) * 0.56;
    const len = isCenter ? 0.14 : isMajor ? 0.11 : 0.07;
    const w = isCenter ? 0.038 : 0.022;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(w, len, 0.035),
      isCenter ? centerTickMat : sideTickMat,
    );
    const rr = (arcRInner + arcROuter) * 0.5 + (isCenter ? 0.01 : 0);
    tick.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr, 0.038);
    tick.rotation.z = ang - Math.PI * 0.5;
    arcGroup.add(tick);
  }
  group.add(arcGroup);

  // 4. Pivoting sculpted metallic gold beam (ExtrudeGeometry) + tapered moving pointer needle
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, pivotY, 0);
  group.add(beamPivot);

  const beamShape = new THREE.Shape();
  beamShape.moveTo(-halfBeam - 0.18, -0.065);
  beamShape.quadraticCurveTo(-halfBeam * 0.55, -0.1, 0, -0.145);
  beamShape.quadraticCurveTo(halfBeam * 0.55, -0.1, halfBeam + 0.18, -0.065);
  beamShape.lineTo(halfBeam + 0.18, 0.065);
  beamShape.quadraticCurveTo(halfBeam * 0.55, 0.1, 0, 0.145);
  beamShape.quadraticCurveTo(-halfBeam * 0.55, 0.1, -halfBeam - 0.18, 0.065);
  beamShape.closePath();

  const beamGeo = new THREE.ExtrudeGeometry(beamShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 16,
  });
  beamGeo.translate(0, 0, -0.1);
  beamGeo.computeVertexNormals();

  const beamMat = createGoldMaterial('#D99B26', maxAniso);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.castShadow = true;
  beamMesh.receiveShadow = true;
  beamPivot.add(beamMesh);

  // Brass axle medallion at exact center pivot
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 24), brassMat);
  cap.rotation.x = Math.PI / 2;
  cap.castShadow = true;
  cap.receiveShadow = true;
  beamPivot.add(cap);

  // Tapered scale pointer needle via ExtrudeGeometry (rotates accurately with beam!)
  const needleShape = new THREE.Shape();
  needleShape.moveTo(0, -0.12);
  needleShape.quadraticCurveTo(0.085, 0.06, 0.012, 0.64);
  needleShape.lineTo(0, 0.72);
  needleShape.lineTo(-0.012, 0.64);
  needleShape.quadraticCurveTo(-0.085, 0.06, 0, -0.12);
  needleShape.closePath();

  const needleGeo = new THREE.ExtrudeGeometry(needleShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 14,
  });
  needleGeo.translate(0, 0, -0.02);
  needleGeo.computeVertexNormals();

  const pointerMat = createGoldMaterial('#F2B738', maxAniso);
  const needle = new THREE.Mesh(needleGeo, pointerMat);
  needle.position.set(0, 0, 0.06);
  needle.castShadow = true;
  needle.receiveShadow = true;
  beamPivot.add(needle);

  // 5. Concave warm ivory ceramic weighing pans mounted at beam tips (gold rims for Dragon City cohesion)
  const leftPan = createProceduralPan(0.95, '#D99B26', maxAniso);
  const leftPanMount = new THREE.Group();
  leftPanMount.position.set(-halfBeam, 0.16, 0);
  leftPanMount.add(leftPan.group);
  beamPivot.add(leftPanMount);

  const rightPan = createProceduralPan(0.95, '#D99B26', maxAniso);
  const rightPanMount = new THREE.Group();
  rightPanMount.position.set(halfBeam, 0.16, 0);
  rightPanMount.add(rightPan.group);
  beamPivot.add(rightPanMount);

  return {
    group,
    beamPivot,
    leftPanMount,
    rightPanMount,
    panFloorY: leftPan.floorY,
    beamMat,
    ringMat,
    pointerMat,
    centerTickMat,
  };
}

/* -------------------------------------------------------------------------- */
/*  6. Squishy Mascot Procedural Sculpting (Pillow Cheeks & Capsule Feet)     */
/* -------------------------------------------------------------------------- */

/**
 * Subdivided RoundedBoxGeometry mathematically sculpted with gentle pillow
 * fullness, cute puffy cheeks, soft belly curve, and grounded underside.
 */
export function createSquishyMascotBodyGeo(): THREE.BufferGeometry {
  const geo = new RoundedBoxGeometry(0.92, 0.86, 0.92, 8, 0.21);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.46; // approx -1..1
    const ny = y / 0.43;
    const nz = z / 0.46;

    // Gentle soft belly fullness lower down + subtle crown rounding near top
    const bellyWidth = 1 + 0.085 * Math.exp(-Math.pow((ny + 0.26) / 0.62, 2));
    const topTaper = ny > 0.25 ? 1 - 0.045 * Math.pow((ny - 0.25) / 0.75, 2) : 1;
    x *= bellyWidth * topTaper;
    z *= bellyWidth * topTaper;

    // Cute soft puffy cheeks protruding gently on the front-lower sides
    if (nz > 0.1) {
      const leftCheek = Math.exp(
        -(Math.pow((nx + 0.56) / 0.42, 2) + Math.pow((ny + 0.12) / 0.36, 2)),
      );
      const rightCheek = Math.exp(
        -(Math.pow((nx - 0.56) / 0.42, 2) + Math.pow((ny + 0.12) / 0.36, 2)),
      );
      const puff = (leftCheek + rightCheek) * 0.048 * Math.min(1, nz);
      z += puff;
      x += Math.sign(x) * puff * 0.45;
    }

    // Subtle soft pillow rounding along mid-faces
    const pillow = 0.022 * (1 - nx * nx * 0.4) * (1 - ny * ny * 0.4);
    z += Math.sign(z) * pillow * Math.abs(nz);

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Plump rounded CapsuleGeometry foot oriented forward with a softly flattened
 * sole so the mascot blends smoothly into the ground and body.
 */
export function createMascotFootGeo(): THREE.BufferGeometry {
  const geo = new THREE.CapsuleGeometry(0.11, 0.12, 10, 14);
  geo.rotateX(Math.PI / 2);
  geo.scale(1.04, 0.78, 1.0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < -0.058) {
      pos.setY(i, THREE.MathUtils.lerp(y, -0.068, 0.55));
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function retainActiveDigitGeometries(active: ReadonlySet<THREE.BufferGeometry>): void {
  for (const cache of [capsuleGeoCache, dotGeoCache]) {
    for (const [key, geometry] of cache) {
      if (!active.has(geometry)) {
        geometry.dispose();
        cache.delete(key);
      }
    }
  }
}
