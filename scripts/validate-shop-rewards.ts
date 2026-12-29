import assert from 'node:assert/strict';
import { createDefaultSave, isCompanionUnlocked, loadSave, persistSave } from '../src/core/saveManager';
import { createRewardedAdRunner } from '../src/core/rewardedAd';
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  matchMedia: () => ({ matches: false }),
  localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
} });
try {
  let save = createDefaultSave();
  assert.equal(isCompanionUnlocked(save, 'lumi'), false);
  const unlock = () => { save = { ...save, adUnlockedCompanions: [...new Set([...(save.adUnlockedCompanions ?? []), 'lumi' as const])] }; persistSave(save); };
  const make = (amount: number, fail = false) => createRewardedAdRunner({
    isAvailable: () => true, initialize: async () => true,
    prepare: async () => ({ adUnitId: 'test' }),
    show: async () => { if (fail) throw Error('cancel'); return { amount }; },
  });
  for (const runner of [make(0), make(0, true)]) {
    if (await runner()) unlock();
    assert.equal(isCompanionUnlocked(save, 'lumi'), false);
  }
  if (await make(1)()) unlock();
  assert.equal(isCompanionUnlocked(save, 'lumi'), true);
  assert.equal(isCompanionUnlocked(loadSave(), 'lumi'), true);
  unlock();
  assert.deepEqual(loadSave().adUnlockedCompanions, ['lumi']);
  const legacy = { ...save }; delete legacy.adUnlockedCompanions;
  persistSave(legacy);
  assert.equal(isCompanionUnlocked(loadSave(), 'lumi'), false);
  const invalid = { ...save, adUnlockedCompanions: ['fake'] };
  storage.set('peekamind_save_v1', JSON.stringify(invalid));
  assert.deepEqual(loadSave().adUnlockedCompanions, []);
  console.log('Shop rewards validated: success, no reward, cancellation, persistence, duplicate and legacy migration.');
} finally { Reflect.deleteProperty(globalThis, 'window'); }
