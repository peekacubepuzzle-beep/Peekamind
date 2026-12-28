import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

interface WordItem {
  subType: 'synonym' | 'antonym' | 'analogy' | 'category' | 'odd_one_out' | 'definition';
  prompt: string;
  context: string;
  answer: string;
  distractors: string[];
  explanation: string;
}

/**
 * Validated, unambiguous English (US) verbal puzzle bank (30 distinct items).
 */
const BANK_EN: WordItem[] = [
  { subType: 'synonym', prompt: 'Closest meaning to "Joyful"', context: 'She felt joyful after solving the puzzle.', answer: 'Cheerful', distractors: ['Sleepy', 'Angry', 'Quiet'], explanation: 'Joyful and cheerful both describe feeling happy and bright.' },
  { subType: 'antonym', prompt: 'Opposite of "Ancient"', context: 'The village has an ancient stone bridge.', answer: 'Modern', distractors: ['Heavy', 'Tall', 'Dusty'], explanation: 'Ancient means very old, so its opposite is modern.' },
  { subType: 'analogy', prompt: 'Bird is to Nest as Bee is to ___', context: 'A home built by each creature.', answer: 'Hive', distractors: ['Leaf', 'Pond', 'Stone'], explanation: 'Birds live in nests, and bees live in hives.' },
  { subType: 'odd_one_out', prompt: 'Which word does NOT belong?', context: 'Group by type.', answer: 'Hammer', distractors: ['Apple', 'Banana', 'Mango'], explanation: 'Apple, banana, and mango are fruits; hammer is a tool.' },
  { subType: 'category', prompt: 'Which belongs with Violin, Flute, Drum?', context: 'Orchestra group.', answer: 'Piano', distractors: ['Canvas', 'Spoon', 'Bridge'], explanation: 'Piano is a musical instrument just like the others.' },
  { subType: 'synonym', prompt: 'Closest meaning to "Curious"', context: 'Piko is curious about how gears turn.', answer: 'Inquisitive', distractors: ['Careless', 'Tired', 'Silent'], explanation: 'Curious and inquisitive both mean eager to learn.' },
  { subType: 'antonym', prompt: 'Opposite of "Fragile"', context: 'Handle the glass lantern gently; it is fragile.', answer: 'Sturdy', distractors: ['Tiny', 'Clear', 'Shiny'], explanation: 'Fragile breaks easily; sturdy is strong and durable.' },
  { subType: 'analogy', prompt: 'Brush is to Painter as Telescope is to ___', context: 'Tool to professional.', answer: 'Astronomer', distractors: ['Baker', 'Pilot', 'Tailor'], explanation: 'A painter uses a brush, and an astronomer uses a telescope.' },
  { subType: 'definition', prompt: 'A drawing that explains how a place is laid out:', context: 'Used by travelers and explorers.', answer: 'Map', distractors: ['Poem', 'Menu', 'Recipe'], explanation: 'A map visually shows roads, landmarks, and directions.' },
  { subType: 'odd_one_out', prompt: 'Which word does NOT belong?', context: 'Think about seasons and weather.', answer: 'Lantern', distractors: ['Rain', 'Snow', 'Wind'], explanation: 'Rain, snow, and wind are weather; a lantern is an object.' },
  { subType: 'synonym', prompt: 'Closest meaning to "Swift"', context: 'The delivery van took a swift shortcut.', answer: 'Rapid', distractors: ['Narrow', 'Loud', 'Heavy'], explanation: 'Swift and rapid both mean fast or quick.' },
  { subType: 'antonym', prompt: 'Opposite of "Expand"', context: 'Balloons expand when filled with air.', answer: 'Shrink', distractors: ['Float', 'Brighten', 'Spin'], explanation: 'Expand means grow larger; shrink means become smaller.' },
  { subType: 'analogy', prompt: 'Page is to Book as Petal is to ___', context: 'Part to whole relationship.', answer: 'Flower', distractors: ['Branch', 'Soil', 'Cloud'], explanation: 'Pages make up a book, and petals make up a flower.' },
  { subType: 'category', prompt: 'Which belongs with Compass, Anchor, Sail?', context: 'Voyage group.', answer: 'Rudder', distractors: ['Pillow', 'Pencil', 'Oven'], explanation: 'Rudder is a boat part used for steering at sea.' },
  { subType: 'synonym', prompt: 'Closest meaning to "Serene"', context: 'The morning garden was peaceful and serene.', answer: 'Calm', distractors: ['Crowded', 'Noisy', 'Bright'], explanation: 'Serene means calm, peaceful, and untroubled.' },
  { subType: 'antonym', prompt: 'Opposite of "Scarce"', context: 'Water is scarce in the driest desert.', answer: 'Abundant', distractors: ['Shallow', 'Cold', 'Hidden'], explanation: 'Scarce means rare or hard to find; abundant means plentiful.' },
  { subType: 'analogy', prompt: 'Frost is to Winter as Bloom is to ___', context: 'Signature of each season.', answer: 'Spring', distractors: ['Midnight', 'Valley', 'Harbor'], explanation: 'Frost characterizes winter, while flowers bloom in spring.' },
  { subType: 'definition', prompt: 'A careful guess tested through observation:', context: 'Common in science labs.', answer: 'Hypothesis', distractors: ['Echo', 'Melody', 'Souvenir'], explanation: 'A hypothesis is a testable explanation before experimenting.' },
  { subType: 'odd_one_out', prompt: 'Which word does NOT belong?', context: 'Geometric shapes.', answer: 'Velvet', distractors: ['Triangle', 'Cube', 'Circle'], explanation: 'Velvet is a fabric; the others are geometric shapes.' },
  { subType: 'synonym', prompt: 'Closest meaning to "Precise"', context: 'The clockmaker made a precise adjustment.', answer: 'Exact', distractors: ['Rough', 'Sudden', 'Playful'], explanation: 'Precise and exact both mean accurate down to fine detail.' },
  { subType: 'antonym', prompt: 'Opposite of "Transparent"', context: 'The glass jar is transparent.', answer: 'Opaque', distractors: ['Round', 'Tall', 'Empty'], explanation: 'Transparent lets light pass through; opaque blocks light.' },
  { subType: 'analogy', prompt: 'Seed is to Tree as Spark is to ___', context: 'Small beginning to larger outcome.', answer: 'Fire', distractors: ['Lake', 'Wind', 'Brick'], explanation: 'A seed grows into a tree; a spark can start a fire.' },
  { subType: 'category', prompt: 'Which belongs with Hexagon, Octagon, Pentagon?', context: 'Polygons.', answer: 'Heptagon', distractors: ['Meter', 'Prism', 'Radius'], explanation: 'Heptagon is a 7-sided flat polygon like the others.' },
  { subType: 'definition', prompt: 'Able to recover quickly from setbacks:', context: 'A positive personal quality.', answer: 'Resilient', distractors: ['Bitter', 'Rigid', 'Drowsy'], explanation: 'Resilient means bouncing back steadily after difficulty.' },
  { subType: 'synonym', prompt: 'Closest meaning to "Candid"', context: 'Her candid feedback helped the team improve.', answer: 'Honest', distractors: ['Secret', 'Delayed', 'Formal'], explanation: 'Candid means truthful, open, and straightforward.' },
  { subType: 'antonym', prompt: 'Opposite of "Temporary"', context: 'They built a temporary wooden ramp.', answer: 'Permanent', distractors: ['Bent', 'Soft', 'Small'], explanation: 'Temporary lasts briefly; permanent lasts indefinitely.' },
  { subType: 'analogy', prompt: 'Conductor is to Orchestra as Captain is to ___', context: 'Leader to group.', answer: 'Crew', distractors: ['Stage', 'Ticket', 'Map'], explanation: 'A conductor leads an orchestra; a captain leads a crew.' },
  { subType: 'odd_one_out', prompt: 'Which word does NOT belong?', context: 'Compare motion verbs.', answer: 'Statue', distractors: ['Sprint', 'Glide', 'Leap'], explanation: 'Sprint, glide, and leap are actions of moving; a statue stands still.' },
  { subType: 'definition', prompt: 'Putting two ideas side by side to note differences:', context: 'Analytical thinking.', answer: 'Contrast', distractors: ['Repeat', 'Whisper', 'Borrow'], explanation: 'To contrast is to compare specifically for differences.' },
  { subType: 'analogy', prompt: 'Overture is to Opera as Prologue is to ___', context: 'Opening section of a work.', answer: 'Novel', distractors: ['Bridge', 'Garden', 'Compass'], explanation: 'An overture opens an opera; a prologue opens a novel.' },
];

/**
 * Separately authored and validated Indonesian (ID-ID) verbal puzzle bank (30 distinct items).
 */
const BANK_ID: WordItem[] = [
  { subType: 'synonym', prompt: 'Persamaan kata dari "Ceria"', context: 'Momo selalu ceria saat menyapa teman.', answer: 'Gembira', distractors: ['Sunyi', 'Lelah', 'Marah'], explanation: 'Ceria dan gembira sama-sama bermakna hati yang senang.' },
  { subType: 'antonym', prompt: 'Lawan kata dari "Kuno"', context: 'Desa itu memiliki jembatan batu kuno.', answer: 'Modern', distractors: ['Berat', 'Tinggi', 'Tua'], explanation: 'Kuno berarti sangat lama; lawannya adalah modern.' },
  { subType: 'analogy', prompt: 'Burung : Sarang = Lebah : ___', context: 'Tempat tinggal hewan.', answer: 'Sarang lebah', distractors: ['Daun', 'Kolam', 'Batu'], explanation: 'Burung tinggal di sarang, lebah tinggal di sarang lebah.' },
  { subType: 'odd_one_out', prompt: 'Kata mana yang TIDAK sekelompok?', context: 'Kelompokkan berdasarkan jenis.', answer: 'Palu', distractors: ['Apel', 'Pisang', 'Mangga'], explanation: 'Apel, pisang, dan mangga adalah buah; palu adalah perkakas.' },
  { subType: 'category', prompt: 'Mana yang sekelompok dengan Biola, Suling, Drum?', context: 'Alat musik.', answer: 'Piano', distractors: ['Kanvas', 'Sendok', 'Jembatan'], explanation: 'Piano termasuk alat musik seperti yang lainnya.' },
  { subType: 'synonym', prompt: 'Persamaan kata dari "Teliti"', context: 'Lumi sangat teliti memeriksa petunjuk.', answer: 'Cermat', distractors: ['Cepat', 'Bising', 'Lupa'], explanation: 'Teliti dan cermat sama-sama berarti hati-hati dan rinci.' },
  { subType: 'antonym', prompt: 'Lawan kata dari "Rapuh"', context: 'Lentera kaca itu sangat rapuh.', answer: 'Kokoh', distractors: ['Kecil', 'Bening', 'Ringan'], explanation: 'Rapuh mudah pecah; lawannya adalah kokoh.' },
  { subType: 'analogy', prompt: 'Kuas : Pelukis = Teleskop : ___', context: 'Alat dan profesinya.', answer: 'Astronom', distractors: ['Koki', 'Pilot', 'Penjahit'], explanation: 'Pelukis memakai kuas, astronom memakai teleskop.' },
  { subType: 'definition', prompt: 'Gambar yang menunjukkan letak jalan dan tempat:', context: 'Dipakai oleh penjelajah.', answer: 'Peta', distractors: ['Puisi', 'Resep', 'Lagu'], explanation: 'Peta menggambarkan lokasi, arah, dan rute.' },
  { subType: 'odd_one_out', prompt: 'Kata mana yang TIDAK sekelompok?', context: 'Perhatikan unsur cuaca.', answer: 'Lentera', distractors: ['Hujan', 'Salju', 'Angin'], explanation: 'Hujan, salju, dan angin adalah cuaca; lentera adalah benda.' },
  { subType: 'synonym', prompt: 'Persamaan kata dari "Tangkas"', context: 'Mobil pengiriman melaju dengan tangkas.', answer: 'Cekatan', distractors: ['Lambat', 'Sempit', 'Kaku'], explanation: 'Tangkas dan cekatan berarti cepat dan terampil.' },
  { subType: 'antonym', prompt: 'Lawan kata dari "Meluas"', context: 'Balon meluas saat diisi udara.', answer: 'Menyusut', distractors: ['Melayang', 'Berputar', 'Bercahaya'], explanation: 'Meluas berarti bertambah besar; lawannya menyusut.' },
  { subType: 'analogy', prompt: 'Halaman : Buku = Kelopak : ___', context: 'Bagian dari keseluruhan.', answer: 'Bunga', distractors: ['Tanah', 'Awan', 'Pagar'], explanation: 'Halaman menyusun buku, kelopak menyusun bunga.' },
  { subType: 'category', prompt: 'Mana yang sekelompok dengan Kompas, Jangkar, Layar?', context: 'Perlengkapan kapal.', answer: 'Kemudi', distractors: ['Bantal', 'Pensil', 'Kompor'], explanation: 'Kemudi adalah bagian kapal untuk mengarahkan laju.' },
  { subType: 'synonym', prompt: 'Persamaan kata dari "Tenteram"', context: 'Taman pagi itu terasa sangat tenteram.', answer: 'Damai', distractors: ['Ramai', 'Gaduh', 'Panas'], explanation: 'Tenteram bermakna tenang dan damai.' },
  { subType: 'antonym', prompt: 'Lawan kata dari "Langka"', context: 'Air langka di padang pasir yang kering.', answer: 'Melimpah', distractors: ['Dangkal', 'Dingin', 'Gelap'], explanation: 'Langka berarti jarang; lawannya melimpah.' },
  { subType: 'analogy', prompt: 'Hujan : Payung = Terik : ___', context: 'Benda pelindung cuaca.', answer: 'Topi', distractors: ['Garpu', 'Roda', 'Kunci'], explanation: 'Payung melindungi dari hujan, topi melindungi dari terik.' },
  { subType: 'definition', prompt: 'Dugaan sementara yang diuji lewat pengamatan:', context: 'Istilah ilmiah.', answer: 'Hipotesis', distractors: ['Gema', 'Melodi', 'Hadiah'], explanation: 'Hipotesis adalah dugaan terukur yang dapat diuji.' },
  { subType: 'odd_one_out', prompt: 'Kata mana yang TIDAK sekelompok?', context: 'Bangun geometri.', answer: 'Beludru', distractors: ['Segitiga', 'Kubus', 'Lingkaran'], explanation: 'Beludru adalah kain; yang lain adalah bentuk geometri.' },
  { subType: 'synonym', prompt: 'Persamaan kata dari "Akurat"', context: 'Pengukuran jam tersebut sangat akurat.', answer: 'Tepat', distractors: ['Kasar', 'Ragu', 'Lama'], explanation: 'Akurat berarti tepat dan sesuai ukuran.' },
  { subType: 'antonym', prompt: 'Lawan kata dari "Transparan"', context: 'Kaca jendela ini transparan.', answer: 'Buram', distractors: ['Bulat', 'Tinggi', 'Kosong'], explanation: 'Transparan tembus cahaya; buram menghalangi pandangan.' },
  { subType: 'analogy', prompt: 'Benih : Pohon = Percikan : ___', context: 'Awal kecil menuju hasil besar.', answer: 'Api', distractors: ['Danau', 'Bata', 'Pasir'], explanation: 'Benih tumbuh jadi pohon; percikan dapat menyalakan api.' },
  { subType: 'category', prompt: 'Mana yang sekelompok dengan Segilima, Segienam, Segidelapan?', context: 'Segibanyak.', answer: 'Segitujuh', distractors: ['Meter', 'Prisma', 'Sudut'], explanation: 'Segitujuh adalah bangun datar bersegi seperti yang lainnya.' },
  { subType: 'definition', prompt: 'Mampu bangkit kembali setelah menghadapi kesulitan:', context: 'Sikap positif.', answer: 'Tangguh', distractors: ['Kaku', 'Cemas', 'Pasif'], explanation: 'Tangguh berarti kuat dan cepat pulih dari tantangan.' },
  { subType: 'synonym', prompt: 'Persamaan kata dari "Jujur"', context: 'Saran yang jujur membantu tim belajar.', answer: 'Tulus', distractors: ['Rahasia', 'Lama', 'Palsu'], explanation: 'Jujur dan tulus menggambarkan keterbukaan tanpa rekayasa.' },
  { subType: 'antonym', prompt: 'Lawan kata dari "Sementara"', context: 'Mereka memasang jembatan kayu sementara.', answer: 'Permanen', distractors: ['Bengkok', 'Lunak', 'Kecil'], explanation: 'Sementara hanya sebentar; permanen bertahan lama.' },
  { subType: 'analogy', prompt: 'Dirigen : Orkestra = Kapten : ___', context: 'Pemimpin dan timnya.', answer: 'Kru', distractors: ['Tiket', 'Panggung', 'Peta'], explanation: 'Dirigen memimpin orkestra; kapten memimpin kru kapal.' },
  { subType: 'odd_one_out', prompt: 'Kata mana yang TIDAK sekelompok?', context: 'Kata kerja gerak.', answer: 'Patung', distractors: ['Berlari', 'Meluncur', 'Melompat'], explanation: 'Tiga lainnya adalah gerak aktif, sedangkan patung diam.' },
  { subType: 'definition', prompt: 'Membandingkan dua hal untuk melihat perbedaannya:', context: 'Berpikir analitis.', answer: 'Kontras', distractors: ['Ulangi', 'Pinjam', 'Bisik'], explanation: 'Kontras menonjolkan perbedaan antar hal.' },
  { subType: 'analogy', prompt: 'Pembuka : Pidato = Prolog : ___', context: 'Bagian awal suatu karya.', answer: 'Novel', distractors: ['Jembatan', 'Taman', 'Kompas'], explanation: 'Prolog merupakan bagian pembuka dari sebuah novel.' },
];

export function generateWordGarden(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`word_garden:${levelNumber}:${locale}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';
  const bank = isId ? BANK_ID : BANK_EN;
  const item = bank[(levelNumber - 1 + (customSeed ? customSeed : 0)) % bank.length];

  const options = shuffleWithRng(rng, [item.answer, ...item.distractors]).map((word, idx) => ({
    id: word,
    label: word,
    color: ['#52C78E', '#F48FB1', '#F4B92E', '#8E74F2'][idx % 4],
    shape: 'flower' as const,
  }));

  return {
    id: `word_garden:${levelNumber}:${seed}`,
    mode: 'word_garden',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Taman Kata #${levelNumber}` : `Word Garden #${levelNumber}`,
    prompt: `${item.prompt}`,
    interaction: 'multiple_choice',
    choices: options,
    correctAnswer: item.answer,
    hints: isId
      ? [
          `Jenis hubungan: ${item.subType.replace('_', ' ')}.`,
          `Konteks: ${item.context}`,
          `Singkirkan dua kata yang jelas berbeda makna.`,
          `Benih kata yang tepat adalah "${item.answer}".`,
        ]
      : [
          `Relationship type: ${item.subType.replace('_', ' ')}.`,
          `Context: ${item.context}`,
          `Rule out two seeds that clearly do not fit the group.`,
          `The blooming answer is "${item.answer}".`,
        ],
    explanation: item.explanation,
    visualSteps: [item.context, `${item.prompt} → ${item.answer}`],
    scoringRule: {
      basePoints: 100 + levelNumber * 4,
      hintPenalty: 12,
      timeBonusMax: 45,
    },
    payload: {
      kind: 'word_garden',
      wordPrompt: item.prompt,
      wordSubType: item.subType,
      wordLocale: locale,
      wordContext: item.context,
    },
  };
}
