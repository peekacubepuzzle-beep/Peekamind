# Peekamind: 3D Brain Puzzle — Architecture & Play Store Readiness

**Tagline:** *Smarter and happier every day.*
**Application ID (recommended for Android):** `com.peekamind.brainpuzzle`  
**Version:** `1.0.0` (versionCode `1`)

---

## 1. Modular Architecture
- `src/core/` — Shared types (`types.ts`), deterministic seeded PRNG (`rng.ts`), world/companion/cosmetic/achievement catalog & feature flags (`catalog.ts`), localization dictionaries (`i18n.ts` — complete EN-US & ID-ID + RTL-ready registry for PL/DE/FR/ES/PT/AR/JA/KO/ZH-CN/HI), versioned safe local save manager with checksum + backup + migration (`saveManager.ts`), and procedural Web Audio synthesizer (`audioManager.ts`).
- `src/puzzles/engines/` — 10 isolated, deterministic puzzle engines (30 validated campaign levels each = **300 levels** at launch, plus a rotating index of seeded variations):
  1. `numberTower.ts`
  2. `balanceMaster.ts`
  3. `puzzleTrain.ts`
  4. `logicVillage.ts`
  5. `happyMarket.ts`
  6. `cubeFactory.ts`
  7. `wordGarden.ts` (separate validated English & Indonesian semantic banks)
  8. `littleDetective.ts` (includes explicit "Not enough info" cases)
  9. `smartDelivery.ts`
  10. `shapeMystery.ts`
- `src/scene/` — Shared Three.js WebGL diorama renderer (`PeekamindStage.tsx`), procedural PBR canvas textures (`textures.ts`), composite 3D clay companions with eye tracking, blinking, breathing, squash-and-stretch expressions & cosmetics (`characters.ts`), and all 10 custom 3D miniature world builders (`dioramaBuilder.ts`).
- `src/components/` — Bespoke SVG logo (`PeekamindLogo.tsx`), low-occlusion perimeter HUD with collapsible bottom dock (`GameHud.tsx`), and full screen suite (`MenuScreens.tsx`).
- `server.ts` — Express server serving Vite development and static production builds. No LLM endpoint is included.
- `scripts/validate-puzzles.ts` — Automated QA validator verifying all 300 campaign levels × 2 locales + 50 procedural seeds + daily seed.

---

## 2. Feature Flags & External Services
In `src/core/catalog.ts`, production monetization and platform integrations default to **OFF** until credentials and Play Console configuration exist. The Android AdMob SDK is already integrated for test ads:
- `googlePlayGamesEnabled: false`
- `adMobEnabled: false` (production flag; Android uses Google sample AdMob units during development)
- `playBillingEnabled: false`
- `optionalShopEnabled: false`
- LLM features are disabled and their SDK is not included in the app dependencies.

**No fake leaderboards, fake purchases, or unconfigured SDK claims are active.**

### Shared puzzle lives and rewarded test ads

Every generated puzzle (all 10 worlds and every play style) starts with three lives. Previous two-life save records receive one additional starting life exactly once, preserving their previous wrong-attempt count. Each submitted incorrect answer consumes one life synchronously. At zero lives, the shared submission gate refuses to evaluate any answer and the HUD presents a modal that blocks answer controls, hints, and feedback. Exiting, restarting the app, or replaying an unsolved puzzle keeps its lives and wrong-attempt count by deterministic puzzle ID in local storage.

The life panel offers three options: watch a rewarded test ad, play Brain Challenge, or return to Worlds. A verified ad reward or a completed Brain Challenge restores exactly one life to the original exhausted puzzle. The native SDK's earned-reward response must contain a positive reward amount. A cancelled ad, no fill, offline request, or failed load/show grants nothing.

Brain Challenge works entirely offline in Android and web. Each attempt contains three original, seeded questions spanning numerical patterns, arithmetic and logic, in randomized order. Every question has one correct option and three distinct alternatives. The player must answer all three correctly in a row, without hints or a timer. One wrong answer ends the challenge without revealing the solution or awarding a life. Retrying creates a fresh challenge. Cancelled or interrupted attempts do not carry progress or reward across sessions. A valid completion restores one life only for the exact puzzle/depletion that opened the challenge, retaining the original wrong-attempt count, timer, hints, play style and mixed sequence. The mini challenge grants no campaign XP, stars, scores, or achievements. Duplicate taps and stale callbacks cannot grant additional lives. Completing the original puzzle clears its life record for intentional replay. Reset Local Save Data also clears life records.

### Guided hints and optional answer rewards

The HUD displays only navigation, lives and hints. Favorite, camera reset and audio toggle are available in Pause. The first strategy hint is free; steps 2 and 3 each require their own positive SDK reward. All ordinary hints are strategy guidance without computed solutions, answer labels, or completed arrangements. The separate Full Explanation option requires two independently earned rewarded videos, tracks progress as 0/2, 1/2 or 2/2, and never shows the solution early. After entitlement it presents a deterministic, puzzle-specific walkthrough (calculations, comparisons, or deductive evidence) before the final answer. The victory panel also explains the actual solved puzzle. Reward cancellations or failures do not count. The exact puzzle's unlocked hints and answer progress persist across panel closures, navigation and restarts. The player still submits the answer manually. Revealing the answer caps the resulting attempt at one star. Completion and an intentional save reset clear the relevant assistance records. Web/offline play retains access to the first free hint and previously earned progress; unearned ad rewards are never simulated.

### Question selection and review

The game uses `src/puzzles/rotation.ts` at each entry and Next action. A compact, versioned index contains 1,422 puzzles per language across ten worlds, including 36 detective cases. Each number in `questionBank.ts` identifies a deterministic recipe. The generator compares the actual givens, ignoring choice order and decoration. A family groups related approaches such as finding a missing term or comparing distances. The phone generates the selected question on demand. No selection work runs in the scene frame loop.

Quick, Mixed, Zen and Daily draw from shared history. A fresh rotation visits all ten worlds first, then favors the lowest proportion already shown and avoids the previous four worlds when possible. It spreads repeated families over the round and draws without replacement until the eligible pool is exhausted. Practice restricts the pool to the selected world. Adventure restricts it to the selected world's five-level difficulty tier and retains the chosen level number. A manual selection can exhaust and recycle a smaller pool first. Daily uses the local date and player history, so different players can have different daily puzzles. Returning that day keeps the same puzzle. Intentional replay and resuming unfinished levels also keep their existing question.

Automatic difficulty follows up to six recent results in the same world. Three unaided first-attempt three-star wins increase the target by one tier. Two successive struggles decrease it. Available content, variety, and review scheduling also influence the choice. A mistake or hint schedules a related example after five more draws in that world. Clean reviews extend the interval to 12 and then 25 draws before retirement. Reviews prefer a different unseen example and can wait until an appropriate family is available.

Local storage key `peekamind_rotation_v1` tracks recipe numbers, recent worlds, pending puzzles and review schedules. Existing saves contribute up to 120 recent completions when a world is first opened. Adventure levels resume until solved. Other modes keep a puzzle after a mistake or hint. Reset Local Save Data clears this history and `peekamind_brain_rotation_v1`, which tracks three independent Brain Challenge decks of 693 patterns, 654 arithmetic questions and 96 logic questions. Only a displayed challenge question consumes a card. If storage is unavailable, the rotation lasts for the current session.

Run `npm run bank:generate` after changing the puzzle generators. Keep released recipe numbers stable or migrate the saved state. Run `npm run validate:rotation` to check the index, multilingual coverage, long sessions, migration, reviews, and suspended puzzles. The full `npm run validate` also exercises the indexed puzzles with the hint and 3D interaction suites.

### Recurring interactive 3D tutorial

Every puzzle visit (including replays, daily and mixed puzzles) starts a fresh, optional two-step practice session. A screen-space pointing hand follows public 3D controls or brackets the whole choice group, never an individual answer. The normal HUD and timer wait for Start playing. Practice processes only draft updates; it discards all potential submissions, including complete arrangements, and cannot grade answers, grant rewards, or spend lives. Starting play resets the practice draft and camera. Zero-life recovery still takes priority over tutorial input. The tutorial uses the existing 3D scene, system buttons, and one DOM marker; it adds no WebGL framebuffer or polling raycast.

Google's Android sample app ID and sample adaptive banner, interstitial, and rewarded unit IDs are used with test mode enabled. Production ads remain unconfigured.

| Android AdMob setting | Google test ID |
|---|---|
| App ID | `ca-app-pub-3940256099942544~3347511713` |
| Adaptive banner | `ca-app-pub-3940256099942544/9214589741` |
| Interstitial | `ca-app-pub-3940256099942544/1033173712` |
| Rewarded | `ca-app-pub-3940256099942544/5224354917` |

`npm run validate:test-ads` checks the native app ID, all three sample unit IDs, and the test-mode flag before every `npm run build`. It deliberately refuses a non-test configuration during QA. Before a production release, intentionally replace this test-only guard with release-specific validation, configure real ad units, and review consent, privacy disclosures, and offline behavior. See [Google's Android test ads guide](https://developers.google.com/admob/android/test-ads) and [sample app setup](https://developers.google.com/admob/android/quick-start).


---

## 3. Data Safety & Privacy Policy Summary
- **Local game data:** Progress, stars, preferences, optional streaks, puzzle lives, hint entitlements, and question rotation are stored on the device. Core progress uses `peekamind_save_v1` and its backup; lives, hints, and rotation use separate local storage keys.
- **Reward progression:** Every successful puzzle run in any of the seven play styles increments a lifetime completion counter and its world counter, including intentional replays. Only the best one-to-three-star result per question contributes to the star total; a replay adds the improvement, if any. Rotation recipe IDs remain the same for star accounting across ranks, modes and languages. Adventure level records, daily records and recent history have separate purposes. Accessories share the lifetime counters with achievements, are permanently unlocked when their requirements are met, and show their current progress in the character room. Tutorial and life-recovery mini challenges do not grant progression rewards. Legacy saves recover lifetime totals from skill counters, recent results and any identifiable older puzzle records, retain prior credited stars and unlocked rewards, and automatically award newly qualified badges once. Exact attribution of historical results that the old save no longer contains cannot be recovered.
- **External services:** Google AdMob is active in Android test mode. The Mobile Ads SDK may collect or share IP addresses, device/account identifiers, app interactions, and diagnostics for advertising, analytics, and fraud prevention, even though no production ads are configured. See [Google Mobile Ads SDK data disclosure](https://developers.google.com/admob/android/privacy/play-data-disclosure). Play Billing and Google Play Games remain disabled. The in-app Privacy screen explains this in both supported languages. Before production, verify the actual SDK configuration, consent requirements, privacy policy, and Google Play Data Safety declarations.
- **AI processing:** The game makes no LLM requests and sends no puzzle data to an AI service.
- **Data deletion:** Players can export the main game save and delete local game data after confirmation in *Settings → Reset Local Save Data* or *Privacy Choices*. Local deletion does not delete information independently processed by external services.
- **No IQ claims:** *Brain Journey* explicitly states it is personal game progress only and NOT a clinical IQ test or psychological assessment.
- **Support contact:** `peekacube.puzzle@gmail.com`

---

## 4. Packaging for Google Play (Capacitor Android Workflow)
The Capacitor Android project already exists with package ID `com.peekaverse.peekamind`. Do not reinitialize it.
1. `npm run lint` and `npm run validate`.
2. `npm run android:apk` — runs the test-ad guard, builds and synchronizes the current web assets, then assembles per-ABI debug APKs for device testing.
3. Install `android/app/build/outputs/apk/debug/Peekamind-v1.0-debug-arm64-v8a.apk` on an ARM64 Android phone via ADB, preserving existing app data with `adb install -r`.
4. Verify earned rewards and cancellation on a physical Android device; check settings, both languages, offline/no-fill behavior, and resume of an exhausted puzzle.
5. Before producing a release AAB, configure signing, production ad IDs and release-specific ad validation; review launcher/store assets, target API, content rating, Data Safety, consent requirements and privacy policy. Never commit keystore passwords. Do not publish the QA build with test ad IDs.

---

## 5. Promotional Store Positioning Copy
- **Short Description (EN):** Cozy 3D brain puzzles across 10 miniature worlds. 300+ levels, zero pressure, and a free starting hint for every puzzle.
- **Headlines:**
  - *Give Your Mind a Little Joy.*
  - *Turn Curiosity Into Discovery.*
  - *Little Wins. Big Smiles.*
  - *Your World. Your Pace.*
- **Trailer Storyboard (30s):**
  - 0–4s: Orbit around floating live Peekamind island with all 5 cube companions blinking & waving.
  - 4–12s: Quick cuts of stacking Number Tower cubes, tilting Balance Master seesaw, and departing Puzzle Train.
  - 12–20s: Logic Village clues turning green, Cube Factory gears spinning, blooming Word Garden flowers.
  - 20–26s: Confetti burst + star celebration + “Nice discovery!” visual explanation card.
  - 26–30s: Peekamind logo lockup — *Smarter and happier every day.*

---

## 6. Running Automated Checks
```bash
npm run validate   # Puzzle, lives, rewarded-ad, Brain Challenge, hints, 3D and tutorial validation
npm run validate:lives # Shared lives, ad reward and Brain Challenge tests
npm run validate:brain-challenge # Offline challenge generation, reward and UI tests
npm run validate:hints # Hint content, rewarded gates, persistence and UI tests
npm run validate:test-ads # Verify Google test-only ad IDs and configuration
npm run lint       # TypeScript type-checking
npm run build      # Production Vite bundle
```

## Interactive 3D gameplay

The same deterministic puzzle is used by the scene and the optional 2D
controls. `core/sceneInteraction.ts` owns the shared draft and emits a
submission only on an explicit check (or a fully occupied Logic Village
arrangement, matching its existing auto-check rule). App's persistent
`submitPuzzleAttempt` gate still owns life loss, success, scoring and feedback;
scene objects cannot evaluate an answer or bypass an empty life counter.
Exploration, route assembly, coin placement, cube marking and replaying known
factory examples are not guesses. A preview uses public puzzle data only,
never the concealed value or factory formula.

- Number Tower / Balance Master / Puzzle Train: inspect objects, pick or drag
  an actual candidate onto the missing object. Incorrect submissions use the
  same physical attempt animation as the HUD.
- Logic Village: characters walk between their waiting positions and houses,
  synchronized with the 2D arrangement.
- Happy Market: inspect priced stock, add physical denominations, check the
  selected total; the coin visual is capped rather than spawning endless meshes.
- Cube Factory: replay the supplied input/output examples, then submit a guessed
  output for the unanswered input.
- Word Garden and Little Detective: choose actual word flowers or evidence/
  answer tokens, then check using the scene's action object.
- Smart Delivery: trace stops and inspect edge costs; route preview and scoring
  use matching edge sums; confirm before the van drives the chosen route.
- Shape Mystery: rotate by quarter turns, mark/unmark individual cubes, and
  optionally display a center mirror plane.

The default compact 3D-first dock keeps the question visible while 2D controls
remain one tap away. Both locales are supported. Drags beginning on a candidate
are distinct from empty-space orbit and multi-touch gestures; cancellation and
pinches never submit.

### Runtime budget

- Pointer picking is O(T) ray/box intersections on press/drop only, where T
  is the small set of registered puzzle targets, not the number of scene
  triangles. No hover raycast, intersection sorting or React update per frame.
- Selection visuals update on draft change. Coin total is O(1); coin history has
  a 500-entry safety cap, denomination visuals are bounded independently.
- On world changes, old non-shared geometry/materials and dynamic label
  textures are disposed; cached textures/digit geometries no longer used are
  evicted. Shared mascot resources are reused.
- FramePacer enforces the existing adaptive tier FPS on fast displays without
  rounding 45 FPS down to 30; menus, pause, help and ad dialogs use 12 FPS
  behind overlays. Hidden documents stop rendering. The mobile forward path
  uses a bounded hysteretic pixel-density governor under sustained missed
  budgets; performance recovery restores quality.
- `npm run validate:scene` covers both locales, all puzzle engines, deterministic
  campaign/procedural/daily/mixed scenarios, actual Three.js scene construction
  (no-op Canvas drawing in Node), touch-target math, gesture cancellation,
  frame pacing, resolution adaptation, disposed label textures and life gates.
  Physical phone temperature, GPU frametimes and battery drain require
  device profiling; the automated tests do not claim to measure them.

### Shared puzzle interaction skin

The approved 3D bubble placards use the same cream/indigo enamel palette
across the ten worlds. A yellow outline and check means a **draft selection**,
whereas coral/X and mint/check are applied only from a grader's
`AttemptSimulation`. A new draft restores neutral/selected styling; tutorial
actions never emit graded states. The village uses an aggregate order result
rather than highlighting individually right or wrong placements. Context,
coin denominations, active checks and unavailable checks have distinct skins.
Check availability reflects the existing draft rules (the market intentionally
still permits checking the current sum, including zero).

The artwork is painted in one fixed 256×112 canvas texture per live placard,
including its pointer, highlights and status mark. There are no separate badge
meshes, new raster downloads, per-frame label repaints, or additional render
passes. Stable state changes skip texture uploads; retired placards are disposed
with the world. Long labels wrap by measured text width and retain the complete
choice in the 2D panel and selection readout. Camera-facing sprite hit tests run
only during an actual pointer pick/drop and share the existing actions and
lives gate. The fallback 2D choice controls and drag ghost use the same visual
states. Deliberate close zoom/orbit remains available; it can bring objects
outside the viewport, with the original camera reset and 2D controls retained.

### Companion adventures and memory book

All five selected companions share an event-driven director (welcome, return,
public world interaction, explicit touch, thinking, gentle miss, win, empty
lives, recovery, memory), with separate Indonesian and English personality
lines. Dialogue never reads a puzzle answer, predicts a player's emotions, or
changes the submission gate. An idle message is optional and appears at most
once per visit after inactivity. Players can disable automatic dialogue in
Settings; manual greetings still work through the mascot or the Pause menu.
A single timed, pointer-transparent parchment speech bubble follows the guide
and is hidden outside the active viewport. Recovery/results reuse the existing
modal shells.

Each world uses its own small toy/activity (blocks, seesaw, signal flag, letter,
basket, gear, watering can and a separate unlabelled decorative plant, magnifier,
parcel, rotating shape). Public taps can turn the guide toward the touched
object; no movement points to a correct choice. Logic Village reuses the active
hero if they are a puzzle resident, preserving their player-controlled house
placement; otherwise it creates one clearly separate spectator. The original
character rigs, materials, 3D renderer, frame budgets and resource disposal
remain in use. World activities are finite and reduced motion skips excursions.

The room's two tabs preserve the accessory list and add a scrapbook with
existing character/world badges and illustrated milestone cards. Each hero
has three original bilingual story chapters (10/50/100 solved puzzles) and a
replayable signature gesture, plus first adventure, first win, comeback after
two or more wrong attempts, and all-world exploration. World mastery requires
30 distinct adventure levels with that same guide; a replay does not add a
campaign level. The completion transaction records the actual visit's companion
in the existing history and increments only that hero's memory; duplicate
completion IDs award nothing twice. All play styles count actual successful
puzzles, not practice tutorial actions or life-recovery quiz answers. It is
bounded to five heroes and ten world records per hero; old saves have no
reliable historic companion attribution, so global progress is preserved and
only future verified companion adventures are recorded. No extra XP, stars,
lives, ad rewards, answer access, payment entitlement or AI service is added.
Run `npm run validate:companions` for bilingual dialogue, persistence, full
roster/world 3D builds, and memory-rule checks.
