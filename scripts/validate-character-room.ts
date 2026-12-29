import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { COMPANIONS, COSMETICS } from '../src/core/catalog';
import { createDefaultSave, isCompanionUnlocked, recordLevelCompletion } from '../src/core/saveManager';
import { t } from '../src/core/i18n';
import type { LocaleCode } from '../src/core/types';

// The shared scene creates its contact-shadow canvas at import time.
Object.defineProperty(globalThis, 'document', { configurable: true, value: {
  createElement: () => ({ getContext: () => ({
    createRadialGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {},
  }) }),
} });
const { CharacterRoom } = await import('../src/components/CharacterRoom');

for (const locale of ['id-ID', 'en-US'] as LocaleCode[]) {
  const save = createDefaultSave();
  save.settings.locale = locale;
  const html = renderToStaticMarkup(createElement(CharacterRoom, {
    save, onSelectCompanion: () => {}, onSelectCosmetic: () => {},
    onRewardCompanion: () => {}, onNavigate: () => {},
  }));
  assert.ok(html.includes('data-companion-portrait="piko"'));
  for (const c of COMPANIONS) assert.ok(html.includes(c.name));
  for (const c of COSMETICS) assert.ok(html.includes(t(locale, `cosmetic.${c.id}.name`)));
  assert.ok(html.includes(t(locale, 'room.choose_accessory')));
  assert.equal(isCompanionUnlocked(save, 'nilo'), false);
  assert.equal(isCompanionUnlocked({ ...save, adUnlockedCompanions: ['nilo'] }, 'nilo'), true);
  let playing = save;
  const renderRoom = () => renderToStaticMarkup(createElement(CharacterRoom, {
    save: playing, onSelectCompanion: () => {}, onSelectCosmetic: () => {},
    onRewardCompanion: () => {}, onNavigate: () => {},
  }));
  const glassesButton = () => renderRoom().match(/<button[^>]*aria-label="[^"]*"[^>]*class="cosmetic-row[^>]*>/g)!
    .find(button => button.includes(t(locale, 'cosmetic.round_glasses.name'))) ?? '';
  assert.ok(glassesButton().includes('disabled'));
  for (let i = 1; i <= 10; i++) {
    playing = recordLevelCompletion(playing, {
      puzzleId: `room-test-${i}`, mode: 'number_tower', levelNumber: 1, difficulty: 'Beginner',
      score: 100, stars: 1, timeSec: 8, attempts: 1, hintsUsed: 0, playStyle: 'quick',
    }).next;
    const button = glassesButton();
    assert.ok(button, 'Glasses control must exist');
    assert.equal(button.includes('disabled'), i < 10);
    if (i < 10) assert.ok(button.includes(`${i}/10`));
  }
}
console.log('Character room validated in both languages: five character selectors, eight accessories, default preview and reward unlock.');
