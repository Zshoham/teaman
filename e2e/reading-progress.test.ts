import { test, expect } from '@playwright/test';

for (const path of ['/guides/using-this-system/adding-notes/', '/references/teaman-system/', '/notes/diagrams-as-code/']) {
  test(`reading progress follows the article on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto(path);
    const bar = page.getByRole('progressbar', { name: 'Document reading progress' });
    await expect(bar).toHaveAttribute('aria-valuenow', '0');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(bar).toHaveAttribute('aria-valuenow', '100');
  });
}
