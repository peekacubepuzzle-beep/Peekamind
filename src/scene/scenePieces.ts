import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sceneUiAsset, paintSceneUiLabel, sceneAnswerTone, type SceneUiTone } from './sceneUiSkin';
import type { PuzzleInstance } from '../core/types';
import type { SceneAction, SceneDraft } from '../core/sceneInteraction';
import type { SceneBuildContext } from './dioramaBuilder';

// All picks are bounding boxes (12 triangles), not high-poly toy meshes.
// The box follows its parent through animation. No extra visible draw calls.
const hitGeometry = new THREE.BoxGeometry(1, 1, 1);
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
hitGeometry.userData.sharedSceneResource = true;
hitMaterial.userData.sharedSceneResource = true;
hitMaterial.userData.__skipAtmo = true;

export function registerSceneTarget(ctx: SceneBuildContext, root: THREE.Object3D, action: SceneAction, pad = 0.08): THREE.Mesh {
  root.updateWorldMatrix(true, true);
  const localBox = new THREE.Box3().setFromObject(root);
  localBox.applyMatrix4(root.matrixWorld.clone().invert());
  const size = localBox.getSize(new THREE.Vector3()).addScalar(pad * 2);
  const proxy = new THREE.Mesh(hitGeometry, hitMaterial);
  proxy.position.copy(localBox.getCenter(new THREE.Vector3()));
  proxy.scale.set(Math.max(.2, size.x), Math.max(.19, size.y), Math.max(.2, size.z));
  proxy.visible = false;
  proxy.userData.sceneAction = action;
  // Billboard geometry faces the camera, unlike its parent's world-axis box.
  // Remember siblings once at build time so a tap on the visible label works
  // even when orbiting the object. No additional proxy or draw call.
  const labels: THREE.Sprite[] = [];
  root.traverse(object => {
    if (object instanceof THREE.Sprite && object.userData.sceneUiTone) labels.push(object);
  });
  if (labels.length) proxy.userData.sceneLabels = labels;
  root.add(proxy);
  ctx.interactables.push(proxy);
  return proxy;
}

/** One small reusable canvas per dynamic placard. Text never depends on a
 * solution unless that solution was legitimately submitted. */
export function addSceneLabel(
  ctx: SceneBuildContext,
  parent: THREE.Object3D,
  label: string,
  position: [number, number, number],
  width = 1.15,
  tone: SceneUiTone = 'normal',
  bubble = true,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 112;
  const g = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(...position);
  sprite.scale.set(width, width * .4375, 1);
  parent.add(sprite);
  ctx.disposables.push(texture);
  let current = '';
  let text = label;
  let currentTone = tone;
  let disposed = false;
  texture.addEventListener('dispose', () => { disposed = true; });
  const setText = (next: string, nextTone = currentTone) => {
    const key = next + '\n' + nextTone;
    if (disposed || key === current) return;
    current = key; text = next; currentTone = nextTone;
    sprite.userData.sceneUiTone = nextTone;
    paintSceneUiLabel(g, canvas, text, currentTone, bubble);
    texture.needsUpdate = true;
  };
  setText(label);
  if (document.fonts?.status === 'loading') {
    // When the display font finishes decoding, repaint once rather than
    // permanently baking a fallback font into the sprite.
    void document.fonts.ready.then(() => {
      if (!disposed) { current = ''; setText(text, currentTone); }
    });
  }
  return { sprite, setText, setTone: (next: SceneUiTone) => setText(text, next) };
}

export type SceneLabel = ReturnType<typeof addSceneLabel>;

/** A yellow check is merely a selection; red/green can only arrive through
 * the actual graded submission. Moving to a new draft clears old feedback.
 * Do not consult the answer key here (including during tutorial practice). */
export function bindChoiceLabels(ctx: SceneBuildContext, labels: ReadonlyMap<string, SceneLabel>) {
  ctx.draftUpdaters.push(draft => {
    for (const [id,label] of labels) label.setTone(sceneAnswerTone(id === draft.choice));
  });
  ctx.attemptUiUpdaters.push(sim => {
    for (const [id,label] of labels) label.setTone(sceneAnswerTone(false, id === sim.answer ? sim.correct : undefined));
  });
}

export function bindCheckLabel(ctx: SceneBuildContext, label: SceneLabel, ready: (draft: SceneDraft) => boolean) {
  ctx.draftUpdaters.push(draft => label.setTone(ready(draft) ? 'action' : 'disabled'));
  ctx.attemptUiUpdaters.push(sim => {
    label.setTone(sceneAnswerTone(false, sim.correct));
  });
}

export function cargoGeometry(shape: string | undefined, size: number): THREE.BufferGeometry {
  switch (shape) {
    case 'sphere': return new THREE.SphereGeometry(size * .5, 12, 8);
    case 'cylinder': return new THREE.CylinderGeometry(size * .43, size * .43, size, 12);
    case 'cone': return new THREE.ConeGeometry(size * .5, size, 12);
    case 'pyramid': return new THREE.ConeGeometry(size * .63, size, 4);
    default: return new THREE.BoxGeometry(size, size, size);
  }
}

/** A physical tray of choices for worlds whose missing object can be filled.
 * Choosing/lifting a piece only prepares a trial; placing it actually grades. */
export function addChoiceTray(ctx: SceneBuildContext, puzzle: PuzzleInstance, z = 2.0) {
  const palette = ['#3a9ad9', '#36b368', '#eab63b', '#8162df'];
  const n = puzzle.choices.length;
  const spacing = Math.min(1.33, 5.55 / Math.max(1,n));
  const radius = Math.min(.49, spacing * .37);
  const baseGeometry = new RoundedBoxGeometry(radius*2, .15, radius*1.65, 2, .06);
  const ringGeometry = new THREE.RingGeometry(radius + .025, radius + .10, 20);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: '#ffe270', side: THREE.DoubleSide });
  const pedestalAsset = sceneUiAsset('pedestal');
  const pedestalTexture = new THREE.Texture();
  pedestalTexture.colorSpace = THREE.SRGBColorSpace;
  const pedestalMaterial = new THREE.SpriteMaterial({ map: pedestalTexture, transparent: true, depthWrite: false, toneMapped: false, visible: false });
  let pedestalDisposed = false;
  pedestalTexture.addEventListener('dispose', () => { pedestalDisposed = true; });
  ctx.disposables.push(pedestalTexture);
  const showPedestal = (image: HTMLImageElement | null) => {
    if (image && !pedestalDisposed) { pedestalTexture.image = image; pedestalTexture.needsUpdate = true; pedestalMaterial.visible = true; }
  };
  if (pedestalAsset.image) showPedestal(pedestalAsset.image);
  else void pedestalAsset.pending.then(showPedestal);

  const selected: { id: string; material: THREE.MeshStandardMaterial; piece: THREE.Mesh; ring: THREE.Mesh; caption: ReturnType<typeof addSceneLabel> }[] = [];
  puzzle.choices.forEach((choice, i) => {
    const holder = new THREE.Group();
    holder.position.set((i - (n - 1) / 2) * spacing, 0, z);
    ctx.group.add(holder);
    const color = choice.color ?? palette[i % 4];
    const base = new THREE.Mesh(baseGeometry, new THREE.MeshStandardMaterial({ color: '#564676', roughness: .5 }));
    base.position.y = .07;
    holder.add(base);
    // Artwork is applied to the front of the physical stand, so the 3D
    // cargo itself remains a tangible object rather than a flat button.
    const pedestal = new THREE.Sprite(pedestalMaterial);
    pedestal.position.set(0,.14,.27); pedestal.scale.set(radius*2.15,radius*1.05,1);
    holder.add(pedestal);
    const material = new THREE.MeshStandardMaterial({ color, roughness: .58, emissive: '#ffcb48', emissiveIntensity: 0 });
    const piece = new THREE.Mesh(cargoGeometry(choice.shape, .54), material);
    piece.position.y = .43;
    holder.add(piece);
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .15; ring.visible = false;
    holder.add(ring);
    const label = puzzle.mode === 'little_detective'
      ? String.fromCharCode(65 + i)
      : puzzle.mode === 'shape_mystery' && puzzle.payload.shapeTask === 'symmetry' ? (choice.id === 'sym' ? choice.label.split(',')[0] : choice.label.split(' ')[0])
      : puzzle.mode === 'puzzle_train' && choice.value === undefined && choice.shape ? choice.label.split(' · ')[0] : choice.value !== undefined ? String(choice.value) : choice.label;
    const caption = addSceneLabel(ctx, holder, label, [0, 1.03, 0], Math.min(spacing * .94, 1.22));
    registerSceneTarget(ctx, holder, { type: 'pick_choice', id: choice.id });
    selected.push({ id: choice.id, material, piece, ring, caption });
  });
  const lookup = new Map(selected.map(item => [item.id, item]));
  let last: string | null = null;
  ctx.draftUpdaters.push(draft => {
    if (draft.choice === last) return;
    const old = last ? lookup.get(last) : undefined;
    if (old) { old.piece.position.y = .43; old.ring.visible = false; old.material.emissiveIntensity = 0; }
    const next = draft.choice ? lookup.get(draft.choice) : undefined;
    if (next) { next.piece.position.y = .57; next.ring.visible = true; next.material.emissiveIntensity = .35; }
    last = draft.choice;
  });
  bindChoiceLabels(ctx, new Map(selected.map(item => [item.id, item.caption])));
}

// Convenience wrapper for a distinct, clearly labeled confirm / tool tile.
export function addActionTile(ctx: SceneBuildContext, action: SceneAction, caption: string, x: number, z: number, color = '#6e52b6', ready?: (draft: SceneDraft) => boolean, tone?: SceneUiTone, width = 1.42) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  const tile = new THREE.Mesh(new RoundedBoxGeometry(1.08, .16, .78, 3, .075), new THREE.MeshStandardMaterial({ color, roughness: .45 }));
  tile.position.y = .09;
  root.add(tile);
  const submit = action.type === 'commit_choice' || action.type === 'submit_coins' || action.type === 'submit_route';
  const label = addSceneLabel(ctx, root, caption, [0, .49, 0], width, tone ?? (submit ? 'disabled' : 'info'), false);
  if (submit) bindCheckLabel(ctx, label, ready ?? (draft => Boolean(draft.choice)));
  ctx.group.add(root);
  registerSceneTarget(ctx, root, action);
  return { root, tile, label };
}

/** One ray/box intersection per registered target, nearest hit kept in one
 * pass. No array of triangle intersections or sorting, no per-frame picking. */
export class SceneTargetPicker {
  private inverse = new THREE.Matrix4();
  private localRay = new THREE.Ray();
  private hit = new THREE.Vector3();
  private spriteHits: THREE.Intersection[] = [];
  private bounds = new THREE.Box3(new THREE.Vector3(-.5, -.5, -.5), new THREE.Vector3(.5, .5, .5));

  pick(ray: THREE.Ray, targets: readonly THREE.Object3D[], accept?: (action: SceneAction) => boolean, view?: THREE.Raycaster): SceneAction | null {
    // First resolve the visible billboard face precisely, since its 3D
    // proxy is intentionally a coarse box. Multiple projected labels resolve
    // to the nearest label, not whichever was created last.
    if (view?.camera) {
      let labelAction: SceneAction | null = null;
      let labelDistance = Infinity;
      for (const target of targets) {
        const action = target.userData.sceneAction as SceneAction | undefined;
        if (!action || (accept && !accept(action))) continue;
        const labels = target.userData.sceneLabels as THREE.Sprite[] | undefined;
        for (const label of labels ?? []) {
          if (!label.visible) continue;
          this.spriteHits.length = 0;
          label.raycast(view, this.spriteHits);
          for (const hit of this.spriteHits) {
            if (hit.distance < labelDistance) { labelDistance = hit.distance; labelAction = action; }
          }
        }
      }
      this.spriteHits.length = 0;
      if (labelAction) return labelAction;
    }
    let nearest: SceneAction | null = null;
    let distance = Infinity;
    for (const target of targets) {
      const action = target.userData.sceneAction as SceneAction | undefined;
      if (!action || (accept && !accept(action))) continue;
      this.inverse.copy(target.matrixWorld).invert();
      this.localRay.copy(ray).applyMatrix4(this.inverse);
      if (!this.localRay.intersectBox(this.bounds, this.hit)) continue;
      this.hit.applyMatrix4(target.matrixWorld);
      const squared = ray.origin.distanceToSquared(this.hit);
      if (squared < distance) { nearest = action; distance = squared; }
    }
    return nearest;
  }
}
