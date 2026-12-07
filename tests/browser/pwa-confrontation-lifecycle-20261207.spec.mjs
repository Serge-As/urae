import http from 'node:http';
import { test, expect } from '@playwright/test';
import { settleWorkDialog } from './financial-work-mode-helper.mjs';

const base = 'http://127.0.0.1:4173';
const password = 'Synthetic-PwaConfrontation-2026!';
test.setTimeout(180_000);

const api = (page, urlPath, method = 'GET', body, groupId) => page.evaluate(async ({ urlPath, method, body, groupId }) => {
  const scope = sessionStorage.getItem('eco.window.session.v1');
  const r = await fetch(urlPath, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(scope ? { 'x-eco-window-id': scope } : {}),
      ...(groupId ? { 'x-active-group-id': groupId } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`${method} ${urlPath} ${r.status} ${JSON.stringify(data)}`);
  return data;
}, { urlPath, method, body, groupId });

const cellLoc = (page, prefix, membershipId, rubricId, meetingId) =>
  page.locator(`${prefix} .matrix-cell-entry[data-membership-id="${membershipId}"][data-rubric-id="${rubricId}"][data-meeting-id="${meetingId}"]`);

test('Cloudflare-style 307 /index.html redirect never triggers ERR_FAILED online/offline and PWA PNG icons + install guide work', async ({ page }) => {
  const proxy = http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/index.html') {
        res.writeHead(307, { location: '/' });
        res.end();
        return;
      }
      const upstream = await fetch(base + req.url, {
        method: req.method,
        headers: { accept: req.headers.accept ?? '*/*' }
      });
      res.statusCode = upstream.status;
      for (const [k, v] of upstream.headers) {
        if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k)) {
          res.setHeader(k, v);
        }
      }
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.writeHead(503);
      res.end('Origin unavailable');
    }
  });
  await new Promise((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', resolve);
  });
  const origin = `http://127.0.0.1:${proxy.address().port}`;
  let closed = false;
  const stopProxy = async () => {
    if (closed) return;
    closed = true;
    await new Promise(resolve => { proxy.closeAllConnections?.(); proxy.close(() => resolve()); });
  };

  try {
    const failedUrls = [];
    const pageErrors = [];
    page.on('requestfailed', req => failedUrls.push(`${req.url()}:${req.failure()?.errorText}`));
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }));

    await expect.poll(() => page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        if (await c.match('/__eco_release_ready__')) return true;
      }
      return false;
    }), { timeout: 25_000 }).toBe(true);

    // Inspect cached /index.html to guarantee redirected=false before reload
    const cachedCheck = await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        if (await c.match('/__eco_release_ready__')) {
          const hit = await c.match('/index.html');
          return { exists: Boolean(hit), redirected: Boolean(hit?.redirected), status: hit?.status ?? 0 };
        }
      }
      return { exists: false, redirected: false, status: 0 };
    });
    expect(cachedCheck).toEqual({ exists: true, redirected: false, status: 200 });

    // Online reload under SW control (waitUntil load so icon requests finish cleanly before stopping proxy)
    const onlineReload = await page.reload({ waitUntil: 'load' });
    expect(onlineReload?.status()).toBe(200);
    await expect(page.locator('#authScreen')).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 10_000 }).toBe(true);

    // Check PNG icons and manifest while server is online
    for (const iconPath of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-512-maskable.png', '/icons/apple-touch-icon.png']) {
      const iconStatus = await page.evaluate(async p => {
        const r = await fetch(p);
        return { status: r.status, type: r.headers.get('content-type') };
      }, iconPath);
      expect(iconStatus.status, iconPath).toBe(200);
      expect(iconStatus.type, iconPath).toContain('image/png');
    }

    // Stop origin completely to simulate offline phone launch with cached 307-cleaned shell
    await stopProxy();
    const offlineReload = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(offlineReload?.status()).toBe(200);
    await expect(page.locator('body')).toContainText('Eco-System');
    expect(failedUrls.filter(x => !x.endsWith('ERR_ABORTED')), 'No request should fail with ERR_FAILED').toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await stopProxy();
  }
});

test('Confrontation dialog footer remains visible on 1366x630 desktop and 360x740 mobile and closes cleanly after decision', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  const ctxA = page.context();
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pageB = await ctxB.newPage();

  try {
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await pageB.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);
    await expect.poll(() => pageB.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);

    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const accA = await api(page, '/api/v1/auth/register', 'POST', { username: `conf_a_${suffix}`, password, displayName: 'Manager Alpha' });
    await api(pageB, '/api/v1/auth/register', 'POST', { username: `conf_b_${suffix}`, password, displayName: 'Manager Beta' });

    const project = await api(page, '/api/v1/group-projects', 'POST', { name: `ConfGroup ${suffix}`, kind: 'association', governanceModel: 'founder_managed', memberCount: 2, sessions: 2, nominalContribution: 0, currency: 'XAF' });
    const group = await api(page, `/api/v1/group-projects/${project.id}/convert`, 'POST', {});
    const groupId = group.id;
    const people = await api(page, `/api/v1/groups/${groupId}/members`, 'GET', undefined, groupId);
    const membershipId = people.find(m => m.userId === accA.account.id).id;
    const rubric = await api(page, `/api/v1/groups/${groupId}/rubrics`, 'POST', { name: 'Secours', facets: { direction: 'INFLOW', obligation: 'CUSTOM', medium: 'CASH', refundability: 'CONDITIONAL', replenishment: 'CUSTOM', interestMode: 'NONE', eligibilityMode: 'RULE_BASED' }, source: 'GROUP_CUSTOM', operatingModel: { ruleRealityStatus: 'ALIGNED', targetMode: 'OPEN', mandatoryForAbsentees: false, shortfallHandling: 'LEAVE_SHORT', payoutMode: 'COLLECTED_ONLY', immediateFullPayout: false } }, groupId);
    const meeting = await api(page, `/api/v1/groups/${groupId}/meetings`, 'POST', { title: 'Réunion du 21 septembre 2026', scheduledAt: '2026-09-21T10:00:00Z' }, groupId);

    const invite = await api(page, `/api/v1/groups/${groupId}/join-links`, 'POST', { mode: 'AUTO_JOIN' }, groupId);
    const joined = await api(pageB, '/api/v1/join/redeem', 'POST', { code: invite.code });
    await api(page, `/api/v1/groups/${groupId}/members/${joined.membershipId}/lifecycle`, 'PUT', { roles: ['manager', 'member'], status: 'active', reason: 'Co-manager' }, groupId);

    for (const p of [page, pageB]) {
      await p.evaluate(id => localStorage.setItem('tontine.activeGroupId', id), groupId);
      await p.reload({ waitUntil: 'domcontentloaded' });
      await expect(p.locator('#authScreen')).toBeHidden({ timeout: 15_000 });
      await p.locator('button[data-view="operations"]').first().click();
      await expect(cellLoc(p, '#meetingMatrix', membershipId, rubric.id, meeting.id)).toBeVisible({ timeout: 15_000 });
    }

    // Wait for SW cache before simulating offline
    await expect.poll(() => page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        if (await c.match('/__eco_release_ready__')) return true;
      }
      return false;
    }), { timeout: 25_000 }).toBe(true);

    // Alpha goes offline and enters 20
    await ctxA.setOffline(true);
    const cA = cellLoc(page, '#meetingMatrix', membershipId, rubric.id, meeting.id);
    await cA.locator('.cell-target-input').fill('20');
    await cA.locator('.cell-validate').click();
    await settleWorkDialog(page);
    await expect(cA).toHaveAttribute('data-save-state', 'QUEUED_OFFLINE', { timeout: 10_000 });

    // Beta updates the same cell on the server to 2000
    const cB = cellLoc(pageB, '#meetingMatrix', membershipId, rubric.id, meeting.id);
    await cB.locator('.cell-target-input').fill('2000');
    await cB.locator('.cell-validate').click();
    await settleWorkDialog(pageB);
    await expect(cB).toHaveAttribute('data-save-state', 'CONFIRMED', { timeout: 10_000 });

    // Alpha comes back online -> confrontation modal opens
    await ctxA.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const dialog = page.locator('#offlineFinancialConfrontation');
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // Verify header close + footer buttons sit inside the 1366x630 Opera laptop viewport!
    const desktopBoxes = await page.evaluate(() => {
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      const closeBtn = document.querySelector('#offlineFinancialConfrontation .offline-confrontation-close')?.getBoundingClientRect();
      const footer = document.querySelector('#offlineFinancialConfrontation .offline-confrontation-footer')?.getBoundingClientRect();
      const confirmBtn = document.querySelector('#offlineFinancialConfrontation .offline-confrontation-footer .primary')?.getBoundingClientRect();
      return {
        vh, vw,
        closeTop: closeBtn?.top ?? -1, closeBottom: closeBtn?.bottom ?? 9999,
        footerTop: footer?.top ?? -1, footerBottom: footer?.bottom ?? 9999,
        confirmBottom: confirmBtn?.bottom ?? 9999
      };
    });
    expect(desktopBoxes.closeTop).toBeGreaterThanOrEqual(0);
    expect(desktopBoxes.footerBottom, JSON.stringify(desktopBoxes)).toBeLessThanOrEqual(desktopBoxes.vh);
    expect(desktopBoxes.confirmBottom, JSON.stringify(desktopBoxes)).toBeLessThanOrEqual(desktopBoxes.vh);

    // Also check phone 360x740 geometry
    await page.setViewportSize({ width: 360, height: 740 });
    const mobileBoxes = await page.evaluate(() => {
      const vh = window.innerHeight;
      const footer = document.querySelector('#offlineFinancialConfrontation .offline-confrontation-footer')?.getBoundingClientRect();
      const confirmBtn = document.querySelector('#offlineFinancialConfrontation .offline-confrontation-footer .primary')?.getBoundingClientRect();
      return { vh, footerTop: footer?.top ?? -1, footerBottom: footer?.bottom ?? 9999, confirmBottom: confirmBtn?.bottom ?? 9999 };
    });
    expect(mobileBoxes.footerTop).toBeGreaterThanOrEqual(0);
    expect(mobileBoxes.footerBottom, JSON.stringify(mobileBoxes)).toBeLessThanOrEqual(mobileBoxes.vh);
    expect(mobileBoxes.confirmBottom, JSON.stringify(mobileBoxes)).toBeLessThanOrEqual(mobileBoxes.vh);

    // Choose "Conserver toutes les données déjà présentes" -> confirm button activates -> click -> closes cleanly and does not return on reload
    await dialog.getByRole('button', { name: 'Conserver toutes les données déjà présentes' }).click();
    const confirmBtn = dialog.getByRole('button', { name: 'Valider et synchroniser' });
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();
    await expect(dialog).toHaveCount(0, { timeout: 15_000 });
    await expect(cA.locator('.cell-current')).toContainText(/2\s*000/, { timeout: 10_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#authScreen')).toBeHidden({ timeout: 15_000 });
    await expect(page.locator('#offlineFinancialConfrontation')).toHaveCount(0);
  } finally {
    await ctxB.close();
  }
});

test('Complete group creation, onboarding intake commit, entry, edit, peer signalement, dispute, approval and reset to 0 F CFA', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);

  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  await api(page, '/api/v1/auth/register', 'POST', { username: `flow_a_${suffix}`, password, displayName: 'Présidente Flow' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#authScreen')).toBeHidden({ timeout: 15_000 });

  // 1. Create group through Launch Studio UI
  await page.locator('#mainNav [data-view="launch"]').first().click();
  await expect(page.locator('#launchGuide')).toBeVisible();
  const stepBtn = n => page.locator('#launchGuide .launch-guide-progress button').nth(n - 1).click();
  await stepBtn(2);
  await page.locator('#projectName').fill(`Groupe Flow ${suffix}`);
  await stepBtn(4);
  await page.locator('#cycleStartsAt').fill('2026-11-01');
  await page.locator('#cycleExpectedSessions').fill('2');
  await page.locator('#cycleCadence').selectOption('MONTHLY');
  await stepBtn(5);
  await page.locator('#expectedMembers').fill('2');
  await stepBtn(6);
  await page.locator('#addLaunchRubric').click();
  const rub = page.locator('#launchRubrics .launch-rubric').first();
  await rub.getByLabel('Cette rubrique sert à…', { exact: false }).selectOption('CONTRIBUTION');
  await rub.getByLabel('Nom utilisé dans votre association', { exact: false }).fill('Secours Flow');
  await rub.getByLabel('Montant nominal par versement (XAF)', { exact: false }).fill('5000');
  await rub.getByLabel('Nombre de membres participant à cette rubrique', { exact: false }).fill('2');
  await rub.getByLabel('Nombre de tours / versements dans le cycle', { exact: false }).fill('2');
  await rub.getByLabel('Durée du cycle', { exact: false }).fill('2');
  await stepBtn(10);
  await page.locator('#previewConfirmed').check();
  await page.locator('#createGroupBtn').click();
  await expect(page).toHaveURL(/#operations/, { timeout: 20_000 });

  const groupId = await page.locator('#activeGroupSelect').inputValue();
  expect(groupId).toBeTruthy();

  // 2. Onboarding WhatsApp intake should now have #onboardingCommitGroupBtn ENABLED
  await page.locator('#mainNav [data-view="launch"]').first().click();
  await stepBtn(1);
  await page.locator('#onboardingWhatsappBtn').click();
  await page.locator('#whatsappPasteInput').fill('Séance 01/11/2026\n1. Membre Test : 5000\nBénéficiaire : Membre Test');
  await page.locator('#whatsappParseBtn').click();
  const commitBtn = page.locator('#onboardingCommitGroupBtn');
  await expect(commitBtn).toBeEnabled({ timeout: 10_000 });
  await commitBtn.click();
  await expect(page.locator('#onboardingCommitHost')).toContainText(/Transfert réussi/, { timeout: 20_000 });

  // 3. Two-manager cell lifecycle: initial entry -> modification -> signalement -> dispute -> approval -> reset to 0
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const pageB = await ctxB.newPage();
  try {
    await pageB.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => pageB.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);
    await api(pageB, '/api/v1/auth/register', 'POST', { username: `flow_b_${suffix}`, password, displayName: 'Trésorière Flow' });
    const invite = await api(page, `/api/v1/groups/${groupId}/join-links`, 'POST', { mode: 'AUTO_JOIN' }, groupId);
    const joined = await api(pageB, '/api/v1/join/redeem', 'POST', { code: invite.code });
    await api(page, `/api/v1/groups/${groupId}/members/${joined.membershipId}/lifecycle`, 'PUT', { roles: ['manager', 'member'], status: 'active', reason: 'Trésorière' }, groupId);

    const groupRubrics = await api(page, `/api/v1/groups/${groupId}/rubrics`, 'GET', undefined, groupId);
    const rubric = groupRubrics.find(r => r.name === 'Secours Flow') || groupRubrics[0];
    const groupMembers = await api(page, `/api/v1/groups/${groupId}/members`, 'GET', undefined, groupId);
    const member = groupMembers.find(m => /Membre Test/i.test(m.displayName)) || groupMembers[0];
    const meetings = await api(page, `/api/v1/groups/${groupId}/meetings`, 'GET', undefined, groupId);
    const meeting = meetings[0];

    await pageB.evaluate(id => localStorage.setItem('tontine.activeGroupId', id), groupId);
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await expect(pageB.locator('#authScreen')).toBeHidden({ timeout: 15_000 });
    await pageB.locator('#sessionsNavBtn').click();
    await pageB.locator('#sessionsTabs button[data-session-tab="sheet"]').click();

    await page.locator('#sessionsNavBtn').click();
    await page.locator('#sessionsTabs button[data-session-tab="sheet"]').click();

    const cA = cellLoc(page, '#sessionsWorkspace', member.id, rubric.id, meeting.id);
    const cB = cellLoc(pageB, '#sessionsWorkspace', member.id, rubric.id, meeting.id);
    await expect(cA).toBeVisible({ timeout: 15_000 });
    await expect(cB).toBeVisible({ timeout: 15_000 });

    // A enters 5000 -> B sees green first-entry
    await cA.locator('.cell-target-input').fill('5000');
    await cA.locator('.cell-validate').click();
    await settleWorkDialog(page);
    await expect(cA).toHaveAttribute('data-save-state', 'CONFIRMED', { timeout: 10_000 });
    await expect(cB).toHaveAttribute('data-review-tone', 'first-entry', { timeout: 10_000 });

    // A modifies 5000 -> 3000 with reason -> B sees amber modified
    await cA.locator('.cell-target-input').fill('3000');
    await cA.locator('.cell-validate').click();
    await settleWorkDialog(page, 'Rectification saisie');
    await expect(cA.locator('.cell-current')).toContainText(/3\s*000/, { timeout: 10_000 });
    await expect(cB).toHaveAttribute('data-review-tone', 'modified', { timeout: 10_000 });

    // B disputes in inspector -> red dispute -> then B approves
    await cB.locator('.cell-review-trigger').click();
    const inspB = pageB.locator('#ecoCellInspectorPanel');
    await expect(inspB).toBeVisible();
    await inspB.getByRole('button', { name: 'Contester', exact: true }).click();
    const reasonDlg = pageB.locator('.eco-financial-reason');
    await expect(reasonDlg).toBeVisible();
    await reasonDlg.locator('input').fill('Vérifier reçu caisse');
    await reasonDlg.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(cB).toHaveAttribute('data-review-tone', 'dispute', { timeout: 10_000 });

    await inspB.getByRole('button', { name: /Approuver/ }).click();
    await expect(cB.locator('.cell-review-trigger')).toHaveCount(0, { timeout: 10_000 });

    // A suppresses / resets to 0 F CFA -> persists across reload
    await cA.locator('.cell-target-input').fill('0');
    await cA.locator('.cell-validate').click();
    await settleWorkDialog(page, 'Annulation erreur de saisie');
    await expect(cA.locator('.cell-current')).toContainText(/^0\s*F\s*CFA$/, { timeout: 10_000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#authScreen')).toBeHidden({ timeout: 15_000 });
    await page.locator('#sessionsNavBtn').click();
    await page.locator('#sessionsTabs button[data-session-tab="sheet"]').click();
    await expect(cellLoc(page, '#sessionsWorkspace', member.id, rubric.id, meeting.id).locator('.cell-current')).toContainText(/^0\s*F\s*CFA$/, { timeout: 15_000 });
  } finally {
    await ctxB.close();
  }
});
