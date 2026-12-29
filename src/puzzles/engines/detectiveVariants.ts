import type { LocaleCode } from '../../core/types';

// The three testimonies contain the givens only. The explanation is kept
// separate so the same case can be explored via the existing 3D witnesses.
export const deductionFamilies = ['elapsed', 'matching', 'order', 'conditional', 'inventory', 'overlap'] as const;
export const deductionCount = deductionFamilies.length * 5;

export function makeDeduction(index: number, locale: LocaleCode) {
  const language = locale === 'id-ID';
  const tr = (id: string, en: string) => language ? id : en;
  const family = deductionFamilies[index % deductionFamilies.length];
  const n = Math.floor(index / deductionFamilies.length);
  const names = ['Piko', 'Momo', 'Bibi', 'Lumi', 'Nilo'];
  const [a,b,c,d] = [...names.slice(n), ...names.slice(0,n)];
  const unknown = tr('Belum cukup informasi', 'Not enough information');
  const build = (title: string, facts: string[], question: string, options: string[], answer: number, steps: string[]) => ({
    title, question, options, answer,
    clues: facts.map((statement, i) => ({ statement, speaker: [a,b,c][i], color: ['#38C693','#F27158','#8E74F2'][i] })),
    explanation: steps[2], steps, family,
  });
  switch (family) {
    case 'elapsed': {
      const hour = 8 + n, duration = 12 + n * 3, delay = 5 + n;
      const minutes = 60 - duration - delay;
      const time = (m: number) => `${hour}:${String(m).padStart(2,'0')}`;
      return build(tr('Catatan kereta', 'Train log'), [
        tr(`Kereta tiba pukul ${hour+1}:00.`, `The train arrived at ${hour+1}:00.`),
        tr(`Kereta bergerak selama ${duration} menit.`, `The train was moving for ${duration} minutes.`),
        tr(`Selain itu, kereta berhenti sekali selama ${delay} menit.`, `It also stopped once for ${delay} minutes.`),
      ], tr('Pukul berapa kereta berangkat?', 'When did the train depart?'),
      [minutes, 60-duration, 60-delay, minutes-3].map(time), 0, [
        tr('Hitung waktu bergerak dan waktu berhenti.', 'Count both moving time and the stop.'),
        `${duration} + ${delay} = ${duration+delay} ${tr('menit','min')}`,
        tr(`Mundur ${duration+delay} menit dari waktu tiba menghasilkan ${time(minutes)}.`, `Count back ${duration+delay} minutes from arrival to get ${time(minutes)}.`),
      ]);
    }
    case 'matching': {
      const colors = language ? ['merah','hijau','biru','ungu','kuning'] : ['red','green','blue','purple','yellow'];
      const [x,y,z] = [...colors.slice(n), ...colors.slice(0,n)];
      return build(tr('Tiga lencana','Three badges'), [
        tr(`${a}, ${b}, dan ${c} masing-masing mendapat satu lencana berbeda: ${x}, ${y}, ${z}.`, `${a}, ${b} and ${c} each got a different badge: ${x}, ${y}, ${z}.`),
        tr(`Lencana ${b} berwarna ${y}.`, `${b} has the ${y} badge.`),
        tr(`${a} tidak mendapat warna ${z}.`, `${a} did not get ${z}.`),
      ], tr(`Siapa pemilik lencana ${z}?`, `Who has the ${z} badge?`), [a,b,c,unknown], 2,
      [`${b} → ${y}`, tr(`Dari ${x} dan ${z}, hanya ${x} yang mungkin bagi ${a}.`, `Of ${x} and ${z}, only ${x} is possible for ${a}.`),
        tr(`Setiap warna hanya dipakai sekali, jadi ${c} mendapat ${z}.`, `Each color is used once, so ${c} gets ${z}.`)]);
    }
    case 'order': {
      // Five-person ordering exercise. The two chains force r to the end.
      const participants = [a,b,c,d,names[(n+4)%names.length]];
      const [p,q,r,s,t] = participants;
      return build(tr('Urutan tampil','Performance order'), [
        tr(`${p} tampil setelah ${q} dan sebelum ${r}.`, `${p} performs after ${q} and before ${r}.`),
        tr(`${s} tampil sebelum ${t}.`, `${s} performs before ${t}.`),
        tr(`${t} tampil sebelum ${r}.`, `${t} performs before ${r}.`),
      ], tr('Siapakah peserta yang tampil terakhir?', 'Who performs last?'), participants, 2,
      [
        tr(`Dari petunjuk pertama, urutannya memuat ${q} → ${p} → ${r}.`, `The first clue gives the chain ${q} → ${p} → ${r}.`),
        tr(`Dua petunjuk lain memberi ${s} → ${t} → ${r}.`, `The other clues give ${s} → ${t} → ${r}.`),
        tr(`${r} berada setelah ${p} dan ${t}. Karena lima peserta semuanya disebut, ${r} tampil terakhir.`, `${r} comes after ${p} and ${t}. Since all five participants are named, ${r} performs last.`),
      ]);
    }
    case 'conditional': {
      const places = language ? ['menara','kafe','taman','galeri','stasiun'] : ['tower','café','park','gallery','station'];
      const place = places[n], forward = n % 2 === 0;
      return build(tr('Aturan pintu','Door rules'), [
        tr(`Setiap pengunjung ${place} wajib memakai gelang.`, `Everyone who enters the ${place} must wear a wristband.`),
        tr('Semua pemakai gelang mendapat stempel.', 'Everyone wearing a wristband gets a stamp.'),
        forward ? tr(`${d} masuk ke ${place}.`, `${d} entered the ${place}.`) : tr(`${d} tidak mendapat stempel.`, `${d} did not get a stamp.`),
      ], forward ? tr(`Apa yang pasti diterima ${d}?`, `What did ${d} definitely receive?`) : tr(`Apa yang pasti tentang ${d}?`, `What must be true about ${d}?`),
      forward ? [tr('Stempel','A stamp'), tr('Topi','A hat'), tr('Peta','A map'), unknown]
        : [tr('Tidak masuk','Did not enter'), tr('Masuk','Entered'), tr('Memakai gelang','Wore a wristband'), unknown], 0,
      forward ? [tr('Masuk berarti memakai gelang.', 'Entry implies a wristband.'), tr('Gelang berarti mendapat stempel.', 'A wristband implies a stamp.'), tr(`Jadi ${d} pasti mendapat stempel.`, `Therefore ${d} definitely got a stamp.`)]
        : [tr('Jika memakai gelang, ia pasti mendapat stempel.', 'A wristband would imply a stamp.'), tr('Tanpa stempel, ia tidak memakai gelang.', 'No stamp means no wristband.'), tr(`Tanpa gelang, ${d} tidak mungkin masuk.`, `Without a wristband, ${d} could not have entered.`)]);
    }
    case 'inventory': {
      const extra = n+2, small = 6+2*n, total = 2*small+extra;
      return build(tr('Dua peti','Two chests'), [
        tr(`Dua peti berisi total ${total} mutiara.`, `Two chests contain ${total} pearls in total.`),
        tr(`Peti kayu berisi ${extra} mutiara lebih banyak daripada peti besi.`, `The wooden chest has ${extra} more pearls than the iron chest.`),
        tr('Peti besi lebih berat saat kosong.', 'The iron chest weighs more when empty.'),
      ], tr('Berapa mutiara dalam peti besi?', 'How many pearls are in the iron chest?'), [small,small+extra,total-extra,total].map(String), 0,
      [tr('Berat peti kosong tidak memengaruhi jumlah mutiara.', 'Empty chest weight does not affect the pearl count.'), `${total} − ${extra} = ${2*small}`,
        tr(`Setelah selisih disisihkan, kedua bagian sama besar: ${2*small} ÷ 2 = ${small}.`, `Removing the difference leaves equal shares: ${2*small} ÷ 2 = ${small}.`)]);
    }
    case 'overlap': {
      const x = 7+n, y = 9+2*n, both = 2+n, total = x+y-both;
      return build(tr('Daftar klub','Club lists'), [
        tr(`Ada ${total} anak. Setiap anak ikut minimal satu dari dua klub.`, `There are ${total} children. Each joined at least one of two clubs.`),
        tr(`Klub lukis punya ${x} anggota.`, `The art club has ${x} members.`),
        tr(`Klub musik punya ${y} anggota.`, `The music club has ${y} members.`),
      ], tr('Berapa anak ikut kedua klub?', 'How many children joined both clubs?'), [both,x,y,total].map(String), 0,
      [tr('Nama anak yang mengikuti dua klub tercatat dua kali.', 'A child in both clubs is counted twice.'), `${x} + ${y} = ${x+y}`, tr(`Selisihnya adalah anggota rangkap: ${x+y} − ${total} = ${both}.`, `The extra entries are the overlap: ${x+y} − ${total} = ${both}.`)]);
    }
  }
}
