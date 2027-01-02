// A new cache identity is mandatory, even for a patch-level app release.
const CACHE = 'eco-system-v15245-passages-20270102';
const PREVIOUS_CACHE = 'eco-system-v15245-comparaison-20270102';
const PRIOR_CAMPAIGN_CACHE = 'eco-system-v15245-campagnes-20270101';
const PRIOR_REGLEMENTS_CACHE = 'eco-system-v15245-reglements-20270101';
const PRIOR_GROUP_MOBILE_CACHE = 'eco-system-v15245-groupe-mobile-20261231';
const PRIOR_MENU_20261231_CACHE = 'eco-system-v15245-navigation-20261231';
const PRIOR_REPRISE_CACHE = 'eco-system-v15245-reprise-20261231';
const PRIOR_JALONS_CACHE = 'eco-system-v15245-jalons-20261230';
const PRIOR_MEETINGS_CACHE = 'eco-system-v15245-seances-inspecteur-20261205';
const PRIOR_FISCALIBRE_CACHE = 'eco-system-v15245-fiscalibre-host-20261102';
const PRIOR_COQUE_PREVIEW_CACHE = 'eco-system-v15245-canopee-rubriques-20261124-coque';
const PRIOR_RUBRIC_PREVIEW_CACHE = 'eco-system-v15245-canopee-rubriques-20261124';
const PRIOR_AUDIT_CACHE = 'eco-system-v15244-audit-cockpit-20261101';
const PRIOR_CANOPEE_CACHE = 'eco-system-v15242-canopee-reperes-20261026';
const PRIOR_PROGRAMME_CACHE = 'eco-system-v15241-programme-audit-20261025';
const PRIOR_DOCUMENT_CACHE = 'eco-system-v15240-document-recovery-20261025';
const PRIOR_COMMON_CACHE = 'eco-system-v15237-engine-rehearsal-20261024';
const PRIOR_REVIEW_CACHE = 'eco-system-v15235-review-recovery-20261023';
const PRIOR_PRODUCTIVE_CACHE = 'eco-system-v15234-productive-community-20261023';
const PRIOR_FINANCIAL_CACHE = 'eco-system-v15233-financial-explanations-20261022';
const PRIOR_TEMPORAL_PILOTS_CACHE = 'eco-system-v15232-temporal-commerce-pilots-20261022';
const PRIOR_BUSINESS_CACHE = 'eco-system-v15231-business-value-network-20261022';
const PRIOR_GROUPS_CACHE = 'eco-system-v15230-groups-governance-trust-20261022';
const PRIOR_CARE_CACHE = 'eco-system-v15229-eco-care-20261021';
const PRIOR_NOTIFICATION_CACHE = 'eco-system-v15228-notification-inbox-20261021';
const PRIOR_PERSONAL_COMMERCE_CACHE = 'eco-system-v15227-personal-commerce-20261020';
const PRIOR_COMMERCIAL_CACHE = 'eco-system-v15226-commercial-orders-20261020';
const PRIOR_ASSISTANT_CACHE = 'eco-system-v15225-assistant-tools-20261020';
const PRIOR_PERSONAL_COCKPIT_CACHE = 'eco-system-v15224-cockpit-continuity-20261020';
const PRIOR_RESOURCE_CACHE = 'eco-system-v15223-resource-proof-20261020';
const PRIOR_REHEARSAL_CACHE = 'eco-system-v15222-session-rehearsal-20261020';
const PRIOR_STABLE_NAVIGATION_CACHE = 'eco-system-v15221-navigation-stability-20261020';
const PRIOR_NAVIGATION_RELEASE_CACHE = 'eco-system-v15220-navigation-coherence-20261020';
const PRIOR_NAVIGATION_CACHE = 'eco-system-v15219-member-continuity-20261016';
const PRIOR_WORKSPACE_CACHE = 'eco-system-v15218-workspace-repair-20261015';
const PRIOR_COCKPIT_CACHE = 'eco-system-v15217-cockpit-continuity-20261015';
const PRIOR_REDESIGN_CACHE = 'eco-system-v15216-live-modes-refonte-20261013';
const PRIOR_CONVERGENCE_CACHE = 'eco-system-v15214-sovereign-convergence-20261008';
// Preserve the earlier coherent source line as well as the actual v15211 install.
const PRIOR_SOURCE_RECOVERY_CACHE = 'eco-system-v15213-live-repayment-ui-20261007';
const LEGACY_RECOVERY_CACHE = 'eco-system-v15210-offline-conflicts-loans-20261003';
// Public /health before this delivery still served v15211. Preserve that real
// installed predecessor as well as the prior source line and legacy recovery.
const INSTALLED_RECOVERY_CACHE = 'eco-system-v15211-field-recovery-20261005';
const RELEASE_READY = '/__eco_release_ready__';
const INSTALL_MANIFEST = '/__eco_install_manifest__';
const VOICE_CACHE = 'eco-voice-fr022-v1';
const PROTECTED_CACHES = new Set([
  CACHE, PREVIOUS_CACHE, PRIOR_CAMPAIGN_CACHE, PRIOR_REGLEMENTS_CACHE, PRIOR_GROUP_MOBILE_CACHE, PRIOR_MENU_20261231_CACHE, PRIOR_REPRISE_CACHE, PRIOR_JALONS_CACHE, PRIOR_MEETINGS_CACHE, PRIOR_FISCALIBRE_CACHE, PRIOR_COQUE_PREVIEW_CACHE, PRIOR_RUBRIC_PREVIEW_CACHE, PRIOR_AUDIT_CACHE,
  PRIOR_CANOPEE_CACHE, PRIOR_PROGRAMME_CACHE, PRIOR_DOCUMENT_CACHE, PRIOR_COMMON_CACHE, PRIOR_REVIEW_CACHE,
  PRIOR_PRODUCTIVE_CACHE, PRIOR_FINANCIAL_CACHE, PRIOR_TEMPORAL_PILOTS_CACHE, PRIOR_BUSINESS_CACHE,
  PRIOR_GROUPS_CACHE, PRIOR_CARE_CACHE, PRIOR_NOTIFICATION_CACHE, PRIOR_PERSONAL_COMMERCE_CACHE,
  PRIOR_COMMERCIAL_CACHE, PRIOR_ASSISTANT_CACHE, PRIOR_PERSONAL_COCKPIT_CACHE, PRIOR_RESOURCE_CACHE,
  PRIOR_REHEARSAL_CACHE, PRIOR_STABLE_NAVIGATION_CACHE, PRIOR_NAVIGATION_RELEASE_CACHE,
  PRIOR_NAVIGATION_CACHE, PRIOR_WORKSPACE_CACHE, PRIOR_COCKPIT_CACHE, PRIOR_REDESIGN_CACHE,
  PRIOR_CONVERGENCE_CACHE, PRIOR_SOURCE_RECOVERY_CACHE, LEGACY_RECOVERY_CACHE, INSTALLED_RECOVERY_CACHE,
  VOICE_CACHE
]);

// Authentication, navigation and canonical application owners must be complete
// before this worker may install. Optional business/community panels can fail
// independently without replacing an already-working release.
const ESSENTIAL_SHELL = [
  '/', '/index.html', '/styles.css?v=15245', '/canopee.css?v=15245', '/manifest.webmanifest',
  '/src/startup-guard.js?v=15245', '/src/nomodule-fallback.js?v=15245',
  '/src/ui-modes.js?v=15245', '/src/field-hardening.js?v=15245', '/src/main.js?v=15245', '/src/i18n.js', '/src/runtime-i18n.js',
  '/src/resilience-ui.js', '/src/accessible-confirm.js', '/src/cell-inspector-ui.js', '/src/mobile-keyboard-dock.js', '/src/group-home-ui.js', '/src/sessions-ui.js', '/src/meeting-cash.js', '/src/cell-priority.js',
  '/src/detail-ui.js', '/src/member-control-ui.js', '/src/loan-simulation-ui.js', '/src/business-studio-ui.js', '/src/core-economic-learning-ui.js',
  '/packages/application/src/index.js', '/packages/contracts/src/index.js',
  '/packages/domain/src/index.js', '/packages/offline/src/index.js',
  '/packages/platform-kernel/src/index.js', '/packages/relay/src/index.js',
  '/packages/repositories/src/index.js',
  '/src/sovereign-offline-ui.js',
  '/packages/offline-sovereign/src/index.js', '/packages/exercise/src/index.js',
  '/packages/relay/src/broadcast.js', '/packages/relay/src/qr-v10.js', '/packages/relay/src/local-room.js',
  '/packages/savings-yield/src/index.js', '/packages/recap-engine/src/index.js',
  '/packages/loan-simulator/src/index.js', '/packages/group-doctor/src/index.js', '/packages/eco-numpad/src/index.js',
  '/src/vendor/qr-scanner.min.js', '/src/vendor/qr-scanner-worker.min.js'
];

const OPTIONAL_SHELL = [
  '/src/voice-entry-bootstrap.js?v=15245', '/src/voice-entry-ui.js', '/src/expense-recap-ui.js',
  '/src/member-dossier-ui.js', '/src/documents-ui.js', '/src/contextual-group-ui.js',
  '/src/blueprint-executable-ui.js', '/src/community-blueprint-presets.js',
  '/src/financial-lab-ui.js', '/src/completion-ui.js', '/src/advanced-ui.js', '/src/eco-offer-ui.js', '/packages/market/src/eco-offer.js',
  '/src/offline-snapshot.js', '/src/launch-rubrics.js', '/src/launch-studio.js',
  '/src/identity-live-ui.js', '/src/community-shop-ui.js', '/src/misc-rubrics-ui.js',
  '/src/pairing-ui.js', '/src/personal-cockpit-ui.js', '/src/recap-ui.js',
  '/src/interest-community-ui.js', '/src/ad-manager-ui.js', '/src/tontine-manager-ui.js',
  '/src/savings-yield-ui.js', '/src/external-programs-ui.js', '/src/founder-control-ui.js',
  '/src/assistance-rulebook-ui.js',
  '/src/starter-kit-ui.js',
  '/src/group-learning-registry-ui.js',
  '/src/role-directory-talent-ui.js', '/src/geolocation.js',
  '/src/onboarding-media-store.js', '/src/register-capture-ui.js', '/src/voice-onboarding-ui.js', '/src/group-onboarding-intake.js',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-512-maskable.png', '/icons/apple-touch-icon.png',
  '/packages/rubrics/src/launch-config.js', '/packages/rubrics/src/index.js',
  '/packages/imports/src/index.js', '/packages/voice-commands/src/index.js',
  '/packages/completion/src/index.js', '/packages/completion/src/tontine-equity.js', '/packages/module-registry/src/index.js',
  '/packages/module-registry/src/service-capabilities.js'
];
// scripts/pwa-shell-closure.mjs fills this build-time list with all direct and
// transitive local imports; an incomplete dependency graph prevents the build.
// The source worker keeps its original declarations for review and audit.
const GENERATED_IMPORT_CLOSURE = [];
const GENERATED_ASSET_HASHES = {};
// The Worker serves the same document at / and /index.html. Avoid a second
// large download only when both compiled digests exist and are identical.
// Keep both cache keys and verify both again after an interrupted install.
const homeDigest=GENERATED_ASSET_HASHES['/'];
const sameHome=Boolean(self.crypto?.subtle && homeDigest && GENERATED_ASSET_HASHES['/index.html']===homeDigest);
const SHELL_ROUTES = [...ESSENTIAL_SHELL, ...OPTIONAL_SHELL, ...GENERATED_IMPORT_CLOSURE];
const APP_SHELL = sameHome ? SHELL_ROUTES.filter(path=>path!=='/index.html') : SHELL_ROUTES;
const SHELL_PATHS = new Set(SHELL_ROUTES.map(path=>new URL(path,self.location.origin).pathname));

const computeSha256Hex = async bytes => {
  if (!self.crypto?.subtle) return '';
  const digest = await self.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, '0')).join('');
};

const isQuotaExceededError = error =>
  Boolean(error && (error.name === 'QuotaExceededError' || /quota/i.test(String(error.message || error))));

const pruneObsoleteCachesForQuota = async () => {
  const names = await caches.keys();
  let deletedAny = false;
  for (const name of names) {
    // Only delete obsolete Eco caches never referenced as active, previous,
    // recovery predecessor, voice cache, or third-party app caches.
    if (name.startsWith('eco-system-') && !PROTECTED_CACHES.has(name)) {
      try { if (await caches.delete(name)) deletedAny = true; } catch (_) {}
    }
  }
  return deletedAny;
};

const stripRedirect = async (res, preBytes) => {
  if (!res || !res.redirected) return res;
  const body = preBytes !== undefined ? preBytes : await res.clone().arrayBuffer();
  const headers = typeof Headers === 'function' ? new Headers(res.headers) : undefined;
  if (headers) headers.delete('location');
  return new Response(body, {
    status: res.status || 200,
    statusText: res.statusText || 'OK',
    ...(headers ? { headers } : {})
  });
};

const safeCachePut = async (cache, key, response) => {
  try {
    await cache.put(key, response.clone());
  } catch (error) {
    if (!isQuotaExceededError(error)) throw error;
    await pruneObsoleteCachesForQuota();
    await cache.put(key, response);
  }
};

const fetchReleaseAsset = async path => {
  const abort=typeof AbortController==='function'?new AbortController():null;
  let timer;
  try{
  const download=(async()=>{
  const response=await fetch(path,{cache:'no-store',...(abort?{signal:abort.signal}:{})});
  if (!response || !response.ok) throw new Error('RELEASE_ASSET_MISSING:' + path);
  // A 200 HTML fallback must never be accepted as a JavaScript module.
  // Missing or wrong MIME types leave the previously-ready cache untouched.
  const assetPath=new URL(path,self.location.origin).pathname;
  const returnedType=(response.headers.get('content-type')||'').toLowerCase();
  const jsAsset=/\.m?js$/i.test(assetPath);
  if(jsAsset&&!/(?:javascript|ecmascript)/.test(returnedType))throw new Error('RELEASE_ASSET_MIME:'+path+':'+returnedType);
  if(/\.css$/i.test(assetPath)&&!returnedType.includes('text/css'))throw new Error('RELEASE_ASSET_MIME:'+path+':'+returnedType);
  if(jsAsset&&response.url&&new URL(response.url).pathname!==assetPath)throw new Error('RELEASE_ASSET_REDIRECT:'+path);
  // Consume a clone now so an incomplete/aborted body cannot masquerade as cached.
  const bytes=await response.clone().arrayBuffer(),expected=GENERATED_ASSET_HASHES[assetPath];
  const hash=await computeSha256Hex(bytes);
  if(expected&&hash&&hash!==expected)throw new Error('RELEASE_ASSET_INTEGRITY:'+path);
  const cleanResponse = await stripRedirect(response, bytes);
  return { response: cleanResponse, hash };
  })();
  // Bound the WHOLE body, not just response headers. A 2G download needs a
  // longer window; abandoning a candidate never touches the installed release.
  return await Promise.race([download,new Promise((_,reject)=>{timer=setTimeout(()=>{abort?.abort();reject(new Error('RELEASE_ASSET_TIMEOUT:'+path));},90000);})]);
  }finally{if(timer)clearTimeout(timer);}
};

const readInstallManifest = async cache => {
  try {
    const existing = await cache.match(INSTALL_MANIFEST);
    if (!existing) return {};
    const parsed = await existing.json();
    return parsed && parsed.cache === CACHE && parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {};
  } catch (_) {
    return {};
  }
};

const verifiedCachedAsset = async (cache, path, manifestEntries) => {
  try {
    const cached = await cache.match(path);
    if (!cached || cached.redirected) return false;
    const assetPath = new URL(path, self.location.origin).pathname;
    const expected = GENERATED_ASSET_HASHES[assetPath] || manifestEntries[path] || '';
    if (!expected) return true;
    const bytes = await cached.clone().arrayBuffer();
    const actual = await computeSha256Hex(bytes);
    return !actual || actual === expected;
  } catch (_) {
    return false;
  }
};

// Only immutable code and styles can transfer from a completed predecessor.
// Always compare the entire payload to the new release's independent digest.
const copyVerifiedCode=async(previous,path)=>{
  if(!previous)return null;
  try{
    const asset=new URL(path,self.location.origin).pathname;
    const expected=GENERATED_ASSET_HASHES[asset];
    if(!expected||!(/\.(?:js|css)$/i.test(asset)))return null;
    const cached=await previous.match(path);
    if(!cached?.ok||cached.redirected)return null;
    const mime=cached.headers.get('content-type')||'';
    if(!(/\.css$/i.test(asset)?/text\/css/i.test(mime):/(javascript|ecmascript)/i.test(mime)))return null;
    const actual=await computeSha256Hex(await cached.clone().arrayBuffer());
    return actual&&actual===expected?{response:cached,hash:actual}:null;
  }catch{return null;}
};

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // A fresh cache identity is essential: never partially overwrite the
    // cache currently controlling users on an unreliable 2G connection.
    const cache = await caches.open(CACHE);
    const manifestEntries = await readInstallManifest(cache);
    let previous=null;
    try{
      if((await caches.keys()).includes(PREVIOUS_CACHE)){
        const source=await caches.open(PREVIOUS_CACHE),ready=await source.match(RELEASE_READY);
        if(ready?.ok&&(await ready.json()).cache===PREVIOUS_CACHE)previous=source;
      }
    }catch{}
    try {
    // main.js statically imports several modules historically labelled optional.
    // A release is therefore coherent only after the whole declared shell is
    // fetched and stored. Download in bounded parallel batches for slow links,
    // skipping already-verified cached entries on resumed installs.
    const hasManifestHistory = Object.keys(manifestEntries).length > 0;
    for (let offset=0; offset<APP_SHELL.length; offset+=6) {
      const batch = APP_SHELL.slice(offset, offset + 6);
      const fetched=await Promise.all(batch.map(async path=>{
        try {
          if (hasManifestHistory && await verifiedCachedAsset(cache, path, manifestEntries) &&
              (!sameHome || path!=='/' || await verifiedCachedAsset(cache,'/index.html',manifestEntries))) return {status:'cached'};
          return {status:'fulfilled',value:[path, await copyVerifiedCode(previous,path) || await fetchReleaseAsset(path)]};
        } catch(reason) {
          return {status:'rejected',reason};
        }
      }));
      // Keep successful peers from a partially interrupted batch, never mix corrupt assets.
      const failures=fetched.filter(x=>x.status==='rejected');
      const fatal=failures.find(x=>/^RELEASE_ASSET_(?:INTEGRITY|MIME|REDIRECT|MISSING):/.test(String(x.reason?.message??x.reason)));
      if(fatal)throw fatal.reason;
      const toStore=fetched.filter(x=>x.status==='fulfilled'&&x.value).map(x=>x.value);
      const home=sameHome&&toStore.find(([path])=>path==='/');
      if(home){
        if(home[1].hash!==homeDigest)throw Error('RELEASE_ASSET_INTEGRITY:/');
        toStore.push(['/index.html',{hash:homeDigest,response:home[1].response.clone()}]);
      }
      if (toStore.length) {
        await Promise.all(toStore.map(([path, downloaded]) => safeCachePut(cache, path, downloaded.response)));
        for (const [path, downloaded] of toStore) {
          if (downloaded.hash) manifestEntries[path] = downloaded.hash;
          else if (!manifestEntries[path]) manifestEntries[path] = 'cached';
        }
        await safeCachePut(cache, INSTALL_MANIFEST, new Response(JSON.stringify({cache:CACHE,entries:manifestEntries}), {
          headers:{'content-type':'application/json; charset=utf-8'}
        }));
      }
      if(failures.length)throw failures[0].reason;
      // Progress has no account, group or financial data. It cannot approve activation.
      const done=offset+batch.length+(sameHome?1:0);
      if(self.clients?.matchAll&&(offset%24===0||done===SHELL_ROUTES.length)){
        try{
          const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
          for(const client of clients)client.postMessage({kind:'ECO_INSTALL_PROGRESS',cache:CACHE,done,total:SHELL_ROUTES.length});
        }catch{}
      }
    }
    // Written strictly last: activation is forbidden for a partial shell.
    try {
      await cache.put(RELEASE_READY, new Response(JSON.stringify({cache:CACHE,installedAt:new Date().toISOString(),assets:SHELL_ROUTES.length}), {
        headers:{'content-type':'application/json; charset=utf-8'}
      }));
    } catch (readyErr) {
      if (!isQuotaExceededError(readyErr)) throw readyErr;
      await pruneObsoleteCachesForQuota();
      await cache.put(RELEASE_READY, new Response(JSON.stringify({cache:CACHE,installedAt:new Date().toISOString(),assets:SHELL_ROUTES.length}), {
        headers:{'content-type':'application/json; charset=utf-8'}
      }));
    }
    // Activation follows the completed cache marker; the page controllerchange
    // handler must never reload an editing session or discard its Outbox.
    await self.skipWaiting();
    } catch (error) {
      // Fatal integrity/MIME/missing errors or zero progress roll back the
      // incomplete candidate completely. Transient timeouts/offline drops keep
      // verified cached files (without RELEASE_READY) so the next install resumes.
      const msg = String(error && error.message ? error.message : error);
      if (/^RELEASE_ASSET_(?:INTEGRITY|MIME|REDIRECT|MISSING):/.test(msg) || !Object.keys(manifestEntries).length) {
        await caches.delete(CACHE);
      }
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    if (!await cache.match(RELEASE_READY)) throw new Error('RELEASE_NOT_READY');
    try {
      for (const p of ['/index.html', '/']) {
        const existing = await cache.match(p);
        if (existing && existing.redirected) await safeCachePut(cache, p, await stripRedirect(existing));
      }
    } catch (_) {}
    await self.clients.claim();
    const names = await caches.keys();
    // Keep one known previous coherent release for operator rollback/recovery.
    // Never delete the immediately previous cache during the same activation.
    for (const name of names) {
      if (name.startsWith('eco-system-') && name !== CACHE && name !== PREVIOUS_CACHE && name !== PRIOR_CAMPAIGN_CACHE && name !== PRIOR_REGLEMENTS_CACHE && name !== PRIOR_GROUP_MOBILE_CACHE && name !== PRIOR_MENU_20261231_CACHE && name !== PRIOR_REPRISE_CACHE && name !== PRIOR_JALONS_CACHE && name !== PRIOR_FISCALIBRE_CACHE && name !== PRIOR_COQUE_PREVIEW_CACHE && name !== PRIOR_RUBRIC_PREVIEW_CACHE && name !== PRIOR_AUDIT_CACHE && name !== PRIOR_CANOPEE_CACHE && name !== PRIOR_PROGRAMME_CACHE && name !== PRIOR_DOCUMENT_CACHE && name !== PRIOR_COMMON_CACHE && name !== PRIOR_REVIEW_CACHE && name !== PRIOR_PRODUCTIVE_CACHE && name !== PRIOR_FINANCIAL_CACHE && name !== PRIOR_TEMPORAL_PILOTS_CACHE && name !== PRIOR_BUSINESS_CACHE && name !== PRIOR_GROUPS_CACHE && name !== PRIOR_CARE_CACHE && name !== PRIOR_NOTIFICATION_CACHE && name !== PRIOR_PERSONAL_COMMERCE_CACHE && name !== PRIOR_COMMERCIAL_CACHE && name !== PRIOR_ASSISTANT_CACHE && name !== PRIOR_PERSONAL_COCKPIT_CACHE && name !== PRIOR_RESOURCE_CACHE && name !== PRIOR_REHEARSAL_CACHE && name !== PRIOR_STABLE_NAVIGATION_CACHE && name !== PRIOR_NAVIGATION_RELEASE_CACHE && name !== PRIOR_NAVIGATION_CACHE && name !== PRIOR_WORKSPACE_CACHE && name !== PRIOR_REDESIGN_CACHE && name !== PRIOR_COCKPIT_CACHE && name !== LEGACY_RECOVERY_CACHE && name !== INSTALLED_RECOVERY_CACHE && name !== PRIOR_SOURCE_RECOVERY_CACHE && name !== PRIOR_CONVERGENCE_CACHE) {
        try { await caches.delete(name); } catch (_) {}
      }
    }
  })());
});

const cachedShell = async request => {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  // A versioned request must only match that exact version. Falling back from
  // main.js?v=15245 to an older /main.js was the source of mixed-release UI.
  if(url.search)return await cache.match(request);
  return await cache.match(url.pathname);
};

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/share-intake') {
    event.respondWith((async () => {
      try {
        const form = await event.request.formData();
        const title = String(form.get('title') || '');
        const text = String(form.get('text') || '');
        const sharedUrl = String(form.get('url') || '');
        const files = [];
        for (const entry of form.getAll('media')) {
          if (entry && typeof entry.arrayBuffer === 'function' && entry.size > 0 && entry.size <= 15 * 1024 * 1024) {
            const bytes = new Uint8Array(await entry.arrayBuffer());
            let bin = '';
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            files.push({ name: entry.name || 'capture', type: entry.type || 'application/octet-stream', base64: btoa(bin) });
          }
        }
        const cache = await caches.open('eco-share-intake-v1');
        await cache.put('/__eco_pending_share_intake__', new Response(JSON.stringify({ title, text, url: sharedUrl, files, receivedAt: new Date().toISOString() }), {
          headers: { 'content-type': 'application/json; charset=utf-8' }
        }));
      } catch (_) {}
      return Response.redirect('/?ecoShareIntake=1', 303);
    })());
    return;
  }
  if (event.request.method === 'GET' && url.origin === self.location.origin && url.pathname === '/__eco_pending_share_intake__') {
    event.respondWith((async () => {
      const cache = await caches.open('eco-share-intake-v1');
      const match = await cache.match('/__eco_pending_share_intake__');
      if (!match) return new Response('null', { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
      await cache.delete('/__eco_pending_share_intake__');
      return match;
    })());
    return;
  }
  if (event.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  // Fiscalibre is served behind its own access gate; let the browser fetch directly without SW interception.
  if(url.pathname==='/fiscalibre'||url.pathname.startsWith('/fiscalibre/'))return;

  // Downloaded only through the explicit voice installer. This independent,
  // model-only cache is never part of the initial shell or financial outbox.
  if(url.pathname.startsWith('/vendor/voice/')){
    event.respondWith((async()=>{const cached=await(await caches.open('eco-voice-fr022-v1')).match(event.request);return cached||fetch(event.request);})());
    return;
  }

  if (url.pathname === '/health') return;
  // API reads are handled by the application snapshot layer and never cached by the SW.
  if (url.pathname.startsWith('/api/')) { event.respondWith(fetch(event.request)); return; }

  // The coherent installed shell is the navigation source of truth. Returning
  // it immediately makes F5/reload deterministic while fully offline instead of
  // waiting several seconds for a doomed network navigation. Release updates are
  // handled atomically by service-worker update/install, never by mutating this cache.
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const cache = await caches.open(CACHE);
        const ready = await cache.match(RELEASE_READY);
        const rawCached = ready && (await cache.match('/index.html') || await cache.match('/'));
        const cached = rawCached ? await stripRedirect(rawCached) : null;
        if (cached) return cached;
      } catch (_) {
        // CacheStorage failures must not reject respondWith (Chromium ERR_FAILED).
        // Pending financial data is stored independently and is never cleared.
      }
      try {
        const fresh = await fetch(event.request, { cache:'no-store' });
        if (fresh && fresh.ok) return await stripRedirect(fresh);
      } catch (_) {}
      return new Response('<!doctype html><meta charset="utf-8"><title>Eco-System</title><h1>Eco-System</h1><p>Eco-System doit être installé ou transféré sur cet appareil avant une toute première utilisation sans Internet.</p>', {
        status:503, headers:{'content-type':'text/html; charset=utf-8'}
      });
    })());
    return;
  }

  // Scripts/styles/assets are cache-first. Assets belonging to APP_SHELL are
  // immutable for the lifetime of this worker: there is no background refresh
  // into an active release cache.
  event.respondWith((async () => {
    try {
      const cached = await cachedShell(event.request);
      if (cached) return await stripRedirect(cached);
    } catch (_) {}

    // Never fetch an unknown query-version of a declared shell asset from
    // network: that would load a different JS version into the offline release.
    if (SHELL_PATHS.has(url.pathname)) {
      return new Response('Release asset unavailable', {status:503,headers:{'content-type':'text/plain; charset=utf-8'}});
    }

    try { return await fetch(event.request, { cache:'no-store' }); }
    catch (_) { return new Response('Offline', {status:503,headers:{'content-type':'text/plain; charset=utf-8'}}); }
  })());
});

self.addEventListener('message',event=>{
  if(event.data?.type!=='CLAIM_CLIENTS')return;
  event.waitUntil((async()=>{
    try{
      const cache=await caches.open(CACHE);
      if(await cache.match(RELEASE_READY))await self.clients.claim();
    }catch(_){}
  })());
});

self.addEventListener('sync',event=>{
  if(event.tag!=='eco-system-outbox')return;
  event.waitUntil((async()=>{
    for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))client.postMessage({type:'ECO_SYSTEM_SYNC_OUTBOX',reason:'background'});
  })());
});
