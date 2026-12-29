import { QUESTION_BANK } from '../src/puzzles/questionBank';
import { fromRecipe } from '../src/puzzles/recipes';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SceneTutorialOverlay } from '../src/components/SceneTutorialOverlay';
import { SCENE_UI_ASSETS } from '../src/scene/sceneUiSkin';
import { applyTutorialAction, createSceneTutorial, matchesTutorialFocus } from '../src/core/sceneTutorial';
import * as THREE from 'three';
import { WORLDS } from '../src/core/catalog';
import { PuzzleLifeStore } from '../src/core/puzzleLives';
import { applySceneAction, canDrop, coinTotal, createSceneDraft, routeCost, routeReady, type SceneAction, type SceneDraft } from '../src/core/sceneInteraction';
import type { LocaleCode, PuzzleInstance } from '../src/core/types';
import { evaluateAnswer, generateDailyPuzzle, generateMixedChallenge, generatePuzzle, submitPuzzleAttempt } from '../src/puzzles';
import { AdaptiveDpr, FramePacer } from '../src/scene/frameBudget';
import { ScenePointerGesture } from '../src/scene/pointerGesture';
import { SceneTargetPicker } from '../src/scene/scenePieces';

let scenarios = 0;
const locales: LocaleCode[] = ['en-US', 'id-ID'];

function commitAction(puzzle: PuzzleInstance): SceneAction {
  switch (puzzle.mode) {
    case 'number_tower': return { type: 'tower', index: puzzle.payload.missingIndices![0] };
    case 'balance_master': {
      const left = puzzle.payload.leftItems!.findIndex(i => i.hidden);
      return left >= 0 ? { type: 'weight', side: 'left', index: left } :
        { type: 'weight', side: 'right', index: puzzle.payload.rightItems!.findIndex(i => i.hidden) };
    }
    case 'puzzle_train': return { type: 'car', index: puzzle.payload.trainCars!.findIndex(c => c.isMissing) };
    default: return { type: 'commit_choice' };
  }
}

function verify(puzzle: PuzzleInstance, locale: LocaleCode) {
  const life = new PuzzleLifeStore(() => undefined);
  let draft = createSceneDraft(puzzle);
  // A fresh tutorial is created even when revisiting exactly the same ID.
  let tutorial = createSceneTutorial(puzzle, locale);
  assert.equal(tutorial.index, 0);
  assert.equal(tutorial.steps.length, 2);
  assert.notEqual(tutorial, createSceneTutorial(puzzle, locale));
  for (const step of tutorial.steps) {
    if (step.focus.kind === 'target') {
      const action = step.focus.action;
      assert.ok(!['pick_choice', 'submit_choice', 'commit_choice', 'evidence', 'add_coin', 'place_villager', 'submit_route'].includes(action.type));
      if (action.type === 'tower') assert.ok(!puzzle.payload.missingIndices?.includes(action.index));
      if (action.type === 'weight') assert.ok(!(action.side === 'left' ? puzzle.payload.leftItems : puzzle.payload.rightItems)![action.index].hidden);
      if (action.type === 'car') assert.ok(!puzzle.payload.trainCars![action.index].isMissing);
      if (action.type === 'route_node') assert.equal(action.id, puzzle.payload.routeStart);
    }
  }
  let practiceDraft = createSceneDraft(puzzle);
  const practice = (action: SceneAction) => {
    const next = applyTutorialAction(puzzle, practiceDraft, tutorial, action, locale);
    assert.ok(!('submit' in next), 'No practice action reaches the grading gate');
    practiceDraft = next.draft;
    tutorial = next.tutorial;
    assert.equal(life.get(puzzle.id).lives, 3);
    assert.equal(life.get(puzzle.id).wrongAttempts, 0);
  };
  const step = (action: SceneAction, expected?: string) => {
    practice(action);
    const next = applySceneAction(puzzle, draft, action, locale);
    assert.equal(next.submit, expected, `${puzzle.id}: ${JSON.stringify(action)}`);
    draft = next.draft;
    assert.equal(life.get(puzzle.id).lives, 3, 'Exploration never evaluates a puzzle');
    return next.submit;
  };
  const p = puzzle.payload;
  const answer = puzzle.correctAnswer;
  let submission: string | undefined;
  switch (puzzle.mode) {
    case 'logic_village':
      step({ type: 'reset_village' });
      for (const [index, id] of answer.split(',').entries()) {
        step({ type: 'select_villager', id });
        submission = step({ type: 'place_villager', index }, index === draft.villageOrder.length - 1 ? answer : undefined);
      }
      break;
    case 'happy_market': {
      p.marketItems!.forEach((_, index) => step({ type: 'market_item', index }));
      const coins = [...p.coinDenoms!].sort((a, b) => b - a);
      step({ type: 'add_coin', value: coins[0] });
      step({ type: 'undo_coin' });
      assert.equal(coinTotal(draft), 0);
      step({ type: 'add_coin', value: coins[1] });
      step({ type: 'reset_coins' });
      assert.equal(coinTotal(draft), 0);
      let remainder = Number(answer);
      for (const value of coins) while (remainder >= value) {
        step({ type: 'add_coin', value }); remainder -= value;
      }
      assert.equal(remainder, 0);
      assert.equal(coinTotal(draft), Number(answer));
      assert.equal(coinTotal(draft), draft.coins.reduce((a, b) => a + b, 0));
      submission = step({ type: 'submit_coins' }, answer);
      break;
    }
    case 'smart_delivery':
      // All displayed option costs must equal the actual traversable 3D edges.
      for (const c of puzzle.choices) assert.equal(routeCost(puzzle, c.id.split('-')), c.value, puzzle.id);
      assert.equal(Math.min(...puzzle.choices.map(c => Number(c.value))), p.optimalCost);
      step({ type: 'route_node', id: 'E' }); // no direct depot->tower edge
      assert.equal(draft.route.length, 1);
      step({ type: 'submit_route' });
      assert.equal(routeReady(puzzle, draft), false);
      for (const node of answer.split('-').slice(1)) step({ type: 'route_node', id: node });
      assert.equal(routeReady(puzzle, draft), true);
      assert.equal(routeCost(puzzle, draft.route), p.optimalCost);
      submission = step({ type: 'submit_route' }, answer);
      break;
    default: {
      if (puzzle.mode === 'number_tower') p.towers!.forEach((_, index) => { if (!p.missingIndices!.includes(index)) step({ type: 'tower', index }); });
      if (puzzle.mode === 'balance_master') {
        p.leftItems!.forEach((v, index) => { if (!v.hidden) step({ type: 'weight', side: 'left', index }); });
        p.rightItems!.forEach((v, index) => { if (!v.hidden) step({ type: 'weight', side: 'right', index }); });
      }
      if (puzzle.mode === 'puzzle_train') p.trainCars!.forEach((v, index) => { if (!v.isMissing) step({ type: 'car', index }); });
      if (puzzle.mode === 'cube_factory') {
        for (const sample of p.factoryExamples!) {
          step({ type: 'factory_example' });
          assert.equal(p.factoryExamples![draft.factoryExample], sample);
          assert.ok(draft.message.includes(`${sample.input} → ${sample.output}`));
        }
        step({ type: 'factory_test' });
        assert.equal(draft.factoryExample, -1);
        assert.ok(draft.message.endsWith('?'));
      }
      if (puzzle.mode === 'word_garden') step({ type: 'word_context' });
      if (puzzle.mode === 'little_detective') {
        p.detectiveEvidence!.forEach(e => step({ type: 'evidence', id: e.id }));
        assert.equal(draft.evidenceSeen.length, p.detectiveEvidence!.length);
      }
      if (puzzle.mode === 'shape_mystery') {
        p.shapeBlocks!.forEach((_, index) => step({ type: 'shape_block', index }));
        assert.equal(draft.markedBlocks.length, p.shapeBlocks!.length);
        step({ type: 'shape_block', index: 0 });
        assert.equal(draft.markedBlocks.length, p.shapeBlocks!.length - 1);
        step({ type: 'shape_turn' }); assert.equal(draft.shapeTurns, 1);
        if (p.shapeTask === 'symmetry') { step({ type: 'shape_plane' }); assert.equal(draft.shapePlane, true); }
      }
      step(commitAction(puzzle)); // no selected option => no attempt
      const valid = puzzle.choices.find(c => c.id === answer)!;
      const source: SceneAction = { type: 'pick_choice', id: valid.id };
      step(source);
      assert.equal(draft.choice, valid.id);
      assert.ok(canDrop(puzzle, source, commitAction(puzzle)));
      submission = step(commitAction(puzzle), answer);
      break;
    }
  }
  assert.equal(submission, answer);
  assert.equal(practiceDraft.message, locale === 'id-ID' ? 'Ini hanya latihan. Pilihan belum dinilai.' : 'Practice only. Your choice has not been graded.');
  for (const choice of puzzle.choices) practice({ type: 'submit_choice', id: choice.id });
  if (puzzle.interaction === 'coin_sum') {
    practice({ type: 'reset_coins' }); practice({ type: 'submit_coins' });
  }
  assert.equal(createSceneTutorial(puzzle, locale).index, 0);
  assert.deepEqual(createSceneDraft(puzzle), createSceneDraft(puzzle), 'Fresh practice and play start from the same empty draft');
  assert.ok(evaluateAnswer(puzzle, submission!, locale).correct);
  const correct = submitPuzzleAttempt(puzzle, submission!, locale, life);
  assert.equal(correct.status, 'evaluated');
  if (correct.status === 'evaluated') assert.equal(correct.life.lives, 3);

  // Every wrong simulation still uses the shared gate; no answer after zero.
  let wrong = puzzle.interaction === 'coin_sum' ? String(Number(answer) + 1)
    : puzzle.interaction === 'village_assign' ? '__invalid_order__'
    : puzzle.choices.find(c => !evaluateAnswer(puzzle, c.id, locale).correct)?.id;
  assert.ok(wrong, puzzle.id);
  for (let i = 0; i < 3; i++) {
    const result = submitPuzzleAttempt(puzzle, wrong!, locale, life);
    assert.equal(result.status, 'evaluated');
    if (result.status === 'evaluated') assert.equal(result.life.lives, 2 - i);
  }
  assert.equal(submitPuzzleAttempt(puzzle, answer, locale, life).status, 'blocked');
  scenarios++;
}

for (const locale of locales) {
  for (const world of WORLDS) {
    for (const group of QUESTION_BANK[world.id]) {
      for (const code of group.codes) verify(fromRecipe(world.id, code, locale), locale);
    }
    for (let level = 1; level <= 30; level++) verify(generatePuzzle(world.id, level, locale), locale);
    for (let seed = 0; seed < 100; seed++) verify(generatePuzzle(world.id, 100 + seed, locale, 6200 + seed), locale);
  }
  for (let day = 1; day <= 31; day++) verify(generateDailyPuzzle(locale, `2026-12-${String(day).padStart(2, '0')}`), locale);
  generateMixedChallenge(locale, 2026).forEach(p => verify(p, locale));
}

// Pointer logic: quick tap, deliberate move, two-finger pinch and cancel.
const gesture = new ScenePointerGesture<string>();
gesture.down(1, 200, 300, 'touch', 'cube'); gesture.move(1, 204, 303);
assert.deepEqual(gesture.up(1, 204, 303), { kind: 'tap', target: 'cube' });
gesture.down(1, 200, 300, 'touch', 'cube'); gesture.move(1, 280, 300);
assert.deepEqual(gesture.up(1, 200, 300), { kind: 'drag', target: 'cube' });
gesture.down(1, 200, 300, 'touch', 'cube'); gesture.down(2, 220, 320, 'touch', 'cube');
assert.equal(gesture.up(1, 200, 300), null);
assert.equal(gesture.up(2, 220, 320), null);
gesture.down(1, 200, 300, 'touch', 'cube'); gesture.cancel();
assert.equal(gesture.up(1, 200, 300), null);
gesture.down(1, 200, 300, 'touch', null);
assert.equal(gesture.up(1, 200, 300), null);

// Real Three.js math: nearest target wins even if targets are supplied in any
// order; a drag can raycast only valid drop slots without sorting intersections.
const picker = new SceneTargetPicker();
const near = new THREE.Object3D(), far = new THREE.Object3D();
near.position.z = 2; far.position.z = 0;
near.userData.sceneAction = { type: 'pick_choice', id: 'a' };
far.userData.sceneAction = { type: 'commit_choice' };
near.updateMatrixWorld(); far.updateMatrixWorld();
const ray = new THREE.Ray(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1));
assert.deepEqual(picker.pick(ray, [far, near]), near.userData.sceneAction);
assert.deepEqual(picker.pick(ray, [near, far], a => a.type === 'commit_choice'), far.userData.sceneAction);
assert.equal(picker.pick(new THREE.Ray(new THREE.Vector3(3, 0, 5), new THREE.Vector3(0, 0, -1)), [near, far]), null);

// Frame rate remains phase-correct on both 60 and 120 Hz screens.
for (const hz of [60, 120]) for (const fps of [12, 30, 45, 60]) {
  const pacer = new FramePacer();
  let frames = 0;
  for (let i = 0; i < hz * 10; i++) if (pacer.shouldDraw(i * 1000 / hz, fps)) frames++;
  assert.ok(Math.abs(frames - fps * 10) <= 1, `${fps} FPS on ${hz} Hz produced ${frames / 10}`);
}
const governor = new AdaptiveDpr(1, 120);
let dpr = 1;
for (let i = 0; i < 360; i++) dpr = governor.sample(55, 30, dpr);
assert.ok(dpr < 1 && dpr >= .7, 'Slow mobile GPU falls back to bounded resolution');
for (let i = 0; i < 1200; i++) dpr = governor.sample(33.3, 30, dpr);
assert.ok(dpr > .85 && dpr <= 1, 'Resolution recovers after stable frame windows');
const normalCadence = new AdaptiveDpr(1, 120);
let cadenceDpr = 1;
for (let i = 0; i < 480; i++) cadenceDpr = normalCadence.sample(i % 3 === 0 ? 33.33 : 16.67, 45, cadenceDpr);
assert.equal(cadenceDpr, 1, 'Normal 45 FPS cadence must not degrade quality');

// Build the real Three.js scenes in Node using no-op Canvas drawing. This
// checks object registration, transforms, simulation, and resource lifecycle;
// it deliberately does not pretend to measure GPU rendering or phone heat.
for (const path of Object.values(SCENE_UI_ASSETS)) {
  assert.ok(existsSync(new URL('../public/' + path.replace(/^\.\//, ''), import.meta.url)), path);
}
const noop = () => {};
const ctx = new Proxy({}, { get: (target, key) => key === 'createLinearGradient' || key === 'createRadialGradient'
  ? () => ({ addColorStop: noop }) : Reflect.get(target, key) ?? noop, set: (target, key, value) => Reflect.set(target, key, value) });
Object.defineProperty(globalThis, 'document', { configurable: true, value: {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
} });
const { buildPuzzleDiorama } = await import('../src/scene/dioramaBuilder');
const { disposeSceneBuild } = await import('../src/scene/sceneResources');
type Build = ReturnType<typeof buildPuzzleDiorama>;
let previous: Build | undefined;
let scenes = 0;
let retiredLabels = 0;
let peakTargets = 0;
for (const locale of locales) for (const world of WORLDS) for (const level of [1, 12, 30]) {
  const puzzle = generatePuzzle(world.id, level, locale);
  const build = buildPuzzleDiorama(puzzle, 'piko', 'none', false, 1, locale);
  if (previous) {
    const old = previous;
    for (const resource of old.disposables) if (resource instanceof THREE.Texture) resource.addEventListener('dispose', () => retiredLabels++);
    disposeSceneBuild(old, build);
    assert.equal(old.group.children.length, 0);
    assert.equal(old.interactables.length, 0);
    assert.equal(old.draftUpdaters.length, 0);
    assert.equal(old.attemptUiUpdaters.length, 0);
  }
  previous = build;
  let draft: SceneDraft = createSceneDraft(puzzle);
  const update = (action: SceneAction) => {
    draft = applySceneAction(puzzle, draft, action, locale).draft;
    for (const apply of build.draftUpdaters) apply(draft);
  };
  for (const apply of build.draftUpdaters) apply(draft);
  build.group.updateMatrixWorld(true);
  assert.ok(build.interactables.length >= 3, puzzle.id);
  assert.ok(build.interactables.length <= 40, 'Touch targets must remain bounded');
  peakTargets = Math.max(peakTargets, build.interactables.length);
  for (const hit of build.interactables) {
    const action = hit.userData.sceneAction as SceneAction;
    assert.ok(action.type);
    const center = hit.getWorldPosition(new THREE.Vector3());
    // An actual projected ray hitting the center of each registered proxy.
    const targetRay = new THREE.Ray(center.clone().add(new THREE.Vector3(0, 3, 8)), new THREE.Vector3(0, -3, -8).normalize());
    assert.deepEqual(picker.pick(targetRay, build.interactables, a => a === action), action, puzzle.id);
  }
  // The actual camera-facing bubble must remain touchable when orbiting.
  // This uses Three's sprite raycast, not the mock canvas or box dimensions.
  const orbitCamera = new THREE.PerspectiveCamera(40, .46, .1, 100);
  orbitCamera.position.set(6,5,12); orbitCamera.lookAt(0,0,0);
  orbitCamera.updateMatrixWorld(true);
  const orbitRay = new THREE.Raycaster();
  for (const hit of build.interactables) {
    for (const label of (hit.userData.sceneLabels ?? []) as THREE.Sprite[]) {
      const point = label.getWorldPosition(new THREE.Vector3()).project(orbitCamera);
      orbitRay.setFromCamera(new THREE.Vector2(point.x, point.y), orbitCamera);
      const action = hit.userData.sceneAction as SceneAction;
      assert.deepEqual(picker.pick(orbitRay.ray, build.interactables, a => a === action, orbitRay), action, puzzle.id);
    }
  }
  // Each world exposes a real grading action and its distinct exploration targets.
  const actions = build.interactables.map(o => o.userData.sceneAction as SceneAction);
  const has = (type: SceneAction['type']) => actions.some(a => a.type === type);
  let tutorial = createSceneTutorial(puzzle, locale);
  let practiced = createSceneDraft(puzzle);
  for (const tutorialStep of tutorial.steps) {
    const matches = actions.filter(action => matchesTutorialFocus(tutorialStep.focus, action));
    assert.ok(matches.length > 0, `Missing tutorial target: ${puzzle.id}`);
    const result = applyTutorialAction(puzzle, practiced, tutorial, matches[0], locale);
    practiced = result.draft;
    tutorial = result.tutorial;
    for (const apply of build.draftUpdaters) apply(practiced);
  }
  assert.equal(tutorial.index, tutorial.steps.length);
  const tones = () => {
    const values: string[] = [];
    build.group.traverse(o => {
      if (o instanceof THREE.Sprite && o.visible && o.userData.sceneUiTone) values.push(o.userData.sceneUiTone);
    });
    return values;
  };
  assert.ok(!tones().some(tone => tone === 'correct' || tone === 'wrong'), 'Tutorial can only show neutral/draft UI');

  for (const apply of build.draftUpdaters) apply(createSceneDraft(puzzle));
  const html = renderToStaticMarkup(createElement(SceneTutorialOverlay, { puzzle, locale, tutorial, message: '', onStart: noop, onBack: noop }));
  assert.ok(html.includes('game-hud-bar') && html.includes('game-btn-green'));
  assert.ok(html.includes(locale === 'id-ID' ? 'Mulai main' : 'Start playing'));
  assert.ok(!html.includes('game-hint-answer-result'));
  switch (world.id) {
    case 'logic_village': assert.ok(has('select_villager') && has('place_villager')); break;
    case 'happy_market': assert.ok(has('market_item') && has('add_coin') && has('submit_coins')); break;
    case 'smart_delivery': assert.ok(has('route_edge') && has('route_node') && has('submit_route')); break;
    default:
      assert.ok(has('pick_choice'));
      assert.ok(actions.some(a => JSON.stringify(a) === JSON.stringify(commitAction(puzzle))));
  }
  // Actual wrong/correct callbacks alter only graded UI. Drafting a new
  // answer clears any old result, irrespective of the puzzle's answer key.
  const choiceLabels = build.interactables.filter(o => o.userData.sceneAction.type === 'pick_choice');
  if (choiceLabels.length) {
    const first = choiceLabels[0].userData.sceneAction as Extract<SceneAction, { type: 'pick_choice' | 'submit_choice' }>;
    const label = (choiceLabels[0].userData.sceneLabels as THREE.Sprite[])[0];
    assert.equal(label.userData.sceneUiTone, 'normal');
    update(first);
    assert.equal(label.userData.sceneUiTone, 'selected');
    build.onSimulate?.({ seq: 10, answer: first.id, label: first.id, correct: false });
    assert.equal(label.userData.sceneUiTone, 'wrong');
    assert.ok(choiceLabels.slice(1).every(o => o.userData.sceneLabels[0].userData.sceneUiTone === 'normal'));
    update(first);
    assert.equal(label.userData.sceneUiTone, 'selected');
    build.onSimulate?.({ seq: 11, answer: first.id, label: first.id, correct: true });
    assert.equal(label.userData.sceneUiTone, 'correct');
    // Simulate fresh draft before continuing the existing animation tests.
    for (const apply of build.draftUpdaters) apply(createSceneDraft(puzzle));
    assert.equal(label.userData.sceneUiTone, 'normal');
    draft = createSceneDraft(puzzle);
  }
  // Apply a sample exploration to real scene state, then exercise the existing
  // correct/wrong animation without throwing or producing NaN transforms.
  actions.slice(0, 3).forEach(update);
  for (const correct of [false, true]) {
    const answer = puzzle.correctAnswer;
    build.onSimulate?.({ seq: correct ? 2 : 1, correct, answer, label: answer });
    for (let frame = 0; frame < 60; frame++) for (const fn of build.updaters) fn(1 / 30, frame / 30, correct);
    build.group.updateMatrixWorld(true);
    build.group.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `Invalid transform: ${puzzle.id}`));
  }
  scenes++;
}
if (previous) disposeSceneBuild(previous);

// Validate every themed 3D arena's performance budget & zero-leak lifecycle
const { getArenaTextureCacheSize } = await import('../src/scene/arenas/arenaResources');
assert.equal(getArenaTextureCacheSize(), 0, 'No arena textures should remain after Classic disposal');

const csSample = generatePuzzle('number_tower', 1, 'en-US');
const arenaChecks: Array<{ id: 'cloudspire' | 'amphitheater' | 'meadow' | 'village' | 'harbor' | 'clockwork' | 'garden' | 'courtyard' | 'canyon' | 'prism'; rootName: string }> = [
  { id: 'cloudspire', rootName: 'CloudspireCitadelArena' },
  { id: 'amphitheater', rootName: 'CascadeAmphitheaterArena' },
  { id: 'meadow', rootName: 'MeadowRailwayArena' },
  { id: 'village', rootName: 'VillageSquareArena' },
  { id: 'harbor', rootName: 'HarborPierArena' },
  { id: 'clockwork', rootName: 'ClockworkDeckArena' },
  { id: 'garden', rootName: 'WisteriaGardenArena' },
  { id: 'courtyard', rootName: 'MysteryCourtyardArena' },
  { id: 'canyon', rootName: 'CanyonMesaArena' },
  { id: 'prism', rootName: 'PrismStarArena' },
];
const arenaReports: string[] = [];
for (const { id, rootName } of arenaChecks) {
  const b1 = buildPuzzleDiorama(csSample, 'piko', 'none', false, 4, 'en-US', id);
  const arenaRoot = b1.group.getObjectByName(rootName);
  assert.ok(arenaRoot, `${rootName} root missing`);
  let drawables = 0;
  arenaRoot.traverse(o => {
    if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh || o instanceof THREE.Sprite) drawables++;
  });
  assert.ok(drawables <= 45, `${id} draw calls regressed: ${drawables}`);
  const cachedAfterFirst = getArenaTextureCacheSize();
  assert.ok(cachedAfterFirst > 0, `${id} textures should be cached while active`);

  // Swapping to another level in the SAME arena must reuse cached textures (0 growth)
  const b2 = buildPuzzleDiorama(generatePuzzle('balance_master', 2, 'id-ID'), 'piko', 'none', false, 4, 'id-ID', id);
  disposeSceneBuild(b1, b2);
  assert.equal(getArenaTextureCacheSize(), cachedAfterFirst, `${id} texture cache must not grow across level swaps`);

  // Ambient updater runs safely under both active & paused (reducedMotion/quiet) states
  b2.isAmbientPaused = () => true;
  for (const fn of b2.updaters) fn(1 / 30, 1.5, false);
  b2.isAmbientPaused = () => false;
  for (const fn of b2.updaters) fn(1 / 30, 2.0, false);

  // Switching back to Classic MUST release every single cached texture immediately
  const backClassic = buildPuzzleDiorama(csSample, 'piko', 'none', false, 4, 'en-US', 'classic');
  disposeSceneBuild(b2, backClassic);
  assert.equal(getArenaTextureCacheSize(), 0, `Switching away from ${id} must dispose all its cached textures`);
  disposeSceneBuild(backClassic);
  arenaReports.push(`${id}=${drawables} drawables/${cachedAfterFirst} tex->0`);
}

// Validate all 20 (4 seasons × 5 times of day) sky & lighting mood combinations
const { ALL_SEASONS, ALL_TIMES_OF_DAY, computeSeasonMoodLook, nextSeasonMoodFromBag, resetMoodBag } = await import('../src/scene/seasonMood');
let moodCount = 0;
for (const season of ALL_SEASONS) {
  for (const timeOfDay of ALL_TIMES_OF_DAY) {
    const look = computeSeasonMoodLook({ season, timeOfDay });
    assert.equal(look, computeSeasonMoodLook({ season, timeOfDay }), `Mood look must be cached for ${season}:${timeOfDay}`);
    assert.ok(Number.isFinite(look.sunIntensity) && look.sunIntensity > 0, `Invalid sunIntensity for ${season}:${timeOfDay}`);
    assert.ok(Number.isFinite(look.hemiIntensity) && look.hemiIntensity > 0, `Invalid hemiIntensity for ${season}:${timeOfDay}`);
    assert.ok(Number.isFinite(look.envIntensity) && look.envIntensity > 0, `Invalid envIntensity for ${season}:${timeOfDay}`);
    assert.ok(look.zenithColor.r >= 0 && look.horizonColor.g >= 0 && look.lowerSkyColor.b >= 0, `Invalid sky colors for ${season}:${timeOfDay}`);
    assert.ok(look.aerialScale <= 0.3, `Near-island aerialScale should stay clean/fog-free for ${season}:${timeOfDay}`);
    moodCount++;
  }
}
assert.equal(moodCount, 20, 'Expected 4x5=20 season/time moods');

// Verify fair shuffle-bag rotation: every 20-pick cycle covers ALL 20 unique combos with zero back-to-back repeats
resetMoodBag(false);
let detSeed = 1337;
const detRng = () => {
  detSeed = (detSeed * 1664525 + 1013904223) >>> 0;
  return detSeed / 4294967296;
};
let prevMood = nextSeasonMoodFromBag(undefined, detRng, false);
let bothDiffCount = 0;
for (let cycle = 0; cycle < 5; cycle++) {
  const seen = new Set<string>(cycle === 0 ? [`${prevMood.season}:${prevMood.timeOfDay}`] : []);
  const remaining = cycle === 0 ? 19 : 20;
  for (let i = 0; i < remaining; i++) {
    const nextMood = nextSeasonMoodFromBag(prevMood, detRng, false);
    const key = `${nextMood.season}:${nextMood.timeOfDay}`;
    assert.ok(!seen.has(key), `Shuffle bag repeated ${key} inside cycle ${cycle}`);
    assert.ok(!(nextMood.season === prevMood.season && nextMood.timeOfDay === prevMood.timeOfDay), 'Mood pair repeated consecutively');
    if (nextMood.season !== prevMood.season && nextMood.timeOfDay !== prevMood.timeOfDay) {
      bothDiffCount++;
    }
    seen.add(key);
    prevMood = nextMood;
  }
  assert.equal(seen.size, 20, `Cycle ${cycle} must cover all 20 unique moods`);
}
assert.ok(bothDiffCount >= 90, `Expected high season+time variety across 99 transitions, got ${bothDiffCount}/99`);

assert.ok(retiredLabels > 0);
console.log(`3D interaction validation passed: ${scenarios} puzzle scenarios, ${scenes} actual Three.js scene builds, ${peakTargets} max touch targets, ${retiredLabels} retired label textures disposed, ${arenaReports.join(', ')}, ${moodCount} season/time moods (${bothDiffCount}/99 both-axis varied), gestures, synchronized drafts, route costs, life gates and animations.`);
