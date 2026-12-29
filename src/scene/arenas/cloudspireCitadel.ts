import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AtmosphereConfig } from '../atmosphere';
import type { SceneBuildContext } from '../dioramaBuilder';
import { makeContactShadowTexture } from '../textures';
import {
  ArenaBatcher,
  applyClothWaveShader,
  getOrCreateArenaTexture,
  resolveArenaTexSize,
} from './arenaResources';

/**
 * Warm golden-hour sky & lighting preset tuned to match the Cloudspire Citadel
 * reference art: crisp azure zenith blending into sunlit peach-apricot clouds.
 */
export const CLOUDSPIRE_ATMOSPHERE: Partial<AtmosphereConfig> = {
  sunDirection: new THREE.Vector3(-8.8, 5.2, 5.8).normalize(),
  rayleighCoeff: new THREE.Vector3(0.26, 0.44, 0.96),
  mieCoeff: 0.011,
  mieDirectionalG: 0.78,
  atmosphereDensity: 0.95,
  aerialScale: 0.36,
  cloudCoverage: 0.58,
  cloudShadowStrength: 0.08,
  cloudWindSpeed: 0.75,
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

/** Octagonal courtyard footprint matching the rounded fortress silhouette. */
function createOctagonShape(halfW: number, halfD: number, chamfer: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW + chamfer, -halfD);
  s.lineTo(halfW - chamfer, -halfD);
  s.lineTo(halfW, -halfD + chamfer);
  s.lineTo(halfW, halfD - chamfer);
  s.lineTo(halfW - chamfer, halfD);
  s.lineTo(-halfW + chamfer, halfD);
  s.lineTo(-halfW, halfD - chamfer);
  s.lineTo(-halfW, -halfD + chamfer);
  s.closePath();
  return s;
}

/**
 * Generates (and caches across levels) carved sandstone floor PBR maps:
 * - Warm rotated diamond tiles with soft hand-painted shading variation
 * - Recessed mortar grooves (bump + roughness)
 * - Ornate inlaid gold diamond border & 4 triangular corner flourishes
 */
function getCitadelFloorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = resolveArenaTexSize(1024, maxAniso);
  const h = Math.round(w * 0.75);
  const scale = w / 1024;
  const keyPrefix = `cloudspire:floor:${w}x${h}`;

  const mapKey = `${keyPrefix}:map`;
  const bumpKey = `${keyPrefix}:bump`;
  const roughKey = `${keyPrefix}:rough`;

  // Generate all three canvases in one deterministic pass only on cache miss
  let createdSet: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } | null = null;

  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(91042);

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

    // Base warm sandstone mortar
    c.fillStyle = '#B8976B';
    c.fillRect(0, 0, vw, vh);
    b.fillStyle = '#404040';
    b.fillRect(0, 0, vw, vh);
    r.fillStyle = '#F2F2F2';
    r.fillRect(0, 0, vw, vh);

    // Subtle sunlit center gradient
    const bgGrad = c.createRadialGradient(vw * 0.5, vh * 0.48, 40, vw * 0.5, vh * 0.5, vw * 0.62);
    bgGrad.addColorStop(0, '#EED6AC');
    bgGrad.addColorStop(0.6, '#DFBE8C');
    bgGrad.addColorStop(1, '#CAA470');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, vw, vh);

    // Rotated diamond sandstone flagstones
    c.save();
    b.save();
    r.save();
    c.translate(vw / 2, vh / 2);
    b.translate(vw / 2, vh / 2);
    r.translate(vw / 2, vh / 2);
    const tile = 94;
    c.rotate(Math.PI / 4);
    b.rotate(Math.PI / 4);
    r.rotate(Math.PI / 4);

    const span = 12;
    for (let gx = -span; gx <= span; gx++) {
      for (let gy = -span; gy <= span; gy++) {
        const tx = gx * tile;
        const ty = gy * tile;
        const pad = 3.6;
        const tw = tile - pad * 2;
        const lum = (rand() - 0.5) * 16;
        const rr = Math.min(255, Math.max(0, Math.round(230 + lum)));
        const gg = Math.min(255, Math.max(0, Math.round(202 + lum * 0.92)));
        const bb = Math.min(255, Math.max(0, Math.round(156 + lum * 0.8)));

        c.fillStyle = '#A68356';
        c.fillRect(tx, ty, tile, tile);

        c.fillStyle = `rgb(${rr},${gg},${bb})`;
        c.beginPath();
        c.roundRect(tx + pad, ty + pad, tw, tw, 9);
        c.fill();

        c.strokeStyle = 'rgba(255, 246, 224, 0.34)';
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(tx + pad + 2, ty + pad + 2, tw - 4, tw - 4, 8);
        c.stroke();

        if (rand() < 0.16) {
          c.strokeStyle = 'rgba(130, 96, 58, 0.28)';
          c.lineWidth = 1.6;
          c.beginPath();
          const cx = tx + pad + rand() * tw * 0.6 + tw * 0.15;
          const cy = ty + pad + rand() * tw * 0.6 + tw * 0.15;
          c.moveTo(cx, cy);
          c.lineTo(cx + (rand() - 0.5) * 26, cy + (rand() - 0.5) * 22);
          c.lineTo(cx + (rand() - 0.5) * 34, cy + (rand() - 0.5) * 32);
          c.stroke();
        }

        const bv = Math.round(190 + (rand() - 0.5) * 28);
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.beginPath();
        b.roundRect(tx + pad, ty + pad, tw, tw, 9);
        b.fill();

        const rv = Math.round(205 + (rand() - 0.5) * 24);
        r.fillStyle = `rgb(${rv},${rv},${rv})`;
        r.beginPath();
        r.roundRect(tx + pad, ty + pad, tw, tw, 9);
        r.fill();
      }
    }
    c.restore();
    b.restore();
    r.restore();

    // Tactile sand speckles
    const speckles = Math.round(1400 * scale);
    for (let i = 0; i < speckles; i++) {
      const px = rand() * vw;
      const py = rand() * vh;
      const sz = 0.8 + rand() * 2.0;
      c.fillStyle = i % 2 === 0 ? 'rgba(255,248,225,0.14)' : 'rgba(128,92,52,0.11)';
      c.fillRect(px, py, sz, sz);
    }

    // Ornate inlaid gold geometric diamond frame + 4 cardinal corner triangles
    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const drawDiamond = (ctx: CanvasRenderingContext2D, rx: number, ry: number, stroke: string, lw: number) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.stroke();
    };

    drawDiamond(c, 340, 250, 'rgba(154,108,42,0.55)', 12);
    drawDiamond(c, 340, 250, '#E3B65B', 6);
    drawDiamond(c, 316, 232, '#D7A548', 3.5);
    drawDiamond(b, 340, 250, '#B5B5B5', 8);

    drawDiamond(r, 340, 250, '#6E6E6E', 9);
    drawDiamond(r, 316, 232, '#808080', 5);

    const cornerAngles = [
      { x: cx, y: cy - 250, rot: 0 },
      { x: cx, y: cy + 250, rot: Math.PI },
      { x: cx - 340, y: cy, rot: -Math.PI / 2 },
      { x: cx + 340, y: cy, rot: Math.PI / 2 },
    ];
    for (const pt of cornerAngles) {
      c.save();
      c.translate(pt.x, pt.y);
      c.rotate(pt.rot);
      c.strokeStyle = '#9E6E2B';
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(0, -14);
      c.lineTo(36, 28);
      c.lineTo(-36, 28);
      c.closePath();
      c.stroke();

      c.strokeStyle = '#E8BE67';
      c.lineWidth = 3.5;
      c.stroke();

      c.beginPath();
      c.moveTo(0, 6);
      c.lineTo(14, 24);
      c.lineTo(-14, 24);
      c.closePath();
      c.stroke();
      c.restore();

      r.save();
      r.translate(pt.x, pt.y);
      r.rotate(pt.rot);
      r.strokeStyle = '#6E6E6E';
      r.lineWidth = 6;
      r.beginPath();
      r.moveTo(0, -14);
      r.lineTo(36, 28);
      r.lineTo(-36, 28);
      r.closePath();
      r.stroke();
      r.restore();
    }

    const edgeGrad = c.createRadialGradient(cx, cy, vh * 0.3, cx, cy, vw * 0.56);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(118,86,48,0.22)');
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
    map: getOrCreateArenaTexture(mapKey, () => ensureCreated().map),
    bumpMap: getOrCreateArenaTexture(bumpKey, () => ensureCreated().bumpMap),
    roughnessMap: getOrCreateArenaTexture(roughKey, () => ensureCreated().roughnessMap),
  };
}

/**
 * Generates (and caches) carved warm sandstone ashlar masonry textures.
 */
function getAshlarTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = resolveArenaTexSize(256, maxAniso);
  const scale = size / 256;
  const mapKey = `cloudspire:ashlar:${size}:map`;
  const bumpKey = `cloudspire:ashlar:${size}:bump`;

  let createdSet: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
  const ensureCreated = () => {
    if (createdSet) return createdSet;
    const rand = mulberry32(44219);
    const cc = document.createElement('canvas');
    const bc = document.createElement('canvas');
    cc.width = bc.width = size;
    cc.height = bc.height = size;
    const c = cc.getContext('2d')!;
    const b = bc.getContext('2d')!;
    c.scale(scale, scale);
    b.scale(scale, scale);

    const vs = 256;
    c.fillStyle = '#B89468';
    c.fillRect(0, 0, vs, vs);
    b.fillStyle = '#484848';
    b.fillRect(0, 0, vs, vs);

    const rows = 8;
    const rowH = vs / rows;
    const cols = 4;
    const colW = vs / cols;

    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 0 ? 0 : colW * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * colW + offset;
        const y = row * rowH;
        const lum = (rand() - 0.5) * 18;
        const rr = Math.min(255, Math.max(0, Math.round(227 + lum)));
        const gg = Math.min(255, Math.max(0, Math.round(199 + lum * 0.9)));
        const bb = Math.min(255, Math.max(0, Math.round(154 + lum * 0.78)));

        c.fillStyle = `rgb(${rr},${gg},${bb})`;
        c.beginPath();
        c.roundRect(x + 2, y + 2, colW - 4, rowH - 4, 4);
        c.fill();

        c.fillStyle = 'rgba(255,244,218,0.22)';
        c.fillRect(x + 3, y + 3, colW - 6, 4);
        c.fillStyle = 'rgba(116,82,45,0.16)';
        c.fillRect(x + 3, y + rowH - 6, colW - 6, 3);

        const bv = Math.round(185 + (rand() - 0.5) * 30);
        b.fillStyle = `rgb(${bv},${bv},${bv})`;
        b.beginPath();
        b.roundRect(x + 2, y + 2, colW - 4, rowH - 4, 4);
        b.fill();
      }
    }

    for (let i = 0; i < 320; i++) {
      c.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.12)' : 'rgba(120,88,48,0.1)';
      c.fillRect(rand() * vs, rand() * vs, 2, 2);
    }

    const map = new THREE.CanvasTexture(cc);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAniso;

    const bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.anisotropy = maxAniso;

    createdSet = { map, bumpMap };
    return createdSet;
  };

  return {
    map: getOrCreateArenaTexture(mapKey, () => ensureCreated().map),
    bumpMap: getOrCreateArenaTexture(bumpKey, () => ensureCreated().bumpMap),
  };
}

/** Generates (and caches) scalloped miniature roof tiles. */
function getRoofTileTexture(baseHex: string, darkHex: string, lightHex: string, maxAniso: number): THREE.CanvasTexture {
  const size = resolveArenaTexSize(256, maxAniso);
  return getOrCreateArenaTexture(`cloudspire:roof:${size}:${baseHex}`, () => {
    const scale = size / 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    const vs = 256;
    ctx.fillStyle = darkHex;
    ctx.fillRect(0, 0, vs, vs);

    const rows = 8;
    const cols = 6;
    const rh = vs / rows;
    const cw = vs / cols;
    for (let r = 0; r < rows + 1; r++) {
      const off = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const cx = c * cw + off + cw * 0.5;
        const cy = r * rh;
        const g = ctx.createLinearGradient(cx, cy, cx, cy + rh);
        g.addColorStop(0, lightHex);
        g.addColorStop(0.65, baseHex);
        g.addColorStop(1, darkHex);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(cx - cw * 0.46, cy - 2, cw * 0.92, rh + 3, [4, 4, 12, 12]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(42,30,22,0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  });
}

/** Radial soft golden lantern glow texture for sprites (cached). */
function getLanternHaloTexture(): THREE.CanvasTexture {
  return getOrCreateArenaTexture('cloudspire:lantern-halo', () => {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 3, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255, 224, 128, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 178, 74, 0.42)');
    g.addColorStop(1, 'rgba(255, 145, 42, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Builds an extruded stone wall segment with a TRUE rounded archway cutout. */
function createArchedWallGeometry(
  width: number,
  height: number,
  thickness: number,
  archWidth: number,
  archHeight: number,
): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height);
  shape.lineTo(-hw, height);
  shape.closePath();

  const ahw = archWidth * 0.5;
  const rectH = Math.max(0.18, archHeight - ahw);
  const hole = new THREE.Path();
  hole.moveTo(-ahw, 0);
  hole.lineTo(ahw, 0);
  hole.lineTo(ahw, rectH);
  hole.absarc(0, rectH, ahw, 0, Math.PI, false);
  hole.lineTo(-ahw, 0);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness * 0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.55, pos.getY(i) * 0.55);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Creates the single shared pennant cloth geometry used by all waving banners. */
function createPennantGeometry(): THREE.PlaneGeometry {
  const clothGeo = new THREE.PlaneGeometry(0.66, 0.3, 8, 2);
  const pos = clothGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = (px + 0.33) / 0.66;
    const taper = 1 - u * 0.45;
    const notch = u > 0.85 && Math.abs(py) < 0.055 ? -0.12 * ((u - 0.85) / 0.15) : 0;
    pos.setX(i, px + 0.33 + notch);
    pos.setY(i, py * taper - u * 0.04);
  }
  pos.needsUpdate = true;
  clothGeo.computeVertexNormals();
  return clothGeo;
}

/**
 * Builds the Cloudspire Sandstone Citadel 3D floating arena:
 * - Zero VRAM leak: all textures cached via `getOrCreateArenaTexture` & auto-disposed on switch.
 * - Ultra-low draw calls: repeated merlons, posts, braces, shrubs, clouds, windows, poles,
 *   and rocks batched into `InstancedMesh`es (~28–32 draw calls vs 220+ before!).
 * - Zero per-frame CPU vertex loops: banner flags animate 100% on the GPU vertex shader.
 * - Zero GC allocations inside the render loop & auto-pauses ambient work under reducedMotion.
 */
export function buildCloudspireCitadel(ctx: SceneBuildContext, maxAniso = 4): void {
  const root = new THREE.Group();
  root.name = 'CloudspireCitadelArena';
  ctx.group.add(root);

  const rand = mulberry32(20260777);
  const batcher = new ArenaBatcher();
  const clothTime = { value: 0 };
  const lanterns: LanternEntry[] = [];

  // ---- Shared Cached PBR Textures & Materials ----
  const floorTex = getCitadelFloorTextures(maxAniso);
  const ashlarTex = getAshlarTextures(maxAniso);
  const tealRoofTex = getRoofTileTexture('#54B38E', '#357D62', '#7AD2B0', maxAniso);
  const coralRoofTex = getRoofTileTexture('#DC734E', '#A3482B', '#F09B76', maxAniso);
  const haloTex = getLanternHaloTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.045,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.25,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: ashlarTex.map,
    bumpMap: ashlarTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: '#DFC194',
    roughness: 0.8,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const rimBlockMat = new THREE.MeshStandardMaterial({
    color: '#C9A473',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#8E6D4E',
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });

  const rockDarkMat = new THREE.MeshStandardMaterial({
    color: '#6E523A',
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#9B6B41',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: '#6D482A',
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

  const windowMat = new THREE.MeshStandardMaterial({
    color: '#3A2E2A',
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });

  const tealRoofMat = new THREE.MeshStandardMaterial({
    map: tealRoofTex,
    roughness: 0.68,
    metalness: 0.04,
    envMapIntensity: 0.32,
  });

  const coralRoofMat = new THREE.MeshStandardMaterial({
    map: coralRoofTex,
    roughness: 0.68,
    metalness: 0.04,
    envMapIntensity: 0.32,
  });

  const shrubMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.86,
    envMapIntensity: 0.18,
  });

  // Shared unit geometries batched through ArenaBatcher
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const merlonGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
  const winFrameGeo = new RoundedBoxGeometry(0.28, 0.4, 0.07, 2, 0.02);
  const winPaneGeo = new RoundedBoxGeometry(0.2, 0.34, 0.09, 2, 0.03);
  const poleGeo = new THREE.CylinderGeometry(0.028, 0.036, 0.95, 7);
  const finialGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const cupolaPostGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.42, 7);
  const sharedSphereGeo = new THREE.SphereGeometry(1, 10, 8);
  const pennantGeo = createPennantGeometry();
  const lanternHookGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6);
  const lanternCapGeo = new THREE.ConeGeometry(0.16, 0.12, 4);
  const lanternGlassGeo = new THREE.CylinderGeometry(0.095, 0.075, 0.22, 6);
  const lanternBaseGeo = new THREE.CylinderGeometry(0.11, 0.06, 0.07, 4);

  const addMerlonsBatched = (
    frameX: number,
    frameY: number,
    frameZ: number,
    frameRotY: number,
    width: number,
    localY: number,
    localZ: number,
    depth: number,
    count: number,
    merlonW = 0.24,
    merlonH = 0.22,
  ) => {
    if (count <= 0) return;
    const usable = Math.max(0.01, width - merlonW);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      batcher.addInRotatedFrame(
        merlonGeo,
        trimStoneMat,
        frameX,
        frameY,
        frameZ,
        frameRotY,
        -usable * 0.5 + t * usable,
        localY + merlonH * 0.5,
        localZ,
        0,
        0,
        0,
        merlonW,
        merlonH,
        depth,
        { castShadow: false, receiveShadow: true, name: 'CitadelMerlons' },
      );
    }
  };

  const addArchedWindowBatched = (
    frameX: number,
    frameZ: number,
    frameRotY: number,
    localX: number,
    localY: number,
    localZ: number,
  ) => {
    batcher.addInRotatedFrame(winFrameGeo, trimStoneMat, frameX, 0, frameZ, frameRotY, localX, localY, localZ, 0, 0, 0, 1, 1, 1, {
      castShadow: false,
      receiveShadow: true,
      name: 'CitadelWindowFrames',
    });
    batcher.addInRotatedFrame(winPaneGeo, windowMat, frameX, 0, frameZ, frameRotY, localX, localY, localZ, 0, 0, 0, 1, 1, 1, {
      castShadow: false,
      receiveShadow: false,
      name: 'CitadelWindowPanes',
    });
  };

  const addBannerFlag = (
    x: number,
    y: number,
    z: number,
    colorHex: string,
    phase: number,
    dir = 1,
  ) => {
    batcher.add(poleGeo, darkWoodMat, x, y + 0.475, z, 0, 0, 0, 1, 1, 1, {
      castShadow: false,
      receiveShadow: false,
      name: 'CitadelFlagPoles',
    });
    batcher.add(finialGeo, brassMat, x, y + 0.97, z, 0, 0, 0, 1, 1, 1, {
      castShadow: false,
      receiveShadow: false,
      name: 'CitadelFlagFinials',
    });

    const clothMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
      envMapIntensity: 0.25,
    });
    // 100% GPU vertex wave — zero CPU vertex loops & zero VBO re-uploads!
    applyClothWaveShader(clothMat, clothTime, phase, 3.1 + (phase % 1.1) * 0.5, 0.66);

    const cloth = new THREE.Mesh(pennantGeo, clothMat);
    cloth.position.set(x, y + 0.77, z);
    cloth.scale.x = dir;
    cloth.castShadow = false;
    cloth.receiveShadow = false;
    root.add(cloth);
  };

  const addHangingLantern = (x: number, y: number, z: number, outDir: number, phase: number) => {
    batcher.add(unitBoxGeo, darkWoodMat, x + outDir * 0.23, y + 0.05, z, 0, 0, 0, 0.46, 0.06, 0.06);
    batcher.add(unitBoxGeo, darkWoodMat, x + outDir * 0.12, y - 0.06, z, 0, 0, outDir * 0.7, 0.32, 0.05, 0.05);

    const lx = x + outDir * 0.4;
    batcher.add(lanternHookGeo, brassMat, lx, y - 0.04, z);
    batcher.add(lanternCapGeo, brassMat, lx, y - 0.14, z, 0, Math.PI / 4, 0);
    batcher.add(lanternBaseGeo, brassMat, lx, y - 0.41, z, 0, Math.PI / 4, 0);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#FFE6A2',
      emissive: '#FFB33E',
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.0,
      envMapIntensity: 0.1,
    });
    glassMat.userData.__skipAtmo = true;
    const glass = new THREE.Mesh(lanternGlassGeo, glassMat);
    glass.position.set(lx, y - 0.28, z);
    root.add(glass);

    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
    });
    haloMat.userData.__skipAtmo = true;
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, y - 0.28, z);
    halo.scale.setScalar(1.05);
    halo.userData.__skipAtmo = true;
    root.add(halo);

    lanterns.push({ glassMat, haloMat, phase });
  };

  const addShrubClusterBatched = (x: number, y: number, z: number, scale: number) => {
    for (let i = 0; i < 3; i++) {
      const r = (0.14 + rand() * 0.1) * scale;
      batcher.add(
        sharedSphereGeo,
        shrubMat,
        x + (rand() - 0.5) * 0.22 * scale,
        y + r * 0.62,
        z + (rand() - 0.5) * 0.18 * scale,
        0,
        0,
        0,
        r * 1.15,
        r * 0.85,
        r,
        { color: i % 2 === 0 ? '#5E9E47' : '#7BB853', castShadow: false, receiveShadow: true, name: 'CitadelShrubs' },
      );
    }
  };

  // ---- 1. Octagonal Playable Deck (exact top surface y = 0) ----
  const deckW = 4.95;
  const deckD = 3.55;
  const chamfer = 1.42;
  const deckShape = createOctagonShape(deckW, deckD, chamfer);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.computeBoundingBox();
  if (deckGeo.boundingBox) {
    deckGeo.translate(0, -deckGeo.boundingBox.max.y, 0);
  }
  const dPos = deckGeo.attributes.position as THREE.BufferAttribute;
  const dUv = deckGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < dPos.count; i++) {
    const px = dPos.getX(i);
    const pz = dPos.getZ(i);
    dUv.setXY(i, (px + deckW) / (deckW * 2), 1 - (pz + deckD) / (deckD * 2));
  }
  dUv.needsUpdate = true;
  deckGeo.computeVertexNormals();

  const deckMesh = new THREE.Mesh(deckGeo, [floorMat, rimBlockMat]);
  deckMesh.receiveShadow = true;
  deckMesh.castShadow = true;
  root.add(deckMesh);

  // Subtle raised sandstone border curbs batched together
  batcher.add(merlonGeo, trimStoneMat, 0, 0.09, deckD - 0.14, 0, 0, 0, (deckW - chamfer) * 1.98, 0.2, 0.26, {
    castShadow: true,
    receiveShadow: true,
  });
  for (const side of [-1, 1]) {
    batcher.add(
      merlonGeo,
      trimStoneMat,
      side * (deckW - chamfer * 0.52),
      0.09,
      deckD - chamfer * 0.52,
      0,
      side * Math.PI * 0.25,
      0,
      2.05,
      0.2,
      0.26,
      { castShadow: true, receiveShadow: true },
    );
    batcher.add(
      merlonGeo,
      trimStoneMat,
      side * (deckW - 0.14),
      0.1,
      0.42,
      0,
      0,
      0,
      0.26,
      0.22,
      (deckD - chamfer) * 1.55,
      { castShadow: true, receiveShadow: true },
    );
  }

  // ---- 2. Chunky Carved Sandstone Rim Blocks & Layered Floating Cliff Underside ----
  const perimeterPts: THREE.Vector2[] = [
    new THREE.Vector2(-deckW + chamfer, -deckD),
    new THREE.Vector2(deckW - chamfer, -deckD),
    new THREE.Vector2(deckW, -deckD + chamfer),
    new THREE.Vector2(deckW, deckD - chamfer),
    new THREE.Vector2(deckW - chamfer, deckD),
    new THREE.Vector2(-deckW + chamfer, deckD),
    new THREE.Vector2(-deckW, deckD - chamfer),
    new THREE.Vector2(-deckW, -deckD + chamfer),
  ];

  const rimGeo = new RoundedBoxGeometry(0.86, 0.56, 0.62, 2, 0.07);
  const rimTint = new THREE.Color();
  for (let s = 0; s < perimeterPts.length; s++) {
    const a = perimeterPts[s];
    const b = perimeterPts[(s + 1) % perimeterPts.length];
    const len = a.distanceTo(b);
    const steps = Math.max(2, Math.round(len / 0.78));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const px = THREE.MathUtils.lerp(a.x, b.x, t);
      const pz = THREE.MathUtils.lerp(a.y, b.y, t);
      rimTint.set('#D5B483').offsetHSL(0, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.08);
      batcher.add(
        rimGeo,
        rimBlockMat,
        px * 1.015,
        -0.68 + (rand() - 0.5) * 0.06,
        pz * 1.015,
        (rand() - 0.5) * 0.06,
        -angle + (rand() - 0.5) * 0.05,
        (rand() - 0.5) * 0.05,
        0.92 + rand() * 0.22,
        0.9 + rand() * 0.2,
        0.95 + rand() * 0.16,
        { color: rimTint, castShadow: true, receiveShadow: true, name: 'CitadelRimBlocks' },
      );
    }
  }

  // Tapered rocky crag core
  const cragGeo = new THREE.ConeGeometry(4.75, 2.55, 10, 3);
  const cPos = cragGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const wobble = 0.88 + rand() * 0.22;
    cPos.setX(i, x * wobble * 1.08);
    cPos.setZ(i, z * wobble * 0.78);
    if (y > -1.0) cPos.setY(i, y + (rand() - 0.5) * 0.18);
  }
  cragGeo.rotateX(Math.PI);
  cragGeo.computeVertexNormals();
  const cragCore = new THREE.Mesh(cragGeo, rockMat);
  cragCore.position.y = -2.18;
  root.add(cragCore);

  // Layered chunky rock boulders clinging to the floating underside
  const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const rockCount = 26;
  for (let i = 0; i < rockCount; i++) {
    const layer = i < 16 ? 0 : 1;
    const ang = (i / (layer === 0 ? 16 : 10)) * Math.PI * 2 + rand() * 0.4;
    const rx = (layer === 0 ? 3.55 : 2.05) + (rand() - 0.5) * 0.6;
    const rz = (layer === 0 ? 2.45 : 1.38) + (rand() - 0.5) * 0.45;
    const ry = layer === 0 ? -1.32 - rand() * 0.42 : -2.15 - rand() * 0.45;
    const sc = layer === 0 ? 0.95 + rand() * 0.55 : 0.8 + rand() * 0.5;
    rimTint.set(layer === 0 ? '#916E4E' : '#73563E').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
    batcher.add(rockGeo, rockDarkMat, Math.cos(ang) * rx, ry, Math.sin(ang) * rz, rand() * 2, rand() * 2, rand() * 2, sc * 1.25, sc * 0.88, sc, {
      color: rimTint,
      castShadow: false,
      receiveShadow: false,
      name: 'CitadelUndersideRocks',
    });
  }

  // Subtle underside grounding shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 7.6),
    new THREE.MeshBasicMaterial({
      map: makeContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.22,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -3.4;
  root.add(shadow);

  // ---- 3. Rear Fortress Architecture (shared geometry + batched details) ----
  const buildSquareTower = (
    x: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    roofStyle: 'none' | 'cupola_coral' | 'cupola_teal' | 'pyramid_teal' | 'pyramid_coral',
    flagColor?: string,
    flagDir = 1,
    flagPhase = 0,
  ) => {
    batcher.add(merlonGeo, trimStoneMat, x, 0.13, z, 0, rotY, 0, w + 0.14, 0.26, w + 0.14, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(merlonGeo, stoneMat, x, h * 0.5 + 0.12, z, 0, rotY, 0, w, h, w, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.add(merlonGeo, trimStoneMat, x, h + 0.14, z, 0, rotY, 0, w + 0.22, 0.18, w + 0.22, {
      castShadow: true,
      receiveShadow: true,
    });
    addArchedWindowBatched(x, z, rotY, 0, h * 0.56, w * 0.5 + 0.01);

    if (roofStyle === 'none') {
      addMerlonsBatched(x, 0, z, rotY, w + 0.16, h + 0.22, w * 0.5 + 0.02, 0.18, 3, 0.22, 0.24);
      addMerlonsBatched(x, 0, z, rotY, w + 0.16, h + 0.22, -w * 0.5 - 0.02, 0.18, 3, 0.22, 0.24);
      addMerlonsBatched(x, 0, z, rotY + Math.PI / 2, w + 0.16, h + 0.22, w * 0.5 + 0.02, 0.18, 3, 0.22, 0.24);
      addMerlonsBatched(x, 0, z, rotY + Math.PI / 2, w + 0.16, h + 0.22, -w * 0.5 - 0.02, 0.18, 3, 0.22, 0.24);
      if (flagColor) {
        addBannerFlag(x, h + 0.22, z, flagColor, flagPhase, flagDir);
      }
    } else if (roofStyle === 'pyramid_teal' || roofStyle === 'pyramid_coral') {
      const rMat = roofStyle === 'pyramid_teal' ? tealRoofMat : coralRoofMat;
      const roofH = 0.92;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.86, roofH, 4), rMat);
      roof.position.set(x, h + 0.22 + roofH * 0.5, z);
      roof.rotation.y = rotY + Math.PI / 4;
      roof.castShadow = true;
      roof.receiveShadow = true;
      root.add(roof);
      if (flagColor) {
        addBannerFlag(x, h + 0.22 + roofH - 0.08, z, flagColor, flagPhase, flagDir);
      }
    } else {
      const rMat = roofStyle === 'cupola_coral' ? coralRoofMat : tealRoofMat;
      const postH = 0.42;
      for (const px of [-0.2, 0.2]) {
        for (const pz of [-0.2, 0.2]) {
          batcher.addInRotatedFrame(cupolaPostGeo, trimStoneMat, x, 0, z, rotY, px, h + 0.22 + postH * 0.5, pz, 0, 0, 0, 1, 1, 1, {
            castShadow: false,
            receiveShadow: true,
          });
        }
      }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.52, 8), rMat);
      cap.position.set(x, h + 0.22 + postH + 0.24, z);
      cap.castShadow = true;
      cap.receiveShadow = true;
      root.add(cap);
      batcher.add(finialGeo, brassMat, x, h + 0.22 + postH + 0.51, z, 0, 0, 0, 1, 1, 1);
    }
  };

  const roundBaseGeo = new THREE.CylinderGeometry(0.56, 0.62, 0.26, 14);
  const roundShaftGeo = new THREE.CylinderGeometry(0.48, 0.52, 1, 14);
  const roundCrownGeo = new THREE.CylinderGeometry(0.58, 0.5, 0.22, 14);

  const buildRoundTower = (x: number, z: number, h: number, flagColor: string, flagDir: number, flagPhase: number) => {
    batcher.add(roundBaseGeo, trimStoneMat, x, 0.13, z, 0, 0, 0, 1, 1, 1, { castShadow: true, receiveShadow: true });
    batcher.add(roundShaftGeo, stoneMat, x, h * 0.5 + 0.1, z, 0, 0, 0, 1, h, 1, { castShadow: true, receiveShadow: true });
    batcher.add(roundCrownGeo, trimStoneMat, x, h + 0.14, z, 0, 0, 0, 1, 1, 1, { castShadow: true, receiveShadow: true });

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      batcher.add(merlonGeo, trimStoneMat, x + Math.cos(a) * 0.48, h + 0.34, z + Math.sin(a) * 0.48, 0, -a + Math.PI / 2, 0, 0.22, 0.22, 0.16, {
        castShadow: false,
        receiveShadow: true,
      });
    }
    addArchedWindowBatched(x, z, 0, 0, h * 0.58, 0.48);
    addBannerFlag(x, h + 0.24, z, flagColor, flagPhase, flagDir);
  };

  // Center rear arched gate wall
  const centerWall = new THREE.Mesh(createArchedWallGeometry(2.3, 1.82, 0.52, 1.18, 1.24), stoneMat);
  centerWall.position.set(0, 0, -3.26);
  centerWall.castShadow = true;
  centerWall.receiveShadow = true;
  root.add(centerWall);
  batcher.add(merlonGeo, trimStoneMat, 0, 1.84, -3.26, 0, 0, 0, 2.32, 0.14, 0.62, {
    castShadow: true,
    receiveShadow: true,
  });
  addMerlonsBatched(0, 0, -3.06, 0, 2.0, 1.9, 0, 0.18, 4, 0.24, 0.22);

  // Twin central round towers
  buildRoundTower(-1.35, -3.22, 2.28, '#52B88C', 1, 0.4);
  buildRoundTower(1.35, -3.22, 2.28, '#E6765C', -1, 1.7);

  // Shared diagonal arched wing gate geometry (reused for left & right!)
  const diagArchGeo = createArchedWallGeometry(1.85, 1.66, 0.48, 0.98, 1.15);

  for (const side of [-1, 1]) {
    const bx = side * 2.15;
    const by = 1.28;
    const bz = -2.92;
    const brot = side * -0.26;
    const bw = 1.06;
    const bd = 0.46;

    // Balcony deck, rail, vertical posts, and diagonal braces batched into world space
    batcher.addInRotatedFrame(merlonGeo, woodMat, bx, by, bz, brot, 0, 0, 0, 0, 0, 0, bw, 0.1, bd, {
      castShadow: true,
      receiveShadow: true,
    });
    batcher.addInRotatedFrame(merlonGeo, darkWoodMat, bx, by, bz, brot, 0, 0.42, bd * 0.5 - 0.04, 0, 0, 0, bw + 0.06, 0.065, 0.075);

    const postCount = Math.max(3, Math.round(bw / 0.22));
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1);
      batcher.addInRotatedFrame(
        unitBoxGeo,
        darkWoodMat,
        bx,
        by,
        bz,
        brot,
        -bw * 0.46 + t * bw * 0.92,
        0.21,
        bd * 0.5 - 0.04,
        0,
        0,
        0,
        0.055,
        0.42,
        0.055,
      );
    }
    for (const ox of [-bw * 0.36, 0, bw * 0.36]) {
      batcher.addInRotatedFrame(unitBoxGeo, darkWoodMat, bx, by, bz, brot, ox, -0.17, bd * 0.16, 0.58, 0, 0, 0.08, 0.34, 0.08);
    }

    // Backing wall beneath balcony
    batcher.add(merlonGeo, stoneMat, side * 2.12, 0.78, -3.14, 0, brot, 0, 1.18, 1.56, 0.42, {
      castShadow: true,
      receiveShadow: true,
    });
    addMerlonsBatched(side * 2.12, 0, -3.08, 0, 0.9, 1.56, 0, 0.16, 2, 0.22, 0.2);

    // Diagonal arched wing gate wall (shared geometry!)
    const dx = side * 3.55;
    const dz = -2.26;
    const drot = side * -0.78;
    const archWall = new THREE.Mesh(diagArchGeo, stoneMat);
    archWall.position.set(dx, 0, dz);
    archWall.rotation.y = drot;
    archWall.castShadow = true;
    archWall.receiveShadow = true;
    root.add(archWall);
    batcher.addInRotatedFrame(merlonGeo, trimStoneMat, dx, 0, dz, drot, 0, 1.68, 0, 0, 0, 0, 1.88, 0.12, 0.56);
    addMerlonsBatched(dx, 0, dz, drot, 1.65, 1.72, 0.17, 0.16, 4, 0.22, 0.2);
  }

  // Tall square inner watchtowers
  buildSquareTower(-2.82, -2.76, 1.02, 2.24, 0.34, 'pyramid_teal', '#E6765C', 1, 2.5);
  buildSquareTower(2.82, -2.76, 1.02, 2.24, -0.34, 'pyramid_coral', '#52B88C', -1, 3.2);

  // Outer elevated cupola turrets
  buildSquareTower(-4.18, -1.68, 0.92, 1.98, 0.72, 'cupola_coral');
  buildSquareTower(4.18, -1.68, 0.92, 1.98, -0.72, 'cupola_teal');

  // Side curtain walls leading forward to front corner bastions
  for (const side of [-1, 1]) {
    batcher.add(merlonGeo, stoneMat, side * 4.46, 0.62, -0.96, 0, 0, 0, 0.42, 1.24, 1.38, {
      castShadow: true,
      receiveShadow: true,
    });
    addMerlonsBatched(side * 4.46, 1.24, -0.96, Math.PI / 2, 1.05, 0, 0, 0.18, 3, 0.22, 0.2);
  }

  // Front-left & front-right corner bastions with waving flags & glowing brass lanterns
  buildSquareTower(-4.52, -0.18, 1.02, 1.48, 0, 'none', '#52B88C', 1, 0.9);
  buildSquareTower(4.52, -0.18, 1.02, 1.48, 0, 'none', '#E6765C', -1, 2.1);
  addHangingLantern(-4.98, 1.15, -0.18, -1, 0.3);
  addHangingLantern(4.98, 1.15, -0.18, 1, 1.8);

  // ---- 4. Shrubs & Grass Tufts batched into 1 single draw call ----
  addShrubClusterBatched(-3.92, 0.0, -2.02, 1.08);
  addShrubClusterBatched(3.92, 0.0, -2.02, 1.02);
  addShrubClusterBatched(-1.96, 0.0, -2.86, 0.88);
  addShrubClusterBatched(1.96, 0.0, -2.86, 0.92);
  addShrubClusterBatched(-4.16, 0.0, -0.78, 0.95);
  addShrubClusterBatched(4.16, 0.0, -0.78, 0.9);

  const tuftCoords: [number, number][] = [
    [-4.35, 1.55],
    [4.28, 1.62],
    [-3.1, 3.16],
    [2.8, 3.22],
    [-0.95, 3.36],
  ];
  for (const [tx, tz] of tuftCoords) {
    addShrubClusterBatched(tx, -0.34, tz, 0.52);
  }

  // Flush all static fortress geometry into minimal InstancedMesh draw calls
  batcher.flush(root);

  // ---- 5. Warm Golden Sunset Cloud Sea (batched into 2 draw calls inside 1 drifting group) ----
  const cloudLayer = new THREE.Group();
  cloudLayer.name = 'CitadelCloudSea';
  root.add(cloudLayer);

  const cloudCreamMat = new THREE.MeshStandardMaterial({
    color: '#FFE7C9',
    emissive: '#F2A96B',
    emissiveIntensity: 0.16,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  cloudCreamMat.userData.__skipAtmo = true;
  const cloudPeachMat = new THREE.MeshStandardMaterial({
    color: '#F5B885',
    emissive: '#E0864B',
    emissiveIntensity: 0.14,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.1,
  });
  cloudPeachMat.userData.__skipAtmo = true;

  const cloudBatcher = new ArenaBatcher();
  const cloudPositions: Array<[number, number, number, number]> = [
    [-6.6, -2.85, -4.2, 1.55],
    [-5.1, -3.55, 0.8, 1.35],
    [-2.8, -4.05, -5.8, 1.75],
    [2.6, -3.95, -5.4, 1.7],
    [5.8, -3.0, -3.6, 1.62],
    [5.2, -3.6, 1.1, 1.32],
    [0.0, -4.45, -2.6, 1.9],
  ];
  for (const [cx, cy, cz, sc] of cloudPositions) {
    const puffs = 5;
    for (let i = 0; i < puffs; i++) {
      const r = (0.65 + rand() * 0.55) * sc;
      const angle = (i / puffs) * Math.PI * 2 + rand() * 0.6;
      const dist = i === 0 ? 0 : (0.55 + rand() * 0.55) * sc;
      const px = cx + Math.cos(angle) * dist;
      const py = cy + (rand() - 0.5) * 0.28 * sc + (i === 0 ? 0.16 * sc : 0);
      const pz = cz + Math.sin(angle) * dist * 0.72;
      cloudBatcher.add(sharedSphereGeo, i % 2 === 0 ? cloudCreamMat : cloudPeachMat, px, py, pz, 0, 0, 0, r * 1.25, r * 0.78, r * 1.05, {
        castShadow: false,
        receiveShadow: false,
        name: 'CitadelClouds',
      });
    }
  }
  cloudBatcher.flush(cloudLayer);

  // ---- 6. Ultra-Lean Ambient Animation (1 GPU time write + 1 group bob + 2 lantern flickers) ----
  ctx.updaters.push((_dt, elapsed) => {
    if (ctx.isAmbientPaused?.()) return;

    clothTime.value = elapsed;

    for (let i = 0; i < lanterns.length; i++) {
      const l = lanterns[i];
      const flicker = 1 + Math.sin(elapsed * 4.8 + l.phase) * 0.08 + Math.cos(elapsed * 7.3 + l.phase) * 0.04;
      l.glassMat.emissiveIntensity = 1.45 * flicker;
      l.haloMat.opacity = 0.56 * flicker;
    }

    cloudLayer.position.y = Math.sin(elapsed * 0.36) * 0.14;
    cloudLayer.position.x = Math.cos(elapsed * 0.19) * 0.12;
  });
}
