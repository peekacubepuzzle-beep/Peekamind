export type PuzzleModeId =
  | 'number_tower'
  | 'balance_master'
  | 'puzzle_train'
  | 'logic_village'
  | 'happy_market'
  | 'cube_factory'
  | 'word_garden'
  | 'little_detective'
  | 'smart_delivery'
  | 'shape_mystery';

export type DifficultyTier =
  | 'Beginner'
  | 'Easy'
  | 'Medium'
  | 'Hard'
  | 'Expert'
  | 'Master';

export type PlayStyle =
  | 'adventure'
  | 'quick'
  | 'daily'
  | 'mixed'
  | 'zen'
  | 'challenge'
  | 'practice';

export type SkillDomain =
  | 'pattern'
  | 'logic'
  | 'numbers'
  | 'word'
  | 'spatial';

export type CompanionId = 'piko' | 'momo' | 'bibi' | 'lumi' | 'nilo';

export type CosmeticId =
  | 'none'
  | 'sprout'
  | 'party_hat'
  | 'round_glasses'
  | 'gold_crown'
  | 'bowtie'
  | 'scarf'
  | 'detective_cap';

export type LocaleCode = 'en-US' | 'id-ID';

export type ExpressionType =
  | 'idle'
  | 'happy'
  | 'confused'
  | 'surprised'
  | 'curious'
  | 'celebrate'
  | 'gentle_miss'
  | 'walk';

export type ScreenRoute =
  | 'title'
  | 'onboarding'
  | 'hub'
  | 'levels'
  | 'playing'
  | 'profile'
  | 'achievements'
  | 'daily'
  | 'history'
  | 'stats'
  | 'characters'
  | 'cosmetics'
  | 'leaderboards'
  | 'settings'
  | 'help'
  | 'privacy'
  | 'about'
  | 'credits'
  | 'feedback'
  | 'shop';

export interface WorldMeta {
  id: PuzzleModeId;
  order: number;
  nameKey: string;
  worldNameKey: string;
  descKey: string;
  skill: SkillDomain;
  primaryColor: string;
  accentColor: string;
  skyTop: string;
  skyBottom: string;
  groundColor: string;
  companionId: CompanionId;
  totalLevels: number;
  unlockStars: number;
  ambientNote: number;
}

export interface CompanionMeta {
  id: CompanionId;
  name: string;
  color: string;
  accent: string;
  personalityKey: string;
  unlockConditionKey: string;
  unlockXp: number;
  unlockStars: number;
  shapeBadge: 'circle' | 'triangle' | 'diamond' | 'star' | 'square';
}

export interface CosmeticMeta {
  id: CosmeticId;
  name: string;
  color: string;
  unlockRule: string;
  unlockStars: number;
  unlockCompleted: number;
}

export interface AchievementMeta {
  id: string;
  titleKey: string;
  descKey: string;
  rewardXp: number;
  category: 'progress' | 'mastery' | 'explore' | 'habit';
  target: number;
}

export interface PuzzleChoice {
  id: string;
  label: string;
  sublabel?: string;
  value?: string | number;
  color?: string;
  shape?: 'cube' | 'sphere' | 'cylinder' | 'cone' | 'pyramid' | 'star' | 'flower';
  rotation?: number;
  count?: number;
}

export interface VisualToken {
  label: string;
  value?: number;
  color?: string;
  shape?: 'cube' | 'sphere' | 'cylinder' | 'cone' | 'pyramid';
  rotation?: number;
  count?: number;
  isMissing?: boolean;
  isFixed?: boolean;
  isClue?: boolean;
}

export interface LogicClue {
  id: string;
  text: string;
  check: (assignment: string[]) => boolean;
}

export interface RouteNode {
  id: string;
  label: string;
  x: number;
  z: number;
  kind: 'start' | 'stop' | 'depot' | 'blocked';
}

export interface RouteEdge {
  from: string;
  to: string;
  distance: number;
  minutes: number;
  blocked?: boolean;
}

export interface PuzzleDataPayload {
  kind: PuzzleModeId;
  // Number Tower
  towers?: number[];
  missingIndices?: number[];
  patternRule?: string;
  // Balance Master
  leftItems?: { label: string; weight: number; color: string; hidden?: boolean; shape: 'cube' | 'sphere' | 'cylinder' | 'cone' }[];
  rightItems?: { label: string; weight: number; color: string; hidden?: boolean; shape: 'cube' | 'sphere' | 'cylinder' | 'cone' }[];
  balanceMode?: 'find_weight' | 'heaviest' | 'equalize';
  targetWeight?: number;
  knownEquations?: string[];
  // Puzzle Train
  trainCars?: VisualToken[];
  trainRule?: string;
  // Logic Village
  slots?: string[];
  villagers?: { id: string; name: string; color: string; shapeBadge: string }[];
  clues?: { id: string; text: string; type: 'adjacent' | 'not_adjacent' | 'left_of' | 'at_slot' | 'not_at_edge' | 'before'; a: string; b?: string; slotIndex?: number }[];
  validPermutations?: string[][];
  // Happy Market
  marketItems?: { name: string; price: number; qty: number; color: string; discountPct?: number }[];
  coinDenoms?: number[];
  targetAmount?: number;
  paidAmount?: number;
  marketQuestion?: 'total' | 'change' | 'discount' | 'split' | 'compare';
  // Cube Factory
  factoryExamples?: { input: number; output: number }[];
  factoryTestInput?: number;
  factoryRuleLabel?: string;
  factoryFormula?: { mul: number; add: number; mode: 'linear' | 'square' | 'step' };
  // Word Garden
  wordPrompt?: string;
  wordSubType?: 'synonym' | 'antonym' | 'analogy' | 'category' | 'odd_one_out' | 'definition';
  wordLocale?: LocaleCode;
  wordContext?: string;
  // Little Detective
  detectiveCaseTitle?: string;
  detectiveEvidence?: { id: string; speaker: string; color: string; statement: string; x: number; z: number }[];
  detectiveQuestion?: string;
  insufficientInfoAllowed?: boolean;
  // Smart Delivery
  routeNodes?: RouteNode[];
  routeEdges?: RouteEdge[];
  routeStart?: string;
  routeStops?: string[];
  optimalCost?: number;
  costMetric?: 'distance' | 'minutes';
  // Shape Mystery
  shapeBlocks?: { x: number; y: number; z: number; color: string }[];
  shapeTargetRotY?: number;
  shapeTargetMirror?: boolean;
  shapeTask?: 'match_rotation' | 'count_cubes' | 'symmetry' | 'mirror_match' | 'hidden_count';
}

export interface PuzzleInstance {
  id: string;
  mode: PuzzleModeId;
  levelNumber: number; // 1..30 for campaign, >=100 for procedural
  seed: number;
  difficulty: DifficultyTier;
  title: string;
  prompt: string;
  promptId?: string; // Indonesian optional prompt override
  interaction:
    | 'multiple_choice'
    | 'slot_fill'
    | 'village_assign'
    | 'coin_sum'
    | 'route_select'
    | 'rotate_match';
  choices: PuzzleChoice[];
  correctAnswer: string; // serialized key for validation
  alternativeAnswers?: string[];
  hints: [string, string, string, string];
  explanation: string;
  visualSteps: string[];
  scoringRule: {
    basePoints: number;
    hintPenalty: number;
    timeBonusMax: number;
  };
  payload: PuzzleDataPayload;
}

export interface LevelProgressRecord {
  stars: number; // 1..3
  bestScore: number;
  bestTimeSec: number;
  attempts: number;
  hintsUsed: number;
  completedAt: number;
}

export interface CompletionHistoryItem {
  id: string;
  puzzleId: string;
  mode: PuzzleModeId;
  levelNumber: number;
  difficulty: DifficultyTier;
  score: number;
  stars: number;
  timeSec: number;
  hintsUsed: number;
  attempts: number;
  playStyle: PlayStyle;
  completedAt: number;
}

export interface GameSettings {
  locale: LocaleCode;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  colorblindPatterns: boolean;
  largeText: boolean;
  showTimer: boolean;
  leftHandedHud: boolean;
  analyticsOptIn: boolean;
  remindersOptIn: boolean;
  graphicsQuality: 'auto' | 'high' | 'balanced';
}

export interface SaveDataV1 {
  schemaVersion: 1;
  checksum: string;
  updatedAt: number;
  playerName: string;
  selectedCompanion: CompanionId;
  selectedCosmetic: CosmeticId;
  onboardingDone: boolean;
  xp: number;
  totalScore: number;
  favorites: string[]; // puzzle IDs
  levelProgress: Record<string, LevelProgressRecord>; // key: `${mode}:${levelNumber}`
  dailyHistory: Record<string, { score: number; stars: number; completedAt: number }>; // YYYY-MM-DD
  currentStreak: number;
  longestStreak: number;
  lastDailyDate: string | null;
  unlockedAchievements: string[];
  history: CompletionHistoryItem[];
  skillStats: Record<SkillDomain, { solved: number; perfect: number; recentAccuracy: number }>;
  settings: GameSettings;
}

export interface EvaluationResult {
  correct: boolean;
  message: string;
  scoreDelta?: number;
}

export interface AttemptSimulation {
  seq: number;
  answer: string;
  label: string;
  correct: boolean;
}
