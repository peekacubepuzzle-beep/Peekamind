import type { LocaleCode, PuzzleInstance } from './types';

/** A player can explore and assemble a trial without evaluating it. The only
 * route to grading is the returned submission, handled by App's lives gate. */
export type SceneAction =
  | { type: 'companion_touch' }
  | { type: 'pick_choice' | 'submit_choice'; id: string }
  | { type: 'commit_choice' }
  | { type: 'select_villager'; id: string }
  | { type: 'place_villager'; index: number }
  | { type: 'reset_village' }
  | { type: 'add_coin'; value: number }
  | { type: 'undo_coin' | 'reset_coins' | 'submit_coins' }
  | { type: 'route_node'; id: string }
  | { type: 'route_edge'; from: string; to: string }
  | { type: 'reset_route' | 'submit_route' }
  | { type: 'tower' | 'car' | 'market_item' | 'shape_block'; index: number }
  | { type: 'weight'; side: 'left' | 'right'; index: number }
  | { type: 'evidence'; id: string }
  | { type: 'factory_example' | 'factory_test' | 'word_context' | 'shape_turn' | 'shape_plane' };

export interface SceneDraft {
  choice: string | null;
  villageOrder: string[];
  selectedVillager: string | null;
  coins: number[];
  coinValue: number;
  coinCounts: Record<number, number>;
  route: string[];
  markedBlocks: number[];
  shapeTurns: number;
  shapePlane: boolean;
  factoryExample: number; // -1 is the unanswered test cube
  factoryRun: number; // each example tap can replay the animation
  evidenceSeen: string[];
  message: string;
}

export function createSceneDraft(puzzle?: PuzzleInstance | null): SceneDraft {
  return {
    choice: null, villageOrder: Array(puzzle?.payload.villagers?.length ?? 0).fill(''),
    selectedVillager: puzzle?.payload.villagers?.[0]?.id ?? null,
    coins: [], coinValue: 0, coinCounts: {}, route: puzzle?.payload.routeStart ? [puzzle.payload.routeStart] : [],
    markedBlocks: [], shapeTurns: 0, shapePlane: false, factoryExample: -1,
    factoryRun: 0, evidenceSeen: [], message: '',
  };
}

export const coinTotal = (draft: SceneDraft) => draft.coinValue;

export function routeCost(puzzle: PuzzleInstance, path: string[]): number | null {
  let total = 0;
  if (!path.length || path[0] !== puzzle.payload.routeStart) return null;
  for (let i = 1; i < path.length; i++) {
    const edge = puzzle.payload.routeEdges?.find(e => !e.blocked &&
      ((e.from === path[i - 1] && e.to === path[i]) || (e.to === path[i - 1] && e.from === path[i])));
    if (!edge) return null;
    total += puzzle.payload.costMetric === 'minutes' ? edge.minutes : edge.distance;
  }
  return total;
}

export const routeUnit = (puzzle: PuzzleInstance, locale: LocaleCode) =>
  puzzle.payload.costMetric === 'minutes' ? locale === 'id-ID' ? 'menit' : 'min' : 'km';

export const routeReady = (puzzle: PuzzleInstance, draft: SceneDraft) =>
  puzzle.mode === 'smart_delivery' && puzzle.choices.some(choice => choice.id === draft.route.join('-'));

export function sceneInstruction(puzzle: PuzzleInstance, locale: LocaleCode): string {
  const id = locale === 'id-ID';
  switch (puzzle.mode) {
    case 'number_tower': return id ? 'Sentuh menara untuk membaca pola. Pilih blok angka, lalu taruh pada menara ?.' : 'Tap towers to inspect the pattern. Pick a number block, then place it on the ? tower.';
    case 'balance_master': return id ? 'Sentuh beban untuk membaca beratnya. Pilih beban percobaan, lalu sentuh beban ? untuk menguji.' : 'Tap weights to inspect them. Pick a trial weight, then tap the ? weight to test it.';
    case 'puzzle_train': return id ? 'Sentuh gerbong untuk memeriksa muatan. Pilih muatan, lalu pasang pada gerbong ?.' : 'Inspect the carriages. Pick cargo, then place it on the ? carriage.';
    case 'logic_village': return id ? 'Pilih atau geser warga ke rumah bernomor sesuai aturan desa.' : 'Pick or drag villagers onto numbered houses according to the clues.';
    case 'happy_market': return id ? 'Periksa barang, sentuh koin untuk menambah nilai, lalu tekan kasir untuk memeriksa.' : 'Inspect goods, tap coins to add their value, then tap the register to check.';
    case 'cube_factory': return id ? 'Sentuh mesin untuk menjalankan contoh. Pilih hasil percobaan, lalu sentuh kubus keluaran ?.' : 'Tap the machine to run an example. Pick a trial output, then tap the ? output cube.';
    case 'word_garden': return id ? 'Sentuh bunga bertuliskan kata, lalu sentuh petak Cek Kata untuk menguji pilihan.' : 'Pick a word flower, then tap the Check Word tile to test it.';
    case 'little_detective': return id ? 'Sentuh bukti para saksi. Pilih jawaban, lalu sentuh kaca pembesar untuk menyimpulkan.' : 'Tap the witnesses’ evidence. Pick an answer, then tap the magnifier to conclude.';
    case 'smart_delivery': return id ? 'Sentuh titik jalan dari Depot ke Menara. Sentuh Depot untuk ulang, lalu periksa rute di bawah.' : 'Trace road stops from Depot to Tower. Tap Depot to reset, then check the route below.';
    case 'shape_mystery': return puzzle.payload.shapeTask === 'count_cubes'
      ? id ? 'Putar kamera dan sentuh setiap kubus untuk menandainya. Sentuh lagi untuk membatalkan tanda.' : 'Orbit and tap individual cubes to mark them. Tap again to unmark.'
      : id ? 'Sentuh alas untuk memutar model, atau bidang tengah untuk membandingkan sisi kiri dan kanan.' : 'Tap the base to turn the model, or toggle the center plane to compare both sides.';
  }
}

export interface SceneUpdate { draft: SceneDraft; submit?: string }

export function applySceneAction(puzzle: PuzzleInstance, before: SceneDraft, action: SceneAction, locale: LocaleCode): SceneUpdate {
  const id = locale === 'id-ID';
  const p = puzzle.payload;
  const unchanged = { draft: before };
  const change = (patch: Partial<SceneDraft>, submit?: string): SceneUpdate => ({ draft: { ...before, ...patch }, submit });
  const note = (message: string) => change({ message });
  const choice = (key: string) => puzzle.choices.find(c => c.id === key);
  const picked = (key: string) => {
    const c = choice(key);
    if (!c || puzzle.interaction === 'village_assign' || puzzle.interaction === 'coin_sum' || puzzle.mode === 'smart_delivery') return unchanged;
    return change({ choice: key, message: id ? `Pilihan: ${c.label}` : `Selected: ${c.label}` });
  };
  const commit = (): SceneUpdate =>
    before.choice && choice(before.choice) && puzzle.interaction !== 'village_assign' &&
      puzzle.interaction !== 'coin_sum' && puzzle.mode !== 'smart_delivery'
      ? { draft: before, submit: before.choice }
      : note(id ? 'Pilih salah satu pilihan dahulu.' : 'Pick an option first.');
  switch (action.type) {
    case 'companion_touch': return unchanged;
    case 'pick_choice': return picked(action.id);
    case 'submit_choice': {
      if (puzzle.mode === 'smart_delivery') {
        if (!choice(action.id)) return unchanged;
        const path = action.id.split('-');
        return change({ route: path, message: '' }, action.id);
      }
      const result = picked(action.id);
      return result.draft === before ? unchanged : { ...result, submit: action.id };
    }
    case 'commit_choice': return commit();
    case 'tower': {
      if (puzzle.mode !== 'number_tower' || !p.towers || p.towers[action.index] === undefined) return unchanged;
      if (p.missingIndices?.includes(action.index)) return commit();
      return note(id ? `Menara ${action.index + 1}: ${p.towers[action.index]}` : `Tower ${action.index + 1}: ${p.towers[action.index]}`);
    }
    case 'weight': {
      if (puzzle.mode !== 'balance_master') return unchanged;
      const weight = (action.side === 'left' ? p.leftItems : p.rightItems)?.[action.index];
      if (!weight) return unchanged;
      if (weight.hidden) return commit();
      return note(`${id ? action.side === 'left' ? 'Kiri' : 'Kanan' : action.side === 'left' ? 'Left' : 'Right'}: ${weight.label} kg`);
    }
    case 'car': {
      const car = puzzle.mode === 'puzzle_train' ? p.trainCars?.[action.index] : undefined;
      if (!car) return unchanged;
      if (car.isMissing) return commit();
      return note(`${id ? 'Gerbong' : 'Carriage'} ${action.index + 1}: ${car.label}`);
    }
    case 'select_villager': {
      const v = puzzle.mode === 'logic_village' ? p.villagers?.find(v => v.id === action.id) : undefined;
      return v ? change({ selectedVillager: v.id, message: id ? `Pilih rumah untuk ${v.name}.` : `Pick a house for ${v.name}.` }) : unchanged;
    }
    case 'place_villager': {
      if (puzzle.mode !== 'logic_village' || !before.selectedVillager || !p.villagers?.some(v => v.id === before.selectedVillager) ||
          !Number.isInteger(action.index) || action.index < 0 || action.index >= before.villageOrder.length) return unchanged;
      const next = [...before.villageOrder];
      if (next[action.index] === before.selectedVillager) return unchanged;
      const old = next.indexOf(before.selectedVillager);
      // Swap two occupied houses, or move the selected villager from its former place.
      if (old >= 0) next[old] = next[action.index];
      next[action.index] = before.selectedVillager;
      const unplaced = p.villagers.find(v => !next.includes(v.id));
      return change({ villageOrder: next, selectedVillager: unplaced?.id ?? before.selectedVillager,
        message: id ? `Rumah ${action.index + 1}: ${p.villagers.find(v => v.id === next[action.index])?.name}` : `House ${action.index + 1}: ${p.villagers.find(v => v.id === next[action.index])?.name}` },
        next.every(Boolean) ? next.join(',') : undefined);
    }
    case 'reset_village': return puzzle.mode === 'logic_village' ? change({ villageOrder: Array(before.villageOrder.length).fill(''), selectedVillager: p.villagers?.[0]?.id ?? null, message: '' }) : unchanged;
    case 'market_item': {
      const item = puzzle.mode === 'happy_market' ? p.marketItems?.[action.index] : undefined;
      if (!item) return unchanged;
      // Only public price/quantity/discount facts, never automatically calculate the answer.
      return note(`${item.name}: ${item.qty} × ${item.price} ${id ? 'koin' : 'coins'}${item.discountPct ? ` · ${id ? 'diskon' : 'off'} ${item.discountPct}%` : ''}`);
    }
    case 'add_coin':
      return puzzle.mode === 'happy_market' && p.coinDenoms?.includes(action.value) && before.coins.length < 500
        ? change({ coins: [...before.coins, action.value], coinValue: before.coinValue + action.value, coinCounts: { ...before.coinCounts, [action.value]: (before.coinCounts[action.value] ?? 0) + 1 }, message: '' }) : unchanged;
    case 'undo_coin': {
      const coin = before.coins[before.coins.length - 1];
      return puzzle.mode === 'happy_market' && coin !== undefined
        ? change({ coins: before.coins.slice(0, -1), coinValue: before.coinValue - coin, coinCounts: { ...before.coinCounts, [coin]: before.coinCounts[coin] - 1 }, message: '' })
        : unchanged;
    }
    case 'reset_coins': return puzzle.mode === 'happy_market' ? change({ coins: [], coinValue: 0, coinCounts: {}, message: '' }) : unchanged;
    case 'submit_coins': return puzzle.mode === 'happy_market' ? { draft: before, submit: String(coinTotal(before)) } : unchanged;
    case 'factory_example': {
      if (puzzle.mode !== 'cube_factory' || !p.factoryExamples?.length) return unchanged;
      const index = (before.factoryExample + 1) % p.factoryExamples.length;
      const example = p.factoryExamples[index];
      return change({ factoryExample: index, factoryRun: before.factoryRun + 1, message: `${id ? 'Contoh' : 'Example'} ${index + 1}: ${example.input} → ${example.output}` });
    }
    case 'factory_test':
      return puzzle.mode === 'cube_factory' ? change({ factoryExample: -1, factoryRun: before.factoryRun + 1, message: `${p.factoryTestInput} → ?` }) : unchanged;
    case 'word_context':
      return puzzle.mode === 'word_garden' ? note(p.wordContext ?? puzzle.prompt) : unchanged;
    case 'evidence': {
      const evidence = puzzle.mode === 'little_detective' ? p.detectiveEvidence?.find(e => e.id === action.id) : undefined;
      return evidence ? change({ evidenceSeen: Array.from(new Set([...before.evidenceSeen, evidence.id])), message: `${evidence.speaker}: “${evidence.statement}”` }) : unchanged;
    }
    case 'route_edge': {
      const edge = puzzle.mode === 'smart_delivery' ? p.routeEdges?.find(e => (e.from === action.from && e.to === action.to) || (e.from === action.to && e.to === action.from)) : undefined;
      if (!edge) return unchanged;
      return note(`${edge.from}–${edge.to}: ${p.costMetric === 'minutes' ? edge.minutes : edge.distance} ${routeUnit(puzzle, locale)}`);
    }
    case 'route_node': {
      if (puzzle.mode !== 'smart_delivery' || !p.routeNodes?.some(n => n.id === action.id) || !p.routeStart) return unchanged;
      if (action.id === p.routeStart) return change({ route: [p.routeStart], message: '' });
      const oldIndex = before.route.indexOf(action.id);
      if (oldIndex >= 0) return change({ route: before.route.slice(0, oldIndex + 1), message: '' });
      const next = [...before.route, action.id];
      // The four routes offered in the puzzle are public; only their prefixes can be assembled.
      if (routeCost(puzzle, next) === null || !puzzle.choices.some(c => c.id.split('-').slice(0, next.length).join('-') === next.join('-')))
        return note(id ? 'Pilih titik yang terhubung pada salah satu rute, atau ulangi dari Depot.' : 'Choose a connected stop on an offered route, or reset at Depot.');
      return change({ route: next, message: '' });
    }
    case 'reset_route':
      return puzzle.mode === 'smart_delivery' && p.routeStart ? change({ route: [p.routeStart], message: '' }) : unchanged;
    case 'submit_route':
      return routeReady(puzzle, before) ? { draft: before, submit: before.route.join('-') } : note(id ? 'Susun rute hingga Menara terlebih dahulu.' : 'Trace a route to Tower first.');
    case 'shape_block': {
      if (puzzle.mode !== 'shape_mystery' || !p.shapeBlocks?.[action.index]) return unchanged;
      const block = p.shapeBlocks[action.index];
      const marked = before.markedBlocks.includes(action.index)
        ? before.markedBlocks.filter(i => i !== action.index) : [...before.markedBlocks, action.index];
      return change({ markedBlocks: marked, message: p.shapeTask === 'count_cubes'
        ? `${id ? 'Kubus ditandai' : 'Cubes marked'}: ${marked.length}`
        : `X: ${block.x} · Y: ${block.y} · Z: ${block.z}` });
    }
    case 'shape_turn':
      return puzzle.mode === 'shape_mystery' ? change({ shapeTurns: before.shapeTurns + 1, message: '' }) : unchanged;
    case 'shape_plane':
      return puzzle.mode === 'shape_mystery' && p.shapeTask === 'symmetry' ? change({ shapePlane: !before.shapePlane, message: '' }) : unchanged;
  }
}

/** Tap-to-place and drag-and-drop share the same actions, never a separate scoring path. */
export function canDrag(action: SceneAction): boolean {
  return action.type === 'pick_choice' || action.type === 'select_villager';
}
export function canDrop(puzzle: PuzzleInstance, source: SceneAction, target: SceneAction): boolean {
  if (source.type === 'select_villager') return target.type === 'place_villager';
  if (source.type !== 'pick_choice') return false;
  if (target.type === 'commit_choice') return true;
  if (target.type === 'tower') return Boolean(puzzle.payload.missingIndices?.includes(target.index));
  if (target.type === 'car') return Boolean(puzzle.payload.trainCars?.[target.index]?.isMissing);
  if (target.type === 'weight') return Boolean((target.side === 'left' ? puzzle.payload.leftItems : puzzle.payload.rightItems)?.[target.index]?.hidden);
  return false;
}
