import * as THREE from 'three';

export type StylizedTextureType =
  | 'gold'
  | 'stone'
  | 'enamel'
  | 'toy_wood'
  | 'bark'
  | 'foliage'
  | 'vinyl'
  | 'table_stone'
  | 'painted_beam'
  | 'grass';

export interface StylizedTextureOptions {
  baseColor: string;
  highlightColor?: string;
  shadowColor?: string;
  grainAmount?: number;
  type: StylizedTextureType;
  repeat?: [number, number];
  maxAniso?: number;
  size?: number;
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const pbrCache = new Map<string, PBRTextureSet>();

/** Deterministic pseudo-random helper so procedural textures stay crisp and reproducible. */
function rand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function deriveTint(hex: string, hShift: number, sShift: number, lShift: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(hShift, sShift, lShift);
  return `#${c.getHexString()}`;
}

function rgbGray(v01: number): string {
  const c = Math.max(0, Math.min(255, Math.round(v01 * 255)));
  return `rgb(${c},${c},${c})`;
}

/**
 * Generates a paired Stylized Hand-Painted Fantasy PBR texture set using pure
 * HTML5 Canvas:
 * - `map` uses THREE.SRGBColorSpace (albedo/color)
 * - `roughnessMap` and `bumpMap` stay linear (THREE.NoColorSpace)
 */
export function createStylizedTexture({
  baseColor,
  highlightColor,
  shadowColor,
  grainAmount = 0.5,
  type,
  repeat = [1, 1],
  maxAniso = 4,
  size = 256,
}: StylizedTextureOptions): PBRTextureSet {
  const hi = highlightColor ?? deriveTint(baseColor, -0.015, 0.04, 0.1);
  const lo = shadowColor ?? deriveTint(baseColor, 0.02, 0.05, -0.14);
  const cacheKey = `${type}:${baseColor}:${hi}:${lo}:${grainAmount.toFixed(2)}:${repeat[0]}x${repeat[1]}:${size}`;
  const cached = pbrCache.get(cacheKey);
  if (cached) return cached;

  const albedoCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  albedoCanvas.width = roughCanvas.width = bumpCanvas.width = size;
  albedoCanvas.height = roughCanvas.height = bumpCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;

  bCtx.fillStyle = rgbGray(0.5);
  bCtx.fillRect(0, 0, size, size);

  if (type === 'gold') {
    // Rich warm brushed metallic gold (multiplied with scalar roughness: 0.3)
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.45, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Subtle roughness multiplier around 0.90..1.10 (scalar roughness: 0.3)
    rCtx.fillStyle = rgbGray(0.95);
    rCtx.fillRect(0, 0, size, size);

    const streakCount = Math.round(90 + grainAmount * 80);
    for (let i = 0; i < streakCount; i++) {
      const y = rand(i * 1.7 + 3) * size;
      const h = 1 + rand(i * 2.9) * 2.2;
      const bright = i % 2 === 0;
      aCtx.fillStyle = bright ? 'rgba(255,232,160,0.16)' : 'rgba(110,64,8,0.14)';
      aCtx.fillRect(0, y, size, h);

      rCtx.fillStyle = rgbGray(0.86 + rand(i * 4.1) * 0.14);
      rCtx.fillRect(0, y, size, h);

      bCtx.fillStyle = rgbGray(bright ? 0.56 : 0.44);
      bCtx.fillRect(0, y, size, Math.max(1, h * 0.8));
    }

    // Warm antique metallic sheen band
    const band = aCtx.createLinearGradient(0, 0, size, 0);
    band.addColorStop(0, 'rgba(255,230,150,0)');
    band.addColorStop(0.38, 'rgba(255,235,170,0.18)');
    band.addColorStop(0.58, 'rgba(255,230,150,0)');
    aCtx.fillStyle = band;
    aCtx.fillRect(0, 0, size, size);
  } else if (type === 'stone') {
    // Rich matte carved slate/stone with warm speckles & crevices
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Driven near 1.0 so material.roughness = 0.85 controls exact matte look
    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 42; i++) {
      const px = rand(i * 3.1) * size;
      const py = rand(i * 5.3) * size;
      const r = 14 + rand(i * 7.7) * 32;
      const g = aCtx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(235,228,215,0.06)' : 'rgba(20,26,38,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = g;
      aCtx.fillRect(px - r, py - r, r * 2, r * 2);

      rCtx.fillStyle = rgbGray(0.9 + rand(i * 9.1) * 0.1);
      rCtx.beginPath();
      rCtx.arc(px, py, r * 0.7, 0, Math.PI * 2);
      rCtx.fill();
    }

    const specks = Math.round(300 + grainAmount * 300);
    for (let i = 0; i < specks; i++) {
      const px = rand(i * 11.3) * size;
      const py = rand(i * 13.7) * size;
      const rad = 0.8 + rand(i * 15.1) * 2.0;
      const dark = i % 3 === 0;
      aCtx.fillStyle = dark ? 'rgba(18,22,32,0.18)' : 'rgba(230,224,210,0.09)';
      aCtx.beginPath();
      aCtx.arc(px, py, rad, 0, Math.PI * 2);
      aCtx.fill();

      bCtx.fillStyle = rgbGray(dark ? 0.34 : 0.62);
      bCtx.beginPath();
      bCtx.arc(px, py, rad * 1.05, 0, Math.PI * 2);
      bCtx.fill();
    }

    for (let c = 0; c < 6; c++) {
      let cx = rand(c * 17.9 + 1) * size;
      let cy = rand(c * 19.3 + 2) * size;
      aCtx.strokeStyle = 'rgba(20,26,36,0.24)';
      bCtx.strokeStyle = rgbGray(0.2);
      aCtx.lineWidth = 1.4;
      bCtx.lineWidth = 2.0;
      aCtx.beginPath();
      bCtx.beginPath();
      aCtx.moveTo(cx, cy);
      bCtx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rand(c * 31 + s * 4.2) - 0.5) * 34;
        cy += (rand(c * 37 + s * 6.5) - 0.5) * 28;
        aCtx.lineTo(cx, cy);
        bCtx.lineTo(cx, cy);
      }
      aCtx.stroke();
      bCtx.stroke();
    }
  } else if (type === 'enamel') {
    // Warm ivory ceramic glaze (no pure #FFFFFF blowout!)
    const g = aCtx.createRadialGradient(size * 0.42, size * 0.38, size * 0.05, size * 0.5, size * 0.5, size * 0.62);
    g.addColorStop(0, hi);
    g.addColorStop(0.62, baseColor);
    g.addColorStop(1, lo);
    aCtx.fillStyle = g;
    aCtx.fillRect(0, 0, size, size);

    // Subtle glaze ring variation (multiplied with scalar roughness: 0.45)
    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 16; i++) {
      const rr = (i / 16) * size * 0.5;
      rCtx.strokeStyle = rgbGray(0.9 + rand(i * 4.7) * 0.1);
      rCtx.lineWidth = 3;
      rCtx.beginPath();
      rCtx.arc(size * 0.5, size * 0.5, rr, 0, Math.PI * 2);
      rCtx.stroke();

      bCtx.strokeStyle = rgbGray(0.48 + rand(i * 2.1) * 0.04);
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.arc(size * 0.5, size * 0.5, rr, 0, Math.PI * 2);
      bCtx.stroke();
    }
  } else if (type === 'toy_wood' || type === 'painted_beam') {
    // Rich painted toy block: saturated vertical gradient + soft warm edge chamfer
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.5, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Subtle warm painted edge bevel (much softer than pure white so it never burns out)
    aCtx.strokeStyle = 'rgba(255,244,218,0.16)';
    aCtx.lineWidth = 12;
    aCtx.strokeRect(6, 6, size - 12, size - 12);
    aCtx.strokeStyle = 'rgba(20,18,28,0.16)';
    aCtx.lineWidth = 5;
    aCtx.strokeRect(2, 2, size - 4, size - 4);

    // Keep roughnessMap near 0.90..1.0 so scalar roughness on material controls look cleanly
    rCtx.fillStyle = rgbGray(0.95);
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 48; i++) {
      const y = rand(i * 2.3) * size;
      const lw = 1.5 + rand(i * 3.7) * 3.5;
      aCtx.strokeStyle = i % 2 === 0 ? 'rgba(255,244,215,0.05)' : 'rgba(20,18,28,0.07)';
      aCtx.lineWidth = lw;
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.bezierCurveTo(size * 0.33, y + (rand(i * 5) - 0.5) * 14, size * 0.66, y + (rand(i * 6) - 0.5) * 14, size, y);
      aCtx.stroke();

      rCtx.strokeStyle = rgbGray(0.88 + rand(i * 8.1) * 0.12);
      rCtx.lineWidth = lw + 1;
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.lineTo(size, y);
      rCtx.stroke();

      bCtx.strokeStyle = rgbGray(i % 2 === 0 ? 0.56 : 0.44);
      bCtx.lineWidth = lw;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.bezierCurveTo(size * 0.33, y + (rand(i * 5) - 0.5) * 14, size * 0.66, y + (rand(i * 6) - 0.5) * 14, size, y);
      bCtx.stroke();
    }

    const dots = Math.round(160 + grainAmount * 200);
    for (let i = 0; i < dots; i++) {
      const px = rand(i * 14.3) * size;
      const py = rand(i * 19.7) * size;
      const d = 0.8 + rand(i * 3.1) * 1.4;
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.58 : 0.42);
      bCtx.fillRect(px, py, d, d);
    }
  } else if (type === 'bark') {
    // Rich warm carved oak bark with deep grain grooves
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 42; i++) {
      const x = rand(i * 4.3) * size;
      const lw = 3 + rand(i * 7.1) * 7;
      const isRidge = i % 2 === 0;
      aCtx.strokeStyle = isRidge ? 'rgba(235,190,135,0.16)' : 'rgba(54,26,10,0.34)';
      aCtx.lineWidth = lw;
      aCtx.beginPath();
      aCtx.moveTo(x, 0);
      aCtx.bezierCurveTo(
        x + (rand(i * 5.2) - 0.5) * 18,
        size * 0.35,
        x + (rand(i * 6.4) - 0.5) * 18,
        size * 0.7,
        x + (rand(i * 8.1) - 0.5) * 10,
        size,
      );
      aCtx.stroke();

      rCtx.strokeStyle = rgbGray(0.9 + rand(i * 9.3) * 0.1);
      rCtx.lineWidth = lw + 1;
      rCtx.stroke();

      bCtx.strokeStyle = rgbGray(isRidge ? 0.74 : 0.24);
      bCtx.lineWidth = lw * 0.85;
      bCtx.beginPath();
      bCtx.moveTo(x, 0);
      bCtx.bezierCurveTo(
        x + (rand(i * 5.2) - 0.5) * 18,
        size * 0.35,
        x + (rand(i * 6.4) - 0.5) * 18,
        size * 0.7,
        x + (rand(i * 8.1) - 0.5) * 10,
        size,
      );
      bCtx.stroke();
    }
  } else if (type === 'foliage' || type === 'grass') {
    // Rich sunlit Dragon City foliage / meadow grass (never washed-out pastel mint)
    const grad = aCtx.createLinearGradient(0, size, 0, 0);
    grad.addColorStop(0, lo);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, hi);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);

    const isGrass = type === 'grass';
    const strokeCount = isGrass ? 120 : 180;
    for (let i = 0; i < strokeCount; i++) {
      const px = rand(i * 5.7) * size;
      const py = rand(i * 8.9) * size;
      const rx = (isGrass ? 5 : 9) + rand(i * 3.3) * 11;
      const ry = isGrass ? rx * 0.38 : rx * 0.64;
      const ang = isGrass ? (rand(i * 4.1) - 0.5) * 0.8 : (rand(i * 4.1) - 0.5) * Math.PI;
      const topness = 1 - py / size;

      aCtx.save();
      aCtx.translate(px, py);
      aCtx.rotate(ang);
      aCtx.fillStyle =
        topness > 0.58
          ? 'rgba(245,235,140,0.16)'
          : i % 2 === 0
            ? 'rgba(255,248,220,0.06)'
            : 'rgba(18,56,28,0.20)';
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      rCtx.fillStyle = rgbGray(0.9 + rand(i * 6.3) * 0.1);
      rCtx.beginPath();
      rCtx.arc(px, py, rx * 0.75, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.save();
      bCtx.translate(px, py);
      bCtx.rotate(ang);
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.62 : 0.40);
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }
  } else if (type === 'vinyl') {
    // Rich satin vinyl toy finish for cube mascots (saturated, zero white blowout)
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);

    const specks = Math.round(120 + grainAmount * 120);
    for (let i = 0; i < specks; i++) {
      const px = rand(i * 12.1) * size;
      const py = rand(i * 15.9) * size;
      aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,248,225,0.04)' : 'rgba(15,24,35,0.05)';
      aCtx.fillRect(px, py, 2, 2);
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.54 : 0.46);
      bCtx.fillRect(px, py, 2, 2);
    }
  } else if (type === 'table_stone') {
    // Dragon City Warm Carved Sandstone Flagstone Deck (#D9CBB3 to #CBB99B)
    aCtx.fillStyle = '#9E8565'; // warm recessed mortar / grout base
    aCtx.fillRect(0, 0, size, size);

    const cells = 4;
    const step = size / cells;
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const idx = gy * cells + gx;
        const pad = 3.5;
        const rx = gx * step + pad;
        const ry = gy * step + pad;
        const rw = step - pad * 2;
        const rh = step - pad * 2;

        // Per-stone warm sandstone shade variation
        const shift = (rand(idx * 7.3 + 1.2) - 0.5) * 0.06;
        const tileBase = deriveTint(baseColor, shift * 0.12, shift * 0.2, shift);
        const tileHi = deriveTint(tileBase, -0.01, -0.01, 0.055);
        const tileLo = deriveTint(tileBase, 0.01, 0.03, -0.075);

        const g = aCtx.createLinearGradient(rx, ry, rx + rw, ry + rh);
        g.addColorStop(0, tileHi);
        g.addColorStop(0.55, tileBase);
        g.addColorStop(1, tileLo);
        aCtx.fillStyle = g;
        aCtx.beginPath();
        aCtx.roundRect(rx, ry, rw, rh, 6);
        aCtx.fill();

        // Warm top-left carved edge highlight + bottom-right bevel shade
        aCtx.strokeStyle = 'rgba(245,232,205,0.22)';
        aCtx.lineWidth = 2;
        aCtx.beginPath();
        aCtx.roundRect(rx + 1.5, ry + 1.5, rw - 3, rh - 3, 5);
        aCtx.stroke();

        aCtx.strokeStyle = 'rgba(92,66,38,0.22)';
        aCtx.lineWidth = 2.5;
        aCtx.beginPath();
        aCtx.roundRect(rx, ry, rw, rh, 6);
        aCtx.stroke();

        // Recessed mortar in bump map so shadows catch tactile stone grooves
        bCtx.fillStyle = rgbGray(0.62);
        bCtx.beginPath();
        bCtx.roundRect(rx, ry, rw, rh, 6);
        bCtx.fill();
      }
    }

    // Matte sandstone roughness near 1.0 (multiplied with scalar roughness: 0.85)
    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 65; i++) {
      const px = rand(i * 6.9) * size;
      const py = rand(i * 10.3) * size;
      const r = 8 + rand(i * 3.9) * 22;
      rCtx.fillStyle = rgbGray(0.92 + rand(i * 7.1) * 0.08);
      rCtx.beginPath();
      rCtx.arc(px, py, r, 0, Math.PI * 2);
      rCtx.fill();

      aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,244,218,0.06)' : 'rgba(98,74,44,0.06)';
      aCtx.beginPath();
      aCtx.arc(px, py, r * 0.7, 0, Math.PI * 2);
      aCtx.fill();
    }

    // Fine mineral sandstone specks + subtle hairline weathering
    const specks = Math.round(280 + grainAmount * 220);
    for (let i = 0; i < specks; i++) {
      const px = rand(i * 13.1) * size;
      const py = rand(i * 18.7) * size;
      const dark = i % 3 === 0;
      aCtx.fillStyle = dark ? 'rgba(84,62,36,0.12)' : 'rgba(245,232,202,0.10)';
      aCtx.fillRect(px, py, 2, 2);
      bCtx.fillStyle = rgbGray(dark ? 0.44 : 0.66);
      bCtx.fillRect(px, py, 2, 2);
    }
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  const set: PBRTextureSet = {
    map: configureTex(albedoCanvas, true),
    roughnessMap: configureTex(roughCanvas, false),
    bumpMap: configureTex(bumpCanvas, false),
  };

  pbrCache.set(cacheKey, set);
  return set;
}

/* -------------------------------------------------------------------------- */
/*  Ready-to-Use Stylized PBR Material Factories                              */
/* -------------------------------------------------------------------------- */

/** Metallic fantasy gold for scale pillar, beam, collars & trims (metalness: 0.75, roughness: 0.3, envMapIntensity: 0.85). */
export function createGoldMaterial(baseColor = '#D99B26', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#F5CD6B',
    shadowColor: '#8F5C0F',
    grainAmount: 0.55,
    type: 'gold',
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.015,
    metalness: 0.75,
    roughness: 0.3,
    envMapIntensity: 0.85,
  });
}

/** Matte carved blue-gray stone for scale pedestal & rock undersides (roughness: 0.85, envMapIntensity: 0.2). */
export function createCarvedStoneMaterial(baseColor = '#6E7A8A', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#8C99AA',
    shadowColor: '#4A5564',
    grainAmount: 0.65,
    type: 'stone',
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.032,
    metalness: 0.0,
    roughness: 0.85,
    envMapIntensity: 0.2,
  });
}

/** Warm ivory ceramic weighing pan (no pure white; roughness: 0.45, envMapIntensity: 0.2). */
export function createCeramicPanMaterial(baseColor = '#EAE0CE', maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#F3ECE0',
    shadowColor: '#CEC0A6',
    grainAmount: 0.25,
    type: 'enamel',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.008,
    metalness: 0.0,
    roughness: 0.45,
    clearcoat: 0.25,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.2,
  });
}

/** Painted satin metal beam (optional alternate material with low envMapIntensity: 0.2). */
export function createPaintedBeamMaterial(baseColor = '#36B368', maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#5ED48D',
    shadowColor: '#217A45',
    grainAmount: 0.35,
    type: 'painted_beam',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.012,
    metalness: 0.14,
    roughness: 0.48,
    clearcoat: 0.2,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.2,
  });
}

/** Tactile painted toy wood / matte-satin resin for numbered weights (envMapIntensity: 0.2). */
export function createWeightBodyMaterial(baseColor: string, maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    grainAmount: 0.55,
    type: 'toy_wood',
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.022,
    metalness: 0.02,
    roughness: 0.56,
    envMapIntensity: 0.2,
  });
}

/** Warm ivory 3D extruded digit material that stays crisp without blooming white. */
export function createDigitMaterial(baseColor = '#F5EFE3'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor),
    roughness: 0.42,
    metalness: 0.05,
    envMapIntensity: 0.2,
  });
}

/** Stylized matte vertical oak bark for tree trunks (envMapIntensity: 0.2). */
export function createBarkMaterial(baseColor = '#7D4F2D', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#A8744B',
    shadowColor: '#523017',
    grainAmount: 0.75,
    type: 'bark',
    repeat: [1, 2],
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.055,
    metalness: 0.0,
    roughness: 0.88,
    envMapIntensity: 0.2,
  });
}

/** Smooth lush Dragon City foliage (flatShading: false, envMapIntensity: 0.2). */
export function createFoliageMaterial(baseColor = '#36B368', maxAniso = 4): THREE.MeshPhysicalMaterial {
  const hi = deriveTint(baseColor, -0.03, 0.06, 0.11);
  const lo = deriveTint(baseColor, 0.03, 0.06, -0.16);
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: hi,
    shadowColor: lo,
    grainAmount: 0.55,
    type: 'foliage',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.02,
    metalness: 0.0,
    roughness: 0.78,
    flatShading: false,
    sheen: 0.18,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(hi),
    envMapIntensity: 0.2,
  });
}

/** Soft matte meadow grass for island edges and tufts (flatShading: false, envMapIntensity: 0.2). */
export function createGrassMaterial(baseColor = '#49B056', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: deriveTint(baseColor, -0.03, 0.05, 0.09),
    shadowColor: deriveTint(baseColor, 0.03, 0.06, -0.14),
    grainAmount: 0.5,
    type: 'grass',
    repeat: [2, 2],
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.018,
    metalness: 0.0,
    roughness: 0.84,
    flatShading: false,
    envMapIntensity: 0.2,
  });
}

/** Satin vinyl finish for Cube Mascots (envMapIntensity: 0.2, no harsh glare). */
export function createMascotBodyMaterial(baseColor: string, maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    grainAmount: 0.3,
    type: 'vinyl',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.006,
    metalness: 0.0,
    roughness: 0.48,
    clearcoat: 0.18,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.2,
  });
}

/** Crisp eye material with controlled reflections so dark pupils never turn gray. */
export function createMascotEyeMaterial(hex = '#F2EFE6', isDark = false): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: isDark ? 0.18 : 0.24,
    metalness: 0.0,
    clearcoat: isDark ? 0.65 : 0.35,
    clearcoatRoughness: 0.15,
    envMapIntensity: isDark ? 0.15 : 0.2,
  });
}

/** Warm matte sandstone tile playing surface (#D9CBB3–#CBB99B, roughness: 0.85, envMapIntensity: 0.2). */
export function createGameTableMaterial(baseColor = '#D4C2A3', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#D9CBB3',
    shadowColor: '#C2AD8E',
    grainAmount: 0.45,
    type: 'table_stone',
    repeat: [2, 2],
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.022,
    metalness: 0.0,
    roughness: 0.85,
    envMapIntensity: 0.2,
  });
}

/** Warm matte oak wood trim frame (#9C6B43, roughness: 0.85, envMapIntensity: 0.2). */
export function createTableTrimMaterial(baseColor = '#9C6B43', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#BD8A5E',
    shadowColor: '#6E4728',
    grainAmount: 0.6,
    type: 'bark',
    repeat: [3, 1],
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.032,
    metalness: 0.0,
    roughness: 0.85,
    envMapIntensity: 0.2,
  });
}

export function retainActivePbrTextures(active: ReadonlySet<THREE.Texture>): void {
  for (const [key, set] of pbrCache) {
    if (!active.has(set.map) && !active.has(set.roughnessMap) && !active.has(set.bumpMap)) {
      set.map.dispose(); set.roughnessMap.dispose(); set.bumpMap.dispose();
      pbrCache.delete(key);
    }
  }
}
