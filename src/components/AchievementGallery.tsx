import React from 'react';
import { Check } from 'lucide-react';
import { ACHIEVEMENTS } from '../core/catalog';
import { t } from '../core/i18n';
import { getAchievementProgress } from '../core/saveManager';
import type { SaveDataV1 } from '../core/types';
import { GameLockShield, GameStarIcon } from './GameIcons';
import type { CardFrameTone } from './CollectibleCard';

const ART: Record<string, string> = {
  first_aha: 'orb_sprout.png',
  curious_ten: 'orb_gem.png',
  fifty_sparks: 'orb_crown.png',
  world_traveler: 'badge_puzzle_train.png',
  all_worlds: 'victory_trophy.png',
  star_collector: 'orb_star.png',
  no_rush_zen: 'orb_heart.png',
  daily_spark: 'daily_calendar.png',
  streak_3: 'orb_flame.png',
  hint_learner: 'orb_glasses.png',
  tower_architect: 'badge_number_tower.png',
  sharp_detective: 'badge_little_detective.png',
};

const FRAMES: Record<string, CardFrameTone> = {
  first_aha: 'green',
  curious_ten: 'red',
  fifty_sparks: 'gold',
  world_traveler: 'purple',
  all_worlds: 'cyan',
  star_collector: 'gold',
  no_rush_zen: 'green',
  daily_spark: 'red',
  streak_3: 'gold',
  hint_learner: 'cyan',
  tower_architect: 'purple',
  sharp_detective: 'cyan',
};

function BadgeProgress({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="badge-progress-row">
      <div className="badge-progress-track" role="progressbar"
        aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <div style={{ width: `${100 * value / max}%` }} />
        <span className="badge-progress-count tabular-nums" aria-hidden="true">{value}/{max}</span>
      </div>
    </div>
  );
}

export function AchievementGallery({ save }: { save: SaveDataV1 }) {
  const locale = save.settings.locale;
  const earned = new Set(save.unlockedAchievements);
  const count = ACHIEVEMENTS.filter(a => earned.has(a.id)).length;
  const progress = getAchievementProgress(save);
  return (
    <div className="badge-collection">
      <section className="badge-collection-summary" aria-label={t(locale, 'ach.collection')}>
        <img src="./assets/ui/icon_trophy_small.png?v=3" alt="" draggable={false} aria-hidden="true" />
        <div className="badge-summary-details">
          <h3>{t(locale, 'ach.collection')}</h3>
          <BadgeProgress label={t(locale, 'ach.collection')} value={count} max={ACHIEVEMENTS.length} />
        </div>
      </section>
      {ACHIEVEMENTS.map(a => {
        const done = earned.has(a.id);
        const value = done ? a.target : Math.min(a.target, Math.max(0, progress[a.id] ?? 0));
        const title = t(locale, a.titleKey);
        return (
          <article key={a.id} className={`badge-card ${done ? 'badge-card-earned' : ''}`}>
            <div className="badge-art" aria-hidden="true">
              <img className="badge-art-frame" src={`./assets/ui/card_frame_${FRAMES[a.id] ?? 'gold'}.png?v=3`} alt="" draggable={false} loading="lazy" decoding="async" />
              <img src={`./assets/ui/${ART[a.id] ?? 'orb_star.png'}?v=3`} alt="" draggable={false} className="badge-art-image" loading="lazy" decoding="async" />
              {!done && <span className="badge-art-lock"><GameLockShield size={36} /></span>}
            </div>
            <div className="badge-details">
              <h3>{title}</h3>
              <p>{t(locale, a.descKey)}</p>
              <BadgeProgress label={title} value={value} max={a.target} />
              <div className="badge-card-meta">
                {done && (
                  <span className="badge-earned-label"><Check size={16} strokeWidth={4} aria-hidden="true" />{t(locale, 'ach.earned')}</span>
                )}
                <span className="badge-xp-reward"><GameStarIcon size={18} className="shrink-0" /><span>+{a.rewardXp.toLocaleString(locale)} XP</span></span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
