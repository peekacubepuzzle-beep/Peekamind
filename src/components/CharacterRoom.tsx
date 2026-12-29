import React, { useEffect, useRef, useState } from 'react';
import { Check, LockKeyhole, MessageCircle, Play } from 'lucide-react';
import { COMPANIONS, COSMETICS } from '../core/catalog';
import { isAndroidAdMobAvailable, showTestRewardedAd } from '../core/adMob';
import { t } from '../core/i18n';
import { getCosmeticProgress, isCompanionUnlocked } from '../core/saveManager';
import type { CompanionId, CosmeticId, SaveDataV1, ScreenRoute } from '../core/types';
import { useCompanionPortraits } from './CharacterGallery';
import { CompanionMemoryBook, CompanionMessage } from './CompanionMemoryBook';
import { companionLine, companionProfile } from '../core/companionAdventure';
import { GameLockShield, GameStarIcon } from './GameIcons';

const icons: Record<CosmeticId, string> = {
  none: './assets/ui/cosmetics/classic_cube.webp',
  sprout: './assets/ui/orb_sprout.png?v=3',
  bowtie: './assets/ui/cosmetics/bowtie.webp',
  round_glasses: './assets/ui/orb_glasses.png?v=3',
  party_hat: './assets/ui/cosmetics/party_hat.webp',
  scarf: './assets/ui/orb_heart.png?v=3',
  detective_cap: './assets/ui/badge_little_detective.png?v=3',
  gold_crown: './assets/ui/orb_crown.png?v=3',
};

function Preview({ id, cosmetic, save, gesture, onGreet }: { id: CompanionId; cosmetic: CosmeticId; save: SaveDataV1; gesture:number; onGreet:()=>void }) {
  const ref = useRef<HTMLDivElement>(null);
  const celebrate = useCompanionPortraits(ref, save.settings.reducedMotion, save.settings.graphicsQuality, cosmetic);
  useEffect(()=>{if(gesture>0)celebrate.current(id,true);},[gesture,id,celebrate]);
  const c = COMPANIONS.find(item => item.id === id)!;
  return <div ref={ref} className="room-preview-art character-portrait-art">
    <div className="character-fallback" style={{ '--mascot-color': c.color } as React.CSSProperties} aria-hidden="true"><span /><span /></div>
    <canvas data-companion-portrait={id} aria-hidden="true" />
    <div className="shop-pedestal" aria-hidden="true" />
    <button type="button" className="game-btn game-btn-cream companion-preview-talk" onClick={()=>{celebrate.current(id);onGreet();}} aria-label={`${save.settings.locale==='id-ID'?'Sapa':'Talk to'} ${c.name}`}><MessageCircle size={19} aria-hidden="true"/></button>
  </div>;
}

export function CharacterRoom({ save, onSelectCompanion, onSelectCosmetic, onRewardCompanion, onNavigate }: {
  save: SaveDataV1;
  onSelectCompanion: (id: CompanionId) => void;
  onSelectCosmetic: (id: CosmeticId) => void;
  onRewardCompanion: (id: CompanionId) => void;
  onNavigate: (route: ScreenRoute) => void;
}) {
  const [view, setView] = useState<CompanionId>(save.selectedCompanion);
  const [tab,setTab]=useState<'accessories'|'memories'>('accessories');
  const [greeting,setGreeting]=useState<string|null>(null);
  const [gesture,setGesture]=useState(0);
  const greetingIndex=useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const locale = save.settings.locale;
  const companion = COMPANIONS.find(c => c.id === view)!;
  const unlocked = isCompanionUnlocked(save, view);
  const active = save.selectedCompanion === view;
  const profile=companionProfile(view,locale);
  const greet=()=>{
    setGreeting(companionLine(view,'number_tower','touch',locale,greetingIndex.current++));
  };
  const watch = async () => {
    if (busy.current || unlocked || !isAndroidAdMobAvailable()) return;
    busy.current = true; setLoading(true); setError(false);
    const id = view;
    try {
      const earned = await showTestRewardedAd();
      if (earned) onRewardCompanion(id);
      else if (mounted.current) setError(true);
    } finally { busy.current = false; if (mounted.current) setLoading(false); }
  };
  return <div className="room-content">
    <section className="room-sticky">
      <div className="room-hero">
        <Preview key={view} id={view} cosmetic={save.selectedCosmetic} save={save} gesture={gesture} onGreet={greet} />
        <div className="room-hero-copy">
          <h3>{companion.name}</h3>
          <p className="companion-personality-title">{profile.title}</p>
          <p>{t(locale, `cosmetic.${save.selectedCosmetic}.name`)}</p>
          {unlocked ? active
            ? <span className="room-active"><Check size={16} />{t(locale, 'room.character_active')}</span>
            : <button type="button" className="game-btn game-btn-green room-choose" onClick={() => onSelectCompanion(view)}><span className="game-text-outline-sm">{t(locale, 'room.select_character')}</span></button>
            : <span className="room-locked"><GameLockShield size={22} />{t(locale, 'room.locked')}</span>}
        </div>
      </div>
      <div className="room-characters" role="group" aria-label={t(locale, 'room.choose_character')}>
        {COMPANIONS.map(c => {
          const open = isCompanionUnlocked(save, c.id);
          return <button type="button" key={c.id} aria-pressed={view === c.id} aria-label={c.name + (open ? '' : ', ' + t(locale, 'room.locked'))}
            className={`room-character ${view === c.id ? 'room-character-selected' : ''}`}
            onClick={() => { setView(c.id); setError(false); setGreeting(null); setGesture(0); greetingIndex.current=0; }}>
            <span className="room-character-cube" style={{ '--mascot-color': c.color } as React.CSSProperties} aria-hidden="true"><i /><i /></span>
            {!open && <span className="room-character-lock"><GameLockShield size={20} /></span>}
            <span>{c.name}</span>
          </button>;
        })}
      </div>
    </section>
    {!unlocked && <section className="room-unlock">
      <div className="room-requirement"><GameLockShield size={30} /><strong>{t(locale, companion.unlockConditionKey)}</strong></div>
      <button type="button" className="game-btn game-btn-purple shop-reward" disabled={loading || !isAndroidAdMobAvailable()} onClick={watch}>
        <Play size={22} /><span><strong>{loading ? t(locale, 'shop.loading') : t(locale, 'room.ad_unlock')}</strong><small>{t(locale, 'room.ad_reward')}</small></span>
      </button>
      {!isAndroidAdMobAvailable() && <p className="shop-message">{t(locale, 'shop.android_only')}</p>}
      {error && <p className="shop-message" role="status">{t(locale, 'shop.video_failed')}</p>}
      {view === 'lumi'
        ? <button type="button" className="game-btn game-btn-gold room-shop" onClick={() => onNavigate('shop')}>{t(locale, 'room.shop')}</button>
        : <div className="shop-unavailable"><LockKeyhole size={20} /><strong>{t(locale, 'room.buy')}</strong></div>}
    </section>}
    {greeting&&<CompanionMessage id={view} text={greeting}/>}
    <div className="companion-room-tabs" role="group" aria-label={locale==='id-ID'?'Koleksi karakter':'Hero collection'}>
      <button type="button" className={`game-btn ${tab==='accessories'?'game-btn-gold':'game-btn-cream'}`} aria-pressed={tab==='accessories'} onClick={()=>setTab('accessories')}>
        <img src="./assets/ui/cosmetics/classic_cube.webp" alt="" /><span>{locale==='id-ID'?'Aksesori':'Accessories'}</span>
      </button>
      <button type="button" className={`game-btn ${tab==='memories'?'game-btn-gold':'game-btn-cream'}`} aria-pressed={tab==='memories'} onClick={()=>setTab('memories')}>
        <img src="./assets/ui/journey/history_book.webp" alt="" /><span>{locale==='id-ID'?'Kenangan':'Memories'}</span>
      </button>
    </div>
    {tab==='memories' ? <CompanionMemoryBook save={save} id={view} unlocked={unlocked} onPreviewGesture={()=>{setGesture(n=>n+1);setGreeting(companionLine(view,'number_tower','memory',locale));}}/> : <section className="room-accessories">
      <h3>{t(locale, 'room.choose_accessory')}</h3>
      <div className="cosmetic-list">
        {COSMETICS.map(c => {
          const { unlocked: available, value, target } = getCosmeticProgress(save, c.id);
          const selected = save.selectedCosmetic === c.id;
          const name = t(locale, `cosmetic.${c.id}.name`);
          const rule = t(locale, `cosmetic.${c.id}.rule`);
          const status = selected ? t(locale, 'companion.equipped') : t(locale, 'action.equip');
          return <button key={c.id} type="button" disabled={!available} aria-pressed={available ? selected : undefined}
            aria-label={`${name}, ${available ? status : `${t(locale, 'cosmetic.locked')}: ${rule} (${value}/${target})`}`}
            className={`cosmetic-row ${available ? 'cosmetic-row-available' : ''}`} onClick={() => onSelectCosmetic(c.id)}>
            <div className="cosmetic-row-icon"><img src={icons[c.id]} alt="" draggable={false} /></div>
            <div className="cosmetic-row-detail">
              <span className="cosmetic-row-name">{name}</span>
              {c.id !== 'none' && <span className="cosmetic-row-rule">{c.unlockStars > 0
                ? <GameStarIcon size={20} className="shrink-0" />
                : <img src="./assets/ui/cosmetics/puzzle_piece.webp" alt="" draggable={false} width={20} height={20} />}
                <span>{rule}{!available && ` · ${value.toLocaleString(locale)}/${target.toLocaleString(locale)}`}</span></span>}
            </div>
            {available ? <span className={`cosmetic-row-status ${selected ? 'cosmetic-status-equipped' : 'cosmetic-status-available'}`}>{selected && <span aria-hidden="true">✓</span>}<span>{status}</span></span>
              : <span className="cosmetic-row-status cosmetic-status-locked" aria-hidden="true"><GameLockShield size={34} /></span>}
          </button>;
        })}
      </div>
    </section>}
  </div>;
}
