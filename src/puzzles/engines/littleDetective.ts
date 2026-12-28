import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

interface MysteryCase {
  titleEn: string;
  titleId: string;
  cluesEn: { speaker: string; color: string; statement: string }[];
  cluesId: { speaker: string; color: string; statement: string }[];
  questionEn: string;
  questionId: string;
  optionsEn: string[];
  optionsId: string[];
  answerIndex: number;
  explanationEn: string;
  explanationId: string;
  insufficient?: boolean;
}

const CASES: MysteryCase[] = [
  {
    titleEn: 'The Missing Berry Tart',
    titleId: 'Tart Berry yang Hilang',
    cluesEn: [
      { speaker: 'Piko', color: '#38C693', statement: 'I saw the tart intact at 2:00 PM.' },
      { speaker: 'Momo', color: '#F27158', statement: 'I was watering the garden from 1:50 to 2:20 PM.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'I took the tart to the fridge so it would stay cool!' },
    ],
    cluesId: [
      { speaker: 'Piko', color: '#38C693', statement: 'Aku melihat tart masih utuh pukul 14.00.' },
      { speaker: 'Momo', color: '#F27158', statement: 'Aku menyiram taman pukul 13.50 sampai 14.20.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'Aku menaruh tart di kulkas agar tetap dingin!' },
    ],
    questionEn: 'Where is the berry tart right now?',
    questionId: 'Di mana tart berry itu sekarang?',
    optionsEn: ['In the fridge', 'In the garden', 'On the train', 'Not enough info'],
    optionsId: ['Di dalam kulkas', 'Di taman', 'Di kereta', 'Belum cukup informasi'],
    answerIndex: 0,
    explanationEn: 'Bibi clearly stated she placed the berry tart in the fridge.',
    explanationId: 'Bibi langsung menjelaskan bahwa ia menaruh tart di dalam kulkas.',
  },
  {
    titleEn: 'Who Arrived First?',
    titleId: 'Siapa yang Datang Pertama?',
    cluesEn: [
      { speaker: 'Lumi', color: '#8E74F2', statement: 'I arrived right after Nilo.' },
      { speaker: 'Nilo', color: '#3F9DF2', statement: 'Piko was already here when I walked in.' },
      { speaker: 'Piko', color: '#38C693', statement: 'I opened the lantern gate before anyone else.' },
    ],
    cluesId: [
      { speaker: 'Lumi', color: '#8E74F2', statement: 'Aku datang tepat setelah Nilo.' },
      { speaker: 'Nilo', color: '#3F9DF2', statement: 'Piko sudah ada saat aku masuk.' },
      { speaker: 'Piko', color: '#38C693', statement: 'Aku membuka gerbang sebelum siapa pun datang.' },
    ],
    questionEn: 'Who arrived first?',
    questionId: 'Siapa yang tiba paling awal?',
    optionsEn: ['Piko', 'Nilo', 'Lumi', 'Not enough info'],
    optionsId: ['Piko', 'Nilo', 'Lumi', 'Belum cukup informasi'],
    answerIndex: 0,
    explanationEn: 'Piko opened the gate first, then Nilo arrived, then Lumi.',
    explanationId: 'Urutannya adalah Piko → Nilo → Lumi.',
  },
  {
    titleEn: 'The Locked Blue Box',
    titleId: 'Kotak Biru Terkunci',
    cluesEn: [
      { speaker: 'Momo', color: '#F27158', statement: 'The key is either in the shed or the café.' },
      { speaker: 'Nilo', color: '#3F9DF2', statement: 'I checked the café—only menus and teacups there.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'The box has a tiny star sticker on it.' },
    ],
    cluesId: [
      { speaker: 'Momo', color: '#F27158', statement: 'Kuncinya ada di gudang atau di kafe.' },
      { speaker: 'Nilo', color: '#3F9DF2', statement: 'Aku sudah cek kafe—tidak ada kunci di sana.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'Kotaknya memiliki stiker bintang kecil.' },
    ],
    questionEn: 'Where is the key?',
    questionId: 'Di mana letak kuncinya?',
    optionsEn: ['In the shed', 'In the café', 'Under the bridge', 'Not enough info'],
    optionsId: ['Di gudang', 'Di kafe', 'Di bawah jembatan', 'Belum cukup informasi'],
    answerIndex: 0,
    explanationEn: 'Since the key is in the shed or café, and not in the café, it must be in the shed.',
    explanationId: 'Hanya ada dua kemungkinan dan kafe sudah disingkirkan, jadi kunci ada di gudang.',
  },
  {
    titleEn: 'The Mystery Raindrop',
    titleId: 'Misteri Tetesan Air',
    cluesEn: [
      { speaker: 'Piko', color: '#38C693', statement: 'The courtyard floor near the bench is wet.' },
      { speaker: 'Lumi', color: '#8E74F2', statement: 'Momo owns a blue watering can.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'No one saw who was near the bench before noon.' },
    ],
    cluesId: [
      { speaker: 'Piko', color: '#38C693', statement: 'Lantai dekat bangku halaman tampak basah.' },
      { speaker: 'Lumi', color: '#8E74F2', statement: 'Momo punya penyiram tanaman berwarna biru.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'Tidak ada yang melihat siapa di dekat bangku.' },
    ],
    questionEn: 'What caused the puddle?',
    questionId: 'Apa penyebab genangan air tersebut?',
    optionsEn: ['Momo spilled water', 'It definitely rained', 'A pipe burst', 'Not enough info'],
    optionsId: ['Momo menumpahkan air', 'Pasti karena hujan', 'Pipa bocor', 'Belum cukup informasi'],
    answerIndex: 3,
    explanationEn: 'Owning a watering can is not proof. Without direct evidence, there is not enough info.',
    explanationId: 'Memiliki penyiram bukan bukti. Tanpa bukti langsung, jawabannya belum cukup informasi.',
    insufficient: true,
  },
  {
    titleEn: 'The Tallest Sunflower',
    titleId: 'Bunga Matahari Tertinggi',
    cluesEn: [
      { speaker: 'Piko', color: '#38C693', statement: 'My flower is taller than Momo’s.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'My flower is taller than Piko’s.' },
      { speaker: 'Momo', color: '#F27158', statement: 'Mine is bright yellow!' },
    ],
    cluesId: [
      { speaker: 'Piko', color: '#38C693', statement: 'Bungaku lebih tinggi dari milik Momo.' },
      { speaker: 'Bibi', color: '#F4B92E', statement: 'Bungaku lebih tinggi dari milik Piko.' },
      { speaker: 'Momo', color: '#F27158', statement: 'Bungaku berwarna kuning cerah!' },
    ],
    questionEn: 'Whose sunflower is the tallest?',
    questionId: 'Bunga matahari milik siapa yang paling tinggi?',
    optionsEn: ['Bibi', 'Piko', 'Momo', 'Not enough info'],
    optionsId: ['Bibi', 'Piko', 'Momo', 'Belum cukup informasi'],
    answerIndex: 0,
    explanationEn: 'Bibi > Piko > Momo, so Bibi has the tallest sunflower.',
    explanationId: 'Urutannya Bibi > Piko > Momo, jadi bunga Bibi paling tinggi.',
  },
  {
    titleEn: 'The Quiet Lantern',
    titleId: 'Lentera yang Padam',
    cluesEn: [
      { speaker: 'Nilo', color: '#3F9DF2', statement: 'Only the wind or switching it off turns the lantern off.' },
      { speaker: 'Lumi', color: '#8E74F2', statement: 'There was zero wind inside the closed glass porch.' },
      { speaker: 'Piko', color: '#38C693', statement: 'The porch window stayed latched shut.' },
    ],
    cluesId: [
      { speaker: 'Nilo', color: '#3F9DF2', statement: 'Hanya angin atau sakelar yang bisa memadamkan lentera.' },
      { speaker: 'Lumi', color: '#8E74F2', statement: 'Tidak ada angin di dalam beranda kaca tertutup.' },
      { speaker: 'Piko', color: '#38C693', statement: 'Jendela beranda terkunci rapat.' },
    ],
    questionEn: 'How did the lantern turn off?',
    questionId: 'Bagaimana lentera itu padam?',
    optionsEn: ['It was switched off', 'A strong gust blew it', 'It floated away', 'Not enough info'],
    optionsId: ['Sakelarnya dimatikan', 'Tertiups angin kencang', 'Terbang terbawa angin', 'Belum cukup informasi'],
    answerIndex: 0,
    explanationEn: 'Because no wind could enter the closed porch, the lantern must have been switched off.',
    explanationId: 'Karena tidak ada angin yang masuk, pasti lentera dimatikan lewat sakelar.',
  },
];

export function generateLittleDetective(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`little_detective:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  // Pick one of our clean logical case templates and vary speaker color/order deterministically
  const template = CASES[(levelNumber - 1 + (customSeed ? 1 : 0)) % CASES.length];
  const clues = isId ? template.cluesId : template.cluesEn;
  const opts = isId ? template.optionsId : template.optionsEn;
  const correctLabel = opts[template.answerIndex];
  const positions = [
    { x: -2.2, z: -0.6 },
    { x: 0, z: -1.1 },
    { x: 2.2, z: -0.6 },
  ];
  const evidence = clues.map((c, i) => ({
    id: `ev_${i}`,
    speaker: c.speaker,
    color: c.color,
    statement: c.statement,
    x: positions[i % 3].x,
    z: positions[i % 3].z,
  }));

  const shuffledOpts = shuffleWithRng(rng, opts.map((label, idx) => ({
    id: `opt_${idx}`,
    label,
    color: ['#8E74F2', '#38C693', '#F4B92E', '#F27158'][idx % 4],
    shape: 'sphere' as const,
  })));

  return {
    id: `little_detective:${levelNumber}:${seed}`,
    mode: 'little_detective',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `${template.titleId} #${levelNumber}` : `${template.titleEn} #${levelNumber}`,
    prompt: isId ? template.questionId : template.questionEn,
    interaction: 'multiple_choice',
    choices: shuffledOpts,
    correctAnswer: `opt_${template.answerIndex}`,
    hints: isId
      ? [
          `Baca ketiga kesaksian dan bedakan fakta dengan dugaan.`,
          `Fokus pada petunjuk dari ${clues[0].speaker} dan ${clues[1].speaker}.`,
          template.insufficient
            ? `Tanyakan: apakah ada bukti langsung yang membuktikan satu penyebab pasti?`
            : `Gabungkan fakta untuk menyingkirkan opsi yang mustahil.`,
          `Kesimpulan yang paling terbukti: "${correctLabel}".`,
        ]
      : [
          `Read all three statements and separate proven facts from guesses.`,
          `Compare what ${clues[0].speaker} and ${clues[1].speaker} actually observed.`,
          template.insufficient
            ? `Ask yourself: does any clue directly prove a single cause?`
            : `Combine the facts to eliminate impossible answers.`,
          `The proven conclusion is: "${correctLabel}".`,
        ],
    explanation: isId ? template.explanationId : template.explanationEn,
    visualSteps: clues.map((c) => `${c.speaker}: "${c.statement}"`),
    scoringRule: {
      basePoints: 115 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 50,
    },
    payload: {
      kind: 'little_detective',
      detectiveCaseTitle: isId ? template.titleId : template.titleEn,
      detectiveEvidence: evidence,
      detectiveQuestion: isId ? template.questionId : template.questionEn,
      insufficientInfoAllowed: Boolean(template.insufficient),
    },
  };
}
