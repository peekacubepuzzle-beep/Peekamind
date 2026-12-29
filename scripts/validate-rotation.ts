import assert from 'node:assert/strict';
import { WORLDS, levelToDifficulty } from '../src/core/catalog';
import { createDefaultSave, recordLevelCompletion } from '../src/core/saveManager';
import { PuzzleLifeStore } from '../src/core/puzzleLives';
import { PuzzleHintStore } from '../src/core/puzzleHints';
import { createSeededRng } from '../src/core/rng';
import { buildPuzzleWalkthrough } from '../src/core/puzzleSolution';
import type { PuzzleInstance, PuzzleModeId, PlayStyle, SaveDataV1 } from '../src/core/types';
import { evaluateAnswer, generatePuzzle, getAdaptiveLevelRecommendation } from '../src/puzzles';
import { fromRecipe, questionFamily, questionIdentity } from '../src/puzzles/recipes';
import { QUESTION_BANK } from '../src/puzzles/questionBank';
import { generateLittleDetective } from '../src/puzzles/engines/littleDetective';
import { QuestionRotation, type DrawRequest } from '../src/puzzles/rotation';
import { BrainRotation, brainPoolSizes } from '../src/core/brainRotation';
import { createSceneTutorial } from '../src/core/sceneTutorial';

class StorageMock {
  records = new Map<string,string>();
  get length() { return this.records.size; }
  key(index:number) { return [...this.records.keys()][index] ?? null; }
  getItem(key:string) { return this.records.get(key) ?? null; }
  setItem(key:string,value:string) { this.records.set(key,value); }
  removeItem(key:string) { this.records.delete(key); }
}

const size = (mode: PuzzleModeId) => QUESTION_BANK[mode].reduce((n,g) => n + g.codes.length,0);
const count = WORLDS.reduce((n,w) => n + size(w.id),0);
const request = (style: PlayStyle, mode: PuzzleModeId = 'number_tower', level=1): DrawRequest => ({ style,mode,level });
const locales = ['id-ID','en-US'] as const;
let draws = 0, repeatedPatterns = 0, peakBytes = 0;
const saveResult = (save: SaveDataV1,p: PuzzleInstance,style: PlayStyle,attempts=1) =>
  recordLevelCompletion(save, { puzzleId:p.id, mode:p.mode, levelNumber:p.levelNumber, difficulty:p.difficulty,
    score:100, stars:attempts === 1 ? 3 : 1, hintsUsed:0, attempts, playStyle:style, timeSec:10 }).next;

// The 21 supplied Indonesian synonym items keep all five source options,
// an in-choice key, and a valid engine evaluation in both locales.
for (const locale of locales) {
  for (let level=31;level<=51;level++) {
    const p = generatePuzzle('word_garden',level,locale);
    assert.ok(p.choices.length >= 4,p.title);
    assert.ok(p.choices.some(c=>c.id===p.correctAnswer),p.title);
    assert.ok(evaluateAnswer(p,p.correctAnswer,locale).correct,p.title);
    assert.equal(new Set(p.choices.map(c=>c.label)).size,p.choices.length,p.title);
  }
}

// The five-person TIU-style ordering cases must have one unique last place
// under exhaustive permutation, and their displayed key must match it.
for (const locale of locales) {
  for (let n=0;n<5;n++) {
    const index = 6 + n*6 + 2;
    const p = generateLittleDetective(index+1, locale, 7600+n, index);
    const names = p.choices.map(c => c.label);
    const e = p.payload.detectiveEvidence!.map(x => x.statement);
    const [first,second,third] = names;
    const valid = (order:string[]) => {
      const pos = new Map(order.map((name,i)=>[name,i]));
      const afterBefore = e[0].match(locale === 'id-ID' ? /^(.*?) tampil setelah (.*?) dan sebelum (.*?)\.$/ : /^(.*?) performs after (.*?) and before (.*?)\.$/);
      const twoBefore = e[1].match(locale === 'id-ID' ? /^(.*?) tampil sebelum (.*?)\.$/ : /^(.*?) performs before (.*?)\.$/);
      const thirdBefore = e[2].match(locale === 'id-ID' ? /^(.*?) tampil sebelum (.*?)\.$/ : /^(.*?) performs before (.*?)\.$/);
      if (!afterBefore || !twoBefore || !thirdBefore) return false;
      return pos.get(afterBefore[2]!)! < pos.get(afterBefore[1]!)! &&
        pos.get(afterBefore[1]!)! < pos.get(afterBefore[3]!)! &&
        pos.get(twoBefore[1]!)! < pos.get(twoBefore[2]!)! &&
        pos.get(thirdBefore[1]!)! < pos.get(thirdBefore[2]!)!;
    };
    const perms = (arr:string[]):string[][] => arr.length ? arr.flatMap((x,i)=>perms([...arr.slice(0,i),...arr.slice(i+1)]).map(t=>[x,...t])) : [[]];
    const solutions = perms(names).filter(valid);
    assert.ok(solutions.length > 0,`${locale} ordering variant ${n} has no valid order`);
    const lastPlaces = new Set(solutions.map(order => order.at(-1)));
    assert.equal(lastPlaces.size,1,`${locale} ordering variant ${n} has ambiguous last place`);
    assert.equal(p.correctAnswer, p.choices.find(c=>c.label===[...lastPlaces][0])?.id);
  }
}

for (const locale of locales) {
  const identities = new Set<string>();
  for (const {id} of WORLDS) {
    for (const group of QUESTION_BANK[id]) for (const code of group.codes) {
      const p = fromRecipe(id,code,locale);
      const key = questionIdentity(p);
      assert.ok(!identities.has(key),key);
      identities.add(key);
      assert.equal(questionFamily(p),group.family);
      assert.equal(p.difficulty,levelToDifficulty(group.tier * 5 + 1));
      assert.ok(evaluateAnswer(p,p.correctAnswer,locale).correct);
      if (p.interaction !== 'village_assign' && p.interaction !== 'coin_sum') {
        assert.equal(p.choices.filter(c => c.id === p.correctAnswer).length,1);
        assert.equal(new Set(p.choices.map(c => c.label)).size,p.choices.length,p.title);
      }
      const solution = buildPuzzleWalkthrough(p,locale);
      assert.ok(solution.steps.length >= 2 && solution.answer);
      assert.ok(!/undefined|NaN|Infinity/.test(JSON.stringify(solution)),p.title);
      assert.equal(createSceneTutorial(p,locale).steps.length,2);
      if (id === 'puzzle_train' && group.family === 'decrease') {
        const cars = p.payload.trainCars!;
        const diff = cars[1].value! - cars[0].value!;
        assert.ok(diff < 0 && cars.every((c,i) => c.value === cars[0].value! + i*diff));
        assert.equal(String(cars.find(c => c.isMissing)!.value),p.correctAnswer);
      }
      if (id === 'shape_mystery' && p.payload.shapeTask === 'symmetry') {
        const blocks = p.payload.shapeBlocks!;
        const symmetric = blocks.every(b => blocks.some(c => c.x === -b.x && c.z === b.z && c.y === b.y));
        assert.equal(p.correctAnswer,symmetric ? 'sym' : 'asym');
      }
    }
  }
  assert.equal(identities.size,count);
  assert.ok(count >= 1000);

  // Simulate users changing auto modes, quitting and restarting, including
  // daily re-entry. Never reset history at the UI's 120-completion limit.
  for (let seed=1;seed<=3;seed++) {
    const store = new StorageMock(), rng = createSeededRng(seed);
    let picker = new QuestionRotation(() => store,rng);
    let save = createDefaultSave();
    save.settings.locale = locale;
    const history = new Set<string>(), lastFamily = new Map<PuzzleModeId,string>();
    let last = '', recent: PuzzleModeId[] = [];
    for (let i=0;i<2*count;i++) {
      if (i%count === 0) history.clear();
      if (i%43 === 0) picker = new QuestionRotation(() => store,rng);
      const style = (['quick','mixed','zen','mixed','daily'] as const)[i%5];
      const date = new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10);
      const req = {...request(style),date};
      const p = picker.draw(save,req);
      const k = questionIdentity(p);
      assert.ok(!history.has(k),`Early duplicate at ${i} in ${locale} ${k}`);
      assert.notEqual(k,last);
      assert.ok(!recent.includes(p.mode),`Repeated world at ${i}: ${p.mode} in ${recent.join(',')}`);
      recent = [p.mode,...recent].slice(0,4);
      last = k;
      if (lastFamily.get(p.mode) === questionFamily(p)) repeatedPatterns++;
      lastFamily.set(p.mode,questionFamily(p));
      history.add(k);
      const attempts = i%17 === 0 ? 3 : 1;
      picker.complete(p,attempts,0,false);
      save = saveResult(save,p,style,attempts);
      if (style === 'daily') assert.equal(picker.draw(save,req).id,p.id);
      if (i%count === count-1) assert.ok(history.size === identities.size && [...history].every(k => identities.has(k)));
      if (i === 9) assert.equal(lastFamily.size,10);
      peakBytes = Math.max(peakBytes,store.getItem('peekamind_rotation_v1')!.length);
      draws++;
    }
    assert.equal(save.history.length,120);
  }

  for (const {id} of WORLDS) {
    const save = createDefaultSave();
    save.settings.locale = locale;
    const picker = new QuestionRotation(() => undefined,createSeededRng(70));
    const campaign = new Set<string>();
    for (let level=1;level<=30;level++) {
      const req = request('adventure',id,level);
      const p = picker.draw(save,req);
      assert.equal(p.mode,id);
      assert.equal(p.levelNumber,level);
      assert.equal(p.difficulty,levelToDifficulty(level));
      assert.equal(p.scoringRule.basePoints,generatePuzzle(id,level,locale).scoringRule.basePoints);
      assert.equal(picker.draw(save,req).id,p.id);
      assert.ok(!campaign.has(questionIdentity(p)),p.title);
      campaign.add(questionIdentity(p));
      picker.complete(p,1,0,false);
    }
    const practice = new QuestionRotation(() => undefined,createSeededRng(17));
    const seen = new Set<string>();
    let last = '';
    for (let i=0;i<=size(id);i++) {
      const p = practice.draw(save,request('practice',id));
      assert.equal(p.mode,id);
      const key = questionIdentity(p);
      if (i<size(id)) assert.ok(!seen.has(key),key);
      assert.notEqual(last,key);
      last = key;
      seen.add(key);
      practice.complete(p,1,0,false);
    }
    assert.equal(seen.size,size(id));
  }
}
assert.ok(repeatedPatterns < draws*.01,`${repeatedPatterns} pattern repeats`);

// No reroll of a depleted ticket, even on restart or after a deliberate replay.
for (const style of ['adventure','practice','quick','mixed','zen','daily'] as const) {
  const store = new StorageMock(), lives = new PuzzleLifeStore(() => store), hints = new PuzzleHintStore(() => store);
  const fresh = () => new QuestionRotation(() => store,createSeededRng(567),lives,hints);
  const save = createDefaultSave(), req = request(style,'little_detective',12);
  let picker = fresh();
  const p = picker.draw(save,req);
  hints.openFreeHint(p.id);
  hints.reward(p.id,'answer',0,true);
  picker = fresh();
  assert.equal(picker.draw(save,req).id,p.id);
  for (let i=0;i<3;i++) lives.lose(p.id);
  picker = fresh();
  assert.equal(picker.draw(save,req).id,p.id);
  assert.equal(lives.get(p.id).lives,0);
  assert.equal(hints.get(p.id).answerAds,1);
  lives.complete(p.id); hints.complete(p.id);
  picker.complete(p,4,1,false);
  picker.replay(p,style);
  lives.lose(p.id);
  picker = fresh();
  assert.equal(picker.draw(save,req).id,p.id);
  picker.complete(p,2,0,false);
  lives.complete(p.id);
  if (style !== 'daily') assert.notEqual(picker.draw(save,req).id,p.id);
  picker.clear();
  assert.equal(store.length,0);
}
{
  const save = createDefaultSave(), mode = 'cube_factory';
  const base = generatePuzzle(mode,12,save.settings.locale);
  const lives = new PuzzleLifeStore(() => undefined);
  lives.lose(base.id);
  const picker = new QuestionRotation(() => undefined,createSeededRng(17),lives);
  assert.equal(picker.draw(save,request('adventure',mode,12)).id,base.id);
  const makeHistory = (attempts:number) => {
    let next = save;
    for (const n of [11,12,13]) next = saveResult(next,generatePuzzle(mode,n,'en-US'),'practice',attempts);
    assert.ok(!next.levelProgress[mode+':11']);
    return next;
  };
  assert.ok(getAdaptiveLevelRecommendation(makeHistory(1),mode)>15);
  assert.ok(getAdaptiveLevelRecommendation(makeHistory(3),mode)<11);
  const store = new StorageMock();
  const adaptive = new QuestionRotation(() => store,createSeededRng(200));
  const first = adaptive.draw(save,request('practice',mode));
  adaptive.complete(first,3,0,false);
  const review = JSON.parse(store.getItem('peekamind_rotation_v1')!).decks[mode].reviews[0];
  assert.equal(review.due,6);
  for (let i=1;i<=6;i++) {
    const p = adaptive.draw(save,request('practice',mode));
    if (i===6) {
      assert.equal(questionFamily(p),questionFamily(first));
      assert.notEqual(questionIdentity(p),questionIdentity(first));
    }
    adaptive.complete(p,1,0,false);
  }
  assert.equal(JSON.parse(store.getItem('peekamind_rotation_v1')!).decks[mode].reviews[0].due,19);
  store.setItem('peekamind_rotation_v1','{');
  assert.ok(new QuestionRotation(() => store).draw(save,request('quick')));
  const offline = new QuestionRotation(() => { throw Error('unavailable'); });
  assert.notEqual(offline.draw(save,request('quick')).mode,offline.draw(save,request('quick')).mode);
}
// Cross-mode rotation cannot spend the lives on a suspended campaign
// puzzle, including across language changes and complete practice cycles.
{
  const store = new StorageMock(), lives = new PuzzleLifeStore(() => store), hints = new PuzzleHintStore(() => store);
  const save = createDefaultSave(), mode = 'word_garden';
  const req = request('adventure',mode,3);
  const picker = new QuestionRotation(() => store,createSeededRng(907),lives,hints);
  const held = picker.draw(save,req);
  lives.lose(held.id);
  hints.openFreeHint(held.id);
  save.settings.locale = save.settings.locale === 'id-ID' ? 'en-US' : 'id-ID';
  for (let i=0;i<2*size(mode);i++) {
    const p = picker.draw(save,request('practice',mode));
    assert.notEqual(p.id,held.id);
    picker.complete(p,1,0,false);
  }
  const restored = new QuestionRotation(() => store,createSeededRng(109),lives,hints).draw(save,req);
  assert.equal(restored.id,held.id);
  assert.equal(lives.get(restored.id).lives,2);
  assert.equal(hints.get(restored.id).hintsUnlocked,1);
}
// Migrate a pre-rotation completion without replaying it on the next visit.
{
  const mode = 'word_garden';
  const save = createDefaultSave();
  const old = generatePuzzle(mode,1,save.settings.locale);
  const migrated = saveResult(save,old,'adventure');
  const picker = new QuestionRotation(() => undefined, createSeededRng(23));
  for (let i=0;i<size(mode)-1;i++) {
    const p = picker.draw(migrated,request('practice',mode));
    assert.notEqual(questionIdentity(p),questionIdentity(old));
    picker.complete(p,1,0,false);
  }
}
for (const category of ['logic','pattern','numbers'] as const) {
  const store = new StorageMock();
  const n = brainPoolSizes[category].reduce((s,c) => s+c,0);
  let rotation = new BrainRotation(() => store);
  const seen = new Set<string>();
  let last = '';
  for (let i=0;i<2*n;i++) {
    if (i%n===0) seen.clear();
    if (i%11===0) rotation = new BrainRotation(() => store);
    const key = JSON.stringify(rotation.next(category,44+i));
    assert.ok(!seen.has(key));
    assert.notEqual(key,last);
    last = key;
    seen.add(key);
  }
  rotation.clear();
  assert.equal(store.length,0);
}
console.log(`Rotation: ${count} distinct puzzles per language, ${draws} automatic draws, ${repeatedPatterns} adjacent same-world pattern repeats, peak persisted data ${peakBytes} bytes. Campaign, practice, restart, lives, reviews and brain decks passed.`);
