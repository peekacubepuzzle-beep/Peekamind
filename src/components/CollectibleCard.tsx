import React from 'react';
import { Lock } from 'lucide-react';
import { LocaleCode, PuzzleModeId } from '../core/types';

export type CardFrameTone = 'gold' | 'green' | 'red' | 'cyan' | 'purple';

const FRAME_SRC: Record<CardFrameTone, string> = {
  gold: './assets/ui/card_frame_gold.png?v=3',
  green: './assets/ui/card_frame_green.png?v=3',
  red: './assets/ui/card_frame_red.png?v=3',
  cyan: './assets/ui/card_frame_cyan.png?v=3',
  purple: './assets/ui/card_frame_purple.png?v=3',
};

interface CollectibleCardProps {
  frame: CardFrameTone;
  artSrc: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  active?: boolean;
  locked?: boolean;
  onClick?: () => void;
  className?: string;
  artClassName?: string;
}

/**
 * Ornate gold-cornered collectible game card using the extracted Peekamind card kit.
 */
export const CollectibleCard: React.FC<CollectibleCardProps> = ({
  frame,
  artSrc,
  title,
  subtitle,
  badgeText,
  active = false,
  locked = false,
  onClick,
  className = '',
  artClassName = '',
}) => {
  return (
    <button
      type="button"
      disabled={locked && !onClick}
      onClick={onClick}
      className={`group relative aspect-[159/223] w-full select-none text-center transition-transform duration-150 focus:outline-none cursor-pointer disabled:cursor-not-allowed ${
        active ? 'scale-[1.03]' : ''
      } ${className}`}
    >
      {/* Ornate colored frame with star crest, ribbon, diamond gems & cream parchment interior */}
      <img
        src={FRAME_SRC[frame]}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`h-full w-full object-contain drop-shadow-[0_10px_16px_rgba(10,5,28,0.58)] ${
          active ? 'drop-shadow-[0_0_16px_rgba(255,215,90,0.85)]' : ''
        } ${locked ? 'grayscale-[45%] brightness-90' : ''}`}
      />

      {/* Title centered across the frame's top colored ribbon */}
      <span className="game-text-outline-sm pointer-events-none absolute inset-x-[16%] top-[12.5%] flex items-center justify-center text-[9.5px] sm:text-[11px] font-bold uppercase leading-none tracking-wide text-white truncate">
        {title}
      </span>

      {/* Center hero art resting inside the cream parchment frame */}
      <div className="pointer-events-none absolute inset-x-[14%] top-[24%] bottom-[21%] flex items-center justify-center">
        <img
          src={artSrc}
          alt={title}
          draggable={false}
          className={`max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-105 ${
            locked ? 'opacity-60 grayscale' : ''
          } ${artClassName}`}
        />
      </div>

      {/* Optional compact subtitle near the lower interior */}
      {subtitle && (
        <span className="pointer-events-none absolute inset-x-[16%] bottom-[13.5%] line-clamp-1 text-[9px] sm:text-[10.5px] font-extrabold text-[#49376E]">
          {subtitle}
        </span>
      )}

      {/* Optional status pill (Active / Locked) */}
      {active && (
        <span className="pointer-events-none absolute -top-2 -right-1 rounded-full border-2 border-[#231942] bg-[#2ED573] px-2 py-0.5 font-display text-[10px] font-bold text-white shadow">
          {badgeText ?? 'ACTIVE'}
        </span>
      )}
      {locked && !active && (
        <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#231942] bg-[#30245B]/90 text-[#FFE26A] shadow-md">
          <Lock className="h-4 w-4" />
        </span>
      )}
    </button>
  );
};

interface SpotlightCardDeckProps {
  locale: LocaleCode;
  onSelectWorld: (mode: PuzzleModeId) => void;
}

/**
 * Interactive 5-card fanned showcase deck on a spotlighted purple pedestal,
 * faithfully matching the approved collectible card showcase mockup.
 */
export const SpotlightCardDeck: React.FC<SpotlightCardDeckProps> = ({
  locale,
  onSelectWorld,
}) => {
  const deck: {
    mode: PuzzleModeId;
    frame: CardFrameTone;
    art: string;
    labelEn: string;
    labelId: string;
    pose: string;
    z: string;
  }[] = [
    {
      mode: 'number_tower',
      frame: 'gold',
      art: './assets/ui/card_art_number_tower.png?v=3',
      labelEn: 'Tower',
      labelId: 'Menara',
      pose: '-rotate-[11deg] translate-y-4 sm:translate-y-5 -mr-5 sm:-mr-6',
      z: 'z-10',
    },
    {
      mode: 'balance_master',
      frame: 'green',
      art: './assets/ui/card_art_balance_master.png?v=3',
      labelEn: 'Balance',
      labelId: 'Timbang',
      pose: '-rotate-[5.5deg] translate-y-1.5 sm:translate-y-2 -mr-4 sm:-mr-5',
      z: 'z-20',
    },
    {
      mode: 'puzzle_train',
      frame: 'red',
      art: './assets/ui/card_art_puzzle_train.png?v=3',
      labelEn: 'Train',
      labelId: 'Kereta',
      pose: 'rotate-0 -translate-y-1 sm:-translate-y-2 scale-[1.06]',
      z: 'z-30',
    },
    {
      mode: 'cube_factory',
      frame: 'cyan',
      art: './assets/ui/card_art_cube_factory.png?v=3',
      labelEn: 'Factory',
      labelId: 'Pabrik',
      pose: 'rotate-[5.5deg] translate-y-1.5 sm:translate-y-2 -ml-4 sm:-ml-5',
      z: 'z-20',
    },
    {
      mode: 'shape_mystery',
      frame: 'purple',
      art: './assets/ui/card_art_shape_mystery.png?v=3',
      labelEn: 'Shapes',
      labelId: 'Bentuk',
      pose: 'rotate-[11deg] translate-y-4 sm:translate-y-5 -ml-5 sm:-ml-6',
      z: 'z-10',
    },
  ];

  return (
    <section
      aria-label={locale === 'id-ID' ? 'Kartu Dunia Unggulan' : 'Featured World Deck'}
      className="relative overflow-hidden rounded-3xl border-[3px] border-[#4B3A8A] px-2 pt-5 pb-0 shadow-[0_8px_24px_rgba(10,6,28,0.55)]"
      style={{
        background:
          'radial-gradient(ellipse 68% 58% at 50% 6%, rgba(132, 102, 224, 0.55) 0%, rgba(44, 30, 88, 0.85) 55%, #1A1238 100%)',
      }}
    >
      {/* Top spotlight beam glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 -top-6 h-24 rounded-full bg-[#B59BFF]/25 blur-2xl"
      />

      <div className="relative z-10 mb-2 flex items-center justify-center">
        <span className="game-text-outline-sm text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-[#FFE589]">
          {locale === 'id-ID' ? 'DEK DUNIA UNGGULAN' : 'FEATURED WORLD DECK'}
        </span>
      </div>

      {/* Fanned 5-card row */}
      <div className="relative z-10 mx-auto flex max-w-[560px] items-end justify-center px-1 pb-5 pt-2">
        {deck.map((item) => (
          <div
            key={item.mode}
            className={`relative w-[22.5%] min-w-[66px] max-w-[126px] shrink-0 transition-all duration-200 hover:!z-40 hover:-translate-y-3 hover:rotate-0 hover:scale-[1.1] ${item.pose} ${item.z}`}
          >
            <CollectibleCard
              frame={item.frame}
              artSrc={item.art}
              title={locale === 'id-ID' ? item.labelId : item.labelEn}
              onClick={() => onSelectWorld(item.mode)}
            />
          </div>
        ))}
      </div>

      {/* Purple 3D pedestal base matching the showcase render */}
      <div
        aria-hidden="true"
        className="relative -mt-4 h-7 sm:h-8 w-full border-t-2 border-[#7E63C9]/55"
        style={{
          background:
            'linear-gradient(180deg, #533D99 0%, #3A2970 55%, #24184B 100%)',
          boxShadow: 'inset 0 6px 14px rgba(176, 148, 255, 0.25)',
        }}
      />
    </section>
  );
};
