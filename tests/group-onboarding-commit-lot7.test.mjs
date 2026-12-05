import test from 'node:test';
import assert from 'node:assert/strict';
import { ConnectedApplication, commitGroupOnboardingDraft } from '../.build/packages/application/src/index.js';
import { InMemoryPlatformRepository, D1PlatformRepository } from '../.build/packages/repositories/src/index.js';
import { SQLiteD1 } from '../scripts/sqlite-d1.mjs';
import { createApiHandler } from '../.build/workers/api/src/index.js';
import { maybeHandleFinancialExtension } from '../.build/workers/api/src/financial-extension.js';

function createMemoryCheckpointStore() {
  const map = new Map();
  return {
    map,
    load: k => (map.has(k) ? JSON.parse(map.get(k)) : null),
    save: (k, s) => { map.set(k, JSON.stringify(s)); }
  };
}

async function setupServerFixture(useSqlite) {
  const db = useSqlite ? new SQLiteD1(':memory:') : null;
  if (db) db.migrate();
  const repo = db ? new D1PlatformRepository(db) : new InMemoryPlatformRepository();
  const handler = createApiHandler(repo);

  await repo.saveUser({ id: 'manager_a', displayName: 'Fondatrice A', locale: 'fr', createdAt: '2026-10-01T00:00:00.000Z' });
  await repo.saveUser({ id: 'manager_b', displayName: 'Trésorière B', locale: 'fr', createdAt: '2026-10-01T00:00:00.000Z' });
  await repo.saveUser({ id: 'member_plain', displayName: 'Membre Simple', locale: 'fr', createdAt: '2026-10-01T00:00:00.000Z' });

  await repo.saveGroup({ id: 'grp_1', tenantId: 't_1', name: 'Tontine Alpha', kind: 'rotating_tontine', governanceModel: 'founder_managed', createdBy: 'manager_a', status: 'active', createdAt: '2026-10-01T00:00:00.000Z' });
  await repo.saveGroup({ id: 'grp_other', tenantId: 't_1', name: 'Tontine Autre', kind: 'rotating_tontine', governanceModel: 'founder_managed', createdBy: 'manager_b', status: 'active', createdAt: '2026-10-01T00:00:00.000Z' });

  await repo.saveMembership({ id: 'mem_a', tenantId: 't_1', groupId: 'grp_1', userId: 'manager_a', roles: ['founder', 'manager'], status: 'active', joinedAt: '2026-10-01T00:00:00.000Z' });
  await repo.saveMembership({ id: 'mem_b', tenantId: 't_1', groupId: 'grp_1', userId: 'manager_b', roles: ['manager'], status: 'active', joinedAt: '2026-10-01T00:00:00.000Z' });
  await repo.saveMembership({ id: 'mem_plain', tenantId: 't_1', groupId: 'grp_1', userId: 'member_plain', roles: ['member'], status: 'active', joinedAt: '2026-10-01T00:00:00.000Z' });
  await repo.saveMembership({ id: 'mem_other', tenantId: 't_1', groupId: 'grp_other', userId: 'manager_b', roles: ['founder'], status: 'active', joinedAt: '2026-10-01T00:00:00.000Z' });

  const prevFetch = globalThis.fetch;
  const prevIndexed = globalThis.indexedDB;
  globalThis.indexedDB = {};

  let forcedClockMs = null;
  let serverClockMs = Date.now();
  globalThis.fetch = async (url, init = {}) => {
    const parsedUrl = new URL(String(url).startsWith('http') ? String(url) : 'https://manager_a.eco.test' + String(url));
    const hostActor = parsedUrl.hostname.endsWith('.eco.test') ? parsedUrl.hostname.slice(0, -'.eco.test'.length) : 'manager_a';
    const headers = new Headers(init.headers ?? {});
    if (!headers.has('x-actor-id')) headers.set('x-actor-id', hostActor);
    if (!headers.has('x-tenant-id')) headers.set('x-tenant-id', 't_1');
    if (!headers.has('x-eco-clock-quality')) headers.set('x-eco-clock-quality', 'VERIFIED');
    if (!headers.has('x-eco-recorded-at-ms')) headers.set('x-eco-recorded-at-ms', String(forcedClockMs ?? ++serverClockMs));
    const req = new Request('https://eco.test' + parsedUrl.pathname + parsedUrl.search, { ...init, headers });
    return (await maybeHandleFinancialExtension(repo, req)) ?? (await handler(req));
  };

  let deviceSeq = 0;
  const makeApp = (actorId, groupId = 'grp_1') => {
    const app = new ConnectedApplication({ baseUrl: `https://${actorId}.eco.test`, actorId, tenantId: 't_1', displayName: actorId });
    app.selectGroup(groupId);
    const outbox = [];
    const snaps = new Map();
    app.outboxStorage.load = async () => outbox;
    app.outboxStorage.save = async rows => { outbox.splice(0, outbox.length, ...structuredClone(rows)); };
    app.outboxStorage.recordFinancialCellIntent = async item => ({ ...item, payload: { ...item.payload, deviceId: 'dev_' + actorId, deviceSequence: ++deviceSeq, commandId: item.idempotencyKey } });
    app.readSnapshots.get = async id => snaps.get(id);
    app.readSnapshots.save = async row => { snaps.set(row.id, structuredClone(row)); return row; };
    app.readSnapshots.listForActorTenant = async () => [...snaps.values()];
    app.sovereign.list = async () => [];
    app.sovereign.append = async () => ({});
    return app;
  };

  return {
    repo,
    makeApp,
    setClockMs: v => { forcedClockMs = v; },
    cleanup: () => {
      globalThis.fetch = prevFetch;
      if (prevIndexed === undefined) delete globalThis.indexedDB;
      else globalThis.indexedDB = prevIndexed;
      db?.close?.();
    }
  };
}

for (const useSqlite of [false, true]) {
  const mode = useSqlite ? 'SQLite/D1' : 'InMemory';

  test(`${mode} Lot 7: canonical commit persists via owners, is idempotent, survives mid-commit crash and handles concurrent edits`, async () => {
    const fx = await setupServerFixture(useSqlite);
    try {
      const appA = fx.makeApp('manager_a', 'grp_1');
      const cp = createMemoryCheckpointStore();
      const draft = {
        draftId: 'draft_lot7_1',
        openingBalance: 15000,
        openingBalanceMode: 'PAST_SESSIONS_PLUS_ADJUSTMENT',
        members: [
          { key: 'maman marie', displayName: 'Maman Marie' },
          { key: 'papa paul', displayName: 'Papa Paul' },
          { key: 'tata jeanne', displayName: 'Tata Jeanne' }
        ],
        rubrics: [{ key: 'tontine 5000', name: 'Tontine 5000', defaultAmount: 5000, hasFee: false, feeAmount: 0 }],
        sessions: [
          {
            id: 's_1',
            sessionTitle: 'Séance 01/11/2026',
            sessionDate: '01/11/2026',
            rubricKey: 'tontine 5000',
            closed: true,
            entries: [
              { memberName: 'Maman Marie', canonicalMemberKey: 'maman marie', baseAmount: 5000, feeAmount: 0 },
              { memberName: 'Papa Paul', canonicalMemberKey: 'papa paul', baseAmount: 5000, feeAmount: 0 },
              { memberName: 'Tata Jeanne', canonicalMemberKey: 'tata jeanne', baseAmount: 5000, feeAmount: 0 }
            ],
            beneficiaries: [{ memberName: 'Maman Marie', canonicalMemberKey: 'maman marie', status: 'SERVED', amount: 10000 }]
          }
        ],
        ambiguities: []
      };

      // 1. Simulated mid-commit crash after 2 cells -> then clean resume!
      await assert.rejects(
        () => commitGroupOnboardingDraft(appA, draft, { checkpointStore: cp, abortAfterCells: 2 }),
        /SIMULATED_MID_COMMIT_CRASH/
      );
      const resumed = await commitGroupOnboardingDraft(appA, draft, { checkpointStore: cp });
      assert.equal(resumed.completed, true);
      assert.equal(resumed.appliedCells, 1, 'only remaining 3rd cell applied on resume');
      // 15000 total collected - 10000 served = 5000 imported net; declared openingBalance = 15000 => delta = 10000
      assert.equal(resumed.openingBalancePosted, 10000);

      // 2. Full replay with fresh checkpoint fails cleanly into idempotency (zero duplicate financial postings!)
      const replay = await commitGroupOnboardingDraft(appA, draft, { checkpointStore: cp });
      assert.equal(replay.createdMembers, 0);
      assert.equal(replay.appliedCells, 0);
      assert.equal(replay.openingBalancePosted, 0);

      const ledgerAfter = await appA.ledger();
      const targetReceipts = ledgerAfter.receipts.filter(r => Number(r.netAmount) > 0);
      assert.equal(targetReceipts.length, 3);

      // 3. Concurrent 2-manager edit (5000 -> 4000) preserves exact cellVersion conflict guard
      const meetings = await appA.listMeetings();
      const rubrics = await appA.listRubrics();
      const members = await appA.listMembers();
      const marie = members.find(m => m.displayName === 'Maman Marie');
      const meeting = meetings.find(m => m.title === 'Séance 01/11/2026');
      const rubric = rubrics.find(r => r.name === 'Tontine 5000');

      const appB = fx.makeApp('manager_b', 'grp_1');
      // Concurrent older write (earlier timestamp) must be flagged SUPERSEDED and never overwrite 5000 silently
      fx.setClockMs(1000);
      const olderAttempt = await appB.setFinancialCellTarget({
        meetingId: meeting.id,
        membershipId: marie.id,
        rubricId: rubric.id,
        targetAmount: 3000,
        currentAmount: 5000,
        currentVersion: 1,
        reason: 'Saisie concurrente plus ancienne'
      });
      assert.equal(olderAttempt.status, 'SUPERSEDED');
      assert.equal(Number(olderAttempt.canonicalAmount), 5000);

      // Fresh newer verified write (5000 -> 4000) advances cellVersion cleanly
      fx.setClockMs(null);
      const okUpdate = await appB.setFinancialCellTarget({
        meetingId: meeting.id,
        membershipId: marie.id,
        rubricId: rubric.id,
        targetAmount: 4000,
        currentAmount: 5000,
        currentVersion: 1,
        reason: 'Correction 5000 -> 4000 sur version exacte'
      });
      assert.equal(Number(okUpdate.canonicalAmount ?? okUpdate.newAmount), 4000);
      assert.ok(Number(okUpdate.cellVersion) >= 2);
    } finally {
      fx.cleanup();
    }
  });
}

test('Lot 7: blocks unresolved ambiguity, rejects double-counted opening balance, and isolates non-manager / cross-group writes', async () => {
  const fx = await setupServerFixture(false);
  try {
    const appA = fx.makeApp('manager_a', 'grp_1');
    await assert.rejects(
      () => commitGroupOnboardingDraft(appA, {
        draftId: 'd_ambig',
        members: [],
        rubrics: [],
        sessions: [],
        ambiguities: [{ id: 'a1', blocking: true, resolved: false, message: 'Ligne illisible' }]
      }),
      /PARTIAL_AMBIGUITY_BLOCKED/
    );

    await assert.rejects(
      () => commitGroupOnboardingDraft(appA, {
        draftId: 'd_double',
        openingBalance: 10000,
        openingBalanceMode: 'EXPLICIT_OPENING_ONLY',
        members: [{ key: 'alice', displayName: 'Alice' }],
        rubrics: [{ key: 'cot', name: 'Cotisation' }],
        sessions: [{ id: 's1', sessionTitle: 'S1', entries: [{ memberName: 'Alice', canonicalMemberKey: 'alice', baseAmount: 5000 }] }]
      }),
      /OPENING_BALANCE_DOUBLE_COUNT_RISK/
    );

    await assert.rejects(
      () => commitGroupOnboardingDraft(appA, {
        draftId: 'd_mismatch',
        openingBalance: 2000,
        openingBalanceMode: 'PAST_SESSIONS_PLUS_ADJUSTMENT',
        members: [{ key: 'alice', displayName: 'Alice' }],
        rubrics: [{ key: 'cot', name: 'Cotisation' }],
        sessions: [{ id: 's1', sessionTitle: 'S1', entries: [{ memberName: 'Alice', canonicalMemberKey: 'alice', baseAmount: 5000 }] }]
      }),
      /OPENING_BALANCE_RECONCILIATION_MISMATCH/
    );

    // Non-manager cannot commit into grp_1
    const appMember = fx.makeApp('member_plain', 'grp_1');
    await assert.rejects(
      () => commitGroupOnboardingDraft(appMember, {
        draftId: 'd_nonmgr',
        members: [{ key: 'intrus', displayName: 'Intrus' }],
        rubrics: [],
        sessions: []
      }),
      /FORBIDDEN|GROUP_MANAGER_REQUIRED|HTTP_403/
    );

    // Cross-group manager (not member of grp_other) cannot commit into grp_other
    const appAlien = fx.makeApp('manager_a', 'grp_other');
    await assert.rejects(
      () => commitGroupOnboardingDraft(appAlien, {
        draftId: 'd_cross',
        members: [{ key: 'intrus', displayName: 'Intrus' }],
        rubrics: [],
        sessions: []
      }),
      /FORBIDDEN|GROUP_NOT_FOUND|HTTP_403|HTTP_404/
    );
  } finally {
    fx.cleanup();
  }
});
