import React, { useEffect, useRef, useState } from 'react';
import { Check, LockKeyhole, Play, ShoppingBag } from 'lucide-react';
import { COMPANIONS } from '../core/catalog';
import { t } from '../core/i18n';
import { isAndroidAdMobAvailable, showTestRewardedAd } from '../core/adMob';
import { simulatePurchase, resetSimulatedPurchase, type DebugPurchaseState } from '../core/debugPurchase';
import { companionProfile } from '../core/companionAdventure';
import { getTotalStars, isCompanionUnlocked } from '../core/saveManager';
import type { CompanionId, SaveDataV1, ScreenRoute } from '../core/types';
import { useCompanionPortraits } from './CharacterGallery';
import { GameStarIcon } from './GameIcons';

export function ShopScreen({ save, onNavigate, onSelectCompanion, onRewardCompanion, debugShop, onDebugShopChange }: {
  save: SaveDataV1;
  onNavigate: (route: ScreenRoute) => void;
  onSelectCompanion: (id: CompanionId) => void;
  onRewardCompanion: (id: CompanionId) => void;
  debugShop: DebugPurchaseState;
  onDebugShopChange: (state: DebugPurchaseState) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [confirmPurchase, setConfirmPurchase] = useState(false);
  const [purchaseError, setPurchaseError] = useState(false);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const simulationAction = async (reset: boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPurchaseBusy(true);
    setPurchaseError(false);
    try {
      const result = await (reset ? resetSimulatedPurchase() : simulatePurchase());
      onDebugShopChange(result);
      if (mountedRef.current) setConfirmPurchase(false);
    } catch { if (mountedRef.current) setPurchaseError(true); }
    finally { busyRef.current = false; if (mountedRef.current) setPurchaseBusy(false); }
  };
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const watch = async () => {
    if (busyRef.current || unlocked || !isAndroidAdMobAvailable()) return;
    busyRef.current = true;
    setLoading(true);
    setError(false);
    try {
      const earned = await showTestRewardedAd();
      if (earned) onRewardCompanion(lumi.id);
      else if (mountedRef.current) setError(true);
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  };
  const celebrate = useCompanionPortraits(root, save.settings.reducedMotion, save.settings.graphicsQuality);
  const locale = save.settings.locale;
  const lumi = COMPANIONS.find(c => c.id === 'lumi')!;
  const unlocked = isCompanionUnlocked(save, lumi.id);
  const equipped = save.selectedCompanion === lumi.id;
  const accessories = [
    { id: 'sprout', image: './assets/ui/orb_sprout.png?v=3', frame: 'green' },
    { id: 'bowtie', image: './assets/ui/cosmetics/bowtie.webp', frame: 'red' },
  ] as const;
  return (
    <div ref={root} className="shop-content">
      <section className="shop-hero" aria-label={lumi.name}>
        <div className="shop-portrait character-portrait-art" aria-hidden="true">
          <div className="character-fallback" style={{ '--mascot-color': lumi.color } as React.CSSProperties}><span /><span /></div>
          <canvas data-companion-portrait={lumi.id} />
          <div className="shop-pedestal" />
        </div>
        <div className="shop-hero-copy">
          <h3>{lumi.name}</h3>
          <p>{t(locale, lumi.personalityKey)}</p>
          <p className="companion-shop-signature">{companionProfile(lumi.id,locale).signature} · {locale==='id-ID'?'Cerita, dialog, dan kenangan perjalanan':'Stories, dialogue and journey memories'}</p>
        </div>
      </section>
      <section className="shop-unlock">
        <h3>{t(locale, 'shop.unlock')}</h3>
        <div className="shop-requirement">
          <GameStarIcon size={34} />
          <div>
            <strong>{unlocked ? t(locale, 'shop.unlocked') : t(locale, lumi.unlockConditionKey)}</strong>
            <span>{getTotalStars(save).toLocaleString(locale)}/{lumi.unlockStars} ★ · {save.xp.toLocaleString(locale)}/{lumi.unlockXp} XP</span>
          </div>
        </div>
        {unlocked && (equipped ? (
          <div className="shop-equipped"><Check size={20} /> {t(locale, 'shop.equipped')}</div>
        ) : (
          <button type="button" className="game-btn game-btn-green shop-action" onClick={() => { celebrate.current(lumi.id); onSelectCompanion(lumi.id); }}>
            <span className="game-text-outline-sm">{t(locale, 'shop.use')}</span>
          </button>
        ))}
        {!unlocked && <>
          <button type="button" className="game-btn game-btn-purple shop-reward" disabled={loading || !isAndroidAdMobAvailable()} onClick={watch}>
            <Play aria-hidden="true" size={24} /><span><strong>{loading ? t(locale, 'shop.loading') : t(locale, 'shop.video')}</strong><small>{t(locale, 'shop.video_reward')}</small></span>
          </button>
          {!isAndroidAdMobAvailable() && <p className="shop-message">{t(locale, 'shop.android_only')}</p>}
          {error && <p role="status" className="shop-message">{t(locale, 'shop.video_failed')}</p>}
        </>}
        {debugShop.available ? (
          <div className="shop-simulation">
            <button type="button" className="game-btn game-btn-gold shop-reward" disabled={purchaseBusy} onClick={() => debugShop.purchased ? void simulationAction(true) : setConfirmPurchase(true)}>
              <ShoppingBag aria-hidden="true" size={24} /><span><strong>{t(locale, debugShop.purchased ? 'shop.sim_reset' : 'shop.sim_buy')}</strong><small>{t(locale, 'shop.sim_no_charge')}</small></span>
            </button>
            {debugShop.purchased && <p role="status" className="shop-message">{t(locale, 'shop.sim_owned')}</p>}
            {purchaseError && <p role="status" className="shop-message">{t(locale, 'shop.sim_error')}</p>}
            {confirmPurchase && <div className="shop-sim-confirm" role="group" aria-label={t(locale, 'shop.sim_title')}>
              <strong>{t(locale, 'shop.sim_title')}</strong>
              <p>{t(locale, 'shop.sim_description')}</p>
              <div className="shop-sim-actions">
                <button type="button" className="game-btn game-btn-cream" disabled={purchaseBusy} onClick={() => setConfirmPurchase(false)}>{t(locale, 'shop.sim_cancel')}</button>
                <button type="button" className="game-btn game-btn-green" disabled={purchaseBusy} onClick={() => void simulationAction(false)}><span className="game-text-outline-sm">{t(locale, 'shop.sim_confirm')}</span></button>
              </div>
            </div>}
          </div>
        ) : (
          <div className="shop-unavailable" aria-label={`${t(locale, 'shop.buy')}: ${t(locale, 'shop.soon')}`}>
            <ShoppingBag aria-hidden="true" size={24} /><span><strong>{t(locale, 'shop.buy')}</strong><small>{t(locale, 'shop.soon')}</small></span><LockKeyhole aria-hidden="true" size={19} />
          </div>
        )}
      </section>
      <section className="shop-accessories">
        <h3>{t(locale, 'shop.accessories')}</h3>
        <div className="shop-accessory-grid">
          {accessories.map(item => (
            <div className="shop-accessory" key={item.id}>
              <div className="shop-accessory-art">
                <img src={`./assets/ui/card_frame_${item.frame}.png?v=3`} alt="" draggable={false} className="shop-accessory-frame" />
                <img src={item.image} alt="" draggable={false} className="shop-accessory-icon" />
              </div>
              <strong>{t(locale, `cosmetic.${item.id}.name`)}</strong>
            </div>
          ))}
        </div>
        <button type="button" className="game-btn game-btn-purple shop-action" onClick={() => onNavigate('characters')}>
          <span className="game-text-outline-sm">{t(locale, 'shop.view_styles')}</span>
        </button>
      </section>
    </div>
  );
}
