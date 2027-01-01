import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';

function buildCacheHarness({ initialStores = new Map(), quotaThresholdPuts = Infinity, failAfterFetches = Infinity, corruptPath = null }) {
  const stores = new Map();
  for (const [k, v] of initialStores.entries()) stores.set(k, new Map(v));
  const deletedCaches = [];
  const fetchedPaths = [];
  let putCount = 0;

  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const data = stores.get(name);
    return {
      match: async key => data.get(typeof key === 'string' ? key : key.url),
      put: async (key, value) => {
        const k = typeof key === 'string' ? key : key.url;
        if (++putCount > quotaThresholdPuts) {
          quotaThresholdPuts = Infinity;
          const err = new Error('Quota exceeded');
          err.name = 'QuotaExceededError';
          throw err;
        }
        data.set(k, value);
      }
    };
  };

  return {
    stores,
    deletedCaches,
    fetchedPaths,
    caches: {
      open,
      keys: async () => [...stores.keys()],
      delete: async name => { deletedCaches.push(name); return stores.delete(name); }
    },
    fetch: async rawPath => {
      fetchedPaths.push(rawPath);
      if (fetchedPaths.length > failAfterFetches) throw new Error('TRANSIENT_2G_DROP');
      const pathname = new URL(rawPath, 'https://eco.example').pathname;
      const diskPath = pathname === '/' ? path.resolve('.build/index.html') : path.resolve('.build', pathname.slice(1));
      const isJs = /\.m?js$/i.test(pathname);
      const isCss = /\.css$/i.test(pathname);
      const contentType = isJs ? 'text/javascript; charset=utf-8' : isCss ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8';
      let payload;
      if (corruptPath && pathname.includes(corruptPath)) payload = '// CORRUPTED BYTES';
      else payload = await readFile(diskPath).catch(() => `/* ${rawPath} */`);
      return new Response(payload, { status: 200, headers: { 'content-type': contentType } });
    }
  };
}

const swEnv = h => ({
  URL, Response, Headers, setTimeout, clearTimeout, AbortController,
  crypto: globalThis.crypto,
  caches: h.caches,
  fetch: h.fetch,
  self: null
});

const runSw = (swSource, h) => {
  const listeners = new Map();
  const ctx = swEnv(h);
  ctx.self = {
    location: { origin: 'https://eco.example' },
    crypto: globalThis.crypto,
    addEventListener: (name, fn) => listeners.set(name, fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} }
  };
  runInNewContext(swSource, ctx);
  return listeners;
};

test('resumable SW install skips already-verified assets after transient interruption while deleting candidate on integrity mismatch', async () => {
  const swSource = await readFile('.build/sw.js', 'utf8');
  const currentCache = swSource.match(/const CACHE = '([^']+)'/)?.[1];
  assert.ok(currentCache);

  const h1 = buildCacheHarness({ failAfterFetches: 8 });
  const listeners1 = runSw(swSource, h1);
  let install1;
  listeners1.get('install')({ waitUntil: p => { install1 = p; } });
  await assert.rejects(install1, /TRANSIENT_2G_DROP/);
  assert.equal(h1.stores.has(currentCache), true, 'partial verified assets stay for resume');
  assert.equal(h1.stores.get(currentCache).has('/__eco_release_ready__'), false, 'incomplete cache must never mark RELEASE_READY');

  assert.equal(h1.fetchedPaths.filter(p=>p==='/'||p==='/index.html').length,1,'one download for identical home content');
  for(const p of ['/','/index.html'])assert.ok(h1.stores.get(currentCache).has(p),'both home aliases preserved');

  // Resume using the preserved candidate cache: first batch must not be re-fetched!
  const h2 = buildCacheHarness({ initialStores: h1.stores });
  const listeners2 = runSw(swSource, h2);
  let install2;
  listeners2.get('install')({ waitUntil: p => { install2 = p; } });
  await install2;
  assert.ok(h2.fetchedPaths.length > 0 && h2.fetchedPaths.length < h1.fetchedPaths.length + 170);
  assert.equal(h2.fetchedPaths.includes('/index.html'), false, 'already-verified asset skipped on resume');
  assert.equal(h2.stores.get(currentCache).has('/__eco_release_ready__'), true);

  // A corrupt second key must be repaired, not hidden by an intact root.
  const repair=buildCacheHarness({initialStores:h2.stores});
  repair.stores.get(currentCache).set('/index.html',new Response('wrong home bytes'));
  let installing;
  runSw(swSource,repair).get('install')({waitUntil:p=>{installing=p;}});
  await installing;
  assert.deepEqual(repair.fetchedPaths,['/']);
  assert.equal(await repair.stores.get(currentCache).get('/index.html').clone().text(),await readFile('.build/index.html','utf8'));

  // Fatal hash mismatch rolls back candidate completely
  const builtMain = await readFile('.build/src/main.js');
  const mainHash = createHash('sha256').update(builtMain).digest('hex');
  assert.match(swSource, new RegExp(mainHash));
  const h3 = buildCacheHarness({ corruptPath: '/src/main.js' });
  const listeners3 = runSw(swSource, h3);
  let install3;
  listeners3.get('install')({ waitUntil: p => { install3 = p; } });
  await assert.rejects(install3, /RELEASE_ASSET_INTEGRITY/);
  assert.equal(h3.stores.has(currentCache), false, 'fatal integrity failure must delete candidate cache');
});

test('QuotaExceededError prunes only obsolete eco-system caches and preserves protected predecessor, voice and foreign caches', async () => {
  const swSource = await readFile('apps/web/sw.js', 'utf8');
  const previousCache = swSource.match(/const PREVIOUS_CACHE = '([^']+)'/)?.[1];
  const installedCache = 'eco-system-v15211-field-recovery-20261005';
  const obsoleteEco = 'eco-system-v140-ancient-20260801';
  const voiceCache = 'eco-voice-fr022-v1';
  const foreignCache = 'other-app-data-v1';

  const initial = new Map([
    [previousCache, new Map([['/__eco_release_ready__', new Response('ok')]])],
    [installedCache, new Map([['/__eco_release_ready__', new Response('ok')]])],
    [obsoleteEco, new Map([['/old.js', new Response('old')]])],
    [voiceCache, new Map([['/vendor/voice/fr022.tar.gz', new Response('voice')]])],
    [foreignCache, new Map([['/k', new Response('v')]])]
  ]);
  const h = buildCacheHarness({ initialStores: initial, quotaThresholdPuts: 3 });
  const listeners = runSw(swSource, h);
  let install;
  listeners.get('install')({ waitUntil: p => { install = p; } });
  await install;
  assert.deepEqual(h.deletedCaches, [obsoleteEco]);
  assert.equal(h.stores.has(previousCache), true);
  assert.equal(h.stores.has(installedCache), true);
  assert.equal(h.stores.has(voiceCache), true);
  assert.equal(h.stores.has(foreignCache), true);
});

test('Mise à jour faible débit · réutiliser seulement les scripts et styles dont les octets correspondent', async()=>{
 const src=await readFile('.build/sw.js','utf8'),prev=src.match(/const PREVIOUS_CACHE = '([^']+)'/)?.[1];
 const h=buildCacheHarness({});let p;
 runSw(src,h).get('install')({waitUntil:value=>{p=value}});await p;
 const current=src.match(/const CACHE = '([^']+)'/)?.[1];
 const copy=new Map(h.stores.get(current));copy.set('/__eco_release_ready__',new Response(JSON.stringify({cache:prev})));
 const scripts=[...copy.keys()].filter(s=>s.includes('.js')&&!s.includes('manifest'));
 assert.ok(scripts.length>5);
 copy.set(scripts[1],new Response('corrupted',{headers:{'content-type':'text/javascript'}}));
 const upgrade=buildCacheHarness({initialStores:new Map([[prev,copy]])});
 runSw(src,upgrade).get('install')({waitUntil:value=>{p=value}});await p;
 assert.ok(upgrade.fetchedPaths.includes(scripts[1]));
 assert.ok(upgrade.fetchedPaths.includes('/'));
 assert.ok(scripts.filter(s=>!upgrade.fetchedPaths.includes(s)).length>10);
 assert.ok(upgrade.stores.get(current).has('/__eco_release_ready__'));
});
