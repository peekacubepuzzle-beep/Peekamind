import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADMOB_ANDROID_UNITS, ADMOB_TEST_MODE } from '../src/core/adMobConfig';

// QA must never accidentally serve production inventory. Keep these expected
// sample IDs independent of the runtime configuration so edits are detected.
assert.equal(ADMOB_TEST_MODE, true, 'QA build requires ADMOB_TEST_MODE=true.');
assert.deepEqual(ADMOB_ANDROID_UNITS, {
  banner: 'ca-app-pub-3940256099942544/9214589741',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
}, 'Only the official Google Android demo ad units are permitted during QA.');

const strings = readFileSync(new URL('../android/app/src/main/res/values/strings.xml', import.meta.url), 'utf8');
assert.match(strings, /<string\s+name="admob_app_id">ca-app-pub-3940256099942544~3347511713<\/string>/,
  'Android must use the Google sample AdMob app ID during QA.');
const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
assert.match(manifest, /<meta-data\s+android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="@string\/admob_app_id"\s*\/>/,
  'Android manifest must reference the verified sample app ID.');
console.log('AdMob QA validation passed: official sample app ID, adaptive banner, interstitial and rewarded IDs; test mode enabled.');
