import * as THREE from 'three';
import { ATMO_SCATTERING_GLSL, AtmosphereSystem } from './atmosphere';

export interface GPUParticleSystemOptions {
  /** Number of continuous ambient GPU particles (motes + leaves + blossoms) */
  ambientCount?: number;
  /** Legacy alias kept for compatibility */
  ambientTexWidth?: number;
  ambientTexHeight?: number;
  /** Static ring-buffer capacity for interactive gameplay burst emitter */
  maxBurstParticles?: number;
  /** Sandstone table surface elevation for soft landing/bounce */
  tableTopY?: number;
}

export interface GPUParticleSystem {
  /** Single-pass forward scene group for ultra-light direct rendering on mobile/low-end */
  getDirectGroup: () => THREE.Group;
  update: (dt: number, elapsedSec: number) => void;
  /** Renders soft depth-faded particles onto linear HDR target (desktop_high multi-pass) */
  render: (
    renderer: THREE.WebGLRenderer,
    depthTexture: THREE.DepthTexture,
    camera: THREE.PerspectiveCamera,
  ) => void;
  /** Writes analytical 2D screen-space velocity of active burst particles into velocityTarget */
  renderBurstVelocity: (
    renderer: THREE.WebGLRenderer,
    currViewProj: THREE.Matrix4,
    prevViewProj: THREE.Matrix4,
    camera: THREE.PerspectiveCamera,
  ) => void;
  emitPanDust: (worldPos: THREE.Vector3, count?: number) => void;
  emitVictoryBurst: (centerPos: THREE.Vector3, mascotPos?: THREE.Vector3, count?: number) => void;
  emitHeavySparks: (worldPos: THREE.Vector3, directionSign?: number, count?: number) => void;
  setTableTopY: (y: number) => void;
  setSeasonMood: (seasonIndex: number, nightFactor: number) => void;
  dispose: () => void;
}

const DEFAULT_TABLE_TOP_Y = 0.04;

// Ultra-light procedural SDF shapes + optional soft depth fade & fast Aerial Perspective
const PARTICLE_FRAGMENT_COMMON = /* glsl */ `
uniform sampler2D tDepth;
uniform float uUseSoftDepth;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uSoftDepthRange;

uniform vec3 uSunDirection;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform float uAtmosphereDensity;
uniform float uAerialScale;

${ATMO_SCATTERING_GLSL}

float gpLinearizeDepth(float rawDepth, float nearP, float farP) {
  float zNdc = rawDepth * 2.0 - 1.0;
  return (2.0 * nearP * farP) / max(0.0001, farP + nearP - zNdc * (farP - nearP));
}

float sdfSoftCircle(vec2 uv) {
  return clamp(1.0 - smoothstep(0.08, 0.5, length(uv)), 0.0, 1.0);
}

float sdfFourPointStar(vec2 uv) {
  vec2 p = abs(uv * 2.0);
  float crossRay = max(
    exp(-p.x * 5.2) * max(0.0, 1.0 - p.y),
    exp(-p.y * 5.2) * max(0.0, 1.0 - p.x)
  );
  float core = exp(-length(p) * 3.8);
  return clamp(crossRay * 0.9 + core * 0.85, 0.0, 1.0);
}

vec2 sdfPetal(vec2 uv) {
  vec2 p = uv * 2.0;
  float bow = sin(clamp(p.y * 0.5 + 0.5, 0.0, 1.0) * 3.14159265);
  p.x += (p.y * p.y - 0.3) * 0.14;
  float halfWidth = 0.48 * bow;
  float dist = max(abs(p.x) - halfWidth, abs(p.y) - 0.94);
  return vec2(1.0 - smoothstep(-0.08, 0.06, dist), exp(-abs(p.x) * 14.0) * 0.22);
}

float sdfRibbon(vec2 uv, float aspect) {
  vec2 p = abs(uv * vec2(2.0, 2.0 * aspect));
  vec2 q = p - vec2(0.72, 0.72);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return 1.0 - smoothstep(-0.08, 0.06, d);
}

vec4 shadeParticle(vec3 baseRgb, float alpha, vec3 worldPos, vec4 clipPos, float viewZ, bool isAdditive) {
  if (alpha < 0.01) discard;

  float softFade = 1.0;
  if (uUseSoftDepth > 0.5) {
    vec2 screenUv = (clipPos.xy / max(0.0001, clipPos.w)) * 0.5 + 0.5;
    float rawDepth = texture2D(tDepth, clamp(screenUv, vec2(0.0), vec2(1.0))).r;
    if (rawDepth < 0.9999) {
      float diff = gpLinearizeDepth(rawDepth, uCameraNear, uCameraFar) - viewZ;
      if (diff <= 0.0) discard;
      softFade = clamp(diff / max(0.05, uSoftDepthRange), 0.0, 1.0);
      softFade = softFade * softFade * (3.0 - 2.0 * softFade);
    }
  }

  vec3 toFrag = worldPos - cameraPosition;
  float dist = length(toFrag);
  float atmoRange = max(0.0, dist - 7.0);
  float inW = clamp(1.0 - exp(-atmoRange * 0.011 * uAtmosphereDensity * uAerialScale), 0.0, 0.85);
  vec3 litCol = mix(baseRgb, baseRgb * uSunColor * 1.08, 0.25);

  if (isAdditive) {
    vec3 outCol = litCol * (1.0 - inW * 0.65) * (alpha * softFade);
    return vec4(min(outCol, vec3(1.15)), 1.0);
  }
  return vec4(mix(litCol, uHorizonColor, inW * 0.85), alpha * softFade);
}
`;

// 100% GPU Analytical Ambient Particles (ZERO FBO ping-pong bandwidth, ZERO CPU loops!)
const AMBIENT_ANALYTICAL_VERTEX = /* glsl */ `
attribute vec4 aParams; // x=seed, y=kind (0=mote, 1=green leaf, 2=coral blossom), z=phase, w=radius
uniform float uTime;
uniform float uTableTopY;
uniform vec3 uCloudWindDir;
uniform float uPassMode; // 0 = normal (petals/leaves/snowflakes), 1 = additive (sparkles/motes)
uniform float uSeasonMode; // 0 = spring, 1 = summer, 2 = autumn, 3 = winter
uniform float uNightFactor; // 0 = day .. 1 = night

varying vec2 vQuadUv;
varying vec3 vWorldPos;
varying vec4 vClipPos;
varying float vViewZ;
varying float vAlpha;
varying vec3 vColor;
varying float vShape;

void main() {
  float seed = aParams.x;
  float kind = aParams.y;
  float phase = aParams.z;
  float rad = aParams.w;

  bool isMote = kind < 0.5;
  bool wantAdditive = uPassMode > 0.5;
  if (wantAdditive != isMote) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec3 worldCenter;
  float size;
  float rot = 0.0;
  float widthSquash = 1.0;
  float lifeAlpha;

  if (isMote) {
    // Summer has extra crisp sparkles; winter adds faint frosty glints; night boosts gentle firefly shimmer
    float moteKeep = (uSeasonMode > 0.5 && uSeasonMode < 1.5) ? 0.92 : (uNightFactor > 0.5 ? 0.8 : 0.42);
    if (seed > moteKeep) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float speed = 0.1 + seed * 0.12;
    float life = fract(uTime * speed + phase);
    lifeAlpha = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.75, 1.0, life));

    float ang = phase * 6.2831853 + uTime * (0.16 + seed * 0.14) * (seed > 0.5 ? 1.0 : -1.0);
    float bob = sin(uTime * (0.72 + seed * 0.65) + phase * 19.0) * 0.42;
    float outerRad = 2.8 + rad * 0.95;
    worldCenter = vec3(cos(ang) * outerRad, uTableTopY + 0.6 + fract(phase * 3.7) * 4.4 + bob, sin(ang) * outerRad * 0.7 - 0.8);
    size = mix(0.08, 0.16, fract(seed * 7.3));

    float twinkle = 0.5 + 0.5 * sin(uTime * (1.6 + seed * 2.4) + phase * 37.0);
    if (uSeasonMode < 0.5) {
      vColor = mix(vec3(1.0, 0.82, 0.92), vec3(1.0, 0.95, 0.84), fract(seed * 9.1));
    } else if (uSeasonMode < 1.5) {
      vColor = mix(vec3(1.0, 0.86, 0.42), vec3(1.0, 0.96, 0.78), fract(seed * 5.7));
    } else if (uSeasonMode < 2.5) {
      vColor = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.88, 0.54), fract(seed * 6.3));
    } else {
      vColor = mix(vec3(0.84, 0.94, 1.0), vec3(1.0, 1.0, 1.0), fract(seed * 8.1));
    }
    vAlpha = lifeAlpha * twinkle * mix(0.46, 0.72, uNightFactor);
    vShape = 0.0;
  } else {
    // Summer has NO falling leaves (clean sunlit sky!)
    if (uSeasonMode > 0.5 && uSeasonMode < 1.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    bool isWinter = uSeasonMode > 2.5;
    bool isAutumn = uSeasonMode > 1.5 && uSeasonMode <= 2.5;

    float fallRate = isWinter ? (0.09 + seed * 0.06) : (0.11 + seed * 0.07);
    float life = fract(uTime * fallRate + phase);
    lifeAlpha = smoothstep(0.0, 0.14, life) * (1.0 - smoothstep(0.76, 1.0, life));

    // Frame the scenic edges so central puzzle blocks & UI stay crisp and unobstructed
    float side = kind < 1.5 ? -1.0 : 1.0;
    vec3 origin = vec3(side * (isWinter ? 3.2 : 4.2), isWinter ? 5.2 : 4.1, -1.6 + (fract(seed * 3.1) - 0.5) * 2.2);
    float spreadX = isWinter ? 2.8 : 1.6;
    float sway = sin(uTime * (isWinter ? 0.85 : 1.15) + phase * 23.0) * (isWinter ? 0.65 : 0.48);
    float drift = life * (isWinter ? 1.4 : 2.6);
    float y = origin.y - life * (isWinter ? 5.6 : 4.3);
    y = max(uTableTopY + 0.05, y);

    worldCenter = vec3(
      origin.x + (fract(seed * 7.1) - 0.5) * spreadX + uCloudWindDir.x * drift * side * -0.45 + sway,
      y,
      origin.z + cos(uTime * 0.9 + phase * 17.0) * 0.45 + (fract(phase * 5.3) - 0.5) * 2.4
    );

    if (isWinter) {
      size = mix(0.075, 0.14, fract(seed * 9.7));
      rot = uTime * (0.4 + seed * 0.8) + phase * 12.0;
      widthSquash = 1.0;
      vColor = mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 1.0, 1.0), fract(seed * 11.3));
      vAlpha = lifeAlpha * 0.78;
      vShape = 3.0;
    } else if (isAutumn) {
      // Warm amber, orange, golden yellow, and crimson maple leaves
      size = mix(0.11, 0.175, fract(seed * 9.7));
      rot = uTime * (1.2 + seed * 1.8) + phase * 12.0;
      widthSquash = 0.45 + 0.55 * abs(cos(uTime * (1.6 + seed * 1.5) + phase * 9.0));
      float h = fract(seed * 13.7);
      vColor = h < 0.34
        ? vec3(0.92, 0.6, 0.17)
        : (h < 0.68 ? vec3(0.86, 0.34, 0.15) : vec3(0.75, 0.2, 0.16));
      vAlpha = lifeAlpha * 0.78;
      vShape = 2.0;
    } else {
      // Spring: delicate blush-pink & cream sakura petals
      size = mix(0.09, 0.15, fract(seed * 9.7));
      rot = uTime * (1.0 + seed * 1.6) + phase * 12.0;
      widthSquash = 0.48 + 0.52 * abs(cos(uTime * (1.4 + seed * 1.4) + phase * 9.0));
      vColor = mix(vec3(0.96, 0.68, 0.81), vec3(1.0, 0.9, 0.95), fract(seed * 15.7));
      vAlpha = lifeAlpha * 0.74;
      vShape = 2.0;
    }
  }

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(rot);
  float s = sin(rot);
  vec2 local = vec2(position.x * widthSquash, position.y);
  vec2 rLocal = vec2(local.x * c - local.y * s, local.x * s + local.y * c) * size;

  vec3 wp = worldCenter + camRight * rLocal.x + camUp * rLocal.y;
  vec4 mvPos = viewMatrix * vec4(wp, 1.0);
  vWorldPos = wp;
  vViewZ = -mvPos.z;
  vQuadUv = position.xy;
  vClipPos = projectionMatrix * mvPos;
  gl_Position = vClipPos;
}
`;

const AMBIENT_FRAGMENT = /* glsl */ `
precision mediump float;

uniform highp float uPassMode;
varying vec2 vQuadUv;
varying vec3 vWorldPos;
varying vec4 vClipPos;
varying float vViewZ;
varying float vAlpha;
varying vec3 vColor;
varying float vShape;

${PARTICLE_FRAGMENT_COMMON}

void main() {
  bool isAdd = uPassMode > 0.5;
  vec3 col = vColor;
  float mask = 0.0;
  if (vShape < 1.0) {
    mask = sdfSoftCircle(vQuadUv);
    col = mix(col, col * 1.25 + vec3(0.12, 0.09, 0.04), smoothstep(0.28, 0.0, length(vQuadUv)));
  } else if (vShape > 2.5) {
    // Soft delicate crystalline snowflake
    mask = clamp(sdfFourPointStar(vQuadUv) * 0.72 + sdfSoftCircle(vQuadUv) * 0.65, 0.0, 1.0);
  } else {
    vec2 petal = sdfPetal(vQuadUv);
    mask = petal.x;
    col *= (1.0 + petal.y);
  }
  gl_FragColor = shadeParticle(col, mask * vAlpha, vWorldPos, vClipPos, vViewZ, isAdd);
}
`;

// GPU Vertex Shader Burst Emitter (static ring buffer — skipped completely when idle!)
const BURST_VERTEX = /* glsl */ `
attribute vec3 aStartPos;
attribute vec3 aVelocity;
attribute float aSpawnTime;
attribute float aLifeTime;
attribute float aSeed;
attribute float aType;
attribute vec3 aColor;
attribute float aSize;

uniform float uTime;
uniform float uTableTopY;
uniform float uPassMode;

varying vec2 vQuadUv;
varying vec3 vWorldPos;
varying vec4 vClipPos;
varying float vViewZ;
varying float vAlpha;
varying vec3 vColor;
varying float vType;

void main() {
  bool wantAdditive = uPassMode > 0.5;
  bool isAddType = (aType > 0.5 && aType < 1.5) || aType > 2.5;
  float age = uTime - aSpawnTime;

  if (wantAdditive != isAddType || age < 0.0 || age >= aLifeTime || aLifeTime <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float tNorm = age / aLifeTime;
  float drag = aType < 0.5 ? 2.6 : (aType < 1.5 ? 1.45 : (aType < 2.5 ? 1.7 : 1.05));
  float grav = aType < 0.5 ? 0.45 : (aType < 1.5 ? 3.2 : (aType < 2.5 ? 5.2 : 6.4));
  float dragInt = (1.0 - exp(-drag * age)) / max(0.001, drag);
  vec3 wpCenter = aStartPos + aVelocity * dragInt + vec3(0.0, -0.5 * grav * age * age, 0.0);

  if (aType >= 0.5 && wpCenter.y < uTableTopY + 0.04) {
    float pen = (uTableTopY + 0.04) - wpCenter.y;
    wpCenter.y = (uTableTopY + 0.04) + pen * 0.24 * exp(-age * 1.4);
  }

  float popIn = smoothstep(0.0, 0.1, tNorm);
  float fadeOut = 1.0 - smoothstep(0.58, 1.0, tNorm);
  float size = aSize;
  float rot = aSeed * 6.2831853 + age * (aType < 0.5 ? 0.7 : 5.2 * (aSeed > 0.5 ? 1.0 : -1.0));
  float widthSquash = 1.0;

  if (aType < 0.5) {
    size *= mix(0.65, 2.0, tNorm);
    vAlpha = popIn * fadeOut * 0.52;
  } else if (aType < 1.5) {
    size *= mix(0.45, 1.12, popIn) * mix(1.0, 0.3, tNorm) * (0.74 + 0.26 * sin(age * 15.0 + aSeed * 25.0));
    vAlpha = popIn * fadeOut * 0.9;
  } else if (aType < 2.5) {
    widthSquash = 0.32 + 0.68 * abs(cos(age * 7.5 + aSeed * 18.0));
    vAlpha = popIn * (1.0 - smoothstep(0.75, 1.0, tNorm)) * 0.95;
  } else {
    size *= mix(1.05, 0.28, tNorm);
    vAlpha = popIn * fadeOut * 0.85;
  }

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(rot);
  float s = sin(rot);
  vec2 local = vec2(position.x * widthSquash, position.y);
  vec2 rLocal = vec2(local.x * c - local.y * s, local.x * s + local.y * c) * size;

  vec3 wp = wpCenter + camRight * rLocal.x + camUp * rLocal.y;
  vec4 mvPos = viewMatrix * vec4(wp, 1.0);
  vWorldPos = wp;
  vViewZ = -mvPos.z;
  vQuadUv = position.xy;
  vClipPos = projectionMatrix * mvPos;
  vColor = aColor;
  vType = aType;
  gl_Position = vClipPos;
}
`;

const BURST_FRAGMENT = /* glsl */ `
precision mediump float;

uniform highp float uPassMode;
varying vec2 vQuadUv;
varying vec3 vWorldPos;
varying vec4 vClipPos;
varying float vViewZ;
varying float vAlpha;
varying vec3 vColor;
varying float vType;

${PARTICLE_FRAGMENT_COMMON}

void main() {
  bool isAdd = uPassMode > 0.5;
  vec3 col = vColor;
  float mask = 0.0;
  if (vType < 0.5) {
    mask = sdfSoftCircle(vQuadUv);
  } else if (vType < 1.5) {
    mask = sdfFourPointStar(vQuadUv);
    col = mix(col, col * 1.25 + vec3(0.14, 0.11, 0.03), smoothstep(0.22, 0.0, length(vQuadUv)));
  } else if (vType < 2.5) {
    mask = sdfRibbon(vQuadUv, 1.75);
  } else {
    mask = sdfRibbon(vQuadUv, 2.8);
    col *= 1.18;
  }
  gl_FragColor = shadeParticle(col, mask * vAlpha, vWorldPos, vClipPos, vViewZ, isAdd);
}
`;

const BURST_VELOCITY_VERTEX = /* glsl */ `
attribute vec3 aStartPos;
attribute vec3 aVelocity;
attribute float aSpawnTime;
attribute float aLifeTime;
attribute float aType;
attribute float aSize;

uniform float uTime;
uniform float uDt;
uniform float uTableTopY;
uniform mat4 uCurrViewProj;
uniform mat4 uPrevViewProj;

varying vec2 vQuadUv;
varying vec2 vScreenVel;
varying float vAlpha;

vec3 evalBurstCenter(vec3 startPos, vec3 vel, float age, float typeVal, float tableY) {
  float drag = typeVal < 0.5 ? 2.6 : (typeVal < 1.5 ? 1.45 : (typeVal < 2.5 ? 1.7 : 1.05));
  float grav = typeVal < 0.5 ? 0.45 : (typeVal < 1.5 ? 3.2 : (typeVal < 2.5 ? 5.2 : 6.4));
  float dragInt = (1.0 - exp(-drag * age)) / max(0.001, drag);
  vec3 wp = startPos + vel * dragInt + vec3(0.0, -0.5 * grav * age * age, 0.0);
  if (typeVal >= 0.5 && wp.y < tableY + 0.04) {
    float pen = (tableY + 0.04) - wp.y;
    wp.y = (tableY + 0.04) + pen * 0.24 * exp(-age * 1.4);
  }
  return wp;
}

void main() {
  float age = uTime - aSpawnTime;
  if (aType < 0.5 || age < 0.0 || age >= aLifeTime || aLifeTime <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float prevAge = max(0.0, age - max(0.001, uDt));
  vec3 currCenter = evalBurstCenter(aStartPos, aVelocity, age, aType, uTableTopY);
  vec3 prevCenter = evalBurstCenter(aStartPos, aVelocity, prevAge, aType, uTableTopY);
  vec4 currClip = uCurrViewProj * vec4(currCenter, 1.0);
  vec4 prevClip = uPrevViewProj * vec4(prevCenter, 1.0);
  vScreenVel = clamp(
    (currClip.xy / max(0.0001, currClip.w) - prevClip.xy / max(0.0001, prevClip.w)) * 0.5,
    vec2(-0.04),
    vec2(0.04)
  );
  float size = aSize * (aType < 1.5 ? mix(0.85, 0.35, age / aLifeTime) : 1.0);
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vQuadUv = position.xy;
  vAlpha = 1.0 - smoothstep(0.65, 1.0, age / aLifeTime);
  gl_Position = projectionMatrix * viewMatrix * vec4(currCenter + (camRight * position.x + camUp * position.y) * size, 1.0);
}
`;

const BURST_VELOCITY_FRAGMENT = /* glsl */ `
precision mediump float;
varying vec2 vQuadUv;
varying vec2 vScreenVel;
varying float vAlpha;
void main() {
  if (length(vQuadUv) > 0.45 || vAlpha < 0.08) discard;
  gl_FragColor = vec4(vScreenVel, 0.0, 1.0);
}
`;

export function createGPUParticleSystem(
  _renderer: THREE.WebGLRenderer,
  atmosphere: AtmosphereSystem,
  options?: GPUParticleSystemOptions,
): GPUParticleSystem {
  const ambientCount =
    options?.ambientCount ??
    (options?.ambientTexWidth && options?.ambientTexHeight
      ? options.ambientTexWidth * options.ambientTexHeight
      : 280);
  const maxBurst = options?.maxBurstParticles ?? 480;
  let tableTopY = options?.tableTopY ?? DEFAULT_TABLE_TOP_Y;

  const createUnitQuadInstanced = () => {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3),
    );
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    return geo;
  };

  // Ambient static params uploaded once (100% GPU Vertex Shader animation — zero CPU/FBO overhead!)
  const ambientGeo = createUnitQuadInstanced();
  const aParams = new Float32Array(ambientCount * 4);
  for (let i = 0; i < ambientCount; i++) {
    const t = i / ambientCount;
    const kind = t < 0.55 ? 0 : t < 0.775 ? 1 : 2;
    aParams[i * 4] = Math.random();
    aParams[i * 4 + 1] = kind;
    aParams[i * 4 + 2] = Math.random();
    aParams[i * 4 + 3] = kind === 0 ? 1.1 + Math.random() * 4.2 : 0.25 + Math.random() * 1.35;
  }
  ambientGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(aParams, 4));
  ambientGeo.instanceCount = ambientCount;

  const simTimeUniform = { value: 0 };
  const simDtUniform = { value: 0.016 };
  const tableTopUniform = { value: tableTopY };
  const depthTexUniform = { value: null as THREE.Texture | null };
  const useSoftDepthUniform = { value: 0.0 };
  const nearUniform = { value: 0.1 };
  const farUniform = { value: 500 };

  const sharedAtmoUniforms = {
    tDepth: depthTexUniform,
    uUseSoftDepth: useSoftDepthUniform,
    uCameraNear: nearUniform,
    uCameraFar: farUniform,
    uSunDirection: atmosphere.uniforms.uSunDirection,
    uHorizonColor: atmosphere.uniforms.uHorizonColor,
    uSunColor: atmosphere.uniforms.uSunColor,
    uAtmosphereDensity: atmosphere.uniforms.uAtmosphereDensity,
    uAerialScale: atmosphere.uniforms.uAerialScale,
  };

  const seasonModeUniform = { value: 0.0 };
  const nightFactorUniform = { value: 0.0 };

  const makeAmbientMat = (additive: boolean, direct: boolean) =>
    new THREE.ShaderMaterial({
      vertexShader: AMBIENT_ANALYTICAL_VERTEX,
      fragmentShader: AMBIENT_FRAGMENT,
      transparent: true,
      depthTest: direct,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: simTimeUniform,
        uTableTopY: tableTopUniform,
        uCloudWindDir: atmosphere.uniforms.uCloudWindDir,
        uPassMode: { value: additive ? 1.0 : 0.0 },
        uSeasonMode: seasonModeUniform,
        uNightFactor: nightFactorUniform,
        uSoftDepthRange: { value: additive ? 0.85 : 0.5 },
        ...sharedAtmoUniforms,
      },
    });

  // Burst Ring Buffer (static attributes written ONLY when triggered!)
  const burstGeo = createUnitQuadInstanced();
  const aStartPos = new Float32Array(maxBurst * 3);
  const aVelocity = new Float32Array(maxBurst * 3);
  const aSpawnTime = new Float32Array(maxBurst);
  const aLifeTime = new Float32Array(maxBurst);
  const aSeed = new Float32Array(maxBurst);
  const aType = new Float32Array(maxBurst);
  const aColor = new Float32Array(maxBurst * 3);
  const aSize = new Float32Array(maxBurst);
  aSpawnTime.fill(-1000);

  const attrStartPos = new THREE.InstancedBufferAttribute(aStartPos, 3);
  const attrVelocity = new THREE.InstancedBufferAttribute(aVelocity, 3);
  const attrSpawnTime = new THREE.InstancedBufferAttribute(aSpawnTime, 1);
  const attrLifeTime = new THREE.InstancedBufferAttribute(aLifeTime, 1);
  const attrSeed = new THREE.InstancedBufferAttribute(aSeed, 1);
  const attrType = new THREE.InstancedBufferAttribute(aType, 1);
  const attrColor = new THREE.InstancedBufferAttribute(aColor, 3);
  const attrSize = new THREE.InstancedBufferAttribute(aSize, 1);

  burstGeo.setAttribute('aStartPos', attrStartPos);
  burstGeo.setAttribute('aVelocity', attrVelocity);
  burstGeo.setAttribute('aSpawnTime', attrSpawnTime);
  burstGeo.setAttribute('aLifeTime', attrLifeTime);
  burstGeo.setAttribute('aSeed', attrSeed);
  burstGeo.setAttribute('aType', attrType);
  burstGeo.setAttribute('aColor', attrColor);
  burstGeo.setAttribute('aSize', attrSize);
  burstGeo.instanceCount = maxBurst;

  const makeBurstMat = (additive: boolean, direct: boolean) =>
    new THREE.ShaderMaterial({
      vertexShader: BURST_VERTEX,
      fragmentShader: BURST_FRAGMENT,
      transparent: true,
      depthTest: direct,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: simTimeUniform,
        uTableTopY: tableTopUniform,
        uPassMode: { value: additive ? 1.0 : 0.0 },
        uSoftDepthRange: { value: additive ? 0.65 : 0.45 },
        ...sharedAtmoUniforms,
      },
    });

  // Soft multi-pass meshes (for desktop_high HDR pipeline)
  const ambientNormalMat = makeAmbientMat(false, false);
  const ambientAddMat = makeAmbientMat(true, false);
  const burstNormalMat = makeBurstMat(false, false);
  const burstAddMat = makeBurstMat(true, false);

  const ambientNormalMesh = new THREE.Mesh(ambientGeo, ambientNormalMat);
  const ambientAddMesh = new THREE.Mesh(ambientGeo, ambientAddMat);
  const burstNormalMesh = new THREE.Mesh(burstGeo, burstNormalMat);
  const burstAddMesh = new THREE.Mesh(burstGeo, burstAddMat);
  ambientNormalMesh.frustumCulled = false;
  ambientAddMesh.frustumCulled = false;
  burstNormalMesh.frustumCulled = false;
  burstAddMesh.frustumCulled = false;

  const renderNormalScene = new THREE.Scene();
  renderNormalScene.add(ambientNormalMesh, burstNormalMesh);
  const renderAddScene = new THREE.Scene();
  renderAddScene.add(ambientAddMesh, burstAddMesh);

  // Direct single-pass meshes (for mobile/low-end — zero FBOs, zero DepthTexture overhead!)
  const directAmbientNormalMat = makeAmbientMat(false, true);
  const directAmbientAddMat = makeAmbientMat(true, true);
  const directBurstNormalMat = makeBurstMat(false, true);
  const directBurstAddMat = makeBurstMat(true, true);

  const directAmbientNormal = new THREE.Mesh(ambientGeo, directAmbientNormalMat);
  const directAmbientAdd = new THREE.Mesh(ambientGeo, directAmbientAddMat);
  const directBurstNormal = new THREE.Mesh(burstGeo, directBurstNormalMat);
  const directBurstAdd = new THREE.Mesh(burstGeo, directBurstAddMat);
  directAmbientNormal.frustumCulled = false;
  directAmbientAdd.frustumCulled = false;
  directBurstNormal.frustumCulled = false;
  directBurstAdd.frustumCulled = false;
  directAmbientNormal.renderOrder = 20;
  directAmbientAdd.renderOrder = 21;
  directBurstNormal.renderOrder = 22;
  directBurstAdd.renderOrder = 23;
  directAmbientNormal.userData.__skipAtmo = true;
  directAmbientAdd.userData.__skipAtmo = true;
  directBurstNormal.userData.__skipAtmo = true;
  directBurstAdd.userData.__skipAtmo = true;

  const directGroup = new THREE.Group();
  directGroup.name = 'GPUParticlesDirect';
  directGroup.add(directAmbientNormal, directAmbientAdd, directBurstNormal, directBurstAdd);

  // Velocity write pass for Motion Blur (desktop_high only)
  const burstVelMat = new THREE.ShaderMaterial({
    vertexShader: BURST_VELOCITY_VERTEX,
    fragmentShader: BURST_VELOCITY_FRAGMENT,
    depthTest: true,
    depthWrite: false,
    blending: THREE.NoBlending,
    uniforms: {
      uTime: simTimeUniform,
      uDt: simDtUniform,
      uTableTopY: tableTopUniform,
      uCurrViewProj: { value: new THREE.Matrix4() },
      uPrevViewProj: { value: new THREE.Matrix4() },
    },
  });
  const burstVelMesh = new THREE.Mesh(burstGeo, burstVelMat);
  burstVelMesh.frustumCulled = false;
  const renderVelScene = new THREE.Scene();
  renderVelScene.add(burstVelMesh);

  let writeCursor = 0;
  let currentSimTime = 0;
  let burstActiveUntil = -1;

  const markBurstDirty = () => {
    attrStartPos.needsUpdate = true;
    attrVelocity.needsUpdate = true;
    attrSpawnTime.needsUpdate = true;
    attrLifeTime.needsUpdate = true;
    attrSeed.needsUpdate = true;
    attrType.needsUpdate = true;
    attrColor.needsUpdate = true;
    attrSize.needsUpdate = true;
  };

  const pushParticle = (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    type: number,
    r: number,
    g: number,
    b: number,
    size: number,
  ) => {
    const idx = writeCursor;
    writeCursor = (writeCursor + 1) % maxBurst;
    const i3 = idx * 3;
    aStartPos[i3] = px;
    aStartPos[i3 + 1] = py;
    aStartPos[i3 + 2] = pz;
    aVelocity[i3] = vx;
    aVelocity[i3 + 1] = vy;
    aVelocity[i3 + 2] = vz;
    aSpawnTime[idx] = currentSimTime;
    aLifeTime[idx] = life;
    aSeed[idx] = Math.random();
    aType[idx] = type;
    aColor[i3] = r;
    aColor[i3 + 1] = g;
    aColor[i3 + 2] = b;
    aSize[idx] = size;
    if (currentSimTime + life > burstActiveUntil) {
      burstActiveUntil = currentSimTime + life + 0.1;
    }
  };

  const emitPanDust = (worldPos: THREE.Vector3, count = Math.min(48, Math.floor(maxBurst * 0.18))) => {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.7 + Math.random() * 1.9;
      const warm = Math.random() > 0.35;
      pushParticle(
        worldPos.x + (Math.random() - 0.5) * 0.65,
        worldPos.y + Math.random() * 0.16,
        worldPos.z + (Math.random() - 0.5) * 0.55,
        Math.cos(ang) * spd,
        0.55 + Math.random() * 1.15,
        Math.sin(ang) * spd,
        0.55 + Math.random() * 0.6,
        0,
        warm ? 0.84 : 0.92,
        warm ? 0.76 : 0.74,
        warm ? 0.58 : 0.38,
        0.16 + Math.random() * 0.14,
      );
    }
    markBurstDirty();
  };

  const emitVictoryBurst = (
    centerPos: THREE.Vector3,
    mascotPos?: THREE.Vector3,
    count = Math.min(360, Math.floor(maxBurst * 0.75)),
  ) => {
    const palette: Array<[number, number, number]> = [
      [0.21, 0.70, 0.41],
      [0.95, 0.72, 0.22],
      [0.92, 0.44, 0.32],
      [0.49, 0.38, 0.87],
      [0.23, 0.60, 0.85],
      [0.95, 0.49, 0.55],
    ];
    for (let i = 0; i < count; i++) {
      const aroundMascot = mascotPos && i > count * 0.72;
      const origin = aroundMascot ? mascotPos : centerPos;
      const ang = Math.random() * Math.PI * 2;
      const rRoll = Math.random();
      if (rRoll < 0.46) {
        const spd = (aroundMascot ? 1.8 : 2.5) + Math.random() * 5.0;
        const emerald = Math.random() < 0.26;
        pushParticle(
          origin.x + (Math.random() - 0.5) * 0.9,
          origin.y + (Math.random() - 0.5) * 0.4,
          origin.z + (Math.random() - 0.5) * 0.6,
          Math.cos(ang) * spd,
          3.2 + Math.random() * 5.2,
          Math.sin(ang) * spd,
          1.15 + Math.random() * 1.1,
          1,
          emerald ? 0.22 : 0.96,
          emerald ? 0.86 : 0.72,
          emerald ? 0.46 : 0.16,
          0.19 + Math.random() * 0.17,
        );
      } else if (rRoll < 0.82) {
        const spd = 2.0 + Math.random() * 5.4;
        const c = palette[i % palette.length];
        pushParticle(
          origin.x + (Math.random() - 0.5) * 1.2,
          origin.y + Math.random() * 0.6,
          origin.z + (Math.random() - 0.5) * 0.7,
          Math.cos(ang) * spd,
          3.8 + Math.random() * 5.0,
          Math.sin(ang) * spd,
          1.5 + Math.random() * 1.2,
          2,
          c[0],
          c[1],
          c[2],
          0.12 + Math.random() * 0.08,
        );
      } else {
        const spd = 2.4 + Math.random() * 4.6;
        const coral = Math.random() < 0.5;
        pushParticle(
          origin.x + (Math.random() - 0.5) * 0.8,
          origin.y + Math.random() * 0.4,
          origin.z + (Math.random() - 0.5) * 0.5,
          Math.cos(ang) * spd,
          2.6 + Math.random() * 4.5,
          Math.sin(ang) * spd,
          0.95 + Math.random() * 0.8,
          3,
          coral ? 0.96 : 0.22,
          coral ? 0.48 : 0.88,
          coral ? 0.28 : 0.48,
          0.09 + Math.random() * 0.07,
        );
      }
    }
    markBurstDirty();
  };

  const emitHeavySparks = (
    worldPos: THREE.Vector3,
    directionSign = 1,
    count = Math.min(72, Math.floor(maxBurst * 0.24)),
  ) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.random() - 0.5) * 1.9 + (directionSign > 0 ? 0.25 : Math.PI - 0.25);
      const isSteam = i % 3 === 0;
      const spd = isSteam ? 0.9 + Math.random() * 1.6 : 1.8 + Math.random() * 3.8;
      pushParticle(
        worldPos.x + (Math.random() - 0.5) * 0.7,
        worldPos.y + Math.random() * 0.22,
        worldPos.z + (Math.random() - 0.5) * 0.5,
        Math.cos(ang) * spd,
        isSteam ? 1.1 + Math.random() * 1.5 : 1.6 + Math.random() * 3.0,
        (Math.random() - 0.5) * spd * 0.85,
        isSteam ? 0.65 + Math.random() * 0.5 : 0.5 + Math.random() * 0.6,
        isSteam ? 0 : 3,
        isSteam ? 0.88 : 0.96,
        isSteam ? 0.66 : 0.46,
        isSteam ? 0.48 : 0.16,
        isSteam ? 0.18 + Math.random() * 0.13 : 0.08 + Math.random() * 0.06,
      );
    }
    markBurstDirty();
  };

  const update = (dt: number, elapsedSec: number) => {
    currentSimTime = elapsedSec;
    simTimeUniform.value = elapsedSec;
    simDtUniform.value = Math.min(0.05, Math.max(0.001, dt));
    // Skip rendering burst quads completely when no burst is alive (0 vertex cost when idle!)
    const hasActiveBurst = elapsedSec <= burstActiveUntil;
    burstNormalMesh.visible = hasActiveBurst;
    burstAddMesh.visible = hasActiveBurst;
    directBurstNormal.visible = hasActiveBurst;
    directBurstAdd.visible = hasActiveBurst;
    burstVelMesh.visible = hasActiveBurst;
    useSoftDepthUniform.value = 0.0;
  };

  const render = (r: THREE.WebGLRenderer, depthTexture: THREE.DepthTexture, camera: THREE.PerspectiveCamera) => {
    depthTexUniform.value = depthTexture;
    useSoftDepthUniform.value = 1.0;
    nearUniform.value = camera.near;
    farUniform.value = camera.far;

    const prevAutoClear = r.autoClear;
    r.autoClear = false;
    r.render(renderNormalScene, camera);
    r.render(renderAddScene, camera);
    r.autoClear = prevAutoClear;
    useSoftDepthUniform.value = 0.0;
  };

  const renderBurstVelocity = (
    r: THREE.WebGLRenderer,
    currViewProj: THREE.Matrix4,
    prevViewProj: THREE.Matrix4,
    camera: THREE.PerspectiveCamera,
  ) => {
    if (currentSimTime > burstActiveUntil) return;
    burstVelMat.uniforms.uCurrViewProj.value.copy(currViewProj);
    burstVelMat.uniforms.uPrevViewProj.value.copy(prevViewProj);
    r.render(renderVelScene, camera);
  };

  const setTableTopY = (y: number) => {
    tableTopY = y;
    tableTopUniform.value = y;
  };

  const setSeasonMood = (seasonIndex: number, nightFactor: number) => {
    seasonModeUniform.value = seasonIndex;
    nightFactorUniform.value = nightFactor;
    const hasFallingParticles = seasonIndex !== 1;
    ambientNormalMesh.visible = hasFallingParticles;
    directAmbientNormal.visible = hasFallingParticles;
  };

  const dispose = () => {
    ambientGeo.dispose();
    burstGeo.dispose();
    ambientNormalMat.dispose();
    ambientAddMat.dispose();
    burstNormalMat.dispose();
    burstAddMat.dispose();
    directAmbientNormalMat.dispose();
    directAmbientAddMat.dispose();
    directBurstNormalMat.dispose();
    directBurstAddMat.dispose();
    burstVelMat.dispose();
  };

  return {
    getDirectGroup: () => directGroup,
    update,
    render,
    renderBurstVelocity,
    emitPanDust,
    emitVictoryBurst,
    emitHeavySparks,
    setTableTopY,
    setSeasonMood,
    dispose,
  };
}
