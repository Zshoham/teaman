import { test, expect, type Page } from '@playwright/test';

/**
 * Build-time-compiled diagram fences (src/lib/remark-fence-svg.mjs): the
 * example note at /notes/diagrams-as-code/ carries ```tikz, ```typst and ```d2
 * fence, which the production build must turn into inline, theme-aware SVG.
 * These tests run against the built site (playwright's webServer serves
 * `astro preview`), so they exercise the real compile → cache → embed path.
 */
const NOTE = '/notes/diagrams-as-code/';

const pageInk = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).color);

test('Pele renders Mermaid and follows the theme without replacing the SVG', async ({ page }) => {
  await page.goto('/notes/shipping-cadence/');
  const diagram = page.locator('.prose pre.mermaid').first();
  const svg = diagram.locator('svg');
  await expect(svg).toBeVisible();
  await expect(svg).toContainText('watch it land');
  await expect(svg).toHaveClass(/pele-flowchart/);
  const label = svg.locator('.pele-label').first();
  const ink = await label.evaluate(el => getComputedStyle(el).fill);
  const before = await svg.evaluate(el => el.outerHTML);

  await page.click('[data-theme-toggle]');
  await expect.poll(() => label.evaluate(el => getComputedStyle(el).fill)).not.toBe(ink);
  expect(await svg.evaluate(el => el.outerHTML)).toBe(before);
  await expect(svg).toContainText('watch it land');
  await expect(page.locator('.prose pre.mermaid-error')).toHaveCount(0);
});

test.describe('tikz fences', () => {
  test('compile to an inline svg with drawn geometry, leaving no code fence', async ({ page }) => {
    await page.goto(NOTE);
    const svg = page.locator('.prose svg.tikz-svg');
    await expect(svg).toBeVisible();
    // Real output, not an empty shell: the picture draws arrows as paths.
    expect(await svg.locator('path').count()).toBeGreaterThan(0);
    // The fence itself must be consumed — no highlighted tikz source left.
    expect(
      await page.locator('.prose pre code', { hasText: 'tikzpicture' }).count(),
    ).toBe(0);
  });

  test('labels get the page ink and the bundled Computer Modern webfonts', async ({ page }) => {
    await page.goto(NOTE);
    const label = page.locator('.prose svg.tikz-svg text').first();
    await expect(label).toBeVisible();
    // dvi2svg emits <text> without a fill attribute; the generated SVG root
    // supplies inherited ink without depending on the site's stylesheet.
    expect(await label.evaluate((el) => getComputedStyle(el).fill)).toBe(await pageInk(page));
    // The TeX font families referenced by the svg must actually be loaded
    // from the @font-face set global.css imports out of node-tikzjax.
    const family = await label.getAttribute('font-family');
    expect(family).toBeTruthy();
    const loaded = await label.evaluate(async (el) => {
      await document.fonts.ready;
      return document.fonts.check(`10px ${el.getAttribute('font-family')}`);
    });
    expect(loaded).toBe(true);
  });

  test('ink follows the light/dark toggle', async ({ page }) => {
    await page.goto(NOTE);
    const stroked = page.locator('.prose svg.tikz-svg [stroke="currentColor"]').first();
    await expect(page.locator('.prose svg.tikz-svg')).toBeVisible();

    const strokeColor = () => stroked.evaluate((el) => getComputedStyle(el).stroke);
    const before = await strokeColor();
    await page.click('[data-theme-toggle]');
    await expect.poll(strokeColor).not.toBe(before);
    // Not just "changed" — the ink must track the page foreground.
    expect(await strokeColor()).toBe(await pageInk(page));
  });
});

test.describe('typst fences', () => {
  test('compile to an inline svg carrying the typeset content', async ({ page }) => {
    await page.goto(NOTE);
    const svg = page.locator('.prose svg.typst-svg');
    await expect(svg).toBeVisible();
    // Typst embeds the source text alongside the glyphs (selection layer),
    // so the typeset words are really in the page, not a rasterized shadow.
    await expect(svg).toContainText(/\w/);
    const box = await svg.boundingBox();
    expect(box!.width).toBeGreaterThan(50);
    expect(box!.height).toBeGreaterThan(20);
  });
});

test('D2 compiles to visible SVG with architecture labels and geometry', async ({ page }) => {
  await page.goto(NOTE);
  const svg = page.locator('.prose > .diagram-scroll > svg.d2-svg').first();
  await expect(svg).toBeVisible();
  await expect(svg).toContainText('Teaman');
  expect(await svg.locator('path').count()).toBeGreaterThan(0);
  expect(await page.locator('.prose pre code', { hasText: 'engine.diagrams' }).count()).toBe(0);
  await page.click('[data-theme-toggle]');
  await expect(svg).toBeVisible();
  await expect(svg).toContainText('Teaman');
});

test('D2 plays the whole sequence on screen and prints only the final board', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(NOTE);
  const animation = page.locator('.prose svg[data-d2-animation]');
  await expect(animation).toBeVisible();
  const frames = animation.locator(':scope > g');
  await expect(frames.first()).toContainText('Review');
  await expect(frames.last()).toContainText('Search');
  const progress = page.locator('rect[class^="d2-progress-"]');
  await expect(progress).toHaveCSS('fill', await pageInk(page));
  await expect(frames.first()).toHaveCSS('animation-play-state', 'running');
  // Seek into each board's hold time so the test never races a transition.
  const seek = (ms: number) => animation.evaluate((element, time) => {
    for (const effect of element.getAnimations({ subtree: true })) {
      effect.pause();
      effect.currentTime = time;
    }
  }, ms);
  await seek(1000);
  await expect(frames.first()).toHaveCSS('clip-path', 'none');
  await expect(frames.last()).toHaveCSS('clip-path', 'inset(50%)');
  await seek(5000);
  await expect(frames.first()).toHaveCSS('clip-path', 'inset(50%)');
  await expect(frames.last()).toHaveCSS('clip-path', 'none');
  await expect(frames.last()).toBeVisible();

  // The first boxes are SVG <use> copies. Computed styles on their
  // definitions can be correct even when the browser paints them white.
  const image = await animation.screenshot();
  const fills = await frames.last().evaluate(async (frame, png) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + png;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const bounds = (frame as SVGElement).ownerSVGElement!.getBoundingClientRect();
    return Array.from(frame.querySelectorAll('.shape'), shape => {
      const box = shape.getBoundingClientRect();
      return Array.from(ctx.getImageData(box.left - bounds.left + 8, box.top - bounds.top + 8, 1, 1).data);
    });
  }, image.toString('base64'));
  expect(fills).toHaveLength(4);
  for (const fill of fills) expect(fill).toEqual(fills[3]);
  expect(fills[3][0]).toBeLessThan(100);

  await page.emulateMedia({ media: 'print' });
  await expect(frames.first()).toBeHidden();
  await expect(frames.last()).toBeVisible();
  await expect(frames.filter({ visible: true })).toHaveCount(1);
  await expect(progress).toBeHidden();
});

test('D2 shows the final board when the reader prefers reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(NOTE);
  const frames = page.locator('.prose svg[data-d2-animation] > g');
  await expect(frames.filter({ visible: true })).toHaveCount(1);
  await expect(frames.last()).toBeVisible();
  await expect(frames.last()).toHaveCSS('animation-name', 'none');
  await expect(frames.last()).toHaveCSS('clip-path', 'none');
  await expect(page.locator('rect[class^="d2-progress-"]')).toBeHidden();
});

for (const [language, paint, property] of [
  ['tikz', 'text', 'fill'],
  ['typst', '[fill="#e1bee7"]', 'fill'],
  // Page-palette D2 omits the canvas (N7); inspect a node's fill instead.
  ['d2', 'rect.fill-B6', 'fill'],
] as const) {
  test(`${language} embeds live theme rules; site choice overrides OS and print stays light`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => localStorage.setItem('vault-theme', 'light'));
    await page.goto(NOTE);
    const svg = page.locator(`.prose > .diagram-scroll > svg.${language}-svg`).first();
    await expect(svg).toBeVisible();
    const target = svg.locator(paint).first();
    const color = () => target.evaluate((element, prop) => getComputedStyle(element).getPropertyValue(prop), property);
    const light = await color();
    const markup = await svg.evaluate(element => element.outerHTML);
    await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Use dark theme');
    await page.click('[data-theme-toggle]');
    await expect.poll(color).not.toBe(light);
    if (language === 'typst') expect(await color()).toBe('rgb(59, 24, 65)');
    expect(await svg.evaluate(element => element.outerHTML)).toBe(markup);

    await page.emulateMedia({ media: 'print' });
    // D2 uses the site's palette on screen and its literal light palette in
    // print, where SVG/PDF consumers may not support CSS custom properties.
    const print = language === 'd2' ? 'rgb(247, 248, 254)' : language === 'tikz' ? 'rgb(0, 0, 0)' : light;
    await expect.poll(color).toBe(print);
    await page.emulateMedia({ media: 'screen' });
    await page.click('[data-theme-toggle]');
    await expect.poll(color).toBe(light);
  });

  test(`${language} SVG follows system preference when viewed on its own`, async ({ page }) => {
    await page.goto(NOTE);
    const svg = page.locator(`.prose > .diagram-scroll > svg.${language}-svg`).first();
    await expect(svg).toBeVisible();
    const markup = await svg.evaluate(element => new XMLSerializer().serializeToString(element));
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(`data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`);
    const target = page.locator(paint).first();
    const color = () => target.evaluate((element, prop) => getComputedStyle(element).getPropertyValue(prop), property);
    const light = await color();
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(color).not.toBe(light);
    await page.emulateMedia({ media: 'print' });
    await expect.poll(color).toBe(language === 'd2' ? 'rgb(247, 248, 254)' : light);
  });
}

test('no diagram renders as a compile-error notice', async ({ page }) => {
  await page.goto(NOTE);
  await expect(page.locator('.prose svg.tikz-svg')).toBeVisible();
  expect(await page.locator('.prose pre.diagram-error').count()).toBe(0);
});
