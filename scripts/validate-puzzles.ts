import { WORLDS } from '../src/core/catalog';
import { CAMPAIGN_LEVELS_PER_MODE, evaluateAnswer, generateDailyPuzzle, generatePuzzle } from '../src/puzzles';

/**
 * Automated QA validation suite for Peekamind: 3D Brain Puzzle.
 * Verifies all 300 campaign levels (30 per mode × 10 modes) in BOTH
 * English (US) and Indonesian (ID-ID), plus 50 procedural seeds and daily seeds.
 */
let failures = 0;
let passed = 0;
const seenIds = new Set<string>();

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    failures++;
  } else {
    passed++;
  }
}

for (const locale of ['en-US', 'id-ID'] as const) {
  for (const world of WORLDS) {
    for (let lvl = 1; lvl <= CAMPAIGN_LEVELS_PER_MODE; lvl++) {
      const p = generatePuzzle(world.id, lvl, locale);
      const uniqueKey = `${locale}:${p.id}`;
      assert(!seenIds.has(uniqueKey), `Duplicate puzzle ID: ${uniqueKey}`);
      seenIds.add(uniqueKey);

      assert(Boolean(p.title && p.prompt && p.explanation), `Missing text in ${uniqueKey}`);
      assert(p.hints.length === 4 && p.hints.every((h) => h.length > 0), `Invalid 4-tier hints in ${uniqueKey}`);
      assert(p.choices.length >= 2, `Too few choices in ${uniqueKey}`);

      // Verify correct answer actually evaluates as correct!
      const evalOk = evaluateAnswer(p, p.correctAnswer, locale);
      assert(evalOk.correct, `Correct answer rejected for ${uniqueKey} (got: ${p.correctAnswer})`);

      // Verify alternative answers if present
      if (p.alternativeAnswers) {
        for (const alt of p.alternativeAnswers) {
          assert(evaluateAnswer(p, alt, locale).correct, `Alt answer rejected for ${uniqueKey}`);
        }
      }

      // Verify an obviously wrong answer is rejected
      const wrongEval = evaluateAnswer(p, '__IMPOSSIBLE_ANSWER__', locale);
      assert(!wrongEval.correct, `Invalid answer accepted for ${uniqueKey}`);

      // Verify choice containment for choice-based modes
      if (p.interaction !== 'village_assign' && p.interaction !== 'coin_sum') {
        const hasChoice = p.choices.some((c) => c.id === p.correctAnswer);
        assert(hasChoice, `Correct answer "${p.correctAnswer}" missing from choices in ${uniqueKey}`);
      }
    }
  }
}

// Validate 50 seeded procedural runs across modes
for (let i = 0; i < 50; i++) {
  const world = WORLDS[i % WORLDS.length];
  const p = generatePuzzle(world.id, 100 + i, 'en-US', 9000 + i * 37);
  assert(evaluateAnswer(p, p.correctAnswer, 'en-US').correct, `Procedural seed failed for ${world.id}#${i}`);
}

// Validate Daily Puzzle consistency
const d1 = generateDailyPuzzle('en-US', '2026-12-28');
const d2 = generateDailyPuzzle('en-US', '2026-12-28');
assert(d1.id === d2.id && d1.correctAnswer === d2.correctAnswer, 'Daily seed must be deterministic for the same date');

console.log(`\nValidation complete: ${passed} checks passed, ${failures} failures across 300 campaign levels × 2 locales + 50 procedural seeds + daily seed.`);
if (failures > 0) {
  process.exit(1);
}
