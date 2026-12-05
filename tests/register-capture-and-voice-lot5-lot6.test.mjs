import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { computeBlurScore, computeDHash, dHashDistance } from '../apps/web/src/onboarding-media-store.js';
import { parseOnboardingVoiceCommand, readBackOnboardingAmount } from '../.build/packages/voice-commands/src/index.js';

test('Lot 5: Laplacian blur detector separates flat blurry buffer from sharp text edge buffer and dHash detects near-duplicates', () => {
  const w = 16, h = 16;
  const flat = new Float32Array(w * h).fill(128);
  assert.equal(computeBlurScore(flat, w, h), 0);

  const sharp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) sharp[y * w + x] = (x + y) % 2 === 0 ? 255 : 0;
  }
  assert.ok(computeBlurScore(sharp, w, h) > 1000);

  const gridA = new Float32Array(72);
  const gridB = new Float32Array(72);
  for (let i = 0; i < 72; i++) {
    gridA[i] = i * 3;
    gridB[i] = i * 3 + (i % 5 === 0 ? 1 : 0);
  }
  const hA = computeDHash(gridA);
  const hB = computeDHash(gridB);
  assert.equal(hA.length, 16);
  assert.ok(dHashDistance(hA, hB) <= 6);
});

test('Lot 5: manifest.webmanifest and sw.js declare share_target POST /share-intake and register-capture reuses createLocalOCRSession', async () => {
  const manifest = JSON.parse(await readFile('apps/web/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.share_target?.action, '/share-intake');
  assert.equal(manifest.share_target?.method, 'POST');
  assert.equal(manifest.share_target?.enctype, 'multipart/form-data');

  const sw = await readFile('apps/web/sw.js', 'utf8');
  assert.match(sw, /\/share-intake/);
  assert.match(sw, /Response\.redirect\('\/\?ecoShareIntake=1', 303\)/);

  const regUi = await readFile('apps/web/src/register-capture-ui.js', 'utf8');
  assert.match(regUi, /createLocalOCRSession/);
  assert.match(regUi, /eco-onboarding-media-v1|onboarding-media-store/);
});

test('Lot 6: vosk-local enables autoGainControl and optional grammar; small voice numbers 1..50 warn without auto-multiplying', async () => {
  const vosk = await readFile('apps/web/src/vosk-local.ts', 'utf8');
  assert.match(vosk, /autoGainControl:true/);
  assert.match(vosk, /options:\{grammar\?:string\[\]\}/);
  assert.match(vosk, /new model\.KaldiRecognizer\(audio\.sampleRate,grammar\)/);

  const five = readBackOnboardingAmount(5);
  assert.equal(five.confirmedAmount, 5);
  assert.equal(five.smallNumberWarning, true);
  assert.match(five.spokenText, /5 mille|5\s*000/);

  const cmd = parseOnboardingVoiceCommand('Cotisation Maman Marie 5');
  assert.equal(cmd.action, 'RECORD_PAYMENT');
  assert.equal(cmd.memberName, 'Maman Marie');
  assert.equal(cmd.amount, 5, 'must NEVER auto-multiply 5 into 5000');
  assert.equal(cmd.readBack?.smallNumberWarning, true);

  const grp = parseOnboardingVoiceCommand('Le groupe s’appelle Étoile du Matin');
  assert.equal(grp.action, 'SET_GROUP_NAME');
  assert.equal(grp.groupName, 'Étoile du Matin');
});
