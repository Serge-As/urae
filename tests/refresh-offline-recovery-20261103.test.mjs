import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ConnectedApplication } from '../.build/packages/application/src/index.js';

function withMockedAppEnv(fn) {
  const prevFetch = globalThis.fetch;
  const prevIndexedDb = globalThis.indexedDB;
  const store = new Map();
  const storageMap = new Map();
  const prevLocalStorage = globalThis.localStorage;
  globalThis.indexedDB = {};
  globalThis.localStorage = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
    removeItem: k => { storageMap.delete(k); }
  };
  const createApp = () => {
    const app = new ConnectedApplication({ baseUrl: 'https://eco.test', actorId: 'user_lot2', tenantId: 'tenant_lot2', displayName: 'Gestionnaire Lot2' });
    app.readSnapshots.get = async id => store.get(id);
    app.readSnapshots.save = async row => {
      const value = { ...structuredClone(row), updatedAt: new Date().toISOString() };
      store.set(row.id, value);
      return value;
    };
    app.readSnapshots.listForActorTenant = async (actorId, tenantId) =>
      [...store.values()].filter(x => x.actorId === actorId && x.tenantId === tenantId);
    app.outboxStorage.load = async () => [];
    app.outboxStorage.save = async () => {};
    return { app, store, storageMap };
  };
  return Promise.resolve()
    .then(() => fn(createApp()))
    .finally(() => {
      globalThis.fetch = prevFetch;
      if (prevIndexedDb === undefined) delete globalThis.indexedDB;
      else globalThis.indexedDB = prevIndexedDb;
      if (prevLocalStorage === undefined) delete globalThis.localStorage;
      else globalThis.localStorage = prevLocalStorage;
    });
}

test('Lot 2A: per-call snapshotOnly isolates cached reads without blocking concurrent server reads (1000 vs 3000)', async () => {
  await withMockedAppEnv(async ({ app, store }) => {
    const cachedGroups = [{ id: 'grp_1', tenantId: 'tenant_lot2', name: 'Tontine Solidaire', kind: 'tontine', governanceModel: 'founder_managed', status: 'active', createdBy: 'user_lot2', createdAt: '2026-10-01T00:00:00.000Z' }];
    const serverGroups = [{ id: 'grp_1', tenantId: 'tenant_lot2', name: 'Tontine Solidaire Serveur', kind: 'tontine', governanceModel: 'founder_managed', status: 'active', createdBy: 'user_lot2', createdAt: '2026-10-01T00:00:00.000Z' }];
    const key = JSON.stringify(['user_lot2', 'tenant_lot2', 'ACCOUNT', '/api/v1/groups']);
    store.set(key, { id: key, actorId: 'user_lot2', tenantId: 'tenant_lot2', path: '/api/v1/groups', body: cachedGroups, source: 'SERVER', updatedAt: '2026-10-01T00:00:00.000Z' });
    app.localAuth.current = async () => undefined;

    let fetchedCalls = 0;
    globalThis.fetch = async (url) => {
      fetchedCalls++;
      await new Promise(r => setTimeout(r, 25));
      if (String(url).endsWith('/api/v1/groups')) {
        return new Response(JSON.stringify(serverGroups), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (String(url).endsWith('/api/v1/auth/session')) {
        return new Response(JSON.stringify({ authenticated: true, account: { id: 'user_lot2', tenantId: 'tenant_lot2', username: 'lot2', displayName: 'Gestionnaire Lot2', locale: 'fr' } }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
    };

    const [snap, live, session] = await Promise.all([
      app.listGroups({ snapshotOnly: true }),
      app.listGroups(),
      app.resolveAuthStatus({ requireServer: true })
    ]);
    assert.equal(snap[0].name, 'Tontine Solidaire');
    assert.equal(live[0].name, 'Tontine Solidaire Serveur');
    assert.equal(session.authenticated, true);
    assert.ok(fetchedCalls >= 2);
    const traceKinds = app.getRecoveryTrace().map(x => x.kind);
    assert.ok(traceKinds.includes('SNAPSHOT_READ'));
    assert.ok(traceKinds.includes('SERVER_READ'));
  });
});

test('Lot 2B: LOCAL_WORKSPACE preserves active group and pending 4000 outbox item across offline reload even if groups list snapshot is missing', async () => {
  await withMockedAppEnv(async ({ app, storageMap }) => {
    const localAccount = {
      id: 'local_lot2',
      tenantId: 'tenant_local_lot2',
      username: 'fondatrice_4000',
      displayName: 'Fondatrice 4000',
      locale: 'fr',
      registrationState: 'LOCAL_PENDING_REGISTRATION'
    };
    app.localAuth.current = async () => localAccount;
    app.selectGroup('grp_offline_4000');
    assert.equal(storageMap.get('tontine.activeGroupId:user_lot2') ?? storageMap.get('tontine.activeGroupId'), 'grp_offline_4000');

    // Simulate reload with fresh ConnectedApplication while activeGroupId & members/outbox exist.
    const reloaded = new ConnectedApplication({ baseUrl: 'https://eco.test', actorId: 'local_lot2', tenantId: 'tenant_local_lot2', displayName: 'Fondatrice 4000' });
    reloaded.localAuth.current = async () => localAccount;
    const snapMap = new Map();
    const membersKey = JSON.stringify(['local_lot2', 'tenant_local_lot2', 'grp_offline_4000', '/api/v1/groups/grp_offline_4000/members']);
    snapMap.set(membersKey, { id: membersKey, actorId: 'local_lot2', tenantId: 'tenant_local_lot2', path: '/api/v1/groups/grp_offline_4000/members', body: [{ id: 'mem_1', displayName: 'Mireille', status: 'active', roles: ['member'], userId: 'local_lot2' }], updatedAt: new Date().toISOString() });
    reloaded.readSnapshots.get = async id => snapMap.get(id);
    reloaded.readSnapshots.save = async row => { const v = { ...structuredClone(row), updatedAt: new Date().toISOString() }; snapMap.set(row.id, v); return v; };
    reloaded.readSnapshots.listForActorTenant = async () => [];
    reloaded.outboxStorage.load = async () => [{
      id: 'op_4000',
      idempotencyKey: 'key_4000',
      tenantId: 'tenant_local_lot2',
      actorId: 'local_lot2',
      type: 'FINANCIAL_CELL_CORRECTION_PROPOSAL_V2',
      payload: { groupId: 'grp_offline_4000', meetingId: 'mtg_1', membershipId: 'mem_1', rubricId: 'rub_1', targetAmount: 4000 },
      status: 'PENDING',
      attempts: 0,
      createdAt: new Date().toISOString()
    }];
    storageMap.set('tontine.activeGroupId:local_lot2', 'grp_offline_4000');
    storageMap.delete('tontine.activeGroupId');

    const restoredSession = await reloaded.restoreCachedSession();
    assert.equal(restoredSession?.authenticated, true);
    const boot = await reloaded.bootstrap({ session: restoredSession, snapshotOnly: true });
    assert.equal(reloaded.activeGroup(), 'grp_offline_4000');
    assert.ok(boot.groups.some(g => g.id === 'grp_offline_4000'));
    assert.equal(boot.restoredOutbox, 1);
    assert.ok(reloaded.getRecoveryTrace().some(x => x.kind === 'ACTIVE_GROUP_RECOVERED'));
  });
});

test('Lot 2A: accessible financial dialog, CLAIM_CLIENTS SW contract, and coalesced recovery are wired in main.js and sw.js', () => {
  const main = fs.readFileSync('apps/web/src/main.js', 'utf8');
  const sw = fs.readFileSync('apps/web/sw.js', 'utf8');
  const confirm = fs.readFileSync('apps/web/src/accessible-confirm.js', 'utf8');
  assert.match(confirm, /export function reviewFinancialInput/);
  assert.match(main, /reviewFinancialInput/);
  assert.match(main, /scheduleConnectivityRecovery/);
  assert.match(main, /CLAIM_CLIENTS/);
  assert.match(sw, /CLAIM_CLIENTS/);
  assert.match(sw, /\/src\/accessible-confirm\.js/);
  assert.doesNotMatch(main, /restoringSnapshots/);
});
