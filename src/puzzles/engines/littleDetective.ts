import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

import { deductionCount, makeDeduction } from './detectiveVariants';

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
  deductionEn: [string, string, string];
  deductionId: [string, string, string];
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
    deductionEn: ['Piko confirms the tart was still intact at 2:00 PM. That tells us its earlier condition, not its current location.', 'Momo describes watering the garden. There is no statement that the tart was moved to the garden or to the train.', 'Bibi describes a direct action: moving the tart somewhere cold. Her testimony identifies its location.'],
    deductionId: ['Piko memastikan tart masih utuh pukul 14.00. Ini menjelaskan keadaan sebelumnya, bukan lokasinya sekarang.', 'Momo mengatakan ia menyiram taman. Tidak ada keterangan bahwa tart dibawa ke taman atau kereta.', 'Bibi menjelaskan tindakan langsung: memindahkan tart ke tempat dingin. Kesaksiannya menentukan lokasi tart.'],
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
    deductionEn: ['Lumi arrived after Nilo, so Nilo must be earlier than Lumi.', 'Nilo says Piko was already there when he entered. That places Piko before Nilo.', 'Piko also opened the gate before anyone else. Both statements agree on the order: Piko → Nilo → Lumi.'],
    deductionId: ['Lumi tiba setelah Nilo, sehingga Nilo harus lebih awal daripada Lumi.', 'Nilo mengatakan Piko sudah ada saat ia masuk. Artinya Piko lebih awal daripada Nilo.', 'Piko juga membuka gerbang sebelum siapa pun datang. Kedua kesaksian konsisten dengan urutan Piko → Nilo → Lumi.'],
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
    deductionEn: ['Momo limits the key to two locations: the shed or the café.', 'Nilo checked the café and found no key, so that possibility is eliminated.', 'The star sticker tells us about the box, not the key. Of the original two possibilities, only the unsearched location remains.'],
    deductionId: ['Momo membatasi lokasi kunci menjadi dua: gudang atau kafe.', 'Nilo sudah memeriksa kafe dan tidak menemukan kunci, sehingga kemungkinan kafe gugur.', 'Stiker bintang menjelaskan kotaknya, bukan lokasi kunci. Dari dua kemungkinan awal, hanya tempat yang belum disingkirkan yang tersisa.'],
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
    deductionEn: ['The wet floor is a fact, but it does not identify what made the water spill.', 'Momo owns a watering can. Ownership does not prove that Momo used it near the bench.', 'No one witnessed the cause. Neither rain, a burst pipe, nor a spill is established by the evidence.'],
    deductionId: ['Lantai basah adalah fakta, tetapi tidak menunjukkan dari mana air berasal.', 'Momo memiliki penyiram. Memiliki benda itu tidak membuktikan bahwa Momo menggunakannya di dekat bangku.', 'Tidak ada orang yang menyaksikan penyebabnya. Bukti tidak cukup untuk memastikan hujan, pipa bocor, maupun tumpahan air.'],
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
    deductionEn: ['Piko says his flower is taller than Momo’s: Piko > Momo.', 'Bibi says her flower is taller than Piko’s: Bibi > Piko.', 'Combine both comparisons: Bibi > Piko > Momo. Bright yellow describes color, not height.'],
    deductionId: ['Piko menyatakan bunganya lebih tinggi daripada Momo: Piko > Momo.', 'Bibi menyatakan bunganya lebih tinggi daripada Piko: Bibi > Piko.', 'Gabungkan kedua perbandingan: Bibi > Piko > Momo. Warna kuning cerah tidak menentukan tinggi bunga.'],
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
    deductionEn: ['Nilo states exactly two ways the lantern can go out: wind or the switch.', 'Lumi reports no wind inside the porch. Piko confirms its window stayed shut.', 'Eliminate wind using those two statements. Only the other stated mechanism remains possible.'],
    deductionId: ['Nilo menyatakan hanya ada dua cara lentera padam: angin atau sakelar.', 'Lumi memastikan tidak ada angin di beranda. Piko menguatkannya dengan menyatakan jendela tetap tertutup rapat.', 'Singkirkan kemungkinan angin berdasarkan dua kesaksian itu. Hanya mekanisme lain yang disebut Nilo yang masih mungkin.'],
  },
];

export const detectiveCount = CASES.length + deductionCount;

export function generateLittleDetective(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
  caseIndex?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`little_detective:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';

  // Unversioned saves keep the original mapping for unfinished cases.
  const index = caseIndex ?? (levelNumber - 1 + (customSeed ? 1 : 0)) % CASES.length;
  const template = CASES[index];
  const extra = index >= CASES.length ? makeDeduction(index - CASES.length, locale) : undefined;
  const clues = extra?.clues ?? (isId ? template.cluesId : template.cluesEn);
  const opts = extra?.options ?? (isId ? template.optionsId : template.optionsEn);
  const title = extra?.title ?? (isId ? template.titleId : template.titleEn);
  const question = extra?.question ?? (isId ? template.questionId : template.questionEn);
  const answerIndex = extra?.answer ?? template.answerIndex;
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

  const palette = ['#8E74F2', '#38C693', '#F4B92E', '#F27158'];
  const shuffledOpts = shuffleWithRng(rng, opts.map((label, idx) => ({
    id: `opt_${idx}`,
    label,
    color: palette[idx % 4],
    shape: 'sphere' as const,
  })));
  if (caseIndex !== undefined) shuffledOpts.forEach((opt, i) => { opt.color = palette[i]; });

  return {
    id: `little_detective:${levelNumber}:${seed}`,
    mode: 'little_detective',
    levelNumber,
    seed,
    difficulty,
    title: `${title} #${levelNumber}`,
    prompt: question,
    interaction: 'multiple_choice',
    choices: shuffledOpts,
    correctAnswer: `opt_${answerIndex}`,
    hints: isId
      ? [
          `Baca ketiga kesaksian dan bedakan fakta yang diamati dari dugaan.`,
          `Perhatikan waktu, tempat, serta siapa yang benar-benar melihat kejadian. Bandingkan kesaksian yang saling berkaitan.`,
          `Sebelum memilih, uji apakah setiap kesimpulan didukung oleh bukti dan apakah ada informasi yang masih kurang.`,
        ]
      : [
          `Read all three statements and separate observed facts from guesses.`,
          `Compare times, places and who actually witnessed the event. Connect relevant statements.`,
          `Before choosing, test whether each conclusion is supported by evidence and whether information is missing.`,
        ],
    explanation: extra?.explanation ?? (isId ? template.explanationId : template.explanationEn),
    visualSteps: clues.map((c) => `${c.speaker}: "${c.statement}"`),
    scoringRule: {
      basePoints: 115 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 50,
    },
    payload: {
      kind: 'little_detective',
      detectiveCaseTitle: title,
      detectiveFamily: extra?.family ?? ['testimony','order','elimination','insufficient','order','elimination'][index],
      detectiveEvidence: evidence,
      detectiveQuestion: question,
      insufficientInfoAllowed: Boolean(template?.insufficient),
      detectiveDeduction: extra?.steps ?? (isId ? template.deductionId : template.deductionEn),
    },
  };
}
