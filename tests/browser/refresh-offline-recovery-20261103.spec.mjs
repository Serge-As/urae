import { test, expect } from '@playwright/test';
import { startOutageProxy } from './real-outage-proxy-helper.mjs';
import { settleWorkDialog } from './financial-work-mode-helper.mjs';

const TARGET = process.env.ECO_BASE_URL || 'http://127.0.0.1:4173';
const password = 'Synthetic-Outage-Proxy-2026!';

test('Lot 2: F5 during proxy outage and offline reload preserve active group and 4000 F CFA financial edit', async ({ page, context, browserName }) => {
  test.setTimeout(120_000);
  const logs = [];
  page.on('console', msg => logs.push(msg.text()));
  const proxy = await startOutageProxy(TARGET);
  const base = proxy.baseUrl;
  try {
    await page.goto(base);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 100000)}`;

    const ids = await page.evaluate(async ({ suffix, password }) => {
      const api = async (path, method = 'GET', body, groupId) => {
        const scope = sessionStorage.getItem('eco.window.session.v1');
        const r = await fetch(path, {
          method,
          headers: {
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
            ...(scope ? { 'x-eco-window-id': scope } : {}),
            ...(groupId ? { 'x-active-group-id': groupId } : {})
          },
          body: body === undefined ? undefined : JSON.stringify(body)
        });
        const data = await r.json();
        if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${JSON.stringify(data)}`);
        return data;
      };
      const reg = await api('/api/v1/auth/register', 'POST', { username: `outage_${suffix}`, password, displayName: 'Fondatrice Outage' });
      const project = await api('/api/v1/group-projects', 'POST', { name: `OutageGrp_${suffix}`, kind: 'rotating_tontine', governanceModel: 'founder_managed', memberCount: 1, sessions: 3, nominalContribution: 1000, currency: 'XAF' });
      const group = await api(`/api/v1/group-projects/${project.id}/convert`, 'POST', {});
      const members = await api(`/api/v1/groups/${group.id}/members`, 'GET', undefined, group.id);
      const membershipId = members.find(m => m.userId === reg.account.id).id;
      const rubric = await api(`/api/v1/groups/${group.id}/rubrics`, 'POST', {
        name: 'Cotisation proxy',
        facets: { direction: 'INFLOW', obligation: 'CUSTOM', medium: 'CASH', refundability: 'NONE', replenishment: 'NONE', interestMode: 'NONE', eligibilityMode: 'ALL_MEMBERS' },
        source: 'GROUP_CUSTOM',
        operatingModel: { ruleRealityStatus: 'ALIGNED', targetMode: 'OPEN', mandatoryForAbsentees: false, shortfallHandling: 'LEAVE_SHORT', payoutMode: 'COLLECTED_ONLY', immediateFullPayout: false }
      }, group.id);
      const meeting = await api(`/api/v1/groups/${group.id}/meetings`, 'POST', { title: 'Séance Outage 1', scheduledAt: new Date().toISOString() }, group.id);
      return { groupId: group.id, membershipId, rubricId: rubric.id, meetingId: meeting.id };
    }, { suffix, password });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('button[data-view="operations"]').first().click();
    const cell = page.locator(`#meetingMatrix .matrix-cell-entry[data-membership-id="${ids.membershipId}"][data-rubric-id="${ids.rubricId}"][data-meeting-id="${ids.meetingId}"]`);
    await expect(cell).toBeVisible();

    await cell.locator('.cell-target-input').fill('1000');
    await cell.locator('.cell-validate').click();
    await settleWorkDialog(page);
    await expect(cell.locator('.cell-current')).toContainText(/1\s*000/);
    await expect(cell).toHaveAttribute('data-save-state', 'CONFIRMED', { timeout: 15000 });

    // Warm offline snapshots and wait for coherent SW shell before outage
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('button[data-view="operations"]').first().click();
    await expect(cell.locator('.cell-current')).toContainText(/1\s*000/, { timeout: 12000 });
    await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return;
      try { await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }); } catch {}
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const names = await caches.keys();
        let ready = false;
        for (const name of names) {
          const c = await caches.open(name);
          if (await c.match('/__eco_release_ready__')) { ready = true; break; }
        }
        if (reg?.active && ready) {
          if (!navigator.serviceWorker.controller) try { reg.active.postMessage({ type: 'CLAIM_CLIENTS' }); } catch {}
          if (navigator.serviceWorker.controller) return;
        }
        await new Promise(r => setTimeout(r, 200));
      }
    });

    // Simulate real captive/blackhole proxy where navigator.onLine remains true
    proxy.setMode('hang');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#authScreen')).toBeHidden({ timeout: 8000 });
    await page.locator('button[data-view="operations"]').first().click();
    await expect(cell.locator('.cell-current')).toContainText(/1\s*000/, { timeout: 8000 });

    // Perform an edit to 4000 via accessible in-page dialog during outage
    await cell.locator('.cell-target-input').fill('4000');
    await cell.locator('.cell-validate').click();
    await settleWorkDialog(page, 'Saisie 4000 pendant coupure');
    await expect(cell.locator('.cell-current')).toContainText(/4\s*000/);
    await expect(cell).toContainText(/synchro en attente/i);

    // Offline F5 reload (Lot 2B). Playwright WebKit rejects SW navigation when
    // setOffline(true) (bug #42775), so simulate origin loss via proxy on WebKit.
    if (browserName === 'webkit') proxy.setMode('offline');
    else await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#authScreen')).toBeHidden({ timeout: 5000 });
    await page.locator('button[data-view="operations"]').first().click();
    await expect(cell.locator('.cell-current')).toContainText(/4\s*000/, { timeout: 5000 });

    // Reconnect (upstream recovers first, then device comes online) and converge to 4000 in ledger
    proxy.setMode('online');
    if (browserName !== 'webkit') await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const ledgerTotal = () => page.evaluate(async ({ groupId, meetingId, membershipId, rubricId }) => {
      const scope = sessionStorage.getItem('eco.window.session.v1');
      const r = await fetch(`/api/v1/groups/${encodeURIComponent(groupId)}/ledger`, {
        headers: { ...(scope ? { 'x-eco-window-id': scope } : {}), 'x-active-group-id': groupId }
      });
      if (!r.ok) return -1;
      const data = await r.json();
      return (data.receipts ?? [])
        .filter(x => x.meetingId === meetingId && x.membershipId === membershipId && x.rubricId === rubricId)
        .reduce((s, x) => s + Number(x.netAmount ?? 0), 0);
    }, ids);
    const confrontationDialog = page.locator('.offline-confrontation-dialog');
    const applyBtn = confrontationDialog.getByRole('button', { name: 'Appliquer cet appareil' }).first();
    const confirmBtn = confrontationDialog.getByRole('button', { name: 'Valider et synchroniser' });
    const compareBtn = page.locator('#financialAlertBar [data-financial-confrontation="1"]');
    try {
      await expect.poll(async () => {
        if (!await confrontationDialog.isVisible().catch(() => false) && await compareBtn.isVisible().catch(() => false)) {
          await compareBtn.click();
        }
        if (await applyBtn.isVisible().catch(() => false)) await applyBtn.click();
        if (await confirmBtn.isVisible().catch(() => false) && await confirmBtn.isEnabled().catch(() => false)) await confirmBtn.click();
        return await ledgerTotal();
      }, { timeout: 25000 }).toBe(4000);
    } catch (err) {
      const diag = await page.evaluate(() => ({
        trace: window.__ecoRecoveryTrace?.(),
        online: navigator.onLine,
        alertText: document.querySelector('#financialAlertBar')?.textContent ?? '',
        outboxText: document.querySelector('#outboxList')?.textContent ?? ''
      }));
      throw new Error(`${err.message}\nDIAG=${JSON.stringify(diag)}\nLOGS=${JSON.stringify(logs.slice(-25))}`);
    }
  } finally {
    await proxy.close();
  }
});
