import { applySceneAction, type SceneAction, type SceneDraft } from './sceneInteraction';
import type { LocaleCode, PuzzleInstance } from './types';

export type TutorialFocus =
  | { kind: 'target'; action: SceneAction }
  | { kind: 'group'; actions: readonly SceneAction['type'][] };

export interface TutorialStep {
  text: string;
  focus: TutorialFocus;
}
export interface SceneTutorialSession {
  puzzleId: string;
  steps: readonly TutorialStep[];
  index: number;
}

const target = (action: SceneAction): TutorialFocus => ({ kind: 'target', action });
const group = (...actions: SceneAction['type'][]): TutorialFocus => ({ kind: 'group', actions });

/** Every visit creates a fresh practice session. Only public controls, or
 * the entire group of options, may be highlighted -- never an answer. */
export function createSceneTutorial(puzzle: PuzzleInstance, locale: LocaleCode): SceneTutorialSession {
  const id = locale === 'id-ID';
  const p = puzzle.payload;
  const step = (focus: TutorialFocus, indonesia: string, english: string): TutorialStep =>
    ({ focus, text: id ? indonesia : english });
  const pick = puzzle.interaction === 'slot_fill'
    ? step(group('pick_choice'), 'Sentuh pilihan mana saja untuk latihan. Kamu juga bisa menyeretnya ke tempat isian.', 'Tap any option to practice. You can also drag it to the empty slot.')
    : step(group('pick_choice'), 'Sentuh pilihan mana saja untuk berlatih memilih.', 'Tap any option to practice selecting.');
  let steps: TutorialStep[];
  switch (puzzle.mode) {
    case 'number_tower':
      steps = [step(target({ type: 'tower', index: p.towers!.findIndex((_, i) => !p.missingIndices?.includes(i)) }), 'Sentuh menara yang terlihat untuk memeriksa angkanya.', 'Tap a visible tower to inspect its number.'), pick];
      break;
    case 'balance_master': {
      const left = p.leftItems!.findIndex(w => !w.hidden);
      const side = left >= 0 ? 'left' : 'right';
      const index = left >= 0 ? left : p.rightItems!.findIndex(w => !w.hidden);
      steps = [step(target({ type: 'weight', side, index }), 'Sentuh beban yang terlihat untuk memeriksa beratnya.', 'Tap a visible weight to inspect it.'), pick];
      break;
    }
    case 'puzzle_train':
      steps = [step(target({ type: 'car', index: p.trainCars!.findIndex(c => !c.isMissing) }), 'Sentuh gerbong yang terlihat untuk melihat muatannya.', 'Tap a visible carriage to inspect its cargo.'), pick];
      break;
    case 'logic_village':
      steps = [step(group('select_villager'), 'Sentuh warga mana saja untuk memilihnya.', 'Tap any villager to select them.'),
        step(group('place_villager'), 'Sentuh atau seret warga ke rumah mana saja untuk mencoba cara memindahkannya.', 'Tap any house or drag the villager onto it to practice moving them.')];
      break;
    case 'happy_market':
      steps = [step(target({ type: 'market_item', index: 0 }), 'Sentuh barang untuk melihat harga dan jumlahnya.', 'Tap an item to inspect its price and quantity.'),
        step(group('add_coin'), 'Sentuh koin mana saja untuk berlatih menambahkan nilai.', 'Tap any coin to practice adding its value.')];
      break;
    case 'cube_factory':
      steps = [step(target({ type: 'factory_example' }), 'Sentuh mesin untuk melihat contoh cara kerjanya.', 'Tap the machine to see a sample run.'), pick];
      break;
    case 'word_garden':
      steps = [step(target({ type: 'word_context' }), 'Sentuh petak Konteks untuk membaca kalimat.', 'Tap the Context tile to read the sentence.'), pick];
      break;
    case 'little_detective':
      steps = [step(group('evidence'), 'Sentuh saksi mana saja untuk membaca keterangannya.', 'Tap any witness to read their statement.'), pick];
      break;
    case 'smart_delivery':
      steps = [step(target({ type: 'route_node', id: p.routeStart! }), 'Sentuh Depot untuk memulai atau mengulang susunan jalan.', 'Tap the Depot to start or reset a route.'),
        step(group('route_edge'), 'Sentuh jalan mana saja untuk membaca informasi jarak atau waktunya.', 'Tap any road to inspect its distance or time.')];
      break;
    case 'shape_mystery':
      steps = [step(target({ type: 'shape_turn' }), 'Sentuh alas untuk memutar model. Geser layar untuk melihat dari sisi lain.', 'Tap the base to turn the model. Drag the screen to see another side.'),
        p.shapeTask === 'count_cubes'
          ? step(group('shape_block'), 'Sentuh satu kubus mana saja untuk berlatih menandai atau membatalkan tanda.', 'Tap any cube to practice marking or unmarking it.')
          : step(target({ type: 'shape_plane' }), 'Sentuh petak Cermin untuk menampilkan atau menyembunyikan bidang tengah.', 'Tap the Mirror tile to show or hide the center plane.')];
      break;
  }
  return { puzzleId: puzzle.id, steps, index: 0 };
}

export function matchesTutorialFocus(focus: TutorialFocus, action: SceneAction): boolean {
  if (focus.kind === 'group') return focus.actions.includes(action.type);
  return action.type === focus.action.type && Object.entries(focus.action).every(([key, value]) =>
    (action as unknown as Record<string, unknown>)[key] === value);
}

/** Run only the ungraded draft reducer. Intentionally omit its submit value,
 * so even a fully assembled correct/incorrect attempt cannot be evaluated. */
export function applyTutorialAction(puzzle: PuzzleInstance, before: SceneDraft, session: SceneTutorialSession, action: SceneAction, locale: LocaleCode) {
  if (session.puzzleId !== puzzle.id) return { draft: before, tutorial: session };
  const update = applySceneAction(puzzle, before, action, locale);
  const current = session.steps[session.index];
  const next = current && matchesTutorialFocus(current.focus, action)
    ? { ...session, index: session.index + 1 } : session;
  const draft = update.submit === undefined ? update.draft : {
    ...update.draft,
    message: locale === 'id-ID' ? 'Ini hanya latihan. Pilihan belum dinilai.' : 'Practice only. Your choice has not been graded.',
  };
  return { draft, tutorial: next };
}
