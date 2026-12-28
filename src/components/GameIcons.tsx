import React from 'react';
import { PuzzleModeId } from '../core/types';

/**
 * Extracted studio-grade 3D clay UI sprites from the approved Peekamind UI kit.
 * Served locally from ./assets/ui/*.png for instant offline loading.
 */
export const GameStarIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <img
    src="./assets/ui/star_gold.png"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_2px_rgba(20,12,42,0.5)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameFlameIcon: React.FC<{ size?: number; className?: string }> = ({ size = 24, className = '' }) => (
  <img
    src="./assets/ui/flame_icon.png"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_2px_rgba(20,12,42,0.5)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameLockShield: React.FC<{ size?: number; className?: string }> = ({ size = 20, className = '' }) => (
  <img
    src="./assets/ui/lock_shield.png"
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_2px_2px_rgba(20,12,42,0.45)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameSparkles: React.FC<{ size?: number; className?: string }> = ({ size = 34, className = '' }) => (
  <img
    src="./assets/ui/sparkles_gold.png"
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
    src={`./assets/ui/orb_${kind}.png`}
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_3px_4px_rgba(20,12,42,0.38)] ${className}`}
    style={{ width: size, height: size }}
  />
);

export const GameWorldBadge: React.FC<{
  mode: PuzzleModeId;
  size?: number;
  className?: string;
}> = ({ mode, size = 56, className = '' }) => (
  <img
    src={`./assets/ui/badge_${mode}.png`}
    alt=""
    width={size}
    height={size}
    aria-hidden="true"
    draggable={false}
    className={`select-none object-contain drop-shadow-[0_3px_5px_rgba(26,18,52,0.38)] ${className}`}
    style={{ width: size, height: size }}
  />
);
