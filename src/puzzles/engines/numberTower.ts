import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

export function generateNumberTower(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`number_tower:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  let towers: number[] = [];
  let missingIndices: number[] = [];
  let patternRule = '';
  let explanation = '';
  let visualSteps: string[] = [];

  const variant = ((levelNumber - 1) % 6) + (customSeed ? randInt(rng, 0, 2) : 0);

  if (difficulty === 'Beginner') {
    const start = randInt(rng, 1, 6);
    const step = variant % 2 === 0 ? randInt(rng, 2, 4) : randInt(rng, 3, 6);
    towers = Array.from({ length: 5 }, (_, i) => start + i * step);
    missingIndices = [4];
    patternRule = `+${step}`;
    explanation = isId
      ? `Setiap menara bertambah ${step} dari menara sebelumnya.`
      : `Each tower grows by +${step} compared to the one before it.`;
    visualSteps = towers.map((v, i) => (i === 0 ? `${v}` : `${towers[i - 1]} + ${step} = ${v}`));
  } else if (difficulty === 'Easy') {
    if (levelNumber % 2 === 0) {
      // Subtraction pattern
      const step = randInt(rng, 2, 5);
      const start = randInt(rng, 24, 42);
      towers = Array.from({ length: 5 }, (_, i) => start - i * step);
      missingIndices = [4];
      patternRule = `-${step}`;
      explanation = isId
        ? `Setiap menara berkurang ${step} langkah demi langkah.`
        : `Each tower steps down by -${step}.`;
      visualSteps = towers.map((v, i) => (i === 0 ? `${v}` : `${towers[i - 1]} − ${step} = ${v}`));
    } else {
      // Middle missing slot addition
      const start = randInt(rng, 2, 10);
      const step = randInt(rng, 3, 7);
      towers = Array.from({ length: 5 }, (_, i) => start + i * step);
      missingIndices = [2];
      patternRule = `+${step}`;
      explanation = isId
        ? `Jarak antar menara tetap +${step}, jadi nilai tengahnya adalah ${towers[1]} + ${step} = ${towers[2]}.`
        : `The step is steady (+${step}), so the middle tower is ${towers[1]} + ${step} = ${towers[2]}.`;
      visualSteps = towers.map((v, i) => (i === 0 ? `${v}` : `+${step} → ${v}`));
    }
  } else if (difficulty === 'Medium') {
    if (levelNumber % 3 === 0) {
      // Multiplication
      const base = randInt(rng, 1, 3);
      const mul = randInt(rng, 2, 3);
      towers = Array.from({ length: 5 }, (_, i) => base * Math.pow(mul, i));
      missingIndices = [4];
      patternRule = `×${mul}`;
      explanation = isId
        ? `Setiap menara dikalikan ${mul} dari sebelumnya.`
        : `Every tower multiplies by ×${mul} from the previous tower.`;
      visualSteps = towers.map((v, i) => (i === 0 ? `${v}` : `${towers[i - 1]} × ${mul} = ${v}`));
    } else {
      // Division descending
      const div = randInt(rng, 2, 3);
      const end = randInt(rng, 2, 4);
      towers = Array.from({ length: 4 }, (_, i) => end * Math.pow(div, 3 - i));
      missingIndices = [3];
      patternRule = `÷${div}`;
      explanation = isId
        ? `Tinggi menara dibagi ${div} setiap pindah ke kanan.`
        : `Each tower is divided by ÷${div} moving left to right.`;
      visualSteps = towers.map((v, i) => (i === 0 ? `${v}` : `${towers[i - 1]} ÷ ${div} = ${v}`));
    }
  } else if (difficulty === 'Hard') {
    if (levelNumber % 2 === 0) {
      // Alternating +a, +b
      const a = randInt(rng, 2, 5);
      const b = randInt(rng, 6, 9);
      let cur = randInt(rng, 2, 8);
      towers = [cur];
      for (let i = 1; i < 6; i++) {
        cur += i % 2 === 1 ? a : b;
        towers.push(cur);
      }
      missingIndices = [5];
      patternRule = `+${a}, +${b}`;
      explanation = isId
        ? `Pola bertambah bergantian: +${a}, lalu +${b}.`
        : `The rule alternates adding +${a}, then +${b}.`;
      visualSteps = towers.map((v, i) => (i === 0 ? `${v}` : `+${i % 2 === 1 ? a : b} → ${v}`));
    } else {
      // Square numbers shifted
      const offset = randInt(rng, 0, 5);
      towers = Array.from({ length: 5 }, (_, i) => (i + 1) * (i + 1) + offset);
      missingIndices = [4];
      patternRule = `n²+${offset}`;
      explanation = isId
        ? `Menara mengikuti bilangan kuadrat (1², 2², 3², 4², 5²) ditambah ${offset}.`
        : `The heights follow squares (1², 2², 3², 4², 5²) plus ${offset}.`;
      visualSteps = towers.map((v, i) => `${i + 1}² + ${offset} = ${v}`);
    }
  } else if (difficulty === 'Expert') {
    // Stepped difference (+2, +4, +6, +8...)
    const start = randInt(rng, 2, 9);
    const inc = randInt(rng, 2, 3);
    const baseDiff = randInt(rng, 1, 3);
    towers = [start];
    let diff = baseDiff;
    for (let i = 1; i < 5; i++) {
      towers.push(towers[i - 1] + diff);
      diff += inc;
    }
    missingIndices = [4];
    patternRule = `+${baseDiff}, +${baseDiff + inc}, +${baseDiff + inc * 2}...`;
    explanation = isId
      ? `Selisih antar menara terus membesar +${inc} setiap langkah.`
      : `The jump between towers grows by +${inc} each step.`;
    visualSteps = towers.map((v, i) =>
      i === 0 ? `${v}` : `${towers[i - 1]} + ${baseDiff + (i - 1) * inc} = ${v}`,
    );
  } else {
    // Master: Fibonacci-like two-variable recurrence
    const a = randInt(rng, 2, 5);
    const b = randInt(rng, 3, 7);
    towers = [a, b];
    for (let i = 2; i < 6; i++) {
      towers.push(towers[i - 1] + towers[i - 2]);
    }
    missingIndices = [5];
    patternRule = 'prev + prev2';
    explanation = isId
      ? `Setiap menara adalah jumlah dari dua menara tepat sebelumnya.`
      : `Each tower equals the sum of the two towers just before it.`;
    visualSteps = towers.map((v, i) =>
      i < 2 ? `${v}` : `${towers[i - 2]} + ${towers[i - 1]} = ${v}`,
    );
  }

  const targetVal = towers[missingIndices[0]];
  const distractors = new Set<number>();
  const offsets = [-3, -2, -1, 1, 2, 3, 4, 5, -4, 6, 8];
  const shuffledOff = shuffleWithRng(rng, offsets);
  for (const off of shuffledOff) {
    const candidate = targetVal + off;
    if (candidate > 0 && candidate !== targetVal && distractors.size < 3) {
      distractors.add(candidate);
    }
  }
  const choiceValues = shuffleWithRng(rng, [targetVal, ...Array.from(distractors)]);
  const choices = choiceValues.map((v) => ({
    id: String(v),
    label: String(v),
    value: v,
    color: '#F4B92E',
    shape: 'cube' as const,
  }));

  const seqText = towers.map((v, i) => (missingIndices.includes(i) ? '?' : String(v))).join(', ');

  return {
    id: `number_tower:${levelNumber}:${seed}`,
    mode: 'number_tower',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Menara Angka #${levelNumber}` : `Number Tower #${levelNumber}`,
    prompt: isId
      ? `Pilih cube yang melengkapi deret menara: ${seqText}`
      : `Pick the cube that completes the tower sequence: ${seqText}`,
    interaction: 'slot_fill',
    choices,
    correctAnswer: String(targetVal),
    hints: isId
      ? [
          `Bandingkan angka pada menara yang terlihat dan perhatikan posisi yang kosong.`,
          difficulty === 'Medium'
            ? `Bandingkan perbandingan antara dua angka yang bersebelahan. Periksa apakah hasilnya tetap.`
            : difficulty === 'Master'
              ? `Periksa hubungan sebuah menara dengan beberapa menara tepat sebelumnya.`
              : `Catat selisih antara menara yang bersebelahan dan perhatikan bagaimana selisih itu berubah.`,
          difficulty === 'Master'
            ? `Coba gabungkan dua nilai sebelumnya dengan operasi dasar, lalu uji pada beberapa menara yang sudah terlihat.`
            : difficulty === 'Expert'
              ? `Bandingkan selisih antar lompatan angka, lalu gunakan urutan lompatan itu untuk menguji pilihanmu.`
              : `Ujilah aturan yang kamu temukan pada lebih dari satu pasangan sebelum mengisi ruang kosong.`,
        ]
      : [
          `Compare the visible tower values and locate the empty position.`,
          difficulty === 'Medium'
            ? `Compare the ratio of adjacent visible numbers. Check whether it stays constant.`
            : difficulty === 'Master'
              ? `Look for a relationship between a tower and the towers immediately before it.`
              : `List the gaps between adjacent visible towers and see how those gaps change.`,
          difficulty === 'Master'
            ? `Try combining two preceding values using a basic operation, then test it on several visible towers.`
            : difficulty === 'Expert'
              ? `Compare the gaps between the number jumps, then use their sequence to test a candidate.`
              : `Test your proposed rule against more than one pair before filling the gap.`,
        ],
    explanation,
    visualSteps,
    scoringRule: {
      basePoints: 100 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 50,
    },
    payload: {
      kind: 'number_tower',
      towers,
      missingIndices,
      patternRule,
    },
  };
}
