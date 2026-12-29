import type { LocaleCode, PuzzleInstance } from './types';
import { evaluateVillageClue } from '../puzzles/engines/logicVillage';
import { routeUnit } from './sceneInteraction';

export interface SolutionStep { title: string; text: string; lines?: string[] }
export interface PuzzleWalkthrough { steps: SolutionStep[]; answer: string; multipleValid?: boolean }

export function formatPuzzleAnswer(puzzle: PuzzleInstance, answer = puzzle.correctAnswer): string {
  if (puzzle.interaction === 'village_assign') {
    return answer.split(',').map(id => puzzle.payload.villagers?.find(v => v.id === id)?.name ?? id).join(' → ');
  }
  const choice = puzzle.choices.find(c => c.id === answer);
  return choice ? [choice.label, choice.sublabel].filter(Boolean).join(' · ') : answer;
}

const signed = (n: number) => n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`;
const plus = (a: number, b: number) => `${a} ${signed(b)} = ${a + b}`;

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) => permutations(items.filter((_, i) => i !== index)).map(rest => [item, ...rest]));
}

/** A local deterministic worked solution. Call only after a correct submission
 * or after the paid explanation entitlement has been verified. No network,
 * no AI calls, and no solution computation in the 3D frame loop. */
export function buildPuzzleWalkthrough(puzzle: PuzzleInstance, locale: LocaleCode, submitted?: string): PuzzleWalkthrough {
  const id = locale === 'id-ID';
  const p = puzzle.payload;
  const tr = (indonesian: string, english: string) => id ? indonesian : english;
  const steps: SolutionStep[] = [];
  const add = (title: string, text: string, lines?: string[]) => steps.push({ title, text, ...(lines?.length ? { lines } : {}) });
  const answer = submitted && (submitted === puzzle.correctAnswer || puzzle.alternativeAnswers?.includes(submitted)) ? submitted : puzzle.correctAnswer;
  let multipleValid = false;
  switch (puzzle.mode) {
    case 'number_tower': {
      const values = p.towers!;
      const missing = new Set(p.missingIndices);
      const m = p.missingIndices![0];
      const rule = p.patternRule!;
      const observed = values.flatMap((v, i) => i > 0 && !missing.has(i) && !missing.has(i - 1) ? [{ a: values[i - 1], b: v, index: i }] : []);
      add(tr('Baca deret', 'Read the sequence'), tr(`Posisi menara yang kosong adalah ke-${m + 1}. Periksa angka yang sudah terlihat.`, `The missing tower is at position ${m + 1}. Inspect the visible numbers.`), [values.map((v, i) => missing.has(i) ? '?' : v).join(' → ')]);
      let calculation = '';
      if (rule.startsWith('n²')) {
        const offset = values[0] - 1;
        add(tr('Kenali bilangan kuadrat', 'Identify the square pattern'), tr(`Kuadrat nomor posisi ditambah nilai tetap ${offset}. Cocokkan pada menara yang terlihat.`, `Square the position number and add the constant ${offset}. Check it against the visible towers.`),
          values.flatMap((v, i) => !missing.has(i) ? [`${i + 1}² + ${offset} = ${v}`] : []));
        calculation = `${m + 1}² + ${offset} = ${(m + 1)**2} + ${offset} = ${values[m]}`;
      } else if (puzzle.difficulty === 'Master') {
        add(tr('Cari hubungan tiga menara', 'Find the three-tower relationship'), tr('Jumlahkan dua angka sebelumnya. Hasilnya cocok dengan menara berikutnya.', 'Add the preceding two numbers. The sum matches the following tower.'),
          values.flatMap((v, i) => i >= 2 && !missing.has(i) ? [`${values[i - 2]} + ${values[i - 1]} = ${v}`] : []));
        calculation = `${values[m - 2]} + ${values[m - 1]} = ${values[m]}`;
      } else if (rule.startsWith('×') || rule.startsWith('÷')) {
        const mul = rule.startsWith('×'), factor = Number(rule.slice(1));
        add(tr('Bandingkan perbandingan', 'Compare ratios'), tr(`Setiap langkah ${mul ? 'dikalikan' : 'dibagi'} ${factor}, bukan ditambah dengan selisih tetap.`, `Every step is ${mul ? 'multiplied' : 'divided'} by ${factor}, rather than a fixed addition.`),
          observed.map(({a,b}) => `${mul ? b : a} ÷ ${mul ? a : b} = ${factor}`));
        calculation = `${values[m - 1]} ${mul ? '×' : '÷'} ${factor} = ${values[m]}`;
      } else {
        const gaps = observed.map(v => v.b - v.a);
        add(tr('Hitung selisih angka', 'Calculate the gaps'), tr('Bandingkan selisih pada pasangan menara yang bersebelahan dan sudah diketahui.', 'Compare the differences between adjacent visible towers.'),
          observed.map(({a,b}) => `${b} − ${a} = ${b-a}`));
        let nextGap = gaps[0];
        let description = tr(`Selisihnya tetap ${nextGap} pada setiap langkah.`, `The gap stays at ${nextGap} on each step.`);
        if (puzzle.difficulty === 'Expert') {
          const increase = gaps[1] - gaps[0];
          nextGap = gaps[gaps.length - 1] + increase;
          description = tr(`Selisih bertambah ${increase} setiap langkah. Selisih berikutnya adalah ${gaps[gaps.length-1]} + ${increase} = ${nextGap}.`, `The gap grows by ${increase} each time. The next gap is ${gaps[gaps.length-1]} + ${increase} = ${nextGap}.`);
        } else if (rule.includes(',')) {
          const [a, b] = gaps;
          nextGap = m % 2 === 1 ? a : b;
          description = tr(`Selisih bergantian ${a} dan ${b}. Langkah ke-${m} memakai ${nextGap}.`, `The gaps alternate between ${a} and ${b}. Step ${m} uses ${nextGap}.`);
        }
        add(tr('Tentukan pola', 'Determine the rule'), description);
        calculation = plus(values[m - 1], nextGap);
      }
      add(tr('Isi posisi yang kosong', 'Fill the missing position'), tr('Terapkan pola yang sama pada posisi yang ditanyakan.', 'Apply the same rule to the missing position.'), [calculation]);
      if (m < values.length - 1) add(tr('Periksa angka sesudahnya', 'Check the following tower'), tr('Angka yang diperoleh juga harus sesuai dengan menara di sebelah kanannya.', 'The calculated value must also fit the tower immediately after it.'), [plus(values[m], values[m + 1] - values[m])]);
      break;
    }
    case 'balance_master': {
      const left = p.leftItems!, right = p.rightItems!;
      const l = left.filter(i => !i.hidden).reduce((s,i)=>s+i.weight,0), r = right.filter(i=>!i.hidden).reduce((s,i)=>s+i.weight,0);
      const lc = left.filter(i=>i.hidden).length, rc = right.filter(i=>i.hidden).length;
      const side = (items: typeof left) => items.map(i => i.hidden ? 'x' : i.weight).join(' + ');
      add(tr('Samakan kedua sisi', 'Set both sides equal'), tr('Timbangan seimbang jika jumlah berat kiri dan kanan sama. Gunakan x untuk berat benda misteri.', 'A balanced scale has equal mass on both pans. Let x represent each unknown weight.'), [`${side(left)} = ${side(right)}`]);
      if (p.knownEquations?.length === 3 && p.knownEquations[0].startsWith('●')) {
        const round = Number(p.knownEquations[0].match(/\d+/)?.[0]);
        const square = right.find(i => i.shape === 'cube')!.weight;
        const extra = r - square - round;
        add(tr('Gunakan persamaan terkait', 'Use the linked equations'), tr('Substitusikan berat lingkaran ke persamaan persegi, lalu gunakan keduanya pada persamaan segitiga.', 'Substitute the circle’s mass in the square equation, then use both in the triangle equation.'), [
          ...p.knownEquations, `■ = ${round} + ${square-round} = ${square}`,
          `▲ = ${square} + ${round}${extra ? ` + ${extra}` : ''} = ${r}`
        ]);
      }
      const count = Math.abs(lc-rc), diff = lc > rc ? r-l : l-r;
      const computed = diff / count;
      add(tr('Pisahkan berat yang belum diketahui', 'Isolate the unknown mass'), tr(`Kurangi berat yang sudah diketahui dari kedua sisi. Tersisa ${count} benda misteri dengan berat total ${diff} kg.`, `Subtract the known weights from both sides. The remaining ${count} unknown weight(s) total ${diff} kg.`), [`${lc > rc ? r : l} − ${lc > rc ? l : r} = ${diff}`, `${count} × x = ${diff}`]);
      add(tr('Hitung berat satu benda', 'Calculate one weight'), tr('Bagi berat total benda misteri dengan jumlah benda identik.', 'Divide the total unknown mass by the number of identical weights.'), [`x = ${diff} ÷ ${count} = ${computed} kg`]);
      add(tr('Uji keseimbangan', 'Check the balance'), tr('Masukkan hasil perhitungan ke kedua piring. Jumlahnya sekarang sama.', 'Substitute the computed value into both pans. The totals now agree.'), [`${l} + ${lc} × ${computed} = ${l+lc*computed} kg`, `${r} + ${rc} × ${computed} = ${r+rc*computed} kg`]);
      break;
    }
    case 'puzzle_train': {
      const cars=p.trainCars!, m=cars.findIndex(c=>c.isMissing);
      add(tr('Susun urutan gerbong', 'Read the carriage order'), tr(`Gerbong ke-${m+1} kosong. Perhatikan muatan yang terlihat dari kiri ke kanan.`, `Carriage ${m+1} is empty. Read the visible cargo from left to right.`), [cars.map(c=>c.isMissing?'?':c.label).join(' → ')]);
      if (cars.some(c=>c.value!==undefined)) {
        const pairs=cars.flatMap((c,i)=>i>0&&!c.isMissing&&!cars[i-1].isMissing?[{a:cars[i-1].value!,b:c.value!}]:[]);
        const gap=pairs[0].b-pairs[0].a;
        add(tr('Temukan selisih angka', 'Find the number step'), tr(`Selisih angka pada pasangan gerbong yang terlihat selalu ${gap}.`, `The difference between visible adjacent cargo numbers is always ${gap}.`), pairs.map(({a,b})=>`${b} − ${a} = ${gap}`));
        add(tr('Terapkan pola', 'Apply the pattern'), tr('Gunakan selisih yang sama pada angka sebelum gerbong kosong.', 'Add that gap to the number immediately before the empty carriage.'), [plus(cars[m-1].value!,gap), ...(m+1<cars.length?[plus(cars[m-1].value!+gap,gap)]:[])]);
      } else {
        const combined=puzzle.choices.some(c=>c.id.includes(':'));
        const period=combined || p.trainRule==='A-B-C-A-B-C'?3:2;
        add(tr('Temukan siklus warna', 'Find the color cycle'), tr(`Warna berulang setiap ${period} gerbong. Gerbong ke-${m+1} harus mengambil warna yang sama dengan gerbong ke-${m+1-period}.`, `The color repeats every ${period} carriages. Carriage ${m+1} must match the color at carriage ${m+1-period}.`), [`#${m+1-period}: ${cars[m-period].label}`]);
        if (combined) add(tr('Temukan siklus bentuk', 'Find the shape cycle'), tr(`Bentuk berulang setiap dua gerbong, sehingga bentuk gerbong ke-${m+1} sama dengan gerbong ke-${m-1}. Gabungkan warna dan bentuk dari kedua rujukan.`, `Shapes repeat every two carriages, so carriage ${m+1} matches the shape at carriage ${m-1}. Combine the color and shape from those two references.`), [`#${m-1}: ${cars[m-2].label}`]);
        else add(tr('Lengkapi muatan', 'Complete the cargo'), tr('Gunakan warna yang mengikuti siklus yang sama, bukan memilih warna secara acak.', 'Use the color that follows the same cycle rather than picking a new color at random.'));
      }
      break;
    }
    case 'logic_village': {
      const villagers=p.villagers!, order=answer.split(',');
      let candidates=permutations(villagers.map(v=>v.id));
      add(tr('Mulai dari semua susunan', 'Start with every possible arrangement'), tr(`Ada ${villagers.length} warga dan jumlah rumah yang sama. Setiap warga hanya boleh menempati satu rumah. Ada ${candidates.length} susunan awal.`, `There are ${villagers.length} villagers and the same number of houses. Each villager occupies exactly one house. There are ${candidates.length} initial arrangements.`));
      for (const clue of p.clues!) {
        const before=candidates.length;
        candidates=candidates.filter(c=>evaluateVillageClue(clue,c));
        add(tr('Terapkan aturan', 'Apply a clue'), clue.text, [tr(`${before} kemungkinan → ${candidates.length} tersisa`, `${before} possibilities → ${candidates.length} remain`)]);
      }
      multipleValid=candidates.length>1;
      add(tr('Periksa susunan yang memenuhi semua aturan', 'Verify an arrangement satisfying all clues'), multipleValid
        ?tr(`Ada ${candidates.length} susunan yang sah. Salah satunya diperiksa di bawah ini.`, `There are ${candidates.length} valid arrangements. The following is one of them.`)
        :tr('Hanya satu susunan yang melewati seluruh aturan. Periksa letak setiap warga.', 'Only one arrangement survives every clue. Check each villager’s position.'),
        order.map((key,i)=>`${p.slots![i]}: ${villagers.find(v=>v.id===key)!.name}`));
      break;
    }
    case 'happy_market': {
      const items=p.marketItems!;
      const base=items.reduce((sum,it)=>sum+it.price*it.qty,0);
      let total=base;
      add(tr('Hitung harga awal', 'Calculate the original cost'), tr('Kalikan harga satuan dengan jumlah barang, lalu jumlahkan biaya semuanya.', 'Multiply each unit price by the item quantity, then add all subtotals.'), [
        ...items.map(it=>`${it.name}: ${it.qty} × ${it.price} = ${it.qty*it.price}`), `${items.map(it=>it.qty*it.price).join(' + ')} = ${base}`
      ]);
      if (p.marketQuestion==='discount'||p.marketQuestion==='split') {
        const pct=items[0].discountPct!, discount=Math.round(base*pct/100);
        add(tr('Hitung potongan harga', 'Calculate the discount'), tr(`Diskon ${pct}% berarti mengambil ${pct} dari setiap 100 bagian harga.`, `A ${pct}% discount removes ${pct} of every 100 parts of the price.`), [`${base} × ${pct} ÷ 100 = ${discount}`]);
        total=base-discount;
        add(tr('Kurangi potongan', 'Subtract the discount'), tr('Harga yang dibayar adalah harga awal dikurangi potongan.', 'The amount to pay is the original price minus the discount.'), [`${base} − ${discount} = ${total}`]);
        if (p.marketQuestion==='split') {
          const people=p.marketSplitCount!;
          add(tr('Bagi rata kepada teman', 'Divide among the friends'), tr(`Bagikan harga setelah diskon kepada ${people} orang secara sama rata.`, `Share the discounted price evenly among ${people} people.`), [`${total} ÷ ${people} = ${total/people}`]);
          total/=people;
        }
      } else if (p.marketQuestion==='change') {
        add(tr('Cari sisa pembayaran', 'Calculate the change'), tr('Kembalian diperoleh dengan mengurangi total belanja dari uang yang dibayarkan.', 'Change is the money paid minus the cost of the goods.'), [`${p.paidAmount} − ${base} = ${p.paidAmount!-base}`]);
        total=p.paidAmount!-base;
      }
      let remaining=total;
      const coins:string[]=[];
      for (const denom of [...p.coinDenoms!].sort((a,b)=>b-a)) {
        const n=Math.floor(remaining/denom);
        if(n>0){ coins.push(`${n} × ${denom}`);remaining-=n*denom; }
      }
      add(tr('Siapkan koin yang tepat', 'Assemble the correct coins'), tr('Salah satu kombinasi koin yang dapat dimasukkan di pasar adalah berikut ini.', 'One combination of coins you can enter in the market is shown below.'), [`${coins.join(' + ')} = ${total} ${tr('koin','coins')}`]);
      break;
    }
    case 'cube_factory': {
      const examples=p.factoryExamples!, f=p.factoryFormula!, x=p.factoryTestInput!;
      const [a,b]=examples;
      add(tr('Amati log mesin', 'Inspect the machine log'), tr('Gunakan pasangan masukan dan keluaran yang telah diberikan untuk mencari aturan yang konsisten.', 'Use the known input-output pairs to discover a consistent rule.'), examples.map(e=>`${e.input} → ${e.output}`));
      let formula:string, apply:(n:number)=>number, expr:(n:number)=>string;
      if(f.mode==='linear'){
        const m=(b.output-a.output)/(b.input-a.input), c=a.output-m*a.input;
        add(tr('Cari pengali dan penyesuaian', 'Find the multiplier and offset'), tr('Bagi perubahan keluaran dengan perubahan masukan untuk mencari pengali, lalu kurangi hasil kali dari keluaran pertama.', 'Divide the output change by the input change to obtain the multiplier, then subtract that product from the first output.'), [`(${b.output} − ${a.output}) ÷ (${b.input} − ${a.input}) = ${m}`, `${a.output} − (${m} × ${a.input}) = ${c}`]);
        formula=`${m} × x ${signed(c)}`;apply=n=>m*n+c;expr=n=>`${m} × ${n} ${signed(c)}`;
      }else if(f.mode==='square'){
        const c=a.output-a.input**2;
        add(tr('Uji pola kuadrat', 'Test a square-number rule'), tr('Kurangi kuadrat masukan dari setiap keluaran. Sisanya tetap sama.', 'Subtract the input squared from each output. The remainder is constant.'), examples.map(e=>`${e.output} − ${e.input}² = ${e.output-e.input**2}`));
        formula=`x² ${signed(c)}`;apply=n=>n*n+c;expr=n=>`${n}² ${signed(c)}`;
      }else{
        const ra=a.output-a.input**2, rb=b.output-b.input**2;
        const m=(rb-ra)/(b.input-a.input),c=ra-m*a.input;
        add(tr('Pisahkan bagian kuadrat', 'Separate the square term'), tr('Kurangi kuadrat masukan dari setiap keluaran. Hitung perubahan sisanya untuk memperoleh faktor linear dan nilai tetap.', 'Subtract the input squared from each output. Use the change in remainders to find the linear factor and constant.'), [
          ...examples.map(e=>`${e.output} − ${e.input}² = ${e.output-e.input**2}`), `(${rb} − ${ra}) ÷ (${b.input} − ${a.input}) = ${m}`, `${ra} − ${m} × ${a.input} = ${c}`
        ]);
        formula=`x² + ${m} × x ${signed(c)}`;apply=n=>n*n+m*n+c;expr=n=>`${n}² + ${m} × ${n} ${signed(c)}`;
      }
      add(tr('Periksa aturan pada contoh', 'Verify the rule against the examples'), tr('Aturan harus menghasilkan keluaran yang sama untuk seluruh contoh, bukan hanya satu pasangan.', 'The rule must reproduce every example, not just one pair.'), [`${tr('Keluaran','Output')} = ${formula}`, ...examples.map(e=>`${expr(e.input)} = ${apply(e.input)}`)]);
      add(tr('Masukkan angka yang ditanyakan', 'Substitute the requested input'), tr(`Gunakan aturan yang telah terbukti pada masukan ${x}.`, `Apply the verified rule to input ${x}.`), [`${expr(x)} = ${apply(x)}`]);
      break;
    }
    case 'word_garden': {
      const method = ({
        synonym: tr('Cari kata dengan arti paling dekat, bukan bentuk atau bunyi yang mirip.','Find the closest meaning, not a similar spelling or sound.'),
        antonym: tr('Cari kata yang maknanya berlawanan pada sifat yang sama.','Find the opposite meaning along the same characteristic.'),
        analogy: tr('Tentukan hubungan pasangan pertama, lalu terapkan hubungan yang sama pada pasangan kedua.','Identify the relationship in the first pair and apply that same relationship to the second.'),
        category: tr('Cari sifat atau fungsi yang dimiliki bersama oleh anggota kelompok.','Identify the shared characteristic or function of the group.'),
        odd_one_out: tr('Temukan kelompok yang terdiri dari tiga kata dengan sifat yang sama, lalu singkirkan anggota yang berbeda.','Find three words sharing a characteristic, then identify the one outside that group.'),
        definition: tr('Cocokkan kata dengan semua ciri penting pada definisi, bukan hanya salah satu ciri.','Match the word to every essential feature of the definition, not merely one.'),
      })[p.wordSubType!];
      add(tr('Kenali hubungan kata', 'Identify the word relationship'), method, [p.wordPrompt!]);
      add(tr('Gunakan konteks', 'Use the context'), tr('Perhatikan arti dan hubungan dalam konteks yang diberikan. Bandingkan dengan seluruh pilihan.', 'Consider the meaning and relationship in the supplied context, then compare every option.'), [p.wordContext!, puzzle.choices.map(c=>c.label).join(' · ')]);
      add(tr('Bandingkan makna', 'Compare meanings'), puzzle.explanation);
      break;
    }
    case 'little_detective': {
      add(tr('Kumpulkan kesaksian', 'Collect the statements'), tr('Mulai dari bukti yang dinyatakan; jangan menganggap sebuah dugaan sebagai fakta.', 'Start with the stated evidence; do not treat an assumption as a fact.'), p.detectiveEvidence!.map(e=>`${e.speaker}: “${e.statement}”`));
      for(const [index,text] of (p.detectiveDeduction??[puzzle.explanation]).entries()) add(
        [tr('Hubungkan bukti pertama','Connect the first fact'),tr('Uji kemungkinan','Test the possibilities'),tr('Tarik kesimpulan','Draw the conclusion')][index]??tr('Lanjutkan penalaran','Continue reasoning'),text);
      if (!p.detectiveDeduction?.includes(puzzle.explanation)) add(tr('Periksa kesimpulan terhadap bukti','Verify the conclusion against the evidence'),puzzle.explanation);
      break;
    }
    case 'smart_delivery': {
      const unit=routeUnit(puzzle,locale);
      add(tr('Hitung biaya tiap ruas','Calculate each road cost'), tr('Biaya rute adalah jumlah biaya semua jalan yang dilewati. Gunakan satuan yang sama pada semua alternatif.', 'A route’s cost is the sum of its road segments. Compare all alternatives in the same unit.'), p.routeEdges!.map(e=>`${e.from} → ${e.to}: ${p.costMetric==='minutes'?e.minutes:e.distance} ${unit}`));
      const edgeCosts = new Map<string, number>();
      for (const edge of p.routeEdges!) if (!edge.blocked) {
        const value = p.costMetric === 'minutes' ? edge.minutes : edge.distance;
        edgeCosts.set(edge.from + '-' + edge.to, value);
        edgeCosts.set(edge.to + '-' + edge.from, value);
      }
      const costs = puzzle.choices.map(c=>{
        const nodes=c.id.split('-');
        const parts=nodes.slice(1).map((to,i)=>edgeCosts.get(nodes[i] + '-' + to)!);
        return {id:c.id, label:c.label, cost:parts.reduce((s,n)=>s+n,0), parts};
      });
      add(tr('Jumlahkan setiap alternatif','Add each candidate route'), tr('Hitung total biaya masing-masing rute dari Depot sampai Menara.', 'Sum each candidate’s cost from Depot to Tower.'), costs.map(c=>`${c.id.replaceAll('-',' → ')}: ${c.parts.join(' + ')} = ${c.cost} ${unit}`));
      const sorted=[...costs].sort((a,b)=>a.cost-b.cost);
      add(tr('Bandingkan hasilnya','Compare the totals'), tr('Pilih jumlah terkecil; rute lain membutuhkan biaya lebih besar.', 'Choose the smallest total; the other routes cost more.'), sorted.map(c=>`${c.id.replaceAll('-',' → ')}: ${c.cost} ${unit}`));
      break;
    }
    case 'shape_mystery': {
      const blocks=p.shapeBlocks!;
      if(p.shapeTask==='count_cubes'){
        const layers=new Map<number,number>();
        for(const b of blocks)layers.set(b.y,(layers.get(b.y)??0)+1);
        const ordered=[...layers].sort((a,b)=>a[0]-b[0]);
        add(tr('Amati susunan dari berbagai sisi','Inspect the structure from every side'), tr('Kubus di belakang dan di bawah kubus lain tetap merupakan bagian dari struktur. Putar model dan hitung dari dasar ke atas.', 'Cubes hidden behind or underneath other cubes still belong to the sculpture. Orbit and count from the base upward.'));
        add(tr('Hitung per lapisan','Count layer by layer'), tr('Kelompokkan kubus berdasarkan tinggi agar tidak ada yang dihitung dua kali atau terlewat.', 'Group cubes by height so none are double-counted or missed.'), ordered.map(([height,n])=>`${tr('Lapisan','Layer')} ${height+1}: ${n} ${tr('kubus','cubes')}`));
        add(tr('Jumlahkan lapisan','Add the layers'), tr('Jumlah seluruh kubus adalah penjumlahan hasil setiap lapisan.', 'The total cube count is the sum of every layer.'), [`${ordered.map(([,n])=>n).join(' + ')} = ${blocks.length}`]);
      }else{
        const keys=new Set(blocks.map(b=>`${b.x},${b.y},${b.z}`));
        const matched=blocks.filter(b=>b.x!==0&&keys.has(`${-b.x},${b.y},${b.z}`));
        const unmatched=blocks.filter(b=>!keys.has(`${-b.x},${b.y},${b.z}`));
        const center=blocks.filter(b=>b.x===0).length;
        add(tr('Tentukan bidang cermin','Identify the mirror plane'), tr('Bidang tengah adalah X = 0. Pencerminan mengubah X menjadi −X tetapi mempertahankan Y dan Z.', 'The center plane is X = 0. Reflection changes X to −X while preserving Y and Z.'), ['(X, Y, Z) → (−X, Y, Z)']);
        add(tr('Periksa pasangan kubus','Check the reflected pairs'), tr(`Ada ${center} kubus tepat di bidang tengah dan ${matched.length/2} pasang kubus di sisi berlawanan.`, `There are ${center} cubes on the center plane and ${matched.length/2} reflected pairs on opposite sides.`), blocks.filter(b=>b.x!==0).map(b=>`(${b.x}, ${b.y}, ${b.z}) ↔ (${-b.x}, ${b.y}, ${b.z}): ${keys.has(`${-b.x},${b.y},${b.z}`)?tr('ada','present'):tr('tidak ada','missing')}`));
        add(tr('Tentukan simetri','Determine symmetry'), unmatched.length?tr(`Terdapat ${unmatched.length} kubus tanpa pasangan cermin. Satu saja pasangan yang hilang sudah cukup untuk menyatakan struktur tidak simetris.`, `There are ${unmatched.length} cubes without a mirrored partner. Even one missing partner makes the structure asymmetric.`):tr('Setiap kubus di luar bidang tengah memiliki pasangan yang tepat; semua kubus di bidang tengah mencerminkan dirinya sendiri.','Every cube off the center plane has an exact mirrored partner; cubes on the center plane reflect onto themselves.'));
      }
      break;
    }
  }
  return {steps,answer:formatPuzzleAnswer(puzzle,answer),multipleValid};
}
