import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { COMPANIONS, WORLDS } from '../src/core/catalog';
import { campaignMemoryCount, CompanionDirector, companionLine, companionProfile, getCompanionMemory, sanitizeCompanionMemories, startCompanionAdventure, type CompanionEvent } from '../src/core/companionAdventure';
import { createDefaultSave, getCompletedCount, getTotalStars, loadSave, recordLevelCompletion, persistSave } from '../src/core/saveManager';
import type { CompanionId, LocaleCode, PlayStyle, SaveDataV1 } from '../src/core/types';
import { CompanionMemoryBook } from '../src/components/CompanionMemoryBook';
import { createSceneDraft, applySceneAction } from '../src/core/sceneInteraction';
import { generatePuzzle } from '../src/puzzles';
import * as THREE from 'three';

const storage = new Map<string,string>();
Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},matchMedia:()=>({matches:false})}});
let save=createDefaultSave();
let seq=0;
function complete(id:CompanionId, mode:typeof WORLDS[number]['id'], level:number, style:PlayStyle='adventure', attempts=1) {
  const input={completionId:`companion-${++seq}`,companionId:id,puzzleId:`${mode}:test:${level}`,mode,levelNumber:level,difficulty:'Beginner' as const,score:100,stars:2,timeSec:12,attempts,hintsUsed:0,playStyle:style};
  const result=recordLevelCompletion(save,input);
  assert.equal(recordLevelCompletion(result.next,input).next,result.next,'Duplicate cannot add memories or XP');
  save=result.next;
  return result.newCompanionMemories;
}
save=startCompanionAdventure(save,'piko',1234);
assert.equal(getCompanionMemory(save,'piko').firstAdventureAt,1234);
assert.equal(startCompanionAdventure(save,'piko',5678),save);
assert.equal(getCompanionMemory(save,'piko').solved,0);
for(const c of COMPANIONS) {
  for(const w of WORLDS) assert.ok(complete(c.id,w.id,1,'quick').includes(`world:${w.id}`));
  const memory=getCompanionMemory(save,c.id);
  assert.equal(memory.solved,10);
  assert.ok(memory.milestones.ten&&memory.milestones.all_worlds&&memory.milestones.first_win);
  assert.equal(campaignMemoryCount(memory.worlds.number_tower!.campaignMask),0,'Quick play cannot mark campaign levels');
}
for(let i=1;i<=30;i++)complete('piko','number_tower',i,'adventure',i===1?3:1);
assert.ok(getCompanionMemory(save,'piko').worlds.number_tower!.masteredAt);
assert.ok(getCompanionMemory(save,'piko').milestones.comeback);
for(let i=0;i<60;i++)complete('piko','number_tower',1,'quick');
const mem=getCompanionMemory(save,'piko');
assert.equal(mem.solved,100);assert.ok(mem.milestones.hundred&&mem.milestones.fifty);
assert.equal(campaignMemoryCount(mem.worlds.number_tower!.campaignMask),30);
assert.equal(getCompanionMemory(save,'momo').solved,10);
assert.equal(getCompletedCount(save),140);
const legacy={...save,companionMemories:undefined};
persistSave(legacy);const recovered=loadSave();
assert.equal(getCompletedCount(recovered),getCompletedCount(save));assert.equal(getTotalStars(recovered),getTotalStars(save));
assert.equal(getCompanionMemory(recovered,'piko').solved,0,'Old saves have no reliable historical companion identity');
persistSave(save);const reload=loadSave();
assert.equal(getCompanionMemory(reload,'piko').solved,100);
assert.equal(getCompanionMemory(reload,'piko').worlds.number_tower?.masteredAt,mem.worlds.number_tower?.masteredAt);
assert.ok(JSON.stringify(sanitizeCompanionMemories(save.companionMemories)).length<16000,'Bounded scrapbook size');
const events:CompanionEvent[]=['welcome','return','touch','world','thinking','miss','win','empty','recovered','memory'];
let lines=0;
for(const locale of ['id-ID','en-US'] as LocaleCode[]) for(const c of COMPANIONS){
  const profile=companionProfile(c.id,locale);assert.ok(profile.story&&profile.signature&&profile.chapters.length===3);
  for(const w of WORLDS)for(const e of events){assert.ok(companionLine(c.id,w.id,e,locale,0,10));lines++}
  const book=renderToStaticMarkup(createElement(CompanionMemoryBook,{save:{...reload,settings:{...reload.settings,locale}},id:c.id,unlocked:true,onPreviewGesture:()=>{}}));
  assert.ok(book.includes(c.name)&&book.includes(profile.story));
  assert.ok(book.includes('10/10'));
  const lockedBook=renderToStaticMarkup(createElement(CompanionMemoryBook,{save:createDefaultSave(),id:c.id,unlocked:false,onPreviewGesture:()=>{}}));
  assert.ok(!lockedBook.includes('companion-book-stats'));
  const director=new CompanionDirector(c.id,'word_garden',locale,10,0);
  assert.ok(director.emit('welcome',true,1)?.text);
  assert.equal(director.emit('world',true,10),null);
  assert.equal(director.emit('thinking',true,1000),null);
  assert.ok(director.emit('thinking',true,25000)?.text);
  assert.equal(director.emit('thinking',true,50000),null);
  assert.ok(director.emit('miss',true,50001)?.text);
  assert.ok(director.emit('win',true,50002)?.text);
  const quiet=new CompanionDirector(c.id,'word_garden',locale,1,0);
  assert.equal(quiet.emit('welcome',false,0)?.text,null);
  assert.ok(quiet.emit('touch',false,3000)?.text);
}
// Build actual dioramas for all 50 hero/world pairings at two difficulties,
// including an active hero in and outside the village cast. Reuse mock canvas.
const noop=()=>{};
const ctx=new Proxy({}, {get:(target,key)=>key==='createLinearGradient'||key==='createRadialGradient'?()=>({addColorStop:noop}):Reflect.get(target,key)??noop,set:(target,key,value)=>Reflect.set(target,key,value)});
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({width:0,height:0,getContext:()=>ctx})}});
const {buildPuzzleDiorama}=await import('../src/scene/dioramaBuilder');
const {disposeSceneBuild}=await import('../src/scene/sceneResources');
let scenes=0;
for(const c of COMPANIONS)for(const w of WORLDS)for(const level of [1,30]){
  const puzzle=generatePuzzle(w.id,level,'id-ID');
  const build=buildPuzzleDiorama(puzzle,c.id,'none',false,1,'id-ID');
  const activity=build.companionActivity;
  assert.ok(activity);
  const participant=w.id==='logic_village'&&puzzle.payload.villagers?.some(v=>v.id===c.id);
  assert.equal(build.companions.length,w.id==='logic_village'?(puzzle.payload.villagers!.length+Number(!participant)):1);
  const draft=createSceneDraft(puzzle);
  assert.deepEqual(applySceneAction(puzzle,draft,{type:'companion_touch'},'id-ID'),{draft});
  for(const f of build.draftUpdaters)f(draft);
  const origin=activity.rig.targetPos.clone();
  for(const e of ['touch','world','win','memory','miss','empty'] as CompanionEvent[]){
    activity.cue({id:c.id,mode:w.id,event:e,text:null,seq:1},false,new THREE.Vector3(1,0,0));
    for(let i=0;i<120;i++)activity.update(1/30,false);
    build.group.updateMatrixWorld(true);
    build.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
    assert.ok(activity.rig.targetPos.distanceToSquared(origin)<1e-8,'Guide returns to its neutral position; villager placement remains owned by game');
  }
  activity.cue({id:c.id,mode:w.id,event:'world',text:null,seq:2},true);
  assert.ok(activity.rig.targetPos.distanceToSquared(origin)<1e-8,'Reduced motion has no guide excursion');
  disposeSceneBuild(build);assert.equal(build.companionActivity,undefined);scenes++;
}
console.log(`Companion adventure validation passed: ${lines} bilingual event lines, ${scenes} actual scene builds, independent memories, 1/10/50/100 milestones, comeback, 10 worlds, campaign mastery, duplicate prevention, old saves, speech opt-out and reduced motion.`);
