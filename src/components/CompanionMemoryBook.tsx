import React from 'react';
import { BookOpen, Check, LockKeyhole, Sparkles } from 'lucide-react';
import { COMPANIONS, WORLDS } from '../core/catalog';
import { campaignMemoryCount, companionProfile, getCompanionMemory } from '../core/companionAdventure';
import { t } from '../core/i18n';
import type { CompanionId, CompanionMilestone, LocaleCode, SaveDataV1 } from '../core/types';
import { GameLockShield, GameWorldBadge } from './GameIcons';

const copy = (locale:LocaleCode, id:string,en:string) => locale==='id-ID'?id:en;
export function CompanionMessage({id,text}:{id:CompanionId;text:string}){
  const c=COMPANIONS.find(c=>c.id===id)!;
  return <div className="companion-message popup-well" role="status">
    <span className="room-character-cube companion-mini" style={{'--mascot-color':c.color} as React.CSSProperties} aria-hidden="true"><i/><i/></span>
    <div><strong>{c.name}</strong><p>{text}</p></div>
  </div>;
}

const chapterInfo: Record<'ten'|'fifty'|'hundred',{goal:number; art:string; id:string; en:string}> = {
  ten:{goal:10,art:'./assets/ui/star_gold.png?v=3',id:'Bab 1 · Penemuan kecil',en:'Chapter 1 · Little discoveries'},
  fifty:{goal:50,art:'./assets/ui/icon_medal.png?v=3',id:'Bab 2 · Perjalanan berharga',en:'Chapter 2 · A meaningful journey'},
  hundred:{goal:100,art:'./assets/ui/victory_trophy.png?v=3',id:'Bab 3 · Petualangan istimewa',en:'Chapter 3 · A special adventure'},
};
function dateLabel(date:number,locale:LocaleCode){return new Date(date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'});}

export function CompanionMemoryBook({save,id,unlocked,onPreviewGesture}:{save:SaveDataV1;id:CompanionId;unlocked:boolean;onPreviewGesture:()=>void}){
  const locale=save.settings.locale;
  const c=COMPANIONS.find(c=>c.id===id)!;
  const profile=companionProfile(id,locale);
  const memory=getCompanionMemory(save,id);
  const visited=WORLDS.filter(w=>Boolean(memory.worlds[w.id]?.solved)).length;
  const mastery=WORLDS.filter(w=>Boolean(memory.worlds[w.id]?.masteredAt)).length;
  const otherMilestones:{key:CompanionMilestone;icon:string;title:string;rule:string}[]=[
    {key:'first_win',icon:'./assets/ui/star_gold.png?v=3',title:copy(locale,'Puzzle pertama bersama','First puzzle together'),rule:copy(locale,'Selesaikan satu puzzle bersama.','Solve one puzzle together.')},
    {key:'comeback',icon:'./assets/ui/orb_heart.png?v=3',title:copy(locale,'Bangkit kembali','A fresh start'),rule:copy(locale,'Selesaikan puzzle setelah minimal dua kesalahan.','Solve a puzzle after at least two mistakes.')},
    {key:'all_worlds',icon:'./assets/ui/icon_medal.png?v=3',title:copy(locale,'Sepuluh dunia bersama','Ten worlds together'),rule:copy(locale,'Selesaikan satu puzzle di setiap dunia.','Solve one puzzle in every world.')},
  ];
  return <section className="companion-book">
    <div className="companion-book-cover">
      <img src="./assets/ui/journey/history_book.webp" alt="" draggable={false}/>
      <div><h3>{copy(locale,'Buku Kenangan','Memory Book')} · {c.name}</h3><span>{profile.title}</span></div>
    </div>
    <div className="popup-well companion-book-story">
      <h4>{copy(locale,'Cerita asal','Origin story')}</h4><p>{profile.story}</p>
      <span className="companion-signature"><Sparkles size={16} aria-hidden="true"/>{profile.signature}</span>
    </div>
    {!unlocked ? <div className="companion-book-locked popup-well"><GameLockShield size={28}/><p>{copy(locale,'Buka karakter ini untuk memulai perjalanan bersama.','Unlock this hero to begin your adventure together.')}</p></div> : <>
      <div className="companion-book-stats">
        <div><strong>{memory.solved.toLocaleString(locale)}</strong><span>{copy(locale,'Puzzle bersama','Puzzles together')}</span></div>
        <div><strong>{visited}/10</strong><span>{copy(locale,'Dunia dijelajahi','Worlds explored')}</span></div>
        <div><strong>{mastery}/10</strong><span>{copy(locale,'Dunia dikuasai','Worlds mastered')}</span></div>
      </div>
      <div className="popup-well companion-book-first">
        <BookOpen size={23} aria-hidden="true"/>
        <div><strong>{copy(locale,'Pertama bertualang','First adventure')}</strong>
          <p>{memory.firstAdventureAt?dateLabel(memory.firstAdventureAt,locale):copy(locale,'Kenangan pertama dimulai saat kamu mulai bermain bersama.','Your first memory begins when you start playing together.')}</p></div>
      </div>
      <h4>{copy(locale,'Bab cerita & gerakan karakter','Story chapters & signature gestures')}</h4>
      {(Object.entries(chapterInfo) as ['ten'|'fifty'|'hundred',typeof chapterInfo.ten][]).map(([key,chapter],i)=>{
        const date=memory.milestones[key];
        return <article className={`companion-chapter ${date?'is-earned':''}`} key={key}>
          <div className="companion-chapter-art"><img src={chapter.art} alt="" draggable={false}/>{!date&&<GameLockShield size={25}/>}</div>
          <div className="companion-chapter-copy">
            <h5>{copy(locale,chapter.id,chapter.en)}</h5>
            {date?<><p>{profile.chapters[i]}</p><small>{dateLabel(date,locale)}</small></>:<>
              <p>{copy(locale,`Selesaikan ${chapter.goal} puzzle bersama.`,`Solve ${chapter.goal} puzzles together.`)}</p>
              <progress max={chapter.goal} value={Math.min(chapter.goal,memory.solved)} aria-label={copy(locale,'Progres bab','Chapter progress')}/>
              <small>{Math.min(memory.solved,chapter.goal)}/{chapter.goal}</small></>}
          </div>
          {date&&<Check className="companion-memory-check" size={19} aria-hidden="true"/>}
        </article>;
      })}
      <button type="button" className="game-btn game-btn-gold companion-gesture-btn" onClick={onPreviewGesture} disabled={!memory.milestones.ten}>
        <Sparkles size={20} aria-hidden="true"/><span className="game-text-outline-sm">{copy(locale,'Peragakan gerakan kenangan','Replay memory gesture')}</span>
        {!memory.milestones.ten&&<small>{copy(locale,'Terbuka pada 10 puzzle','Unlocks at 10 puzzles')}</small>}
      </button>
      <h4>{copy(locale,'Momen perjalanan','Journey moments')}</h4>
      {otherMilestones.map(item=>{
        const date=memory.milestones[item.key];
        return <div key={item.key} className={`companion-moment ${date?'is-earned':''}`}>
          <img src={item.icon} alt="" draggable={false}/><div><strong>{item.title}</strong><small>{date?dateLabel(date,locale):item.rule}</small></div>
          {date?<Check size={19} className="companion-memory-check"/>:<GameLockShield size={22}/>}
        </div>;
      })}
      <h4>{copy(locale,'Album dunia','World album')}</h4>
      <div className="companion-world-album">
        {WORLDS.map(world=>{
          const m=memory.worlds[world.id];
          const levels=campaignMemoryCount(m?.campaignMask??0);
          return <div className={`companion-world-memory ${m?'is-earned':''}`} key={world.id}>
            <GameWorldBadge mode={world.id} size={46}/>
            <div><strong>{t(locale,world.nameKey)}</strong>
              <small>{m?.firstSolvedAt?dateLabel(m.firstSolvedAt,locale):copy(locale,'Belum bertualang bersama','Not yet explored together')}</small>
              <small>{copy(locale,'Level petualangan','Adventure levels')} · {levels}/30</small>
              <progress value={levels} max={30} aria-label={`${t(locale,world.nameKey)} ${levels}/30`}/>
              {m?.masteredAt&&<span className="companion-mastered">{copy(locale,'Dikuasai','Mastered')} · {dateLabel(m.masteredAt,locale)}</span>}
            </div>{m?.masteredAt?<Check className="companion-memory-check" size={19}/>:!m?<LockKeyhole size={18}/>:null}
          </div>;
        })}
      </div>
    </>}
  </section>;
}
