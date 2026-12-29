import * as THREE from 'three';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type TimeOfDayId = 'dawn' | 'morning' | 'noon' | 'sunset' | 'night';

export interface SeasonMood {
  season: SeasonId;
  timeOfDay: TimeOfDayId;
}

export const ALL_SEASONS: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'] as const;
export const ALL_TIMES_OF_DAY: readonly TimeOfDayId[] = ['dawn', 'morning', 'noon', 'sunset', 'night'] as const;

export const SEASON_INDEX: Record<SeasonId, number> = {
  spring: 0,
  summer: 1,
  autumn: 2,
  winter: 3,
};

export interface SeasonMoodLook {
  season: SeasonId;
  timeOfDay: TimeOfDayId;
  seasonIndex: number;
  nightFactor: number;
  starStrength: number;
  sunDirection: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  envIntensity: number;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  lowerSkyColor: THREE.Color;
  cloudLitColor: THREE.Color;
  cloudShadeColor: THREE.Color;
  cloudCoverage: number;
  cloudShadowStrength: number;
  cloudWindSpeed: number;
  aerialScale: number;
}

interface TimeBaseSpec {
  sunDir: [number, number, number];
  sunHex: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  envIntensity: number;
  zenith: string;
  horizon: string;
  lower: string;
  cloudLit: string;
  cloudShade: string;
  cloudCoverage: number;
  cloudShadowStrength: number;
  nightFactor: number;
  starStrength: number;
}

const TIME_BASE: Record<TimeOfDayId, TimeBaseSpec> = {
  dawn: {
    sunDir: [-9.5, 4.6, 5.2],
    sunHex: '#FFE0CF',
    sunIntensity: 1.48,
    hemiSky: '#C4B3E8',
    hemiGround: '#8B7482',
    hemiIntensity: 0.56,
    envIntensity: 0.54,
    zenith: '#7F96DA',
    horizon: '#F2C0D0',
    lower: '#D5C3E0',
    cloudLit: '#FFEAE3',
    cloudShade: '#B6A2CA',
    cloudCoverage: 0.44,
    cloudShadowStrength: 0.08,
    nightFactor: 0.22,
    starStrength: 0.22,
  },
  morning: {
    sunDir: [-8.2, 8.8, 6.2],
    sunHex: '#FFF1D8',
    sunIntensity: 1.72,
    hemiSky: '#8ECBEF',
    hemiGround: '#8A7A68',
    hemiIntensity: 0.58,
    envIntensity: 0.58,
    zenith: '#4EA7E2',
    horizon: '#BEE4F7',
    lower: '#B2DAEE',
    cloudLit: '#FFFFFF',
    cloudShade: '#A2CBE5',
    cloudCoverage: 0.46,
    cloudShadowStrength: 0.1,
    nightFactor: 0.0,
    starStrength: 0.0,
  },
  noon: {
    sunDir: [-5.4, 12.2, 7.6],
    sunHex: '#FFF7E8',
    sunIntensity: 1.82,
    hemiSky: '#75C0F0',
    hemiGround: '#847665',
    hemiIntensity: 0.6,
    envIntensity: 0.6,
    zenith: '#2E8BE0',
    horizon: '#99D2F6',
    lower: '#A8D4EE',
    cloudLit: '#FFFFFF',
    cloudShade: '#8CC0E8',
    cloudCoverage: 0.42,
    cloudShadowStrength: 0.11,
    nightFactor: 0.0,
    starStrength: 0.0,
  },
  sunset: {
    sunDir: [-10.2, 3.8, 4.8],
    sunHex: '#FFBA7F',
    sunIntensity: 1.62,
    hemiSky: '#DE9D8F',
    hemiGround: '#7C5A4C',
    hemiIntensity: 0.54,
    envIntensity: 0.52,
    zenith: '#4C73AD',
    horizon: '#F6A56E',
    lower: '#E4B18C',
    cloudLit: '#FFE0B5',
    cloudShade: '#AE7D84',
    cloudCoverage: 0.46,
    cloudShadowStrength: 0.1,
    nightFactor: 0.18,
    starStrength: 0.14,
  },
  night: {
    sunDir: [-6.5, 9.2, 6.4],
    sunHex: '#C9DCFF',
    sunIntensity: 1.18,
    hemiSky: '#687EC4',
    hemiGround: '#3E4266',
    hemiIntensity: 0.64,
    envIntensity: 0.46,
    zenith: '#16244F',
    horizon: '#3B4E8A',
    lower: '#4B5A91',
    cloudLit: '#9AAEE0',
    cloudShade: '#344270',
    cloudCoverage: 0.36,
    cloudShadowStrength: 0.04,
    nightFactor: 1.0,
    starStrength: 1.0,
  },
};

interface SeasonTintSpec {
  zenithTint: string;
  horizonTint: string;
  lowerTint: string;
  sunTint: string;
  cloudLitTint: string;
  cloudShadeTint: string;
  tintStrength: number;
  windSpeed: number;
}

const SEASON_TINT: Record<SeasonId, SeasonTintSpec> = {
  spring: {
    zenithTint: '#8FAFE8',
    horizonTint: '#F5CBE0',
    lowerTint: '#E6CDE5',
    sunTint: '#FFF0F2',
    cloudLitTint: '#FFF5F9',
    cloudShadeTint: '#C8B2D6',
    tintStrength: 0.24,
    windSpeed: 0.72,
  },
  summer: {
    zenithTint: '#2E8BE6',
    horizonTint: '#A9DCFA',
    lowerTint: '#B2DCF4',
    sunTint: '#FFF4D2',
    cloudLitTint: '#FFFFFF',
    cloudShadeTint: '#8EC4E8',
    tintStrength: 0.18,
    windSpeed: 0.62,
  },
  autumn: {
    zenithTint: '#869EC9',
    horizonTint: '#F5C18A',
    lowerTint: '#E4BF99',
    sunTint: '#FFE2B4',
    cloudLitTint: '#FFF0DA',
    cloudShadeTint: '#B8978E',
    tintStrength: 0.28,
    windSpeed: 0.92,
  },
  winter: {
    zenithTint: '#7EA8D8',
    horizonTint: '#D6E8F8',
    lowerTint: '#C7DAEE',
    sunTint: '#EAF4FF',
    cloudLitTint: '#F7FBFF',
    cloudShadeTint: '#9DB8D6',
    tintStrength: 0.32,
    windSpeed: 0.8,
  },
};

const MOOD_BAG_STORAGE_KEY = 'peekamind_mood_bag_v1';
const TOTAL_MOODS = ALL_SEASONS.length * ALL_TIMES_OF_DAY.length; // 20

function encodeMood(mood: SeasonMood): number {
  return SEASON_INDEX[mood.season] * ALL_TIMES_OF_DAY.length + ALL_TIMES_OF_DAY.indexOf(mood.timeOfDay);
}

function decodeMood(code: number): SeasonMood {
  const safe = ((code % TOTAL_MOODS) + TOTAL_MOODS) % TOTAL_MOODS;
  return {
    season: ALL_SEASONS[Math.floor(safe / ALL_TIMES_OF_DAY.length)],
    timeOfDay: ALL_TIMES_OF_DAY[safe % ALL_TIMES_OF_DAY.length],
  };
}

function createShuffledBag(rng: () => number): number[] {
  const bag: number[] = [];
  for (let i = 0; i < TOTAL_MOODS; i++) bag.push(i);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

interface MoodBagState {
  bag: number[];
  last: number; // -1 if none yet
}

let inMemoryBag: MoodBagState | null = null;

function readStorageBag(): MoodBagState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(MOOD_BAG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MoodBagState>;
    if (!Array.isArray(parsed.bag) || typeof parsed.last !== 'number') return null;
    const valid = parsed.bag.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < TOTAL_MOODS);
    const unique = Array.from(new Set(valid));
    const last = Number.isInteger(parsed.last) && parsed.last >= -1 && parsed.last < TOTAL_MOODS ? parsed.last : -1;
    return { bag: unique, last };
  } catch {
    return null;
  }
}

function writeStorageBag(state: MoodBagState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MOOD_BAG_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/sandboxed storage errors safely
  }
}

function getMoodBagState(): MoodBagState {
  if (!inMemoryBag) {
    inMemoryBag = readStorageBag() ?? { bag: [], last: -1 };
  }
  return inMemoryBag;
}

/** Resets the shuffle bag (useful for testing deterministic coverage). */
export function resetMoodBag(persist = false): void {
  inMemoryBag = { bag: [], last: -1 };
  if (persist) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(MOOD_BAG_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Draws the next mood from a fair 20-combination Fisher-Yates shuffle bag:
 * - Every single combination (4 seasons × 5 times of day) appears ONCE per cycle.
 * - Strongly enforces that consecutive picks differ in BOTH season AND time of day
 *   (falling back gracefully only on the last 1–2 cards of a cycle if mathematically forced).
 * - Persists the tiny ~60-byte bag in localStorage so closing & reopening the app
 *   always greets the player with a fresh, different atmosphere.
 */
export function nextSeasonMoodFromBag(
  previous?: SeasonMood,
  rng: () => number = Math.random,
  persist = true,
): SeasonMood {
  const state = getMoodBagState();
  const prevCode = previous ? encodeMood(previous) : state.last;
  const prevMood = prevCode >= 0 ? decodeMood(prevCode) : null;

  if (state.bag.length === 0) {
    state.bag = createShuffledBag(rng);
  }

  let pickIdx = 0;
  if (prevMood && state.bag.length > 1) {
    // 1st preference: BOTH season AND timeOfDay are completely different
    const bothDiff = state.bag.findIndex((code) => {
      const m = decodeMood(code);
      return m.season !== prevMood.season && m.timeOfDay !== prevMood.timeOfDay;
    });
    if (bothDiff >= 0) {
      pickIdx = bothDiff;
    } else {
      // 2nd preference: at least one axis differs (and never identical pair)
      const anyDiff = state.bag.findIndex((code) => code !== prevCode);
      if (anyDiff >= 0) pickIdx = anyDiff;
    }
  } else if (prevMood && state.bag[0] === prevCode) {
    // Single-card bag matched previous: refill cleanly so it never repeats back-to-back
    state.bag = createShuffledBag(rng);
    const bothDiff = state.bag.findIndex((code) => {
      const m = decodeMood(code);
      return m.season !== prevMood.season && m.timeOfDay !== prevMood.timeOfDay;
    });
    pickIdx = bothDiff >= 0 ? bothDiff : state.bag.findIndex((c) => c !== prevCode);
    if (pickIdx < 0) pickIdx = 0;
  }

  const chosenCode = state.bag.splice(pickIdx, 1)[0];
  state.last = chosenCode;
  if (persist) writeStorageBag(state);
  return decodeMood(chosenCode);
}

/**
 * Picks a fresh random combination of 4 seasons × 5 times of day.
 * Routes through the fair anti-clump shuffle bag so seasons & times always rotate vibrantly.
 */
export function pickRandomSeasonMood(previous?: SeasonMood, rng: () => number = Math.random): SeasonMood {
  return nextSeasonMoodFromBag(previous, rng, true);
}

const LOOK_CACHE = new Map<string, SeasonMoodLook>();

/**
 * Computes (and caches) the complete sky gradient, cloud palette, lighting state,
 * and shader parameters for any of the 20 (4 seasons × 5 times of day) moods.
 * Zero per-switch heap allocations after first lookup.
 */
export function computeSeasonMoodLook(mood: SeasonMood): SeasonMoodLook {
  const key = `${mood.season}:${mood.timeOfDay}`;
  const cached = LOOK_CACHE.get(key);
  if (cached) return cached;

  const base = TIME_BASE[mood.timeOfDay];
  const st = SEASON_TINT[mood.season];

  // Keep Night sky richly indigo across all seasons while adding subtle seasonal undertone
  const skyMix = mood.timeOfDay === 'night' ? st.tintStrength * 0.42 : st.tintStrength;
  const sunMix = mood.timeOfDay === 'night' ? 0.14 : 0.24;

  const zenithColor = new THREE.Color(base.zenith).lerp(new THREE.Color(st.zenithTint), skyMix);
  const horizonColor = new THREE.Color(base.horizon).lerp(new THREE.Color(st.horizonTint), skyMix);
  const lowerSkyColor = new THREE.Color(base.lower).lerp(new THREE.Color(st.lowerTint), skyMix * 0.9);
  const sunColor = new THREE.Color(base.sunHex).lerp(new THREE.Color(st.sunTint), sunMix);
  const cloudLitColor = new THREE.Color(base.cloudLit).lerp(new THREE.Color(st.cloudLitTint), skyMix * 0.85);
  const cloudShadeColor = new THREE.Color(base.cloudShade).lerp(new THREE.Color(st.cloudShadeTint), skyMix * 0.85);

  const hemiSkyColor = new THREE.Color(base.hemiSky).lerp(zenithColor, 0.22);
  const hemiGroundColor = new THREE.Color(base.hemiGround).lerp(lowerSkyColor, 0.16);

  // Subtle boost to autumn warmth and winter frost on clear sunset/dawn horizons
  if (mood.season === 'winter' && mood.timeOfDay === 'night') {
    zenithColor.lerp(new THREE.Color('#13234E'), 0.35);
    horizonColor.lerp(new THREE.Color('#4767A0'), 0.32);
    cloudLitColor.lerp(new THREE.Color('#BFD8F8'), 0.3);
  } else if (mood.season === 'autumn' && mood.timeOfDay === 'dawn') {
    horizonColor.lerp(new THREE.Color('#F2B28A'), 0.35);
    lowerSkyColor.lerp(new THREE.Color('#DBB29A'), 0.3);
  }

  const look: SeasonMoodLook = {
    season: mood.season,
    timeOfDay: mood.timeOfDay,
    seasonIndex: SEASON_INDEX[mood.season],
    nightFactor: base.nightFactor,
    starStrength: base.starStrength,
    sunDirection: new THREE.Vector3(base.sunDir[0], base.sunDir[1], base.sunDir[2]).normalize(),
    sunColor,
    sunIntensity: base.sunIntensity,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity: base.hemiIntensity,
    envIntensity: base.envIntensity,
    zenithColor,
    horizonColor,
    lowerSkyColor,
    cloudLitColor,
    cloudShadeColor,
    cloudCoverage: base.cloudCoverage,
    cloudShadowStrength: base.cloudShadowStrength,
    cloudWindSpeed: st.windSpeed,
    // Keep aerial perspective whisper-light so distant islands have depth while hero island stays crystal clear
    aerialScale: mood.timeOfDay === 'night' ? 0.22 : 0.26,
  };
  LOOK_CACHE.set(key, look);
  return look;
}
