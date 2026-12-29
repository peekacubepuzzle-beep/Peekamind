import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance, VisualToken } from '../../core/types';

const CAR_COLORS = [
  { name: 'Mint', nameId: 'Hijau mint', hex: '#38C693' },
  { name: 'Coral', nameId: 'Koral', hex: '#F27158' },
  { name: 'Gold', nameId: 'Kuning', hex: '#F4B92E' },
  { name: 'Lavender', nameId: 'Lavender', hex: '#8E74F2' },
  { name: 'Sky', nameId: 'Biru', hex: '#3F9DF2' },
];

const SHAPES: ('cube' | 'sphere' | 'cylinder' | 'cone')[] = ['cube', 'sphere', 'cylinder', 'cone'];

export function generatePuzzleTrain(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
  procedural = false,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`puzzle_train:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';
  const shapeName = (shape: (typeof SHAPES)[number]) =>
    isId ? ({ cube: 'kubus', sphere: 'bola', cylinder: 'tabung', cone: 'kerucut' }[shape]) : shape;

  let cars: VisualToken[] = [];
  let correctLabel = '';
  let correctKey = '';
  let choices: PuzzleInstance['choices'] = [];
  let trainRule = '';
  let explanation = '';

  const modePick = levelNumber % 3;
  const descending = procedural && difficulty !== 'Beginner' && modePick !== 1 && rng() < .32;

  if (difficulty === 'Beginner' || (difficulty === 'Easy' && modePick === 0)) {
    // Alternating color ABAB or ABCABC
    const pool = shuffleWithRng(rng, CAR_COLORS);
    const period = difficulty === 'Beginner' ? 2 : 3;
    const seq = Array.from({ length: 6 }, (_, i) => pool[i % period]);
    const missIdx = difficulty === 'Beginner' ? 5 : 4;
    cars = seq.map((c, i) => ({
      label: isId ? c.nameId : c.name,
      color: c.hex,
      shape: 'cube',
      isMissing: i === missIdx,
    }));
    const target = seq[missIdx];
    correctKey = target.hex;
    correctLabel = isId ? target.nameId : target.name;
    trainRule = period === 2 ? 'A-B-A-B' : 'A-B-C-A-B-C';
    choices = shuffleWithRng(rng, pool.slice(0, 4)).map((c) => ({
      id: c.hex,
      label: isId ? c.nameId : c.name,
      color: c.hex,
      shape: 'cube',
    }));
    explanation = isId
      ? `Warna gerbong berulang setiap ${period} gerbong (${trainRule}).`
      : `The carriage colors repeat every ${period} cars (${trainRule}).`;
  } else if (modePick === 1 || descending) {
    // Number cargo pattern
    const base = randInt(rng, 2, 10);
    const step = (descending ? -1 : 1) * (difficulty === 'Master' ? randInt(rng, 4, 8) : randInt(rng, 2, 5));
    const start = descending ? base - 4 * step : base;
    const nums = Array.from({ length: 5 }, (_, i) => start + i * step);
    const missIdx = difficulty === 'Hard' || difficulty === 'Expert' ? 2 : 4;
    cars = nums.map((n, i) => ({
      label: String(n),
      value: n,
      color: CAR_COLORS[i % CAR_COLORS.length].hex,
      shape: 'cylinder',
      isMissing: i === missIdx,
    }));
    const target = nums[missIdx];
    correctKey = String(target);
    correctLabel = String(target);
    trainRule = step > 0 ? `+${step}` : String(step);
    const opts = shuffleWithRng(rng, descending ? [target, target + 1, target - 1, target - step] :
      [target, target + step, Math.max(1, target - step), target + 2]);
    choices = Array.from(new Set(opts)).slice(0, 4).map((v) => ({
      id: String(v),
      label: String(v),
      value: v,
      color: '#3F9DF2',
      shape: 'cylinder',
    }));
    explanation = descending
      ? isId ? `Muatan berkurang ${-step} setiap gerbong.` : `Cargo decreases by ${-step} per carriage.`
      : isId
      ? `Muatan angka tiap gerbong naik ${step} (${trainRule}).`
      : `Each carriage cargo increases by +${step}.`;
  } else {
    // Shape + Color combined cycle
    const cPool = shuffleWithRng(rng, CAR_COLORS).slice(0, 3);
    const sPool = shuffleWithRng(rng, SHAPES).slice(0, 2);
    const seq = Array.from({ length: 6 }, (_, i) => ({
      color: cPool[i % cPool.length],
      shape: sPool[i % sPool.length],
    }));
    const missIdx = 5;
    cars = seq.map((item, i) => ({
      label: `${isId ? item.color.nameId : item.color.name} ${shapeName(item.shape)}`,
      color: item.color.hex,
      shape: item.shape,
      isMissing: i === missIdx,
    }));
    const target = seq[missIdx];
    correctKey = `${target.color.hex}:${target.shape}`;
    correctLabel = `${isId ? target.color.nameId : target.color.name} · ${shapeName(target.shape)}`;
    trainRule = isId ? 'Warna berulang tiap 3, Bentuk tiap 2' : 'Color repeats every 3, Shape every 2';
    const rawOpts = [
      { id: correctKey, label: correctLabel, color: target.color.hex, shape: target.shape },
      { id: `${cPool[0].hex}:${sPool[0]}`, label: `${isId ? cPool[0].nameId : cPool[0].name} · ${shapeName(sPool[0])}`, color: cPool[0].hex, shape: sPool[0] },
      { id: `${cPool[1].hex}:${sPool[1]}`, label: `${isId ? cPool[1].nameId : cPool[1].name} · ${shapeName(sPool[1])}`, color: cPool[1].hex, shape: sPool[1] },
      { id: `${cPool[2].hex}:${sPool[0]}`, label: `${isId ? cPool[2].nameId : cPool[2].name} · ${shapeName(sPool[0])}`, color: cPool[2].hex, shape: sPool[0] },
    ];
    const dedup = new Map<string, (typeof rawOpts)[0]>();
    for (const o of rawOpts) dedup.set(o.id, o);
    // Guarantee 4 choices
    let extraIdx = 0;
    while (dedup.size < 4 && extraIdx < CAR_COLORS.length) {
      const c = CAR_COLORS[extraIdx++];
      const s = SHAPES[extraIdx % SHAPES.length];
      const id = `${c.hex}:${s}`;
      if (!dedup.has(id)) dedup.set(id, { id, label: `${isId ? c.nameId : c.name} · ${shapeName(s)}`, color: c.hex, shape: s });
    }
    choices = shuffleWithRng(rng, Array.from(dedup.values())).slice(0, 4);
    explanation = isId
      ? `Warna dan bentuk berputar terpisah: warna setiap 3 gerbong, bentuk setiap 2 gerbong.`
      : `Color and shape cycle independently: color every 3 cars, shape every 2 cars.`;
  }

  return {
    id: `puzzle_train:${levelNumber}:${seed}`,
    mode: 'puzzle_train',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Kereta Puzzle #${levelNumber}` : `Puzzle Train #${levelNumber}`,
    prompt: isId
      ? `Pilih gerbong yang tepat agar kereta dapat berangkat!`
      : `Pick the missing carriage so the puzzle train can depart!`,
    interaction: 'slot_fill',
    choices,
    correctAnswer: correctKey,
    hints: isId
      ? [
          `Amati gerbong dari lokomotif ke belakang dan perhatikan bagian yang hilang.`,
          `Bandingkan angka, warna, dan bentuk pada gerbong yang terlihat. Masing-masing bisa memiliki pola sendiri.`,
          `Uji pola yang kamu temukan pada beberapa gerbong sebelum memilih muatan yang sesuai.`,
        ]
      : [
          `Scan the carriages from the locomotive toward the tail and locate the gap.`,
          `Compare the visible cargo numbers, colors and shapes. Each can follow its own pattern.`,
          `Test your proposed pattern against several carriages before choosing the matching cargo.`,
        ],
    explanation,
    visualSteps: cars.map((c, i) => `#${i + 1}: ${c.label}`),
    scoringRule: {
      basePoints: 105 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 50,
    },
    payload: {
      kind: 'puzzle_train',
      trainCars: cars,
      trainRule,
    },
  };
}
