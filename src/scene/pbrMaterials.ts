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
  | 'painted_beam';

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
  const hi = highlightColor ?? deriveTint(baseColor, -0.02, 0.04, 0.14);
  const lo = shadowColor ?? deriveTint(baseColor, 0.025, 0.03, -0.14);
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

  // Neutral baseline bump (mid-gray)
  bCtx.fillStyle = rgbGray(0.5);
  bCtx.fillRect(0, 0, size, size);

  if (type === 'gold') {
    // Stylized Brushed Gold: warm radiant gradient + sleek metallic brush streaks
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.45, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Target roughness 0.25 - 0.35 (authored directly so material.roughness = 1.0)
    rCtx.fillStyle = rgbGray(0.29);
    rCtx.fillRect(0, 0, size, size);

    const streakCount = Math.round(90 + grainAmount * 90);
    for (let i = 0; i < streakCount; i++) {
      const y = rand(i * 1.7 + 3) * size;
      const h = 1 + rand(i * 2.9) * 2.2;
      const bright = i % 2 === 0;
      aCtx.fillStyle = bright ? 'rgba(255,248,210,0.14)' : 'rgba(145,86,10,0.1)';
      aCtx.fillRect(0, y, size, h);

      // Subtle brushed metallic roughness modulation (0.25..0.35)
      rCtx.fillStyle = rgbGray(0.25 + rand(i * 4.1) * 0.1);
      rCtx.fillRect(0, y, size, h);

      bCtx.fillStyle = rgbGray(bright ? 0.56 : 0.44);
      bCtx.fillRect(0, y, size, Math.max(1, h * 0.8));
    }

    // Soft bright specular fantasy rim band
    const band = aCtx.createLinearGradient(0, 0, size, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.35, 'rgba(255,252,224,0.22)');
    band.addColorStop(0.55, 'rgba(255,255,255,0)');
    aCtx.fillStyle = band;
    aCtx.fillRect(0, 0, size, size);
  } else if (type === 'stone') {
    // Stylized Carved Stone: matte stone body + speckled mineral grain + hairline cracks/pores
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Target roughness ~0.78 - 0.88
    rCtx.fillStyle = rgbGray(0.81);
    rCtx.fillRect(0, 0, size, size);

    // Soft painterly mottled patches
    for (let i = 0; i < 42; i++) {
      const px = rand(i * 3.1) * size;
      const py = rand(i * 5.3) * size;
      const r = 14 + rand(i * 7.7) * 34;
      const g = aCtx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(30,38,52,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = g;
      aCtx.fillRect(px - r, py - r, r * 2, r * 2);

      rCtx.fillStyle = rgbGray(0.76 + rand(i * 9.1) * 0.12);
      rCtx.beginPath();
      rCtx.arc(px, py, r * 0.7, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Fine stone speckles / mineral pores
    const specks = Math.round(320 + grainAmount * 360);
    for (let i = 0; i < specks; i++) {
      const px = rand(i * 11.3) * size;
      const py = rand(i * 13.7) * size;
      const rad = 0.8 + rand(i * 15.1) * 2.1;
      const dark = i % 3 === 0;
      aCtx.fillStyle = dark ? 'rgba(24,30,40,0.14)' : 'rgba(255,255,255,0.12)';
      aCtx.beginPath();
      aCtx.arc(px, py, rad, 0, Math.PI * 2);
      aCtx.fill();

      bCtx.fillStyle = rgbGray(dark ? 0.34 : 0.62);
      bCtx.beginPath();
      bCtx.arc(px, py, rad * 1.05, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Subtle carved hairline cracks
    for (let c = 0; c < 6; c++) {
      let cx = rand(c * 17.9 + 1) * size;
      let cy = rand(c * 19.3 + 2) * size;
      aCtx.strokeStyle = 'rgba(24,32,44,0.18)';
      bCtx.strokeStyle = rgbGray(0.22);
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
    // Polished Ceramic / Enamel: clean bright radial glaze gradient
    const g = aCtx.createRadialGradient(size * 0.42, size * 0.38, size * 0.05, size * 0.5, size * 0.5, size * 0.62);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.65, baseColor);
    g.addColorStop(1, lo);
    aCtx.fillStyle = g;
    aCtx.fillRect(0, 0, size, size);

    // Subtle concentric porcelain wheel-glaze warmth (scaled with material.roughness = 0.2)
    rCtx.fillStyle = rgbGray(0.95);
    rCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 18; i++) {
      const rr = (i / 18) * size * 0.5;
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
    // Painted Toy Wood / Tactile Resin: vibrant vertical gradient + soft edge highlight + micro-grain
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.52, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Soft hand-painted bevel edge highlight frame (very Dragon City / toy-box!)
    aCtx.strokeStyle = 'rgba(255,255,255,0.28)';
    aCtx.lineWidth = 14;
    aCtx.strokeRect(7, 7, size - 14, size - 14);
    aCtx.strokeStyle = 'rgba(25,35,45,0.1)';
    aCtx.lineWidth = 4;
    aCtx.strokeRect(2, 2, size - 4, size - 4);

    // Target roughness: toy_wood = 0.45..0.60, painted_beam = 0.28..0.38
    const rMin = type === 'painted_beam' ? 0.28 : 0.45;
    const rSpan = type === 'painted_beam' ? 0.1 : 0.15;
    rCtx.fillStyle = rgbGray(rMin + rSpan * 0.5);
    rCtx.fillRect(0, 0, size, size);

    // Subtle wood/resin tactile grain streaks
    for (let i = 0; i < 48; i++) {
      const y = rand(i * 2.3) * size;
      const lw = 1.5 + rand(i * 3.7) * 3.5;
      aCtx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,25,35,0.05)';
      aCtx.lineWidth = lw;
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.bezierCurveTo(size * 0.33, y + (rand(i * 5) - 0.5) * 14, size * 0.66, y + (rand(i * 6) - 0.5) * 14, size, y);
      aCtx.stroke();

      rCtx.strokeStyle = rgbGray(rMin + rand(i * 8.1) * rSpan);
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

    // Fine tactile micro-grain
    const dots = Math.round(180 + grainAmount * 220);
    for (let i = 0; i < dots; i++) {
      const px = rand(i * 14.3) * size;
      const py = rand(i * 19.7) * size;
      const d = 0.8 + rand(i * 3.1) * 1.4;
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.58 : 0.42);
      bCtx.fillRect(px, py, d, d);
    }
  } else if (type === 'bark') {
    // Stylized Vertical Wood Bark (high matte roughness 0.85 - 0.92 + bold carved grooves)
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = rgbGray(0.88);
    rCtx.fillRect(0, 0, size, size);

    // Bold vertical organic wood-grain striations
    for (let i = 0; i < 42; i++) {
      const x = rand(i * 4.3) * size;
      const lw = 3 + rand(i * 7.1) * 7;
      const isRidge = i % 2 === 0;
      aCtx.strokeStyle = isRidge ? 'rgba(255,222,175,0.22)' : 'rgba(62,32,16,0.28)';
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

      rCtx.strokeStyle = rgbGray(0.85 + rand(i * 9.3) * 0.07);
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
  } else if (type === 'foliage') {
    // Stylized Fantasy Leaves: bright sunlit lime-top to lush cool emerald bottom
    const grad = aCtx.createLinearGradient(0, size, 0, 0); // v=1 (top) => bright, v=0 (bottom) => rich shade
    grad.addColorStop(0, lo);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, hi);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Target velvet-matte roughness ~0.72 - 0.80
    rCtx.fillStyle = rgbGray(0.76);
    rCtx.fillRect(0, 0, size, size);

    // Painterly overlapping leaf-cluster brushstrokes (brighter near top, deeper near bottom)
    for (let i = 0; i < 160; i++) {
      const px = rand(i * 5.7) * size;
      const py = rand(i * 8.9) * size;
      const rx = 8 + rand(i * 3.3) * 13;
      const ry = rx * 0.62;
      const ang = (rand(i * 4.1) - 0.5) * Math.PI;
      const topness = 1 - py / size;

      aCtx.save();
      aCtx.translate(px, py);
      aCtx.rotate(ang);
      aCtx.fillStyle =
        topness > 0.52
          ? 'rgba(235,255,155,0.22)'
          : i % 2 === 0
            ? 'rgba(255,255,255,0.09)'
            : 'rgba(18,88,46,0.16)';
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      rCtx.fillStyle = rgbGray(0.72 + rand(i * 6.3) * 0.08);
      rCtx.beginPath();
      rCtx.arc(px, py, rx * 0.8, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.save();
      bCtx.translate(px, py);
      bCtx.rotate(ang);
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.62 : 0.42);
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }
  } else if (type === 'vinyl') {
    // Satin Vinyl / Painted Toy Mascot: vivid clean gradient + micro-satin finish
    const grad = aCtx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.55, baseColor);
    grad.addColorStop(1, lo);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Subtle satin multiplier around 0.90..1.05 (used with scalar roughness: 0.35)
    rCtx.fillStyle = rgbGray(0.96);
    rCtx.fillRect(0, 0, size, size);

    const specks = Math.round(140 + grainAmount * 140);
    for (let i = 0; i < specks; i++) {
      const px = rand(i * 12.1) * size;
      const py = rand(i * 15.9) * size;
      aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,30,45,0.04)';
      aCtx.fillRect(px, py, 2, 2);
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.54 : 0.46);
      bCtx.fillRect(px, py, 2, 2);
    }
  } else if (type === 'table_stone') {
    // Stylized Painted Stone/Wood Game Table Deck: clean sunlit blocks + subtle bevel lines
    aCtx.fillStyle = baseColor;
    aCtx.fillRect(0, 0, size, size);

    // Soft alternating hand-painted square/plank tiles (Dragon City plaza vibe!)
    const cells = 4;
    const step = size / cells;
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const checker = (gx + gy) % 2 === 0;
        const g = aCtx.createLinearGradient(gx * step, gy * step, (gx + 1) * step, (gy + 1) * step);
        g.addColorStop(0, checker ? hi : baseColor);
        g.addColorStop(1, checker ? baseColor : lo);
        aCtx.globalAlpha = 0.28;
        aCtx.fillStyle = g;
        aCtx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
        aCtx.globalAlpha = 1;

        // Subtle seam groove between blocks
        aCtx.strokeStyle = 'rgba(40,52,64,0.065)';
        aCtx.lineWidth = 2;
        aCtx.strokeRect(gx * step + 1, gy * step + 1, step - 2, step - 2);

        bCtx.strokeStyle = rgbGray(0.42);
        bCtx.lineWidth = 2;
        bCtx.strokeRect(gx * step + 1, gy * step + 1, step - 2, step - 2);
      }
    }

    // Target roughness 0.65 - 0.80 so shadows look crisp & naturally grounded
    rCtx.fillStyle = rgbGray(0.72);
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 65; i++) {
      const px = rand(i * 6.9) * size;
      const py = rand(i * 10.3) * size;
      const r = 10 + rand(i * 3.9) * 26;
      rCtx.fillStyle = rgbGray(0.65 + rand(i * 7.1) * 0.15);
      rCtx.beginPath();
      rCtx.arc(px, py, r, 0, Math.PI * 2);
      rCtx.fill();

      aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(30,45,35,0.035)';
      aCtx.beginPath();
      aCtx.arc(px, py, r * 0.7, 0, Math.PI * 2);
      aCtx.fill();
    }

    // Ultra-subtle tactile mineral specks
    const specks = Math.round(220 + grainAmount * 200);
    for (let i = 0; i < specks; i++) {
      const px = rand(i * 13.1) * size;
      const py = rand(i * 18.7) * size;
      bCtx.fillStyle = rgbGray(i % 2 === 0 ? 0.55 : 0.45);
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

/** Stylized Brushed Gold / Painted Fantasy Metal (metalness: 0.82, roughnessMap: 0.25–0.35). */
export function createGoldMaterial(baseColor = '#F5C033', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#FFF1A6',
    shadowColor: '#B87412',
    grainAmount: 0.55,
    type: 'gold',
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.015,
    metalness: 0.82,
    roughness: 1.0, // Driven directly by roughnessMap (0.25–0.35)
  });
}

/** Stylized Carved Stone (metalness: 0.05, roughnessMap: 0.76–0.88). */
export function createCarvedStoneMaterial(baseColor = '#738295', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#9AA8B8',
    shadowColor: '#4F5C6D',
    grainAmount: 0.65,
    type: 'stone',
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.032,
    metalness: 0.05,
    roughness: 1.0, // Driven directly by roughnessMap (~0.8)
  });
}

/** Polished Ceramic / Enamel Weighing Pan (roughness: 0.2, clearcoat: 0.8). */
export function createCeramicPanMaterial(baseColor = '#FFFDF8', maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#FFFFFF',
    shadowColor: '#EAE1D2',
    grainAmount: 0.25,
    type: 'enamel',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.006,
    metalness: 0.02,
    roughness: 0.2,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15,
  });
}

/** Painted Fantasy Metal Beam matching the mint pastel palette. */
export function createPaintedBeamMaterial(baseColor = '#46D1A2', maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#8DF2CF',
    shadowColor: '#259F77',
    grainAmount: 0.35,
    type: 'painted_beam',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.012,
    metalness: 0.24,
    roughness: 1.0, // Driven by roughnessMap (0.28–0.38)
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  });
}

/** Painted Toy Wood / Tactile Resin for numbered weights (roughnessMap: 0.45–0.60). */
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
    metalness: 0.05,
    roughness: 1.0, // Driven directly by roughnessMap (0.45–0.60)
  });
}

/** High-contrast glossy/semi-metallic 3D extruded digit material so numbers pop out clearly. */
export function createDigitMaterial(baseColor = '#FFFFFF'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor),
    roughness: 0.2,
    metalness: 0.25,
  });
}

/** Stylized vertical wood bark for decorative tree trunks (roughnessMap: 0.85–0.92). */
export function createBarkMaterial(baseColor = '#9E683F', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#CC9462',
    shadowColor: '#693D1E',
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
    roughness: 1.0, // Driven directly by roughnessMap (0.85–0.92)
  });
}

/** Fluffy sunlit fantasy foliage with top-to-bottom gradient and velvet sheen. */
export function createFoliageMaterial(baseColor = '#58D66C', maxAniso = 4): THREE.MeshPhysicalMaterial {
  const hi = deriveTint(baseColor, -0.05, 0.08, 0.16); // warm sunlit lime crest
  const lo = deriveTint(baseColor, 0.04, 0.06, -0.18); // lush cool emerald underside
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: hi,
    shadowColor: lo,
    grainAmount: 0.6,
    type: 'foliage',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.026,
    metalness: 0.0,
    roughness: 1.0, // Driven directly by roughnessMap (~0.75)
    sheen: 0.55,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(hi),
  });
}

/** Satin Vinyl / Painted Toy material for the Cube Mascot (roughness: 0.35, clearcoat: 0.35). */
export function createMascotBodyMaterial(baseColor: string, maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    grainAmount: 0.35,
    type: 'vinyl',
    maxAniso,
  });
  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.008,
    metalness: 0.02,
    roughness: 0.35,
    clearcoat: 0.35,
    clearcoatRoughness: 0.24,
  });
}

/** Sparkling ultra-glossy eye material (roughness: 0.08). */
export function createMascotEyeMaterial(hex = '#FFFFFF'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
}

/** Bright Stylized Painted Stone/Wood playing surface (roughnessMap: 0.65–0.80, subtle bump). */
export function createGameTableMaterial(baseColor = '#DCEEE4', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: deriveTint(baseColor, -0.01, -0.02, 0.07),
    shadowColor: deriveTint(baseColor, 0.02, 0.03, -0.08),
    grainAmount: 0.4,
    type: 'table_stone',
    repeat: [2, 2],
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.012, // Very subtle so balance scale shadows blend smoothly!
    metalness: 0.03,
    roughness: 1.0, // Driven directly by roughnessMap (0.65–0.80)
  });
}

/** Warm hand-painted carved wood trim apron for the game table. */
export function createTableTrimMaterial(baseColor = '#DCA776', maxAniso = 4): THREE.MeshStandardMaterial {
  const { map, roughnessMap, bumpMap } = createStylizedTexture({
    baseColor,
    highlightColor: '#F1CA9D',
    shadowColor: '#9E6E44',
    grainAmount: 0.55,
    type: 'bark',
    repeat: [3, 1],
    maxAniso,
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    bumpMap,
    bumpScale: 0.028,
    metalness: 0.02,
    roughness: 1.0,
  });
}
