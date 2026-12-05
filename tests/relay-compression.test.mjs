import test from 'node:test';
import assert from 'node:assert/strict';
import { compressRelayPayload, decompressRelayPayload } from '../.build/packages/relay/src/index.js';

test('Lot 10: Relay gzip helper compresses large repetitive payloads with gzip:1: prefix and preserves plain JSON fallback', async () => {
  const sample = JSON.stringify({ entries: Array.from({ length: 40 }, (_, i) => ({ member: `Membre_${i % 5}`, amount: 5000, status: 'CONFIRMED' })) });
  const packed = await compressRelayPayload(sample);
  assert.ok(packed.startsWith('gzip:1:') && packed.length < sample.length);
  const unpacked = await decompressRelayPayload(packed);
  assert.equal(unpacked, sample);

  const legacyPlain = '{"short":true}';
  assert.equal(await compressRelayPayload(legacyPlain), legacyPlain);
  assert.equal(await decompressRelayPayload(legacyPlain), legacyPlain);
});
