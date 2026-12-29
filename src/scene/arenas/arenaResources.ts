import * as THREE from 'three';

/**
 * Shared Zero-Heat, Zero-Leak, Zero-Lag Arena Performance Kit.
 *
 * Every 3D arena location (Cloudspire Citadel and all future themed arenas)
 * MUST build through these helpers so every theme guarantees:
 * 1. Zero texture VRAM leaks & zero redundant Canvas redraws across levels
 *    (cached while the arena is active, disposed immediately when retired).
 * 2. Minimal draw calls via automatic `InstancedMesh` batching & shared geometry.
 * 3. Zero per-frame CPU vertex buffer uploads (GPU `onBeforeCompile` cloth/foliage).
 * 4. Zero garbage-collection allocations inside the animation loop.
 * 5. Explicit `SRGBColorSpace` on albedo maps and `NoColorSpace` on data maps.
 */

const arenaTextureCache = new Map<string, THREE.CanvasTexture>();

// Pre-allocated math helpers — never allocate inside build loops or frame ticks.
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Retrieves a cached procedural arena texture or creates it once.
 * Cached textures remain alive across puzzle level swaps in the same arena,
 * and are disposed automatically by `retainActiveArenaTextures()` the moment
 * the player switches away to a different arena or unmounts the stage.
 */
export function getOrCreateArenaTexture(
  key: string,
  factory: () => THREE.CanvasTexture,
): THREE.CanvasTexture {
  const existing = arenaTextureCache.get(key);
  if (existing) return existing;
  const created = factory();
  arenaTextureCache.set(key, created);
  return created;
}

/**
 * Retains only arena textures still referenced by the active scene and disposes
 * all retired textures immediately to prevent GPU VRAM growth across switches.
 */
export function retainActiveArenaTextures(active: ReadonlySet<THREE.Texture>): void {
  for (const [key, texture] of arenaTextureCache) {
    if (!active.has(texture)) {
      texture.dispose();
      arenaTextureCache.delete(key);
    }
  }
}

/** Returns current cached arena texture count (useful for leak validation scripts). */
export function getArenaTextureCacheSize(): number {
  return arenaTextureCache.size;
}

/**
 * Chooses crisp yet VRAM-friendly procedural texture resolution per GPU tier.
 * Keeps desktop sharp while cutting mobile texture memory by ~44–75%.
 */
export function resolveArenaTexSize(baseDesktopSize: number, maxAniso: number): number {
  if (maxAniso <= 2) return Math.max(128, Math.round(baseDesktopSize * 0.5));
  if (maxAniso <= 4) return Math.max(128, Math.round(baseDesktopSize * 0.75));
  return baseDesktopSize;
}

interface BatchEntry {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: number[];
  colors?: number[];
  castShadow: boolean;
  receiveShadow: boolean;
  name?: string;
}

export interface ArenaBatchOptions {
  color?: THREE.ColorRepresentation;
  castShadow?: boolean;
  receiveShadow?: boolean;
  name?: string;
}

/**
 * Lightweight static-prop batcher that turns dozens of identical meshes
 * (merlons, railing posts, boulders, shrubs, clouds, pillars) into one
 * `InstancedMesh` draw call per `(geometry, material, shadow)` bucket.
 */
export class ArenaBatcher {
  private readonly buckets = new Map<string, BatchEntry>();

  add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = sx,
    sz = sx,
    options?: ArenaBatchOptions,
  ): void {
    const castShadow = options?.castShadow ?? false;
    const receiveShadow = options?.receiveShadow ?? false;
    const bucketKey = `${geometry.uuid}|${material.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
    let entry = this.buckets.get(bucketKey);
    if (!entry) {
      entry = {
        geometry,
        material,
        matrices: [],
        castShadow,
        receiveShadow,
        name: options?.name,
      };
      this.buckets.set(bucketKey, entry);
    }

    _dummy.position.set(x, y, z);
    _dummy.rotation.set(rx, ry, rz);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    const m = _dummy.matrix.elements;
    for (let i = 0; i < 16; i++) entry.matrices.push(m[i]);

    if (options?.color !== undefined) {
      if (!entry.colors) {
        // Backfill earlier instances with white so tinting stays predictable
        const priorCount = entry.matrices.length / 16 - 1;
        entry.colors = new Array(priorCount * 3).fill(1);
      }
      _color.set(options.color);
      entry.colors.push(_color.r, _color.g, _color.b);
    } else if (entry.colors) {
      entry.colors.push(1, 1, 1);
    }
  }

  /**
   * Same as `add`, but transforms a local offset relative to a parent pivot
   * (`px, py, pz, parentRotY`) so rotated walls/balconies batch cleanly into
   * world-space `InstancedMesh`es instead of creating extra `Group` draw calls.
   */
  addInRotatedFrame(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    frameX: number,
    frameY: number,
    frameZ: number,
    frameRotY: number,
    localX: number,
    localY: number,
    localZ: number,
    localRx = 0,
    localRy = 0,
    localRz = 0,
    sx = 1,
    sy = sx,
    sz = sx,
    options?: ArenaBatchOptions,
  ): void {
    const cos = Math.cos(frameRotY);
    const sin = Math.sin(frameRotY);
    const wx = frameX + localX * cos + localZ * sin;
    const wz = frameZ - localX * sin + localZ * cos;
    this.add(
      geometry,
      material,
      wx,
      frameY + localY,
      wz,
      localRx,
      frameRotY + localRy,
      localRz,
      sx,
      sy,
      sz,
      options,
    );
  }

  flush(parent: THREE.Object3D): THREE.InstancedMesh[] {
    const meshes: THREE.InstancedMesh[] = [];
    for (const entry of this.buckets.values()) {
      const count = entry.matrices.length / 16;
      if (count <= 0) continue;
      const inst = new THREE.InstancedMesh(entry.geometry, entry.material, count);
      inst.castShadow = entry.castShadow;
      inst.receiveShadow = entry.receiveShadow;
      if (entry.name) inst.name = entry.name;
      inst.instanceMatrix.array.set(entry.matrices);
      inst.instanceMatrix.needsUpdate = true;
      if (entry.colors) {
        for (let i = 0; i < count; i++) {
          _color.setRGB(entry.colors[i * 3], entry.colors[i * 3 + 1], entry.colors[i * 3 + 2]);
          inst.setColorAt(i, _color);
        }
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      }
      inst.computeBoundingSphere();
      parent.add(inst);
      meshes.push(inst);
    }
    this.buckets.clear();
    return meshes;
  }
}

export interface ClothWaveUniform {
  uArenaClothTime: { value: number };
}

/**
 * Patches a `MeshStandardMaterial` so pennant flags / banners / hanging fabrics
 * ripple smoothly 100% on the GPU vertex shader — zero CPU vertex loops and
 * zero VBO re-uploads per frame. Safely chains with `atmosphere.ts`'s
 * `onBeforeCompile` patch and shares one compiled shader program across flags.
 */
export function applyClothWaveShader(
  material: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
  phase: number,
  speed: number,
  span = 0.66,
): void {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey?.bind(material);

  material.customProgramCacheKey = () => {
    const p = prevKey ? prevKey() : '';
    return p ? `${p}|peekamind-cloth-wave-v1` : 'peekamind-cloth-wave-v1';
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uArenaClothTime = timeUniform;
    shader.uniforms.uClothPhase = { value: phase };
    shader.uniforms.uClothSpeed = { value: speed };
    shader.uniforms.uClothSpan = { value: span };

    shader.vertexShader =
      `uniform float uArenaClothTime;\nuniform float uClothPhase;\nuniform float uClothSpeed;\nuniform float uClothSpan;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      #include <begin_vertex>
      {
        float clothU = clamp(abs(transformed.x) / max(0.01, uClothSpan), 0.0, 1.0);
        transformed.z += sin(uArenaClothTime * uClothSpeed + uClothPhase - clothU * 4.2) * 0.085 * clothU;
        transformed.y += cos(uArenaClothTime * (uClothSpeed * 0.7) + uClothPhase - clothU * 2.5) * 0.018 * clothU;
      }
      `,
    );
  };
  material.needsUpdate = true;
}
