import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { ConnectedApplication } from '../.build/packages/application/src/index.js';

function makeSwHarness({ redirectHtml = false, throwCachesOnFetch = false } = {}) {
  const stores = new Map();
  const listeners = new Map();

  const open = async name => {
    if (throwCachesOnFetch) throw new Error('CACHE_STORAGE_LOCKED');
    if (!stores.has(name)) stores.set(name, new Map());
    const data = stores.get(name);
    return {
      match: async key => {
        const k = typeof key === 'string' ? key : key.url;
        return data.get(k) ?? data.get(new URL(k, 'https://eco.example').pathname);
      },
      put: async (key, value) => {
        const k = typeof key === 'string' ? key : key.url;
        data.set(k, value);
      }
    };
  };

  const fetchMock = async rawUrl => {
    const pathname = new URL(typeof rawUrl === 'string' ? rawUrl : rawUrl.url, 'https://eco.example').pathname;
    const diskPath = pathname === '/' ? path.resolve('.build/index.html') : path.resolve('.build', pathname.slice(1));
    const isJs = /\.m?js$/i.test(pathname);
    const isCss = /\.css$/i.test(pathname);
    const isPng = /\.png$/i.test(pathname);
    const contentType = isJs
      ? 'text/javascript; charset=utf-8'
      : isCss
        ? 'text/css; charset=utf-8'
        : isPng
          ? 'image/png'
          : 'text/html; charset=utf-8';
    const payload = await readFile(diskPath).catch(() => Buffer.from(`/* ${pathname} */`));
    const headers = new Headers({ 'content-type': contentType });
    if (redirectHtml && pathname === '/index.html') headers.set('location', '/');
    const res = new Response(payload, { status: 200, headers });
    if (redirectHtml && pathname === '/index.html') {
      Object.defineProperty(res, 'redirected', { value: true, configurable: true });
    }
    return res;
  };

  return {
    stores,
    listeners,
    open,
    run(swSource) {
      const ctx = {
        URL, Response, Headers, setTimeout, clearTimeout, AbortController,
        crypto: globalThis.crypto,
        caches: { open, keys: async () => [...stores.keys()], delete: async n => stores.delete(n) },
        fetch: fetchMock,
        self: null
      };
      ctx.self = {
        location: { origin: 'https://eco.example' },
        crypto: globalThis.crypto,
        addEventListener: (name, fn) => listeners.set(name, fn),
        skipWaiting: async () => {},
        clients: { claim: async () => {} }
      };
      runInNewContext(swSource, ctx);
    }
  };
}

test('sw.js strips redirected responses on install/navigate so /index.html 307 never causes ERR_FAILED, and bypasses /api & /health', async () => {
  const swSource = await readFile('.build/sw.js', 'utf8');
  const currentCache = swSource.match(/const CACHE = '([^']+)'/)?.[1];
  assert.ok(currentCache);

  const h = makeSwHarness({ redirectHtml: true });
  h.run(swSource);

  let installPromise;
  h.listeners.get('install')({ waitUntil: p => { installPromise = p; } });
  await installPromise;

  const cachedIndex = h.stores.get(currentCache)?.get('/index.html');
  assert.ok(cachedIndex, 'index.html cached');
  assert.equal(cachedIndex.redirected, false, 'cached /index.html must not carry redirected=true');
  assert.equal(cachedIndex.headers.get('location'), null);

  // Navigate request must receive a clean non-redirected 200 Response
  let navPromise = null;
  h.listeners.get('fetch')({
    request: { url: 'https://eco.example/', method: 'GET', mode: 'navigate' },
    respondWith: p => { navPromise = p; }
  });
  assert.ok(navPromise, 'navigate uses respondWith');
  const navResponse = await navPromise;
  assert.equal(navResponse.status, 200);
  assert.equal(navResponse.redirected, false);

  // /health and /fiscalibre/ must NOT call respondWith; /api/* fetches directly without caching
  for (const directUrl of [
    'https://eco.example/health',
    'https://eco.example/fiscalibre/'
  ]) {
    let called = false;
    h.listeners.get('fetch')({
      request: { url: directUrl, method: 'GET', mode: 'cors' },
      respondWith: () => { called = true; }
    });
    assert.equal(called, false, `${directUrl} should bypass Service Worker interception`);
  }
  let apiPromise = null;
  h.listeners.get('fetch')({
    request: { url: 'https://eco.example/api/v1/auth/session', method: 'GET', mode: 'cors' },
    respondWith: p => { apiPromise = p; }
  });
  assert.ok(apiPromise, '/api/ forwards directly via fetch');
  const apiResp = await apiPromise;
  assert.equal(apiResp.status, 200);

  // Subresource cache lookup throwing must never reject respondWith (ERR_FAILED guard)
  const hErr = makeSwHarness({ throwCachesOnFetch: true });
  hErr.run(swSource);
  let subPromise = null;
  hErr.listeners.get('fetch')({
    request: { url: 'https://eco.example/src/main.js?v=15245', method: 'GET', mode: 'cors' },
    respondWith: p => { subPromise = p; }
  });
  const subResp = await subPromise;
  assert.equal(subResp.status, 503);
});

test('resolveOfflineFinancialConfrontation clears CLOCK_REVIEW conflict even when sameAmount is true', async () => {
  const hadIndexedDb = 'indexedDB' in globalThis;
  const oldIndexedDb = globalThis.indexedDB;
  globalThis.indexedDB = {};
  try {
    const app = new ConnectedApplication({ actorId: 'synthetic-manager', tenantId: 'synthetic-tenant' });
    app.selectGroup('synthetic-group');
    app.outboxStorage.save = async () => {};
    app.outboxStorage.recordFinancialCellIntent = async (item, deviceId) => ({
      ...item,
      payload: { ...item.payload, deviceId, deviceSequence: 1, commandId: item.idempotencyKey }
    });
    app.sovereign.append = async () => {};
    app.outbox.restore([{
      id: 'clock_same',
      idempotencyKey: 'cell-target:clock-same',
      type: 'FINANCIAL_CELL_CORRECTION_PROPOSAL_V2',
      actorId: 'synthetic-manager',
      tenantId: 'synthetic-tenant',
      status: 'CONFLICT',
      attempts: 1,
      createdAt: '2026-10-13T10:00:00Z',
      updatedAt: '2026-10-13T10:00:01Z',
      lastResult: { status: 'CLOCK_REVIEW' },
      payload: {
        groupId: 'synthetic-group',
        meetingId: 's1',
        membershipId: 'm1',
        rubricId: 'r1',
        targetAmount: 5000,
        baselineValue: 3000,
        baselineVersion: 2,
        recordedOffline: true
      }
    }]);
    app.warmFinancialClock = async () => ({ clockAnchorId: 'anchor_1' });
    app.request = async (p) => {
      if (String(p).includes('financial-cells/snapshot')) {
        return {
          generatedAt: '2026-10-13T10:02:00Z',
          watermark: 'latest',
          cells: [{ meetingId: 's1', membershipId: 'm1', rubricId: 'r1', amount: 5000, cellVersion: 3, updatedAt: '2026-10-13T10:01:00Z' }]
        };
      }
      if (String(p).includes('/outbox/apply')) {
        return { accepted: true, stored: true, status: 'CONFIRMED', canonicalAmount: 5000, cellVersion: 4 };
      }
      return {};
    };

    const preview = await app.previewOfflineFinancialConfrontation();
    assert.equal(preview.rows.length, 1);
    assert.equal(preview.rows[0].sameAmount, true);

    await app.resolveOfflineFinancialConfrontation(preview, { applyIds: ['clock_same'], keepServerIds: [] });
    assert.equal(app.outbox.list().find(x => x.id === 'clock_same')?.status, 'CANCELLED');
    assert.equal(app.pendingFinancialCellTargets().some(x => x.status === 'CONFLICT'), false);
  } finally {
    if (hadIndexedDb) globalThis.indexedDB = oldIndexedDb;
    else delete globalThis.indexedDB;
  }
});

test('PWA manifest, index.html, and .build/public publish valid PNG icons for Android, PC, and iOS install', async () => {
  const manifest = JSON.parse(await readFile('apps/web/manifest.webmanifest', 'utf8'));
  const html = await readFile('apps/web/index.html', 'utf8');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  assert.ok(manifest.icons.some(i => i.sizes === '192x192' && i.type === 'image/png'));
  assert.ok(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.match(html, /rel="apple-touch-icon"[^>]+href="\/icons\/apple-touch-icon\.png"/);
  assert.match(html, /rel="icon"[^>]+href="\/icons\/icon-192\.png"/);

  for (const name of ['icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'apple-touch-icon.png']) {
    for (const dir of ['apps/web/icons', '.build/public/icons']) {
      const bytes = await readFile(path.join(dir, name));
      assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47], `${dir}/${name} must be a valid PNG`);
    }
  }
});
