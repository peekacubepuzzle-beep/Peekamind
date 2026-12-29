import * as THREE from 'three';
import type { SceneBuildContext } from './dioramaBuilder';
import { retainActiveLabelTextures } from './textures';
import { retainActivePbrTextures } from './pbrMaterials';
import { retainActiveDigitGeometries } from './proceduralAssets';
import { retainActiveArenaTextures } from './arenas/arenaResources';

interface Resources {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
}

function collect(root?: THREE.Object3D): Resources {
  const result: Resources = { geometries: new Set(), materials: new Set(), textures: new Set() };
  root?.traverse(object => {
    const mesh = object as THREE.Mesh;
    // Sprites have one Three.js-owned shared geometry.
    if (mesh.geometry && !(object instanceof THREE.Sprite)) result.geometries.add(mesh.geometry);
    if (!mesh.material) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (result.materials.has(material)) continue;
      result.materials.add(material);
      // Only textures actually referenced by a material, not atmosphere RTs.
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) result.textures.add(value);
    }
  });
  return result;
}

/** Release retired worlds immediately. Shared mascot/proxy geometry survives;
 * cached texture and digit geometry entries survive only while used in a
 * current scene. Runtime labels stay constant in size even after many taps. */
export function disposeSceneBuild(previous: SceneBuildContext, next?: SceneBuildContext): void {
  const old = collect(previous.group);
  const keep = collect(next?.group);
  for (const geometry of old.geometries) {
    if (!keep.geometries.has(geometry) && !geometry.userData.sharedSceneResource) geometry.dispose();
  }
  for (const material of old.materials) {
    if (!keep.materials.has(material) && !material.userData.sharedSceneResource) material.dispose();
  }
  for (const resource of previous.disposables) {
    if (resource instanceof THREE.Texture && !keep.textures.has(resource)) resource.dispose();
  }
  retainActiveLabelTextures(keep.textures);
  retainActivePbrTextures(keep.textures);
  retainActiveArenaTextures(keep.textures);
  retainActiveDigitGeometries(keep.geometries);
  previous.group.clear();
  previous.interactables.length = 0;
  previous.companions.length = 0;
  previous.companionActivity = undefined;
  previous.updaters.length = 0;
  previous.draftUpdaters.length = 0;
  previous.attemptUiUpdaters.length = 0;
  previous.disposables.length = 0;
}
