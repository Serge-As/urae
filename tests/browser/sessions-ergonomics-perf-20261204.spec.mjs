import { test, expect } from '@playwright/test';
import { settleWorkDialog } from './financial-work-mode-helper.mjs';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:4173';
const password = 'Synthetic-Sessions-Ergonomics-2026!';
const scratchVideoPath = 'C:/Users/Admin/.gemini/antigravity/brain/e78848df-7e17-4ba3-b4ec-d86cd5a93fde/scratch/sessions-mobile-ergonomics.webm';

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

const ensureFullGrid = async (page, prefix) => {
  const btn = page.locator(`${prefix} .eco-smartgrid-toolbar button`).first();
  if (await btn.count()) {
    if ((await btn.getAttribute('aria-pressed')) !== 'true') {
      await btn.click();
    }
  }
};

const matrixCell = (page, prefix, membershipId, rubricId, meetingId) =>
  page.locator(`${prefix} .matrix-cell-entry[data-membership-id="${membershipId}"][data-rubric-id="${rubricId}"][data-meeting-id="${meetingId}"]`);

const enterCell = async (page, prefix, membershipId, rubricId, meetingId, value, reason) => {
  await ensureFullGrid(page, prefix);
  const c = matrixCell(page, prefix, membershipId, rubricId, meetingId);
  await expect(c).toBeVisible({ timeout: 15000 });
  await c.locator('.cell-target-input').fill(String(value));
  await c.locator('.cell-validate').click();
  await settleWorkDialog(page, reason);
  await expect(c).toHaveAttribute('data-save-state', 'CONFIRMED', { timeout: 12000 });
};

test('desktop & mobile sessions ergonomics, semantic review, inspector queue, keyboard dock and zero CSP violations', async ({ page, browser }) => {
  test.setTimeout(240000);
  const consoleErrors = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(base);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);

  const suffix = `${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const alphaUsername = `ergo_alpha_${suffix}`;
  const accA = await api(page, '/api/v1/auth/register', 'POST', { username: alphaUsername, password, displayName: 'Serge Mbarga' });
  const project = await api(page, '/api/v1/group-projects', 'POST', { name: `CER ${suffix}`, kind: 'association', governanceModel: 'founder_managed', memberCount: 1, sessions: 1, nominalContribution: 0, currency: 'XAF' });
  const group = await api(page, `/api/v1/group-projects/${project.id}/convert`, 'POST', {});
  const groupId = group.id;

  const membersInit = await api(page, `/api/v1/groups/${groupId}/members`, 'GET', undefined, groupId);
  const serge1Id = membersInit.find(m => m.userId === accA.account.id).id;
  const serge2 = await api(page, `/api/v1/groups/${groupId}/members`, 'POST', { displayName: 'Serge Mballa', roles: ['member'] }, groupId);

  const r1 = await api(page, `/api/v1/groups/${groupId}/rubrics`, 'POST', { name: 'Secours', facets: { direction: 'INFLOW', obligation: 'CUSTOM', medium: 'CASH', refundability: 'CONDITIONAL', replenishment: 'CUSTOM', interestMode: 'NONE', eligibilityMode: 'RULE_BASED' }, source: 'GROUP_CUSTOM', operatingModel: { ruleRealityStatus: 'ALIGNED', targetMode: 'OPEN', mandatoryForAbsentees: false, shortfallHandling: 'LEAVE_SHORT', payoutMode: 'COLLECTED_ONLY', immediateFullPayout: false } }, groupId);
  const r2 = await api(page, `/api/v1/groups/${groupId}/rubrics`, 'POST', { name: 'Transport', facets: { direction: 'INFLOW', obligation: 'CUSTOM', medium: 'CASH', refundability: 'NONE', replenishment: 'CUSTOM', interestMode: 'NONE', eligibilityMode: 'ALL' }, source: 'GROUP_CUSTOM', operatingModel: { ruleRealityStatus: 'ALIGNED', targetMode: 'OPEN', mandatoryForAbsentees: false, shortfallHandling: 'LEAVE_SHORT', payoutMode: 'COLLECTED_ONLY', immediateFullPayout: false } }, groupId);
  const r3 = await api(page, `/api/v1/groups/${groupId}/rubrics`, 'POST', { name: 'Tontine 2 000', facets: { direction: 'INFLOW', obligation: 'MANDATORY', medium: 'CASH', refundability: 'CONDITIONAL', replenishment: 'CUSTOM', interestMode: 'NONE', eligibilityMode: 'ALL_MEMBERS', custom: { systemKey: 'TONTINE' } }, source: 'GROUP_CUSTOM', operatingModel: { ruleRealityStatus: 'ALIGNED', targetMode: 'FIXED_PER_MEMBER', perMemberAmount: { currency: 'XAF', amount: 2000 }, mandatoryForAbsentees: false, shortfallHandling: 'LEAVE_SHORT', payoutMode: 'COLLECTED_ONLY', immediateFullPayout: false } }, groupId);
  await api(page, `/api/v1/groups/${groupId}/members/${serge1Id}/participations`, 'POST', { rubricId: r3.id, status: 'ACTIVE', shareCount: 1, shareNames: 'Part 1' }, groupId);

  const meetingsList = await api(page, `/api/v1/groups/${groupId}/meetings`, 'GET', undefined, groupId);
  const meeting = meetingsList.find(m => m.status === 'open') || await api(page, `/api/v1/groups/${groupId}/meetings`, 'POST', { title: 'Séance ergonomie', scheduledAt: new Date().toISOString() }, groupId);
  const invite = await api(page, `/api/v1/groups/${groupId}/join-links`, 'POST', { mode: 'AUTO_JOIN' }, groupId);

  // Second manager (BB) creates 1st entry on r1 (green/first-entry) and 2nd edit on r2 (amber/modified)
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const pageB = await ctxB.newPage();
  try {
    await pageB.goto(base);
    await expect.poll(() => pageB.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);
    await api(pageB, '/api/v1/auth/register', 'POST', { username: `ergo_beta_${suffix}`, password, displayName: 'BB' });
    const joined = await api(pageB, '/api/v1/join/redeem', 'POST', { code: invite.code });
    await api(page, `/api/v1/groups/${groupId}/members/${joined.membershipId}/lifecycle`, 'PUT', { roles: ['manager', 'member'], status: 'active', reason: 'Co-manager' }, groupId);

    await pageB.evaluate(id => localStorage.setItem('tontine.activeGroupId', id), groupId);
    await pageB.reload();
    await expect(pageB.locator('#authScreen')).toBeHidden({ timeout: 20000 });
    await pageB.locator('button[data-view="operations"]').first().click();
    await expect(pageB.locator('#connectivity')).toHaveText(/En ligne · Live$/, { timeout: 12000 });

    await enterCell(pageB, '#meetingMatrix', serge1Id, r1.id, meeting.id, 3000);
    await enterCell(pageB, '#meetingMatrix', serge1Id, r2.id, meeting.id, 1000);
    await enterCell(pageB, '#meetingMatrix', serge1Id, r2.id, meeting.id, 2500, 'Ajustement transport');

    // Switch Alpha to #sessions and open Sheet tab
    await page.evaluate(id => localStorage.setItem('tontine.activeGroupId', id), groupId);
    await page.reload();
    await expect(page.locator('#authScreen')).toBeHidden({ timeout: 20000 });
    await page.locator('#sessionsNavBtn').click();
    await page.locator('#sessionsTabs button[data-session-tab="sheet"]').click();
    await expect(matrixCell(page, '#sessionsWorkspace', serge1Id, r1.id, meeting.id)).toBeVisible({ timeout: 20000 });
    await ensureFullGrid(page, '#sessionsWorkspace');

    const cR1 = matrixCell(page, '#sessionsWorkspace', serge1Id, r1.id, meeting.id);
    const cR2 = matrixCell(page, '#sessionsWorkspace', serge1Id, r2.id, meeting.id);
    const cR3 = matrixCell(page, '#sessionsWorkspace', serge1Id, r3.id, meeting.id);

    await expect(cR1).toHaveAttribute('data-review-tone', 'first-entry');
    await expect(cR2).toHaveAttribute('data-review-tone', 'modified');

    // Focusing Tontine cell updates deported .sheet-financial-position-bar outside cells without inflating row height
    await cR3.locator('.cell-target-input').focus();
    const posBar = page.locator('#sessionsWorkspace .sheet-financial-position-bar');
    await expect(posBar).toBeVisible({ timeout: 8000 });
    await expect(posBar).toContainText(/2\s*000/);

    const layoutCheck = await page.evaluate(({ serge1Id, serge2Id }) => {
      const row1 = document.querySelector(`#sessionsWorkspace tr[data-membership-id="${serge1Id}"]`);
      const row2 = document.querySelector(`#sessionsWorkspace tr[data-membership-id="${serge2Id}"]`);
      const cell = document.querySelector(`#sessionsWorkspace tr[data-membership-id="${serge1Id}"] .matrix-cell-entry[data-review-tone]`);
      const valRect = cell?.querySelector('.cell-validate')?.getBoundingClientRect();
      const appRect = cell?.querySelector('.cell-quick-approve')?.getBoundingClientRect();
      const overlap = Boolean(
        valRect && appRect &&
        !(valRect.right <= appRect.left + 1 || appRect.right <= valRect.left + 1 || valRect.bottom <= appRect.top + 1 || appRect.bottom <= valRect.top + 1)
      );
      const rawUuidInSheet = /user_[0-9a-f-]{8,}/i.test(document.querySelector('#sessionsWorkspace')?.textContent || '');
      return {
        row1Height: row1 ? Math.round(row1.getBoundingClientRect().height) : 0,
        row2Height: row2 ? Math.round(row2.getBoundingClientRect().height) : 0,
        valRect: valRect ? { top: Math.round(valRect.top), bottom: Math.round(valRect.bottom), left: Math.round(valRect.left), right: Math.round(valRect.right) } : null,
        appRect: appRect ? { top: Math.round(appRect.top), bottom: Math.round(appRect.bottom), left: Math.round(appRect.left), right: Math.round(appRect.right) } : null,
        overlap,
        rawUuidInSheet
      };
    }, { serge1Id, serge2Id: serge2.id });

    expect(Math.abs(layoutCheck.row1Height - layoutCheck.row2Height), JSON.stringify(layoutCheck)).toBeLessThanOrEqual(4);
    expect(layoutCheck.overlap, JSON.stringify(layoutCheck)).toBe(false);
    expect(layoutCheck.rawUuidInSheet).toBe(false);

    // Desktop hover/focus preview
    await cR1.locator('.cell-review-trigger').focus();
    await expect(page.locator('#ecoCellHoverPreview')).toBeVisible({ timeout: 4000 });

    // Open shared inspector drawer, verify 1 of N queue, "Vu · sans accord", Contester modal, version guard, and Approve
    await cR1.locator('.cell-review-trigger').click();
    const inspector = page.locator('#ecoCellInspectorPanel');
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText(/Cellule \d+ sur 2/);
    expect(await inspector.innerText()).not.toMatch(/user_[0-9a-f-]{8,}/i);

    await inspector.getByRole('button', { name: 'Suivante ▶' }).click().catch(async () => {
      await inspector.getByRole('button', { name: '◀ Précédente' }).click();
    });

    // Click "Vu · sans accord" -> becomes seen while keeping Approuver & Contester
    await inspector.getByRole('button', { name: 'Vu · sans accord', exact: true }).click();
    await expect(inspector.getByRole('button', { name: 'Vu · accusé envoyé', exact: true })).toBeDisabled();
    await expect(inspector.getByRole('button', { name: /Approuver/ })).toBeVisible();
    await expect(inspector.getByRole('button', { name: 'Contester', exact: true })).toBeVisible();

    // Open accessible Contester modal (no window.prompt) on cR2 -> switches cell to dispute (red priority)
    await cR2.locator('.cell-review-trigger').click();
    await inspector.getByRole('button', { name: 'Contester', exact: true }).click();
    const reasonDialog = page.locator('.eco-financial-reason');
    await expect(reasonDialog).toBeVisible();
    await reasonDialog.locator('input').fill('Justificatif transport à vérifier');
    await reasonDialog.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(cR2).toHaveAttribute('data-review-tone', 'dispute', { timeout: 10000 });

    // Version-change guard banner when Beta modifies cR1 while Alpha's inspector is open on cR1
    await cR1.locator('.cell-review-trigger').click();
    await expect(inspector).toContainText('3 000 F CFA');
    await enterCell(pageB, '#meetingMatrix', serge1Id, r1.id, meeting.id, 3500, 'Mise à jour pendant inspection');
    await expect(inspector).toContainText('3 500 F CFA', { timeout: 10000 });
    await expect(inspector.locator('.eco-inspector-stale-alert')).toContainText('Nouvelle version reçue', { timeout: 10000 });

    // Approve both pending cells cleanly
    await inspector.getByRole('button', { name: 'Approuver la nouvelle version', exact: true }).click();
    await expect(cR1.locator('.cell-review-trigger')).toHaveCount(0, { timeout: 10000 });
    await cR2.locator('.cell-quick-approve').click();
    await expect(cR2.locator('.cell-quick-approve')).toHaveCount(0, { timeout: 10000 });
  } finally {
    await ctxB.close();
  }

  // Mobile 360x740 ergonomics + video capture
  const videoTmpDir = path.join('test-results', 'sessions-mobile-video');
  mkdirSync(videoTmpDir, { recursive: true });
  const mobileCtx = await browser.newContext({
    viewport: { width: 360, height: 740 },
    hasTouch: true,
    isMobile: true,
    recordVideo: { dir: videoTmpDir, size: { width: 360, height: 740 } }
  });
  let mobileVideo;
  try {
    const mobilePage = await mobileCtx.newPage();
    mobileVideo = mobilePage.video();
    mobilePage.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

    await mobilePage.goto(base);
    await expect.poll(() => mobilePage.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);
    await api(mobilePage, '/api/v1/auth/login', 'POST', { username: alphaUsername, password });
    await mobilePage.evaluate(id => localStorage.setItem('tontine.activeGroupId', id), groupId);
    await mobilePage.reload();
    await expect(mobilePage.locator('#authScreen')).toBeHidden({ timeout: 20000 });
    await mobilePage.locator('#sessionsNavBtn').click();
    await mobilePage.locator('#sessionsTabs button[data-session-tab="sheet"]').click();
    await expect(matrixCell(mobilePage, '#sessionsWorkspace', serge1Id, r1.id, meeting.id)).toBeVisible({ timeout: 20000 });

    // Check compact mobile topbar, nav, and sticky columns <= 110px
    const mobileGeom = await mobilePage.evaluate(() => {
      const topbarH = Math.round(document.querySelector('.topbar')?.getBoundingClientRect().height || 0);
      const navAfters = [...document.querySelectorAll('#mainNav .nav-btn b')].slice(0, 6).map(b => getComputedStyle(b, '::after')?.content);
      const numTh = document.querySelector('#sessionsWorkspace .canonical-financial-matrix thead th.member-number-column');
      const memTh = document.querySelector('#sessionsWorkspace .canonical-financial-matrix thead th:nth-child(2)');
      const firstCell = document.querySelector(`#sessionsWorkspace tr[data-membership-id] td[data-rubric-id]`);
      return {
        topbarH,
        navAfters,
        numW: numTh ? Math.round(numTh.getBoundingClientRect().width) : 0,
        memW: memTh ? Math.round(memTh.getBoundingClientRect().width) : 0,
        memRight: memTh ? Math.round(memTh.getBoundingClientRect().right) : 0,
        firstCellLeft: firstCell ? Math.round(firstCell.getBoundingClientRect().left) : 0
      };
    });
    expect(mobileGeom.topbarH).toBeLessThanOrEqual(92);
    expect(mobileGeom.navAfters.every(c => c === 'none')).toBe(true);
    expect(mobileGeom.numW + mobileGeom.memW).toBeLessThanOrEqual(110);

    // Toggle topbar collapse (84px -> 48px -> 84px) & member column expand/collapse
    await mobilePage.locator('#mobileTopbarToggle').click();
    const collapsedTopbarH = await mobilePage.evaluate(() => Math.round(document.querySelector('.topbar')?.getBoundingClientRect().height || 0));
    expect(collapsedTopbarH).toBeLessThan(mobileGeom.topbarH);
    await mobilePage.locator('#mobileTopbarToggle').click();
    const restoredTopbarH = await mobilePage.evaluate(() => Math.round(document.querySelector('.topbar')?.getBoundingClientRect().height || 0));
    expect(restoredTopbarH).toBe(mobileGeom.topbarH);

    await mobilePage.locator('#sessionsWorkspace .eco-member-col-toggle').click();
    await expect(mobilePage.locator('#sessionsWorkspace .canonical-financial-matrix')).toHaveClass(/member-col-expanded/);
    await mobilePage.locator('#sessionsWorkspace .eco-member-col-toggle').click();
    await expect(mobilePage.locator('#sessionsWorkspace .canonical-financial-matrix')).not.toHaveClass(/member-col-expanded/);

    // Focus Tontine cell -> keyboard dock appears with suggestion prefill (no auto-submit) and clean member name
    const mTontine = matrixCell(mobilePage, '#sessionsWorkspace', serge1Id, r3.id, meeting.id);
    await mTontine.scrollIntoViewIfNeeded();
    await mTontine.locator('.cell-target-input').focus();
    const dock = mobilePage.locator('#ecoMobileKeyboardDock');
    await expect(dock).toBeVisible();
    await expect(dock.locator('.eco-kb-context-label')).toHaveText(/^Serge Mbarga · Tontine 2 000/);

    const suggestBtn = dock.locator('.eco-kb-suggest-btn');
    await expect(suggestBtn).toBeVisible({ timeout: 8000 });
    await suggestBtn.click();
    await expect(mTontine.locator('.cell-target-input')).toHaveValue('2000');
    await expect(mTontine).not.toHaveAttribute('data-save-state', 'CONFIRMED');

    // Submit Serge Mbarga first cell -> then tap "↓ Suivant" in dock -> MUST trigger member synthesis gate
    const mSecours = matrixCell(mobilePage, '#sessionsWorkspace', serge1Id, r1.id, meeting.id);
    await mSecours.locator('.cell-target-input').focus();
    await mSecours.locator('.cell-target-input').fill('4000');
    await dock.locator('.eco-kb-validate').click();
    await settleWorkDialog(mobilePage, 'Validation mobile');
    await expect(mSecours).toHaveAttribute('data-save-state', 'CONFIRMED', { timeout: 12000 });

    // Confirm no clipping of focused cell beside sticky Membre
    const cellOverlapCheck = await mobilePage.evaluate((id) => {
      const memTh = document.querySelector('#sessionsWorkspace .canonical-financial-matrix thead th:nth-child(2)');
      const c = document.querySelector(`#sessionsWorkspace .matrix-cell-entry[data-rubric-id="${id}"]`);
      return {
        memRight: memTh ? Math.round(memTh.getBoundingClientRect().right) : 0,
        cellLeft: c ? Math.round(c.getBoundingClientRect().left) : 0
      };
    }, r1.id);
    expect(cellOverlapCheck.cellLeft).toBeGreaterThanOrEqual(cellOverlapCheck.memRight - 2);

    // Tap "↓ Suivant" -> member synthesis dialog MUST appear before entering Serge Mballa
    await mSecours.locator('.cell-target-input').focus();
    await dock.locator('.eco-kb-next-member').click();
    const workDialog = mobilePage.locator('.eco-work-dialog');
    await expect(workDialog).toBeVisible({ timeout: 8000 });
    await expect(workDialog).toContainText(/Synthèse du membre/);
    await workDialog.getByRole('button', { name: 'Valider la synthèse et continuer', exact: true }).click();
    await expect(workDialog).toHaveCount(0);

    // Next rubric & close dock
    await dock.locator('.eco-kb-next-rubric').click();
    await expect(dock).toBeVisible();
    await dock.locator('.eco-kb-close').click();
    await expect(dock).toBeHidden();
  } finally {
    await mobileCtx.close();
  }

  if (mobileVideo) {
    const rawVideoPath = await mobileVideo.path();
    mkdirSync(path.dirname(scratchVideoPath), { recursive: true });
    copyFileSync(rawVideoPath, scratchVideoPath);
    expect(statSync(scratchVideoPath).size).toBeGreaterThan(0);
  }

  const cspErrors = consoleErrors.filter(t => /Content Security Policy|CSP/i.test(t));
  expect(cspErrors, 'zero CSP console violations').toEqual([]);
});
