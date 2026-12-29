import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

export function generateBalanceMaster(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`balance_master:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  let leftItems: { label: string; weight: number; color: string; hidden?: boolean; shape: 'cube' | 'sphere' | 'cylinder' | 'cone' }[] = [];
  let rightItems: { label: string; weight: number; color: string; hidden?: boolean; shape: 'cube' | 'sphere' | 'cylinder' | 'cone' }[] = [];
  let answer = 0;
  let knownEquations: string[] = [];
  let explanation = '';
  let prompt = '';
  let balanceMode: 'find_weight' | 'heaviest' | 'equalize' = 'equalize';

  if (difficulty === 'Beginner' || difficulty === 'Easy') {
    const a = randInt(rng, 2, 7);
    const b = randInt(rng, 2, 7);
    const sum = a + b;
    const knownRight = randInt(rng, 1, sum - 1);
    answer = sum - knownRight;
    balanceMode = 'equalize';
    leftItems = [
      { label: `${a}`, weight: a, color: '#36B368', shape: 'cube' },
      { label: `${b}`, weight: b, color: '#F2B738', shape: 'sphere' },
    ];
    rightItems = [
      { label: `${knownRight}`, weight: knownRight, color: '#3A9AD9', shape: 'cylinder' },
      { label: '?', weight: answer, color: '#EB6F52', hidden: true, shape: 'cube' },
    ];
    prompt = isId
      ? `Berapa berat cube coral (?) agar timbangan seimbang?`
      : `What weight on the coral cube (?) balances the scale?`;
    explanation = isId
      ? `Sisi kiri totalnya ${a} + ${b} = ${sum}. Jadi sisi kanan butuh ${sum} − ${knownRight} = ${answer}.`
      : `The left pan totals ${a} + ${b} = ${sum}. So the right pan needs ${sum} − ${knownRight} = ${answer}.`;
  } else if (difficulty === 'Medium') {
    // 2 identical mystery cubes + offset = total
    const x = randInt(rng, 3, 9);
    const c = randInt(rng, 2, 6);
    const total = 2 * x + c;
    answer = x;
    balanceMode = 'find_weight';
    leftItems = [
      { label: '?', weight: x, color: '#7C60DF', hidden: true, shape: 'cube' },
      { label: '?', weight: x, color: '#7C60DF', hidden: true, shape: 'cube' },
      { label: `${c}`, weight: c, color: '#F2B738', shape: 'sphere' },
    ];
    rightItems = [{ label: `${total}`, weight: total, color: '#36B368', shape: 'cylinder' }];
    knownEquations = [`2 × ? + ${c} = ${total}`];
    prompt = isId
      ? `Dua cube lavender identik + ${c} menyeimbangkan ${total}. Berapa berat satu cube?`
      : `Two identical lavender cubes + ${c} balance ${total}. What does one cube weigh?`;
    explanation = isId
      ? `Kurangi ${c} dari kedua sisi: 2 × ? = ${total - c}. Bagi 2 → ? = ${x}.`
      : `Subtract ${c} from both sides: 2 × ? = ${total - c}. Divide by 2 → ? = ${x}.`;
  } else {
    // Chained scales deduction (Hard / Expert / Master)
    const tri = randInt(rng, 2, 6);
    const sq = tri + randInt(rng, 2, 5);
    const st = sq + tri + (difficulty === 'Master' ? randInt(rng, 1, 3) : 0);
    answer = st;
    balanceMode = 'find_weight';
    leftItems = [
      { label: '?', weight: st, color: '#EB6F52', hidden: true, shape: 'cone' },
    ];
    rightItems = [
      { label: `${sq}`, weight: sq, color: '#3A9AD9', shape: 'cube' },
      { label: `${st - sq}`, weight: st - sq, color: '#F2B738', shape: 'sphere' },
    ];
    knownEquations = [
      `● = ${tri}`,
      `■ = ● + ${sq - tri}`,
      `▲ = ■ + ●${st - sq - tri > 0 ? ` + ${st - sq - tri}` : ''}`,
    ];
    prompt = isId
      ? `Gunakan timbangan terkait untuk menemukan berat ▲ (cone).`
      : `Use the linked scale equations to deduce the weight of ▲ (cone).`;
    explanation = isId
      ? `● = ${tri}, maka ■ = ${sq}. Sehingga ▲ = ${sq} + ${tri}${st - sq - tri > 0 ? ` + ${st - sq - tri}` : ''} = ${st}.`
      : `● = ${tri}, so ■ = ${sq}. Therefore ▲ = ${sq} + ${tri}${st - sq - tri > 0 ? ` + ${st - sq - tri}` : ''} = ${st}.`;
  }

  const distractors = new Set<number>();
  for (const off of shuffleWithRng(rng, [-3, -2, -1, 1, 2, 3, 4, 5])) {
    if (answer + off > 0 && distractors.size < 3) distractors.add(answer + off);
  }
  const choices = shuffleWithRng(rng, [answer, ...Array.from(distractors)]).map((v) => ({
    id: String(v),
    label: `${v} kg`,
    value: v,
    color: '#36B368',
    shape: 'cube' as const,
  }));

  const leftTotal = leftItems.reduce((s, i) => s + i.weight, 0);
  const rightTotal = rightItems.reduce((s, i) => s + i.weight, 0);

  return {
    id: `balance_master:${levelNumber}:${seed}`,
    mode: 'balance_master',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Ahli Timbangan #${levelNumber}` : `Balance Master #${levelNumber}`,
    prompt,
    interaction: 'slot_fill',
    choices,
    correctAnswer: String(answer),
    hints: isId
      ? [
          `Perhatikan benda pada kedua sisi timbangan dan bagian yang belum diketahui.`,
          `Jumlahkan berat benda yang diketahui. Jika ada persamaan lain, gunakan untuk menyederhanakan perbandingan.`,
          `Buat kedua sisi setara dengan mengurangkan atau menambahkan berat yang sama pada kedua sisi.`,
        ]
      : [
          `Look at the objects on both pans and find the unknown part.`,
          `Add the known weights. If there are other equations, use them to simplify the comparison.`,
          `Keep the two sides equal by adding or subtracting the same weight on both sides.`,
        ],
    explanation,
    visualSteps: knownEquations.length
      ? [...knownEquations, isId ? `Total seimbang: ${leftTotal} = ${rightTotal}` : `Balanced total: ${leftTotal} = ${rightTotal}`]
      : [
          `${isId ? 'Kiri' : 'Left'}: ${leftItems.map((i) => i.weight).join(' + ')} = ${leftTotal}`,
          `${isId ? 'Kanan' : 'Right'}: ${rightItems.map((i) => i.weight).join(' + ')} = ${rightTotal}`,
        ],
    scoringRule: {
      basePoints: 110 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 50,
    },
    payload: {
      kind: 'balance_master',
      leftItems,
      rightItems,
      balanceMode,
      targetWeight: answer,
      knownEquations,
    },
  };
}
