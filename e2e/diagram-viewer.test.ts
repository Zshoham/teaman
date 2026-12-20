import { test, expect } from '@playwright/test';

for (const [note, selector] of [
  ['diagrams-as-code', '.diagram-scroll > svg.d2-svg'],
  ['shipping-cadence', 'pre.mermaid > svg'],
]) {
  test(`${note} expands a diagram, zooms, and restores focus and size`, async ({ page }) => {
    await page.goto(`/notes/${note}/`);
    const expand = page.getByRole('button', { name: 'Expand diagram' }).first();
    const drawing = page.locator(`main ${selector}`).first();
    await expect(drawing).toBeVisible();
    const original = await drawing.boundingBox();
    await expand.click();
    const viewer = page.getByRole('dialog', { name: 'Expanded diagram' });
    const enlarged = viewer.locator(selector);
    await expect(enlarged).toBeVisible();
    const fit = await enlarged.boundingBox();
    expect(fit!.width).toBeGreaterThan(original!.width);
    await viewer.getByRole('button', { name: 'Zoom in' }).click();
    expect((await enlarged.boundingBox())!.width).toBeGreaterThan(fit!.width);
    await viewer.getByRole('button', { name: 'Fit' }).click();
    expect((await enlarged.boundingBox())!.width).toBeCloseTo(fit!.width);
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await expect(expand).toBeFocused();
    await expect(drawing).toBeVisible();
    expect((await drawing.boundingBox())!.width).toBeCloseTo(original!.width);
  });
}

test('only hidden edges fade and slight overflow fits the column', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/notes/vault-architecture/');
  const box = page.locator('figure.content-figure > .diagram-scroll').first();
  await expect(box).toHaveAttribute('data-fade-right', '');
  await expect(box).not.toHaveAttribute('data-fade-left');
  await box.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  await expect(box).toHaveAttribute('data-fade-left', '');
  await expect(box).not.toHaveAttribute('data-fade-right');

  // The 40rem legibility floor is only slightly wider than this column.
  await page.setViewportSize({ width: 660, height: 800 });
  await expect.poll(() => box.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(box).toHaveCSS('mask-image', 'none');
});

test('expanding an SVG without a viewBox preserves the full drawing coordinates', async ({ page }) => {
  await page.goto('/notes/vault-architecture/');
  const figure = page.locator('figure.content-figure').first();
  const svg = figure.locator('svg.content-svg');
  await svg.evaluate(el => {
    el.removeAttribute('viewBox');
    el.setAttribute('width', '1200');
    el.setAttribute('height', '300');
  });
  expect((await svg.boundingBox())!.width).toBeLessThan(1200);
  await figure.getByRole('button', { name: 'Expand diagram' }).click();
  const viewer = page.getByRole('dialog', { name: 'Expanded diagram' });
  await expect(viewer.locator('svg.content-svg')).toHaveAttribute('viewBox', '0 0 1200 300');
  await page.keyboard.press('Escape');
  await expect(svg).toBeVisible();
  expect(await svg.getAttribute('viewBox')).toBeNull();
});
