import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

export function makeClayNoiseTexture(baseHex: string, maxAniso = 4): THREE.CanvasTexture {
  const key = `clay:${baseHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle matte clay grain flecks
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    const r = 0.6 + (i % 3) * 0.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,25,35,0.05)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function makeLabelTileTexture(
  text: string,
  bgHex: string,
  fgHex = '#1F2933',
  pattern?: 'dots' | 'stripes' | 'grid' | 'none',
  maxAniso = 4,
): THREE.CanvasTexture {
  const key = `label:${text}:${bgHex}:${fgHex}:${pattern ?? 'none'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);

  // Soft bevel highlight border
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  if (pattern === 'dots') {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let x = 28; x < size; x += 36) {
      for (let y = 28; y < size; y += 36) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'stripes') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 12;
    for (let i = -size; i < size * 2; i += 36) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
  } else if (pattern === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 4;
    for (let i = 32; i < size; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  // Crisp centered typography
  const fontSize = text.length > 7 ? 38 : text.length > 4 ? 54 : text.length > 2 ? 78 : 112;
  ctx.font = `700 ${fontSize}px Fredoka, "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgHex;
  ctx.fillText(text, size / 2, size / 2 + 4, size - 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function makeGroundMeadowTexture(baseHex: string, maxAniso = 4): THREE.CanvasTexture {
  const key = `ground:${baseHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Cozy alternating soft lawn stripes
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < size; i += 32) {
    if ((i / 32) % 2 === 0) {
      ctx.fillRect(i, 0, 16, size);
    }
  }

  // Tiny pebble / grass specks
  for (let i = 0; i < 200; i++) {
    const px = ((i * 73) % size);
    const py = ((i * 137) % size);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(px, py, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function makeAwningStripeTexture(c1: string, c2: string): THREE.CanvasTexture {
  const key = `awning:${c1}:${c2}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * 16, 0, 16, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function makeContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact-shadow';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(30, 40, 50, 0.36)');
  grad.addColorStop(0.55, 'rgba(30, 40, 50, 0.14)');
  grad.addColorStop(1, 'rgba(30, 40, 50, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Textures are shared while their world is active, then released en masse. */
export function retainActiveLabelTextures(active: ReadonlySet<THREE.Texture>): void {
  for (const [key, texture] of textureCache) {
    if (!active.has(texture)) {
      texture.dispose();
      textureCache.delete(key);
    }
  }
}
