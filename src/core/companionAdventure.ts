import type { SceneAction } from './sceneInteraction';
import { t } from './i18n';
import { COMPANIONS, WORLD_BY_ID, WORLDS } from './catalog';
import type { CompanionId, CompanionMemory, CompanionMilestone, LocaleCode, PlayStyle, PuzzleModeId, SaveDataV1 } from './types';

type Pair = readonly [id: string, en: string];
const local = (p: Pair, locale: LocaleCode) => p[locale === 'id-ID' ? 0 : 1];
const ids = COMPANIONS.map(c => c.id);
const worldIds = WORLDS.map(w => w.id);
export const COMPANION_MILESTONES = ['first_win', 'ten', 'fifty', 'hundred', 'comeback', 'all_worlds'] as const;
export type CompanionMemoryKey = CompanionMilestone | `world:${PuzzleModeId}` | `master:${PuzzleModeId}`;
export type CompanionEvent = 'welcome' | 'return' | 'touch' | 'world' | 'thinking' | 'miss' | 'win' | 'empty' | 'recovered' | 'memory';
export interface CompanionCue { id: CompanionId; mode: PuzzleModeId; event: CompanionEvent; seq: number; text: string | null; focus?: SceneAction; }

export interface CompanionProfile {
  title: Pair; signature: Pair; story: Pair; chapters: readonly [Pair, Pair, Pair];
  lines: Record<Exclude<CompanionEvent, 'world' | 'return'>, readonly Pair[]>;
}
const profiles: Record<CompanionId, CompanionProfile> = {
  piko: {
    title: ['Si Penjelajah Pola','The Pattern Explorer'], signature: ['Intip penasaran','Curious peek'],
    story: ['Piko tumbuh di antara menara-menara kecil. Ia suka menemukan hubungan yang semula tidak terlihat. Baginya, satu pertanyaan bisa membuka pintu petualangan baru.', 'Piko grew up among little towers. Finding connections that were hidden at first is his favorite thing. To him, one question can open a whole new adventure.'],
    chapters: [
      ['Di buku kecilnya, Piko menggambar pola yang berubah menjadi bunga, lalu menambahkan ruang kosong untuk penemuan berikutnya.', 'In a little notebook, Piko drew patterns that turned into flowers, leaving a blank page for the next discovery.'],
      ['Piko pernah mengira semua pola harus sama. Kini ia senang menemukan bahwa cara berbeda juga bisa terasa indah.', 'Piko once thought every pattern should be alike. Now he enjoys discovering the beauty of different approaches.'],
      ['Piko membuat kompas berbentuk tanda tanya. Kompas itu bukan penunjuk jawaban, melainkan pengingat untuk tetap ingin tahu.', 'Piko made a question-mark compass. It does not point to answers; it is a reminder to stay curious.'],
    ],
    lines: {
      welcome: [['Ada hal menarik untuk ditemukan hari ini!','There is something interesting to discover today!'], ['Ayo lihat dunia kecil ini.','Let’s explore this little world.']],
      touch: [['Hehe, aku sedang memperhatikan sekeliling!','Hehe, I was looking around!'], ['Halo! Satu pertanyaan kecil, satu petualangan.','Hello! One little question, one adventure.'], ['Intip! Aku siap menemanimu.','Peek! I’m ready to tag along.']],
      thinking: [['Pelan-pelan saja. Rasa ingin tahu lebih penting daripada terburu-buru.','Take your time. Curiosity matters more than rushing.']],
      miss: [['Percobaan itu belum pas. Kita bisa melihatnya lagi.','That try wasn’t quite right. We can look again.'], ['Menjelajah juga berarti mencoba kembali.','Exploring also means trying again.']],
      win: [['Satu penemuan lagi! Hebat!','Another discovery! Wonderful!'], ['Seru! Kita menemukan jalan keluarnya.','Fun! We found a way through.']],
      empty: [['Boleh beristirahat sebentar. Belajar tidak harus terburu-buru.','It’s okay to take a break. Learning need not be rushed.']],
      recovered: [['Satu kesempatan baru untuk menjelajah.','A fresh chance to explore.']],
      memory: [['Aku akan menyimpan petualangan ini di buku kita.','I’ll save this adventure in our book.']],
    },
  },
  momo: {
    title: ['Si Pembawa Tawa','The Cheerful Pal'], signature: ['Goyang ceria','Happy wiggle'],
    story: ['Momo pernah membuat pesta kecil untuk menyambut hujan. Ia percaya bahwa rasa senang bisa hadir bahkan saat sebuah rencana tidak berhasil.', 'Momo once threw a tiny party to welcome the rain. He believes joy can show up even when a plan does not work.'],
    chapters: [
      ['Momo membuat koleksi lelucon kecil. Lelucon favoritnya: kubus yang ingin jadi bola, tetapi terlalu nyaman dengan sudut-sudutnya.', 'Momo keeps a collection of little jokes. His favorite: a cube that wanted to be a ball but loved its corners too much.'],
      ['Di sebuah pesta, topi Momo jatuh berkali-kali. Ia justru menjadikannya tarian baru yang membuat semua orang tersenyum.', 'At a party, Momo’s hat kept falling. He turned it into a new dance that made everyone smile.'],
      ['Momo membuat pita kenangan berisi warna-warni hari baik dan hari yang sulit. Keduanya punya tempat di perjalanannya.', 'Momo made a memory ribbon with colors for good days and difficult ones. Both have a place in his journey.'],
    ],
    lines: {
      welcome: [['Ayo bermain! Aku membawa semangat ceria.','Let’s play! I brought a little cheer.'], ['Hari ini kita boleh serius sambil tersenyum.','Today we can think seriously and smile too.']],
      touch: [['Hoi! Kubus punya gerakan tari juga, lho.','Hey! A cube can dance too.'], ['Goyang sedikit, lalu lanjut!','A little wiggle, then onward!'], ['Aku hampir tersandung sudutku. Hehe!','I almost tripped over my corner. Hehe!']],
      thinking: [['Tidak apa-apa kalau butuh waktu. Aku bisa menari kecil dulu.','It’s fine to need time. I can do a little dance.']],
      miss: [['Ups! Tidak pas kali ini. Kita coba lagi kalau siap.','Oops! Not quite this time. Try again when ready.'], ['Tidak perlu malu. Percobaan juga bagian dari bermain.','No need to feel embarrassed. Trying is part of playing.']],
      win: [['Hore! Saatnya goyang kemenangan!','Hooray! Time for a victory wiggle!'], ['Tos imajiner untukmu!','A pretend high-five for you!']],
      empty: [['Tidak apa-apa untuk berhenti sejenak. Kamu tidak perlu memaksakan diri.','It’s fine to pause. You don’t have to push yourself.']],
      recovered: [['Kita punya kesempatan baru. Pelan-pelan saja!','A new chance. Take it easy!']],
      memory: [['Ini layak masuk album kenangan!','This belongs in our scrapbook!']],
    },
  },
  bibi: {
    title: ['Si Pencinta Angka','The Number Enthusiast'], signature: ['Tepuk galaksi','Galaxy clap'],
    story: ['Bibi mengumpulkan kerikil berwarna dan membuat kelompok-kelompok kecil. Ia menyukai angka karena angka bisa menceritakan banyak hal tentang dunia.', 'Bibi collected colorful pebbles and arranged them into little groups. She loves numbers because they can tell us so much about the world.'],
    chapters: [
      ['Bibi menyimpan kerikil pertama di kotaknya, bukan karena jumlahnya banyak, tetapi karena itulah awal koleksinya.', 'Bibi saved the first pebble in her box, not because there were many, but because it began her collection.'],
      ['Saat koleksinya berantakan, Bibi mencoba menatanya dengan cara baru. Ia belajar bahwa memperbaiki kesalahan juga menyenangkan.', 'When her collection got messy, Bibi tried arranging it a new way. She learned that fixing mistakes can be fun too.'],
      ['Bibi membuat miniatur langit berbintang. Setiap bintang mengingatkannya bahwa langkah sederhana bisa membentuk sesuatu yang luar biasa.', 'Bibi built a tiny starry sky. Each star reminds her that simple steps can make something wonderful.'],
    ],
    lines: {
      welcome: [['Aku suka tantangan kecil seperti ini!','I love little challenges like this!'], ['Siap menjelajah dengan penuh energi!','Ready for an energetic little adventure!']],
      touch: [['Tepuk, tepuk! Aku punya energi ekstra untuk menari.','Clap, clap! I have extra energy for dancing.'], ['Aku senang mengoleksi benda kecil.','I love collecting tiny things.'], ['Ayo tepuk tangan untuk usaha kita.','Let’s clap for our effort.']],
      thinking: [['Tiap langkah bisa dipikirkan sendiri. Tidak perlu cepat.','Think through each step at your own pace. No rush.']],
      miss: [['Belum sesuai. Mencoba ulang itu bagian dari belajar.','Not quite. Trying again is part of learning.'], ['Sepertinya percobaan baru bisa membantu.','A fresh attempt could be useful.']],
      win: [['Luar biasa! Tepuk tangan untuk usaha itu.','Fantastic! A clap for that effort.'], ['Satu puzzle lebih banyak untuk buku kenangan!','One more puzzle for our memory book!']],
      empty: [['Energi kita juga perlu istirahat. Lanjut saat siap.','Our energy needs a rest too. Continue when ready.']],
      recovered: [['Kesempatan baru, dengan ritmemu sendiri.','A new opportunity, at your own pace.']],
      memory: [['Simpan satu bintang kenangan lagi.','Let’s save another memory star.']],
    },
  },
  lumi: {
    title: ['Si Pengamat Tenang','The Thoughtful Observer'], signature: ['Angguk hangat','Gentle nod'],
    story: ['Lumi menyukai perpustakaan mungil dan malam yang tenang. Ia mengumpulkan cerita dari hal-hal kecil yang sering terlupakan.', 'Lumi loves tiny libraries and peaceful evenings. She collects stories from little things people often overlook.'],
    chapters: [
      ['Lumi menemukan sebuah buku tanpa akhir cerita. Ia menyukai halaman kosong itu karena setiap pembaca boleh membayangkan kelanjutannya.', 'Lumi found a book without an ending. She liked its blank page because every reader could imagine what came next.'],
      ['Suatu hari ia kehilangan penanda buku favorit. Ia menarik napas, mencari dengan tenang, dan menemukan penanda baru yang sama indahnya.', 'One day she lost her favorite bookmark. She took a breath, searched calmly, and found a lovely new one.'],
      ['Lumi menuliskan pesan untuk penjelajah berikutnya: tidak apa-apa jika perjalanan membutuhkan waktu. Setiap orang punya ritme sendiri.', 'Lumi wrote a note for the next explorer: it is okay if a journey takes time. Everyone has their own pace.'],
    ],
    lines: {
      welcome: [['Kita punya waktu untuk menikmati petualangan ini.','We have time to enjoy this adventure.'], ['Halo. Mari mulai dengan tenang.','Hello. Let’s begin calmly.']],
      touch: [['Senang bertemu lagi.','Lovely to see you.'], ['Aku suka suasana tenang seperti ini.','I like peaceful moments like this.'], ['Satu tarikan napas santai. Siap?','One relaxed breath. Ready?']],
      thinking: [['Tidak perlu terburu-buru. Pikirkan sesuai ritmemu.','No rush. Think at your own pace.']],
      miss: [['Belum berhasil kali ini, dan itu tidak apa-apa.','It didn’t work this time, and that’s okay.'], ['Kita bisa mencoba lagi setelah siap.','We can try again when ready.']],
      win: [['Indah. Usahamu membuahkan hasil.','Lovely. Your effort paid off.'], ['Satu momen kecil yang patut dirayakan.','A little moment worth celebrating.']],
      empty: [['Boleh berhenti sejenak. Kamu tidak harus menyelesaikannya sekarang.','It’s okay to pause. You don’t have to finish now.']],
      recovered: [['Selamat kembali. Kita lanjut dengan tenang.','Welcome back. Let’s continue calmly.']],
      memory: [['Mari simpan momen ini sebagai kenangan.','Let’s keep this moment as a memory.']],
    },
  },
  nilo: {
    title: ['Si Pembangun Dunia','The Creative Builder'], signature: ['Salam perakit','Builder salute'],
    story: ['Nilo selalu punya blok kayu kecil untuk membuat sesuatu. Ia menyukai ide yang belum jadi, sebab dari situlah bangunan baru bermula.', 'Nilo always carries a little wooden block to build something. He loves unfinished ideas, because that is where new creations begin.'],
    chapters: [
      ['Nilo membangun rumah kecil dengan jendela yang tidak sama. Ia membiarkannya begitu, sebagai pengingat bahwa kreativitas punya banyak bentuk.', 'Nilo built a tiny house with mismatched windows. He kept it that way as a reminder that creativity has many shapes.'],
      ['Menara buatan Nilo roboh. Ia menggunakan kembali balok-baloknya untuk membuat jembatan yang lebih menarik.', 'Nilo’s tower fell over. He reused the blocks to make an even more interesting bridge.'],
      ['Nilo membuat sebuah pulau mini dengan ruang kosong di tengah. Tempat itu disediakan untuk apa pun yang ingin ia bangun berikutnya.', 'Nilo made a miniature island with an empty space in the middle, reserved for whatever he builds next.'],
    ],
    lines: {
      welcome: [['Banyak hal menarik untuk dirakit di dunia ini!','There are interesting things to build in this world!'], ['Siap membawa ide baru?','Ready to bring some new ideas?']],
      touch: [['Salam perakit! Aku membawa sebuah balok kecil.','Builder salute! I brought a little block.'], ['Imajinasi tidak harus berbentuk kubus.','Imagination does not have to be cube-shaped.'], ['Aku siap membuat sesuatu yang menyenangkan.','I’m ready to make something fun.']],
      thinking: [['Ide butuh ruang dan waktu untuk tumbuh.','Ideas need space and time to grow.']],
      miss: [['Belum cocok. Seperti merakit, kita bisa menyusun ulang.','Not quite. Like building, we can rearrange.'], ['Sebuah percobaan bukan akhir dari petualangan.','One attempt is not the end of the adventure.']],
      win: [['Terbangun dengan indah! Kerja bagus.','Beautifully built! Nicely done.'], ['Satu petualangan selesai, satu ide baru menanti.','One adventure done, a new idea awaits.']],
      empty: [['Bahkan pembangun perlu berhenti dan beristirahat.','Even builders need to pause and rest.']],
      recovered: [['Ayo lanjut merakit kalau kamu siap.','Let’s keep building when you are ready.']],
      memory: [['Aku akan memberi tempat khusus untuk kenangan ini.','I’ll make a special place for this memory.']],
    },
  },
};

// Public, answer-independent environmental remarks. Different wording from the
// companion's personality, never interpolating prompt, selected answer or key.
export const WORLD_ACTIVITY: Record<PuzzleModeId, { label: Pair; lines: readonly Pair[] }> = {
  number_tower: { label:['Merakit balok','Stacking blocks'], lines:[['Balok-baloknya lucu seperti miniatur kota.','The blocks look like a miniature city.'],['Aku membawa balok kecilku sendiri.','I brought my own little block.']] },
  balance_master: { label:['Bermain jungkat-jungkit','Balancing'], lines:[['Lihat, aku punya jungkat-jungkit mungil.','Look, I have a tiny seesaw.'],['Aku mencoba menjaga kedua tanganku tetap seimbang.','I’m trying to balance both my arms.']] },
  puzzle_train: { label:['Melambaikan bendera','Waving a flag'], lines:[['Aku siap melambaikan bendera untuk kereta!','My little flag is ready for the train!'],['Suara kereta selalu mengingatkanku pada petualangan.','Trains always remind me of adventures.']] },
  logic_village: { label:['Menyapa warga','Greeting villagers'], lines:[['Desa ini terasa ramah.','This village feels welcoming.'],['Aku akan menyapa warga dari tempatku.','I’ll greet the villagers from right here.']] },
  happy_market: { label:['Membawa keranjang','Carrying a basket'], lines:[['Aku membawa keranjang mungil ke pasar.','I brought my tiny basket to the market.'],['Semua barang terlihat menggemaskan.','Everything looks adorable.']] },
  cube_factory: { label:['Memutar roda gigi','Turning a gear'], lines:[['Roda gigi kecil ini berputar!','This little gear can spin!'],['Mesin-mesin membuat dunia terasa hidup.','Machines make the world feel alive.']] },
  word_garden: { label:['Merawat bunga','Tending flowers'], lines:[['Aku membawa penyiram untuk kebun mungilku.','I brought a watering can for my little garden.'],['Bunga-bunga membuat suasana nyaman.','The flowers make this place feel cozy.']] },
  little_detective: { label:['Mengamati dengan kaca pembesar','Using a magnifier'], lines:[['Aku membawa kaca pembesar kecil.','I brought my little magnifier.'],['Misteri membuat petualangan terasa seru.','Mysteries make adventures exciting.']] },
  smart_delivery: { label:['Membawa paket','Carrying a parcel'], lines:[['Ada paket kecil untuk dibawa bertualang.','A little parcel to take on an adventure.'],['Aku suka melihat kendaraan dan jalan kecil.','I enjoy little vehicles and roads.']] },
  shape_mystery: { label:['Memutar bentuk','Turning a shape'], lines:[['Aku bermain dengan bentuk mungilku sendiri.','I’m playing with my own tiny shape.'],['Bentuk-bentuk ini membuatku ingin berkarya.','These shapes make me want to create.']] },
};

const worldIntros: Record<CompanionId, readonly Pair[]> = {
  piko: [['Menarik!','Interesting!'],['Aku penasaran.','I’m curious.']],
  momo: [['Asyik!','Fun!'],['Hehe!','Hehe!']],
  bibi: [['Seru sekali!','So exciting!'],['Hebat!','Wonderful!']],
  lumi: [['Indah sekali.','How lovely.'],['Hm, menyenangkan.','Hm, lovely.']],
  nilo: [['Ide baru!','A new idea!'],['Aku suka miniatur.','I love miniatures.']],
};
export function companionProfile(id: CompanionId, locale: LocaleCode) {
  const p = profiles[id];
  return { title:local(p.title,locale), signature:local(p.signature,locale), story:local(p.story,locale), chapters:p.chapters.map(c=>local(c,locale)) };
}
export function companionLine(id: CompanionId, mode: PuzzleModeId, event: CompanionEvent, locale: LocaleCode, index = 0, remembered = 0, lastWorld?:PuzzleModeId): string {
  const p = profiles[id];
  if (event === 'return') {
    // Mention only a real recorded count for this character. No inferred mood,
    // fabricated memories, pressure to return, or comparison with other heroes.
    if(lastWorld && index%2===1){
      const world=t(locale,WORLD_BY_ID[lastWorld].nameKey);
      return locale==='id-ID'?`Aku ingat puzzle terakhir kita di ${world}. Senang bisa melanjutkan!`:
        `I remember our last puzzle in ${world}. Glad to continue!`;
    }
    return locale === 'id-ID' ? `Selamat kembali! Kita sudah menyelesaikan ${remembered.toLocaleString(locale)} puzzle bersama.`
      : `Welcome back! We’ve solved ${remembered.toLocaleString(locale)} puzzles together.`;
  }
  if (event === 'world') {
    const pool = WORLD_ACTIVITY[mode].lines;
    const prefix = worldIntros[id];
    return local(prefix[(index+Math.floor(index/pool.length)) % prefix.length], locale)+' '+local(pool[index % pool.length],locale);
  }
  const pool = p.lines[event];
  return local(pool[index % pool.length],locale);
}

/** Per-visit director; animation throttled separately from speech. Automatic
 * lines are bounded and non-blocking, important feedback may interrupt them.
 * No global timer, profiling, network or answer-dependent logic. */
export class CompanionDirector {
  private sequence = 0;
  private lastTalk = -Infinity;
  private lastManual = -Infinity;
  private lastMotion = -Infinity;
  private lastInteraction = 0;
  private idleSpoken = false;
  private counters: Partial<Record<CompanionEvent, number>> = {};
  constructor(readonly id: CompanionId, readonly mode: PuzzleModeId, readonly locale: LocaleCode, private remembered: number, now = Date.now(), private lastWorld?:PuzzleModeId) {
    this.lastInteraction = now;
  }
  interacted(now = Date.now()) { this.lastInteraction = now; }
  emit(event: CompanionEvent, automatic: boolean, now = Date.now()): CompanionCue | null {
    if (event === 'thinking') {
      if (this.idleSpoken || now - this.lastInteraction < 24000 || !automatic) return null;
      this.idleSpoken = true;
    }
    const strong = event === 'miss' || event === 'win' || event === 'empty' || event === 'recovered' || event === 'memory';
    const explicit = event === 'touch';
    const initial = event === 'welcome' || event === 'return';
    const count = this.counters[event] ?? 0;
    const maySpeak = (automatic || explicit) && (strong || initial || (explicit ? now-this.lastManual>=1800 : now-this.lastTalk>=8000)) && (event !== 'world' || count < 4);
    if (!strong && !initial && !maySpeak && now - this.lastMotion < 1400) return null;
    if (event === 'thinking' && !maySpeak) return null;
    this.lastMotion = now;
    if (maySpeak) { this.lastTalk = now; if(explicit)this.lastManual=now; this.counters[event] = count + 1; }
    let text=maySpeak ? companionLine(this.id,this.mode,event,this.locale,count+this.remembered,this.remembered,this.lastWorld) : null;
    if(text&&event==='welcome'&&!this.remembered&&count===0)text+=this.locale==='id-ID'?' Sentuh aku untuk menyapa.':' Tap me to say hello.';
    return { id:this.id, mode:this.mode, event, seq:++this.sequence, text };
  }
}

const nat = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0;
export const emptyCompanionMemory = (): CompanionMemory => ({ firstAdventureAt:0, solved:0, milestones:{}, worlds:{} });
export const getCompanionMemory = (save: SaveDataV1, id: CompanionId): CompanionMemory => save.companionMemories?.[id] ?? emptyCompanionMemory();
export function campaignMemoryCount(mask: number) {
  let n = 0;
  for (let bits = mask >>> 0; bits; bits &= bits-1) n++;
  return n;
}
const FULL_CAMPAIGN = (1 << 30) - 1;
export function sanitizeCompanionMemories(raw: unknown): NonNullable<SaveDataV1['companionMemories']> {
  const result: NonNullable<SaveDataV1['companionMemories']> = {};
  if (!raw || typeof raw !== 'object') return result;
  const data = raw as SaveDataV1['companionMemories'];
  for (const id of ids) {
    const m = data?.[id];
    if (!m || typeof m !== 'object') continue;
    const next = emptyCompanionMemory(); next.firstAdventureAt = nat(m.firstAdventureAt); next.solved = nat(m.solved);
    if (m.lastCompletedWorld && worldIds.includes(m.lastCompletedWorld)) next.lastCompletedWorld = m.lastCompletedWorld;
    for (const key of COMPANION_MILESTONES) {
      const date = nat(m.milestones?.[key]); if (date) next.milestones[key] = date;
    }
    for (const mode of worldIds) {
      const w = m.worlds?.[mode];
      if (!w || !nat(w.solved)) continue;
      const mask = nat(w.campaignMask) & FULL_CAMPAIGN;
      const firstSolvedAt = nat(w.firstSolvedAt);
      next.worlds[mode] = { solved:nat(w.solved), campaignMask:mask, firstSolvedAt, ...(mask === FULL_CAMPAIGN && nat(w.masteredAt) ? {masteredAt:nat(w.masteredAt)} : {}) };
    }
    result[id] = next;
  }
  return result;
}
export function startCompanionAdventure(save: SaveDataV1, id: CompanionId, now = Date.now()): SaveDataV1 {
  if (!ids.includes(id)) return save;
  const previous = getCompanionMemory(save,id);
  if (previous.firstAdventureAt) return save;
  return { ...save, companionMemories:{ ...save.companionMemories, [id]:{ ...previous, firstAdventureAt:now } } };
}
export function completeCompanionAdventure(save: SaveDataV1, id: CompanionId, mode: PuzzleModeId, level: number, style: PlayStyle, attempts: number, now: number) {
  if (!ids.includes(id) || !WORLD_BY_ID[mode]) return { save, unlocked:[] as CompanionMemoryKey[] };
  const old = getCompanionMemory(save,id);
  const oldWorld = old.worlds[mode] ?? { solved:0, campaignMask:0, firstSolvedAt:0 };
  const campaignMask = style === 'adventure' && Number.isInteger(level) && level >= 1 && level <= 30
    ? oldWorld.campaignMask | (1 << (level-1)) : oldWorld.campaignMask;
  const world = { ...oldWorld, solved:oldWorld.solved+1, campaignMask, firstSolvedAt:oldWorld.firstSolvedAt || now };
  const unlocked: CompanionMemoryKey[] = [];
  if (!oldWorld.solved) unlocked.push(`world:${mode}`);
  const masteredAt = oldWorld.masteredAt || (campaignMask === FULL_CAMPAIGN ? now : undefined);
  if (masteredAt && !oldWorld.masteredAt) unlocked.push(`master:${mode}`);
  const memory: CompanionMemory = { ...old, firstAdventureAt:old.firstAdventureAt || now, solved:old.solved+1,
    lastCompletedWorld:mode, milestones:{...old.milestones}, worlds:{...old.worlds,[mode]:{...world, masteredAt}} };
  const award = (key: CompanionMilestone, achieved: boolean) => {
    if (achieved && !memory.milestones[key]) { memory.milestones[key] = now; unlocked.push(key); }
  };
  award('first_win', memory.solved >= 1); award('ten',memory.solved >= 10);
  award('fifty',memory.solved >= 50); award('hundred',memory.solved >= 100);
  award('comeback',attempts >= 3);
  award('all_worlds',worldIds.every(w=>Boolean(memory.worlds[w]?.solved)));
  return { save:{...save, companionMemories:{...save.companionMemories,[id]:memory}}, unlocked };
}
