import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

type Block = { x: number; y: number; z: number; color: string };

const PRESETS: { name: string; blocks: Block[] }[] = [
  {
    name: 'L-Step',
    blocks: [
      { x: 0, y: 0, z: 0, color: '#7C6CF2' },
      { x: 1, y: 0, z: 0, color: '#38C693' },
      { x: 0, y: 1, z: 0, color: '#F4B92E' },
      { x: 0, y: 2, z: 0, color: '#F27158' },
    ],
  },
  {
    name: 'Corner Chair',
    blocks: [
      { x: 0, y: 0, z: 0, color: '#7C6CF2' },
      { x: 1, y: 0, z: 0, color: '#38C693' },
      { x: 0, y: 0, z: 1, color: '#3F9DF2' },
      { x: 0, y: 1, z: 0, color: '#F4B92E' },
      { x: 0, y: 2, z: 0, color: '#F27158' },
    ],
  },
  {
    name: 'Mini Arch',
    blocks: [
      { x: -1, y: 0, z: 0, color: '#38C693' },
      { x: 1, y: 0, z: 0, color: '#38C693' },
      { x: -1, y: 1, z: 0, color: '#3F9DF2' },
      { x: 1, y: 1, z: 0, color: '#3F9DF2' },
      { x: -1, y: 2, z: 0, color: '#F4B92E' },
      { x: 0, y: 2, z: 0, color: '#F27158' },
      { x: 1, y: 2, z: 0, color: '#F4B92E' },
    ],
  },
  {
    name: 'Pyramid Stack',
    blocks: [
      { x: 0, y: 0, z: 0, color: '#8E74F2' },
      { x: 1, y: 0, z: 0, color: '#38C693' },
      { x: -1, y: 0, z: 0, color: '#38C693' },
      { x: 0, y: 0, z: 1, color: '#3F9DF2' },
      { x: 0, y: 0, z: -1, color: '#3F9DF2' },
      { x: 0, y: 1, z: 0, color: '#F4B92E' },
    ],
  },
  {
    name: 'Twist Tower',
    blocks: [
      { x: 0, y: 0, z: 0, color: '#7C6CF2' },
      { x: 1, y: 0, z: 0, color: '#7C6CF2' },
      { x: 1, y: 1, z: 0, color: '#38C693' },
      { x: 1, y: 1, z: 1, color: '#F4B92E' },
      { x: 0, y: 1, z: 1, color: '#F27158' },
      { x: 0, y: 2, z: 1, color: '#3F9DF2' },
      { x: 0, y: 2, z: 0, color: '#38C693' },
    ],
  },
];

export function generateShapeMystery(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
  procedural = false,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`shape_mystery:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  const preset = PRESETS[(levelNumber - 1) % PRESETS.length];
  const extraCount = difficulty === 'Hard' ? 1 : difficulty === 'Expert' ? 2 : difficulty === 'Master' ? 3 : 0;
  const blocks: Block[] = procedural ? [] : [...preset.blocks];
  const palette = ['#38C693', '#F4B92E', '#F27158', '#3F9DF2', '#8E74F2'];

  // Add deterministic non-overlapping extra blocks for higher difficulties
  let attempt = 0;
  while (!procedural && blocks.length < preset.blocks.length + extraCount && attempt < 20) {
    attempt++;
    const base = blocks[randInt(rng, 0, blocks.length - 1)];
    const dirs = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    const [dx, dy, dz] = dirs[randInt(rng, 0, dirs.length - 1)];
    const nx = base.x + dx;
    const ny = Math.max(0, base.y + dy);
    const nz = base.z + dz;
    if (!blocks.some((b) => b.x === nx && b.y === ny && b.z === nz)) {
      blocks.push({ x: nx, y: ny, z: nz, color: palette[blocks.length % palette.length] });
    }
  }

  if (procedural) {
    // Grow connected columns, with no floating cubes. Paired columns
    // provide positive symmetry examples as well as asymmetric ones.
    const symmetric = levelNumber % 2 !== 0 && rng() < .5;
    const heightLimit = levelNumber <= 10 ? 2 : 3;
    const column = (x: number, z: number, height: number) => {
      for (let y = 0; y < height; y++) blocks.push({ x, y, z, color: palette[blocks.length % palette.length] });
    };
    column(0, 0, randInt(rng, 1, heightLimit));
    const a = randInt(rng, 1, heightLimit);
    column(-1, 0, a);
    column(1, 0, symmetric ? a : randInt(rng, 1, heightLimit));
    const z = rng() < .5 ? 1 : -1;
    column(0, z, randInt(rng, 1, heightLimit));
    if (levelNumber > 5) {
      const side = randInt(rng, 0, 1);
      column(-1, z, side);
      column(1, z, symmetric ? side : 1-side);
    }
    if (levelNumber > 15) column(0, -z, randInt(rng, 1, heightLimit));
  }

  const task = levelNumber % 2 === 0 ? 'count_cubes' : 'symmetry';
  let prompt = '';
  let correctAnswer = '';
  let choices: PuzzleInstance['choices'] = [];
  let explanation = '';

  if (task === 'count_cubes') {
    const count = blocks.length;
    correctAnswer = String(count);
    prompt = isId
      ? `Putar struktur 3D untuk menghitung seluruh cube penyusunnya!`
      : `Orbit the 3D sculpture and count every single unit cube!`;
    const vals = shuffleWithRng(rng, [count, count + 1, Math.max(2, count - 1), count + 2]);
    choices = Array.from(new Set(vals)).slice(0, 4).map((v) => ({
      id: String(v),
      label: isId ? `${v} kubus` : `${v} cubes`,
      value: v,
      color: '#7C6CF2',
      shape: 'cube' as const,
    }));
    explanation = isId
      ? `Jika dihitung per lapisan tinggi, totalnya ${count} cube unit.`
      : `Counting layer by layer from base to top gives ${count} unit cubes.`;
  } else {
    // Check exact X-axis reflection symmetry
    const isSym = blocks.every((b) => blocks.some((o) => o.x === -b.x && o.y === b.y && o.z === b.z));
    correctAnswer = isSym ? 'sym' : 'asym';
    prompt = isId
      ? `Apakah struktur 3D ini simetris kiri-kanan (sumbu X)?`
      : `Is this 3D sculpture mirror-symmetric across the left/right center line?`;
    choices = [
      { id: 'sym', label: isId ? 'Ya, Simetris' : 'Yes, Symmetric', color: '#38C693', shape: 'cube' as const },
      { id: 'asym', label: isId ? 'Tidak Simetris' : 'No, Asymmetric', color: '#F27158', shape: 'pyramid' as const },
    ];
    explanation = isSym
      ? isId
        ? `Setiap cube di sisi kiri memiliki pasangan tepat di sisi kanan.`
        : `Every block on the left has an exact matching mirror block on the right.`
      : isId
        ? `Ada cube yang tidak memiliki pasangan cermin di sisi seberangnya.`
        : `At least one block lacks a matching mirror block on the opposite side.`;
  }

  return {
    id: `shape_mystery:${levelNumber}:${seed}`,
    mode: 'shape_mystery',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Misteri Bentuk #${levelNumber}` : `Shape Mystery #${levelNumber}`,
    prompt,
    interaction: 'rotate_match',
    choices,
    correctAnswer,
    hints: isId
      ? [
          `Putar model untuk mengamati bagian depan, samping, dan belakang.`,
          task === 'count_cubes'
            ? `Pisahkan model menjadi lapisan horizontal dan hitung setiap lapisan secara terpisah.`
            : `Bayangkan bidang cermin yang melewati garis tengah model, lalu bandingkan posisi kubus di kedua sisi.`,
          `Periksa kembali lapisan yang terhalang atau pasangan posisi pada sisi berlawanan sebelum menentukan pilihan.`,
        ]
      : [
          `Rotate the model to inspect the front, sides and back.`,
          task === 'count_cubes'
            ? `Separate the model into horizontal layers and count each layer individually.`
            : `Imagine a mirror plane through the center line and compare the cubes on opposite sides.`,
          `Recheck hidden layers or matching positions on opposite sides before choosing.`,
        ],
    explanation,
    visualSteps: [
      `Base layer cubes: ${blocks.filter((b) => b.y === 0).length}`,
      `Upper layer cubes: ${blocks.filter((b) => b.y > 0).length}`,
      `Total: ${blocks.length}`,
    ],
    scoringRule: {
      basePoints: 120 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 55,
    },
    payload: {
      kind: 'shape_mystery',
      shapeBlocks: blocks,
      shapeTask: task,
      shapeTargetRotY: randInt(rng, 0, 3) * (Math.PI / 2),
    },
  };
}
