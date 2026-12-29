import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Shuffle,
  Clock,
  Download,
  HelpCircle,
  Home,
  Info,
  Play,
  Shield,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  COMPANIONS,
  COSMETICS,
  DIFFICULTY_TIERS,
  WORLDS,
  WORLD_BY_ID,
} from '../core/catalog';
import { LOCALE_REGISTRY, t } from '../core/i18n';
import {
  exportSaveAsJson,
  getCompletedCount,
  getPlayerLevel,
  getTotalStars,
} from '../core/saveManager';
import { getTodayDateKey } from '../core/rng';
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
} from './GameIcons';
import { SpotlightCardDeck } from './CollectibleCard';
import { CharacterRoom } from './CharacterRoom';
import { AchievementGallery } from './AchievementGallery';
import { ShopScreen } from './ShopScreen';
import type { DebugPurchaseState } from '../core/debugPurchase';
import thirdPartyNotices from '../third-party-notices.txt?raw';
import { AmbientBackdropFx, pickRandomStageAnim } from './UiFxLayer';
import { PeekamindLogo } from './PeekamindLogo';
import { ArenaPicker } from './ArenaPicker';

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
  onRewardCompanion: (id: CompanionId) => void;
  debugShop: DebugPurchaseState;
  onDebugShopChange: (state: DebugPurchaseState) => void;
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
  locale?: LocaleCode;
  largeTitle?: boolean;
  journey?: boolean;
}> = ({ title, tone = 'gold', onClose, locale = 'en-US', largeTitle = false, journey = false }) => {
  if (journey) {
    return (
      <div className="journey-header shrink-0 select-none">
        <div className="journey-ribbon">
          <img
            src={tone === 'gold' ? './assets/ui/journey/ribbon_gold.webp' : tone === 'purple' ? './assets/ui/journey/ribbon_purple.webp' : './assets/ui/journey/ribbon.webp'}
            alt=""
            aria-hidden="true"
            draggable={false}
            width={800}
            height={219}
          />
          <h2 className={`popup-text-gold journey-heading ${title.length > 11 ? 'journey-heading-en' : title.length <= 8 ? 'journey-heading-short' : ''}`}>
            {title}
          </h2>
        </div>
        {onClose && (
          <button type="button" className="journey-close" onClick={onClose} aria-label={t(locale, 'action.close')}>
            <img src="./assets/ui/btn_close_red.png?v=3" alt="" aria-hidden="true" draggable={false} />
          </button>
        )}
      </div>
    );
  }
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
      <div className="fx-ribbon-drop relative mt-0 sm:-mt-12 mb-2 flex items-center justify-center select-none">
        <div className="relative flex w-full max-w-[340px] items-center justify-center pointer-events-none">
          <img
            src={ribbonSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="w-full h-auto max-h-[88px] object-contain drop-shadow-[0_6px_10px_rgba(16,10,38,0.45)]"
          />
          <h2 className={`popup-text-gold absolute inset-0 flex items-center justify-center -translate-y-[10%] font-bold tracking-wider uppercase whitespace-nowrap px-9 truncate ${largeTitle ? 'text-[27px] sm:text-[30px]' : 'text-[16px] sm:text-[23px]'}`}>
            {title}
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t(locale, 'action.close')}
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
    <div className="fx-ribbon-drop relative mt-0 sm:-mt-9 mb-3 flex items-center justify-center px-10">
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
          aria-label={t(locale, 'action.close')}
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

const SettingsToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    className="settings-switch-row"
    onClick={() => onChange(!checked)}
  >
    <span className="settings-switch-label">{label}</span>
    <span className={`settings-switch-track ${checked ? 'settings-switch-on' : ''}`} aria-hidden="true">
      <span className="settings-switch-thumb" />
    </span>
  </button>
);

const SettingsVolumeRow: React.FC<{
  label: string;
  value: number;
  onChange: (value: number) => void;
}> = ({ label, value, onChange }) => (
  <label className="settings-volume-row">
    <span className="settings-volume-label tabular-nums">
      <span>{label}</span><strong>{Math.round(value * 100)}%</strong>
    </span>
    <input
      type="range"
      aria-label={label}
      min={0}
      max={1}
      step={0.05}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="settings-volume-slider"
      style={{ '--settings-range-value': `${Math.round(value * 100)}%` } as React.CSSProperties}
    />
  </label>
);

const SettingsPanel: React.FC<{
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, icon, children }) => (
  <section className="settings-panel">
    <div className="settings-panel-heading">
      <span className="settings-panel-icon" aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
    </div>
    <div className="settings-panel-body">{children}</div>
  </section>
);

const ResetSaveDialog: React.FC<{
  locale: LocaleCode;
  onDismiss: () => void;
  onConfirm: () => void;
}> = ({ locale, onDismiss, onConfirm }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className="settings-reset-dialog"
      role="alertdialog"
      aria-labelledby="settings-reset-title"
      aria-describedby="settings-reset-desc"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
    >
      <div className="settings-reset-icon"><Trash2 aria-hidden="true" size={28} /></div>
      <h2 id="settings-reset-title">{t(locale, 'settings.reset_confirm_title')}</h2>
      <p id="settings-reset-desc">{t(locale, 'settings.reset_confirm_body')}</p>
      <div className="settings-reset-actions">
        <button type="button" className="game-btn game-btn-cream" autoFocus onClick={onDismiss}>{t(locale, 'settings.reset_cancel')}</button>
        <button type="button" className="game-btn game-btn-red" onClick={onConfirm}><span className="game-text-outline-sm">{t(locale, 'settings.reset_confirm')}</span></button>
      </div>
    </dialog>
  );
};

/** Exact 5-tab full-width bottom navigation dock matching the approved World Select mockup */
const BottomGameNav: React.FC<{
  active: ScreenRoute;
  locale: LocaleCode;
  dailyDone: boolean;
  onNavigate: (r: ScreenRoute) => void;
  inFlow?: boolean;
}> = ({ active, locale, dailyDone, onNavigate, inFlow = false }) => {
  const tabs: {
    id: ScreenRoute;
    label: string;
    icon: NavIconKind;
    isCenter?: boolean;
    badge?: boolean;
  }[] = [
    {
      id: 'shop',
      label: locale === 'id-ID' ? 'Toko' : 'Shop',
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
      label: locale === 'id-ID' ? 'Lencana' : 'Badges',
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
      aria-label={t(locale, 'nav.main_navigation')}
      className={`fx-slide-up pointer-events-auto bottom-dock z-30 flex shrink-0 items-stretch justify-center px-1 pb-[env(safe-area-inset-bottom)] ${inFlow ? 'relative' : 'fixed inset-x-0 bottom-0'}`}
      style={inFlow ? undefined : { bottom: 'var(--peek-ad-nav-offset, 0px)' }}
    >
      <div className="flex w-full max-w-[680px] items-end justify-between">
        {tabs.map((tab, idx) => {
          const isActive =
            active === tab.id || (tab.id === 'characters' && active === 'cosmetics') || (tab.id === 'hub' && active === 'levels') ||
            (tab.id === 'stats' && (active === 'history' || active === 'leaderboards'));
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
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
                      : 'h-10 w-10 sm:h-10 sm:w-10 opacity-95 drop-shadow-[0_2px_3px_rgba(16,10,36,0.4)]'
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
                className={`mt-0.5 text-xs font-bold leading-none whitespace-nowrap ${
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
  onRewardCompanion,
  debugShop,
  onDebugShopChange,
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
  const infoReturnRef = useRef<ScreenRoute>('hub');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [animSeed, setAnimSeed] = useState<number>(() => Math.floor(Math.random() * 4));
  useEffect(() => {
    if (prevRouteRef.current !== route) {
      setResetConfirmOpen(false);
      if (route === 'help' || route === 'privacy' || route === 'credits') {
        const from = prevRouteRef.current;
        if (from === 'settings' || from === 'daily' || from === 'about') infoReturnRef.current = from;
        else if (from !== 'help' && from !== 'privacy' && from !== 'credits') infoReturnRef.current = 'hub';
      }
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
    <header className={`fx-slide-down pointer-events-auto world-top-bar z-30 flex justify-center px-2.5 sm:px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 ${route === 'hub' ? 'relative shrink-0' : 'fixed inset-x-0 top-0'}`}>
      <div className="flex w-full max-w-[680px] items-center justify-between gap-2 sm:gap-3.5">
        {/* Piko circular avatar overlapping cleanly */}
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          aria-label={locale === 'id-ID' ? 'Profil pemain' : 'Player profile'}
          className="relative shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
        >
          <span className="world-top-avatar h-11 w-11 sm:h-15 sm:w-15 -mb-2.5">
            <img src="./assets/ui/journey/about_mascot.webp" alt={save.playerName} draggable={false} />
          </span>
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
            <span className="game-text-outline-sm text-sm sm:text-base font-bold tabular-nums truncate">
              {totalStars.toLocaleString(locale)}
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
            <span className="game-text-outline-sm text-sm sm:text-base font-bold tabular-nums whitespace-nowrap truncate">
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

        <main className="peek-scroll world-hub-scroll relative z-10 flex-1 min-h-0 overflow-x-hidden overflow-y-auto">
          <div key={`stage-${route}`} className={`${stageAnim} world-hub-content`}>
            <div className="world-hub-header">
              <RibbonHeader title={t(locale, 'hub.select_world')} tone="gold" locale={locale} journey />
            </div>

            <SpotlightCardDeck
              locale={locale}
              onSelectWorld={(mode) => {
                onSelectWorld(mode);
                onNavigate('levels');
              }}
            />

            <div className="world-hub-modes">
              <button type="button" onClick={onQuickPlay} className="game-btn game-btn-green world-mode-action">
                <Play aria-hidden="true" className="world-mode-play" />
                <span className="game-text-outline-sm">{t(locale, 'hub.quick_play')}</span>
              </button>
              <button type="button" onClick={onStartMixed} className="game-btn game-btn-purple world-mode-action" aria-label={t(locale, 'hub.mixed')}>
                <Shuffle aria-hidden="true" className="world-mode-shuffle" />
                <span className="game-text-outline-sm">{t(locale, 'hub.mixed_short')}</span>
              </button>
              <button type="button" onClick={() => onStartLevel(WORLDS[0].id, 1, 'zen')} className="game-btn game-btn-blue world-mode-action">
                <GameOrbIcon kind="heart" size={48} className="world-mode-heart" />
                <span className="game-text-outline-sm">{t(locale, 'hub.zen')}</span>
              </button>
            </div>

            <section className="mx-auto mt-3 mb-2 w-full max-w-[680px] px-1">
              <div className="mb-1.5 flex items-center justify-between px-1">
                <h2 className="world-hub-section-title !m-0">{t(locale, 'arena.section_title')}</h2>
              </div>
              <ArenaPicker
                selectedArena={save.settings.selectedArena ?? 'classic'}
                locale={locale}
                compact
                onSelect={(arenaId) => onUpdateSettings({ selectedArena: arenaId })}
              />
            </section>

            <h2 className="world-hub-section-title">{t(locale, 'hub.all_worlds')}</h2>
            <div className="world-hub-list">
              {WORLDS.map((w) => {
                // Count campaign levels only, not seeded practice or mixed levels.
                let solvedInWorld = 0;
                for (let level = 1; level <= w.totalLevels; level += 1) {
                  if (save.levelProgress[`${w.id}:${level}`]) solvedInWorld += 1;
                }
                const pct = Math.round(solvedInWorld / w.totalLevels * 100);
                const locked = totalStars < w.unlockStars;
                const worldName = t(locale, w.nameKey);
                const levelLabel = locale === 'id-ID' ? 'level' : (w.totalLevels === 1 ? 'level' : 'levels');
                return (
                  <button
                    type="button"
                    key={w.id}
                    disabled={locked}
                    onClick={() => {
                      onSelectWorld(w.id);
                      onNavigate('levels');
                    }}
                    className={`world-hub-card ${locked ? 'world-hub-card-locked' : ''}`}
                  >
                    <div className="world-hub-card-icon">
                      <GameWorldBadge mode={w.id} size={104} className="!w-full !h-auto" />
                    </div>
                    <div className="world-hub-card-info">
                      <span className="world-hub-card-name">{worldName}</span>
                      <span className="world-hub-card-levels">{solvedInWorld}/{w.totalLevels} {levelLabel}</span>
                      {locked ? (
                        <span className="world-hub-card-locked-label">
                          <GameLockShield size={22} /> {locale === 'id-ID' ? 'Raih' : 'Earn'} {w.unlockStars} ★
                        </span>
                      ) : (
                        <div className="world-progress-track world-hub-progress" role="progressbar" aria-label={t(locale, 'hub.progress_label')} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                          <div className="world-progress-fill h-full" style={{ width: `${pct}%` }} />
                          <span>{pct}%</span>
                        </div>
                      )}
                    </div>
                    <span className="world-hub-arrow" aria-hidden="true">
                      {locked ? <GameLockShield size={29} /> : <ChevronRight strokeWidth={4} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </main>

        <BottomGameNav active={route} locale={locale} dailyDone={dailyDone} onNavigate={onNavigate} inFlow />
      </div>
    );
  }

  /* Reusable Framed Modal Shell for sub-screens */
  const isJourney = route === 'characters' || route === 'cosmetics' || route === 'achievements' || route === 'shop' || route === 'help' || route === 'credits' || route === 'stats' || route === 'history' || route === 'leaderboards' || route === 'settings' || route === 'about';
  const flowDock = route === 'cosmetics' || isJourney;
  const renderFramedModal = (
    title: string,
    tone: 'gold' | 'purple' | 'mint',
    content: React.ReactNode,
    subtitle?: string,
  ) => (
    <div className="world-select-backdrop fixed inset-0 z-20 flex flex-col">
      <AmbientBackdropFx />
      {TopGameBar}
      <main className={`relative z-10 flex flex-1 min-h-0 flex-col overflow-x-hidden px-3 sm:px-4 pt-[106px] sm:pt-[114px] ${isJourney ? 'journey-main' : flowDock ? 'pb-6' : 'pb-[calc(108px+var(--peek-ad-nav-offset,0px))] sm:pb-[calc(100px+var(--peek-ad-nav-offset,0px))]'}`}>
        <div
          key={`stage-${route}`}
          className={`${stageAnim} pointer-events-auto relative mx-auto flex w-full max-w-[660px] flex-1 min-h-0 flex-col game-modal ${isJourney ? 'journey-modal' : 'px-3 sm:px-4 pt-4 pb-3.5'} ${route === 'achievements' || route === 'shop' ? 'badge-modal' : ''}`}
        >
          <RibbonHeader
            title={title}
            tone={tone}
            locale={locale}
            onClose={() => onNavigate(route === 'history' || route === 'leaderboards' ? 'stats' :
              route === 'about' ? 'settings' :
              route === 'help' || route === 'privacy' || route === 'credits' ? infoReturnRef.current : 'hub')}
            largeTitle={route === 'cosmetics'}
            journey={isJourney}
          />
          {subtitle && <p className="cosmetic-collection-subtitle">{subtitle}</p>}
          <div className={`peek-scroll flex-1 min-h-0 overflow-y-auto ${isJourney ? 'journey-scroll' : 'pl-1.5 pr-2.5 pt-1.5 pb-16'}`}>{content}</div>
        </div>
      </main>
      <div className={route === 'shop' ? 'shop-dock' : 'contents'}>
        <BottomGameNav active={route} locale={locale} dailyDone={dailyDone} onNavigate={onNavigate} inFlow={flowDock} />
      </div>
      {resetConfirmOpen && (
        <ResetSaveDialog locale={locale} onDismiss={() => setResetConfirmOpen(false)}
          onConfirm={() => { setResetConfirmOpen(false); onResetSave(); }} />
      )}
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
              <p className="text-xs font-semibold text-[#64568C]">{t(locale, 'world.levels_tiers')}</p>
            </div>
          </div>
          <button
            onClick={() => onStartLevel(world.id, 1, 'practice')}
            className="game-btn game-btn-purple rounded-xl px-4 py-2 text-xs font-bold"
          >
            <span className="game-text-outline-sm">
              {locale === 'id-ID' ? 'Latihan Acak' : 'Shuffle Practice'}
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
        <main className="peek-scroll relative z-10 flex flex-1 flex-col items-center overflow-x-hidden overflow-y-auto px-3 sm:px-4 pt-[108px] sm:pt-[116px] pb-[calc(112px+var(--peek-ad-nav-offset,0px))] sm:pb-[calc(98px+var(--peek-ad-nav-offset,0px))]">
          <div
            key={`stage-${route}`}
            className={`${stageAnim} relative my-auto w-full max-w-[min(380px,calc(100vw-24px))] popup-parchment px-4 sm:px-5 pt-5 pb-5`}
          >
            {/* Mint-teal arched ribbon + glossy circular red X */}
            <RibbonHeader
              title={locale === 'id-ID' ? 'PUZZLE HARIAN' : 'DAILY PUZZLE'}
              tone="mint"
              locale={locale}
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
    // Measure unique campaign puzzles, not repeat runs or seeded practice levels.
    const domainProgress = domains.map((domain) => {
      const worlds = WORLDS.filter((w) => w.skill === domain);
      const total = worlds.reduce((sum, world) => sum + world.totalLevels, 0);
      const solved = worlds.reduce((sum, world) => {
        let count = 0;
        for (let n = 1; n <= world.totalLevels; n++) {
          if (save.levelProgress[`${world.id}:${n}`]) count++;
        }
        return sum + count;
      }, 0);
      return { domain, total, solved, pct: total > 0 ? 100 * solved / total : 0 };
    });
    const campaignSolved = domainProgress.reduce((sum, d) => sum + d.solved, 0);
    const campaignTotal = domainProgress.reduce((sum, d) => sum + d.total, 0);
    const summaries = [
      { label: t(locale, 'stats.level'), value: levelInfo.level.toLocaleString(locale), icon: 'orb_crown.png?v=3', tone: 'level' },
      { label: t(locale, 'stats.stars'), value: totalStars.toLocaleString(locale), icon: 'star_gold.png?v=3', tone: 'stars' },
      { label: t(locale, 'stats.solved'), value: completedCount.toLocaleString(locale), icon: 'cosmetics/puzzle_piece.webp', tone: 'puzzles' },
    ];
    return renderFramedModal(
      locale === 'id-ID' ? 'PERJALANAN' : 'BRAIN JOURNEY',
      'mint',
      <div className="journey-content">
        <div className="journey-summary">
          {summaries.map((item) => (
            <div key={item.tone} className={`journey-summary-card journey-summary-${item.tone}`}>
              <img src={`./assets/ui/${item.icon}`} alt="" aria-hidden="true" draggable={false} />
              <span className="journey-summary-label">{item.label}</span>
              <strong className="journey-summary-value tabular-nums">{item.value}</strong>
            </div>
          ))}
        </div>
        <p className="text-center text-xs font-bold text-[#5A4A82] tabular-nums">{t(locale, 'stats.adventure_progress')} · {campaignSolved}/{campaignTotal}</p>
        <div className="journey-actions">
          <button type="button" onClick={() => onNavigate('history')} className="game-btn game-btn-purple journey-action">
            <img src="./assets/ui/daily_calendar.png?v=3" alt="" aria-hidden="true" draggable={false} />
            <span className="game-text-outline">{t(locale, 'info.history')}</span>
          </button>
          <button type="button" onClick={() => onNavigate('leaderboards')} className="game-btn game-btn-gold journey-action">
            <img src="./assets/ui/icon_trophy_small.png?v=3" alt="" aria-hidden="true" draggable={false} />
            <span className="game-text-outline">{t(locale, 'stats.records')}</span>
          </button>
        </div>
        <div className="journey-skills">
          {domainProgress.map(({ domain, total, solved, pct }) => {
            const st = save.skillStats[domain];
            const label = t(locale, `skill.${domain}`);
            return (
              <div key={domain} className="journey-skill">
                <div className="journey-skill-icon">
                  <img src={`./assets/ui/journey/${domain}.webp`} alt="" aria-hidden="true" draggable={false} width={144} height={144} />
                </div>
                <div className="journey-skill-detail">
                  <h3>{label}</h3>
                  <div className="journey-skill-meta tabular-nums">
                    <span>{solved.toLocaleString(locale)}/{total.toLocaleString(locale)} {t(locale, 'stats.adventure_levels')}</span>
                    <span>{t(locale, 'stats.accuracy')} {st.solved > 0 ? `${st.recentAccuracy}%` : '—'}</span>
                  </div>
                  <div className="world-progress-track journey-skill-track" role="progressbar"
                    aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={solved}>
                    <div className="world-progress-fill h-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="journey-disclaimer">
          <span className="journey-disclaimer-icon" aria-hidden="true">i</span>
          <span>{t(locale, 'skill.disclaimer')}</span>
        </p>
      </div>,
    );
  }

  if (route === 'characters' || route === 'cosmetics') {
    return renderFramedModal(
      locale === 'id-ID' ? 'KARAKTER' : 'HEROES',
      'gold',
      <CharacterRoom save={save} onSelectCompanion={onSelectCompanion}
        onSelectCosmetic={onSelectCosmetic} onRewardCompanion={onRewardCompanion} onNavigate={onNavigate} />,
    );
  }

  if (route === 'achievements') {
    return renderFramedModal(
      locale === 'id-ID' ? 'LENCANA' : 'BADGES',
      'gold',
      <AchievementGallery save={save} />,
    );
  }

  if (route === 'history') {
    const playStyleLabels: Record<PlayStyle, string> = {
      adventure: 'hub.adventure',
      quick: 'hub.quick_play',
      daily: 'hub.daily_puzzle',
      mixed: 'hub.mixed',
      zen: 'hub.zen',
      challenge: 'hub.challenge',
      practice: 'hub.practice',
    };
    const dateFormat = new Intl.DateTimeFormat(locale, {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    return renderFramedModal(
      locale === 'id-ID' ? 'RIWAYAT' : 'HISTORY',
      'mint',
      <div className="history-content">
        <div className="history-summary">
          <div className="history-summary-icon">
            <img src="./assets/ui/daily_calendar.png?v=3" alt="" aria-hidden="true" draggable={false} />
          </div>
          <div className="history-summary-detail">
            <strong className="tabular-nums">{completedCount.toLocaleString(locale)}</strong>
            <span>{t(locale, 'history.completed')}</span>
          </div>
        </div>
        {save.history.length === 0 ? (
          <div className="history-empty">
            <img className="history-empty-art" src="./assets/ui/journey/history_book.webp" alt="" aria-hidden="true" draggable={false} />
            <h3>{t(locale, 'history.empty_title')}</h3>
            <p>{t(locale, 'history.empty_body')}</p>
            <button type="button" className="game-btn game-btn-purple history-play" onClick={() => onNavigate('hub')}>
              <img src="./assets/ui/cosmetics/puzzle_piece.webp" alt="" aria-hidden="true" draggable={false} />
              <span className="game-text-outline">{t(locale, 'history.play')}</span>
            </button>
          </div>
        ) : (
          <div className="history-list">
            {save.history.length >= 120 && <p className="history-list-note">{t(locale, 'history.recent_limit')}</p>}
            {save.history.map((h) => (
              <article key={h.id} className="history-entry">
                <div className="history-entry-art">
                  <GameWorldBadge mode={h.mode} size={56} />
                </div>
                <div className="history-entry-detail">
                  <h3>{t(locale, WORLD_BY_ID[h.mode].nameKey)}</h3>
                  <p>{t(locale, 'stats.level')} {h.levelNumber} · {t(locale, `difficulty.${h.difficulty}`)}</p>
                  <p>{t(locale, playStyleLabels[h.playStyle])}</p>
                  {Number.isFinite(h.completedAt) && <time dateTime={new Date(h.completedAt).toISOString()}>{dateFormat.format(h.completedAt)}</time>}
                  <div className="history-entry-results tabular-nums">
                    <span className="history-entry-stars"><GameStarIcon size={20} /> {h.stars}/3</span>
                    <span>{t(locale, 'stats.score')} <strong>{h.score.toLocaleString(locale)}</strong></span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>,
    );
  }

  if (route === 'leaderboards') {
    const records = WORLDS.map((world) => ({
      world,
      best: Object.entries(save.levelProgress)
        .filter(([key]) => key.startsWith(`${world.id}:`))
        .reduce((max, [, record]) => Math.max(max, record.bestScore), 0),
    }));
    const bestScore = records.reduce((max, record) => Math.max(max, record.best), 0);
    return renderFramedModal(
      locale === 'id-ID' ? 'REKOR LOKAL' : 'RECORDS',
      'gold',
      <div className="records-content">
        <div className="records-summary">
          <div className="records-summary-art">
            <img src="./assets/ui/victory_trophy.png?v=3" alt="" aria-hidden="true" draggable={false} />
          </div>
          <div className="records-summary-detail">
            <h3>{t(locale, 'records.best_score')}</h3>
            <div className="records-best-value tabular-nums">
              <strong>{bestScore.toLocaleString(locale)}</strong>
              <span>{t(locale, 'records.points')}</span>
            </div>
          </div>
        </div>
        <p className="records-note">
          <span className="journey-disclaimer-icon" aria-hidden="true">i</span>
          <span>{t(locale, 'records.local_note')}</span>
        </p>
        <div className="records-list">
          {records.map(({ world, best }) => (
            <div key={world.id} className="records-row">
              <div className="records-world-icon">
                <GameWorldBadge mode={world.id} size={58} />
              </div>
              <h3>{t(locale, world.nameKey)}</h3>
              <div className={`records-score tabular-nums ${bestScore > 0 && best === bestScore ? 'records-score-gold' : ''}`}>
                <strong>{best.toLocaleString(locale)}</strong>
                <span>{t(locale, 'records.points')}</span>
              </div>
            </div>
          ))}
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
              {t(locale, 'profile.player_name')}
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
            <div className="text-[11px] font-bold text-[#5A4A82]">{t(locale, 'stats.stars').toUpperCase()}</div>
            <div className="font-display text-2xl font-bold text-[#D68600]">{totalStars}</div>
          </div>
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">{t(locale, 'stats.solved').toUpperCase()}</div>
            <div className="font-display text-2xl font-bold text-[#169B4D]">{completedCount}</div>
          </div>
          <div className="game-slot p-3">
            <div className="text-[11px] font-bold text-[#5A4A82]">{t(locale, 'stats.score').toUpperCase()}</div>
            <div className="font-display text-2xl font-bold text-[#166BC2]">{save.totalScore}</div>
          </div>
        </div>
        <button
          onClick={handleExport}
          className="game-btn game-btn-blue inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-bold"
        >
          <Download className="h-4 w-4" />
          <span className="game-text-outline-sm">
            {locale === 'id-ID' ? 'Simpan cadangan progres' : 'Back up progress'}
          </span>
        </button>
      </div>,
    );
  }

  if (route === 'settings') {
    const s = save.settings;
    const accessibility: { label: string; key: 'reducedMotion' | 'highContrast' | 'colorblindPatterns' | 'largeText' | 'showTimer' | 'leftHandedHud' }[] = [
      { label: 'settings.reduced_motion', key: 'reducedMotion' },
      { label: 'settings.high_contrast', key: 'highContrast' },
      { label: 'settings.colorblind', key: 'colorblindPatterns' },
      { label: 'settings.large_text', key: 'largeText' },
      { label: 'settings.show_timer', key: 'showTimer' },
      { label: 'settings.left_handed', key: 'leftHandedHud' },
    ];
    return renderFramedModal(
      locale === 'id-ID' ? 'PENGATURAN' : 'SETTINGS',
      'purple',
      <div className="settings-content">
        <SettingsPanel title={t(locale, 'settings.language')} icon={<GameNavIcon kind="worlds" className="w-full h-full" />}>
          <div className="settings-language-grid">
            {LOCALE_REGISTRY.filter((l) => l.status === 'complete').map((loc) => (
              <button
                key={loc.code}
                type="button"
                onClick={() => onUpdateSettings({ locale: loc.code as LocaleCode })}
                aria-pressed={s.locale === loc.code}
                className={`game-btn settings-language-choice ${
                  s.locale === loc.code ? 'game-btn-gold' : 'game-btn-cream'
                }`}
              >
                <span className={s.locale === loc.code ? 'game-text-outline-sm' : 'settings-language-label'}>
                  {loc.nativeLabel}
                </span>
                {s.locale === loc.code && <span className="settings-language-check" aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        </SettingsPanel>

        <SettingsPanel title={t(locale, 'arena.section_title')} icon={<GameNavIcon kind="worlds" className="w-full h-full" />}>
          <p className="mb-2.5 text-xs font-semibold text-[#5A4A82]">{t(locale, 'arena.hint')}</p>
          <ArenaPicker
            selectedArena={s.selectedArena ?? 'classic'}
            locale={locale}
            onSelect={(arenaId) => onUpdateSettings({ selectedArena: arenaId })}
          />
        </SettingsPanel>

        <SettingsPanel title={t(locale, 'settings.audio')}
          icon={<img src="./assets/ui/home/btn_music.png?v=3" alt="" draggable={false} />}>
          <div className="settings-volumes">
            <SettingsVolumeRow label={t(locale, 'settings.music')} value={s.musicVolume} onChange={(v) => onUpdateSettings({ musicVolume: v })} />
            <SettingsVolumeRow label={t(locale, 'settings.sfx')} value={s.sfxVolume} onChange={(v) => onUpdateSettings({ sfxVolume: v })} />
          </div>
          <SettingsToggleRow label={t(locale, 'settings.mute')} checked={s.muted} onChange={(v) => onUpdateSettings({ muted: v })} />
          <SettingsToggleRow label={t(locale, 'settings.haptics')} checked={s.haptics} onChange={(v) => onUpdateSettings({ haptics: v })} />
        </SettingsPanel>

        <SettingsPanel title={t(locale, 'settings.accessibility')}
          icon={<img src="./assets/ui/journey/accessibility.webp" alt="" draggable={false} />}>
          <SettingsToggleRow label={locale==='id-ID'?'Dialog otomatis karakter':'Automatic hero dialogue'} checked={s.companionDialogue!==false} onChange={(v)=>onUpdateSettings({companionDialogue:v})}/>
          {accessibility.map(({ label, key }) => (
            <SettingsToggleRow key={key} label={t(locale, label)} checked={s[key]} onChange={(v) => onUpdateSettings({ [key]: v })} />
          ))}
        </SettingsPanel>

        <SettingsPanel title={t(locale, 'settings.help_privacy')} icon={<GameLockShield size={37} />}>
          <div className="settings-support-grid">
            <button type="button" onClick={() => onNavigate('help')} className="game-btn game-btn-cream settings-support-button">
              <HelpCircle aria-hidden="true" /><span>{t(locale, 'info.help')}</span>
            </button>
            <button type="button" onClick={() => onNavigate('about')} className="game-btn game-btn-cream settings-support-button">
              <Info aria-hidden="true" /><span>{t(locale, 'info.about')}</span>
            </button>
            <button type="button" onClick={() => onNavigate('privacy')} className="game-btn game-btn-blue settings-support-button">
              <Shield aria-hidden="true" /><span className="game-text-outline-sm">{t(locale, 'settings.privacy_short')}</span>
            </button>
          </div>
          <button type="button" onClick={() => setResetConfirmOpen(true)} className="game-btn game-btn-red settings-delete">
            <Trash2 aria-hidden="true" /><span className="game-text-outline-sm">{t(locale, 'settings.delete_data')}</span>
          </button>
        </SettingsPanel>
      </div>,
    );
  }

  if (route === 'about') {
    const mascot = './assets/ui/journey/about_mascot.webp';
    const version = import.meta.env.VITE_PEEKAMIND_VERSION || '1.0';
    const supportEmail = 'peekacube.puzzle@gmail.com';
    const facts = [
      { label: t(locale, 'about.worlds'), value: WORLDS.length, icon: <GameNavIcon kind="worlds" className="w-full h-full" /> },
      { label: t(locale, 'about.levels'), value: WORLDS.reduce((sum, world) => sum + world.totalLevels, 0), icon: <img src="./assets/ui/badge_number_tower.png?v=3" alt="" draggable={false} /> },
      { label: t(locale, 'about.difficulty'), value: DIFFICULTY_TIERS.length, icon: <img src="./assets/ui/icon_medal.png?v=3" alt="" draggable={false} /> },
      { label: t(locale, 'about.characters'), value: COMPANIONS.length, icon: <img src={mascot} alt="" draggable={false} /> },
    ];
    return renderFramedModal(
      locale === 'id-ID' ? 'TENTANG' : 'ABOUT',
      'purple',
      <div className="about-content">
        <div className="about-hero">
          <div className="about-logo"><PeekamindLogo locale={locale} mascotSrc={mascot} /></div>
          <p className="about-tagline">{t(locale, 'app.tagline')}</p>
          <span className="about-version">{t(locale, 'about.version')} {version}</span>
        </div>
        <div className="about-facts">
          {facts.map((item) => (
            <div key={item.label} className="about-fact">
              <span className="about-fact-icon" aria-hidden="true">{item.icon}</span>
              <div className="about-fact-detail">
                <strong className="tabular-nums">{item.value.toLocaleString(locale)}</strong>
                <span>{item.label}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="about-support">
          <img src="./assets/ui/journey/about_mail.webp" alt="" aria-hidden="true" draggable={false} />
          <div className="about-support-detail">
            <h3>{t(locale, 'info.support')}</h3>
            <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </div>
        </div>
        <div className="about-actions">
          <button type="button" className="game-btn game-btn-green journey-action" onClick={() => onNavigate('shop')}>
            <img src="./assets/ui/icon_coins.png?v=3" alt="" aria-hidden="true" draggable={false} />
            <span className="game-text-outline">{t(locale, 'info.shop')}</span>
          </button>
          <button type="button" className="game-btn game-btn-gold journey-action" onClick={() => onNavigate('credits')}>
            <img src="./assets/ui/journey/about_book.webp" alt="" aria-hidden="true" draggable={false} />
            <span className="game-text-outline">{t(locale, 'info.licenses')}</span>
          </button>
          <button type="button" className="game-btn game-btn-purple journey-action" onClick={() => onNavigate('help')}>
            <img src="./assets/ui/journey/about_help.webp" alt="" aria-hidden="true" draggable={false} />
            <span className="game-text-outline">{t(locale, 'info.help')}</span>
          </button>
        </div>
      </div>,
    );
  }

  if (route === 'shop') {
    return renderFramedModal(
      locale === 'id-ID' ? 'TOKO' : 'SHOP',
      'gold',
      <ShopScreen save={save} onNavigate={onNavigate} onSelectCompanion={onSelectCompanion} onRewardCompanion={onRewardCompanion} debugShop={debugShop} onDebugShopChange={onDebugShopChange} />,
    );
  }

  if (route === 'credits') {
    return renderFramedModal(
      locale === 'id-ID' ? 'LISENSI' : 'LICENSES',
      'gold',
      <div className="license-notices" aria-label={t(locale, 'info.licenses')}>
        <pre>{thirdPartyNotices}</pre>
      </div>,
    );
  }

  if (route === 'help') {
    const tips = [
      { id: 'world', image: '', frame: 'green' },
      { id: 'puzzle', image: './assets/ui/badge_number_tower.png?v=3', frame: 'red' },
      { id: 'hint', image: './assets/ui/journey/about_help.webp', frame: 'gold' },
      { id: 'lives', image: './assets/ui/orb_heart.png?v=3', frame: 'purple' },
    ];
    return renderFramedModal(
      locale === 'id-ID' ? 'BANTUAN' : 'HELP',
      'gold',
      <div className="help-collection">
        <h3 className="help-intro">{t(locale, 'help.intro')}</h3>
        {tips.map(tip => (
          <article className="help-card" key={tip.id}>
            <div className="help-card-art" aria-hidden="true">
              <img src={`./assets/ui/card_frame_${tip.frame}.png?v=3`} alt="" draggable={false} className="help-card-frame" />
              {tip.id === 'world'
                ? <GameNavIcon kind="worlds" className="help-card-icon" />
                : <img src={tip.image} alt="" draggable={false} className="help-card-icon" />}
            </div>
            <div className="help-card-copy">
              <h4>{t(locale, `help.${tip.id}.title`)}</h4>
              <p>{t(locale, `help.${tip.id}.body`)}</p>
            </div>
          </article>
        ))}
        <button type="button" className="game-btn game-btn-green help-replay" onClick={() => onNavigate('onboarding')}>
          <BookOpen size={22} aria-hidden="true" />
          <span className="game-text-outline-sm">{t(locale, 'help.replay')}</span>
        </button>
      </div>,
    );
  }

  const infoContent = {
    privacy: {
      title: locale === 'id-ID' ? 'PRIVASI' : 'PRIVACY',
      body: (
        <div className="space-y-2.5 text-sm font-semibold text-[#231942]">
          <p className="game-slot p-3.5"><strong>{t(locale, 'info.privacy_local_title')}:</strong> {t(locale, 'info.privacy_local_body')}</p>
          <p className="game-slot p-3.5"><strong>{t(locale, 'info.privacy_profile_title')}:</strong> {t(locale, 'info.privacy_profile_body')}</p>
          <p className="game-slot p-3.5"><strong>{t(locale, 'info.privacy_flags_title')}:</strong> {t(locale, 'info.privacy_flags_body')}</p>
          <button onClick={() => setResetConfirmOpen(true)} className="game-btn game-btn-red rounded-xl px-4 py-2 text-xs font-bold">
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
            <strong>Peekamind: {t(locale, 'app.subtitle')}</strong> — “{t(locale, 'app.tagline')}”
          </p>
          <p className="game-slot p-3.5">
            {t(locale, 'info.about_body')}
          </p>
          <p className="game-slot p-3.5 text-xs text-[#5A4A82]">
            {t(locale, 'info.version_support')}
          </p>
        </div>
      ),
    },
    feedback: {
      title: t(locale, 'info.support'),
      body: (
        <p className="game-slot p-4 text-sm font-semibold text-[#231942]">
          {t(locale, 'info.contact')}
        </p>
      ),
    },
    shop: {
      title: t(locale, 'info.shop'),
      body: (
        <p className="game-slot p-4 text-sm font-semibold text-[#231942]">
          {t(locale, 'info.shop_body')}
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
          <HelpCircle className="h-3.5 w-3.5" /> {t(locale, 'info.help')}
        </button>
        <button
          onClick={() => onNavigate('shop')}
          className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
        >
          <ShoppingBag className="h-3.5 w-3.5" /> {t(locale, 'info.shop')}
        </button>
        <button
          onClick={() => onNavigate('history')}
          className="game-btn game-btn-cream rounded-xl px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1"
        >
          <Clock className="h-3.5 w-3.5" /> {t(locale, 'info.history')}
        </button>
      </div>
    </div>,
  );
};
