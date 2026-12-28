export type DeviceRenderTier = 'ultra_low' | 'mobile_balanced' | 'desktop_high';

export interface RenderProfile {
  tier: DeviceRenderTier;
  isMobile: boolean;
  isSoftwareGl: boolean;
  pixelRatioCap: number;
  shadowMapSize: number;
  useSoftShadows: boolean;
  /** Enables expensive multi-pass HalfFloat RT pipeline (raymarched clouds + depth particles + motion blur) */
  useMultiPassHdr: boolean;
  useRaymarchedClouds: boolean;
  cloudResScale: number;
  cloudMaxSteps: number;
  useGpgpuParticles: boolean;
  ambientParticleCount: number;
  maxBurstParticles: number;
  useMotionBlur: boolean;
  motionBlurSamples: number;
  /** Limits frame rate to save battery on mobile/low-end (0 = uncapped rAF) */
  targetFps: number;
  /** Caps distant floating island mesh complexity */
  shadowRefreshIntervalSec: number;
  /** Enables pointer parallax & micro camera shake */
  useCameraEffects: boolean;
}

export function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function detectIsMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 920;
  return mobileUa || (coarsePointer && smallViewport);
}

/**
 * Selects an ultra-efficient, battery-friendly render profile.
 * Even high-end phones stay cool by avoiding multi-pass HalfFloatType TBDR DRAM churn
 * and 3D volumetric raymarching per frame; instead they use fast single-pass forward
 * rendering with lush shader-driven sky cumulus clouds & 100% analytical GPU particles.
 */
export function resolveRenderProfile(
  graphicsQuality: 'auto' | 'high' | 'balanced',
  isSoftwareGl: boolean,
): RenderProfile {
  const isMobile = detectIsMobileDevice();
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const memoryGb = nav.deviceMemory ?? 4;
  const isLowSpec = isSoftwareGl || cores <= 4 || memoryGb <= 3;

  // User explicitly asked for balanced, OR software GL, OR low-end hardware -> ultra_low
  if (graphicsQuality === 'balanced' || isSoftwareGl || (isMobile && isLowSpec)) {
    return {
      tier: 'ultra_low',
      isMobile,
      isSoftwareGl,
      pixelRatioCap: 1.0,
      shadowMapSize: 512,
      useSoftShadows: false,
      useMultiPassHdr: false,
      useRaymarchedClouds: false,
      cloudResScale: 0.25,
      cloudMaxSteps: 8,
      useGpgpuParticles: false,
      ambientParticleCount: 160,
      maxBurstParticles: 240,
      useMotionBlur: false,
      motionBlurSamples: 6,
      targetFps: isSoftwareGl ? 15 : 30,
      shadowRefreshIntervalSec: 0.14,
      useCameraEffects: false,
    };
  }

  // Mobile phones & tablets (including high-end phones): ice-cold single-pass forward path
  if (isMobile) {
    return {
      tier: 'mobile_balanced',
      isMobile: true,
      isSoftwareGl: false,
      pixelRatioCap: graphicsQuality === 'high' ? 1.5 : 1.25,
      shadowMapSize: graphicsQuality === 'high' ? 1024 : 512,
      useSoftShadows: false,
      useMultiPassHdr: false,
      useRaymarchedClouds: false,
      cloudResScale: 0.3,
      cloudMaxSteps: 10,
      useGpgpuParticles: false,
      ambientParticleCount: 260,
      maxBurstParticles: 420,
      useMotionBlur: false,
      motionBlurSamples: 6,
      targetFps: graphicsQuality === 'high' ? 60 : 45,
      shadowRefreshIntervalSec: 0.06,
      useCameraEffects: true,
    };
  }

  // Desktop GPU: lightweight tuned multi-pass HDR only when hardware allows
  const useHeavy = graphicsQuality === 'high' || (!isLowSpec && cores >= 6);
  return {
    tier: useHeavy ? 'desktop_high' : 'mobile_balanced',
    isMobile: false,
    isSoftwareGl: false,
    pixelRatioCap: useHeavy ? 1.5 : 1.25,
    shadowMapSize: useHeavy ? 1024 : 512,
    useSoftShadows: useHeavy,
    useMultiPassHdr: useHeavy,
    useRaymarchedClouds: useHeavy,
    cloudResScale: 0.33,
    cloudMaxSteps: 14,
    useGpgpuParticles: false, // Analytical GPU vertex shader is visually identical & 20x lighter than FBO curl noise!
    ambientParticleCount: useHeavy ? 480 : 280,
    maxBurstParticles: useHeavy ? 960 : 420,
    useMotionBlur: useHeavy,
    motionBlurSamples: 6,
    targetFps: useHeavy ? 60 : 45,
    shadowRefreshIntervalSec: useHeavy ? 0.033 : 0.08,
    useCameraEffects: true,
  };
}
