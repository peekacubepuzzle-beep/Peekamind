import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { WORLD_BY_ID } from '../core/catalog';
import { t } from '../core/i18n';
import { LocaleCode, PuzzleModeId } from '../core/types';
import { GameLockShield } from './GameIcons';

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
  titleClassName?: string;
  accessibleLabel?: string;
  pressed?: boolean;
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
  titleClassName = '',
  accessibleLabel,
  pressed,
}) => {
  return (
    <button
      type="button"
      disabled={locked && !onClick}
      onClick={onClick}
      aria-label={accessibleLabel}
      aria-pressed={pressed}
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
      <span className={`pointer-events-none absolute inset-x-[10%] top-[9.5%] flex max-h-[15%] items-center justify-center text-center uppercase leading-none line-clamp-2 ${titleClassName || 'game-text-outline-sm text-[15px] sm:text-[16px] font-black tracking-wider text-white drop-shadow-[0_2px_2px_rgba(35,25,66,0.65)]'}`}>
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
        <span className="pointer-events-none absolute inset-x-[7%] bottom-[4%] flex h-[17%] items-center justify-center px-[8%] text-center font-display text-[13px] sm:text-[14px] font-black leading-tight text-[#38235E] [text-shadow:0_1px_0_#FFF8E7,0_2px_2px_rgba(255,255,255,0.9)] line-clamp-2">
          <img
            src="./assets/ui/ribbon_gold.png?v=3"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_2px_3px_rgba(35,25,66,0.3)]"
          />
          <span className="relative z-10 line-clamp-2">{subtitle}</span>
        </span>
      )}

      {/* Optional status pill (Active / Locked) */}
      {active && (
        <span className="pointer-events-none absolute right-[2%] top-[1%] z-10 flex aspect-[4/1] w-[38%] items-center justify-center font-display text-[10px] font-black uppercase text-[#24543C] [text-shadow:0_1px_0_rgba(255,255,255,0.65)]">
          <img
            src="./assets/ui/ribbon_mint_modal.png?v=3"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_2px_3px_rgba(35,25,66,0.35)]"
          />
          <span className="relative z-10">{badgeText ?? 'ACTIVE'}</span>
        </span>
      )}
      {locked && !active && (
        <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#231942] bg-[#30245B]/90 text-[#FFE26A] shadow-md">
          <GameLockShield size={25} className="h-6 w-6" />
        </span>
      )}
    </button>
  );
};

interface SpotlightCardDeckProps {
  locale: LocaleCode;
  onSelectWorld: (mode: PuzzleModeId) => void;
}

/** Five original collectible cards. Tapping a card moves it to the front of the
 * deck, with stable DOM nodes and transform-only motion. An explicit action
 * opens the selected world, so tapping a side card never starts a level. */
export const SpotlightCardDeck: React.FC<SpotlightCardDeckProps> = ({ locale, onSelectWorld }) => {
  const [selected, setSelected] = useState(2);
  const deck: { mode: PuzzleModeId; frame: CardFrameTone; art: string; labelEn: string; labelId: string }[] = [
    { mode: 'number_tower', frame: 'gold', art: './assets/ui/card_art_number_tower.png?v=3', labelEn: 'Tower', labelId: 'Menara' },
    { mode: 'balance_master', frame: 'green', art: './assets/ui/card_art_balance_master.png?v=3', labelEn: 'Balance', labelId: 'Timbang' },
    { mode: 'puzzle_train', frame: 'red', art: './assets/ui/card_art_puzzle_train.png?v=3', labelEn: 'Train', labelId: 'Kereta' },
    { mode: 'cube_factory', frame: 'cyan', art: './assets/ui/card_art_cube_factory.png?v=3', labelEn: 'Factory', labelId: 'Pabrik' },
    { mode: 'shape_mystery', frame: 'purple', art: './assets/ui/card_art_shape_mystery.png?v=3', labelEn: 'Shapes', labelId: 'Bentuk' },
  ];
  const selectedWorld = deck[selected];
  const worldName = t(locale, WORLD_BY_ID[selectedWorld.mode].nameKey);
  const move = (delta: number) => setSelected(index => (index + delta + deck.length) % deck.length);
  return (
    <section className="featured-world-deck" aria-label={t(locale, 'hub.featured_worlds')}>
      <div className="featured-world-heading">
        <button type="button" className="world-hub-arrow" onClick={() => move(-1)} aria-label={locale === 'id-ID' ? 'Kartu sebelumnya' : 'Previous card'}>
          <ChevronLeft aria-hidden="true" strokeWidth={4} />
        </button>
        <h2>{t(locale, 'hub.featured_worlds')}</h2>
        <button type="button" className="world-hub-arrow" onClick={() => move(1)} aria-label={locale === 'id-ID' ? 'Kartu berikutnya' : 'Next card'}>
          <ChevronRight aria-hidden="true" strokeWidth={4} />
        </button>
      </div>
      <div className="featured-world-fan" onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
        {deck.map((item, index) => {
          const offset = (index - selected + 2 + deck.length) % deck.length - 2;
          const distance = Math.abs(offset);
          const isSelected = distance === 0;
          return (
            <div key={item.mode} className={`featured-world-card ${isSelected ? 'featured-world-card-selected' : ''}`}
              style={{ '--deck-offset': offset, '--deck-distance': distance, zIndex: 5 - distance } as React.CSSProperties}>
              <CollectibleCard
                frame={item.frame}
                artSrc={item.art}
                title={locale === 'id-ID' ? item.labelId : item.labelEn}
                accessibleLabel={t(locale, WORLD_BY_ID[item.mode].nameKey)}
                pressed={isSelected}
                onClick={() => setSelected(index)}
                className="featured-world-collectible"
                titleClassName="featured-world-card-title"
              />
            </div>
          );
        })}
      </div>
      <div className="featured-world-selection" aria-live="polite">
        <div className="featured-world-current"><strong>{worldName}</strong><span>{selected + 1}/{deck.length}</span></div>
        <button type="button" className="game-btn game-btn-gold featured-world-open" onClick={() => onSelectWorld(selectedWorld.mode)}>
          <span>{t(locale, 'hub.open_world')}</span><ChevronRight aria-hidden="true" strokeWidth={3} size={22} />
        </button>
      </div>
    </section>
  );
};
