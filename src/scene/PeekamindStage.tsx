import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Pointer } from 'lucide-react';
import type { CompanionCue } from '../core/companionAdventure';
import { COMPANIONS } from '../core/catalog';
import { matchesTutorialFocus, type TutorialFocus } from '../core/sceneTutorial';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ARENA_BY_ID, WORLD_BY_ID } from '../core/catalog';
import { ArenaId, AttemptSimulation, CompanionId, CosmeticId, ExpressionType, LocaleCode, PuzzleInstance } from '../core/types';
import { AtmosphereSystem, DEFAULT_ATMOSPHERE_CONFIG, createAtmosphereSystem, createDistantIslands } from './atmosphere';
import { CLOUDSPIRE_ATMOSPHERE } from './arenas/cloudspireCitadel';
import { AMPHITHEATER_ATMOSPHERE } from './arenas/cascadeAmphitheater';
import { MEADOW_ATMOSPHERE } from './arenas/meadowRailway';
import { VILLAGE_ATMOSPHERE } from './arenas/villageSquare';
import { HARBOR_ATMOSPHERE } from './arenas/harborPier';
import { CLOCKWORK_ATMOSPHERE } from './arenas/clockworkDeck';
import { GARDEN_ATMOSPHERE } from './arenas/wisteriaGarden';
import { COURTYARD_ATMOSPHERE } from './arenas/mysteryCourtyard';
import { CANYON_ATMOSPHERE } from './arenas/canyonMesa';
import { PRISM_ATMOSPHERE } from './arenas/prismStar';
import { createVolumetricCloudSystem, VolumetricCloudSystem } from './volumetricClouds';
import { createGPUParticleSystem, GPUParticleSystem } from './gpuParticles';
import { createMotionBlurSystem, MotionBlurSystem } from './motionBlur';
import { detectSoftwareGl, resolveRenderProfile } from './deviceTier';
import { updateCompanion } from './characters';
import { canDrag, canDrop, type SceneAction, type SceneDraft } from '../core/sceneInteraction';
import { SceneTargetPicker } from './scenePieces';
import { AdaptiveDpr, FramePacer } from './frameBudget';
import { ScenePointerGesture } from './pointerGesture';
import { disposeSceneBuild } from './sceneResources';
import { buildPuzzleDiorama, buildTitleDiorama, SceneBuildContext } from './dioramaBuilder';

const CAM_FOV_DEG = 40;
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(CAM_FOV_DEG / 2));

function computeResponsiveCamera(
  mode: 'title' | 'puzzle',
  aspect: number,
  puzzleMode?: string,
): { pos: THREE.Vector3; target: THREE.Vector3; maxDist: number } {
  const safeAspect = Math.max(0.38, aspect || 1);
  const isPortrait = safeAspect < 0.9;
  const baseZ = mode === 'title' ? 9.4 : 9.8;
  const baseY = mode === 'title' ? 4.4 : 4.8;
  const baseX = mode === 'title' ? 0 : 0.25;

  // Ensure the full puzzle span (e.g., Balance Master pans ±3.0, Smart Delivery ±3.0) fits cleanly horizontally on mobile
  const edgeActions = puzzleMode === 'happy_market' || puzzleMode === 'shape_mystery';
  const halfSpan = puzzleMode === 'balance_master' ? 3.55 : puzzleMode === 'puzzle_train' ? 3.8 : edgeActions ? 3.65 : 3.4;
  const minDistForWidth = halfSpan / (TAN_HALF_FOV * safeAspect);
  const z = isPortrait ? THREE.MathUtils.clamp(Math.max(baseZ, minDistForWidth), baseZ, edgeActions ? 26 : 22.5) : baseZ;
  const y = isPortrait ? baseY + (z - baseZ) * 0.26 : baseY;
  // Look slightly lower on portrait so the 3D toy sits cleanly above the bottom answer dock
  const targetY = isPortrait ? 0.05 : 0.55;
  const x = isPortrait ? 0 : baseX;

  return {
    pos: new THREE.Vector3(x, y, z),
    target: new THREE.Vector3(0, targetY, 0),
    maxDist: Math.max(14.5, z + 5),
  };
}

export interface PeekamindStageHandle {
  triggerReaction: (expr: ExpressionType) => void;
  burstConfetti: () => void;
  resetCamera: () => void;
}

interface PeekamindStageProps {
  mode: 'title' | 'puzzle';
  puzzle: PuzzleInstance | null;
  solved: boolean;
  selectedCompanion: CompanionId;
  selectedCosmetic: CosmeticId;
  selectedArena?: ArenaId;
  reducedMotion: boolean;
  colorblindPatterns: boolean;
  graphicsQuality: 'auto' | 'high' | 'balanced';
  reactionSignal: { expr: ExpressionType; seq: number } | null;
  confettiSignal: number;
  cameraResetSignal: number;
  attemptSim: AttemptSimulation | null;
  companionCue?: CompanionCue | null;
  companionSpeech?: CompanionCue | null;
  locale: LocaleCode;
  sceneDraft: SceneDraft;
  inputLocked: boolean;
  quiet?: boolean;
  tutorialFocus?: TutorialFocus;
  tutorialActive?: boolean;
  sceneVisit?: number;
  onSceneAction: (action: SceneAction) => void;
}

export const PeekamindStage: React.FC<PeekamindStageProps> = ({
  mode,
  puzzle,
  solved,
  selectedCompanion,
  selectedCosmetic,
  selectedArena = 'classic',
  reducedMotion,
  colorblindPatterns,
  graphicsQuality,
  reactionSignal,
  confettiSignal,
  cameraResetSignal,
  attemptSim,
  companionCue,
  companionSpeech,
  locale,
  sceneDraft,
  inputLocked,
  quiet = false,
  tutorialFocus,
  tutorialActive = false,
  sceneVisit = 0,
  onSceneAction,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const companionSpeechRef = useRef<HTMLDivElement | null>(null);
  const tutorialMarkerRef = useRef<HTMLDivElement | null>(null);
  const tutorialFocusRef = useRef(tutorialFocus);
  tutorialFocusRef.current = tutorialFocus;
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef({ puzzle, inputLocked, onSceneAction, tutorialActive, sceneVisit });
  const quietRef = useRef(quiet);
  const cancelPointerRef = useRef<(() => void) | null>(null);
  inputRef.current = { puzzle, inputLocked, onSceneAction, tutorialActive, sceneVisit };
  quietRef.current = quiet;
  const sceneRef = useRef<THREE.Scene | null>(null);
  const atmosphereRef = useRef<AtmosphereSystem | null>(null);
  const cloudSystemRef = useRef<VolumetricCloudSystem | null>(null);
  const particleSystemRef = useRef<GPUParticleSystem | null>(null);
  const motionBlurRef = useRef<MotionBlurSystem | null>(null);
  const distantWorldRef = useRef<THREE.Group | null>(null);
  const buildRef = useRef<SceneBuildContext | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const maxAnisoRef = useRef(4);
  const pointerRef = useRef(new THREE.Vector2(0, 0));
  const solvedRef = useRef(solved);
  const reducedMotionRef = useRef(reducedMotion);
  const camTargetPosRef = useRef(new THREE.Vector3(0, 4.9, 9.6));
  const camLookTargetRef = useRef(new THREE.Vector3(0, 0.55, 0));
  const camResettingRef = useRef(false);
  const userDraggingRef = useRef(false);
  const camShakeRef = useRef({ amp: 0, phase: 0 });
  const modeRef = useRef(mode);
  const puzzleModeRef = useRef<string | undefined>(puzzle?.mode);
  const lastSimSeqRef = useRef<number>(0);
  const useCameraEffectsRef = useRef(true);
  const shadowDirtyRef = useRef(true);
  const lastArenaRef = useRef<ArenaId>('classic');

  solvedRef.current = solved;
  reducedMotionRef.current = reducedMotion;
  modeRef.current = mode;
  puzzleModeRef.current = puzzle?.mode;

  // One-time Three.js WebGL initialization
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const profile = resolveRenderProfile(graphicsQuality, isSoftwareGl);
    useCameraEffectsRef.current = profile.useCameraEffects;

    const renderer = new THREE.WebGLRenderer({
      antialias: !profile.isSoftwareGl && profile.tier !== 'ultra_low',
      alpha: false,
      powerPreference: profile.isMobile || profile.tier === 'ultra_low' ? 'low-power' : 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = profile.useSoftShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    maxAnisoRef.current = Math.min(
      profile.tier === 'ultra_low' ? 2 : profile.isMobile ? 4 : 8,
      renderer.capabilities.getMaxAnisotropy?.() ?? 4,
    );

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    const initCam = computeResponsiveCamera(modeRef.current, initW / initH, puzzleModeRef.current);

    // Far plane raised to 500 so distant islands (z: -35..-140) and Sky Dome (r=320) render without clipping
    const camera = new THREE.PerspectiveCamera(CAM_FOV_DEG, initW / initH, 0.1, 500);
    camera.position.copy(initCam.pos);
    camTargetPosRef.current.copy(initCam.pos);
    camLookTargetRef.current.copy(initCam.target);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 5.4;
    controls.maxDistance = initCam.maxDist;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.14;
    controls.target.copy(initCam.target);
    controls.addEventListener('start', () => {
      camResettingRef.current = false;
      userDraggingRef.current = true;
    });
    controls.addEventListener('end', () => {
      userDraggingRef.current = false;
    });
    controlsRef.current = controls;

    // Unified Atmosphere-coupled DirectionalLight (sun transmittance) & HemisphereLight (zenith/ground bounce)
    const hemi = new THREE.HemisphereLight(0x6fb8e8, 0x7a6855, 0.55);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffeed4, 1.8);
    key.position.set(-7.5, 11.5, 8.2);
    key.castShadow = true;
    key.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 36;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = profile.tier === 'ultra_low' ? 0.04 : 0.025;
    key.shadow.radius = profile.useSoftShadows ? 2.0 : 1.0;
    scene.add(key);

    // Unified Rayleigh+Mie AtmosphereSystem:
    // - On mobile / low-end, fluffy backlit cumulus clouds render directly inside Sky Dome (zero raymarch!)
    // - On desktop_high, raymarched volumetric clouds handle the sky layer
    const atmosphere = createAtmosphereSystem(renderer, scene, key, hemi, {
      skyDomeClouds: !profile.useRaymarchedClouds,
    });
    atmosphere.updateSkyPosition(camera.position);
    atmosphereRef.current = atmosphere;

    // Procedural distant floating islands & rock spires (z: -35 to -140)
    const distantWorld = createDistantIslands();
    scene.add(distantWorld);
    distantWorldRef.current = distantWorld;

    // Raymarched Volumetric Clouds ONLY on desktop_high multi-pass HDR profile
    const cloudSystem =
      profile.useMultiPassHdr && profile.useRaymarchedClouds
        ? createVolumetricCloudSystem(
            renderer,
            atmosphere,
            initW,
            initH,
            renderer.getPixelRatio(),
            { resolutionScale: profile.cloudResScale, maxSteps: profile.cloudMaxSteps },
          )
        : null;
    cloudSystemRef.current = cloudSystem;

    // 100% Analytical GPU Vertex Shader Particle System (zero FBO ping-pong, zero CPU loops)
    const particleSystem = createGPUParticleSystem(renderer, atmosphere, {
      ambientCount: profile.ambientParticleCount,
      maxBurstParticles: profile.maxBurstParticles,
      tableTopY: 0.04,
    });
    particleSystemRef.current = particleSystem;

    // Single-pass mobile/low-end: attach particle group directly into main scene (hardware depth test, zero extra pass)
    const directParticleGroup = !profile.useMultiPassHdr ? particleSystem.getDirectGroup() : null;
    if (directParticleGroup) {
      scene.add(directParticleGroup);
    }

    // Unified Linear HDR Motion Blur ONLY on desktop_high multi-pass HDR profile
    const motionBlur =
      profile.useMultiPassHdr && profile.useMotionBlur
        ? createMotionBlurSystem(renderer, initW, initH, renderer.getPixelRatio(), {
            maxBlurRadiusPx: 12,
            sampleCount: profile.motionBlurSamples,
            velocityThreshold: 0.00075,
            blurScale: 0.8,
          })
        : null;
    if (motionBlur) {
      motionBlur.setEnabled(!reducedMotionRef.current);
    }
    motionBlurRef.current = motionBlur;

    // Apply unified Atmospheric Scattering (lightweight precomputed uniforms) across initial scene meshes
    atmosphere.applyToScene(scene);

    // Motion uses cheap pointer coordinates; ray/box checks run only on a
    // press or a deliberate drop, never on hover or inside the render loop.
    const canvas = renderer.domElement;
    let canvasRect = canvas.getBoundingClientRect();
    const raycaster = new THREE.Raycaster();
    const rayNdc = new THREE.Vector2();
    const picker = new SceneTargetPicker();
    const gesture = new ScenePointerGesture<SceneAction>();
    let dragSource: SceneAction | null = null;
    let pointerPractice = false, pointerVisit = 0;
    // No raycast, new mesh, GPU texture or React update in the tutorial
    // loop. Resolve the target list only when the step or scene changes.
    let markerFocus: TutorialFocus | undefined;
    let markerBuild: SceneBuildContext | null = null;
    let markerTargets: THREE.Object3D[] = [];
    const markerPoint = new THREE.Vector3();
    const speechPoint = new THREE.Vector3();
    let speechX = -1, speechY = -1, speechTail = -1;
    let lastBubble: HTMLDivElement | null = null;
    const updateCompanionBubble = () => {
      const bubble = companionSpeechRef.current;
      if (!bubble) { lastBubble=null; return; }
      const guide = buildRef.current?.companionActivity?.rig;
      if (!guide) { bubble.style.visibility='hidden'; return; }
      // Only a single projection while a timed dialogue is on screen.
      guide.bodyGroup.getWorldPosition(speechPoint); speechPoint.y+=.66;
      speechPoint.project(camera);
      if (speechPoint.z < -1 || speechPoint.z > 1 || Math.abs(speechPoint.x)>1.08 || Math.abs(speechPoint.y)>1.05) {
        bubble.style.visibility='hidden'; return;
      }
      const w=canvasRect.width, h=canvasRect.height;
      const anchor=(speechPoint.x+1)*w*.5;
      const width=Math.min(196,w*.56);
      const left=Math.round(Math.max(8,Math.min(w-width-8,anchor-width*.5)));
      // Reserve the existing life/hint and question controls. The message is
      // pointer-transparent and vanishes automatically, rather than a modal.
      const y=Math.round(Math.max(h*(w<h ? .34 : .26),Math.min(h*.70,(1-speechPoint.y)*h*.5-5)));
      const tail=Math.round(Math.max(16,Math.min(width-16,anchor-left)));
      if(lastBubble!==bubble){speechX=speechY=speechTail=-1;lastBubble=bubble;}
      if(bubble.style.visibility!=='visible')bubble.style.visibility='visible';
      if(left!==speechX||y!==speechY){bubble.style.transform=`translate3d(${left}px,${y}px,0) translateY(-100%)`;speechX=left;speechY=y;}
      if(tail!==speechTail){bubble.style.setProperty('--companion-tail',`${tail}px`);speechTail=tail;}
    };
    let markerX = -1, markerY = -1, markerWidth = -1;
    const updateTutorialMarker = () => {
      const marker = tutorialMarkerRef.current;
      if (!marker) return;
      const focus = tutorialFocusRef.current;
      const build = buildRef.current;
      if (!focus || !build || inputRef.current.inputLocked || dragSource) {
        if (marker.style.display !== 'none') marker.style.display = 'none';
        if ((!focus || !build) && markerFocus) { markerFocus = undefined; markerBuild = null; markerTargets.length = 0; }
        return;
      }
      if (focus !== markerFocus || build !== markerBuild) {
        markerFocus = focus;
        markerBuild = build;
        markerTargets = build.interactables.filter(object => {
          const action = object.userData.sceneAction as SceneAction | undefined;
          return !!action && matchesTutorialFocus(focus, action);
        });
        marker.dataset.group = String(focus.kind === 'group');
        markerX = markerY = markerWidth = -1;
      }
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      const w = canvasRect.width, h = canvasRect.height;
      for (const object of markerTargets) {
        markerPoint.setFromMatrixPosition(object.matrixWorld);
        if (focus.kind === 'target' && focus.action.type === 'shape_turn') {
          // The center of a plinth can be occluded by the model above it.
          // Point to its visible front rim instead, without a second raycast.
          const dx = camera.position.x - markerPoint.x, dz = camera.position.z - markerPoint.z;
          const distance = Math.hypot(dx, dz) || 1;
          const radius = Math.hypot(object.matrixWorld.elements[0], object.matrixWorld.elements[1], object.matrixWorld.elements[2]) * .36;
          markerPoint.x += dx / distance * radius;
          markerPoint.z += dz / distance * radius;
        }
        markerPoint.project(camera);
        if (markerPoint.z < -1 || markerPoint.z > 1 || Math.abs(markerPoint.x) > 1.12 || Math.abs(markerPoint.y) > 1.12) continue;
        const x = canvasRect.left + ((markerPoint.x + 1) * .5) * w;
        const y = canvasRect.top + ((1 - markerPoint.y) * .5) * h;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      // Never point at a single option in a group, even after orbiting
      // until only one candidate is visible. Bracket the entire visible area.
      if (!Number.isFinite(left) || (focus.kind === 'group' && right - left < 6 && bottom - top < 6)) {
        marker.style.display = 'none';
        return;
      }
      const grouped = focus.kind === 'group';
      const x = Math.round(Math.max(28, Math.min(w - 28, (left + right) * .5)));
      const y = Math.round(grouped ? Math.min(h - 48, bottom + 32) : top);
      const width = grouped ? Math.round(Math.min(w - 18, Math.max(70, right - left + 52))) : 0;
      if (marker.style.display !== 'block') marker.style.display = 'block';
      if (x !== markerX || y !== markerY) {
        marker.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        markerX = x; markerY = y;
      }
      if (width !== markerWidth) {
        marker.style.setProperty('--tutorial-group-width', `${width}px`);
        markerWidth = width;
      }
    };
    const canInteract = () => modeRef.current === 'puzzle' && !inputRef.current.inputLocked && Boolean(inputRef.current.puzzle);
    const pick = (event: PointerEvent, accept?: (action: SceneAction) => boolean) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || !buildRef.current ||
          event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return null;
      rayNdc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(rayNdc, camera);
      return picker.pick(raycaster.ray, buildRef.current.interactables, accept, raycaster);
    };
    const hideGhost = () => {
      if (dragGhostRef.current) dragGhostRef.current.style.display = 'none';
      canvas.style.cursor = '';
    };
    const endDrag = () => {
      dragSource = null;
      controls.enabled = true;
      hideGhost();
    };
    const cancelPointer = () => { gesture.cancel(); endDrag(); };
    cancelPointerRef.current = cancelPointer;
    const onSceneDown = (event: PointerEvent) => {
      if (!canInteract() || event.button !== 0) return;
      pointerPractice = inputRef.current.tutorialActive;
      pointerVisit = inputRef.current.sceneVisit;
      const target = pick(event);
      const onlyPointer = gesture.down(event.pointerId, event.clientX, event.clientY, event.pointerType, target);
      if (!onlyPointer) { endDrag(); return; }
      if (target && canDrag(target)) {
        dragSource = target;
        // A pickable piece can be dragged; dragging empty scenery still
        // belongs to OrbitControls, including normal pinch-to-zoom.
        controls.enabled = false;
        canvas.setPointerCapture?.(event.pointerId);
        canvas.style.cursor = 'grabbing';
      }
    };
    const onSceneMove = (event: PointerEvent) => {
      if (gesture.move(event.pointerId, event.clientX, event.clientY) && dragSource && canInteract()) {
        const ghost = dragGhostRef.current;
        const puzzle = inputRef.current.puzzle;
        if (!ghost || !puzzle) return;
        const source = dragSource;
        const label = source.type === 'pick_choice'
          ? puzzle.choices.find(c => c.id === source.id)?.label
          : source.type === 'select_villager' ? puzzle.payload.villagers?.find(v => v.id === source.id)?.name : '';
        ghost.textContent = label ?? '';
        ghost.style.display = 'block';
        ghost.style.transform = `translate3d(${event.clientX}px, ${event.clientY - 38}px, 0) translateX(-50%)`;
      }
    };
    const onSceneUp = (event: PointerEvent) => {
      const result = gesture.up(event.pointerId, event.clientX, event.clientY);
      const source = dragSource;
      endDrag();
      if (!result || !canInteract() || pointerPractice !== inputRef.current.tutorialActive || pointerVisit !== inputRef.current.sceneVisit) return;
      const { puzzle, onSceneAction: dispatch } = inputRef.current;
      if (!puzzle) return;
      if (result.kind === 'tap') dispatch(result.target);
      else if (source && canDrag(source)) {
        const target = pick(event, action => canDrop(puzzle, source, action));
        if (target) { dispatch(source); dispatch(target); }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (canvasRect.width <= 0 || canvasRect.height <= 0) return;
      pointerRef.current.x = ((e.clientX - canvasRect.left) / canvasRect.width) * 2 - 1;
      pointerRef.current.y = -((e.clientY - canvasRect.top) / canvasRect.height) * 2 + 1;
    };
    canvas.addEventListener('pointerdown', onSceneDown, true);
    canvas.addEventListener('pointermove', onSceneMove, true);
    canvas.addEventListener('pointerup', onSceneUp, true);
    canvas.addEventListener('pointercancel', cancelPointer, true);
    canvas.addEventListener('lostpointercapture', cancelPointer, true);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      canvasRect = canvas.getBoundingClientRect();
      cloudSystem?.setSize(w, h, renderer.getPixelRatio());
      motionBlur?.setSize(w, h, renderer.getPixelRatio());
      const nextCam = computeResponsiveCamera(modeRef.current, w / h, puzzleModeRef.current);
      controls.maxDistance = nextCam.maxDist;
      camTargetPosRef.current.copy(nextCam.pos);
      camLookTargetRef.current.copy(nextCam.target);
      camResettingRef.current = true;
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastTime = performance.now();
    let lastRenderTime = 0;
    let lastShadowRefreshSec = -10;
    let elapsed = 0;
    let disposed = false;
    let tabHidden = typeof document !== 'undefined' && document.hidden;
    const pacer = new FramePacer();
    const governor = new AdaptiveDpr(renderer.getPixelRatio());
    const canAdaptResolution = profile.isMobile && !isSoftwareGl && !profile.useMultiPassHdr;
    let pendingFence: WebGLSync | null = null;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      pendingFence = sync;
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync); pendingFence = null;
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync); pendingFence = null;
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const parallaxPos = new THREE.Vector2(0, 0);
    const parallaxVel = new THREE.Vector2(0, 0);
    const prevAppliedOffset = new THREE.Vector3(0, 0, 0);
    const nextAppliedOffset = new THREE.Vector3(0, 0, 0);

    const scheduleNext = () => {
      if (disposed || tabHidden) return;
      if (isSoftwareGl) {
        afterDraw(() => tick());
      } else {
        const delay = pacer.waitMs(performance.now());
        if (delay > 25) {
          frameId = window.setTimeout(() => { frameId = requestAnimationFrame(tick); }, delay - 9);
        } else frameId = requestAnimationFrame(tick);
      }
    };

    const tick = (now?: number) => {
      if (disposed || tabHidden) return;
      const tNow = now ?? performance.now();

      // Gentle FPS cap on mobile / low-end to keep device cool & extend battery life
      const desiredFps = quietRef.current ? 12 : profile.targetFps;
      if (!pacer.shouldDraw(tNow, desiredFps)) {
        frameId = requestAnimationFrame(tick);
        return;
      }

      const frameMs = tNow - lastTime;
      const dt = Math.min(0.07, Math.max(0.001, frameMs / 1000));
      if (canAdaptResolution && !quietRef.current && lastRenderTime > 0) {
        const currentDpr = renderer.getPixelRatio();
        const nextDpr = governor.sample(frameMs, profile.targetFps, currentDpr);
        if (Math.abs(nextDpr - currentDpr) > .015) {
          renderer.setPixelRatio(nextDpr);
          shadowDirtyRef.current = true;
        }
      } else if (quietRef.current) governor.reset();
      lastTime = tNow;
      lastRenderTime = tNow;
      elapsed += dt;

      // Remove prior frame's non-destructive parallax/shake offset before updating OrbitControls
      camera.position.sub(prevAppliedOffset);

      if (camResettingRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPosRef.current.x, 5.8, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPosRef.current.y, 5.8, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPosRef.current.z, 5.8, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camLookTargetRef.current.x, 6.2, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camLookTargetRef.current.y, 6.2, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camLookTargetRef.current.z, 6.2, dt);
        if (
          camera.position.distanceTo(camTargetPosRef.current) < 0.04 &&
          controls.target.distanceTo(camLookTargetRef.current) < 0.04
        ) {
          camResettingRef.current = false;
        }
      }
      controls.update();

      // Smooth spring-damped pointer parallax & micro camera-shake (only when enabled & not reducedMotion)
      nextAppliedOffset.set(0, 0, 0);
      if (profile.useCameraEffects && !reducedMotionRef.current) {
        const targetPx = userDraggingRef.current ? 0 : pointerRef.current.x * 0.34;
        const targetPy = userDraggingRef.current ? 0 : pointerRef.current.y * 0.2;
        parallaxVel.x += ((targetPx - parallaxPos.x) * 28 - parallaxVel.x * 6.8) * dt;
        parallaxVel.y += ((targetPy - parallaxPos.y) * 28 - parallaxVel.y * 6.8) * dt;
        parallaxPos.x += parallaxVel.x * dt;
        parallaxPos.y += parallaxVel.y * dt;
        nextAppliedOffset.x += parallaxPos.x;
        nextAppliedOffset.y += parallaxPos.y;

        const shake = camShakeRef.current;
        if (shake.amp > 0.001) {
          shake.phase += dt * 44;
          shake.amp *= Math.exp(-9.5 * dt);
          nextAppliedOffset.x += Math.sin(shake.phase * 1.13) * shake.amp * 0.8;
          nextAppliedOffset.y += Math.cos(shake.phase * 1.37) * shake.amp;
        } else {
          shake.amp = 0;
        }
      }
      camera.position.add(nextAppliedOffset);
      prevAppliedOffset.copy(nextAppliedOffset);

      atmosphere.updateSkyPosition(camera.position);
      if (!reducedMotionRef.current) {
        atmosphere.setTime(elapsed);
      }

      // Gentle ambient float on distant islands
      if (!reducedMotionRef.current && distantWorldRef.current) {
        for (const child of distantWorldRef.current.children) {
          const baseY = child.userData.baseY as number | undefined;
          if (baseY === undefined) continue;
          const amp = (child.userData.floatAmp as number) ?? 0.2;
          const speed = (child.userData.floatSpeed as number) ?? 0.35;
          const phase = (child.userData.floatPhase as number) ?? 0;
          child.position.y = baseY + Math.sin(elapsed * speed + phase) * amp;
        }
      }

      const build = buildRef.current;
      if (build) {
        for (const fn of build.updaters) {
          fn(dt, elapsed, solvedRef.current);
        }
        for (const comp of build.companions) {
          updateCompanion(comp, dt, elapsed, pointerRef.current, reducedMotionRef.current);
        }
        build.companionActivity?.update(dt, reducedMotionRef.current);
      }

      // 100% analytical GPU particle clock update (zero FBO passes, zero CPU loops)
      particleSystem.update(reducedMotionRef.current ? 0.001 : dt, elapsed);

      // Throttled shadow map refresh (major battery & GPU win on mobile phones)
      if (
        shadowDirtyRef.current ||
        (!reducedMotionRef.current && elapsed - lastShadowRefreshSec >= (quietRef.current ? .6 : profile.shadowRefreshIntervalSec))
      ) {
        renderer.shadowMap.needsUpdate = true;
        shadowDirtyRef.current = false;
        lastShadowRefreshSec = elapsed;
      }

      if (cloudSystem) {
        // Desktop High: Tuned lightweight multi-pass linear HDR pipeline
        motionBlur?.setEnabled(!reducedMotionRef.current);
        cloudSystem.render(
          renderer,
          scene,
          camera,
          (r, depthTex, cam) => {
            particleSystem.render(r, depthTex, cam);
          },
          motionBlur
            ? (r, s, cam) => {
                motionBlur.renderVelocityPass(r, s, cam, (vr, _velT, currVP, prevVP, vCam) => {
                  particleSystem.renderBurstVelocity(vr, currVP, prevVP, vCam);
                });
              }
            : undefined,
          motionBlur
            ? (r, hdrTex, depthTex, cam) => motionBlur.renderBlurPass(r, hdrTex, depthTex, cam)
            : undefined,
        );
        motionBlur?.commitHistory(scene, camera);
      } else {
        // Mobile / Low-End: Ice-cold single-pass forward render directly to screen
        // (zero offscreen HalfFloat RTs, zero raymarching, native ACESFilmicToneMapping + sRGB)
        renderer.render(scene, camera);
      }

      updateTutorialMarker();
      updateCompanionBubble();
      scheduleNext();
    };

    const onVisibilityChange = () => {
      tabHidden = document.hidden;
      cancelPointer();
      if (tabHidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        if (pendingFence) {
          (renderer.getContext() as WebGL2RenderingContext).deleteSync(pendingFence);
          pendingFence = null;
        }
        pacer.reset(); governor.reset();
      } else if (!disposed) {
        lastTime = performance.now();
        lastRenderTime = 0;
        scheduleNext();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!tabHidden) {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (pendingFence) {
        (renderer.getContext() as WebGL2RenderingContext).deleteSync(pendingFence);
        pendingFence = null;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onSceneDown, true);
      canvas.removeEventListener('pointermove', onSceneMove, true);
      canvas.removeEventListener('pointerup', onSceneUp, true);
      canvas.removeEventListener('pointercancel', cancelPointer, true);
      canvas.removeEventListener('lostpointercapture', cancelPointer, true);
      cancelPointer();
      cancelPointerRef.current = null;
      if (buildRef.current) {
        scene.remove(buildRef.current.group);
        disposeSceneBuild(buildRef.current);
        buildRef.current = null;
      }
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      if (directParticleGroup) {
        scene.remove(directParticleGroup);
      }
      motionBlur?.dispose();
      motionBlurRef.current = null;
      particleSystem.dispose();
      particleSystemRef.current = null;
      cloudSystem?.dispose();
      cloudSystemRef.current = null;
      atmosphere.dispose();
      atmosphereRef.current = null;
      lastArenaRef.current = 'classic';
      if (distantWorldRef.current) {
        scene.remove(distantWorldRef.current);
        const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
        distantWorldRef.current.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          geometries.add(object.geometry);
          for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
        });
        geometries.forEach(geo => geo.dispose()); materials.forEach(mat => mat.dispose());
        distantWorldRef.current = null;
      }
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [graphicsQuality]);

  // Swap 3D diorama cleanly when mode, puzzle, companion, or cosmetic changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    cancelPointerRef.current?.();
    const previous = buildRef.current;
    const nextBuild =
      mode === 'title' || !puzzle
        ? buildTitleDiorama(selectedCompanion, selectedCosmetic, maxAnisoRef.current, selectedArena)
        : buildPuzzleDiorama(puzzle, selectedCompanion, selectedCosmetic, colorblindPatterns, maxAnisoRef.current, locale, selectedArena);

    nextBuild.onParticleEvent = (evt) => {
      const ps = particleSystemRef.current;
      if (!ps) return;
      if (evt.kind === 'pan_dust') {
        ps.emitPanDust(evt.pos);
        camShakeRef.current.amp = Math.max(camShakeRef.current.amp, 0.085);
      } else if (evt.kind === 'heavy_sparks') {
        ps.emitHeavySparks(evt.pos, evt.dirSign ?? 1);
        camShakeRef.current.amp = Math.max(camShakeRef.current.amp, 0.14);
      } else if (evt.kind === 'victory') {
        ps.emitVictoryBurst(evt.pos, evt.mascotPos);
        camShakeRef.current.amp = Math.max(camShakeRef.current.amp, 0.075);
      }
    };

    if (previous) {
      scene.remove(previous.group);
      disposeSceneBuild(previous, nextBuild);
    }
    nextBuild.isAmbientPaused = () => reducedMotionRef.current || quietRef.current;
    scene.add(nextBuild.group);
    nextBuild.group.updateMatrixWorld(true);
    buildRef.current = nextBuild;

    // Inject the exact same global Atmospheric Scattering uniforms into newly built diorama materials
    atmosphereRef.current?.applyToScene(nextBuild.group);

    // Mark shadow map dirty immediately after swapping diorama meshes
    shadowDirtyRef.current = true;
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }

    // Reset velocity history on swap & trigger brief cinematic swoop-in (when camera effects enabled)
    motionBlurRef.current?.resetHistory();

    const cont = mountRef.current;
    const aspect = cont ? (cont.clientWidth || window.innerWidth) / Math.max(1, cont.clientHeight || window.innerHeight) : window.innerWidth / Math.max(1, window.innerHeight);
    const nextCam = computeResponsiveCamera(mode, aspect, puzzle?.mode);
    if (controlsRef.current) controlsRef.current.maxDistance = nextCam.maxDist;
    camTargetPosRef.current.copy(nextCam.pos);
    camLookTargetRef.current.copy(nextCam.target);
    if (cameraRef.current && useCameraEffectsRef.current && !reducedMotionRef.current) {
      cameraRef.current.position.set(nextCam.pos.x + 0.65, nextCam.pos.y + 0.85, nextCam.pos.z + 2.4);
    }
    camResettingRef.current = true;
    lastSimSeqRef.current = 0;

    // Match sky lighting & sunset warmth ONLY when the selected 3D arena actually changes
    // (avoids expensive 6-face PMREM cubemap rebuilds on every level/companion swap).
    if (atmosphereRef.current && lastArenaRef.current !== selectedArena) {
      lastArenaRef.current = selectedArena;
      const preset =
        selectedArena === 'cloudspire'
          ? CLOUDSPIRE_ATMOSPHERE
          : selectedArena === 'amphitheater'
            ? AMPHITHEATER_ATMOSPHERE
            : selectedArena === 'meadow'
              ? MEADOW_ATMOSPHERE
              : selectedArena === 'village'
                ? VILLAGE_ATMOSPHERE
                : selectedArena === 'harbor'
                  ? HARBOR_ATMOSPHERE
                  : selectedArena === 'clockwork'
                    ? CLOCKWORK_ATMOSPHERE
                    : selectedArena === 'garden'
                      ? GARDEN_ATMOSPHERE
                      : selectedArena === 'courtyard'
                        ? COURTYARD_ATMOSPHERE
                        : selectedArena === 'canyon'
                          ? CANYON_ATMOSPHERE
                          : selectedArena === 'prism'
                            ? PRISM_ATMOSPHERE
                            : DEFAULT_ATMOSPHERE_CONFIG;
      atmosphereRef.current.setParams(preset);
    }
  }, [mode, puzzle?.id, sceneVisit, selectedCompanion, selectedCosmetic, selectedArena, colorblindPatterns, graphicsQuality, locale]);

  // Draft deltas are applied on input changes only, not every frame.
  useEffect(() => {
    if (mode !== 'puzzle' || !buildRef.current) return;
    for (const update of buildRef.current.draftUpdaters) update(sceneDraft);
    shadowDirtyRef.current = true;
  }, [sceneDraft, mode, puzzle?.id, sceneVisit, selectedCompanion, selectedCosmetic, colorblindPatterns, graphicsQuality, locale]);

  useLayoutEffect(() => {
    // A held touch from practice may never become a real gameplay submission.
    cancelPointerRef.current?.();
    if (!tutorialActive && tutorialMarkerRef.current) tutorialMarkerRef.current.style.display = 'none';
  }, [tutorialActive, sceneVisit]);
  useEffect(() => {
    if (inputLocked) cancelPointerRef.current?.();
  }, [inputLocked]);

  // Forward physical attempt simulation (wrong OR correct) to the active 3D diorama
  useEffect(() => {
    if (!attemptSim || !buildRef.current) return;
    if (attemptSim.seq === lastSimSeqRef.current) return;
    lastSimSeqRef.current = attemptSim.seq;
    buildRef.current.onSimulate?.(attemptSim);
  }, [attemptSim]);

  // Trigger companion reactions
  useEffect(() => {
    if (!reactionSignal || !buildRef.current) return;
    for (const c of buildRef.current.companions) {
      c.expression = reactionSignal.expr;
      c.expressionTimer = reactionSignal.expr === 'celebrate' ? 3.5 : 1.5;
    }
  }, [reactionSignal]);

  useEffect(() => {
    if (mode === 'puzzle' && companionCue && buildRef.current?.companionActivity) {
      const build=buildRef.current;
      const focus=companionCue.focus;
      // Resolve an already-tapped public object once on the event, not per
      // frame. The guide cannot look at hidden answers or change the object.
      const target=focus && build.interactables.find(o=>{
        const action=o.userData.sceneAction as SceneAction | undefined;
        return action && action.type===focus.type && JSON.stringify(action)===JSON.stringify(focus);
      });
      const position=target?.getWorldPosition(new THREE.Vector3());
      build.companionActivity?.cue(companionCue, reducedMotionRef.current,position);
      shadowDirtyRef.current = true;
    }
  }, [companionCue, mode]);

  // Trigger GPU victory star + emerald-coral spark + confetti burst
  useEffect(() => {
    if (confettiSignal <= 0 || !particleSystemRef.current) return;
    const ps = particleSystemRef.current;
    const pivotPos = new THREE.Vector3(0, 2.1, 0);
    const mascot = buildRef.current?.companionActivity?.rig ?? buildRef.current?.companions[0];
    if (mascot) {
      const mPos = new THREE.Vector3();
      mascot.root.getWorldPosition(mPos);
      mPos.y += 0.65;
      ps.emitVictoryBurst(pivotPos, mPos);
    } else {
      ps.emitVictoryBurst(pivotPos);
    }
  }, [confettiSignal]);

  // Reset camera button
  useEffect(() => {
    if (cameraResetSignal <= 0) return;
    const cont = mountRef.current;
    const aspect = cont ? (cont.clientWidth || window.innerWidth) / Math.max(1, cont.clientHeight || window.innerHeight) : window.innerWidth / Math.max(1, window.innerHeight);
    const nextCam = computeResponsiveCamera(mode, aspect, puzzle?.mode);
    if (controlsRef.current) controlsRef.current.maxDistance = nextCam.maxDist;
    camTargetPosRef.current.copy(nextCam.pos);
    camLookTargetRef.current.copy(nextCam.target);
    camResettingRef.current = true;
  }, [cameraResetSignal, mode, puzzle?.mode]);

  const arenaMeta = ARENA_BY_ID[selectedArena] ?? ARENA_BY_ID.classic;
  const bgGradient =
    selectedArena !== 'classic'
      ? `linear-gradient(180deg, ${arenaMeta.skyTop} 0%, ${arenaMeta.skyMid} 54%, ${arenaMeta.skyBottom} 100%)`
      : mode === 'puzzle' && puzzle
        ? `linear-gradient(180deg, ${WORLD_BY_ID[puzzle.mode].skyTop} 0%, #8FD0EC 56%, ${WORLD_BY_ID[puzzle.mode].skyBottom} 100%)`
        : 'linear-gradient(180deg, #68BBE3 0%, #8FD0EC 56%, #B6E2F5 100%)';

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D diorama world"
      className="fixed inset-0 h-full w-full touch-none"
      style={{ background: bgGradient }}
    >
      <div ref={tutorialMarkerRef} aria-hidden="true" className="game-tutorial-marker" style={{ display: 'none' }}>
        <div className="game-tutorial-bracket" />
        <span className="game-tutorial-hand"><Pointer fill="#FFF6DD" color="#231942" strokeWidth={2.2} size={44} /></span>
      </div>
      {mode === 'puzzle' && companionSpeech?.text && <div ref={companionSpeechRef} role="status" aria-live="polite" className="companion-world-bubble" style={{visibility:'hidden'}}>
        <strong style={{'--companion-color':COMPANIONS.find(c=>c.id===companionSpeech.id)?.color} as React.CSSProperties}>{COMPANIONS.find(c=>c.id===companionSpeech.id)?.name}</strong>
        <span>{companionSpeech.text}</span>
      </div>}
      <div ref={dragGhostRef} aria-hidden="true" className="game-scene-drag-ghost" />
    </div>
  );
};
