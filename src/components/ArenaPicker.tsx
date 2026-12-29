import React from 'react';
import { Check } from 'lucide-react';
import { ARENAS } from '../core/catalog';
import { t } from '../core/i18n';
import type { ArenaId, LocaleCode } from '../core/types';

interface ArenaPickerProps {
  selectedArena: ArenaId;
  locale: LocaleCode;
  onSelect: (arenaId: ArenaId) => void;
  compact?: boolean;
}

const ClassicIslandPreview: React.FC = () => (
  <svg
    viewBox="0 0 240 150"
    aria-hidden="true"
    className="h-full w-full object-cover"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <linearGradient id="classicSkyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#68BBE3" />
        <stop offset="58%" stopColor="#9CD6F0" />
        <stop offset="100%" stopColor="#D7EFFA" />
      </linearGradient>
    </defs>
    <rect width="240" height="150" fill="url(#classicSkyGrad)" />
    {/* Soft clouds */}
    <ellipse cx="48" cy="40" rx="28" ry="12" fill="#FFFFFF" opacity="0.72" />
    <ellipse cx="192" cy="36" rx="34" ry="13" fill="#FFFFFF" opacity="0.65" />
    {/* Floating distant rock */}
    <polygon points="184,78 212,78 198,108" fill="#84A8BC" opacity="0.55" />
    {/* Timber underside */}
    <polygon points="38,94 202,94 188,126 52,126" fill="#7C5A40" stroke="#4D3524" strokeWidth="3" />
    {/* Wooden rim */}
    <polygon points="28,84 212,84 204,98 36,98" fill="#A87449" stroke="#4D3524" strokeWidth="3" />
    {/* Stone tile deck */}
    <polygon points="48,68 192,68 210,85 30,85" fill="#DFCEB0" stroke="#4D3524" strokeWidth="2.5" />
    <line x1="88" y1="68" x2="78" y2="85" stroke="#B7A280" strokeWidth="2" />
    <line x1="120" y1="68" x2="120" y2="85" stroke="#B7A280" strokeWidth="2" />
    <line x1="152" y1="68" x2="162" y2="85" stroke="#B7A280" strokeWidth="2" />
    {/* Two cozy trees */}
    <rect x="64" y="54" width="6" height="20" rx="2" fill="#7B4E2D" />
    <circle cx="67" cy="46" r="15" fill="#36B368" stroke="#235F3A" strokeWidth="2.5" />
    <circle cx="62" cy="42" r="5" fill="#67DC92" opacity="0.7" />
    <rect x="170" y="56" width="6" height="18" rx="2" fill="#7B4E2D" />
    <circle cx="173" cy="48" r="13" fill="#E87A64" stroke="#7A3A2B" strokeWidth="2.5" />
    <circle cx="169" cy="44" r="4.5" fill="#F7AE9C" opacity="0.7" />
    {/* Cute Piko cube */}
    <rect x="108" y="54" width="24" height="22" rx="6" fill="#36B368" stroke="#1E4D31" strokeWidth="2.5" />
    <circle cx="115" cy="64" r="2.2" fill="#1F2933" />
    <circle cx="125" cy="64" r="2.2" fill="#1F2933" />
  </svg>
);

export const ArenaPicker: React.FC<ArenaPickerProps> = ({
  selectedArena,
  locale,
  onSelect,
  compact = false,
}) => (
  <div className={`grid grid-cols-2 sm:grid-cols-3 ${compact ? 'gap-2.5' : 'gap-3'}`}>
    {ARENAS.map((arena) => {
      const active = selectedArena === arena.id;
      return (
        <button
          key={arena.id}
          type="button"
          onClick={() => onSelect(arena.id)}
          aria-pressed={active}
          className={`group relative flex flex-col overflow-hidden rounded-2xl border-[3px] text-left transition-transform cursor-pointer active:scale-[0.98] last:odd:col-span-2 sm:last:odd:col-span-1 ${
            active
              ? 'border-[#FFB017] bg-gradient-to-b from-[#FFF6D6] to-[#FFE29A] shadow-[0_4px_0_#9E5600,0_8px_16px_rgba(35,25,66,0.28)]'
              : 'border-[#231942] bg-gradient-to-b from-[#FFFBF0] to-[#F3E2BE] shadow-[0_4px_0_#231942] hover:brightness-[1.03]'
          }`}
        >
          <div className={`relative w-full overflow-hidden border-b-2 border-[#231942]/30 ${compact ? 'h-22 sm:h-28' : 'h-24 sm:h-30'}`}>
            {arena.previewImage ? (
              <img
                src={arena.previewImage}
                alt={t(locale, arena.nameKey)}
                draggable={false}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <ClassicIslandPreview />
            )}

            {arena.isDefault && (
              <span className="absolute left-1.5 top-1.5 rounded-lg border-2 border-[#231942] bg-[#FFF3C4] px-1.5 py-0.5 font-display text-[10px] font-bold leading-none text-[#231942] shadow-sm">
                {t(locale, 'arena.default_badge')}
              </span>
            )}

            {active && (
              <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-lg border-2 border-[#164A2C] bg-[#2ED573] px-1.5 py-0.5 font-display text-[10px] font-bold leading-none text-white shadow-sm">
                <Check className="h-3 w-3 stroke-[3.5]" aria-hidden="true" />
                <span>{t(locale, 'arena.active_badge')}</span>
              </span>
            )}
          </div>

          <div className={compact ? 'p-2' : 'p-2.5'}>
            <div className="font-display text-sm sm:text-[15px] font-bold leading-tight text-[#231942]">
              {t(locale, arena.nameKey)}
            </div>
            {!compact && (
              <p className="mt-0.5 text-[11px] font-semibold leading-snug text-[#5A4A82]">
                {t(locale, arena.descKey)}
              </p>
            )}
          </div>
        </button>
      );
    })}
  </div>
);
