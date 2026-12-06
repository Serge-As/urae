import test from 'node:test';
import assert from 'node:assert/strict';
import { SQLiteD1 } from '../scripts/sqlite-d1.mjs';
import worker from '../.build/workers/api/src/index.js';
import {
  BUREAU_MANAGER_ROLES,
  normalizeRoleCode,
  hasManagerRole
} from '../.build/packages/contracts/src/index.js';
import { MeetingLiveConsensusService } from '../.build/packages/meeting-live-consensus/src/index.js';

function createWorkerHarness() {
  const db = new SQLiteD1(':memory:');
  db.migrate();
  const env = { DB: db, AUTH_LIVE_SIGNING_SECRET: 'test-bureau-live-secret-2026' };
  const request = async (path, method = 'GET', body, cookie, extra = {}) => {
    const headers = {
      'content-type': 'application/json',
      origin: 'https://local.test',
      ...(cookie ? { cookie } : {}),
      ...extra
    };
    return worker.fetch(
      new Request('https://local.test' + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      }),
      env
    );
  };
  return { db, request };
}

async function registerUser(h, username, displayName) {
  const res = await h.request('/api/v1/auth/register', 'POST', {
    username,
    password: 'Synthetic-Bureau-Password-2026!',
    displayName
  });
  assert.equal(res.status, 200, await res.clone().text());
  const data = await res.json();
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return { account: data.account, cookie };
}

test('hasManagerRole & normalizeRoleCode recognize all Bureau roles and reject non-managers', () => {
  for (const role of BUREAU_MANAGER_ROLES) {
    assert.equal(hasManagerRole([role]), true, `Expected Bureau role ${role} to qualify`);
  }
  const aliases = [
    'Président',
    'Fondatrice',
    'Trésorier',
    'Secrétaire général',
    'Secrétaire générale',
    'Commissaire aux comptes',
    'Censeur',
    'Vice-président',
    'Bureau'
  ];
  for (const alias of aliases) {
    assert.equal(hasManagerRole([alias]), true, `Expected alias "${alias}" to qualify`);
  }
  assert.equal(normalizeRoleCode('Président'), 'president');
  assert.equal(normalizeRoleCode('Trésorier adjoint'), 'tresorier_adjoint');
  assert.equal(normalizeRoleCode('Commissaire aux comptes'), 'commissaire_aux_comptes');
  assert.equal(hasManagerRole(['member']), false);
  assert.equal(hasManagerRole(['guest', 'observer']), false);
  assert.equal(hasManagerRole([]), false);
});

test('5 simultaneous Bureau managers collaborate on cells, approvals, and reserves while regular member is blocked', async () => {
  const h = createWorkerHarness();
  try {
    const founder = await registerUser(h, 'bureau_founder', 'Fondatrice');
    const president = await registerUser(h, 'bureau_president', 'Président');
    const treasurer = await registerUser(h, 'bureau_treasurer', 'Trésorier');
    const secretary = await registerUser(h, 'bureau_secretary', 'Secrétaire');
    const auditor = await registerUser(h, 'bureau_auditor', 'Commissaire');
    const regularMember = await registerUser(h, 'regular_member', 'Membre Simple');

    const projRes = await h.request('/api/v1/group-projects', 'POST', {
      name: 'Tontine Bureau Collectif',
      memberCount: 6,
      sessions: 4,
      nominalContribution: 5000
    }, founder.cookie);
    assert.equal(projRes.status, 201, await projRes.clone().text());
    const proj = await projRes.json();

    const convertRes = await h.request(`/api/v1/group-projects/${proj.id}/convert`, 'POST', {}, founder.cookie);
    assert.equal(convertRes.status, 201, await convertRes.clone().text());
    const group = await convertRes.json();
    const gHeaders = { 'x-active-group-id': group.id };

    const addAndAssign = async (userObj, roles, opId) => {
      const addRes = await h.request(`/api/v1/groups/${group.id}/members`, 'POST', {
        userId: userObj.account.id,
        displayName: userObj.account.displayName,
        operationId: opId
      }, founder.cookie, gHeaders);
      assert.equal(addRes.status, 201, await addRes.clone().text());
      const membership = await addRes.json();

      const lifeRes = await h.request(`/api/v1/groups/${group.id}/members/${membership.id}/lifecycle`, 'PUT', {
        status: 'active',
        roles,
        reason: 'Installation Bureau',
        expectedRevision: 0
      }, founder.cookie, gHeaders);
      assert.equal(lifeRes.status, 200, await lifeRes.clone().text());
      return membership;
    };

    const mPresident = await addAndAssign(president, ['member', 'president'], 'op-pres');
    const mTreasurer = await addAndAssign(treasurer, ['member', 'treasurer'], 'op-tres');
    const mSecretary = await addAndAssign(secretary, ['member', 'secretary'], 'op-sec');
    const mAuditor = await addAndAssign(auditor, ['member', 'auditor', 'censor'], 'op-aud');
    const mRegular = await addAndAssign(regularMember, ['member'], 'op-mem');

    const rubRes = await h.request(`/api/v1/groups/${group.id}/rubrics`, 'POST', {
      name: 'Cotisation Principale',
      facets: {
        direction: 'INFLOW',
        obligation: 'MANDATORY',
        medium: 'CASH',
        refundability: 'NON_REFUNDABLE',
        replenishment: 'NONE',
        interestMode: 'NONE',
        eligibilityMode: 'ALL_ACTIVE'
      },
      source: 'GROUP_CUSTOM'
    }, president.cookie, gHeaders);
    assert.equal(rubRes.status, 201, await rubRes.clone().text());
    const rubric = await rubRes.json();

    const meetRes = await h.request(`/api/v1/groups/${group.id}/meetings`, 'POST', {
      title: 'Séance Bureau Collectif #1'
    }, secretary.cookie, gHeaders);
    assert.equal(meetRes.status, 201, await meetRes.clone().text());
    const meeting = await meetRes.json();

    // All 5 managers can access ledger, clock-anchor & live ticket; regular member gets 403
    for (const mgr of [founder, president, treasurer, secretary, auditor]) {
      const ledgerRes = await h.request(`/api/v1/groups/${group.id}/ledger`, 'GET', undefined, mgr.cookie, gHeaders);
      assert.equal(ledgerRes.status, 200, `Expected 200 on ledger for ${mgr.account.displayName}`);
      const clockRes = await h.request(`/api/v1/groups/${group.id}/financial-clock-anchor?deviceId=dev-1`, 'GET', undefined, mgr.cookie, gHeaders);
      assert.equal(clockRes.status, 200, `Expected 200 on clock-anchor for ${mgr.account.displayName}`);
      const ticketRes = await h.request(`/api/v1/groups/${group.id}/live/ticket`, 'GET', undefined, mgr.cookie, gHeaders);
      assert.equal(ticketRes.status, 200, `Expected 200 on live ticket for ${mgr.account.displayName}`);
    }

    assert.equal((await h.request(`/api/v1/groups/${group.id}/ledger`, 'GET', undefined, regularMember.cookie, gHeaders)).status, 403);
    assert.equal((await h.request(`/api/v1/groups/${group.id}/financial-clock-anchor?deviceId=dev-2`, 'GET', undefined, regularMember.cookie, gHeaders)).status, 403);
    assert.equal((await h.request(`/api/v1/groups/${group.id}/meetings/${meeting.id}/financial-cells`, 'POST', {
      membershipId: mRegular.id,
      rubricId: rubric.id,
      targetAmount: 5000
    }, regularMember.cookie, gHeaders)).status, 403);

    // Treasurer records 5000 on regularMember's cell
    const setRes = await h.request(`/api/v1/groups/${group.id}/meetings/${meeting.id}/financial-cells`, 'POST', {
      membershipId: mRegular.id,
      rubricId: rubric.id,
      targetAmount: 5000,
      expectedCurrentAmount: 0,
      expectedCellVersion: 0
    }, treasurer.cookie, gHeaders);
    assert.equal(setRes.status, 201, await setRes.clone().text());

    // Canonical cells snapshot shows activeManagerCount = 5 and reviewRequired = true for peers only
    const snapForTreasurer = await (await h.request(`/api/v1/groups/${group.id}/financial-cells/snapshot`, 'GET', undefined, treasurer.cookie, gHeaders)).json();
    const cellForTreasurer = snapForTreasurer.cells.find(c => c.membershipId === mRegular.id && c.rubricId === rubric.id);
    assert.ok(cellForTreasurer);
    assert.equal(cellForTreasurer.amount, 5000);
    assert.equal(cellForTreasurer.activeManagerCount, 5);
    assert.equal(cellForTreasurer.reviewRequired, false);

    for (const peer of [founder, president, secretary, auditor]) {
      const snap = await (await h.request(`/api/v1/groups/${group.id}/financial-cells/snapshot`, 'GET', undefined, peer.cookie, gHeaders)).json();
      const cell = snap.cells.find(c => c.membershipId === mRegular.id && c.rubricId === rubric.id);
      assert.equal(cell.reviewRequired, true, `Expected reviewRequired for ${peer.account.displayName}`);
      assert.equal(cell.activeManagerCount, 5);
    }

    const cellVersion = cellForTreasurer.cellVersion;

    // President and Secretary independently APPROVE
    for (const approver of [president, secretary]) {
      const revRes = await h.request(`/api/v1/groups/${group.id}/meetings/${meeting.id}/financial-cells/review`, 'POST', {
        membershipId: mRegular.id,
        rubricId: rubric.id,
        decision: 'APPROVE',
        amount: 5000,
        cellVersion
      }, approver.cookie, gHeaders);
      assert.equal(revRes.status, 200, await revRes.clone().text());
    }

    // Approvals recorded without clearing Auditor's or Founder's pending review
    const snapForAuditorBefore = await (await h.request(`/api/v1/groups/${group.id}/financial-cells/snapshot`, 'GET', undefined, auditor.cookie, gHeaders)).json();
    const cellBefore = snapForAuditorBefore.cells.find(c => c.membershipId === mRegular.id && c.rubricId === rubric.id);
    assert.deepEqual(new Set(cellBefore.approvedBy), new Set([president.account.id, secretary.account.id]));
    assert.equal(cellBefore.reviewRequired, true);
    assert.equal(cellBefore.amount, 5000);

    // Auditor raises a RESERVE dispute
    const resRes = await h.request(`/api/v1/groups/${group.id}/meetings/${meeting.id}/financial-cells/review`, 'POST', {
      membershipId: mRegular.id,
      rubricId: rubric.id,
      decision: 'RESERVE',
      reason: 'Justificatif manquant',
      amount: 5000,
      cellVersion
    }, auditor.cookie, gHeaders);
    assert.equal(resRes.status, 200, await resRes.clone().text());

    // All managers see the dispute attribution, canonical ledger amount remains untouched (5000)
    const snapAfter = await (await h.request(`/api/v1/groups/${group.id}/financial-cells/snapshot`, 'GET', undefined, president.cookie, gHeaders)).json();
    const cellAfter = snapAfter.cells.find(c => c.membershipId === mRegular.id && c.rubricId === rubric.id);
    assert.equal(cellAfter.hasOpenDispute, true);
    assert.deepEqual(cellAfter.disputedBy, [auditor.account.id]);
    assert.deepEqual(cellAfter.disputeReasons, [{ actorId: auditor.account.id, reason: 'Justificatif manquant' }]);
    assert.equal(cellAfter.amount, 5000);

    const ledgerAfter = await (await h.request(`/api/v1/groups/${group.id}/ledger`, 'GET', undefined, founder.cookie, gHeaders)).json();
    assert.equal(ledgerAfter.summary.cashBalance, 5000);
  } finally {
    h.db.close();
  }
});

test('MeetingLiveConsensusService supports 5 Bureau roles with zero ledger mutation and idempotent replay', async () => {
  const records = new Map();
  const cases = new Map();
  const audit = [];
  const groupId = 'g-bureau';
  const tenantId = 't-bureau';
  const memberId = 'm-target';
  const bureauUsers = [
    { id: 'u-pres', roles: ['president'] },
    { id: 'u-tres', roles: ['treasurer'] },
    { id: 'u-sec', roles: ['secretary'] },
    { id: 'u-aud', roles: ['auditor'] },
    { id: 'u-cen', roles: ['censor'] }
  ];
  const memberships = [
    ...bureauUsers.map((u, i) => ({ id: 'm-' + i, userId: u.id, groupId, tenantId, status: 'active', roles: u.roles })),
    { id: memberId, userId: 'u-plain', groupId, tenantId, status: 'active', roles: ['member'] }
  ];
  let currentActor = 'u-pres';
  const svc = new MeetingLiveConsensusService(
    {
      getGroup: async () => ({ id: groupId, tenantId, createdBy: 'u-founder' }),
      listMemberships: async () => memberships,
      getWorkspaceRecord: async (_t, id) => records.get(id),
      saveWorkspaceRecord: async r => { records.set(r.id, structuredClone(r)); },
      saveAudit: async r => audit.push(r),
      listCases: async () => [...cases.values()],
      saveCase: async c => { cases.set(c.id, structuredClone(c)); },
      getLedgerEntry: async () => { throw Error('REVIEW_MUST_NOT_ACCESS_LEDGER'); },
      commitFinancialCorrection: async () => { throw Error('REVIEW_MUST_NOT_MUTATE_LEDGER'); }
    },
    {
      context: {
        get: () => ({
          tenantId,
          actorId: currentActor,
          requestId: 'req-' + currentActor,
          groupRoles: bureauUsers.find(u => u.id === currentActor)?.roles ?? []
        })
      },
      audit: { append: row => ({ ...row, id: 'aud-' + audit.length, at: new Date().toISOString() }) }
    }
  );

  for (const user of bureauUsers.slice(0, 4)) {
    currentActor = user.id;
    const out = await svc.reviewCanonicalCell({
      groupId,
      meetingId: 'meet-1',
      membershipId: memberId,
      rubricId: 'rub-1',
      cellVersion: 1,
      amount: 3000,
      decision: 'APPROVE'
    });
    assert.equal(out.review.data.decision, 'APPROVE');
  }

  currentActor = 'u-cen';
  const res1 = await svc.reviewCanonicalCell({
    groupId,
    meetingId: 'meet-1',
    membershipId: memberId,
    rubricId: 'rub-1',
    cellVersion: 1,
    amount: 3000,
    decision: 'RESERVE',
    reason: 'Contestation du censeur'
  });
  const res2 = await svc.reviewCanonicalCell({
    groupId,
    meetingId: 'meet-1',
    membershipId: memberId,
    rubricId: 'rub-1',
    cellVersion: 1,
    amount: 3000,
    decision: 'RESERVE',
    reason: 'Contestation du censeur'
  });
  assert.equal(res1.record.state, 'RESERVE_OPEN');
  assert.equal(res1.review.id, res2.review.id);
  assert.equal(cases.size, 1);

  currentActor = 'u-plain';
  await assert.rejects(() => svc.reviewCanonicalCell({
    groupId,
    meetingId: 'meet-1',
    membershipId: memberId,
    rubricId: 'rub-1',
    cellVersion: 1,
    amount: 3000,
    decision: 'APPROVE'
  }), /MANAGER_REQUIRED/);
});
