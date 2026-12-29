import { levelToDifficulty } from '../../core/catalog';
import { createSeededRng, hashString, pickOne, randInt, shuffleWithRng } from '../../core/rng';
import { LocaleCode, PuzzleInstance } from '../../core/types';

const ITEMS_EN = [
  { name: 'Apple Basket', color: '#F27158' },
  { name: 'Honey Jar', color: '#F4B92E' },
  { name: 'Mint Tea', color: '#38C693' },
  { name: 'Berry Tart', color: '#8E74F2' },
  { name: 'Toy Boat', color: '#3F9DF2' },
];
const ITEMS_ID = [
  { name: 'Keranjang Apel', color: '#F27158' },
  { name: 'Toples Madu', color: '#F4B92E' },
  { name: 'Teh Mint', color: '#38C693' },
  { name: 'Tart Berry', color: '#8E74F2' },
  { name: 'Perahu Mainan', color: '#3F9DF2' },
];

export function generateHappyMarket(
  levelNumber: number,
  locale: LocaleCode = 'en-US',
  customSeed?: number,
): PuzzleInstance {
  const seed = customSeed ?? hashString(`happy_market:${levelNumber}`);
  const rng = createSeededRng(seed);
  const difficulty = levelToDifficulty(Math.min(30, Math.max(1, levelNumber)));
  const isId = locale === 'id-ID';
  const catalog = isId ? ITEMS_ID : ITEMS_EN;

  let marketItems: { name: string; price: number; qty: number; color: string; discountPct?: number }[] = [];
  let targetAmount = 0;
  let paidAmount = 0;
  let marketSplitCount: number | undefined;
  let marketQuestion: 'total' | 'change' | 'discount' | 'split' | 'compare' = 'total';
  let prompt = '';
  let explanation = '';
  let visualSteps: string[] = [];

  if (difficulty === 'Beginner' || difficulty === 'Easy') {
    const itA = catalog[randInt(rng, 0, 2)];
    const itB = catalog[randInt(rng, 3, 4)];
    const pA = randInt(rng, 2, 5) * 5;
    const pB = randInt(rng, 2, 4) * 5;
    const qA = difficulty === 'Beginner' ? 1 : randInt(rng, 1, 2);
    marketItems = [
      { name: itA.name, price: pA, qty: qA, color: itA.color },
      { name: itB.name, price: pB, qty: 1, color: itB.color },
    ];
    targetAmount = pA * qA + pB;
    marketQuestion = 'total';
    prompt = isId
      ? `Bayar total belanjaan dengan tepat (${qA}× ${itA.name} + 1× ${itB.name}).`
      : `Pay the exact basket total (${qA}× ${itA.name} + 1× ${itB.name}).`;
    explanation = isId
      ? `${qA}×${pA} + ${pB} = ${targetAmount} koin.`
      : `${qA}×${pA} + ${pB} = ${targetAmount} coins.`;
    visualSteps = [`${itA.name}: ${qA} × ${pA} = ${qA * pA}`, `${itB.name}: ${pB}`, `Total = ${targetAmount}`];
  } else if (difficulty === 'Medium') {
    // Discount calculation
    const it = pickOne(rng, catalog);
    const pct = pickOne(rng, [10, 20, 25, 50]);
    const base = pct === 25 ? randInt(rng, 2, 6) * 20 : randInt(rng, 3, 9) * 10;
    const discount = Math.round((base * pct) / 100);
    targetAmount = base - discount;
    marketItems = [{ name: it.name, price: base, qty: 1, color: it.color, discountPct: pct }];
    marketQuestion = 'discount';
    prompt = isId
      ? `${it.name} seharga ${base} koin sedang diskon ${pct}%. Berapa harga akhirnya?`
      : `${it.name} costs ${base} coins with ${pct}% off. What is the final price?`;
    explanation = isId
      ? `Diskon ${pct}% dari ${base} adalah ${discount}. Jadi ${base} − ${discount} = ${targetAmount} koin.`
      : `${pct}% of ${base} is ${discount} coins off. So ${base} − ${discount} = ${targetAmount} coins.`;
    visualSteps = isId
      ? [`Harga awal: ${base}`, `Diskon ${pct}%: −${discount}`, `Harga akhir: ${targetAmount}`]
      : [`Base: ${base}`, `${pct}% off: −${discount}`, `Final: ${targetAmount}`];
  } else if (difficulty === 'Hard') {
    // Giving change
    const it = pickOne(rng, catalog);
    const price = randInt(rng, 4, 15) * 5;
    paidAmount = Math.ceil((price + 5) / 20) * 20;
    targetAmount = paidAmount - price;
    marketItems = [{ name: it.name, price, qty: 1, color: it.color }];
    marketQuestion = 'change';
    prompt = isId
      ? `Harga barang ${price} koin. Pembeli membayar ${paidAmount} koin. Berapa kembaliannya?`
      : `An item costs ${price} coins. The shopper pays ${paidAmount}. What is the change?`;
    explanation = isId
      ? `Kembalian = ${paidAmount} − ${price} = ${targetAmount} koin.`
      : `Change = ${paidAmount} − ${price} = ${targetAmount} coins.`;
    visualSteps = isId
      ? [`Dibayar: ${paidAmount}`, `Harga: −${price}`, `Kembalian: ${targetAmount}`]
      : [`Paid: ${paidAmount}`, `Cost: −${price}`, `Change: ${targetAmount}`];
  } else {
    // Expert / Master: split evenly after discount
    const it = pickOne(rng, catalog);
    const friends = pickOne(rng, [2, 3, 4]);
    marketSplitCount = friends;
    const share = randInt(rng, 3, 9) * 5;
    const discountedTotal = friends * share;
    const base = discountedTotal * 2;
    targetAmount = share;
    marketItems = [{ name: it.name, price: base, qty: 1, color: it.color, discountPct: 50 }];
    marketQuestion = 'split';
    prompt = isId
      ? `Paket ${base} koin diskon 50%, lalu dibagi rata untuk ${friends} teman. Berapa bayar per orang?`
      : `A ${base}-coin bundle is 50% off, split evenly by ${friends} friends. How much does each pay?`;
    explanation = isId
      ? `Setelah diskon 50%: ${discountedTotal}. Dibagi ${friends} orang = ${targetAmount} koin/orang.`
      : `After 50% off: ${discountedTotal}. Split by ${friends} friends = ${targetAmount} coins each.`;
    visualSteps = isId
      ? [`Diskon 50% dari ${base} = ${discountedTotal}`, `${discountedTotal} ÷ ${friends} = ${targetAmount} per orang`]
      : [`50% off ${base} = ${discountedTotal}`, `${discountedTotal} ÷ ${friends} = ${targetAmount}`];
  }

  const distractors = new Set<number>();
  for (const off of shuffleWithRng(rng, [-15, -10, -5, 5, 10, 15, 20])) {
    const val = targetAmount + off;
    if (val > 0 && distractors.size < 3) distractors.add(val);
  }
  const choices = shuffleWithRng(rng, [targetAmount, ...Array.from(distractors)]).map((v) => ({
    id: String(v),
    label: `${v}`,
    sublabel: isId ? 'koin' : 'coins',
    value: v,
    color: '#F4B92E',
    shape: 'cylinder' as const,
  }));

  return {
    id: `happy_market:${levelNumber}:${seed}`,
    mode: 'happy_market',
    levelNumber,
    seed,
    difficulty,
    title: isId ? `Pasar Ceria #${levelNumber}` : `Happy Market #${levelNumber}`,
    prompt,
    interaction: 'coin_sum',
    choices,
    correctAnswer: String(targetAmount),
    hints: isId
      ? [
          `Perhatikan jumlah barang, harga satuan, dan jenis pertanyaan pada lapak.`,
          marketQuestion === 'discount'
            ? `Cari bagian harga yang menjadi potongan dengan menggunakan persentase diskon.`
            : marketQuestion === 'change'
              ? `Bandingkan uang yang dibayarkan dengan harga barang yang dibeli.`
              : marketQuestion === 'split'
                ? `Cari apakah biaya perlu disesuaikan terlebih dahulu sebelum dibagi rata.`
                : `Kelompokkan harga satuan dan jumlah untuk setiap jenis barang.`,
          marketQuestion === 'discount'
            ? `Kurangi nilai potongan yang telah kamu hitung dari harga awal, lalu periksa kewajarannya.`
            : marketQuestion === 'change'
              ? `Jumlahkan biaya barang, kemudian kurangi biaya tersebut dari uang yang dibayarkan.`
              : marketQuestion === 'split'
                ? `Setelah mendapatkan biaya keseluruhan yang disesuaikan, bagilah menurut jumlah orang yang tertera.`
                : `Kalikan harga satuan dengan jumlah barang masing-masing, kemudian gabungkan subtotalnya.`,
        ]
      : [
          `Check item quantities, unit prices and what the market question asks.`,
          marketQuestion === 'discount'
            ? `Find the portion of the original price covered by the discount percentage.`
            : marketQuestion === 'change'
              ? `Compare the amount paid with the price of the purchased goods.`
              : marketQuestion === 'split'
                ? `Check whether the cost needs adjustment before dividing it equally.`
                : `Group unit prices and quantities for each type of item.`,
          marketQuestion === 'discount'
            ? `Subtract the discount you calculated from the original price, then check whether the result makes sense.`
            : marketQuestion === 'change'
              ? `Total the cost of the goods, then subtract that cost from the amount paid.`
              : marketQuestion === 'split'
                ? `After finding the adjusted overall cost, divide it according to the number of people shown.`
                : `Multiply each unit price by its quantity, then combine the subtotals.`,
        ],
    explanation,
    visualSteps,
    scoringRule: {
      basePoints: 110 + levelNumber * 5,
      hintPenalty: 15,
      timeBonusMax: 50,
    },
    payload: {
      kind: 'happy_market',
      marketItems,
      coinDenoms: [1, 5, 10, 20, 50],
      targetAmount,
      paidAmount,
      marketQuestion,
      marketSplitCount,
    },
  };
}
