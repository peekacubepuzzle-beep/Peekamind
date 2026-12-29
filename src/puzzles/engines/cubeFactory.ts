import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

export function generateCubeFactory(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
  procedural = false,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`cube_factory:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  let mul = 1;
  let add = 0;
  let mode: 'linear' | 'square' | 'step' = 'linear';
  let ruleLabel = '';
  const inputWord = isId ? 'masukan' : 'input';
  const outputWord = isId ? 'keluaran' : 'output';

  if (difficulty === 'Beginner') {
    mul = 1;
    add = randInt(rng, 2, 7);
    ruleLabel = `${outputWord} = ${inputWord} + ${add}`;
  } else if (difficulty === 'Easy') {
    mul = randInt(rng, 2, 3);
    add = 0;
    ruleLabel = `${outputWord} = ${inputWord} × ${mul}`;
  } else if (difficulty === 'Medium') {
    mul = randInt(rng, 2, 4);
    add = randInt(rng, 1, 5);
    ruleLabel = `${outputWord} = ${mul} × ${inputWord} + ${add}`;
  } else if (difficulty === 'Hard') {
    mul = randInt(rng, 2, 4);
    add = -randInt(rng, 1, 4);
    ruleLabel = `${outputWord} = ${mul} × ${inputWord} − ${Math.abs(add)}`;
  } else if (difficulty === 'Expert') {
    mode = 'square';
    add = randInt(rng, 1, 6);
    ruleLabel = `${outputWord} = ${inputWord}² + ${add}`;
  } else {
    mode = 'step';
    mul = randInt(rng, 2, 3);
    add = randInt(rng, 1, 4);
    ruleLabel = `${outputWord} = ${inputWord} × (${inputWord} + ${mul}) + ${add}`;
  }

  const evalFn = (x: number): number => {
    if (mode === 'square') return x * x + add;
    if (mode === 'step') return x * (x + mul) + add;
    return mul * x + add;
  };

  const sampleInputs = procedural
    ? [randInt(rng, 2, 3), 4, randInt(rng, 5, 6)]
    : difficulty === 'Beginner' ? [2, 4, 6] : [2, 3, 5];
  const testInput = procedural ? randInt(rng, 7, 12) : difficulty === 'Beginner' ? 8 : randInt(rng, 6, 8);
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
      ? `Jika masukan = ${testInput}, berapa hasil yang keluar dari mesin?`
      : `If input = ${testInput}, what output rolls out of the factory machine?`,
    interaction: 'slot_fill',
    choices,
    correctAnswer: String(answer),
    hints: isId
      ? [
          `Bandingkan setiap angka masukan dengan keluaran pada contoh mesin.`,
          mode === 'linear'
            ? `Perhatikan perubahan keluaran ketika masukan berubah. Cari hubungan yang tetap antara perubahan keduanya.`
            : `Bandingkan pola pertumbuhan keluaran dengan perubahan masukan; pertimbangkan perkalian masukan dengan dirinya sendiri.`,
          mode === 'linear'
            ? `Gunakan dua contoh untuk mencari faktor pengali. Periksa apakah masih ada penyesuaian tetap pada keluaran.`
            : `Coba kurangi hasil dugaanmu dari keluaran contoh dan periksa pola sisa sebelum memasukkan angka baru.`,
        ]
      : [
          `Compare each input with its output in the machine examples.`,
          mode === 'linear'
            ? `Watch how the output changes when the input changes. Look for a steady relationship between those changes.`
            : `Compare output growth with input growth; consider multiplying an input by itself.`,
          mode === 'linear'
            ? `Use two examples to find a multiplier. Check whether the output also needs a constant adjustment.`
            : `Subtract your proposed intermediate result from each sample output and check the remaining pattern before using the new input.`,
        ],
    explanation: isId
      ? `Mesin menggunakan aturan ${ruleLabel}. Dengan input ${testInput}, hasilnya ${answer}.`
      : `The machine applies ${ruleLabel}. For input ${testInput}, the result is ${answer}.`,
    visualSteps: [
      ...examples.map((e) => `${e.input} → ${e.output}`),
      `${isId ? 'Aturan' : 'Rule'}: ${ruleLabel}`,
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
