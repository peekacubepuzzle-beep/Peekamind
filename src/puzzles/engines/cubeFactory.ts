import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

export function generateCubeFactory(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`cube_factory:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  let mul = 1;
  let add = 0;
  let mode: 'linear' | 'square' | 'step' = 'linear';
  let ruleLabel = '';

  if (difficulty === 'Beginner') {
    mul = 1;
    add = randInt(rng, 2, 7);
    ruleLabel = `output = input + ${add}`;
  } else if (difficulty === 'Easy') {
    mul = randInt(rng, 2, 3);
    add = 0;
    ruleLabel = `output = input × ${mul}`;
  } else if (difficulty === 'Medium') {
    mul = randInt(rng, 2, 4);
    add = randInt(rng, 1, 5);
    ruleLabel = `output = ${mul} × input + ${add}`;
  } else if (difficulty === 'Hard') {
    mul = randInt(rng, 2, 4);
    add = -randInt(rng, 1, 4);
    ruleLabel = `output = ${mul} × input − ${Math.abs(add)}`;
  } else if (difficulty === 'Expert') {
    mode = 'square';
    add = randInt(rng, 1, 6);
    ruleLabel = `output = input² + ${add}`;
  } else {
    mode = 'step';
    mul = randInt(rng, 2, 3);
    add = randInt(rng, 1, 4);
    ruleLabel = `output = input × (input + ${mul}) + ${add}`;
  }

  const evalFn = (x: number): number => {
    if (mode === 'square') return x * x + add;
    if (mode === 'step') return x * (x + mul) + add;
    return mul * x + add;
  };

  const sampleInputs = difficulty === 'Beginner' ? [2, 4, 6] : [2, 3, 5];
  const testInput = difficulty === 'Beginner' ? 8 : randInt(rng, 6, 8);
  const examples = sampleInputs.map((x) => ({ input: x, output: evalFn(x) }));
  const answer = evalFn(testInput);

  const distractors = new Set<number>();
  for (const off of shuffleWithRng(rng, [-6, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6])) {
    const val = answer + off;
    if (val > 0 && distractors.size < 3) distractors.add(val);
  }
  const choices = shuffleWithRng(rng, [answer, ...Array.from(distractors)]).map((v) => ({
    id: String(v),
    label: String(v),
    value: v,
    color: '#5B9DF2',
    shape: 'cube' as const,
  }));

  return {
    id: `cube_factory:${levelNumber}:${seed}`,
    mode: 'cube_factory',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Pabrik Cube #${levelNumber}` : `Cube Factory #${levelNumber}`,
    prompt: isId
      ? `Jika input = ${testInput}, berapa output yang keluar dari mesin?`
      : `If input = ${testInput}, what output rolls out of the factory machine?`,
    interaction: 'slot_fill',
    choices,
    correctAnswer: String(answer),
    hints: isId
      ? [
          `Bandingkan perubahan angka input ke output pada tiga contoh.`,
          `Cek apakah nilainya hanya ditambah, dikali, atau dikuadratkan.`,
          `Aturan mesin: ${ruleLabel}.`,
          `Masukkan ${testInput} ke aturan → hasil = ${answer}.`,
        ]
      : [
          `Compare each input against its output across the three examples.`,
          `Test whether the machine adds, multiplies, or squares the cube.`,
          `Machine formula: ${ruleLabel}.`,
          `Plug in ${testInput} → output is ${answer}.`,
        ],
    explanation: isId
      ? `Mesin menggunakan aturan ${ruleLabel}. Dengan input ${testInput}, hasilnya ${answer}.`
      : `The machine applies ${ruleLabel}. For input ${testInput}, the result is ${answer}.`,
    visualSteps: [
      ...examples.map((e) => `${e.input} → ${e.output}`),
      `Rule: ${ruleLabel}`,
      `${testInput} → ${answer}`,
    ],
    scoringRule: {
      basePoints: 115 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 55,
    },
    payload: {
      kind: 'cube_factory',
      factoryExamples: examples,
      factoryTestInput: testInput,
      factoryRuleLabel: ruleLabel,
      factoryFormula: { mul, add, mode },
    },
  };
}
