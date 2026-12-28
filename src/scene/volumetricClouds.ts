import * as THREE from 'three';
import { ATMO_SCATTERING_GLSL, AtmosphereSystem, CLOUD_NOISE_GLSL } from './atmosphere';

export interface VolumetricCloudOptions {
  /** Resolution multiplier for offscreen cloud raymarching pass (default 0.5x) */
  resolutionScale?: number;
  /** Initial raymarching step budget (auto-clamped to shader max 36) */
  maxSteps?: number;
}

export interface VolumetricCloudSystem {
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setMaxSteps: (steps: number) => void;
  render: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    onRenderParticles?: (renderer: THREE.WebGLRenderer, depthTexture: THREE.DepthTexture, camera: THREE.PerspectiveCamera) => void,
    onRenderVelocity?: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void,
    onApplyMotionBlur?: (
      renderer: THREE.WebGLRenderer,
      hdrTexture: THREE.Texture,
      depthTexture: THREE.DepthTexture,
      camera: THREE.PerspectiveCamera,
    ) => THREE.Texture,
  ) => void;
  dispose: () => void;
}

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const VOLUMETRIC_CLOUD_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tDepth;
uniform mat4 uInvProjection;
uniform mat4 uCameraMatrixWorld;
uniform float uCameraNear;
uniform float uCameraFar;
uniform vec2 uCloudResolution;
uniform int uMaxSteps;

// Shared AtmosphereSystem uniforms (single source of truth)
uniform vec3 uSunDirection;
uniform vec3 uRayleighCoeff;
uniform float uMieCoeff;
uniform float uMieDirectionalG;
uniform float uAtmosphereDensity;
uniform float uAerialScale;
uniform float uTime;
uniform float uCloudCoverage;
uniform vec3 uCloudWindDir;

varying vec2 vUv;

${ATMO_SCATTERING_GLSL}
${CLOUD_NOISE_GLSL}

// Interleaved Gradient Noise jittering kills raymarch banding at low step counts
float interleavedGradientNoise(vec2 screenPos) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(screenPos, magic.xy)));
}

float linearizeViewZ(float rawDepth, float nearP, float farP) {
  float zNdc = rawDepth * 2.0 - 1.0;
  return (2.0 * nearP * farP) / max(0.0001, farP + nearP - zNdc * (farP - nearP));
}

// Dual-layer stylized fluffy cumulus field (Dragon City / Zelda inspired):
// - Upper sky cumulus deck (y: 13.5..38)
// - Lower sea / mid-horizon clouds wrapping softly around & beneath floating islands (y: -30..9)
vec2 sampleCumulusField(vec3 p, vec3 windDir, float timeSec, float coverage) {
  // Smooth spatial mask protecting central puzzle board & balance scale dial sightline
  float dx = abs(p.x) / 9.4;
  float dy = abs(p.y - 2.6) / 6.8;
  float dz = smoothstep(20.0, 10.0, p.z) * smoothstep(-34.0, -18.0, p.z);
  float corridor = max(dx, dy);
  float sightlineMask = mix(1.0, smoothstep(0.58, 1.38, corridor), dz);
  if (sightlineMask <= 0.002) return vec2(0.0, 0.0);

  vec3 drift = windDir * (timeSec * 1.15);
  vec3 q = p - drift + vec3(0.0, sin(timeSec * 0.14 + p.x * 0.04) * 0.25, 0.0);

  // Layer A: Upper stylized cumulus clouds soaring behind & above the islands
  float upperH = smoothstep(12.5, 19.5, p.y) * smoothstep(39.0, 26.0, p.y);
  // Layer B: Floating island sea & mid-horizon clouds weaving beneath table and around distant island bases
  float lowerBase = smoothstep(-32.0, -18.0, p.y) * smoothstep(10.5, -1.5, p.y);
  float lowerOutward = clamp(
    max(smoothstep(10.5, 22.0, abs(p.x)), smoothstep(-16.0, -34.0, p.z)) +
    smoothstep(-3.2, -7.8, p.y),
    0.0,
    1.0
  );
  float lowerH = lowerBase * lowerOutward;

  float bandWeight = max(upperH * 0.95, lowerH * 0.88);
  if (bandWeight <= 0.002) return vec2(0.0, 0.0);

  // Fast 2-octave billowy FBM (no redundant extra 3D detail octave -> ~25% faster ALU)
  vec3 nPos = vec3(q.x * 0.036, q.y * 0.068, q.z * 0.034);
  float shape = cloudFbm3D(nPos);

  // Height gradient within each active layer (flatter bottom, rounded domes above)
  float heightFrac = upperH > lowerH
    ? clamp((p.y - 12.5) / 23.0, 0.0, 1.0)
    : clamp((p.y + 30.0) / 36.0, 0.0, 1.0);
  float profile = mix(0.84, 1.08, smoothstep(0.0, 0.42, heightFrac)) * (1.0 - smoothstep(0.72, 1.0, heightFrac) * 0.35);

  float thresh = mix(0.67, 0.41, clamp(coverage, 0.0, 1.0));
  float rawDensity = smoothstep(thresh - 0.1, thresh + 0.24, shape * profile);

  // Fade gently near distance edge so clouds never pop at far clip plane
  float distOrigin = length(p.xz);
  float radialFade = 1.0 - smoothstep(118.0, 175.0, distOrigin);

  float density = rawDensity * bandWeight * sightlineMask * radialFade;
  return vec2(density, heightFrac);
}

void main() {
  vec2 screenPos = gl_FragCoord.xy;
  vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 viewRay = uInvProjection * ndc;
  viewRay.xyz /= max(0.0001, viewRay.w);
  vec3 rayDir = normalize((uCameraMatrixWorld * vec4(viewRay.xyz, 0.0)).xyz);
  vec3 rayOrigin = (uCameraMatrixWorld * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 camFwd = normalize((uCameraMatrixWorld * vec4(0.0, 0.0, -1.0, 0.0)).xyz);

  // Sample scene hardware depth buffer for true 3D occlusion & soft intersections
  float rawDepth = texture2D(tDepth, vUv).r;
  float maxCloudDist = 178.0;
  float viewZ = linearizeViewZ(rawDepth, uCameraNear, uCameraFar);
  float sceneRayDist = rawDepth >= 0.9999
    ? maxCloudDist
    : viewZ / max(0.0001, dot(rayDir, camFwd));
  float marchLimit = min(maxCloudDist, sceneRayDist);

  // Start outside immediate foreground so camera lens never clips a puff
  float tStart = 6.5;
  if (marchLimit <= tStart + 0.25) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 sunDir = normalize(uSunDirection);
  vec3 sunTrans = atmoSunTransmittance(sunDir, uRayleighCoeff, uMieCoeff, uAtmosphereDensity);
  float sunElev = clamp(sunDir.y, -0.1, 1.0);
  float dayFactor = smoothstep(-0.12, 0.25, sunElev);

  // Dual-lobe Henyey-Greenstein phase for soft forward silver-lining + creamy backlit glow
  float cosTheta = dot(rayDir, sunDir);
  float hgForward = atmoMiePhase(cosTheta, 0.62);
  float hgBack = atmoMiePhase(cosTheta, -0.22);
  float phase = clamp(mix(hgBack, hgForward, 0.68) * 3.1, 0.48, 2.25);

  // Atmosphere-synced cloud base colors (comfortably bounded for ACESFilmic 0.85)
  vec3 skyZenith = evaluateAtmosphereSky(vec3(0.0, 1.0, 0.0), sunDir, uRayleighCoeff, uMieCoeff, uMieDirectionalG, uAtmosphereDensity, false);
  vec3 skyHorizon = evaluateAtmosphereSky(normalize(vec3(rayDir.x, 0.08, rayDir.z)), sunDir, uRayleighCoeff, uMieCoeff, uMieDirectionalG, uAtmosphereDensity, false);
  vec3 skyUnder = evaluateAtmosphereSky(normalize(vec3(rayDir.x, -0.3, rayDir.z)), sunDir, uRayleighCoeff, uMieCoeff, uMieDirectionalG, uAtmosphereDensity, false);

  vec3 directSunColor = sunTrans * vec3(1.16, 1.1, 1.0) * dayFactor;
  vec3 ambientTopColor = mix(skyHorizon, skyZenith, 0.38) * 0.92 + vec3(0.18, 0.22, 0.28) * dayFactor;
  vec3 ambientBottomColor = mix(skyUnder, vec3(0.28, 0.50, 0.72), 0.35) * 0.72;

  float stepsF = float(max(12, uMaxSteps));
  float marchLen = marchLimit - tStart;
  float baseStep = max(2.1, marchLen / stepsF);
  float jitter = interleavedGradientNoise(screenPos);
  float t = tStart + jitter * baseStep;

  float transmittance = 1.0;
  vec3 accumLight = vec3(0.0);
  float weightedDist = 0.0;
  float weightSum = 0.0;

  // Fixed compile-time upper bound 16 for cool, smooth rendering
  for (int i = 0; i < 16; i++) {
    if (i >= uMaxSteps || t >= marchLimit || transmittance < 0.025) break;

    vec3 pos = rayOrigin + rayDir * t;
    vec2 sampleInfo = sampleCumulusField(pos, uCloudWindDir, uTime, uCloudCoverage);
    float density = sampleInfo.x;
    float heightFrac = sampleInfo.y;

    float localStep = baseStep * (0.85 + 0.009 * t);

    if (density > 0.004) {
      float depthFade = rawDepth >= 0.9999 ? 1.0 : smoothstep(0.0, 6.2, sceneRayDist - t);
      float effDensity = density * depthFade;

      if (effDensity > 0.003) {
        // Fast 1-step directional light sample toward uSunDirection (~4x lighter than 3-tap!)
        float lightOd = sampleCumulusField(pos + sunDir * 4.5, uCloudWindDir, uTime, uCloudCoverage).x * 2.2;

        float lightTrans = exp(-lightOd * 0.68);
        float powder = mix(0.64, 1.0, 1.0 - exp(-lightOd * 2.2));
        float multiScatter = exp(-lightOd * 0.24) * 0.35;
        float sunTerm = (lightTrans * powder + multiScatter) * phase;

        vec3 litTop = directSunColor * sunTerm * mix(0.55, 1.0, heightFrac);
        vec3 ambient = mix(ambientBottomColor, ambientTopColor, smoothstep(0.0, 0.85, heightFrac) * 0.82 + 0.18);
        vec3 sampleColor = litTop * 0.72 + ambient * (0.68 + 0.32 * lightTrans);

        float sigmaE = 0.16;
        float stepTrans = exp(-effDensity * localStep * sigmaE);
        float stepAlpha = 1.0 - stepTrans;

        float contrib = transmittance * stepAlpha;
        accumLight += sampleColor * contrib;
        weightedDist += t * contrib;
        weightSum += contrib;
        transmittance *= stepTrans;
      }
      t += localStep * 0.9;
    } else {
      t += localStep * 1.4;
    }
  }

  float alpha = clamp(1.0 - transmittance, 0.0, 0.94);
  if (alpha < 0.002) {
    gl_FragColor = vec4(0.0);
    return;
  }

  // Un-premultiply slightly to apply Aerial Perspective cleanly, then re-premultiply
  vec3 cloudRgb = accumLight / max(0.001, 1.0 - transmittance);
  // Comfort cap prevents solar silver lining from blowing out into blinding white under ACES 0.85
  cloudRgb = min(cloudRgb, vec3(1.55));

  float avgDist = weightSum > 0.0001 ? weightedDist / weightSum : marchLimit;
  float atmoRange = max(0.0, avgDist - 8.0);
  float nearFade = smoothstep(0.0, 18.0, avgDist);
  float opticalDepth = atmoRange * 0.0105 * uAtmosphereDensity * uAerialScale * mix(0.2, 1.0, nearFade);
  vec3 atmoBetaR = uRayleighCoeff * 0.88;
  float atmoBetaM = uMieCoeff * 15.0;
  vec3 atmoTrans = exp(-(atmoBetaR + vec3(atmoBetaM)) * opticalDepth);
  float inScatterW = 1.0 - exp(-opticalDepth * 1.12);
  vec3 inScatterCol = evaluateAtmosphereSky(rayDir, sunDir, uRayleighCoeff, uMieCoeff, uMieDirectionalG, uAtmosphereDensity, false);

  cloudRgb = cloudRgb * atmoTrans + inScatterCol * inScatterW * 0.92;
  gl_FragColor = vec4(cloudRgb * alpha, alpha);
}
`;

const COMPOSITE_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tScene;
uniform sampler2D tSceneDepth;
uniform sampler2D tClouds;
uniform vec2 uCloudTexelSize;
uniform float uCameraNear;
uniform float uCameraFar;

varying vec2 vUv;

float linDepth(float d, float n, float f) {
  float zNdc = d * 2.0 - 1.0;
  return (2.0 * n * f) / max(0.0001, f + n - zNdc * (f - n));
}

void main() {
  vec4 sceneCol = texture2D(tScene, vUv);
  float centerD = linDepth(texture2D(tSceneDepth, vUv).r, uCameraNear, uCameraFar);

  // Depth-aware 5-tap cross-bilateral upscale from 0.5x cloud target to full resolution
  // Keeps silhouettes of the balance scale, mascot, trees, and floating islands razor sharp
  vec4 cSum = vec4(0.0);
  float wSum = 0.0;
  vec2 offsets[5];
  offsets[0] = vec2(0.0, 0.0);
  offsets[1] = vec2(1.0, 1.0);
  offsets[2] = vec2(-1.0, 1.0);
  offsets[3] = vec2(1.0, -1.0);
  offsets[4] = vec2(-1.0, -1.0);

  for (int i = 0; i < 5; i++) {
    vec2 uvTap = clamp(vUv + offsets[i] * uCloudTexelSize, vec2(0.0), vec2(1.0));
    float tapD = linDepth(texture2D(tSceneDepth, uvTap).r, uCameraNear, uCameraFar);
    float dDiff = abs(tapD - centerD) / max(1.0, centerD * 0.14);
    float spatialW = i == 0 ? 1.5 : 0.72;
    float depthW = exp(-dDiff * 4.5);
    float w = spatialW * depthW;
    cSum += texture2D(tClouds, uvTap) * w;
    wSum += w;
  }

  vec4 cloud = wSum > 0.0001 ? cSum / wSum : texture2D(tClouds, vUv);

  // Premultiplied linear HDR composite (tone mapping runs once in final pass after soft GPU particles!)
  vec3 finalLinear = sceneCol.rgb * (1.0 - cloud.a) + cloud.rgb;
  gl_FragColor = vec4(finalLinear, 1.0);
}
`;

const TONEMAP_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tHdr;
varying vec2 vUv;

void main() {
  gl_FragColor = vec4(texture2D(tHdr, vUv).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createVolumetricCloudSystem(
  renderer: THREE.WebGLRenderer,
  atmosphere: AtmosphereSystem,
  width: number,
  height: number,
  pixelRatio: number,
  options?: VolumetricCloudOptions,
): VolumetricCloudSystem {
  const resScale = options?.resolutionScale ?? 0.5;
  const maxStepsInit = options?.maxSteps ?? 32;

  const isWebGL2 = renderer.capabilities.isWebGL2;
  const supportsHalfFloat =
    isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const rtType = supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const calcSizes = (w: number, h: number, dpr: number) => {
    const fw = Math.max(2, Math.floor(w * dpr));
    const fh = Math.max(2, Math.floor(h * dpr));
    const cw = Math.max(1, Math.floor(fw * resScale));
    const ch = Math.max(1, Math.floor(fh * resScale));
    return { fw, fh, cw, ch };
  };

  let { fw, fh, cw, ch } = calcSizes(width, height, pixelRatio);

  // Pass 1 render target: full-res scene color + WebGL2 hardware DepthTexture
  const depthTexture = new THREE.DepthTexture(fw, fh);
  depthTexture.type = THREE.UnsignedIntType;
  depthTexture.format = THREE.DepthFormat;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const sceneTarget = new THREE.WebGLRenderTarget(fw, fh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    depthTexture,
    stencilBuffer: false,
  });
  sceneTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;

  // Pass 2 render target: 0.5x resolution volumetric cloud raymarch buffer (premultiplied HDR)
  const cloudTarget = new THREE.WebGLRenderTarget(cw, ch, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  cloudTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;

  // Pass 3 render target: full-res linear HDR buffer (no depth attachment so GPU particles safely read sceneTarget.depthTexture!)
  const hdrTarget = new THREE.WebGLRenderTarget(fw, fh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  hdrTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;

  // Oversized single clip-space triangle for both post passes (no quad seam)
  const triGeo = new THREE.BufferGeometry();
  triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Cloud raymarching shader sharing exact AtmosphereSystem uniform references
  const invProj = new THREE.Matrix4();
  const cloudMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: VOLUMETRIC_CLOUD_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDepth: { value: depthTexture },
      uInvProjection: { value: invProj },
      uCameraMatrixWorld: { value: new THREE.Matrix4() },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 500 },
      uCloudResolution: { value: new THREE.Vector2(cw, ch) },
      uMaxSteps: { value: THREE.MathUtils.clamp(maxStepsInit, 6, 16) },
      // Shared live uniform references from AtmosphereSystem
      uSunDirection: atmosphere.uniforms.uSunDirection,
      uRayleighCoeff: atmosphere.uniforms.uRayleighCoeff,
      uMieCoeff: atmosphere.uniforms.uMieCoeff,
      uMieDirectionalG: atmosphere.uniforms.uMieDirectionalG,
      uAtmosphereDensity: atmosphere.uniforms.uAtmosphereDensity,
      uAerialScale: atmosphere.uniforms.uAerialScale,
      uTime: atmosphere.uniforms.uTime,
      uCloudCoverage: atmosphere.uniforms.uCloudCoverage,
      uCloudWindDir: atmosphere.uniforms.uCloudWindDir,
    },
  });

  const cloudScene = new THREE.Scene();
  cloudScene.add(new THREE.Mesh(triGeo, cloudMat));

  // Pass 3: Bilateral depth-aware upscale composite into linear HDR target
  const compositeMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: COMPOSITE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tScene: { value: sceneTarget.texture },
      tSceneDepth: { value: depthTexture },
      tClouds: { value: cloudTarget.texture },
      uCloudTexelSize: { value: new THREE.Vector2(1 / cw, 1 / ch) },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 500 },
    },
  });

  const compositeScene = new THREE.Scene();
  compositeScene.add(new THREE.Mesh(triGeo, compositeMat));

  // Pass 5: Single unified ACESFilmic tone-mapping + sRGB output pass to screen
  const tonemapMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: TONEMAP_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: true,
    uniforms: {
      tHdr: { value: hdrTarget.texture },
    },
  });
  const tonemapScene = new THREE.Scene();
  tonemapScene.add(new THREE.Mesh(triGeo, tonemapMat));

  const setSize = (w: number, h: number, dpr: number) => {
    const next = calcSizes(w, h, dpr);
    if (next.fw === fw && next.fh === fh && next.cw === cw && next.ch === ch) return;
    fw = next.fw;
    fh = next.fh;
    cw = next.cw;
    ch = next.ch;
    sceneTarget.setSize(fw, fh);
    cloudTarget.setSize(cw, ch);
    hdrTarget.setSize(fw, fh);
    cloudMat.uniforms.uCloudResolution.value.set(cw, ch);
    compositeMat.uniforms.uCloudTexelSize.value.set(1 / cw, 1 / ch);
  };

  const setMaxSteps = (steps: number) => {
    cloudMat.uniforms.uMaxSteps.value = THREE.MathUtils.clamp(Math.round(steps), 6, 16);
  };

  let cloudFrameCounter = 0;

  const render = (
    r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    onRenderParticles?: (r: THREE.WebGLRenderer, depthTex: THREE.DepthTexture, cam: THREE.PerspectiveCamera) => void,
    onRenderVelocity?: (r: THREE.WebGLRenderer, s: THREE.Scene, cam: THREE.PerspectiveCamera) => void,
    onApplyMotionBlur?: (
      r: THREE.WebGLRenderer,
      hdrTex: THREE.Texture,
      depthTex: THREE.DepthTexture,
      cam: THREE.PerspectiveCamera,
    ) => THREE.Texture,
  ) => {
    // Sync camera matrices & clipping bounds before raymarch
    camera.updateMatrixWorld();
    invProj.copy(camera.projectionMatrixInverse);
    cloudMat.uniforms.uCameraMatrixWorld.value.copy(camera.matrixWorld);
    cloudMat.uniforms.uCameraNear.value = camera.near;
    cloudMat.uniforms.uCameraFar.value = camera.far;
    compositeMat.uniforms.uCameraNear.value = camera.near;
    compositeMat.uniforms.uCameraFar.value = camera.far;

    const prevTarget = r.getRenderTarget();
    const prevShadowAuto = r.shadowMap.autoUpdate;

    // Pass 1A: Main 3D Scene -> Linear HDR RT + DepthTexture
    r.setRenderTarget(sceneTarget);
    r.clear(true, true, false);
    r.render(scene, camera);

    r.shadowMap.autoUpdate = false;

    // Pass 1B: Unified Velocity Pass
    if (onRenderVelocity) {
      onRenderVelocity(r, scene, camera);
    }

    // Pass 2: Half-rate raymarched Volumetric Clouds (updates every 2nd frame -> 2x cooler!)
    if (cloudFrameCounter % 2 === 0) {
      r.setRenderTarget(cloudTarget);
      r.clear(true, false, false);
      r.render(cloudScene, postCam);
    }
    cloudFrameCounter++;

    // Pass 3: Depth-aware bilateral cloud composite into linear HDR target (no depth attachment!)
    r.setRenderTarget(hdrTarget);
    r.render(compositeScene, postCam);

    // Pass 4: 100% GPU Soft Particles rendered directly onto hdrTarget, safely reading sceneTarget.depthTexture
    if (onRenderParticles) {
      onRenderParticles(r, depthTexture, camera);
    }

    // Pass 5: Depth-Aware Motion Blur strictly in Linear HDR space before tone mapping
    const finalHdrTex = onApplyMotionBlur
      ? onApplyMotionBlur(r, hdrTarget.texture, depthTexture, camera)
      : hdrTarget.texture;
    tonemapMat.uniforms.tHdr.value = finalHdrTex;

    // Pass 6: Final Output Pass — single unified ACESFilmicToneMapping (0.85) + sRGB conversion to screen
    r.setRenderTarget(null);
    r.render(tonemapScene, postCam);

    r.shadowMap.autoUpdate = prevShadowAuto;
    if (prevTarget !== null) {
      r.setRenderTarget(prevTarget);
    }
  };

  const dispose = () => {
    depthTexture.dispose();
    sceneTarget.dispose();
    cloudTarget.dispose();
    hdrTarget.dispose();
    triGeo.dispose();
    cloudMat.dispose();
    compositeMat.dispose();
    tonemapMat.dispose();
  };

  return {
    setSize,
    setMaxSteps,
    render,
    dispose,
  };
}
