import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMobileMoneySms } from '../.build/packages/imports/src/index.js';

test('Lot 10: client-only SMS parser pre-fills MTN MoMo and Orange Money Cameroon notifications without auto-submitting', () => {
  const mtn = parseMobileMoneySms('MTN MoMo: Vous avez recu 5000 FCFA de Maman Marie le 03/12/2026. Ref: MP261203.9981');
  assert.equal(mtn.matched, true);
  assert.equal(mtn.provider, 'MTN_MOMO');
  assert.equal(mtn.amount, 5000);
  assert.equal(mtn.currency, 'XAF');
  assert.equal(mtn.reference, 'MP261203.9981');
  assert.equal(mtn.realMoneyEnabled, false);
  assert.equal(mtn.autoSubmitted, false);

  const om = parseMobileMoneySms('Orange Money: Transfert de 10 000 FCFA de Papa Paul. ID transaction: OM1234567.');
  assert.equal(om.matched, true);
  assert.equal(om.provider, 'ORANGE_MONEY');
  assert.equal(om.amount, 10000);
  assert.equal(om.reference, 'OM1234567');
  assert.equal(om.autoSubmitted, false);

  const unrelated = parseMobileMoneySms('Bonjour, réunion demain à 14h.');
  assert.equal(unrelated.matched, false);
  assert.equal(unrelated.amount, undefined);
});
