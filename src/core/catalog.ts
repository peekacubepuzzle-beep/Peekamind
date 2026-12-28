import {
  AchievementMeta,
  CompanionMeta,
  CosmeticMeta,
  DifficultyTier,
  PuzzleModeId,
  WorldMeta,
} from './types';

/**
 * External platform services remain safely feature-flagged OFF until
 * credentials and Google Play Console IDs are configured by the owner.
 */
export const FEATURE_FLAGS = {
  googlePlayGamesEnabled: false,
  adMobEnabled: false,
  playBillingEnabled: false,
  optionalShopEnabled: false,
  aiDeepCoachEnabled: true, // Server-side optional explanation endpoint
} as const;

export const DIFFICULTY_TIERS: DifficultyTier[] = [
  'Beginner',
  'Easy',
  'Medium',
  'Hard',
  'Expert',
  'Master',
];

export function levelToDifficulty(levelNumber: number): DifficultyTier {
  if (levelNumber <= 5) return 'Beginner';
  if (levelNumber <= 10) return 'Easy';
  if (levelNumber <= 15) return 'Medium';
  if (levelNumber <= 20) return 'Hard';
  if (levelNumber <= 25) return 'Expert';
  return 'Master';
}

export const WORLDS: WorldMeta[] = [
  {
    id: 'number_tower',
    order: 1,
    nameKey: 'mode.number_tower.name',
    worldNameKey: 'mode.number_tower.world',
    descKey: 'mode.number_tower.desc',
    skill: 'numbers',
    primaryColor: '#F4B92E',
    accentColor: '#38C693',
    skyTop: '#CBEAFF',
    skyBottom: '#FFF6DE',
    groundColor: '#E8DFC5',
    companionId: 'bibi',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 261.63,
  },
  {
    id: 'balance_master',
    order: 2,
    nameKey: 'mode.balance_master.name',
    worldNameKey: 'mode.balance_master.world',
    descKey: 'mode.balance_master.desc',
    skill: 'numbers',
    primaryColor: '#38C693',
    accentColor: '#F27158',
    skyTop: '#D4F5EA',
    skyBottom: '#FAF5E8',
    groundColor: '#DCE8DA',
    companionId: 'piko',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 293.66,
  },
  {
    id: 'puzzle_train',
    order: 3,
    nameKey: 'mode.puzzle_train.name',
    worldNameKey: 'mode.puzzle_train.world',
    descKey: 'mode.puzzle_train.desc',
    skill: 'pattern',
    primaryColor: '#F27158',
    accentColor: '#3F9DF2',
    skyTop: '#CBE7FF',
    skyBottom: '#FFF1DE',
    groundColor: '#B8DFAF',
    companionId: 'momo',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 329.63,
  },
  {
    id: 'logic_village',
    order: 4,
    nameKey: 'mode.logic_village.name',
    worldNameKey: 'mode.logic_village.world',
    descKey: 'mode.logic_village.desc',
    skill: 'logic',
    primaryColor: '#3F9DF2',
    accentColor: '#F4B92E',
    skyTop: '#C9EBFF',
    skyBottom: '#F5F2E6',
    groundColor: '#A9DC9E',
    companionId: 'nilo',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 349.23,
  },
  {
    id: 'happy_market',
    order: 5,
    nameKey: 'mode.happy_market.name',
    worldNameKey: 'mode.happy_market.world',
    descKey: 'mode.happy_market.desc',
    skill: 'numbers',
    primaryColor: '#FF8A65',
    accentColor: '#38C693',
    skyTop: '#FFE9D2',
    skyBottom: '#FFF8EA',
    groundColor: '#EBD9BC',
    companionId: 'momo',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 392.0,
  },
  {
    id: 'cube_factory',
    order: 6,
    nameKey: 'mode.cube_factory.name',
    worldNameKey: 'mode.cube_factory.world',
    descKey: 'mode.cube_factory.desc',
    skill: 'pattern',
    primaryColor: '#5B9DF2',
    accentColor: '#F4B92E',
    skyTop: '#DDE8F8',
    skyBottom: '#F4F1EA',
    groundColor: '#CED7E2',
    companionId: 'nilo',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 440.0,
  },
  {
    id: 'word_garden',
    order: 7,
    nameKey: 'mode.word_garden.name',
    worldNameKey: 'mode.word_garden.world',
    descKey: 'mode.word_garden.desc',
    skill: 'word',
    primaryColor: '#52C78E',
    accentColor: '#F48FB1',
    skyTop: '#D4F5FF',
    skyBottom: '#F4FBE8',
    groundColor: '#9CD68F',
    companionId: 'piko',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 493.88,
  },
  {
    id: 'little_detective',
    order: 8,
    nameKey: 'mode.little_detective.name',
    worldNameKey: 'mode.little_detective.world',
    descKey: 'mode.little_detective.desc',
    skill: 'logic',
    primaryColor: '#8E74F2',
    accentColor: '#F4B92E',
    skyTop: '#DDD5FA',
    skyBottom: '#F8F2EC',
    groundColor: '#CBBFE0',
    companionId: 'lumi',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 261.63,
  },
  {
    id: 'smart_delivery',
    order: 9,
    nameKey: 'mode.smart_delivery.name',
    worldNameKey: 'mode.smart_delivery.world',
    descKey: 'mode.smart_delivery.desc',
    skill: 'logic',
    primaryColor: '#3BA9F2',
    accentColor: '#F27158',
    skyTop: '#C9E8FF',
    skyBottom: '#F7F5EE',
    groundColor: '#D6E2CF',
    companionId: 'bibi',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 293.66,
  },
  {
    id: 'shape_mystery',
    order: 10,
    nameKey: 'mode.shape_mystery.name',
    worldNameKey: 'mode.shape_mystery.world',
    descKey: 'mode.shape_mystery.desc',
    skill: 'spatial',
    primaryColor: '#7C6CF2',
    accentColor: '#38C693',
    skyTop: '#E2E0FA',
    skyBottom: '#F5F0FA',
    groundColor: '#DCD9EE',
    companionId: 'lumi',
    totalLevels: 30,
    unlockStars: 0,
    ambientNote: 329.63,
  },
];

export const WORLD_BY_ID: Record<PuzzleModeId, WorldMeta> = WORLDS.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<PuzzleModeId, WorldMeta>,
);

export const COMPANIONS: CompanionMeta[] = [
  {
    id: 'piko',
    name: 'Piko',
    color: '#38C693',
    accent: '#FFFDF8',
    personalityKey: 'companion.piko.desc',
    unlockConditionKey: 'companion.unlocked_start',
    unlockXp: 0,
    unlockStars: 0,
    shapeBadge: 'circle',
  },
  {
    id: 'momo',
    name: 'Momo',
    color: '#F27158',
    accent: '#FFFDF8',
    personalityKey: 'companion.momo.desc',
    unlockConditionKey: 'companion.unlocked_start',
    unlockXp: 0,
    unlockStars: 0,
    shapeBadge: 'triangle',
  },
  {
    id: 'bibi',
    name: 'Bibi',
    color: '#F4B92E',
    accent: '#FFFDF8',
    personalityKey: 'companion.bibi.desc',
    unlockConditionKey: 'companion.unlock_bibi',
    unlockXp: 150,
    unlockStars: 6,
    shapeBadge: 'diamond',
  },
  {
    id: 'lumi',
    name: 'Lumi',
    color: '#8E74F2',
    accent: '#FFFDF8',
    personalityKey: 'companion.lumi.desc',
    unlockConditionKey: 'companion.unlock_lumi',
    unlockXp: 350,
    unlockStars: 15,
    shapeBadge: 'star',
  },
  {
    id: 'nilo',
    name: 'Nilo',
    color: '#3F9DF2',
    accent: '#FFFDF8',
    personalityKey: 'companion.nilo.desc',
    unlockConditionKey: 'companion.unlock_nilo',
    unlockXp: 600,
    unlockStars: 25,
    shapeBadge: 'square',
  },
];

export const COSMETICS: CosmeticMeta[] = [
  { id: 'none', name: 'Classic Cube', color: '#E8DFC5', unlockRule: 'Always unlocked', unlockStars: 0, unlockCompleted: 0 },
  { id: 'sprout', name: 'Tiny Sprout', color: '#38C693', unlockRule: 'Solve 1 puzzle', unlockStars: 0, unlockCompleted: 1 },
  { id: 'bowtie', name: 'Sunny Bowtie', color: '#F27158', unlockRule: 'Earn 5 stars', unlockStars: 5, unlockCompleted: 0 },
  { id: 'round_glasses', name: 'Thinker Glasses', color: '#3F9DF2', unlockRule: 'Solve 10 puzzles', unlockStars: 0, unlockCompleted: 10 },
  { id: 'party_hat', name: 'Confetti Cone', color: '#F4B92E', unlockRule: 'Earn 18 stars', unlockStars: 18, unlockCompleted: 0 },
  { id: 'scarf', name: 'Cozy Scarf', color: '#E9779B', unlockRule: 'Solve 20 puzzles', unlockStars: 0, unlockCompleted: 20 },
  { id: 'detective_cap', name: 'Sleuth Cap', color: '#8E74F2', unlockRule: 'Earn 30 stars', unlockStars: 30, unlockCompleted: 0 },
  { id: 'gold_crown', name: 'Wonder Crown', color: '#F4B92E', unlockRule: 'Earn 60 stars', unlockStars: 60, unlockCompleted: 0 },
];

export const ACHIEVEMENTS: AchievementMeta[] = [
  { id: 'first_aha', titleKey: 'ach.first_aha.title', descKey: 'ach.first_aha.desc', rewardXp: 50, category: 'progress', target: 1 },
  { id: 'curious_ten', titleKey: 'ach.curious_ten.title', descKey: 'ach.curious_ten.desc', rewardXp: 120, category: 'progress', target: 10 },
  { id: 'fifty_sparks', titleKey: 'ach.fifty_sparks.title', descKey: 'ach.fifty_sparks.desc', rewardXp: 300, category: 'progress', target: 50 },
  { id: 'world_traveler', titleKey: 'ach.world_traveler.title', descKey: 'ach.world_traveler.desc', rewardXp: 200, category: 'explore', target: 5 },
  { id: 'all_worlds', titleKey: 'ach.all_worlds.title', descKey: 'ach.all_worlds.desc', rewardXp: 500, category: 'explore', target: 10 },
  { id: 'star_collector', titleKey: 'ach.star_collector.title', descKey: 'ach.star_collector.desc', rewardXp: 200, category: 'mastery', target: 30 },
  { id: 'no_rush_zen', titleKey: 'ach.no_rush_zen.title', descKey: 'ach.no_rush_zen.desc', rewardXp: 100, category: 'habit', target: 3 },
  { id: 'daily_spark', titleKey: 'ach.daily_spark.title', descKey: 'ach.daily_spark.desc', rewardXp: 100, category: 'habit', target: 1 },
  { id: 'streak_3', titleKey: 'ach.streak_3.title', descKey: 'ach.streak_3.desc', rewardXp: 180, category: 'habit', target: 3 },
  { id: 'hint_learner', titleKey: 'ach.hint_learner.title', descKey: 'ach.hint_learner.desc', rewardXp: 80, category: 'mastery', target: 3 },
  { id: 'tower_architect', titleKey: 'ach.tower_architect.title', descKey: 'ach.tower_architect.desc', rewardXp: 250, category: 'mastery', target: 10 },
  { id: 'sharp_detective', titleKey: 'ach.sharp_detective.title', descKey: 'ach.sharp_detective.desc', rewardXp: 250, category: 'mastery', target: 10 },
];

export const POSITIVE_WIN_PHRASES_EN = [
  'Nice discovery!',
  'You found the pattern!',
  'That was clever!',
  'Look what you figured out!',
  'Aha! Everything clicked!',
  'Bright thinking!',
];

export const POSITIVE_WIN_PHRASES_ID = [
  'Penemuan yang keren!',
  'Kamu menemukan polanya!',
  'Cerdas sekali!',
  'Lihat apa yang berhasil kamu pecahkan!',
  'Aha! Semuanya langsung pas!',
  'Langkah berpikir yang jernih!',
];

export const GENTLE_RETRY_PHRASES_EN = [
  'Try another way — you are close.',
  'Take your time and peek at the clues.',
  'Good experiment! Check one detail again.',
  'Almost there. Want a tiny hint?',
];

export const GENTLE_RETRY_PHRASES_ID = [
  'Coba cara lain — sudah hampir tepat.',
  'Santai saja, lihat kembali petunjuknya.',
  'Percobaan bagus! Periksa satu detail lagi.',
  'Sedikit lagi. Mau petunjuk kecil?',
];
