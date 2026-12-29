import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import * as THREE from 'three';
import { COMPANIONS } from '../core/catalog';
import { t } from '../core/i18n';
import { isCompanionUnlocked } from '../core/saveManager';
import type { CompanionId, CosmeticId, SaveDataV1 } from '../core/types';
import { createCompanion, triggerExpression, updateCompanion, type CompanionRig } from '../scene/characters';
import { retainActivePbrTextures } from '../scene/pbrMaterials';
import { GameLockShield, GameStarIcon } from './GameIcons';
import type { CardFrameTone } from './CollectibleCard';

const FRAMES: Record<CompanionId, CardFrameTone> = {
  piko: 'green', momo: 'red', bibi: 'gold', lumi: 'purple', nilo: 'cyan',
};

interface Portrait {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  rig?: CompanionRig;
  visible: boolean;
  dirty: boolean;
  elapsed: number;
  lastFrame: number;
  celebrate: boolean;
  memoryTime: number;
}

// Each mascot advertises its personality using the original game rig, not a
// separate illustrated character. All motions stay within the portrait.
function pose(rig: CompanionRig, id: CompanionId, time: number, reduced: boolean) {
  const phase = reduced ? 0 : time;
  const wave = Math.sin(phase * 2.8);
  const bounce = reduced ? 0 : Math.pow(Math.max(0, Math.sin(phase * 2.1)), 4);
  rig.root.rotation.y = -0.13;
  rig.root.rotation.z = 0;
  rig.leftArm.rotation.z = -0.6;
  rig.rightArm.rotation.z = 0.6;
  rig.leftFoot.rotation.z = 0;
  rig.rightFoot.rotation.z = 0;
  if (reduced) return;
  switch (id) {
    case 'piko':
      rig.root.rotation.y += Math.sin(phase * 1.9) * 0.24;
      rig.rightArm.rotation.z = 0.85 + wave * 0.65;
      break;
    case 'momo':
      rig.root.rotation.z = wave * 0.11;
      rig.leftArm.rotation.z = -1.0 - wave * 0.55;
      rig.rightArm.rotation.z = 1.0 - wave * 0.55;
      break;
    case 'bibi':
      rig.root.position.y = bounce * 0.16;
      rig.targetPos.y = rig.root.position.y;
      rig.root.rotation.z = Math.sin(phase * 3.2) * 0.07;
      rig.leftArm.rotation.z = -0.6 - bounce * 0.95;
      rig.rightArm.rotation.z = 0.6 + bounce * 0.95;
      break;
    case 'lumi':
      rig.root.rotation.y += Math.sin(phase * 1.2) * 0.26;
      rig.root.rotation.z = Math.sin(phase * 1.4) * 0.08;
      rig.leftArm.rotation.z = -0.65 - Math.max(0, wave) * 0.4;
      break;
    case 'nilo':
      rig.root.rotation.y += Math.sin(phase * 1.8) * 0.46;
      rig.leftArm.rotation.z = -0.7 - Math.max(0, -wave) * 0.75;
      rig.rightArm.rotation.z = 0.7 + Math.max(0, wave) * 0.75;
      break;
  }
}

function releaseRig(rig: CompanionRig) {
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  rig.root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    if (!object.geometry.userData.sharedSceneResource) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material.userData.sharedSceneResource) materials.add(material);
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export function useCompanionPortraits(containerRef: React.RefObject<HTMLDivElement | null>, reducedMotion: boolean, quality: SaveDataV1['settings']['graphicsQuality'], cosmetic: CosmeticId = 'none') {
  const celebrateRef = useRef<(id: CompanionId, memory?:boolean) => void>(() => {});
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const reduceMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => reducedMotion || reduceMedia.matches;
    const portraits = new Map<CompanionId, Portrait>();
    const canvasToId = new Map<HTMLCanvasElement, CompanionId>();
    const size = quality === 'balanced' ? 192 : 224;
    const maxFps = quality === 'balanced' ? 15 : 20;
    // A single, low-resolution offscreen renderer services all five cards.
    // The full-size game scene is unmounted while this gallery is open.
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true, antialias: true, powerPreference: 'low-power',
        preserveDrawingBuffer: true,
      });
    } catch {
      return; // Eyes-only CSS portrait remains visible if WebGL is unavailable.
    }
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e3, 0xa59ac8, 2.0));
    const key = new THREE.DirectionalLight(0xfff3de, 2.6);
    key.position.set(-2.5, 4, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xd0e7ff, 1.1);
    fill.position.set(3, 2, -2);
    scene.add(fill);
    const camera = new THREE.OrthographicCamera(-0.84, 0.84, 0.84, -0.84, 0.1, 15);
    camera.position.set(0.42, 1.25, 4);
    camera.lookAt(0, 0.63, 0);
    const look = new THREE.Vector2();

    for (const canvas of container.querySelectorAll<HTMLCanvasElement>('[data-companion-portrait]')) {
      const id = canvas.dataset.companionPortrait as CompanionId;
      const context = canvas.getContext('2d', { alpha: true });
      if (!context) continue;
      canvas.width = canvas.height = size;
      portraits.set(id, { canvas, context, visible: false, dirty: true, elapsed: 0, lastFrame: 0, celebrate: false, memoryTime:0 });
      canvasToId.set(canvas, id);
    }
    let frame = 0;
    let disposed = false;
    let contextLost = false;
    let cursor = 0;
    const entries = Array.from(portraits.entries());
    const canRender = () => !disposed && !contextLost && !document.hidden;
    const needsRender = () => canRender() && entries.some(([, p]) => p.visible && (p.dirty || !reduced()));
    function schedule() {
      if (!frame && needsRender()) frame = requestAnimationFrame(render);
    }
    function render(now: number) {
      frame = 0;
      if (!canRender()) return;
      // Render at most one portrait per display frame, round-robin, and
      // throttle each model independently. No work for offscreen portraits.
      for (let offset = 0; offset < entries.length; offset++) {
        const index = (cursor + offset) % entries.length;
        const [id, p] = entries[index];
        const staticPose = reduced();
        if (!p.visible || (staticPose && !p.dirty) || (!p.dirty && now - p.lastFrame < 1000 / maxFps)) continue;
        if (!p.rig) {
          p.rig = createCompanion(id, cosmetic, 1, 1);
        }
        const rig = p.rig;
        const dt = staticPose ? 0 : Math.min(p.lastFrame ? (now - p.lastFrame) / 1000 : 1 / maxFps, 0.08);
        p.elapsed += dt;
        p.lastFrame = now;
        p.dirty = false;
        if (p.celebrate) {
          triggerExpression(rig, 'happy', 0.8);
          p.celebrate = false;
        }
        // Keep static reduced-motion previews neutral.
        if (staticPose) {
          rig.expression = 'idle';
          rig.bodyGroup.position.y = rig.baseY;
          rig.bodyGroup.scale.setScalar(1);
          rig.bodyGroup.rotation.set(0, 0, 0);
          rig.root.position.set(0, 0, 0);
          rig.targetPos.set(0, 0, 0);
        }
        look.set(Math.sin(p.elapsed * 1.3) * 0.4, 0.15);
        updateCompanion(rig, dt, p.elapsed, look, staticPose);
        pose(rig, id, p.elapsed, staticPose);
        if(p.memoryTime>0 && !staticPose){
          p.memoryTime=Math.max(0,p.memoryTime-dt);
          const phase=2.8-p.memoryTime, wave=Math.sin(phase*6);
          // The memory replay is a distinct, finite signature rather than
          // an additional renderer or another collectible resource.
          if(id==='piko'){rig.rightArm.rotation.z=1.5+wave*.35;rig.root.rotation.y=wave*.27;}
          if(id==='momo'){rig.leftArm.rotation.z=-1.5-wave*.4;rig.rightArm.rotation.z=1.5-wave*.4;rig.root.rotation.z=wave*.17;}
          if(id==='bibi'){rig.leftArm.rotation.z=-1.4-wave*.34;rig.rightArm.rotation.z=1.4+wave*.34;rig.bodyGroup.position.y+=Math.abs(wave)*.13;}
          if(id==='lumi'){rig.bodyGroup.rotation.x=Math.sin(phase*3)*.17;rig.leftArm.rotation.z=-1.12;}
          if(id==='nilo'){rig.rightArm.rotation.z=1.65+wave*.25;rig.root.rotation.y=wave*.38;}
        }
        scene.add(rig.root);
        renderer.render(scene, camera);
        scene.remove(rig.root);
        p.context.clearRect(0, 0, size, size);
        p.context.drawImage(renderer.domElement, 0, 0);
        p.canvas.dataset.rendered = 'true';
        cursor = (index + 1) % entries.length;
        break;
      }
      schedule();
    }

    const observer = new IntersectionObserver(records => {
      for (const record of records) {
        const id = canvasToId.get(record.target as HTMLCanvasElement);
        const p = id && portraits.get(id);
        if (!p) continue;
        p.visible = record.isIntersecting;
        p.lastFrame = 0;
        if (p.visible) p.dirty = true;
      }
      if (!needsRender() && frame) { cancelAnimationFrame(frame); frame = 0; }
      schedule();
    }, { root: container.closest('.peek-scroll'), threshold: 0 });
    for (const canvas of canvasToId.keys()) observer.observe(canvas);
    function onVisibility() {
      if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; }
      else schedule();
    }
    function onMotionChange() {
      for (const p of portraits.values()) p.dirty = true;
      schedule();
    }
    function onContextLost(event: Event) {
      event.preventDefault();
      contextLost = true;
      cancelAnimationFrame(frame);
      frame = 0;
      for (const p of portraits.values()) delete p.canvas.dataset.rendered;
    }
    function onContextRestored() {
      contextLost = false;
      for (const p of portraits.values()) p.dirty = true;
      schedule();
    }
    document.addEventListener('visibilitychange', onVisibility);
    reduceMedia.addEventListener('change', onMotionChange);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    celebrateRef.current = (id,memory) => {
      const p = portraits.get(id);
      if (p) { if(memory&&!reduced())p.memoryTime=2.8; p.celebrate = !reduced(); p.dirty = true; schedule(); }
    };
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reduceMedia.removeEventListener('change', onMotionChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      celebrateRef.current = () => {};
      for (const p of portraits.values()) {
        if (p.rig) releaseRig(p.rig);
        delete p.canvas.dataset.rendered;
      }
      // This gallery is the only live Three.js scene on its route.
      retainActivePbrTextures(new Set());
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [reducedMotion, quality, cosmetic]);

  return celebrateRef;
}

export function CharacterGallery({ save, onSelect }: {
  save: SaveDataV1;
  onSelect: (id: CompanionId) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const celebrateRef = useCompanionPortraits(containerRef, save.settings.reducedMotion, save.settings.graphicsQuality);
  const locale = save.settings.locale;

  return (
    <div ref={containerRef} className="character-collection">
      {COMPANIONS.map(c => {
        const unlocked = isCompanionUnlocked(save, c.id);
        const active = save.selectedCompanion === c.id;
        return (
          <article className={`character-card ${active ? 'character-card-active' : ''}`} key={c.id}>
            <div className="character-portrait" aria-hidden="true">
              <img className="character-frame" src={`./assets/ui/card_frame_${FRAMES[c.id]}.png?v=3`} alt="" draggable={false} />
              <div className="character-portrait-art">
                <div className="character-fallback" style={{ '--mascot-color': c.color } as React.CSSProperties}><span /><span /></div>
                <canvas data-companion-portrait={c.id} />
              </div>
            </div>
            <div className="character-details">
              <div className="character-name-row">
                <h3>{c.name}</h3>
                {active && <span className="character-active-ribbon">
                  <img src="./assets/ui/ribbon_mint_modal.png?v=3" alt="" draggable={false} />
                  <span>{t(locale, 'companion.active')}</span>
                </span>}
              </div>
              <p>{t(locale, `companion.${c.id}.short`)}</p>
              <div className="character-divider" aria-hidden="true"><span /><GameStarIcon size={17} /><span /></div>
              {active ? (
                <div className="character-status character-equipped" role="status">
                  <Check size={23} strokeWidth={4} aria-hidden="true" />
                  <span>{t(locale, 'companion.equipped')}</span>
                </div>
              ) : unlocked ? (
                <button type="button" className="character-status character-equip" onClick={() => {
                  celebrateRef.current(c.id);
                  onSelect(c.id);
                }} aria-label={`${t(locale, 'action.equip')} ${c.name}`}>
                  {t(locale, 'action.equip')}
                </button>
              ) : (
                <div className="character-lock">
                  <GameLockShield size={33} className="shrink-0" />
                  <span>{t(locale, c.unlockConditionKey)}</span>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
