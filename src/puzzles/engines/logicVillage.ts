import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleDataPayload, PuzzleInstance } from '../../core/types';

const VILLAGERS = [
  { id: 'piko', name: 'Piko', color: '#38C693', shapeBadge: '●' },
  { id: 'momo', name: 'Momo', color: '#F27158', shapeBadge: '▲' },
  { id: 'bibi', name: 'Bibi', color: '#F4B92E', shapeBadge: '◆' },
  { id: 'lumi', name: 'Lumi', color: '#8E74F2', shapeBadge: '★' },
];

type VillageClue = NonNullable<PuzzleDataPayload['clues']>[number];

export function evaluateVillageClue(clue: VillageClue, order: string[]): boolean {
  const ia = order.indexOf(clue.a);
  if (ia === -1) return false;
  if (clue.type === 'at_slot') return ia === clue.slotIndex;
  if (clue.type === 'not_at_edge') return ia > 0 && ia < order.length - 1;
  const ib = clue.b ? order.indexOf(clue.b) : -1;
  if (ib === -1) return false;
  if (clue.type === 'adjacent') return Math.abs(ia - ib) === 1;
  if (clue.type === 'not_adjacent') return Math.abs(ia - ib) > 1;
  if (clue.type === 'left_of' || clue.type === 'before') return ia < ib;
  return false;
}

function getAllPermutations(arr: string[]): string[][] {
  if (arr.length <= 1) return [arr];
  const res: string[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of getAllPermutations(rest)) {
      res.push([arr[i], ...p]);
    }
  }
  return res;
}

export function generateLogicVillage(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`logic_village:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  const count = difficulty === 'Beginner' || difficulty === 'Easy' ? 3 : 4;
  const activeVillagers = VILLAGERS.slice(0, count);
  const solution = shuffleWithRng(rng, activeVillagers.map((v) => v.id));

  const nameOf = (id: string) => VILLAGERS.find((v) => v.id === id)?.name ?? id;

  // Generate candidate clues strictly TRUE for `solution`, then filter to a clean minimal set
  const candidates: VillageClue[] = [];
  for (let i = 0; i < solution.length; i++) {
    const id = solution[i];
    if (i > 0 && i < solution.length - 1) {
      candidates.push({
        id: `edge_${id}`,
        type: 'not_at_edge',
        a: id,
        text: isId ? `${nameOf(id)} tidak di rumah ujung.` : `${nameOf(id)} is not on an end slot.`,
      });
    }
    candidates.push({
      id: `slot_${id}_${i}`,
      type: 'at_slot',
      a: id,
      slotIndex: i,
      text: isId ? `${nameOf(id)} duduk di posisi #${i + 1}.` : `${nameOf(id)} sits at House #${i + 1}.`,
    });
    for (let j = i + 1; j < solution.length; j++) {
      const other = solution[j];
      candidates.push({
        id: `left_${id}_${other}`,
        type: 'left_of',
        a: id,
        b: other,
        text: isId ? `${nameOf(id)} di sebelah kiri ${nameOf(other)}.` : `${nameOf(id)} is to the left of ${nameOf(other)}.`,
      });
      if (j === i + 1) {
        candidates.push({
          id: `adj_${id}_${other}`,
          type: 'adjacent',
          a: id,
          b: other,
          text: isId ? `${nameOf(id)} tepat di sebelah ${nameOf(other)}.` : `${nameOf(id)} sits right next to ${nameOf(other)}.`,
        });
      } else {
        candidates.push({
          id: `nadj_${id}_${other}`,
          type: 'not_adjacent',
          a: id,
          b: other,
          text: isId ? `${nameOf(id)} tidak bersebelahan dengan ${nameOf(other)}.` : `${nameOf(id)} is not next to ${nameOf(other)}.`,
        });
      }
    }
  }

  // Prefer richer deductive clues at higher difficulties
  const nonDirect = candidates.filter((c) => c.type !== 'at_slot');
  const direct = candidates.filter((c) => c.type === 'at_slot');
  const orderedPool =
    difficulty === 'Beginner'
      ? [...direct.slice(0, 1), ...shuffleWithRng(rng, nonDirect)]
      : [...shuffleWithRng(rng, nonDirect), ...shuffleWithRng(rng, direct)];

  const allPerms = getAllPermutations(activeVillagers.map((v) => v.id));
  const selectedClues: VillageClue[] = [];
  let remaining = allPerms;

  for (const clue of orderedPool) {
    if (remaining.length <= 1) break;
    const filtered = remaining.filter((p) => evaluateVillageClue(clue, p));
    if (filtered.length < remaining.length && filtered.length >= 1) {
      selectedClues.push(clue);
      remaining = filtered;
    }
    if (selectedClues.length >= (count === 3 ? 3 : 4) && remaining.length === 1) break;
  }

  // Ensure every clue set is provably satisfied by `solution`
  const validPerms = allPerms.filter((p) => selectedClues.every((c) => evaluateVillageClue(c, p)));
  const validSerialized = validPerms.map((p) => p.join(','));

  const slotLabels = Array.from({ length: count }, (_, i) => (isId ? `Rumah ${i + 1}` : `House ${i + 1}`));

  return {
    id: `logic_village:${levelNumber}:${seed}`,
    mode: 'logic_village',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Desa Logika #${levelNumber}` : `Logic Village #${levelNumber}`,
    prompt: isId
      ? `Atur urutan ${count} karakter agar semua petunjuk menyala hijau.`
      : `Arrange the ${count} companions so every clue glows green.`,
    interaction: 'village_assign',
    choices: activeVillagers.map((v) => ({
      id: v.id,
      label: v.name,
      sublabel: v.shapeBadge,
      color: v.color,
      shape: 'cube',
    })),
    correctAnswer: validSerialized[0] ?? solution.join(','),
    alternativeAnswers: validSerialized,
    hints: isId
      ? [
          `Baca semua aturan desa sebelum mulai menempatkan karakter.`,
          `Mulai dari petunjuk dengan batas posisi paling ketat, lalu sisakan tempat untuk karakter lain.`,
          `Periksa hubungan kiri-kanan dan jarak antar karakter. Jika ada konflik, ubah susunan dengan tetap mengikuti semua aturan.`,
        ]
      : [
          `Read all village rules before placing the companions.`,
          `Start with the strongest position constraint, leaving space for the other companions.`,
          `Check relative positions and spacing. If a placement conflicts, rearrange it while keeping all rules in mind.`,
        ],
    explanation: isId
      ? `Urutan ${solution.map(nameOf).join(' → ')} memenuhi seluruh ${selectedClues.length} aturan desa sekaligus.`
      : `The order ${solution.map(nameOf).join(' → ')} satisfies all ${selectedClues.length} village clues.`,
    visualSteps: selectedClues.map((c) => `✓ ${c.text}`),
    scoringRule: {
      basePoints: 120 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 60,
    },
    payload: {
      kind: 'logic_village',
      slots: slotLabels,
      villagers: activeVillagers,
      clues: selectedClues,
      validPermutations: validPerms,
    },
  };
}
