import { test, expect } from '@playwright/test';

const base = 'http://127.0.0.1:4173';

function luminance(rgbText) {
  const m = String(rgbText).match(/\d+(?:\.\d+)?/g);
  if (!m || m.length < 3) return 1;
  const [r, g, b] = m.slice(0, 3).map(v => {
    const s = Number(v) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('Lot 1 Canopée tables: night dark cells contrast >= 4.5, 1000px review wrapping, 8-digit totals, double family jump, 360px touch target', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(base + '/health', { waitUntil: 'domcontentloaded' });
  await page.setViewportSize({ width: 1000, height: 800 });

  await page.setContent(`<!doctype html>
  <html lang="fr">
  <head>
    <link rel="stylesheet" href="/styles.css">
    <link rel="stylesheet" href="/canopee.css">
  </head>
  <body class="eco-canopee eco-cockpit-shell ui-mode-visual" data-sheet-appearance="night">
    <div class="app-shell">
      <nav id="mainNav" class="side-nav"><button class="nav-btn active"><span>⌘</span><b>Centre</b></button></nav>
      <main class="content">
        <div id="toolbar" class="eco-smartgrid-toolbar"></div>
        <div id="wrap" class="canonical-financial-wrap" data-fitted="false" style="max-width:680px;overflow-x:auto">
          <table class="meeting-matrix canonical-financial-matrix" data-mode="meeting" data-fitted="false">
            <colgroup>
              <col class="financial-column-number" width="32">
              <col class="financial-column-identity" width="116">
              <col class="financial-column-rubric" width="132">
              <col class="financial-column-rubric" width="132">
              <col class="financial-column-rubric" width="132">
              <col class="financial-column-rubric" width="132">
              <col class="financial-column-rubric" width="132">
              <col class="financial-column-rubric" width="132">
              <col class="financial-column-total" width="108">
            </colgroup>
            <thead>
              <tr>
                <th class="member-number-column">N°</th>
                <th>Membre</th>
                <th scope="col" data-rubric-family="ordinary">Collation</th>
                <th scope="col" data-rubric-family="savings">Épargne</th>
                <th scope="col" data-rubric-family="solidarity">Secours</th>
                <th scope="col" data-rubric-family="tontine">Tontine 5000</th>
                <th scope="col" data-rubric-family="loan">Prêt</th>
                <th scope="col" data-rubric-family="repayment">Remboursement</th>
                <th>Total membre</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th class="member-number-column">1</th>
                <th><strong>Claire Ndongo</strong><small>Présidente</small></th>
                <td data-rubric-id="r1" data-rubric-family="ordinary">
                  <div class="matrix-cell-entry is-critical-conflict" data-save-state="CONFLICT">
                    <button class="cell-dictate" type="button">🎙</button>
                    <strong class="cell-current">12 345 678 F</strong>
                    <input class="cell-target-input" type="number" value="12345678">
                    <button class="cell-validate" type="button">✓</button>
                    <div class="cell-remote-review-actions">
                      <button type="button">Accepter la valeur</button>
                      <button type="button">Garder la mienne</button>
                    </div>
                  </div>
                </td>
                <td data-rubric-id="r2" data-rubric-family="savings"><div class="matrix-cell-entry"><strong class="cell-current">5 000 F</strong><input class="cell-target-input" type="number" value="5000"><button class="cell-validate" type="button">✓</button></div></td>
                <td data-rubric-id="r3" data-rubric-family="solidarity"><div class="matrix-cell-entry"><strong class="cell-current">1 000 F</strong><input class="cell-target-input" type="number" value="1000"><button class="cell-validate" type="button">✓</button></div></td>
                <td data-rubric-id="r4" data-rubric-family="tontine"><div class="matrix-cell-entry"><strong class="cell-current">5 000 F</strong><input class="cell-target-input" type="number" value="5000"><button class="cell-validate" type="button">✓</button></div></td>
                <td data-rubric-id="r5" data-rubric-family="loan"><div class="matrix-cell-entry"><strong class="cell-current is-negative">-20 000 F</strong><span class="cell-nature negative">Prêt</span><input class="cell-target-input" type="number" value="20000"><button class="cell-validate" type="button">✓</button></div></td>
                <td data-rubric-id="r6" data-rubric-family="repayment"><div class="matrix-cell-entry"><strong class="cell-current">4 000 F</strong><input class="cell-target-input" type="number" value="4000"><button class="cell-validate" type="button">✓</button></div></td>
                <td class="table-row-total"><button class="eco-number-source" type="button">12 345 678 F</button></td>
              </tr>
              <tr class="table-total-row">
                <th colspan="2">TOTAL COLONNES</th>
                <td>12 345 678 F</td><td>5 000 F</td><td>1 000 F</td><td>5 000 F</td><td>-20 000 F</td><td>4 000 F</td>
                <td class="table-grand-total">12 345 678 F</td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </div>
  </body>
  </html>`, { waitUntil: 'domcontentloaded' });

  await expect.poll(() => page.evaluate(() => {
    const tr = document.querySelector('tr.table-total-row');
    return tr ? getComputedStyle(tr).position : '';
  })).toBe('sticky');

  await page.evaluate(async () => {
    const { addFamilyJump, connectSheetNavigation } = await import('/src/smart-grid-view.js');
    const wrap = document.getElementById('wrap');
    const table = wrap.querySelector('table');
    const toolbar = document.getElementById('toolbar');
    connectSheetNavigation(wrap, table, toolbar, fr => fr, false);
    addFamilyJump(wrap, table, toolbar, fr => fr);
  });

  // 1. Night theme has real dark data cells and high contrast + focus/conflict cue.
  await page.locator('.cell-target-input').first().focus();
  const night = await page.evaluate(() => {
    const td = document.querySelector('td[data-rubric-id="r2"]');
    const input = document.querySelector('.cell-target-input');
    const conflictEntry = document.querySelector('.is-critical-conflict');
    const tdStyle = getComputedStyle(td);
    const inStyle = getComputedStyle(input);
    const cStyle = getComputedStyle(conflictEntry);
    const reviewBtns = [...document.querySelectorAll('.cell-remote-review-actions button')];
    const cellRect = conflictEntry.getBoundingClientRect();
    const btnsInside = reviewBtns.every(b => {
      const r = b.getBoundingClientRect();
      return r.right <= cellRect.right + 2 && r.width > 20;
    });
    const totalCell = document.querySelector('.table-grand-total');
    return {
      tdBg: tdStyle.backgroundColor,
      tdFg: tdStyle.color,
      inBg: inStyle.backgroundColor,
      inFg: inStyle.color,
      outlineWidth: parseFloat(cStyle.outlineWidth),
      outlineColor: cStyle.outlineColor,
      boxShadow: cStyle.boxShadow,
      btnsInside,
      totalWhiteSpace: getComputedStyle(totalCell).whiteSpace,
      totalStickyPos: getComputedStyle(document.querySelector('tr.table-total-row')).position
    };
  });
  expect(luminance(night.tdBg)).toBeLessThan(0.15);
  expect(contrastRatio(night.tdFg, night.tdBg)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(night.inFg, night.inBg)).toBeGreaterThanOrEqual(4.5);
  expect(night.outlineWidth).toBeGreaterThanOrEqual(3);
  expect(night.boxShadow).not.toBe('none');
  expect(night.btnsInside).toBe(true);
  expect(night.totalWhiteSpace).toBe('nowrap');
  expect(night.totalStickyPos).toBe('sticky');

  // 2. Double consecutive keyboard family jump via select.
  const jump = page.locator('select.rubric-family-jump');
  await jump.focus();
  await jump.selectOption('loan');
  const firstScroll = await page.locator('#wrap').evaluate(el => el.scrollLeft);
  expect(firstScroll).toBeGreaterThan(0);
  await jump.selectOption('ordinary');
  const secondScroll = await page.locator('#wrap').evaluate(el => el.scrollLeft);
  expect(secondScroll).toBeLessThan(firstScroll);

  // 3. Mobile 360px touch target >= 44px on visual and senior modes.
  await page.setViewportSize({ width: 360, height: 800 });
  const mobile = await page.locator('.cell-validate').first().boundingBox();
  expect(mobile.height).toBeGreaterThanOrEqual(44);
  expect(mobile.width).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
