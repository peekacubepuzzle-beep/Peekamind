import React from 'react';
import { t } from '../core/i18n';
import { LocaleCode } from '../core/types';

export const PeekamindLogo: React.FC<{ compact?: boolean; locale?: LocaleCode; mascotSrc?: string }> = ({ compact = false, locale = 'en-US', mascotSrc = './assets/ui/home/piko_mascot.png' }) => {
  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 select-none">
        <img
          src={mascotSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_2px_4px_rgba(32,20,64,0.3)]"
        />
        <span className="font-display text-lg font-bold tracking-tight text-[#2A194E] whitespace-nowrap">
          Peekamind
        </span>
      </div>
    );
  }

  return (
    <div
      className="relative flex w-full max-w-[360px] sm:max-w-[440px] flex-col items-center select-none"
      role="img"
      aria-label={`${t(locale, 'app.title')}: ${t(locale, 'app.subtitle')}`}
    >
      {/* Cute glossy green sprout-cube Piko peeking over the right side of the wordmark */}
      <div className="pointer-events-none relative -mb-[38px] sm:-mb-[48px] flex w-full justify-end pr-[12%] sm:pr-[11%] z-10">
        <div className="relative animate-piko-bob">
          <img
            src={mascotSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="h-[68px] w-[68px] sm:h-[84px] sm:w-[84px] rotate-[6deg] object-contain drop-shadow-[0_6px_12px_rgba(36,20,72,0.32)]"
          />
          {/* Subtle golden 4-point sparkles beside Piko */}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="fx-twinkle absolute -left-5 top-4 text-[#FFF4B8] drop-shadow-[0_0_6px_rgba(255,220,90,0.95)]"
          >
            <path
              fill="currentColor"
              d="M12 1l2.4 7.6L22 11l-7.6 2.4L12 21l-2.4-7.6L2 11l7.6-2.4z"
            />
          </svg>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="fx-twinkle-slow absolute -right-2.5 top-7 text-[#FFF8CE] drop-shadow-[0_0_5px_rgba(255,220,90,0.9)]"
          >
            <path
              fill="currentColor"
              d="M12 1l2.4 7.6L22 11l-7.6 2.4L12 21l-2.4-7.6L2 11l7.6-2.4z"
            />
          </svg>
        </div>
      </div>

      {/* Chunky curved 3D honey-gold PEEKAMIND wordmark with royal-indigo extrusion */}
      <div className="relative z-20 w-full">
        <svg
          viewBox="0 0 540 132"
          className="h-auto w-full overflow-visible drop-shadow-[0_9px_16px_rgba(34,18,74,0.38)]"
          aria-hidden="true"
        >
          <defs>
            <path id="peekamind-arc" d="M 28 106 Q 270 60 512 106" />
            <linearGradient id="peekamind-gold-face" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFCEE" />
              <stop offset="28%" stopColor="#FFE98A" />
              <stop offset="68%" stopColor="#FFC843" />
              <stop offset="100%" stopColor="#F09424" />
            </linearGradient>
            <linearGradient id="peekamind-gold-sheen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Deep royal-indigo 3D extruded shadow back layer */}
          <text
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontSize="82"
            fontWeight="700"
            letterSpacing="1"
            fill="#2B1B54"
            stroke="#2B1B54"
            strokeWidth="17"
            strokeLinejoin="round"
            strokeLinecap="round"
            textAnchor="middle"
            transform="translate(0, 7)"
          >
            <textPath href="#peekamind-arc" startOffset="50%">
              PEEKAMIND
            </textPath>
          </text>

          {/* Crisp royal-indigo rounded outer outline */}
          <text
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontSize="82"
            fontWeight="700"
            letterSpacing="1"
            fill="#3B256B"
            stroke="#3B256B"
            strokeWidth="16"
            strokeLinejoin="round"
            strokeLinecap="round"
            textAnchor="middle"
          >
            <textPath href="#peekamind-arc" startOffset="50%">
              PEEKAMIND
            </textPath>
          </text>

          {/* Warm honey-amber bevel rim just inside outer stroke */}
          <text
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontSize="82"
            fontWeight="700"
            letterSpacing="1"
            fill="#D97416"
            stroke="#D97416"
            strokeWidth="4.5"
            strokeLinejoin="round"
            textAnchor="middle"
            transform="translate(0, 2.5)"
          >
            <textPath href="#peekamind-arc" startOffset="50%">
              PEEKAMIND
            </textPath>
          </text>

          {/* Main luminous cream-to-gold letter face */}
          <text
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontSize="82"
            fontWeight="700"
            letterSpacing="1"
            fill="url(#peekamind-gold-face)"
            textAnchor="middle"
          >
            <textPath href="#peekamind-arc" startOffset="50%">
              PEEKAMIND
            </textPath>
          </text>

          {/* Subtle top specular glint across letters */}
          <text
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontSize="82"
            fontWeight="700"
            letterSpacing="1"
            fill="url(#peekamind-gold-sheen)"
            textAnchor="middle"
            transform="translate(0, -1.5)"
            opacity="0.55"
          >
            <textPath href="#peekamind-arc" startOffset="50%">
              PEEKAMIND
            </textPath>
          </text>
        </svg>

        {/* Left & right soft twinkle sparkles */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="fx-twinkle-slow pointer-events-none absolute left-[2%] top-[36%] text-[#FFF5BD] drop-shadow-[0_0_7px_rgba(255,220,90,0.95)]"
        >
          <path
            fill="currentColor"
            d="M12 1l2.4 7.6L22 11l-7.6 2.4L12 21l-2.4-7.6L2 11l7.6-2.4z"
          />
        </svg>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="fx-twinkle pointer-events-none absolute right-[2%] top-[40%] text-[#FFF8D1] drop-shadow-[0_0_6px_rgba(255,220,90,0.95)]"
        >
          <path
            fill="currentColor"
            d="M12 1l2.4 7.6L22 11l-7.6 2.4L12 21l-2.4-7.6L2 11l7.6-2.4z"
          />
        </svg>
      </div>

      {/* Curved Royal-Purple Gold-Trimmed Ribbon Subtitle */}
      <div className="relative z-10 -mt-[26px] sm:-mt-[32px] flex w-[82%] max-w-[332px] items-center justify-center">
        <img
          src="./assets/ui/home/ribbon_purple.png"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="h-auto w-full object-contain drop-shadow-[0_5px_10px_rgba(32,16,66,0.34)]"
        />
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center -translate-y-[14%] font-display text-[13px] sm:text-[16px] font-bold uppercase tracking-[0.1em] text-[#FFF9EC]"
          style={{ textShadow: '0 2px 0 #311761, 0 3px 6px rgba(26,12,56,0.45)' }}
        >
          3D BRAIN PUZZLE
        </span>
      </div>
    </div>
  );
};
