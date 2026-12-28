import * as THREE from 'three';

export interface MotionBlurOptions {
  /** Max directional blur streak length in full-res screen pixels */
  maxBlurRadiusPx?: number;
  /** Number of directional samples (auto-clamped to compile-time max 12) */
  sampleCount?: number;
  /** Minimum UV velocity required before blur activates (keeps idle frames 100% sharp) */
  velocityThreshold?: number;
  /** Overall velocity-to-blur scale multiplier */
  blurScale?: number;
}

export interface MotionBlurSystem {
  setSize: (width: number, height: number, pixelRatio: number) => void;
  setEnabled: (enabled: boolean) => void;
  setSampleCount: (count: number) => void;
  /** Resets previous camera & object history (call on diorama/level swap or camera jump) */
  resetHistory: () => void;
  /** Returns the Linear HDR velocity render target for optional GPU particle velocity injection */
  getVelocityTarget: () => THREE.WebGLRenderTarget;
  /** Pass 1B: Renders unified camera + per-object screen-space 2D velocity into Linear HDR target */
  renderVelocityPass: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    onRenderParticleVelocity?: (
      renderer: THREE.WebGLRenderer,
      velocityTarget: THREE.WebGLRenderTarget,
      currViewProj: THREE.Matrix4,
      prevViewProj: THREE.Matrix4,
      camera: THREE.PerspectiveCamera,
    ) => void,
  ) => void;
  /** Pass 5: Depth-aware directional Motion Blur purely in Linear HDR space */
  renderBlurPass: (
    renderer: THREE.WebGLRenderer,
    hdrColorTexture: THREE.Texture,
    depthTexture: THREE.DepthTexture,
    camera: THREE.PerspectiveCamera,
  ) => THREE.Texture;
  /** Snapshot current matrices as previous matrices for the next frame */
  commitHistory: (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  dispose: () => void;
}

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Camera-only sky/background velocity pass (writes exact rotation/translation velocity on far plane)
const SKY_VELOCITY_FRAGMENT = /* glsl */ `
precision highp float;

uniform mat4 uCurrInvViewProj;
uniform mat4 uPrevViewProj;

varying vec2 vUv;

void main() {
  vec4 currNdc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 worldFar = uCurrInvViewProj * currNdc;
  worldFar.xyz /= max(0.0001, worldFar.w);

  // Use direction anchored far out so sky rotates cleanly without parallax smear
  vec4 prevClip = uPrevViewProj * vec4(worldFar.xyz, 1.0);
  vec2 prevUv = (prevClip.xy / max(0.0001, prevClip.w)) * 0.5 + 0.5;
  vec2 vel = (vUv - prevUv);

  // Gentle sky cap keeps sky dome crisp during swift swoops
  float spd = length(vel);
  if (spd > 0.03) vel *= 0.03 / spd;

  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

// Per-object clip-space velocity shader (handles both standard & instanced meshes)
const OBJECT_VELOCITY_VERTEX = /* glsl */ `
uniform mat4 uCurrViewProj;
uniform mat4 uPrevViewProj;
uniform mat4 uPrevModelMatrix;

varying vec4 vCurrClip;
varying vec4 vPrevClip;

void main() {
  vec4 localPos = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    localPos = instanceMatrix * localPos;
  #endif
  vec4 currWorld = modelMatrix * localPos;
  vec4 prevWorld = uPrevModelMatrix * localPos;

  vCurrClip = uCurrViewProj * currWorld;
  vPrevClip = uPrevViewProj * prevWorld;
  gl_Position = vCurrClip;
}
`;

const OBJECT_VELOCITY_FRAGMENT = /* glsl */ `
precision highp float;

varying vec4 vCurrClip;
varying vec4 vPrevClip;

void main() {
  vec2 currUv = (vCurrClip.xy / max(0.0001, vCurrClip.w)) * 0.5 + 0.5;
  vec2 prevUv = (vPrevClip.xy / max(0.0001, vPrevClip.w)) * 0.5 + 0.5;
  vec2 vel = currUv - prevUv;
  gl_FragColor = vec4(vel, 0.0, 1.0);
}
`;

// Depth-aware multi-tap directional Motion Blur shader (executed in Linear HDR before ACES tone mapping!)
const MOTION_BLUR_FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tColor;
uniform sampler2D tVelocity;
uniform sampler2D tDepth;
uniform vec2 uTexelSize;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uMaxBlurRadiusPx;
uniform float uVelocityThreshold;
uniform float uBlurScale;
uniform int uSampleCount;

varying vec2 vUv;

float mbLinearizeDepth(float rawDepth, float nearP, float farP) {
  float zNdc = rawDepth * 2.0 - 1.0;
  return (2.0 * nearP * farP) / max(0.0001, farP + nearP - zNdc * (farP - nearP));
}

// Interleaved Gradient Noise jitter eliminates ghosting bands cleanly at 8-12 taps
float mbIgn(vec2 screenPos) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(screenPos, magic.xy)));
}

void main() {
  vec3 centerCol = texture2D(tColor, vUv).rgb;
  if (uBlurScale <= 0.001) {
    gl_FragColor = vec4(centerCol, 1.0);
    return;
  }

  vec2 rawVel = texture2D(tVelocity, vUv).xy * uBlurScale;
  float rawSpeed = length(rawVel);

  // Soft velocity threshold ensures calm/idle frames stay 100% razor sharp
  if (rawSpeed < uVelocityThreshold) {
    gl_FragColor = vec4(centerCol, 1.0);
    return;
  }

  vec2 maxUvOffset = uTexelSize * uMaxBlurRadiusPx;
  float maxSpeed = length(maxUvOffset);
  vec2 vel = rawSpeed > maxSpeed ? rawVel * (maxSpeed / rawSpeed) : rawVel;
  float centerSpeed = length(vel);

  float centerDepth = mbLinearizeDepth(texture2D(tDepth, vUv).r, uCameraNear, uCameraFar);
  float jitter = mbIgn(gl_FragCoord.xy) - 0.5;
  float depthScale = max(0.35, centerDepth * 0.08);

  vec3 accum = centerCol * 1.15;
  float weightSum = 1.15;
  float invCount = 1.0 / float(max(4, uSampleCount));

  // Compile-time upper bound 8 with runtime uSampleCount for cool smooth GPU load
  for (int i = 0; i < 8; i++) {
    if (i >= uSampleCount) break;
    float t = (float(i) + 0.5 + jitter) * invCount - 0.5;
    vec2 tapUv = clamp(vUv + vel * t, vec2(0.0), vec2(1.0));

    vec3 tapCol = texture2D(tColor, tapUv).rgb;
    float tapDepth = mbLinearizeDepth(texture2D(tDepth, tapUv).r, uCameraNear, uCameraFar);
    float tapSpeed = length(texture2D(tVelocity, tapUv).xy * uBlurScale);

    // Depth-aware weighting:
    // - Prevent sharp stationary foreground (numbers/dial) from dragging background colors
    // - Allow fast-moving foreground objects (pans/weights/sparks) to streak smoothly across backdrop
    float fg = smoothstep(depthScale * -1.4, depthScale * 0.25, centerDepth - tapDepth);
    float bg = smoothstep(depthScale * -1.4, depthScale * 0.25, tapDepth - centerDepth);
    float speedAlign = smoothstep(uVelocityThreshold * 0.5, max(uVelocityThreshold * 2.0, centerSpeed), tapSpeed);

    float w = mix(0.18, 1.0, max(bg * speedAlign, fg));
    // Soft bell taper toward the ends of the shutter streak
    float falloff = 1.0 - abs(t) * 1.45;
    w *= max(0.15, falloff);

    accum += tapCol * w;
    weightSum += w;
  }

  gl_FragColor = vec4(accum / max(0.0001, weightSum), 1.0);
}
`;

export function createMotionBlurSystem(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  pixelRatio: number,
  options?: MotionBlurOptions,
): MotionBlurSystem {
  let maxBlurRadiusPx = options?.maxBlurRadiusPx ?? 12.0;
  let sampleCount = THREE.MathUtils.clamp(options?.sampleCount ?? 6, 4, 8);
  let velocityThreshold = options?.velocityThreshold ?? 0.00075;
  let blurScale = options?.blurScale ?? 0.85;
  let enabled = true;
  let hasHistory = false;

  const isWebGL2 = renderer.capabilities.isWebGL2;
  const supportsHalfFloat =
    isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const rtType = supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const calcSize = (w: number, h: number, dpr: number) => ({
    fw: Math.max(2, Math.floor(w * dpr)),
    fh: Math.max(2, Math.floor(h * dpr)),
  });

  let { fw, fh } = calcSize(width, height, pixelRatio);

  // Linear HDR screen-space velocity buffer (with its own hardware depth buffer for true front-most occlusion)
  const velocityTarget = new THREE.WebGLRenderTarget(fw, fh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });
  velocityTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;

  // Linear HDR post-motion-blur color buffer (tone mapping runs AFTER this pass!)
  const blurTarget = new THREE.WebGLRenderTarget(fw, fh, {
    type: rtType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  blurTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;

  const triGeo = new THREE.BufferGeometry();
  triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  triGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const currViewProj = new THREE.Matrix4();
  const currInvViewProj = new THREE.Matrix4();
  const prevViewProj = new THREE.Matrix4();
  const identityMat = new THREE.Matrix4();

  // Background sky camera-motion velocity pass
  const skyVelMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: SKY_VELOCITY_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uCurrInvViewProj: { value: currInvViewProj },
      uPrevViewProj: { value: prevViewProj },
    },
  });
  const skyVelScene = new THREE.Scene();
  skyVelScene.add(new THREE.Mesh(triGeo, skyVelMat));

  // Shared per-object override ShaderMaterial using material.onBeforeRender to swap uPrevModelMatrix per draw
  const objectVelMat = new THREE.ShaderMaterial({
    vertexShader: OBJECT_VELOCITY_VERTEX,
    fragmentShader: OBJECT_VELOCITY_FRAGMENT,
    depthTest: true,
    depthWrite: true,
    uniforms: {
      uCurrViewProj: { value: currViewProj },
      uPrevViewProj: { value: prevViewProj },
      uPrevModelMatrix: { value: new THREE.Matrix4() },
    },
  });

  objectVelMat.onBeforeRender = (_r, _s, _c, _g, object) => {
    let prevM = object.userData?.prevMatrixWorld as THREE.Matrix4 | undefined;
    if (!prevM) {
      prevM = object.matrixWorld.clone();
      object.userData.prevMatrixWorld = prevM;
    }
    objectVelMat.uniforms.uPrevModelMatrix.value.copy(hasHistory ? prevM : object.matrixWorld);
    objectVelMat.uniformsNeedUpdate = true;
  };

  // Depth-aware directional Motion Blur pass (Linear HDR)
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: MOTION_BLUR_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      tColor: { value: null },
      tVelocity: { value: velocityTarget.texture },
      tDepth: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / fw, 1 / fh) },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 500 },
      uMaxBlurRadiusPx: { value: maxBlurRadiusPx },
      uVelocityThreshold: { value: velocityThreshold },
      uBlurScale: { value: blurScale },
      uSampleCount: { value: sampleCount },
    },
  });
  const blurScene = new THREE.Scene();
  blurScene.add(new THREE.Mesh(triGeo, blurMat));

  const setSize = (w: number, h: number, dpr: number) => {
    const next = calcSize(w, h, dpr);
    if (next.fw === fw && next.fh === fh) return;
    fw = next.fw;
    fh = next.fh;
    velocityTarget.setSize(fw, fh);
    blurTarget.setSize(fw, fh);
    blurMat.uniforms.uTexelSize.value.set(1 / fw, 1 / fh);
    hasHistory = false;
  };

  const setEnabled = (v: boolean) => {
    enabled = v;
    blurMat.uniforms.uBlurScale.value = enabled ? blurScale : 0;
  };

  const setSampleCount = (count: number) => {
    sampleCount = THREE.MathUtils.clamp(Math.round(count), 4, 8);
    blurMat.uniforms.uSampleCount.value = sampleCount;
  };

  const resetHistory = () => {
    hasHistory = false;
  };

  const hiddenDuringVel: THREE.Object3D[] = [];

  const renderVelocityPass = (
    r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    onRenderParticleVelocity?: (
      r: THREE.WebGLRenderer,
      velTarget: THREE.WebGLRenderTarget,
      currVP: THREE.Matrix4,
      prevVP: THREE.Matrix4,
      cam: THREE.PerspectiveCamera,
    ) => void,
  ) => {
    camera.updateMatrixWorld();
    currViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    currInvViewProj.copy(currViewProj).invert();

    if (!hasHistory) {
      prevViewProj.copy(currViewProj);
    }

    const prevTarget = r.getRenderTarget();
    const prevOverride = scene.overrideMaterial;
    const prevAutoClear = r.autoClear;
    const prevShadowAuto = r.shadowMap.autoUpdate;
    const prevClearColor = new THREE.Color();
    r.getClearColor(prevClearColor);
    const prevClearAlpha = r.getClearAlpha();

    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(velocityTarget);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);

    // 1. Write camera-rotation background velocity into sky pixels first
    r.autoClear = false;
    r.render(skyVelScene, postCam);

    // 2. Temporarily hide sky dome & transparent contact-shadow decals so only solid meshes write velocity
    hiddenDuringVel.length = 0;
    scene.traverse((obj) => {
      if (!obj.visible) return;
      if (obj.userData?.__isSkyDome) {
        obj.visible = false;
        hiddenDuringVel.push(obj);
        return;
      }
      if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
        const m = obj.material;
        if (!Array.isArray(m) && m && m.transparent && !m.depthWrite) {
          obj.visible = false;
          hiddenDuringVel.push(obj);
        }
      }
    });

    scene.overrideMaterial = objectVelMat;
    r.render(scene, camera);
    scene.overrideMaterial = prevOverride;

    for (let i = 0; i < hiddenDuringVel.length; i++) {
      hiddenDuringVel[i].visible = true;
    }
    hiddenDuringVel.length = 0;

    // 3. Optional: let fast GPU burst particles write their analytical screen-space velocity vectors
    if (onRenderParticleVelocity) {
      onRenderParticleVelocity(r, velocityTarget, currViewProj, prevViewProj, camera);
    }

    r.setClearColor(prevClearColor, prevClearAlpha);
    r.autoClear = prevAutoClear;
    r.shadowMap.autoUpdate = prevShadowAuto;
    r.setRenderTarget(prevTarget);
  };

  const renderBlurPass = (
    r: THREE.WebGLRenderer,
    hdrColorTexture: THREE.Texture,
    depthTexture: THREE.DepthTexture,
    camera: THREE.PerspectiveCamera,
  ): THREE.Texture => {
    if (!enabled || blurScale <= 0.001) {
      return hdrColorTexture;
    }
    blurMat.uniforms.tColor.value = hdrColorTexture;
    blurMat.uniforms.tDepth.value = depthTexture;
    blurMat.uniforms.uCameraNear.value = camera.near;
    blurMat.uniforms.uCameraFar.value = camera.far;
    blurMat.uniforms.uMaxBlurRadiusPx.value = maxBlurRadiusPx;
    blurMat.uniforms.uVelocityThreshold.value = velocityThreshold;
    blurMat.uniforms.uBlurScale.value = blurScale;
    blurMat.uniforms.uSampleCount.value = sampleCount;

    const prevTarget = r.getRenderTarget();
    const prevShadowAuto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(blurTarget);
    r.render(blurScene, postCam);
    r.shadowMap.autoUpdate = prevShadowAuto;
    r.setRenderTarget(prevTarget);

    return blurTarget.texture;
  };

  const commitHistory = (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => {
    camera.updateMatrixWorld();
    prevViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        let prevM = obj.userData.prevMatrixWorld as THREE.Matrix4 | undefined;
        if (!prevM) {
          prevM = identityMat.clone();
          obj.userData.prevMatrixWorld = prevM;
        }
        prevM.copy(obj.matrixWorld);
      }
    });
    hasHistory = true;
  };

  const dispose = () => {
    velocityTarget.dispose();
    blurTarget.dispose();
    triGeo.dispose();
    skyVelMat.dispose();
    objectVelMat.dispose();
    blurMat.dispose();
  };

  return {
    setSize,
    setEnabled,
    setSampleCount,
    resetHistory,
    getVelocityTarget: () => velocityTarget,
    renderVelocityPass,
    renderBlurPass,
    commitHistory,
    dispose,
  };
}
