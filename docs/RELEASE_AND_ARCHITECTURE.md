# Peekamind: 3D Brain Puzzle — Architecture & Play Store Readiness

**Tagline:** *A Little Smarter. A Little Happier. Every Day.*  
**Application ID (recommended for Android):** `com.peekamind.brainpuzzle`  
**Version:** `1.0.0` (versionCode `1`)

---

## 1. Modular Architecture
- `src/core/` — Shared types (`types.ts`), deterministic seeded PRNG (`rng.ts`), world/companion/cosmetic/achievement catalog & feature flags (`catalog.ts`), localization dictionaries (`i18n.ts` — complete EN-US & ID-ID + RTL-ready registry for PL/DE/FR/ES/PT/AR/JA/KO/ZH-CN/HI), versioned safe local save manager with checksum + backup + migration (`saveManager.ts`), and procedural Web Audio synthesizer (`audioManager.ts`).
- `src/puzzles/engines/` — 10 isolated, deterministic puzzle engines (30 validated campaign levels each = **300 levels** at launch, plus infinite seeded procedural generation):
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
- `server.ts` — Express server serving Vite dev / static production build + optional `/api/coach` endpoint using `@google/genai` (`gemini-4-carbon`, `thinking_level: "high"`).
- `scripts/validate-puzzles.ts` — Automated QA validator verifying all 300 campaign levels × 2 locales + 50 procedural seeds + daily seed.

---

## 2. Feature Flags & External Services
In `src/core/catalog.ts`, all external commercial SDKs default to **OFF** until credentials and Play Console configuration exist:
- `googlePlayGamesEnabled: false`
- `adMobEnabled: false`
- `playBillingEnabled: false`
- `optionalShopEnabled: false`
- `aiDeepCoachEnabled: true` (gracefully degrades offline with zero blocking of gameplay)

**No fake leaderboards, fake purchases, or unconfigured SDK claims are active.**

---

## 3. Data Safety & Privacy Policy Summary
- **Data collected:** None by default in offline mode. All progress, stars, preferences, and optional streaks reside locally in device storage (`peekamind_save_v1` with backup mirror).
- **Optional AI Deep Coach:** Only triggered manually when the player presses *"Explain Why"*. Sends only the puzzle text and mode to `/api/coach` with `store: false`. No user identity or psychological profiling is stored.
- **Data deletion:** Players can export or wipe all local data instantly inside *Settings → Reset Local Save Data* or *Privacy Choices*.
- **No IQ claims:** *Brain Journey* explicitly states it is personal game progress only and NOT a clinical IQ test or psychological assessment.
- **Support contact:** `peekacube.puzzle@gmail.com`

---

## 4. Packaging for Google Play (Capacitor Android Workflow)
To build APK / Android App Bundle (`.aab`) in an Android SDK environment:
1. `npm run build`
2. Initialize Capacitor (`npx cap init Peekamind com.peekamind.brainpuzzle --web-dir=dist`)
3. `npx cap add android && npx cap sync android`
4. Configure adaptive launcher icons (`512×512`), feature graphic (`1024×500`), and release keystore via environment variables (never commit keystores or passwords!).
5. Build signed release bundle inside Android Studio or Gradle: `./gradlew bundleRelease` (`.aab`) and `./gradlew assembleRelease` (`.apk` for internal testing).
6. Verify Play Store target API level, Content Rating (Everyone / Ages 13+), Data Safety form matching section 3, and optional Google User Messaging Platform (UMP) consent before enabling AdMob.

---

## 5. Promotional Store Positioning Copy
- **Short Description (EN):** Cozy 3D brain puzzles across 10 miniature worlds. 300+ levels, zero pressure, free hints.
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
  - 26–30s: Peekamind logo lockup — *A Little Smarter. A Little Happier. Every Day.*

---

## 6. Running Automated Checks
```bash
npm run validate   # Validates all 300 levels × 2 locales + 50 procedural seeds + daily seed
npm run lint       # TypeScript type-checking
npm run build      # Production Vite bundle
```
