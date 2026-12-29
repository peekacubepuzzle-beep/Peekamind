import React from 'react';
import { RotateCcw, Star, Volume2, VolumeX } from 'lucide-react';
import { t } from '../core/i18n';
import type { LocaleCode } from '../core/types';

interface Props {
  locale: LocaleCode;
  favorite: boolean;
  muted: boolean;
  onToggleFavorite: () => void;
  onResetCamera: () => void;
  onToggleMute: () => void;
}

export const PauseQuickActions: React.FC<Props> = ({ locale, favorite, muted, onToggleFavorite, onResetCamera, onToggleMute }) => (
  <div className="pause-quick-actions">
    <button type="button" className={`game-btn pause-quick-action ${favorite ? 'game-btn-gold' : 'game-btn-cream'}`}
      aria-pressed={favorite} onClick={onToggleFavorite}>
      <Star size={21} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
      <span>{t(locale, 'action.favorite_short')}</span>
    </button>
    <button type="button" className="game-btn game-btn-cream pause-quick-action" onClick={onResetCamera}>
      <RotateCcw size={21} aria-hidden="true" /><span>{t(locale, 'action.camera_short')}</span>
    </button>
    <button type="button" className={`game-btn pause-quick-action ${muted ? 'game-btn-gold' : 'game-btn-cream'}`}
      aria-pressed={muted} onClick={onToggleMute}>
      {muted ? <VolumeX size={21} aria-hidden="true" /> : <Volume2 size={21} aria-hidden="true" />}
      <span>{t(locale, muted ? 'action.audio_off' : 'action.audio_on')}</span>
    </button>
  </div>
);
