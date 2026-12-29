import * as THREE from 'three';
import { computeSeasonMoodLook, type SeasonMood } from './seasonMood';

export interface AtmosphereConfig {
  sunDirection: THREE.Vector3;
  rayleighCoeff: THREE.Vector3;
  mieCoeff: number;
  mieDirectionalG: number;
  atmosphereDensity: number;
  aerialScale: number;
  cloudCoverage: number;
  cloudShadowStrength: number;
  cloudWindSpeed: number;
  /** When true, renders fluffy zero-raymarch cumulus clouds directly in the main Sky Dome (mobile/low-end) */
  skyDomeClouds?: boolean;
  /** Skip initial PMREM bake when caller immediately calls setSeasonMood on mount */
  skipInitialEnv?: boolean;
}

export interface AtmosphereUniforms {
  uSunDirection: { value: THREE.Vector3 };
  uRayleighCoeff: { value: THREE.Vector3 };
  uMieCoeff: { value: number };
  uMieDirectionalG: { value: number };
  uAtmosphereDensity: { value: number };
  uAerialScale: { value: number };
  uTime: { value: number };
  uCloudCoverage: { value: number };
  uCloudShadowStrength: { value: number };
  uCloudWindDir: { value: THREE.Vector3 };
  /** Precomputed CPU uniforms eliminate heavy per-fragment Rayleigh/Mie sky recomputation on every mesh */
  uHorizonColor: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  /** 4 Seasons × 5 Times of Day crisp palette uniforms (zero gray fog!) */
  uUseMoodPalette: { value: number };
  uMoodZenith: { value: THREE.Color };
  uMoodHorizon: { value: THREE.Color };
  uMoodLower: { value: THREE.Color };
  uMoodCloudLit: { value: THREE.Color };
  uMoodCloudShade: { value: THREE.Color };
  uMoodStarStrength: { value: number };
  uMoodSunTint: { value: THREE.Color };
  uMoodNightFactor: { value: number };
}

export interface AtmosphereLightingState {
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  horizonColor: THREE.Color;
  zenithColor: THREE.Color;
}

export interface AtmosphereSystem {
  uniforms: AtmosphereUniforms;
  skyDome: THREE.Mesh;
  skyScene: THREE.Scene;
  getConfig: () => AtmosphereConfig;
  getLightingState: () => AtmosphereLightingState;
  setSunDirection: (dir: THREE.Vector3) => void;
  setParams: (partial: Partial<AtmosphereConfig>) => void;
  setSeasonMood: (mood: SeasonMood) => void;
  getSeasonMood: () => SeasonMood | null;
  setTime: (elapsedSec: number) => void;
  updateEnvironment: () => void;
  applyToScene: (root: THREE.Object3D) => void;
  updateSkyPosition: (cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

// Default sun matches the Dragon City warm top-left-front key light angle: (-7.5, 11.5, 8.2)
export const DEFAULT_SUN_DIRECTION = new THREE.Vector3(-7.5, 11.5, 8.2).normalize();
export const DEFAULT_CLOUD_WIND_DIR = new THREE.Vector3(0.86, 0.0, 0.51).normalize();

export const DEFAULT_ATMOSPHERE_CONFIG: AtmosphereConfig = {
  sunDirection: DEFAULT_SUN_DIRECTION.clone(),
  // Normalized RGB Rayleigh scattering coefficients tuned for rich azure zenith + calm bright horizon
  rayleighCoeff: new THREE.Vector3(0.18, 0.48, 0.96),
  mieCoeff: 0.0055,
  mieDirectionalG: 0.78,
  atmosphereDensity: 1.0,
  aerialScale: 1.0,
  // Balanced Dragon City / Zelda fluffy cumulus coverage + subtle 14% moving shadows
  cloudCoverage: 0.48,
  cloudShadowStrength: 0.14,
  cloudWindSpeed: 1.0,
};

/**
 * Shared GLSL Rayleigh + Mie atmospheric scattering model.
 * Exported so VolumetricCloudSystem uses the exact same sky, transmittance, and phase math.
 * Outputs linear HDR radiance calibrated for ACESFilmicToneMapping at exposure 0.85
 * so the sky and horizon haze stay vibrant and rich without blowing out to white.
 */
export const ATMO_SCATTERING_GLSL = /* glsl */ `
const float ATMO_PI = 3.14159265359;

float atmoRayleighPhase(float cosTheta) {
  return (3.0 / (16.0 * ATMO_PI)) * (1.0 + cosTheta * cosTheta);
}

float atmoMiePhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(0.001, 1.0 + g2 - 2.0 * g * cosTheta);
  return (1.0 - g2) / (4.0 * ATMO_PI * pow(denom, 1.5));
}

vec3 atmoSunTransmittance(vec3 sunDir, vec3 rayleighCoeff, float mieCoeff, float density) {
  float sunElev = clamp(sunDir.y, 0.0, 1.0);
  float airMass = min(6.5, 1.0 / (sunElev + 0.16));
  vec3 betaR = rayleighCoeff * density * 0.24;
  float betaM = mieCoeff * density * 14.0;
  return exp(-(betaR + vec3(betaM)) * airMass);
}

vec3 evaluateAtmosphereSky(
  vec3 dir,
  vec3 sunDir,
  vec3 rayleighCoeff,
  float mieCoeff,
  float mieG,
  float density,
  bool includeSunDisc
) {
  vec3 d = normalize(dir);
  vec3 s = normalize(sunDir);

  float cosTheta = dot(d, s);
  float sunElev = clamp(s.y, -0.15, 1.0);
  float dayFactor = smoothstep(-0.12, 0.25, sunElev);
  float sunsetFactor = pow(max(0.0001, 1.0 - clamp(sunElev * 1.45, 0.0, 1.0)), 2.1) * dayFactor;

  // Optical depth grows toward the horizon for smooth Rayleigh gradient
  float elev = clamp(d.y, 0.0, 1.0);
  float horizonBand = pow(max(0.0001, 1.0 - elev), 2.35);
  float lowerSky = smoothstep(0.04, -0.45, d.y);

  // Sun transmittance shifts sky & Mie warmth naturally when sunDirection moves toward horizon
  vec3 sunTrans = atmoSunTransmittance(s, rayleighCoeff, mieCoeff, density);

  // Vibrant cerulean zenith -> warm sunlit peach-sky horizon (calibrated for exposure 0.85)
  vec3 zenithBase = vec3(0.065, 0.34, 0.90);
  vec3 horizonBase = vec3(0.68, 0.69, 0.72);
  vec3 rayleighTint = clamp(rayleighCoeff / vec3(0.18, 0.48, 0.96), 0.35, 1.8);

  vec3 zenithCol = zenithBase * mix(vec3(1.0), rayleighTint, 0.55);
  vec3 horizonCol = horizonBase * mix(vec3(1.0), rayleighTint, 0.2);

  // Dreamy soft peach-gold warmth along the lower horizon band (just like storybook sky art)
  float warmBand = exp(-abs(d.y - 0.01) * 5.2) * dayFactor;
  horizonCol = mix(horizonCol, vec3(0.95, 0.72, 0.52), 0.42);

  // Stronger warm golden-peach shift during low sun angles
  vec3 sunsetHorizon = vec3(1.05, 0.52, 0.28);
  vec3 sunsetZenith = vec3(0.14, 0.22, 0.48);
  zenithCol = mix(zenithCol, sunsetZenith, sunsetFactor * 0.72);
  horizonCol = mix(horizonCol, sunsetHorizon, sunsetFactor * 0.72);

  float rPhase = atmoRayleighPhase(cosTheta);
  float rBoost = mix(0.94, 1.16, clamp(rPhase * 4.2, 0.0, 1.0));
  vec3 skyCol = mix(zenithCol, horizonCol, horizonBand) * rBoost;
  skyCol = mix(skyCol, vec3(0.96, 0.76, 0.56), warmBand * 0.34);

  // Blend soft golden-apricot cloud glow beneath the horizon so floating islands feel sunlit
  vec3 lowerCol = mix(vec3(0.76, 0.68, 0.64), vec3(0.92, 0.72, 0.52), 0.48);
  skyCol = mix(skyCol, lowerCol, lowerSky * 0.78);

  // Mie forward scattering glow around sunDirection (comfortably bounded to avoid whiteout)
  float mPhase = atmoMiePhase(cosTheta, mieG);
  float mieIntensity = mieCoeff * 26.0 * density * (0.65 + horizonBand * 0.75 + sunsetFactor * 1.1);
  vec3 mieGlow = sunTrans * min(mPhase * mieIntensity, 0.85) * vec3(1.08, 0.95, 0.76);
  skyCol += mieGlow * dayFactor;

  // Soft warm solar halo + crisp subtle disc on the Sky Dome only
  if (includeSunDisc) {
    float sunHalo = pow(max(0.0001, cosTheta), 42.0) * 0.36;
    float sunDisc = smoothstep(0.9986, 0.99945, cosTheta) * 0.95;
    float horizonMask = smoothstep(-0.08, 0.05, d.y);
    skyCol += sunTrans * (sunHalo + sunDisc) * vec3(1.12, 0.98, 0.78) * horizonMask * dayFactor;
  }

  // Gentle density response & twilight darkening if sun drops below horizon
  float nightDim = mix(0.18, 1.0, dayFactor);
  skyCol *= nightDim * mix(0.75, 1.08, clamp(density, 0.25, 2.0) * 0.6);

  return skyCol;
}
`;

/**
 * Shared GLSL 3D billowy FBM / Perlin-Worley style cloud noise & sun-projected shadow field.
 * Reused identically by VolumetricCloudSystem raymarching, PMREM sky dome clouds,
 * and onBeforeCompile global cloud shadows across all 3D scene materials.
 */
export const CLOUD_NOISE_GLSL = /* glsl */ `
float cloudHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float cloudHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float cloudValueNoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = cloudHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = cloudHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = cloudHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = cloudHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = cloudHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = cloudHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = cloudHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = cloudHash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}

// Fast billowy ridge/Worley-like shaping for puffy stylized cumulus lobes
float cloudWorleyBillow(vec3 p) {
  float n1 = cloudValueNoise3D(p);
  float n2 = cloudValueNoise3D(p * 2.03 + vec3(13.7, 7.1, 5.3));
  float billow1 = 1.0 - abs(n1 * 2.0 - 1.0);
  float billow2 = 1.0 - abs(n2 * 2.0 - 1.0);
  return mix(n1, billow1 * 0.65 + billow2 * 0.35, 0.62);
}

float cloudFbm3D(vec3 p) {
  // Fast 2-octave billowy noise: ~6x lighter than 4-octave while keeping fluffy rounded cumulus silhouettes
  float value = 0.68 * cloudWorleyBillow(p);
  p = p.yzx * vec3(1.02, 0.98, 1.04) + vec3(4.3, 1.7, 2.9);
  value += 0.32 * cloudWorleyBillow(p * 2.02);
  return value;
}

float cloudFbm2D(vec2 p) {
  float v = 0.0;
  float amp = 0.64;
  float freq = 1.0;
  for (int i = 0; i < 2; i++) {
    vec2 i2 = floor(p * freq);
    vec2 f2 = fract(p * freq);
    f2 = f2 * f2 * (3.0 - 2.0 * f2);
    float a = cloudHash21(i2);
    float b = cloudHash21(i2 + vec2(1.0, 0.0));
    float c = cloudHash21(i2 + vec2(0.0, 1.0));
    float d = cloudHash21(i2 + vec2(1.0, 1.0));
    float n = mix(mix(a, b, f2.x), mix(c, d, f2.x), f2.y);
    float billow = 1.0 - abs(n * 2.0 - 1.0);
    v += amp * mix(n, billow, 0.48);
    p = p.yx * vec2(1.05, -1.03) + vec2(11.3, 6.7);
    freq *= 2.1;
    amp *= 0.36;
  }
  return v;
}

// Ultra-light trigonometric moving cloud shadow (~10x faster than multi-octave hash noise per mesh pixel!)
float sampleCloudShadowFast(vec3 worldPos, vec3 sunDir, float timeSec, vec3 windDir, float coverage) {
  float sunY = max(0.32, sunDir.y);
  float t = (22.0 - worldPos.y) / sunY;
  vec2 uv = (worldPos.xz + sunDir.xz * clamp(t, 0.0, 90.0) - windDir.xz * (timeSec * 1.15)) * 0.065;
  float w1 = sin(uv.x * 1.7 + cos(uv.y * 1.3)) * 0.5 + 0.5;
  float w2 = sin(uv.y * 2.1 - uv.x * 0.9 + 1.4) * 0.5 + 0.5;
  float n = w1 * 0.6 + w2 * 0.4;
  float thresh = mix(0.76, 0.52, clamp(coverage, 0.0, 1.0));
  return smoothstep(thresh - 0.14, thresh + 0.22, n);
}
`;

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = position;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uSunDirection;
uniform vec3 uRayleighCoeff;
uniform float uMieCoeff;
uniform float uMieDirectionalG;
uniform float uAtmosphereDensity;
uniform float uTime;
uniform float uCloudCoverage;
uniform vec3 uCloudWindDir;
uniform float uSkyCloudLayer;
uniform float uUseMoodPalette;
uniform vec3 uMoodZenith;
uniform vec3 uMoodHorizon;
uniform vec3 uMoodLower;
uniform vec3 uMoodCloudLit;
uniform vec3 uMoodCloudShade;
uniform float uMoodStarStrength;
uniform vec3 uMoodSunTint;
uniform float uMoodNightFactor;

varying vec3 vWorldDir;

${ATMO_SCATTERING_GLSL}
${CLOUD_NOISE_GLSL}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDirection);
  vec3 col;

  if (uUseMoodPalette > 0.5) {
    // Clean diorama-tuned vertical gradient so the sky visible BEHIND the floating island is vibrant & fog-free
    float tUpper = smoothstep(-0.14, 0.48, dir.y);
    float tLower = smoothstep(0.02, -0.5, dir.y);
    col = mix(uMoodHorizon, uMoodZenith, tUpper);
    col = mix(col, uMoodLower, tLower * 0.72);
    // Gentle linear boost tuned for ACESFilmic exposure 0.85 so colors stay vivid like the concept sheet
    col *= 1.18;

    // Soft sun halo (day/dawn/sunset) or delicate silvery moon glow (night)
    float cosSun = max(0.0, dot(dir, sunDir));
    float haloPow = mix(10.0, 22.0, uMoodNightFactor);
    float haloAmp = mix(0.28, 0.16, uMoodNightFactor);
    col += uMoodSunTint * (pow(cosSun, haloPow) * haloAmp + smoothstep(0.9965, 0.9992, cosSun) * mix(0.55, 0.35, uMoodNightFactor));

    // Crisp zero-texture, zero-trig twinkling stars gated strictly to visible upper/mid sky
    if (uMoodStarStrength > 0.02 && dir.y > -0.44) {
      float starBand = smoothstep(-0.44, 0.14, dir.y);
      vec2 sUv = (dir.xz / (abs(dir.y) + 0.58)) * 18.0;
      vec2 cell = floor(sUv);
      vec2 local = fract(sUv) - 0.5;
      float h = cloudHash21(cell);
      if (h > 0.945) {
        vec2 jitter = vec2(cloudHash21(cell + 17.3), cloudHash21(cell + 41.9)) - 0.5;
        float dist = length(local - jitter * 0.55);
        float twinkle = 0.62 + 0.38 * sin(uTime * (1.8 + fract(h * 57.0) * 2.2) + h * 120.0);
        float star = smoothstep(0.11, 0.015, dist) * twinkle * starBand * uMoodStarStrength;
        col += mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.96, 0.86), fract(h * 19.0)) * star * 1.45;
      }
    }
  } else {
    col = evaluateAtmosphereSky(
      dir,
      uSunDirection,
      uRayleighCoeff,
      uMieCoeff,
      uMieDirectionalG,
      uAtmosphereDensity,
      true
    );
  }

  // Lush zero-raymarch stylized cumulus clouds baked into Sky Dome (for PMREM AND ultra-light mobile rendering!)
  if (uSkyCloudLayer > 0.5) {
    float upMask = smoothstep(-0.08, 0.12, dir.y) * smoothstep(0.95, 0.32, dir.y);
    float lowSeaMask = smoothstep(0.06, -0.36, dir.y);
    vec2 windDrift = uCloudWindDir.xz * (uTime * 0.02);
    vec2 projUv = dir.xz / (abs(dir.y) + 0.28) * 1.15 - windDrift;
    float cNoise = cloudFbm2D(projUv);
    float cLitSample = cloudFbm2D(projUv + sunDir.xz * 0.16);
    float thresh = mix(0.68, 0.42, clamp(uCloudCoverage, 0.0, 1.0));
    float upperCloud = smoothstep(thresh - 0.08, thresh + 0.22, cNoise) * upMask * 0.72;
    float seaCloud = smoothstep(0.38, 0.72, cNoise) * lowSeaMask * 0.48;
    float cloudAmt = clamp(upperCloud + seaCloud, 0.0, 0.78);
    float sunAlign = max(0.0001, dot(dir, sunDir));
    float selfShade = clamp(0.48 + (cNoise - cLitSample) * 1.25, 0.22, 1.0);
    if (uUseMoodPalette > 0.5) {
      vec3 cloudCol = mix(uMoodCloudShade, uMoodCloudLit, selfShade * 0.78 + 0.22) * 1.12;
      col = mix(col, cloudCol, cloudAmt);
    } else {
      vec3 sunTrans = atmoSunTransmittance(sunDir, uRayleighCoeff, uMieCoeff, uAtmosphereDensity);
      float silverLining = pow(sunAlign, 4.0) * 0.28;
      vec3 cloudLit = sunTrans * (mix(vec3(0.88, 0.92, 0.96), vec3(1.06, 0.99, 0.88), pow(sunAlign, 2.0)) + vec3(silverLining));
      vec3 cloudShade = mix(col, vec3(0.42, 0.64, 0.86), 0.42);
      vec3 cloudCol = mix(cloudShade, cloudLit, selfShade * 0.78 + 0.22);
      col = mix(col, cloudCol, cloudAmt);
    }
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Ultra-light fragment injection for ALL 3D meshes (~20x faster than full Rayleigh+Mie+FBM per fragment!)
const ATMO_FRAGMENT_PARS = /* glsl */ `
uniform vec3 uSunDirection;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform float uAtmosphereDensity;
uniform float uAerialScale;
uniform float uTime;
uniform float uCloudCoverage;
uniform float uCloudShadowStrength;
uniform vec3 uCloudWindDir;

varying vec3 vAtmoWorldPos;

float sampleCloudShadowFast(vec3 worldPos, vec3 sunDir, float timeSec, vec3 windDir, float coverage) {
  float sunY = max(0.32, sunDir.y);
  float t = (22.0 - worldPos.y) / sunY;
  vec2 uv = (worldPos.xz + sunDir.xz * clamp(t, 0.0, 90.0) - windDir.xz * (timeSec * 1.15)) * 0.065;
  float w1 = sin(uv.x * 1.7 + cos(uv.y * 1.3)) * 0.5 + 0.5;
  float w2 = sin(uv.y * 2.1 - uv.x * 0.9 + 1.4) * 0.5 + 0.5;
  float n = w1 * 0.6 + w2 * 0.4;
  float thresh = mix(0.76, 0.52, clamp(coverage, 0.0, 1.0));
  return smoothstep(thresh - 0.14, thresh + 0.22, n);
}
`;

const ATMO_FRAGMENT_INJECT = /* glsl */ `
{
  vec3 atmoToFrag = vAtmoWorldPos - cameraPosition;
  float atmoDistSq = dot(atmoToFrag, atmoToFrag);
  float atmoDist = sqrt(max(0.0001, atmoDistSq));
  vec3 atmoSunNorm = normalize(uSunDirection);

  // Subtle moving global cloud shadows (fast trig wave, max ~14% dimming)
  float atmoCloudShade = sampleCloudShadowFast(vAtmoWorldPos, atmoSunNorm, uTime, uCloudWindDir, uCloudCoverage);
  gl_FragColor.rgb *= 1.0 - (atmoCloudShade * uCloudShadowStrength * smoothstep(0.02, 0.3, atmoSunNorm.y));

  // Razor-clean hero island (zero haze inside 16 units) while distant islands keep gentle atmospheric depth
  float atmoRange = max(0.0, atmoDist - 16.0);
  float nearFade = smoothstep(14.0, 32.0, atmoDist);
  float opticalDepth = atmoRange * 0.0095 * uAtmosphereDensity * uAerialScale * nearFade;
  float atmoInWeight = 1.0 - exp(-opticalDepth * 1.08);
  vec3 atmoViewDir = atmoToFrag / atmoDist;
  float mieCos = max(0.0, dot(atmoViewDir, atmoSunNorm));
  vec3 atmoScatterCol = mix(uHorizonColor, uSunColor * 0.92, mieCos * mieCos * 0.22);

  gl_FragColor.rgb = mix(gl_FragColor.rgb, atmoScatterCol, clamp(atmoInWeight * 0.86, 0.0, 0.78));
}
`;

export function createSkyDome(
  uniforms: AtmosphereUniforms,
  radius = 320,
  includeCloudLayerForPmrem = false,
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 36, 24);
  const matUniforms: Record<string, THREE.IUniform> = {
    ...(uniforms as unknown as Record<string, THREE.IUniform>),
    uSkyCloudLayer: { value: includeCloudLayerForPmrem ? 1.0 : 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms: matUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = includeCloudLayerForPmrem ? 'PmremAtmosphereSkyDome' : 'AtmosphereSkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.userData.__isSkyDome = true;
  mesh.userData.__skipAtmo = true;
  return mesh;
}

/**
 * Computes DirectionalLight and HemisphereLight colors/intensities directly from
 * the atmospheric scattering parameters and sunDirection elevation.
 */
export function computeAtmosphereLighting(config: AtmosphereConfig): AtmosphereLightingState {
  const sunDir = config.sunDirection.clone().normalize();
  const elev = THREE.MathUtils.clamp(sunDir.y, -0.1, 1.0);
  const dayFactor = THREE.MathUtils.smoothstep(elev, -0.08, 0.25);
  const sunsetFactor = Math.pow(1 - THREE.MathUtils.clamp(elev * 1.45, 0, 1), 2.0) * dayFactor;

  const airMass = Math.min(6.0, 1.0 / (Math.max(0, elev) + 0.16));
  const betaR = config.rayleighCoeff.clone().multiplyScalar(config.atmosphereDensity * 0.24);
  const betaM = config.mieCoeff * config.atmosphereDensity * 14.0;

  // Transmittance of sunlight through the atmosphere (gives warm #FFEED4 near 46° and amber at low sun)
  const tr = Math.exp(-(betaR.x + betaM) * airMass);
  const tg = Math.exp(-(betaR.y + betaM) * airMass);
  const tb = Math.exp(-(betaR.z + betaM) * airMass);

  // Calibrate chromatic warmth gently so mid-morning stays crisp warm daylight (#FFEED4)
  const sunColor = new THREE.Color(
    THREE.MathUtils.clamp(Math.pow(tr, 0.55) * 1.05, 0.4, 1.0),
    THREE.MathUtils.clamp(Math.pow(tg, 0.55) * 1.01, 0.28, 0.96),
    THREE.MathUtils.clamp(Math.pow(tb, 0.62) * 0.98, 0.16, 0.88),
  );
  // Blend softly toward Dragon City warm-white sunlight at mid/high sun elevation
  const idealDaySun = new THREE.Color('#FFEED4');
  sunColor.lerp(idealDaySun, THREE.MathUtils.clamp(1.0 - sunsetFactor, 0, 1) * 0.62);

  // Key intensity peaks at 1.8 during sunlit play and softens as sun dips low
  const sunIntensity = THREE.MathUtils.lerp(0.55, 1.8, dayFactor * (0.78 + 0.22 * THREE.MathUtils.clamp(elev, 0, 1)));

  // Hemisphere zenith sky & warm ground bounce synced with Rayleigh/sunset shift
  const hemiSkyColor = new THREE.Color('#6FB8E8').lerp(new THREE.Color('#D99B72'), sunsetFactor * 0.58);
  const hemiGroundColor = new THREE.Color('#7A6855').lerp(new THREE.Color('#6E4E3D'), sunsetFactor * 0.45);
  const hemiIntensity = THREE.MathUtils.lerp(0.26, 0.55, dayFactor);

  // Approximate sky zenith & horizon colors (used for fallback / queries)
  const zenithColor = new THREE.Color('#54AEE0').lerp(new THREE.Color('#3F598C'), sunsetFactor * 0.65);
  const horizonColor = new THREE.Color('#B6E2F5').lerp(new THREE.Color('#F2A879'), sunsetFactor * 0.72);

  return {
    sunColor,
    sunIntensity,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    horizonColor,
    zenithColor,
  };
}

/**
 * Patches every compatible material in `root` with the global Atmospheric Scattering
 * shader via `material.onBeforeCompile`, sharing the exact same uniform object references.
 */
export function applyAtmosphericScatteringToScene(root: THREE.Object3D, uniforms: AtmosphereUniforms): void {
  root.traverse((obj) => {
    if (obj.userData?.__isSkyDome || obj.userData?.__skipAtmo) return;
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh)) return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.userData?.__skipAtmo || mat.userData?.__atmoPatched) continue;
      if (mat instanceof THREE.ShaderMaterial || mat instanceof THREE.RawShaderMaterial) continue;
      // Skip transparent contact-shadow decals / additive planes so they don't haze into blue rectangles
      if (mat.transparent && !mat.depthWrite) continue;
      if (
        !(
          mat instanceof THREE.MeshStandardMaterial ||
          mat instanceof THREE.MeshPhysicalMaterial ||
          mat instanceof THREE.MeshBasicMaterial ||
          mat instanceof THREE.MeshLambertMaterial ||
          mat instanceof THREE.MeshPhongMaterial
        )
      ) {
        continue;
      }

      const prevOnBeforeCompile = mat.onBeforeCompile;
      const prevCacheKeyFn = mat.customProgramCacheKey?.bind(mat);

      mat.customProgramCacheKey = () => {
        const prev = prevCacheKeyFn ? prevCacheKeyFn() : '';
        return prev ? `${prev}|peekamind-atmo-v1` : 'peekamind-atmo-v1';
      };

      mat.onBeforeCompile = (shader, renderer) => {
        if (prevOnBeforeCompile) {
          prevOnBeforeCompile(shader, renderer);
        }

        // Share exact uniform object references across the entire world (lean fast set!)
        shader.uniforms.uSunDirection = uniforms.uSunDirection;
        shader.uniforms.uHorizonColor = uniforms.uHorizonColor;
        shader.uniforms.uSunColor = uniforms.uSunColor;
        shader.uniforms.uAtmosphereDensity = uniforms.uAtmosphereDensity;
        shader.uniforms.uAerialScale = uniforms.uAerialScale;
        shader.uniforms.uTime = uniforms.uTime;
        shader.uniforms.uCloudCoverage = uniforms.uCloudCoverage;
        shader.uniforms.uCloudShadowStrength = uniforms.uCloudShadowStrength;
        shader.uniforms.uCloudWindDir = uniforms.uCloudWindDir;

        // Vertex shader: compute world position safely (handles InstancedMesh confetti too)
        if (!shader.vertexShader.includes('vAtmoWorldPos')) {
          shader.vertexShader = `varying vec3 vAtmoWorldPos;\n${shader.vertexShader}`;
          shader.vertexShader = shader.vertexShader.replace(
            '#include <project_vertex>',
            /* glsl */ `
            #include <project_vertex>
            {
              vec4 atmoWp = vec4(transformed, 1.0);
              #ifdef USE_INSTANCING
                atmoWp = instanceMatrix * atmoWp;
              #endif
              atmoWp = modelMatrix * atmoWp;
              vAtmoWorldPos = atmoWp.xyz;
            }
            `,
          );
        }

        // Fragment shader: inject linear-space Rayleigh/Mie aerial perspective before tone mapping
        if (!shader.fragmentShader.includes('vAtmoWorldPos')) {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <common>',
            `#include <common>\n${ATMO_FRAGMENT_PARS}`,
          );
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <tonemapping_fragment>',
            `${ATMO_FRAGMENT_INJECT}\n#include <tonemapping_fragment>`,
          );
        }
      };

      mat.userData.__atmoPatched = true;
      mat.needsUpdate = true;
    }
  });
}

/**
 * Central unified AtmosphereSystem connecting:
 * 1. Sky Dome (GLSL Rayleigh + Mie)
 * 2. PMREM environment reflections baked directly from the Sky Dome
 * 3. DirectionalLight & HemisphereLight synced from sunDirection transmittance
 * 4. Shared uniforms for all onBeforeCompile scene materials
 */
export function createAtmosphereSystem(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  keyLight: THREE.DirectionalLight,
  hemiLight: THREE.HemisphereLight,
  initialConfig?: Partial<AtmosphereConfig>,
): AtmosphereSystem {
  const config: AtmosphereConfig = {
    sunDirection: (initialConfig?.sunDirection ?? DEFAULT_ATMOSPHERE_CONFIG.sunDirection).clone().normalize(),
    rayleighCoeff: (initialConfig?.rayleighCoeff ?? DEFAULT_ATMOSPHERE_CONFIG.rayleighCoeff).clone(),
    mieCoeff: initialConfig?.mieCoeff ?? DEFAULT_ATMOSPHERE_CONFIG.mieCoeff,
    mieDirectionalG: initialConfig?.mieDirectionalG ?? DEFAULT_ATMOSPHERE_CONFIG.mieDirectionalG,
    atmosphereDensity: initialConfig?.atmosphereDensity ?? DEFAULT_ATMOSPHERE_CONFIG.atmosphereDensity,
    aerialScale: initialConfig?.aerialScale ?? DEFAULT_ATMOSPHERE_CONFIG.aerialScale,
    cloudCoverage: initialConfig?.cloudCoverage ?? DEFAULT_ATMOSPHERE_CONFIG.cloudCoverage,
    cloudShadowStrength: initialConfig?.cloudShadowStrength ?? DEFAULT_ATMOSPHERE_CONFIG.cloudShadowStrength,
    cloudWindSpeed: initialConfig?.cloudWindSpeed ?? DEFAULT_ATMOSPHERE_CONFIG.cloudWindSpeed,
  };

  const uniforms: AtmosphereUniforms = {
    uSunDirection: { value: config.sunDirection.clone() },
    uRayleighCoeff: { value: config.rayleighCoeff.clone() },
    uMieCoeff: { value: config.mieCoeff },
    uMieDirectionalG: { value: config.mieDirectionalG },
    uAtmosphereDensity: { value: config.atmosphereDensity },
    uAerialScale: { value: config.aerialScale },
    uTime: { value: 0 },
    uCloudCoverage: { value: config.cloudCoverage },
    uCloudShadowStrength: { value: config.cloudShadowStrength },
    uCloudWindDir: { value: DEFAULT_CLOUD_WIND_DIR.clone() },
    uHorizonColor: { value: new THREE.Color('#B6E2F5') },
    uSunColor: { value: new THREE.Color('#FFEED4') },
    uUseMoodPalette: { value: 0.0 },
    uMoodZenith: { value: new THREE.Color('#4EA7E2') },
    uMoodHorizon: { value: new THREE.Color('#BEE4F7') },
    uMoodLower: { value: new THREE.Color('#B2DAEE') },
    uMoodCloudLit: { value: new THREE.Color('#FFFFFF') },
    uMoodCloudShade: { value: new THREE.Color('#A2CBE5') },
    uMoodStarStrength: { value: 0.0 },
    uMoodSunTint: { value: new THREE.Color('#FFF1D8') },
    uMoodNightFactor: { value: 0.0 },
  };

  // Render fluffy zero-raymarch cumulus clouds straight on the Sky Dome when requested (mobile/low-end)
  const enableSkyDomeClouds = Boolean(initialConfig?.skyDomeClouds);
  const skyDome = createSkyDome(uniforms, 320, enableSkyDomeClouds);
  scene.add(skyDome);

  // Isolated sky scene sharing the exact same uniforms + cloud layer baked into PMREM reflections
  const skyScene = new THREE.Scene();
  const pmremSkyDome = createSkyDome(uniforms, 50, true);
  skyScene.add(pmremSkyDome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let currentEnvRT: THREE.WebGLRenderTarget | null = null;
  let lastLighting = computeAtmosphereLighting(config);

  const updateEnvironment = () => {
    const nextRT = pmrem.fromScene(skyScene, 0.04, 0.1, 120);
    scene.environment = nextRT.texture;
    scene.environmentIntensity = 0.58;
    if (currentEnvRT) {
      currentEnvRT.dispose();
    }
    currentEnvRT = nextRT;
  };

  const syncLights = () => {
    const sunDist = 16.0;
    keyLight.position.copy(config.sunDirection).multiplyScalar(sunDist);
    lastLighting = computeAtmosphereLighting(config);
    keyLight.color.copy(lastLighting.sunColor);
    keyLight.intensity = lastLighting.sunIntensity;
    hemiLight.color.copy(lastLighting.hemiSkyColor);
    hemiLight.groundColor.copy(lastLighting.hemiGroundColor);
    hemiLight.intensity = lastLighting.hemiIntensity;
    uniforms.uHorizonColor.value.copy(lastLighting.horizonColor);
    uniforms.uSunColor.value.copy(lastLighting.sunColor);
  };

  const syncUniforms = () => {
    uniforms.uSunDirection.value.copy(config.sunDirection);
    uniforms.uRayleighCoeff.value.copy(config.rayleighCoeff);
    uniforms.uMieCoeff.value = config.mieCoeff;
    uniforms.uMieDirectionalG.value = config.mieDirectionalG;
    uniforms.uAtmosphereDensity.value = config.atmosphereDensity;
    uniforms.uAerialScale.value = config.aerialScale;
    uniforms.uCloudCoverage.value = config.cloudCoverage;
    uniforms.uCloudShadowStrength.value = config.cloudShadowStrength;
  };

  let activeMood: SeasonMood | null = null;
  let lastMoodKey = '';

  const setParams = (partial: Partial<AtmosphereConfig>) => {
    if (partial.sunDirection) config.sunDirection.copy(partial.sunDirection).normalize();
    if (partial.rayleighCoeff) config.rayleighCoeff.copy(partial.rayleighCoeff);
    if (partial.mieCoeff !== undefined) config.mieCoeff = partial.mieCoeff;
    if (partial.mieDirectionalG !== undefined) config.mieDirectionalG = partial.mieDirectionalG;
    if (partial.atmosphereDensity !== undefined) config.atmosphereDensity = partial.atmosphereDensity;
    if (partial.aerialScale !== undefined) config.aerialScale = partial.aerialScale;
    if (partial.cloudCoverage !== undefined) config.cloudCoverage = partial.cloudCoverage;
    if (partial.cloudShadowStrength !== undefined) config.cloudShadowStrength = partial.cloudShadowStrength;
    if (partial.cloudWindSpeed !== undefined) config.cloudWindSpeed = partial.cloudWindSpeed;

    syncUniforms();
    syncLights();
    updateEnvironment();
  };

  const setSeasonMood = (mood: SeasonMood) => {
    const key = `${mood.season}:${mood.timeOfDay}`;
    if (key === lastMoodKey) return;
    lastMoodKey = key;
    activeMood = mood;

    const look = computeSeasonMoodLook(mood);
    config.sunDirection.copy(look.sunDirection);
    config.cloudCoverage = look.cloudCoverage;
    config.cloudShadowStrength = look.cloudShadowStrength;
    config.cloudWindSpeed = look.cloudWindSpeed;
    config.aerialScale = look.aerialScale;

    uniforms.uUseMoodPalette.value = 1.0;
    uniforms.uMoodZenith.value.copy(look.zenithColor);
    uniforms.uMoodHorizon.value.copy(look.horizonColor);
    uniforms.uMoodLower.value.copy(look.lowerSkyColor);
    uniforms.uMoodCloudLit.value.copy(look.cloudLitColor);
    uniforms.uMoodCloudShade.value.copy(look.cloudShadeColor);
    uniforms.uMoodStarStrength.value = look.starStrength;
    uniforms.uMoodSunTint.value.copy(look.sunColor);
    uniforms.uMoodNightFactor.value = look.nightFactor;

    syncUniforms();

    // Directly synchronize lighting & horizon haze colors with the exact mood palette
    keyLight.position.copy(look.sunDirection).multiplyScalar(16.0);
    keyLight.color.copy(look.sunColor);
    keyLight.intensity = look.sunIntensity;
    hemiLight.color.copy(look.hemiSkyColor);
    hemiLight.groundColor.copy(look.hemiGroundColor);
    hemiLight.intensity = look.hemiIntensity;
    uniforms.uHorizonColor.value.copy(look.horizonColor);
    uniforms.uSunColor.value.copy(look.sunColor);

    lastLighting.sunColor.copy(look.sunColor);
    lastLighting.sunIntensity = look.sunIntensity;
    lastLighting.hemiSkyColor.copy(look.hemiSkyColor);
    lastLighting.hemiGroundColor.copy(look.hemiGroundColor);
    lastLighting.hemiIntensity = look.hemiIntensity;
    lastLighting.horizonColor.copy(look.horizonColor);
    lastLighting.zenithColor.copy(look.zenithColor);

    const nextRT = pmrem.fromScene(skyScene, 0.04, 0.1, 120);
    scene.environment = nextRT.texture;
    scene.environmentIntensity = look.envIntensity;
    if (currentEnvRT) {
      currentEnvRT.dispose();
    }
    currentEnvRT = nextRT;
  };

  const setSunDirection = (dir: THREE.Vector3) => {
    setParams({ sunDirection: dir });
  };

  const setTime = (elapsedSec: number) => {
    uniforms.uTime.value = elapsedSec * config.cloudWindSpeed;
  };

  // Initial synchronized setup (skip double PMREM bake if caller immediately sets a mood)
  syncUniforms();
  syncLights();
  if (!initialConfig?.skipInitialEnv) {
    updateEnvironment();
  }

  return {
    uniforms,
    skyDome,
    skyScene,
    getConfig: () => ({
      ...config,
      sunDirection: config.sunDirection.clone(),
      rayleighCoeff: config.rayleighCoeff.clone(),
    }),
    getLightingState: () => ({
      sunColor: lastLighting.sunColor.clone(),
      sunIntensity: lastLighting.sunIntensity,
      hemiSkyColor: lastLighting.hemiSkyColor.clone(),
      hemiGroundColor: lastLighting.hemiGroundColor.clone(),
      hemiIntensity: lastLighting.hemiIntensity,
      horizonColor: lastLighting.horizonColor.clone(),
      zenithColor: lastLighting.zenithColor.clone(),
    }),
    setSunDirection,
    setParams,
    setSeasonMood,
    getSeasonMood: () => activeMood,
    setTime,
    updateEnvironment,
    applyToScene: (root: THREE.Object3D) => applyAtmosphericScatteringToScene(root, uniforms),
    updateSkyPosition: (cameraPos: THREE.Vector3) => {
      skyDome.position.copy(cameraPos);
    },
    dispose: () => {
      if (currentEnvRT) {
        currentEnvRT.dispose();
        currentEnvRT = null;
      }
      pmrem.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      pmremSkyDome.geometry.dispose();
      (pmremSkyDome.material as THREE.Material).dispose();
      scene.remove(skyDome);
    },
  };
}

/** Deterministic PRNG for procedural distant floating islands and clouds */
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

function createDisplacedRockCone(radius: number, height: number, radialSegs: number, rand: () => number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, radialSegs, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1);
    const ang = Math.atan2(z, x);
    const wobble = 1.0 + Math.sin(ang * 3.0 + rand() * 0.6) * 0.14 * (1 - Math.abs(t - 0.5)) + (rand() - 0.5) * 0.12 * t;
    pos.setX(i, x * wobble);
    pos.setZ(i, z * wobble);
    if (y > height * 0.42) {
      pos.setY(i, y + (rand() - 0.5) * height * 0.05);
    }
  }
  geo.rotateX(Math.PI); // Point downward for floating island underside
  geo.computeVertexNormals();
  return geo;
}

function createSmoothCapGeo(radius: number, thickness: number, rand: () => number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 1.04, radius * 0.94, thickness, 16, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const ang = Math.atan2(z, x);
      const lobe = 1.0 + Math.sin(ang * 4.0) * 0.06 + (rand() - 0.5) * 0.07;
      pos.setX(i, x * lobe);
      pos.setZ(i, z * lobe);
    }
    if (y > 0) {
      const mound = (1 - Math.min(1, r / (radius * 1.05))) * thickness * 0.42;
      pos.setY(i, y + mound);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createMiniTreeGroup(
  trunkMat: THREE.Material,
  foliageMat: THREE.Material,
  scale: number,
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.17 * scale, 0.85 * scale, 8), trunkMat);
  trunk.position.y = 0.4 * scale;
  g.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.SphereGeometry(0.56 * scale, 12, 10), foliageMat);
  canopy1.position.set(0, 0.98 * scale, 0);
  canopy1.scale.set(1.12, 0.88, 1.05);
  g.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(0.38 * scale, 10, 8), foliageMat);
  canopy2.position.set(0.32 * scale, 0.82 * scale, 0.12 * scale);
  g.add(canopy2);

  const canopy3 = new THREE.Mesh(new THREE.SphereGeometry(0.34 * scale, 10, 8), foliageMat);
  canopy3.position.set(-0.3 * scale, 0.8 * scale, -0.1 * scale);
  g.add(canopy3);

  return g;
}

/**
 * Builds procedural distant floating islands, rock spires, and stylized clouds
 * spread across z: -35 to -140 (left, right, and below horizon) so the top UI
 * and central balance scale dial remain completely clear while demonstrating
 * rich near -> mid -> far global atmospheric scattering depth.
 */
export function createDistantIslands(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'DistantAtmosphericWorld';

  const rand = mulberry32(20261228);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#7A6351',
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const slateRockMat = new THREE.MeshStandardMaterial({
    color: '#6B7785',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#46A657',
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const deepGrassMat = new THREE.MeshStandardMaterial({
    color: '#348E54',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: '#C7B496',
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#7B5030',
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const leafGreenMat = new THREE.MeshStandardMaterial({
    color: '#36B368',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const leafCoralMat = new THREE.MeshStandardMaterial({
    color: '#E6836B',
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  // Curated positions clear of top-center HUD banner and central balance scale dial (x:-6..6, y:-1..6)
  const islandSpecs: Array<{
    x: number;
    y: number;
    z: number;
    r: number;
    h: number;
    trees: number;
    coral?: boolean;
    hasSpire?: boolean;
    slate?: boolean;
    shards?: number;
  }> = [
    // Near-midground flanking floating islands (z: -36..-56) — clear atmospheric separation!
    { x: -16.5, y: 1.4, z: -38, r: 3.1, h: 5.2, trees: 2, shards: 2 },
    { x: 18.2, y: 2.2, z: -42, r: 3.4, h: 5.8, trees: 2, coral: true, shards: 2 },
    { x: -24.5, y: -5.4, z: -52, r: 4.5, h: 7.4, trees: 3, slate: true, shards: 3 },
    { x: 25.0, y: -4.8, z: -56, r: 4.2, h: 6.9, trees: 2, hasSpire: true, shards: 2 },

    // Mid-far floating islands & low valley ridges (z: -68..-98)
    { x: -34.0, y: 3.2, z: -74, r: 5.6, h: 9.8, trees: 2, slate: true, hasSpire: true, shards: 3 },
    { x: 38.0, y: -1.5, z: -80, r: 6.4, h: 11.2, trees: 3, shards: 3 },
    { x: -12.5, y: -13.2, z: -72, r: 7.8, h: 12.5, trees: 1, slate: true, hasSpire: true },
    { x: 14.5, y: -14.8, z: -86, r: 8.6, h: 13.8, trees: 1, slate: true, hasSpire: true },

    // Far horizon floating continents & mountain silhouettes (z: -102..-138)
    { x: -54.0, y: -3.5, z: -108, r: 9.8, h: 16.5, trees: 0, slate: true, hasSpire: true, shards: 2 },
    { x: 56.0, y: 0.8, z: -115, r: 10.6, h: 18.0, trees: 0, slate: true, hasSpire: true, shards: 2 },
    { x: -28.0, y: -16.5, z: -124, r: 14.0, h: 22.0, trees: 0, slate: true, hasSpire: true },
    { x: 32.0, y: -17.5, z: -134, r: 15.5, h: 24.0, trees: 0, slate: true, hasSpire: true },
    { x: 2.0, y: -23.5, z: -122, r: 13.0, h: 18.5, trees: 0, slate: true, hasSpire: true },
  ];

  islandSpecs.forEach((spec, idx) => {
    const island = new THREE.Group();
    island.position.set(spec.x, spec.y, spec.z);
    island.rotation.y = rand() * Math.PI * 2;
    island.userData.baseY = spec.y;
    island.userData.floatAmp = 0.22 + (idx % 4) * 0.08 + Math.abs(spec.z) * 0.0025;
    island.userData.floatSpeed = 0.35 + (idx % 5) * 0.06;
    island.userData.floatPhase = idx * 1.17;

    // Inverted tapered floating rock underside
    const body = new THREE.Mesh(
      createDisplacedRockCone(spec.r, spec.h, 11, rand),
      spec.slate ? slateRockMat : rockMat,
    );
    body.position.y = -spec.h * 0.5;
    island.add(body);

    // Subtle sandstone rim collar beneath grass cap
    const rim = new THREE.Mesh(
      createSmoothCapGeo(spec.r * 0.99, Math.max(0.45, spec.r * 0.14), rand),
      sandstoneMat,
    );
    rim.position.y = -0.14;
    island.add(rim);

    // Lush mossy grass cap on top
    const cap = new THREE.Mesh(
      createSmoothCapGeo(spec.r * 1.03, Math.max(0.55, spec.r * 0.18), rand),
      idx % 2 === 0 ? grassMat : deepGrassMat,
    );
    cap.position.y = 0.2;
    island.add(cap);

    // Optional rounded mountain peak/spire rising off-center
    if (spec.hasSpire) {
      const spireH = spec.r * (0.95 + rand() * 0.45);
      const spireGeo = new THREE.ConeGeometry(spec.r * 0.52, spireH, 9, 2);
      const pos = spireGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.setX(i, pos.getX(i) * (0.88 + rand() * 0.22));
        pos.setZ(i, pos.getZ(i) * (0.88 + rand() * 0.22));
      }
      spireGeo.computeVertexNormals();
      const spire = new THREE.Mesh(spireGeo, spec.slate ? slateRockMat : rockMat);
      spire.position.set((rand() - 0.5) * spec.r * 0.35, spireH * 0.45, (rand() - 0.5) * spec.r * 0.28);
      island.add(spire);
    }

    // Miniature smooth-foliage trees on closer islands
    for (let t = 0; t < spec.trees; t++) {
      const angle = (t / Math.max(1, spec.trees)) * Math.PI * 2 + rand() * 0.8;
      const distR = spec.r * (0.28 + rand() * 0.32);
      const tree = createMiniTreeGroup(
        trunkMat,
        spec.coral && t === 0 ? leafCoralMat : leafGreenMat,
        Math.min(1.65, spec.r * 0.32) * (0.85 + rand() * 0.32),
      );
      tree.position.set(Math.cos(angle) * distR, 0.34, Math.sin(angle) * distR);
      island.add(tree);
    }

    // Tiny hovering rock shards beneath the island
    const shardCount = spec.shards ?? 0;
    for (let s = 0; s < shardCount; s++) {
      const shardR = 0.25 + rand() * (spec.r * 0.09);
      const shard = new THREE.Mesh(
        new THREE.DodecahedronGeometry(shardR, 0),
        spec.slate ? slateRockMat : rockMat,
      );
      const sa = rand() * Math.PI * 2;
      shard.position.set(
        Math.cos(sa) * spec.r * (0.35 + rand() * 0.45),
        -spec.h * (0.72 + rand() * 0.36),
        Math.sin(sa) * spec.r * (0.35 + rand() * 0.45),
      );
      shard.scale.set(1, 1.25 + rand() * 0.6, 0.85);
      shard.rotation.set(rand() * 2, rand() * 2, rand() * 2);
      island.add(shard);
    }

    root.add(island);
  });

  // Static sphere-puff clouds removed — real 3D raymarched VolumetricCloudSystem now owns the sky
  return root;
}
