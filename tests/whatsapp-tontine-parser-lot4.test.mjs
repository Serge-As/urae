import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWhatsAppTontineMessage, parseWhatsAppTontineBatch } from '../.build/packages/imports/src/index.js';

test('Lot 4: parses typical Cameroonian WhatsApp rotating tontine session with withdrawal fees and beneficiary', () => {
  const msg = `Séance 01/11/2026 - Tontine Solidarité
1. Maman Marie : 5100 ✅
2. Papa Paul : 5 000 ✅
3. Tata Jeanne : 5000+100
4. Jean-Claude : impayé
5. Brigitte : 5000 retard
Total caisse : 20 000 FCFA
Bénéficiaire : Maman Marie - 20 000 F`;

  const res = parseWhatsAppTontineMessage(msg, { defaultRubricName: 'Tontine Femmes' });
  assert.equal(res.sessionDate, '01/11/2026');
  assert.equal(res.modalBaseAmount, 5000);
  assert.equal(res.detectedFeeUnit, 100);
  assert.equal(res.entries.length, 5);
  assert.equal(res.entries[0].baseAmount, 5000);
  assert.equal(res.entries[0].feeAmount, 100);
  assert.equal(res.entries[0].ambiguous, true);
  assert.equal(res.entries[2].baseAmount, 5000);
  assert.equal(res.entries[2].feeAmount, 100);
  assert.equal(res.entries[3].status, 'UNPAID');
  assert.equal(res.entries[3].totalAmount, 0);
  assert.equal(res.entries[4].status, 'LATE');
  assert.equal(res.beneficiaries.length, 1);
  assert.equal(res.beneficiaries[0].memberName, 'Maman Marie');
  assert.equal(res.beneficiaries[0].status, 'SERVED');
  assert.equal(res.needsHumanConfirmation, true);
});

test('Lot 4: batch parser splits multi-session history, flags missing beneficiaries and upcoming turns', () => {
  const batchText = `Séance 10/10/2026
1. Alice : 10 000
2. Bob : 10 000
Bénéficiaire : Alice
---
Séance 17/10/2026
1. Alice : 10 000
2. Bob : 10k
Prochain bénéficiaire : Bob`;

  const batch = parseWhatsAppTontineBatch(batchText);
  assert.equal(batch.sessions.length, 2);
  assert.equal(batch.members.length, 2);
  assert.equal(batch.totalCollected, 40000);
  assert.equal(batch.beneficiaries.length, 2);
  assert.equal(batch.beneficiaries[0].status, 'SERVED');
  assert.equal(batch.beneficiaries[1].status, 'UPCOMING');
  assert.equal(batch.beneficiaries[1].canonicalMemberKey, 'bob');
});
