import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
} from '@capacitor-community/admob';
import { ADMOB_ANDROID_UNITS, ADMOB_TEST_MODE } from './adMobConfig';
import { createRewardedAdRunner } from './rewardedAd';

let initialized = false;
let initializePromise: Promise<boolean> | null = null;
let bannerVisible = false;
let interstitialReady = false;
let interstitialLoading: Promise<boolean> | null = null;
let sizeListenerRegistered = false;

export function isAndroidAdMobAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function setBannerInset(height: number): void {
  if (typeof document === 'undefined') return;
  const inset = height > 0 ? Math.ceil(height + 10) : 0;
  document.documentElement.style.setProperty('--peek-ad-nav-offset', `${inset}px`);
}

export function initializeTestAds(): Promise<boolean> {
  if (!isAndroidAdMobAvailable()) return Promise.resolve(false);
  if (initializePromise) return initializePromise;

  initializePromise = (async () => {
    try {
      if (!sizeListenerRegistered) {
        await AdMob.addListener(BannerAdPluginEvents.SizeChanged, ({ height }) => {
          setBannerInset(height);
        });
        await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => setBannerInset(0));
        sizeListenerRegistered = true;
      }
      await AdMob.initialize();
      initialized = true;
      void prepareTestInterstitial();
      return true;
    } catch (error) {
      initializePromise = null;
      console.warn('AdMob test initialization failed:', error);
      return false;
    }
  })();

  return initializePromise;
}

export async function showMenuTestBanner(): Promise<void> {
  if (!initialized || !isAndroidAdMobAvailable() || bannerVisible) return;
  try {
    const size = await AdMob.getAdaptiveBannerSize();
    setBannerInset(size.height);
    await AdMob.showBanner({
      adId: ADMOB_ANDROID_UNITS.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: ADMOB_TEST_MODE,
    });
    bannerVisible = true;
  } catch (error) {
    setBannerInset(0);
    console.warn('AdMob test banner could not be shown:', error);
  }
}

export async function hideMenuTestBanner(): Promise<void> {
  setBannerInset(0);
  if (!initialized || !bannerVisible) return;
  try {
    await AdMob.hideBanner();
  } catch (error) {
    console.warn('AdMob test banner could not be hidden:', error);
  } finally {
    bannerVisible = false;
  }
}

async function prepareTestInterstitial(): Promise<boolean> {
  if (!initialized || !isAndroidAdMobAvailable()) return false;
  if (interstitialReady) return true;
  if (interstitialLoading) return interstitialLoading;

  interstitialLoading = (async () => {
    try {
      await AdMob.prepareInterstitial({
        adId: ADMOB_ANDROID_UNITS.interstitial,
        isTesting: ADMOB_TEST_MODE,
      });
      interstitialReady = true;
      return true;
    } catch (error) {
      interstitialReady = false;
      console.warn('AdMob test interstitial could not be loaded:', error);
      return false;
    } finally {
      interstitialLoading = null;
    }
  })();

  return interstitialLoading;
}

export async function showTestInterstitial(): Promise<boolean> {
  if (!(await prepareTestInterstitial())) return false;
  try {
    await AdMob.showInterstitial();
    return true;
  } catch (error) {
    console.warn('AdMob test interstitial could not be shown:', error);
    return false;
  } finally {
    interstitialReady = false;
    void prepareTestInterstitial();
  }
}

/** The installed Android SDK resolves showRewardVideoAd only after its
 * earned-reward callback and rejects if cancelled/fails to show. Use the
 * specific loaded ad unit rather than whichever happened to load last. */
export const showTestRewardedAd = createRewardedAdRunner({
  isAvailable: isAndroidAdMobAvailable,
  initialize: initializeTestAds,
  prepare: () => AdMob.prepareRewardVideoAd({
    adId: ADMOB_ANDROID_UNITS.rewarded,
    isTesting: ADMOB_TEST_MODE,
  }),
  show: adUnitId => AdMob.showRewardVideoAd({ adId: adUnitId }),
  onError: error => console.warn('AdMob test rewarded ad was cancelled or unavailable:', error),
});
