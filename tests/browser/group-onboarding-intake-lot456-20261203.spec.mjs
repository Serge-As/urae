import { test, expect } from '@playwright/test';

const base = process.env.ECO_WEBKIT_BASE_URL || 'http://127.0.0.1:4173';
const password = 'Synthetic-Intake-Lot456-2026!';
test.setTimeout(120_000);

test('Lots 4-6: Step 1 intake combines WhatsApp paste, register capture and guided voice into one unified draft without regressions', async ({ page }) => {
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('eco.window.session.v1'))).toMatch(/^[a-f0-9]{32}$/);
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 100000)}`;

  await page.evaluate(async ({ suffix, password }) => {
    const scope = sessionStorage.getItem('eco.window.session.v1');
    const r = await fetch('/api/v1/auth/register', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(scope ? { 'x-eco-window-id': scope } : {})
      },
      body: JSON.stringify({ username: `intake_${suffix}`, password, displayName: 'Fondatrice Intake' })
    });
    if (!r.ok) throw new Error('REGISTER_FAILED_' + r.status);
  }, { suffix, password });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#mainNav button[data-view="launch"]').first()).toBeVisible({ timeout: 15000 });
  await page.locator('#mainNav button[data-view="launch"]').first().click();

  // Verify all 3 modalities are visible inside Step 1 without touching Step 2+
  await expect(page.locator('#onboardingWhatsappBtn')).toBeVisible();
  await expect(page.locator('#onboardingRegisterBtn')).toBeVisible();
  await expect(page.locator('#onboardingVoiceBtn')).toBeVisible();

  // Lot 4: Paste WhatsApp session
  await page.locator('#onboardingWhatsappBtn').click();
  await page.locator('#whatsappPasteInput').fill('Séance 01/11/2026\n1. Maman Marie : 5100\n2. Papa Paul : 5000\nBénéficiaire : Maman Marie');
  await page.locator('#whatsappParseBtn').click();
  await expect(page.locator('#onboardingUnifiedPreview')).toContainText('Maman Marie');
  await expect(page.locator('#onboardingUnifiedPreview')).toContainText('Papa Paul');
  await expect(page.locator('#onboardingUnifiedPreview')).toContainText('5000 + 100 frais');

  // Lot 5: Register capture UI mounts with accessible 44px controls
  await page.locator('#onboardingRegisterBtn').click();
  await expect(page.locator('.register-capture-box')).toBeVisible();

  // Lot 6: Voice onboarding small-number warning (never auto-multiplies "5" to 5000)
  await page.locator('#onboardingVoiceBtn').click();
  const voiceInput = page.locator('#voiceOnboardingSection input[type="text"]');
  await voiceInput.fill('Cotisation Jeanne 5');
  await page.locator('#voiceOnboardingSection').getByRole('button', { name: 'Comprendre cette phrase' }).click();
  await expect(page.locator('#voiceOnboardingSection')).toContainText(/5 mille|5\s*000/);
  await page.locator('#voiceOnboardingSection').getByRole('button', { name: /Corriger vers 5\s*000/ }).click();
  await expect(page.locator('#onboardingUnifiedPreview')).toContainText('Jeanne');

  // Also test naming the group by voice and applying to Launch Wizard form
  await voiceInput.fill('Le groupe s’appelle Étoile Test');
  await page.locator('#voiceOnboardingSection').getByRole('button', { name: 'Comprendre cette phrase' }).click();
  await page.locator('#onboardingApplyFormBtn').click();
  await page.locator('#launchNextBtn').click();
  await expect(page.locator('#projectName')).toHaveValue('Étoile Test');
  await expect(page.locator('#groupKind')).toHaveValue('rotating_tontine');
});
