import React from 'react';
import { PuzzleModeId } from '../core/types';

/**
 * Extracted studio-grade 3D clay UI sprites from the approved Peekamind UI kit.
 * Served locally from ./assets/ui/*.png for instant offline loading.
 */
export const GameStarIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <img
    src="./assets/ui/star_gold.png?v=3"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_5px_rgba(20,12,42,0.28)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameFlameIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <img
    src="./assets/ui/flame_icon.png?v=3"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_5px_rgba(20,12,42,0.28)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameLockShield: React.FC<{ size?: number; className?: string }> = ({ size = 20, className = '' }) => (
  <img
    src="./assets/ui/lock_shield.png?v=3"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_5px_rgba(20,12,42,0.26)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameSparkles: React.FC<{ size?: number; className?: string }> = ({ size = 34, className = '' }) => (
  <img
    src="./assets/ui/sparkles_gold.png?v=3"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain pointer-events-none ${className}`}
  />
);

export const WORLD_RIBBON_STYLES: Record<PuzzleModeId, string> = {
  number_tower: 'linear-gradient(180deg, #FFD34E 0%, #EA9A12 100%)',
  balance_master: 'linear-gradient(180deg, #FA7368 0%, #D93C36 100%)',
  puzzle_train: 'linear-gradient(180deg, #4CC4B6 0%, #248F84 100%)',
  logic_village: 'linear-gradient(180deg, #64B0F2 0%, #2F79C2 100%)',
  happy_market: 'linear-gradient(180deg, #EB6868 0%, #BA3535 100%)',
  cube_factory: 'linear-gradient(180deg, #B285F5 0%, #7B45CC 100%)',
  word_garden: 'linear-gradient(180deg, #6FD465 0%, #3BA137 100%)',
  little_detective: 'linear-gradient(180deg, #CC9659 0%, #99632B 100%)',
  smart_delivery: 'linear-gradient(180deg, #FFA54E 0%, #D9721A 100%)',
  shape_mystery: 'linear-gradient(180deg, #98A6C0 0%, #616E88 100%)',
};

export type OrbKind = 'star' | 'flame' | 'crown' | 'sprout' | 'glasses' | 'gem' | 'heart';

export const GameOrbIcon: React.FC<{
  kind: OrbKind;
  size?: number;
  className?: string;
}> = ({ kind, size = 44, className = '' }) => (
  <img
    src={`./assets/ui/orb_${kind}.png?v=3`}
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_3px_7px_rgba(20,12,42,0.26)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameWorldBadge: React.FC<{
  mode: PuzzleModeId;
  size?: number;
  className?: string;
}> = ({ mode, size = 56, className = '' }) => (
  <img
    src={`./assets/ui/badge_${mode}.png?v=3`}
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_6px_rgba(26,18,52,0.2)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export type NavIconKind = 'daily' | 'heroes' | 'worlds' | 'badges' | 'social';

/**
 * Razor-sharp glossy vector navigation icons with unified #2A1944 cartoon outlines
 * and zero background cutout artifacts at any screen density.
 */
export const GameNavIcon: React.FC<{
  kind: NavIconKind;
  className?: string;
}> = ({ kind, className = '' }) => {
  switch (kind) {
    case 'daily':
      return (
        <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gn-wood-t" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F8CF82" />
              <stop offset="100%" stopColor="#CF8640" />
            </linearGradient>
            <linearGradient id="gn-wood-b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F0BC6C" />
              <stop offset="100%" stopColor="#B87030" />
            </linearGradient>
            <linearGradient id="gn-win" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2E235C" />
              <stop offset="55%" stopColor="#3F4D91" />
              <stop offset="100%" stopColor="#4F79C4" />
            </linearGradient>
            <linearGradient id="gn-red" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF7E6E" />
              <stop offset="65%" stopColor="#E34542" />
              <stop offset="100%" stopColor="#B6282A" />
            </linearGradient>
            <linearGradient id="gn-cream" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="70%" stopColor="#EDF2FA" />
              <stop offset="100%" stopColor="#C8D3E8" />
            </linearGradient>
          </defs>
          <rect x="20" y="16" width="88" height="16" rx="7" fill="url(#gn-wood-t)" stroke="#2A1944" strokeWidth="5" />
          <rect x="24" y="54" width="80" height="44" fill="url(#gn-win)" stroke="#2A1944" strokeWidth="5" />
          <rect x="24" y="54" width="13" height="42" fill="#E8B266" stroke="#2A1944" strokeWidth="4.5" />
          <rect x="91" y="54" width="13" height="42" fill="#E8B266" stroke="#2A1944" strokeWidth="4.5" />
          <path d="M41 84 L62 63 L75 63 L50 88 Z" fill="#FFFFFF" opacity="0.18" />
          <rect x="16" y="88" width="96" height="22" rx="7" fill="url(#gn-wood-b)" stroke="#2A1944" strokeWidth="5" />
          <rect x="22" y="92" width="84" height="5" rx="2.5" fill="#FFE6AB" opacity="0.55" />
          <g stroke="#2A1944" strokeWidth="4.6" strokeLinejoin="round">
            <path d="M22 28 L38 28 L33 56 A10.5 10.5 0 0 1 12 56 Z" fill="url(#gn-red)" />
            <path d="M38 28 L55 28 L54 56 A10.5 10.5 0 0 1 33 56 Z" fill="url(#gn-cream)" />
            <path d="M55 28 L73 28 L74 56 A10.5 10.5 0 0 1 54 56 Z" fill="url(#gn-red)" />
            <path d="M73 28 L90 28 L95 56 A10.5 10.5 0 0 1 74 56 Z" fill="url(#gn-cream)" />
            <path d="M90 28 L106 28 L116 56 A10.5 10.5 0 0 1 95 56 Z" fill="url(#gn-red)" />
          </g>
        </svg>
      );
    case 'heroes':
      return (
        <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gn-cb" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#72D4FF" />
              <stop offset="100%" stopColor="#2C84D6" />
            </linearGradient>
            <linearGradient id="gn-cp" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#CC8FFF" />
              <stop offset="100%" stopColor="#7B43D6" />
            </linearGradient>
            <linearGradient id="gn-cg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF294" />
              <stop offset="50%" stopColor="#FFC233" />
              <stop offset="100%" stopColor="#E38414" />
            </linearGradient>
            <linearGradient id="gn-cw" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCE6F5" />
            </linearGradient>
          </defs>
          <g transform="translate(77,65) rotate(14)">
            <rect x="-28" y="-39" width="56" height="78" rx="12" fill="url(#gn-cw)" stroke="#2A1944" strokeWidth="5.5" />
            <rect x="-21" y="-32" width="42" height="64" rx="7" fill="url(#gn-cp)" />
            <ellipse cx="0" cy="0" rx="12" ry="17" fill="none" stroke="#F4E6FF" strokeWidth="4" opacity="0.72" />
          </g>
          <g transform="translate(49,64) rotate(-11)">
            <rect x="-30" y="-42" width="60" height="84" rx="12" fill="url(#gn-cw)" stroke="#2A1944" strokeWidth="5.5" />
            <rect x="-22" y="-34" width="44" height="68" rx="7" fill="url(#gn-cb)" />
            <path d="M-20 -31 L18 -31 L-20 8 Z" fill="#FFFFFF" opacity="0.24" />
            <polygon points="0,-20 15,0 0,20 -15,0" fill="url(#gn-cg)" stroke="#4A2B0E" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="0,-13 8,0 0,4 -8,0" fill="#FFF9C4" opacity="0.72" />
          </g>
        </svg>
      );
    case 'worlds':
      return (
        <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gn-tw" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#D7DCE8" />
              <stop offset="44%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#AEB8CC" />
            </linearGradient>
            <radialGradient id="gn-oc" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#80DBFF" />
              <stop offset="55%" stopColor="#35A4ED" />
              <stop offset="100%" stopColor="#1D6DC2" />
            </radialGradient>
            <linearGradient id="gn-ld" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#AAF06E" />
              <stop offset="100%" stopColor="#56B642" />
            </linearGradient>
            <linearGradient id="gn-ar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE875" />
              <stop offset="55%" stopColor="#FFB82B" />
              <stop offset="100%" stopColor="#DF7A0E" />
            </linearGradient>
            <clipPath id="gn-gclip">
              <circle cx="64" cy="74" r="35" />
            </clipPath>
          </defs>
          <g stroke="#2A1944" strokeWidth="4.4" strokeLinejoin="round">
            <rect x="50" y="22" width="28" height="36" fill="url(#gn-tw)" />
            <path d="M46 15 H55 V20 H60 V15 H68 V20 H73 V15 H82 V26 H46 Z" fill="url(#gn-tw)" />
            <path d="M58 46 V35 A6 6 0 0 1 70 35 V46 Z" fill="#463E68" stroke="none" />
            <rect x="27" y="34" width="20" height="44" fill="url(#gn-tw)" />
            <path d="M24 27 H31 V32 H34 V27 H40 V32 H43 V27 H50 V37 H24 Z" fill="url(#gn-tw)" />
            <rect x="34" y="45" width="6" height="8" rx="3" fill="#463E68" stroke="none" />
            <rect x="81" y="34" width="20" height="44" fill="url(#gn-tw)" />
            <path d="M78 27 H85 V32 H88 V27 H94 V32 H97 V27 H104 V37 H78 Z" fill="url(#gn-tw)" />
            <rect x="88" y="45" width="6" height="8" rx="3" fill="#463E68" stroke="none" />
          </g>
          <circle cx="64" cy="74" r="35" fill="url(#gn-oc)" />
          <g clipPath="url(#gn-gclip)">
            <path d="M35 55 C44 48, 56 54, 52 67 C48 76, 40 74, 34 86 L25 80 Z" fill="url(#gn-ld)" stroke="#3E8A31" strokeWidth="2.2" />
            <path d="M74 52 C86 48, 99 58, 95 72 C90 83, 78 86, 72 78 C66 70, 68 58, 74 52 Z" fill="url(#gn-ld)" stroke="#3E8A31" strokeWidth="2.2" />
            <ellipse cx="52" cy="52" rx="14" ry="8" fill="#FFFFFF" opacity="0.28" transform="rotate(-24 52 52)" />
          </g>
          <circle cx="64" cy="74" r="35" fill="none" stroke="#2A1944" strokeWidth="5" />
          <path
            d="M26 57 C11 72, 16 98, 49 102 L49 112 L72 95 L49 78 L49 88 C30 85, 25 71, 31 61 Z"
            fill="url(#gn-ar)"
            stroke="#2A1944"
            strokeWidth="4.6"
            strokeLinejoin="round"
          />
          <path
            d="M102 57 C117 72, 111 98, 79 103 L78 88 C94 86, 102 74, 96 62 Z"
            fill="url(#gn-ar)"
            stroke="#2A1944"
            strokeWidth="4.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'badges':
      return (
        <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gn-tg" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFE66D" />
              <stop offset="32%" stopColor="#FFF5B0" />
              <stop offset="68%" stopColor="#FFB92B" />
              <stop offset="100%" stopColor="#DC7A10" />
            </linearGradient>
            <linearGradient id="gn-tb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#BE804B" />
              <stop offset="100%" stopColor="#6E3E1E" />
            </linearGradient>
          </defs>
          <path d="M35 30 H18 C14 30 14 64 41 68" fill="none" stroke="#2A1944" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M35 30 H18 C14 30 14 64 41 68" fill="none" stroke="#FFBC2E" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M93 30 H110 C114 30 114 64 87 68" fill="none" stroke="#2A1944" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M93 30 H110 C114 30 114 64 87 68" fill="none" stroke="#F59F1C" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M54 78 L74 78 L78 96 L50 96 Z" fill="url(#gn-tg)" stroke="#2A1944" strokeWidth="4.8" strokeLinejoin="round" />
          <rect x="34" y="92" width="60" height="19" rx="6" fill="url(#gn-tb)" stroke="#2A1944" strokeWidth="4.8" />
          <rect x="42" y="96" width="44" height="4" rx="2" fill="#E6B27E" opacity="0.48" />
          <path d="M30 22 H98 V50 C98 72 82 86 64 86 C46 86 30 72 30 50 Z" fill="url(#gn-tg)" stroke="#2A1944" strokeWidth="5" strokeLinejoin="round" />
          <rect x="26" y="17" width="76" height="11" rx="5.5" fill="#FFF294" stroke="#2A1944" strokeWidth="4.5" />
          <polygon
            points="64,37 69,48 81,49 72,57 74,69 64,63 54,69 56,57 47,49 59,48"
            fill="#FFE66D"
            stroke="#8E4E0D"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'social':
      return (
        <svg viewBox="0 0 128 128" className={className} aria-hidden="true">
          <defs>
            <radialGradient id="gn-sr" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFA092" />
              <stop offset="100%" stopColor="#D64848" />
            </radialGradient>
            <radialGradient id="gn-sb" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#89DBFF" />
              <stop offset="100%" stopColor="#2B80C7" />
            </radialGradient>
            <radialGradient id="gn-sg" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFF4A0" />
              <stop offset="55%" stopColor="#FFC233" />
              <stop offset="100%" stopColor="#DE8012" />
            </radialGradient>
          </defs>
          <circle cx="31" cy="40" r="16" fill="url(#gn-sr)" stroke="#2A1944" strokeWidth="4.8" />
          <path d="M10 92 C10 68, 52 68, 52 92 Z" fill="url(#gn-sr)" stroke="#2A1944" strokeWidth="4.8" strokeLinejoin="round" />
          <circle cx="97" cy="40" r="16" fill="url(#gn-sb)" stroke="#2A1944" strokeWidth="4.8" />
          <path d="M76 92 C76 68, 118 68, 118 92 Z" fill="url(#gn-sb)" stroke="#2A1944" strokeWidth="4.8" strokeLinejoin="round" />
          <circle cx="64" cy="36" r="20" fill="url(#gn-sg)" stroke="#2A1944" strokeWidth="5" />
          <path d="M32 104 C32 69, 96 69, 96 104 Z" fill="url(#gn-sg)" stroke="#2A1944" strokeWidth="5" strokeLinejoin="round" />
          <ellipse cx="57" cy="29" rx="7" ry="4" fill="#FFFFFF" opacity="0.48" transform="rotate(-25 57 29)" />
          <ellipse cx="53" cy="81" rx="9" ry="5" fill="#FFFFFF" opacity="0.34" transform="rotate(-22 53 81)" />
        </svg>
      );
  }
};

