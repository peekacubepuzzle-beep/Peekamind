import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Download,
  HelpCircle,
  Home,
  Info,
  Play,
  Shield,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  COMPANIONS,
  COSMETICS,
  FEATURE_FLAGS,
  WORLDS,
  WORLD_BY_ID,
} from '../core/catalog';
import { LOCALE_REGISTRY, t } from '../core/i18n';
import {
  exportSaveAsJson,
  getCompletedCount,
  getPlayerLevel,
  getTotalStars,
  isCompanionUnlocked,
} from '../core/saveManager';
import { getTodayDateKey } from '../core/rng';
import { CAMPAIGN_LEVELS_PER_MODE } from '../puzzles';
import {
  CompanionId,
  CosmeticId,
  GameSettings,
  LocaleCode,
  PlayStyle,
  PuzzleModeId,
  SaveDataV1,
  ScreenRoute,
  SkillDomain,
} from '../core/types';
import {
  GameFlameIcon,
  GameLockShield,
  GameNavIcon,
  GameOrbIcon,
  GameSparkles,
  GameStarIcon,
  GameWorldBadge,
  NavIconKind,
  OrbKind,
  WORLD_RIBBON_STYLES,
} from './GameIcons';
import { CardFrameTone, CollectibleCard, SpotlightCardDeck } from './CollectibleCard';
import { AmbientBackdropFx, pickRandomStageAnim } from './UiFxLayer';

interface MenuScreensProps {
  route: ScreenRoute;
  save: SaveDataV1;
  selectedWorld: PuzzleModeId;
  onNavigate: (route: ScreenRoute) => void;
  onSelectWorld: (mode: PuzzleModeId) => void;
  onStartLevel: (mode: PuzzleModeId, levelNumber: number, style: PlayStyle, isDaily?: boolean) => void;
  onStartMixed: () => void;
  onQuickPlay: () => void;
  onSelectCompanion: (id: CompanionId) => void;
  onSelectCosmetic: (id: CosmeticId) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onUpdatePlayerName: (name: string) => void;
  onResetSave: () => void;
}

/** Iconic arched ribbon banner (mint/gold) with diamond rivets + glossy circular red X button */
const RibbonHeader: React.FC<{
  title: string;
  tone?: 'gold' | 'purple' | 'mint';
  onClose?: () => void;
}> = ({ title, tone = 'gold', onClose }) => {
  if (!onClose && tone === 'gold') {
    return (
      <div className="fx-ribbon-drop relative mx-auto flex w-full max-w-[360px] items-center justify-center py-1 select-none">
        <img
          src="./assets/ui/ribbon_gold_modal.png?v=3"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="w-full h-auto max-h-[86px] object-contain drop-shadow-[0_6px_12px_rgba(12,7,30,0.55)]"
        />
        <span className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[8%] text-[22px] sm:text-[26px] font-bold tracking-wider uppercase whitespace-nowrap">
          {title}
        </span>
        <GameSparkles
          size={36}
          className="fx-twinkle pointer-events-none absolute -top-2 right-5 w-8 sm:w-9 opacity-90"
        />
        <GameSparkles
          size={28}
          className="fx-twinkle-slow pointer-events-none absolute top-0 left-6 w-6 sm:w-7 opacity-75 -scale-x-100"
        />
      </div>
    );
  }

  if (tone === 'gold' || tone === 'mint') {
    const ribbonSrc =
      tone === 'mint' ? './assets/ui/ribbon_mint_modal.png?v=3' : './assets/ui/ribbon_gold_modal.png?v=3';
    return (
      <div className="fx-ribbon-drop relative -mt-12 mb-2 flex items-center justify-center select-none">
        <div className="relative flex w-full max-w-[340px] items-center justify-center pointer-events-none">
          <img
            src={ribbonSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="w-full h-auto max-h-[88px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
          />
          <h2 className="popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] text-[16px] sm:text-[23px] font-bold tracking-wider uppercase whitespace-nowrap px-9 truncate">
            {title}
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-0 sm:-right-2 -top-1 z-20 cursor-pointer transition-transform hover:scale-105 active:scale-95"
          >
            <img
              src="./assets/ui/btn_close_red.png?v=3"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="h-10 w-10 sm:h-12 sm:w-12 object-contain drop-shadow-[0_4px_6px_rgba(16,10,38,0.5)]"
            />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="fx-ribbon-drop relative -mt-9 mb-3 flex items-center justify-center px-10">
      <div className="game-ribbon-purple flex max-w-full items-center gap-2 sm:gap-3 rounded-2xl px-4 sm:px-6 py-2 shadow-md pointer-events-none">
        <span className="h-2.5 w-2.5 shrink-0 rotate-45 bg-[#FFF4D6] border-2 border-[#231942]" aria-hidden="true" />
        <h2 className="game-text-outline text-lg sm:text-2xl font-bold tracking-wide whitespace-nowrap truncate">
          {title}
        </h2>
        <span className="h-2.5 w-2.5 shrink-0 rotate-45 bg-[#FFF4D6] border-2 border-[#231942]" aria-hidden="true" />
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-0 sm:-right-2 -top-1 z-20 cursor-pointer transition-transform hover:scale-105 active:scale-95"
        >
          <img
            src="./assets/ui/btn_close_red.png?v=3"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="h-10 w-10 sm:h-12 sm:w-12 object-contain drop-shadow-[0_4px_6px_rgba(16,10,38,0.5)]"
          />
        </button>
      )}
    </div>
  );
};

/** Exact 5-tab full-width bottom navigation dock matching the approved World Select mockup */
const BottomGameNav: React.FC<{
  active: ScreenRoute;
  locale: LocaleCode;
  dailyDone: boolean;
  onNavigate: (r: ScreenRoute) => void;
}> = ({ active, locale, dailyDone, onNavigate }) => {
  const tabs: {
    id: ScreenRoute;
    label: string;
    icon: NavIconKind;
    isCenter?: boolean;
    badge?: boolean;
  }[] = [
    {
      id: 'cosmetics',
      label: locale === 'id-ID' ? 'Gaya' : 'Style',
      icon: 'daily',
    },
    {
      id: 'characters',
      label: locale === 'id-ID' ? 'Karakter' : 'Heroes',
      icon: 'heroes',
    },
    {
      id: 'hub',
      label: locale === 'id-ID' ? 'Dunia' : 'Worlds',
      icon: 'worlds',
      isCenter: true,
      badge: !dailyDone,
    },
    {
      id: 'achievements',
      label: locale === 'id-ID' ? 'Lencana' : 'Quests',
      icon: 'badges',
    },
    {
      id: 'stats',
      label: locale === 'id-ID' ? 'Progres' : 'Journey',
      icon: 'social',
    },
  ];

  return (
    <nav
      aria-label="Main navigation"
      className="fx-slide-up pointer-events-auto bottom-dock fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-center px-1 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex w-full max-w-[680px] items-end justify-between">
        {tabs.map((tab, idx) => {
          const isActive =
            active === tab.id || (tab.id === 'hub' && active === 'levels');
          return (
            <button
              key={tab.id}
              onClick={() => onNavigate(tab.id)}
              className={`relative flex flex-1 flex-col items-center justify-end transition-transform active:scale-95 ${
                isActive && tab.isCenter
                  ? 'bottom-dock-active-tab -mt-4 pb-2 pt-2 z-10'
                  : isActive
                    ? 'bottom-dock-active-tab -mt-3 pb-2 pt-1.5 z-10'
                    : 'pb-2 pt-2 hover:bg-white/5'
              } ${
                !isActive && idx < tabs.length - 1
                  ? 'border-r border-[#493A85]/45'
                  : ''
              }`}
            >
              <div className="relative">
                <GameNavIcon
                  kind={tab.icon}
                  className={`select-none transition-transform ${
                    isActive
                      ? 'h-12 w-12 sm:h-13 sm:w-13 drop-shadow-[0_3px_4px_rgba(16,10,36,0.55)]'
                      : 'h-9 w-9 sm:h-10 sm:w-10 opacity-95 drop-shadow-[0_2px_3px_rgba(16,10,36,0.4)]'
                  }`}
                />
                {tab.badge && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#1B1338] bg-[#45E055] shadow-sm"
                  />
                )}
              </div>
              <span
                className={`mt-0.5 text-[10.5px] sm:text-xs font-bold leading-none whitespace-nowrap ${
                  isActive
                    ? 'game-text-outline-sm text-white'
                    : 'text-[#CFC6F0]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const MenuScreens: React.FC<MenuScreensProps> = ({
  route,
  save,
  selectedWorld,
  onNavigate,
  onSelectWorld,
  onStartLevel,
  onStartMixed,
  onQuickPlay,
  onSelectCompanion,
  onSelectCosmetic,
  onUpdateSettings,
  onUpdatePlayerName,
  onResetSave,
}) => {
  const locale = save.settings.locale;
  const totalStars = getTotalStars(save);
  const completedCount = getCompletedCount(save);
  const levelInfo = getPlayerLevel(save.xp);
  const todayKey = getTodayDateKey();
  const dailyDone = Boolean(save.dailyHistory[todayKey]);

  const prevRouteRef = useRef<ScreenRoute>(route);
  const [animSeed, setAnimSeed] = useState<number>(() => Math.floor(Math.random() * 4));
  useEffect(() => {
    if (prevRouteRef.current !== route) {
      prevRouteRef.current = route;
      setAnimSeed((prev) => prev + 1 + Math.floor(Math.random() * 3));
    }
  }, [route]);
  const stageAnim = pickRandomStageAnim(animSeed);

  const handleExport = () => {
    const blob = new Blob([exportSaveAsJson(save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `peekamind-save-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /* EXACT TOP RESOURCE BAR matching image_632a6665.png with precision mobile spacing */
  const TopGameBar = (
    <header className="fx-slide-down pointer-events-auto world-top-bar fixed inset-x-0 top-0 z-30 flex justify-center px-2.5 sm:px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
      <div className="flex w-full max-w-[680px] items-center justify-between gap-2 sm:gap-3.5">
        {/* Piko circular avatar overlapping cleanly */}
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          aria-label={locale === 'id-ID' ? 'Profil pemain' : 'Player profile'}
          className="relative shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
        >
          <img
            src="./assets/ui/avatar_piko.png?v=3"
            alt={save.playerName}
            draggable={false}
            className="h-11 w-11 sm:h-15 sm:w-15 -mb-2.5 select-none object-contain drop-shadow-[0_4px_10px_rgba(12,7,30,0.34)]"
          />
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border-2 border-[#1B1338] bg-[#FFE26A] px-1.5 py-[1px] font-display text-[9.5px] font-bold leading-none text-[#2A1E52] tabular-nums shadow">
            Lv{levelInfo.level}
          </span>
        </button>

        {/* Star & Streak dark-indigo recessed pills with protruding 3D icons */}
        <div className="flex min-w-0 flex-1 items-center justify-center gap-3 sm:gap-5 px-0.5 sm:px-1">
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="world-resource-pill relative flex min-w-0 flex-1 max-w-[122px] items-center justify-center py-1 pl-6 pr-2 sm:py-1.5 sm:pl-9 sm:pr-3.5 cursor-pointer transition-transform hover:brightness-110 active:scale-95"
          >
            <img
              src="./assets/ui/star_gold.png?v=3"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute -left-2.5 h-7.5 w-7.5 sm:-left-3 sm:h-10 sm:w-10 select-none object-contain drop-shadow-[0_3px_7px_rgba(12,7,30,0.35)]"
            />
            <span className="game-text-outline-sm text-[12px] sm:text-base font-bold tabular-nums truncate">
              {totalStars.toLocaleString()}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('daily')}
            className="world-resource-pill relative flex min-w-0 flex-1 max-w-[136px] items-center justify-center py-1 pl-5.5 pr-2 sm:py-1.5 sm:pl-8 sm:pr-3.5 cursor-pointer transition-transform hover:brightness-110 active:scale-95"
          >
            <img
              src="./assets/ui/flame_icon.png?v=3"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute -left-2 h-7.5 w-7.5 sm:-left-2.5 sm:h-10 sm:w-10 select-none object-contain drop-shadow-[0_3px_7px_rgba(12,7,30,0.35)]"
            />
            <span className="game-text-outline-sm text-[12px] sm:text-base font-bold tabular-nums whitespace-nowrap truncate">
              {save.currentStreak} Streak
            </span>
          </button>
        </div>

        {/* Home & Settings action buttons */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onNavigate('title')}
            aria-label={locale === 'id-ID' ? 'Kembali ke Home' : 'Back to Home'}
            title={locale === 'id-ID' ? 'Home' : 'Home'}
            className="game-btn game-btn-gold flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl !border-[2.5px] cursor-pointer"
          >
            <Home className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2.6]" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label={locale === 'id-ID' ? 'Pengaturan' : 'Settings'}
            className="shrink-0 cursor-pointer transition-transform hover:scale-105 hover:brightness-105 active:scale-95"
          >
            <img
              src="./assets/ui/settings_btn.png?v=3"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="h-9.5 w-9.5 sm:h-12 sm:w-12 select-none object-contain drop-shadow-[0_4px_9px_rgba(12,7,30,0.34)]"
            />
          </button>
        </div>
      </div>
    </header>
  );

  /* ==================== MAIN WORLD SELECT HUB ==================== */
  if (route === 'hub') {
    return (
      <div className="world-select-backdrop fixed inset-0 z-20 flex flex-col">
        <AmbientBackdropFx />
        {TopGameBar}

        {/* Scrollable 2-column World Select stage */}
        <main className="peek-scroll relative z-10 flex-1 overflow-x-hidden overflow-y-auto px-3 sm:px-4 pt-[72px] sm:pt-[84px] pb-[94px] sm:pb-[102px]">
          <div key={`stage-${route}`} className={`${stageAnim} mx-auto w-full max-w-[660px] space-y-3 sm:space-y-4`}>
            {/* Arched golden ribbon banner */}
            <div className="pt-1 pb-0.5">
              <RibbonHeader
                title={locale === 'id-ID' ? 'PILIH DUNIA' : 'WORLD SELECT'}
                tone="gold"
              />
            </div>

            {/* 2 x 5 Cream Parchment Isometric World Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
              {WORLDS.map((w, idx) => {
                const solvedInWorld = Object.keys(save.levelProgress).filter((k) =>
                  k.startsWith(`${w.id}:`),
                ).length;
                const pct = Math.round((solvedInWorld / w.totalLevels) * 100);
                const locked = totalStars < w.unlockStars;
                const worldName = t(locale, w.nameKey);
                const nameParts = worldName.split(' ');
                const line1 = nameParts[0] ?? worldName;
                const line2 = nameParts.slice(1).join(' ');

                return (
                  <button
                    key={w.id}
                    disabled={locked}
                    onClick={() => {
                      onSelectWorld(w.id);
                      onNavigate('levels');
                    }}
                    style={
                      {
                        '--stagger-i': idx,
                        '--card-tilt': idx % 2 === 0 ? '-1.4deg' : '1.4deg',
                      } as React.CSSProperties
                    }
                    className={`fx-card-in world-parchment-card flex min-w-0 flex-col justify-between px-2 pb-2 pt-2 sm:px-3 sm:pb-2.5 sm:pt-2.5 text-left ${
                      locked ? 'world-parchment-locked cursor-not-allowed' : ''
                    }`}
                  >
                    {/* Top row: gold-rimmed badge left + stacked ribbon title right */}
                    <div className="flex items-center gap-1 sm:gap-2 min-h-[70px] sm:min-h-[92px]">
                      <div className="flex w-[44%] shrink-0 items-center justify-center">
                        <GameWorldBadge
                          mode={w.id}
                          size={86}
                          className={`!h-auto !w-full max-w-[66px] sm:max-w-[92px] ${
                            locked ? 'grayscale-[35%] opacity-85' : ''
                          }`}
                        />
                      </div>

                      <div className="relative z-10 flex min-w-0 flex-1 flex-col items-center justify-center text-center px-0.5">
                        <span className="game-text-outline-sm block max-w-full text-[13px] sm:text-[18px] font-bold leading-[1.08] text-white drop-shadow-[0_2px_0_#2A1E52] truncate">
                          {line1}
                        </span>
                        {line2 && (
                          <div
                            className="world-ribbon-tag mt-0.5 inline-flex max-w-full items-center justify-center px-1.5 py-[2px] sm:px-2.5 sm:py-0.5"
                            style={{ background: WORLD_RIBBON_STYLES[w.id] }}
                          >
                            <span className="game-text-outline-sm text-[10.5px] sm:text-[15px] font-bold leading-none whitespace-nowrap truncate">
                              {line2}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom row: Overlapping gold star + glossy green progress bar OR Lock */}
                    {locked ? (
                      <div className="relative mt-1.5 flex h-[21px] sm:h-[24px] items-center justify-center rounded-full border-2 border-[#7E705B] bg-[#ABA08C]/75">
                        <GameLockShield size={18} className="mr-1" />
                        <span className="game-text-outline-sm text-[10.5px] sm:text-xs font-bold tracking-wider">
                          LOCKED
                        </span>
                      </div>
                    ) : (
                      <div className="relative mt-1.5 flex items-center pl-3.5 sm:pl-4">
                        <img
                          src="./assets/ui/star_gold.png?v=3"
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="pointer-events-none absolute left-0 z-10 h-5 w-5 sm:h-7 sm:w-7 select-none object-contain drop-shadow-[0_2px_5px_rgba(20,12,42,0.26)]"
                        />
                        <div className="world-progress-track relative flex h-[18px] sm:h-[22px] w-full items-center">
                          <div
                            className="world-progress-fill h-full transition-all duration-300"
                            style={{ width: `${pct > 0 ? Math.max(12, pct) : 0}%` }}
                          />
                          <span className="game-text-outline-sm absolute inset-0 flex items-center justify-center text-[10.5px] sm:text-[12.5px] font-bold tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Play Mode Strip below the 10 world cards (all real modes preserved!) */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-1">
              <button
                onClick={onQuickPlay}
                className="fx-shimmer-host game-btn game-btn-green flex min-h-[44px] min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-2xl px-1.5 sm:px-2 py-2"
              >
                <Play className="h-3.5 w-3.5 shrink-0 fill-white stroke-[#231942]" />
                <span className="game-text-outline-sm text-[11px] sm:text-sm font-bold truncate">
                  {t(locale, 'hub.quick_play')}
                </span>
              </button>

              <button
                onClick={onStartMixed}
                className="game-btn game-btn-purple flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-2xl px-1.5 sm:px-2 py-2"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="game-text-outline-sm text-[11px] sm:text-sm font-bold truncate">
                  {t(locale, 'hub.mixed')}
                </span>
              </button>

              <button
                onClick={() => onStartLevel(WORLDS[0].id, 1, 'zen')}
                className="game-btn game-btn-blue flex min-h-[44px] min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-2xl px-1.5 sm:px-2 py-2"
              >
                <GameOrbIcon kind="heart" size={20} className="shrink-0" />
                <span className="game-text-outline-sm text-[11px] sm:text-sm font-bold truncate">
                  {t(locale, 'hub.zen')}
                </span>
              </button>
            </div>

            {/* Interactive 5-card fanned Spotlight Deck on spotlighted purple pedestal */}
            <SpotlightCardDeck
              locale={locale}
              onSelectWorld={(mode) => {
                onSelectWorld(mode);
                onNavigate('levels');
              }}
            />
          </div>
        </main>

        <BottomGameNav active={route} locale={locale} dailyDone={dailyDone} onNavigate={onNavigate} />
      </div>
    );
  }

  /* Reusable Framed Modal Shell for sub-screens */
  const renderFramedModal = (
    title: string,
    tone: 'gold' | 'purple' | 'mint',
    content: React.ReactNode,
  ) => (
    <div className="world-select-backdrop fixed inset-0 z-20 flex flex-col">
      <AmbientBackdropFx />
      {TopGameBar}
      <main className="relative z-10 flex flex-1 min-h-0 flex-col overflow-x-hidden px-3 sm:px-4 pt-[102px] sm:pt-[114px] pb-[92px] sm:pb-[100px]">
        <div
          key={`stage-${route}`}
          className={`${stageAnim} pointer-events-auto relative mx-auto flex w-full max-w-[660px] flex-1 min-h-0 flex-col game-modal px-3 sm:px-4 pt-4 pb-3.5`}
        >
          <RibbonHeader title={title} tone={tone} onClose={() => onNavigate('hub')} />
          <div className="peek-scroll flex-1 overflow-y-auto pl-1.5 pr-2.5 pt-1.5 pb-5">{content}</div>
        </div>
      </main>
      <BottomGameNav active={route} locale={locale} dailyDone={dailyDone} onNavigate={onNavigate} />
    </div>
  );

  if (route === 'levels') {
    const world = WORLD_BY_ID[selectedWorld];
    const tiers = [
      { label: 'BEGINNER', range: [1, 5] },
      { label: 'EASY', range: [6, 10] },
      { label: 'MEDIUM', range: [11, 15] },
      { label: 'HARD', range: [16, 20] },
      { label: 'EXPERT', range: [21, 25] },
      { label: 'MASTER', range: [26, 30] },
    ];
    return renderFramedModal(
      t(locale, world.nameKey).toUpperCase(),
      'gold',
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 game-slot p-3.5">
          <div className="flex items-center gap-3">
            <GameWorldBadge mode={world.id} size={62} />
            <div>
              <p className="text-sm font-bold text-[#231942]">{t(locale, world.descKey)}</p>
              <p className="text-xs font-semibold text-[#64568C]">30 levels · 6 difficulty tiers</p>
            </div>
          </div>
          <button
            onClick={() => onStartLevel(world.id, 100 + Math.floor(Math.random() * 900), 'practice')}
            className="game-btn game-btn-purple rounded-xl px-4 py-2 text-xs font-bold"
          >
            <span className="game-text-outline-sm">
              {locale === 'id-ID' ? 'Seed Acak' : 'Seeded Practice'}
            </span>
          </button>
        </div>

        {tiers.map((tier) => (
          <div key={tier.label}>
            <div className="mb-2 text-xs font-extrabold tracking-wider text-[#5A4A82]">
              {tier.label}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: tier.range[1] - tier.range[0] + 1 }, (_, i) => {
                const n = tier.range[0] + i;
                const rec = save.levelProgress[`${world.id}:${n}`];
                return (
                  <button
                    key={n}
                    onClick={() => onStartLevel(world.id, n, 'adventure')}
                    style={{ '--stagger-i': Math.min(i + (tier.range[0] - 1) * 0.35, 14) } as React.CSSProperties}
                    className={`fx-card-in game-btn flex min-h-[60px] flex-col items-center justify-center rounded-2xl ${
                      rec ? 'game-btn-green' : 'game-btn-cream'
                    }`}
                  >
                    <span
                      className={`${
                        rec ? 'game-text-outline-sm' : 'text-[#231942]'
                      } font-display text-lg sm:text-xl font-bold tabular-nums`}
                    >
                      {n}
                    </span>
                    <span className="text-[11px] font-bold text-[#FFC72C] drop-shadow-[0_1px_0_#231942]">
                      {rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '···'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>,
    );
  }

  if (route === 'daily') {
    const recentDays = Object.entries(save.dailyHistory)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 5);
    return (
      <div className="world-select-backdrop fixed inset-0 z-20 flex flex-col">
        <AmbientBackdropFx />
        {TopGameBar}
        <main className="peek-scroll relative z-10 flex flex-1 flex-col items-center overflow-x-hidden overflow-y-auto px-3 sm:px-4 pt-[108px] sm:pt-[116px] pb-[94px] sm:pb-[98px]">
          <div
            key={`stage-${route}`}
            className={`${stageAnim} relative my-auto w-full max-w-[min(380px,calc(100vw-24px))] popup-parchment px-4 sm:px-5 pt-5 pb-5`}
          >
            {/* Mint-teal arched ribbon + glossy circular red X */}
            <RibbonHeader
              title={locale === 'id-ID' ? 'PUZZLE HARIAN' : 'DAILY PUZZLE'}
              tone="mint"
              onClose={() => onNavigate('hub')}
            />

            {/* Upper preview well with wooden tower + tilted star calendar */}
            <div className="popup-well relative flex min-h-[156px] items-center justify-center overflow-visible p-4">
              <GameSparkles
                size={34}
                className="fx-twinkle pointer-events-none absolute left-3 top-3 w-8 opacity-90"
              />
              <img
                src="./assets/ui/daily_tower_art.png?v=3"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="relative z-10 h-32 sm:h-36 w-auto select-none object-contain drop-shadow-[0_6px_8px_rgba(62,40,14,0.28)]"
              />
              <img
                src="./assets/ui/daily_calendar.png?v=3"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="pointer-events-none absolute right-2 top-2 z-20 h-16 sm:h-[72px] w-auto rotate-[8deg] select-none object-contain drop-shadow-[0_5px_6px_rgba(40,26,10,0.3)]"
              />
            </div>

            {/* Subtle date & completion status caption */}
            <div className="mt-2.5 text-center text-xs font-extrabold tracking-wide text-[#6A578D] tabular-nums">
              {todayKey} ·{' '}
              {dailyDone
                ? locale === 'id-ID'
                  ? 'Selesai hari ini ✓'
                  : 'Completed today ✓'
                : locale === 'id-ID'
                  ? 'Tantangan baru siap dimainkan!'
                  : 'Fresh challenge ready!'}
            </div>

            {/* Lower reward strip */}
            <div className="popup-well mt-2.5 flex items-center justify-around px-3 py-3">
              <div className="flex flex-col items-center gap-0.5">
                <img
                  src="./assets/ui/icon_coins.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-11 w-11 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                />
                <span className="game-text-outline-sm text-sm font-bold tabular-nums">+150</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <img
                  src="./assets/ui/star_gold.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-11 w-11 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                />
                <span className="game-text-outline-sm text-sm font-bold tabular-nums">+3</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <img
                  src="./assets/ui/icon_flame_shield.png?v=3"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-11 w-11 object-contain drop-shadow-[0_2px_3px_rgba(40,26,10,0.28)]"
                />
                <span className="game-text-outline-sm text-sm font-bold tabular-nums">
                  {save.currentStreak}
                </span>
              </div>
            </div>

            {/* Double-beveled bottom action buttons (HINT + PLAY NOW) */}
            <div className="mt-4 grid grid-cols-[1fr_1.45fr] gap-3">
              <button
                onClick={() => onNavigate('help')}
                className="btn-bevel-gold flex min-h-[52px] items-center justify-center px-3 py-2"
              >
                <span className="game-text-outline text-base sm:text-lg font-bold tracking-wide uppercase">
                  {locale === 'id-ID' ? 'PETUNJUK' : 'HINT'}
                </span>
              </button>
              <button
                onClick={() => onStartLevel('number_tower', 1, 'daily', true)}
                className="fx-shimmer-host btn-bevel-green flex min-h-[52px] items-center justify-center px-4 py-2"
              >
                <span className="game-text-outline text-base sm:text-lg font-bold tracking-wide uppercase whitespace-nowrap">
                  {dailyDone
                    ? locale === 'id-ID'
                      ? 'MAIN LAGI'
                      : 'PLAY AGAIN'
                    : locale === 'id-ID'
                      ? 'MAIN'
                      : 'PLAY NOW'}
                </span>
              </button>
            </div>

            {/* Compact recent daily log (if any) */}
            {recentDays.length > 0 && (
              <div className="mt-4 space-y-1.5 border-t-2 border-[#30245B]/12 pt-3">
                <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-[#6A578D]">
                  {locale === 'id-ID' ? 'Catatan Terakhir' : 'Recent Runs'}
                </div>
                {recentDays.slice(0, 3).map(([date, info]) => (
                  <div
                    key={date}
                    className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-1.5 text-xs font-bold text-[#2A1E52] tabular-nums"
                  >
                    <span>{date}</span>
                    <span className="inline-flex items-center gap-1 text-[#C47400]">
                      <GameStarIcon size={14} />
                      {info.stars} · {info.score} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
        <BottomGameNav active={route} locale={locale} dailyDone={dailyDone} onNavigate={onNavigate} />
      </div>
    );
  }

  if (route === 'stats') {
    const domains: SkillDomain[] = ['pattern', 'logic', 'numbers', 'word', 'spatial'];
    return renderFramedModal(
      locale === 'id-ID' ? 'PERJALANAN' : 'BRAIN JOURNEY',
      'mint',
      <div className="space-y-4">
        <div className="game-slot p-3.5 text-xs font-semibold text-[#5A4A82]">
          {t(locale, 'skill.disclaimer')}
        </div>
        <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">LEVEL</div>
            <div className="font-display text-2xl font-bold text-[#231942]">{levelInfo.level}</div>
          </div>
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">STARS</div>
            <div className="font-display text-2xl font-bold text-[#D68600]">{totalStars}</div>
          </div>
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">SOLVED</div>
            <div className="font-display text-2xl font-bold text-[#169B4D]">
              {completedCount}/{WORLDS.length * CAMPAIGN_LEVELS_PER_MODE}
            </div>
          </div>
        </div>
        <div className="space-y-3">
          {domains.map((dom) => {
            const st = save.skillStats[dom];
            const pct = Math.min(100, st.solved * 5);
            return (
              <div key={dom} className="game-slot p-3.5">
                <div className="flex justify-between text-sm font-bold mb-1.5 tabular-nums">
                  <span>{t(locale, `skill.${dom}`)}</span>
                  <span className="text-[#5A4A82]">
                    {st.solved} solved · {st.recentAccuracy}%
                  </span>
                </div>
                <div className="world-progress-track h-4">
                  <div className="world-progress-fill h-full" style={{ width: `${Math.max(6, pct)}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Utility row for Records / History / Help / Privacy / About */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t-2 border-[#231942]/10">
          <button onClick={() => onNavigate('history')} className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold">
            {locale === 'id-ID' ? 'Riwayat' : 'History'}
          </button>
          <button onClick={() => onNavigate('leaderboards')} className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold">
            {locale === 'id-ID' ? 'Rekor' : 'Records'}
          </button>
          <button onClick={() => onNavigate('help')} className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold">
            {locale === 'id-ID' ? 'Bantuan' : 'Help'}
          </button>
          <button onClick={() => onNavigate('privacy')} className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold">
            {locale === 'id-ID' ? 'Privasi' : 'Privacy'}
          </button>
          <button onClick={() => onNavigate('about')} className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold">
            {locale === 'id-ID' ? 'Info' : 'About'}
          </button>
        </div>
      </div>,
    );
  }

  if (route === 'characters') {
    const companionCards: Record<CompanionId, { frame: CardFrameTone; art: string }> = {
      piko: { frame: 'green', art: './assets/ui/piko_jump.png?v=3' },
      momo: { frame: 'red', art: './assets/ui/card_art_puzzle_train.png?v=3' },
      bibi: { frame: 'gold', art: './assets/ui/card_art_number_tower.png?v=3' },
      nilo: { frame: 'cyan', art: './assets/ui/card_art_cube_factory.png?v=3' },
      lumi: { frame: 'purple', art: './assets/ui/card_art_shape_mystery.png?v=3' },
    };
    return renderFramedModal(
      locale === 'id-ID' ? 'KARAKTER' : 'HEROES',
      'purple',
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 px-1 pt-1">
          {COMPANIONS.map((c, idx) => {
            const unlocked = isCompanionUnlocked(save, c.id);
            const active = save.selectedCompanion === c.id;
            const cardMeta = companionCards[c.id];
            return (
              <div
                key={c.id}
                style={
                  {
                    '--stagger-i': idx,
                    '--card-tilt': idx % 2 === 0 ? '-1.8deg' : '1.8deg',
                  } as React.CSSProperties
                }
                className="fx-card-in flex flex-col items-center"
              >
                <CollectibleCard
                  frame={cardMeta.frame}
                  artSrc={cardMeta.art}
                  title={c.name}
                  subtitle={
                    unlocked ? (active ? 'EQUIPPED' : 'TAP TO PICK') : t(locale, c.unlockConditionKey)
                  }
                  badgeText={locale === 'id-ID' ? 'AKTIF' : 'ACTIVE'}
                  active={active}
                  locked={!unlocked}
                  onClick={unlocked ? () => onSelectCompanion(c.id) : undefined}
                />
                <p className="mt-1.5 text-center text-[11px] font-bold text-[#4A3B73] line-clamp-2 px-1">
                  {t(locale, c.personalityKey)}
                </p>
              </div>
            );
          })}
        </div>
      </div>,
    );
  }

  if (route === 'cosmetics') {
    const cosmeticIconSrc: Record<CosmeticId, string> = {
      none: './assets/ui/orb_star.png?v=3',
      sprout: './assets/ui/orb_sprout.png?v=3',
      bowtie: './assets/ui/orb_flame.png?v=3',
      round_glasses: './assets/ui/orb_glasses.png?v=3',
      party_hat: './assets/ui/orb_gem.png?v=3',
      scarf: './assets/ui/orb_heart.png?v=3',
      detective_cap: './assets/ui/badge_little_detective.png?v=3',
      gold_crown: './assets/ui/orb_crown.png?v=3',
    };
    return renderFramedModal(
      locale === 'id-ID' ? 'KOSMETIK' : 'STYLE',
      'gold',
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {COSMETICS.map((cos, idx) => {
          const unlocked = totalStars >= cos.unlockStars && completedCount >= cos.unlockCompleted;
          const active = save.selectedCosmetic === cos.id;
          return (
            <button
              key={cos.id}
              disabled={!unlocked}
              onClick={() => onSelectCosmetic(cos.id)}
              style={
                {
                  '--stagger-i': idx,
                  '--card-tilt': idx % 2 === 0 ? '-1.4deg' : '1.4deg',
                } as React.CSSProperties
              }
              className={`fx-card-in world-parchment-card flex flex-col items-center p-4 text-center ${
                active ? '!bg-[#FFF3BF] ring-4 ring-[#FFC72C]' : ''
              } disabled:opacity-70`}
            >
              <img
                src={cosmeticIconSrc[cos.id] ?? './assets/ui/orb_star.png?v=3'}
                alt={cos.name}
                draggable={false}
                className={`mb-2 h-16 w-16 select-none object-contain drop-shadow-[0_4px_6px_rgba(35,25,66,0.3)] ${
                  unlocked ? '' : 'grayscale opacity-65'
                }`}
              />
              <div className="font-display text-sm font-bold text-[#231942]">{cos.name}</div>
              <div className={`text-[11px] font-bold mt-1 ${active ? 'text-[#169B4D]' : 'text-[#5A4A82]'}`}>
                {unlocked ? (active ? 'Equipped ✓' : 'Equip') : cos.unlockRule}
              </div>
            </button>
          );
        })}
      </div>,
    );
  }

  if (route === 'achievements') {
    const achOrbMap: Record<string, { orb?: OrbKind; badge?: PuzzleModeId }> = {
      first_aha: { orb: 'sprout' },
      curious_ten: { orb: 'gem' },
      fifty_sparks: { orb: 'crown' },
      world_traveler: { badge: 'puzzle_train' },
      all_worlds: { orb: 'crown' },
      star_collector: { orb: 'star' },
      no_rush_zen: { orb: 'heart' },
      daily_spark: { orb: 'flame' },
      streak_3: { orb: 'flame' },
      hint_learner: { orb: 'glasses' },
      tower_architect: { badge: 'number_tower' },
      sharp_detective: { badge: 'little_detective' },
    };
    return renderFramedModal(
      locale === 'id-ID' ? 'PENCAPAIAN' : 'QUESTS',
      'gold',
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ACHIEVEMENTS.map((a, idx) => {
          const done = save.unlockedAchievements.includes(a.id);
          const meta = achOrbMap[a.id];
          return (
            <div
              key={a.id}
              style={{ '--stagger-i': idx } as React.CSSProperties}
              className={`fx-card-in game-slot flex items-center justify-between gap-3 p-3.5 ${
                done ? 'bg-[#E5FCEF] border-[#25AE28]' : 'opacity-85'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`shrink-0 ${done ? '' : 'grayscale opacity-65'}`}>
                  {meta?.badge ? (
                    <GameWorldBadge mode={meta.badge} size={46} />
                  ) : (
                    <GameOrbIcon kind={meta?.orb ?? 'star'} size={44} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-[#231942] leading-tight">
                    {t(locale, a.titleKey)}
                  </div>
                  <p className="text-xs font-semibold text-[#5A4A82] mt-0.5 leading-snug">
                    {t(locale, a.descKey)}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-extrabold tabular-nums shrink-0 ${
                  done ? 'text-[#169B4D]' : 'text-[#7B45CC]'
                }`}
              >
                {done ? '✓' : `+${a.rewardXp} XP`}
              </span>
            </div>
          );
        })}
      </div>,
    );
  }

  if (route === 'history') {
    return renderFramedModal(
      locale === 'id-ID' ? 'RIWAYAT' : 'HISTORY',
      'mint',
      <div className="space-y-2">
        {save.history.length === 0 ? (
          <p className="game-slot p-4 text-sm font-semibold text-[#5A4A82]">
            {locale === 'id-ID'
              ? 'Belum ada puzzle yang diselesaikan.'
              : 'Complete a puzzle to start your log.'}
          </p>
        ) : (
          save.history.map((h) => (
            <div
              key={h.id}
              className="game-slot flex items-center justify-between px-4 py-3 text-sm tabular-nums"
            >
              <div>
                <span className="font-display font-bold text-[#231942]">
                  {t(locale, WORLD_BY_ID[h.mode].nameKey)} #{h.levelNumber}
                </span>
                <span className="ml-2 text-xs font-semibold text-[#5A4A82]">
                  {h.difficulty} · {h.playStyle}
                </span>
              </div>
              <div className="inline-flex items-center gap-1 font-extrabold text-[#D68600]">
                <GameStarIcon size={16} />
                {h.stars} · {h.score}
              </div>
            </div>
          ))
        )}
      </div>,
    );
  }

  if (route === 'leaderboards') {
    return renderFramedModal(
      locale === 'id-ID' ? 'REKOR LOKAL' : 'RECORDS',
      'gold',
      <div className="space-y-3">
        <div className="game-slot p-4 text-xs font-semibold text-[#5A4A82]">
          {locale === 'id-ID'
            ? 'Papan skor online Google Play Games dinonaktifkan di balik feature flag sampai kredensial konsol diatur. Tidak ada pemain atau skor fiktif.'
            : 'Global Google Play Games leaderboards are disabled behind a feature flag until Play Console credentials exist. Zero fake players or scores.'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
          {WORLDS.map((w) => {
            const entries = Object.entries(save.levelProgress).filter(([k]) =>
              k.startsWith(`${w.id}:`),
            );
            const best = entries.reduce((m, [, r]) => Math.max(m, r.bestScore), 0);
            return (
              <div
                key={w.id}
                className="game-slot flex items-center justify-between px-3.5 py-2.5 text-sm font-bold"
              >
                <span className="flex items-center gap-2">
                  <GameWorldBadge mode={w.id} size={34} />
                  {t(locale, w.nameKey)}
                </span>
                <span className="font-mono text-[#169B4D]">{best} pts</span>
              </div>
            );
          })}
        </div>
      </div>,
    );
  }

  if (route === 'profile') {
    return renderFramedModal(
      locale === 'id-ID' ? 'PROFIL' : 'PROFILE',
      'purple',
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex flex-col items-center">
          <img
            src="./assets/ui/avatar_piko.png?v=3"
            alt={save.playerName}
            className="h-24 w-24 object-contain drop-shadow-[0_6px_10px_rgba(35,25,66,0.3)]"
          />
        </div>
        <div className="game-slot p-4">
          <label className="block">
            <span className="text-xs font-extrabold text-[#5A4A82]">
              {locale === 'id-ID' ? 'NAMA PEMAIN' : 'PLAYER NAME'}
            </span>
            <input
              type="text"
              maxLength={24}
              value={save.playerName}
              onChange={(e) => onUpdatePlayerName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border-2 border-[#231942] bg-white px-4 py-2.5 font-display text-lg font-bold text-[#231942]"
            />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">STARS</div>
            <div className="font-display text-2xl font-bold text-[#D68600]">{totalStars}</div>
          </div>
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">SOLVED</div>
            <div className="font-display text-2xl font-bold text-[#169B4D]">{completedCount}</div>
          </div>
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">SCORE</div>
            <div className="font-display text-2xl font-bold text-[#166BC2]">{save.totalScore}</div>
          </div>
        </div>
        <button
          onClick={handleExport}
          className="game-btn game-btn-blue inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-bold"
        >
          <Download className="h-4 w-4" />
          <span className="game-text-outline-sm">
            {locale === 'id-ID' ? 'Ekspor Save JSON' : 'Export Save JSON'}
          </span>
        </button>
      </div>,
    );
  }

  if (route === 'settings') {
    const s = save.settings;
    const ToggleRow: React.FC<{
      label: string;
      checked: boolean;
      onChange: (v: boolean) => void;
    }> = ({ label, checked, onChange }) => (
      <label className="game-slot flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
        <span className="text-sm font-bold text-[#231942]">{label}</span>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="h-5 w-5 accent-[#20C85E]"
        />
      </label>
    );

    return renderFramedModal(
      locale === 'id-ID' ? 'PENGATURAN' : 'SETTINGS',
      'purple',
      <div className="space-y-4">
        <div className="game-slot p-4">
          <div className="mb-2 text-xs font-extrabold text-[#5A4A82]">
            {t(locale, 'settings.language').toUpperCase()}
          </div>
          <div className="flex flex-wrap gap-2">
            {LOCALE_REGISTRY.filter((l) => l.status === 'complete').map((loc) => (
              <button
                key={loc.code}
                onClick={() => onUpdateSettings({ locale: loc.code as LocaleCode })}
                className={`game-btn rounded-xl px-4 py-2 text-sm font-bold ${
                  s.locale === loc.code ? 'game-btn-gold' : 'game-btn-cream'
                }`}
              >
                <span className={s.locale === loc.code ? 'game-text-outline-sm' : ''}>
                  {loc.nativeLabel}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="game-slot p-4 space-y-2.5">
          <div className="text-xs font-extrabold text-[#5A4A82]">
            {t(locale, 'settings.audio').toUpperCase()}
          </div>
          <label className="block text-sm font-bold">
            <span className="flex justify-between tabular-nums">
              <span>{t(locale, 'settings.music')}</span>
              <span>{Math.round(s.musicVolume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.musicVolume}
              onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
              className="w-full accent-[#20C85E]"
            />
          </label>
          <label className="block text-sm font-bold">
            <span className="flex justify-between tabular-nums">
              <span>{t(locale, 'settings.sfx')}</span>
              <span>{Math.round(s.sfxVolume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.sfxVolume}
              onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
              className="w-full accent-[#20C85E]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <ToggleRow
            label={t(locale, 'settings.mute')}
            checked={s.muted}
            onChange={(v) => onUpdateSettings({ muted: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.haptics')}
            checked={s.haptics}
            onChange={(v) => onUpdateSettings({ haptics: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.reduced_motion')}
            checked={s.reducedMotion}
            onChange={(v) => onUpdateSettings({ reducedMotion: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.high_contrast')}
            checked={s.highContrast}
            onChange={(v) => onUpdateSettings({ highContrast: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.colorblind')}
            checked={s.colorblindPatterns}
            onChange={(v) => onUpdateSettings({ colorblindPatterns: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.large_text')}
            checked={s.largeText}
            onChange={(v) => onUpdateSettings({ largeText: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.show_timer')}
            checked={s.showTimer}
            onChange={(v) => onUpdateSettings({ showTimer: v })}
          />
          <ToggleRow
            label={t(locale, 'settings.left_handed')}
            checked={s.leftHandedHud}
            onChange={(v) => onUpdateSettings({ leftHandedHud: v })}
          />
        </div>

        <div className="flex flex-wrap gap-3 pt-2 pb-1">
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="game-btn game-btn-blue rounded-xl px-4 py-2.5 text-sm font-bold"
          >
            <span className="game-text-outline-sm inline-flex items-center gap-1.5">
              <Shield className="h-4 w-4" /> {t(locale, 'settings.privacy')}
            </span>
          </button>
          <button
            type="button"
            onClick={onResetSave}
            className="game-btn game-btn-red rounded-xl px-4 py-2.5 text-sm font-bold"
          >
            <span className="game-text-outline-sm inline-flex items-center gap-1.5">
              <Trash2 className="h-4 w-4" /> {t(locale, 'settings.delete_data')}
            </span>
          </button>
        </div>
      </div>,
    );
  }

  const infoContent = {
    help: {
      title: locale === 'id-ID' ? 'BANTUAN' : 'HELP',
      body: (
        <div className="space-y-3 text-sm font-semibold text-[#231942]">
          <p className="game-slot p-3.5">
            {locale === 'id-ID'
              ? 'Seret ruang 3D untuk memutar kamera dan mengamati setiap objek dari berbagai sisi.'
              : 'Drag the 3D scene to orbit around every miniature world and inspect hidden angles.'}
          </p>
          <p className="game-slot p-3.5">
            {locale === 'id-ID'
              ? 'Seluruh 4 tingkat petunjuk selalu gratis tanpa iklan paksa.'
              : 'All 4 guided hint tiers are always free without forced ads.'}
          </p>
          <button
            onClick={() => onNavigate('onboarding')}
            className="game-btn game-btn-green inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 font-bold"
          >
            <BookOpen className="h-4 w-4" />
            <span className="game-text-outline-sm">
              {locale === 'id-ID' ? 'Putar Ulang Pengenalan' : 'Replay Onboarding'}
            </span>
          </button>
        </div>
      ),
    },
    privacy: {
      title: locale === 'id-ID' ? 'PRIVASI' : 'PRIVACY',
      body: (
        <div className="space-y-2.5 text-sm font-semibold text-[#231942]">
          <p className="game-slot p-3.5">
            <strong>Local-First:</strong> All progress, stars, streaks, and settings live locally on
            your device inside versioned storage.
          </p>
          <p className="game-slot p-3.5">
            <strong>Zero Psychological Profiling:</strong> We never claim clinical IQ scores or
            collect sensitive health data.
          </p>
          <p className="game-slot p-3.5">
            <strong>Feature Flags:</strong> AdMob ({String(FEATURE_FLAGS.adMobEnabled)}), Play
            Billing ({String(FEATURE_FLAGS.playBillingEnabled)}), Play Games (
            {String(FEATURE_FLAGS.googlePlayGamesEnabled)}).
          </p>
          <button onClick={onResetSave} className="game-btn game-btn-red rounded-xl px-4 py-2 text-xs font-bold">
            <span className="game-text-outline-sm">
              {locale === 'id-ID' ? 'Hapus Semua Data Lokal' : 'Delete All Local Data'}
            </span>
          </button>
        </div>
      ),
    },
    about: {
      title: locale === 'id-ID' ? 'TENTANG' : 'ABOUT',
      body: (
        <div className="space-y-2.5 text-sm font-semibold text-[#231942]">
          <p className="game-slot p-3.5">
            <strong>Peekamind: 3D Brain Puzzle</strong> — “A Little Smarter. A Little Happier.
            Every Day.”
          </p>
          <p className="game-slot p-3.5">
            10 miniature 3D worlds, 300 validated levels across 6 tiers, 5 expressive cube
            companions, zero dark patterns.
          </p>
          <p className="game-slot p-3.5 text-xs text-[#5A4A82]">
            Version 1.0.0 · Support: peekacube.puzzle@gmail.com
          </p>
        </div>
      ),
    },
    credits: {
      title: 'CREDITS',
      body: (
        <div className="space-y-2 text-sm font-semibold text-[#231942]">
          <p className="game-slot p-3">
            Three.js (MIT) · React & Tailwind CSS (MIT) · Lucide Icons (ISC)
          </p>
          <p className="game-slot p-3">
            100% procedural Web Audio synthesis & procedural PBR textures.
          </p>
        </div>
      ),
    },
    feedback: {
      title: 'SUPPORT',
      body: (
        <p className="game-slot p-4 text-sm font-semibold text-[#231942]">
          Contact: peekacube.puzzle@gmail.com
        </p>
      ),
    },
    shop: {
      title: 'SHOP',
      body: (
        <p className="game-slot p-4 text-sm font-semibold text-[#231942]">
          All 10 worlds, 300 levels, and 4 hint tiers are free. Play Billing is disabled behind a
          feature flag until store product IDs are configured.
        </p>
      ),
    },
  };

  const entry = infoContent[route as keyof typeof infoContent] ?? infoContent.about;
  return renderFramedModal(
    entry.title,
    'gold',
    <div className="space-y-4">
      {entry.body}
      <div className="flex flex-wrap gap-2 pt-2">
        <button
          onClick={() => onNavigate('help')}
          className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
        >
          <HelpCircle className="h-3.5 w-3.5" /> Help
        </button>
        <button
          onClick={() => onNavigate('credits')}
          className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
        >
          <Info className="h-3.5 w-3.5" /> Credits
        </button>
        <button
          onClick={() => onNavigate('shop')}
          className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
        >
          <ShoppingBag className="h-3.5 w-3.5" /> Shop
        </button>
        <button
          onClick={() => onNavigate('history')}
          className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
        >
          <Clock className="h-3.5 w-3.5" /> History
        </button>
      </div>
    </div>,
  );
};
