import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WORLD_BY_ID } from '../core/catalog';
import { AttemptSimulation, CompanionId, CosmeticId, ExpressionType, PuzzleInstance } from '../core/types';
import { updateCompanion } from './characters';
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
  const halfSpan = puzzleMode === 'balance_master' ? 3.55 : puzzleMode === 'puzzle_train' ? 3.8 : 3.4;
  const minDistForWidth = halfSpan / (TAN_HALF_FOV * safeAspect);
  const z = isPortrait ? THREE.MathUtils.clamp(Math.max(baseZ, minDistForWidth), baseZ, 22.5) : baseZ;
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

interface ConfettiParticle {
  active: boolean;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  life: number;
  maxLife: number;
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
  reducedMotion: boolean;
  colorblindPatterns: boolean;
  graphicsQuality: 'auto' | 'high' | 'balanced';
  reactionSignal: { expr: ExpressionType; seq: number } | null;
  confettiSignal: number;
  cameraResetSignal: number;
  attemptSim: AttemptSimulation | null;
}

export const PeekamindStage: React.FC<PeekamindStageProps> = ({
  mode,
  puzzle,
  solved,
  selectedCompanion,
  selectedCosmetic,
  reducedMotion,
  colorblindPatterns,
  graphicsQuality,
  reactionSignal,
  confettiSignal,
  cameraResetSignal,
  attemptSim,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const buildRef = useRef<SceneBuildContext | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const maxAnisoRef = useRef(4);
  const pointerRef = useRef(new THREE.Vector2(0, 0));
  const confettiPoolRef = useRef<{ mesh: THREE.InstancedMesh; data: ConfettiParticle[] } | null>(null);
  const solvedRef = useRef(solved);
  const reducedMotionRef = useRef(reducedMotion);
  const camTargetPosRef = useRef(new THREE.Vector3(0, 4.9, 9.6));
  const camLookTargetRef = useRef(new THREE.Vector3(0, 0.55, 0));
  const camResettingRef = useRef(false);
  const modeRef = useRef(mode);
  const puzzleModeRef = useRef<string | undefined>(puzzle?.mode);
  const lastSimSeqRef = useRef<number>(0);

  solvedRef.current = solved;
  reducedMotionRef.current = reducedMotion;
  modeRef.current = mode;
  puzzleModeRef.current = puzzle?.mode;

  // One-time Three.js WebGL initialization
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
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
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    const dprCap = graphicsQuality === 'balanced' ? 1.25 : 2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    maxAnisoRef.current = renderer.capabilities.getMaxAnisotropy?.() ?? 4;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xfff6de, 0.021);
    sceneRef.current = scene;

    // Studio RoomEnvironment reflection for lively metallic gold & ceramic enamel highlights
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.9;
    pmrem.dispose();

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    const initCam = computeResponsiveCamera(modeRef.current, initW / initH, puzzleModeRef.current);

    const camera = new THREE.PerspectiveCamera(CAM_FOV_DEG, initW / initH, 0.1, 80);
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
    });
    controlsRef.current = controls;

    // Stylized fantasy lighting: warm sunlit key + cool sky/warm ground hemisphere + soft rim
    const hemi = new THREE.HemisphereLight(0xc8e8ff, 0xf2d19e, 0.96);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff0cc, 1.85);
    key.position.set(6.5, 11.5, 7.5);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -7;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.022;
    key.shadow.radius = 2.6;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0xb8d8ff, 0.62);
    rim.position.set(-7, 5.5, -6);
    scene.add(rim);

    // Pooled 3D confetti burst (InstancedMesh, zero per-frame allocations)
    const count = 64;
    const confGeo = new THREE.BoxGeometry(0.18, 0.1, 0.04);
    const confMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 });
    const confMesh = new THREE.InstancedMesh(confGeo, confMat, count);
    confMesh.frustumCulled = false;
    const palette = [0x38c693, 0xf4b92e, 0xf27158, 0x8e74f2, 0x3f9df2, 0xff9aa2];
    const tmpColor = new THREE.Color();
    const tmpMatrix = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpEuler = new THREE.Euler();
    const tmpScale = new THREE.Vector3();
    const confData: ConfettiParticle[] = [];

    for (let i = 0; i < count; i++) {
      tmpColor.setHex(palette[i % palette.length]);
      confMesh.setColorAt(i, tmpColor);
      tmpScale.set(0, 0, 0);
      tmpMatrix.compose(tmpPos.set(0, -10, 0), tmpQuat, tmpScale);
      confMesh.setMatrixAt(i, tmpMatrix);
      confData.push({
        active: false,
        vel: new THREE.Vector3(),
        rotSpeed: new THREE.Vector3(),
        life: 0,
        maxLife: 1.8,
      });
    }
    confMesh.instanceMatrix.needsUpdate = true;
    if (confMesh.instanceColor) confMesh.instanceColor.needsUpdate = true;
    scene.add(confMesh);
    confettiPoolRef.current = { mesh: confMesh, data: confData };

    // Pointer tracking for companion eyes
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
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
    let elapsed = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = (now?: number) => {
      if (disposed) return;
      const tNow = now ?? performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (tNow - lastTime) / 1000));
      lastTime = tNow;
      elapsed += dt;

      if (camResettingRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPosRef.current.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPosRef.current.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPosRef.current.z, 7, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camLookTargetRef.current.x, 7, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camLookTargetRef.current.y, 7, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camLookTargetRef.current.z, 7, dt);
        if (
          camera.position.distanceTo(camTargetPosRef.current) < 0.05 &&
          controls.target.distanceTo(camLookTargetRef.current) < 0.05
        ) {
          camResettingRef.current = false;
        }
      }
      controls.update();

      const build = buildRef.current;
      if (build) {
        for (const fn of build.updaters) {
          fn(dt, elapsed, solvedRef.current);
        }
        for (const comp of build.companions) {
          updateCompanion(comp, dt, elapsed, pointerRef.current, reducedMotionRef.current);
        }
      }

      // Animate pooled confetti burst
      const pool = confettiPoolRef.current;
      if (pool) {
        let dirty = false;
        for (let i = 0; i < pool.data.length; i++) {
          const p = pool.data[i];
          if (!p.active) continue;
          dirty = true;
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            tmpScale.set(0, 0, 0);
            tmpMatrix.compose(tmpPos.set(0, -10, 0), tmpQuat, tmpScale);
            pool.mesh.setMatrixAt(i, tmpMatrix);
            continue;
          }
          pool.mesh.getMatrixAt(i, tmpMatrix);
          tmpMatrix.decompose(tmpPos, tmpQuat, tmpScale);
          p.vel.y -= 5.8 * dt;
          tmpPos.addScaledVector(p.vel, dt);
          tmpEuler.setFromQuaternion(tmpQuat);
          tmpEuler.x += p.rotSpeed.x * dt;
          tmpEuler.y += p.rotSpeed.y * dt;
          tmpEuler.z += p.rotSpeed.z * dt;
          tmpQuat.setFromEuler(tmpEuler);
          const fade = Math.max(0.05, 1 - p.life / p.maxLife);
          tmpScale.setScalar(fade);
          tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
          pool.mesh.setMatrixAt(i, tmpMatrix);
        }
        if (dirty) pool.mesh.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => tick());
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [graphicsQuality]);

  // Swap 3D diorama cleanly when mode, puzzle, companion, or cosmetic changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (buildRef.current) {
      scene.remove(buildRef.current.group);
      buildRef.current = null;
    }

    const nextBuild =
      mode === 'title' || !puzzle
        ? buildTitleDiorama(selectedCompanion, selectedCosmetic, maxAnisoRef.current)
        : buildPuzzleDiorama(puzzle, selectedCompanion, selectedCosmetic, colorblindPatterns, maxAnisoRef.current);

    scene.add(nextBuild.group);
    buildRef.current = nextBuild;

    // Gentle sky fog match
    if (scene.fog instanceof THREE.FogExp2) {
      const fogHex = mode === 'puzzle' && puzzle ? WORLD_BY_ID[puzzle.mode].skyBottom : '#FFF6DE';
      scene.fog.color.set(fogHex);
    }

    const cont = mountRef.current;
    const aspect = cont ? (cont.clientWidth || window.innerWidth) / Math.max(1, cont.clientHeight || window.innerHeight) : window.innerWidth / Math.max(1, window.innerHeight);
    const nextCam = computeResponsiveCamera(mode, aspect, puzzle?.mode);
    if (controlsRef.current) controlsRef.current.maxDistance = nextCam.maxDist;
    camTargetPosRef.current.copy(nextCam.pos);
    camLookTargetRef.current.copy(nextCam.target);
    camResettingRef.current = true;
    lastSimSeqRef.current = 0;
  }, [mode, puzzle?.id, selectedCompanion, selectedCosmetic, colorblindPatterns]);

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

  // Trigger 3D confetti burst
  useEffect(() => {
    if (confettiSignal <= 0 || !confettiPoolRef.current) return;
    const pool = confettiPoolRef.current;
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < pool.data.length; i++) {
      const p = pool.data[i];
      p.active = true;
      p.life = 0;
      p.maxLife = 1.4 + Math.random() * 1.1;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 3.8;
      p.vel.set(Math.cos(angle) * speed, 4.2 + Math.random() * 3.5, Math.sin(angle) * speed);
      p.rotSpeed.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
      pos.set((Math.random() - 0.5) * 1.6, 1.5, (Math.random() - 0.5) * 0.8);
      m.compose(pos, q, sc);
      pool.mesh.setMatrixAt(i, m);
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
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

  const bgGradient =
    mode === 'puzzle' && puzzle
      ? `linear-gradient(180deg, ${WORLD_BY_ID[puzzle.mode].skyTop} 0%, ${WORLD_BY_ID[puzzle.mode].skyBottom} 72%, #FFFDF8 100%)`
      : 'linear-gradient(180deg, #CBEAFF 0%, #FFEFE0 70%, #FFF8EC 100%)';

  return (
    <div
      ref={mountRef}
      aria-label="Interactive 3D diorama world"
      className="fixed inset-0 h-full w-full touch-none"
      style={{ background: bgGradient }}
    />
  );
};
