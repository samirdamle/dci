import { expect, test } from '@playwright/test';

test.describe('multimodal narration', () => {
  test('records, draws ink marks, edits review draft, sends narration payload, and renders reply', async ({
    page,
  }) => {
    await page.goto('/?narrate=fake#/sales');
    const host = page.locator('dci-narration');
    await expect(host).toBeVisible();

    // Start recording (fake STT + stub mic)
    await host.getByRole('button', { name: 'Narrate' }).click();
    await expect(host.getByRole('button', { name: 'Stop' })).toBeVisible();

    // Switch to Draw mode via hotkey 'D'
    await page.keyboard.press('d');
    await expect(host.getByRole('button', { name: 'Draw (D)' })).toBeVisible();

    // Draw a circle over the top area of the page
    const cx = 360;
    const cy = 260;
    const r = 60;
    await page.mouse.move(cx + r, cy);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      await page.mouse.move(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    await page.mouse.up();

    // Stop recording -> Review draft state
    await host.getByRole('button', { name: 'Stop' }).click();
    const textarea = host.getByLabel('Narration transcript');
    await expect(textarea).toHaveValue('Summarize this deal and arrow');

    // Edit draft and send
    await textarea.fill('Summarize this circled area');
    await host.getByRole('button', { name: 'Send' }).click();

    // Verify streamed mock reply includes narration stats
    const reply = page.getByTestId('narration-reply');
    await expect(reply).toBeVisible();
    await expect(reply).toContainText(/Narration:.*5 words.*1 ink marks.*1 snapshot/);
  });

  test('masks private nodes and password inputs in wireframe snapshots', async ({ page }) => {
    await page.goto('/?narrate=fake#/sales');

    // Inject a private DCI node and a password input inside the CRM content root
    await page.evaluate(() => {
      const root = document.querySelector('[data-testid="crm-content"]') ?? document.body;
      const secret = document.createElement('div');
      secret.setAttribute('data-dci', JSON.stringify({ id: 'secret_ssn', private: true }));
      secret.textContent = 'TOP_SECRET_SSN';
      secret.style.cssText = 'position:fixed;left:40px;top:40px;width:120px;height:40px;';

      const pwd = document.createElement('input');
      pwd.type = 'password';
      pwd.value = 'hunter2';
      pwd.style.cssText = 'position:fixed;left:40px;top:100px;width:120px;height:30px;';

      root.append(secret, pwd);
    });

    const host = page.locator('dci-narration');
    await host.getByRole('button', { name: 'Narrate' }).click();
    await page.keyboard.press('d');
    await page.mouse.move(40, 40);
    await page.mouse.down();
    await page.mouse.move(180, 140);
    await page.mouse.up();
    await host.getByRole('button', { name: 'Stop' }).click();
    await host.getByRole('button', { name: 'Send' }).click();

    const reply = page.getByTestId('narration-reply');
    await expect(reply).toBeVisible();
    // Both the private node and password input must be counted as redacted (>= 2)
    await expect(reply).toContainText(/\(2 redacted\)|[2-9] redacted/);
    await expect(reply).not.toContainText('TOP_SECRET_SSN');
    await expect(reply).not.toContainText('hunter2');
  });
});
