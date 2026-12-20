import { test, expect, type Page } from '@playwright/test';

/**
 * Loads /daily/, follows the redirect to the latest week, and waits until the
 * page is interactive. A static build implements `Astro.redirect()` as a
 * meta-refresh page, so `page.goto('/daily/')` returns before the browser
 * navigates — wait for the URL to match the week-page shape.
 *
 * The week page is server-rendered, so its strip and archive toggle are on
 * screen well before the WeekStrip island hydrates: a click lands on markup
 * with no handler, and the strip's edge state is not set yet. The island's
 * effect sets `data-more-after` once it has committed, so wait for that.
 * Hydration can lag the URL by several hundred milliseconds — on a machine
 * with many system fonts the first layout alone takes ~250ms.
 */
async function gotoLatestWeek(page: Page): Promise<void> {
  await page.goto('/daily/');
  await expect(page).toHaveURL(/\/daily\/\d{4}-\d{2}-\d{2}\/$/);
  await expect(page.locator('[data-strip-chips]')).toHaveAttribute('data-more-after', /^(true|false)$/);
}

test.describe('daily notes', () => {
  test('the /daily/ index redirects to the most-recent week', async ({ page }) => {
    await gotoLatestWeek(page);
  });

  test('renders one day section per daily note in the week', async ({ page }) => {
    await gotoLatestWeek(page);
    const days = page.locator('[data-day]');
    expect(await days.count()).toBeGreaterThan(0);
  });

  test('marks the current week chip as active in the strip', async ({ page }) => {
    await gotoLatestWeek(page);
    const active = page.locator('[data-strip-chips] [data-current="true"]');
    await expect(active).toHaveCount(1);
  });

  test('day links skip missing entries and follow the reader through the week', async ({ page }) => {
    await page.goto('/daily/2026-04-26/');
    await expect(page.locator('[data-strip-chips]')).toHaveAttribute('data-more-after', /^(true|false)$/);
    const strip = page.getByRole('group', { name: 'Days this week' });
    await expect(strip.locator(':scope > *')).toHaveText(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    await expect(strip.getByRole('link')).toHaveCount(5);
    await expect(strip.locator('[aria-current="location"]')).toHaveText('Sun');

    const monday = strip.getByRole('link', { name: /Monday/ });
    await monday.press('Enter');
    await expect(page).toHaveURL(/#day-2026-04-27$/);
    await expect(monday).toHaveAttribute('aria-current', 'location');
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('#day-2026-04-27 h2')!.getBoundingClientRect().top >=
      document.querySelector('[data-week-strip]')!.getBoundingClientRect().bottom
    )).toBe(true);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(strip.locator('[aria-current="location"]')).toHaveText('Sat');
  });

  test('tall screens distinguish day links sharing the bottom scroll position', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1440 });
    await page.goto('/daily/2026-04-26/');
    await expect(page.locator('[data-strip-chips]')).toHaveAttribute('data-more-after', /^(true|false)$/);
    const strip = page.getByRole('group', { name: 'Days this week' });
    for (const day of ['Sunday', 'Saturday', 'Friday']) {
      const link = strip.getByRole('link', { name: new RegExp(day) });
      await link.click();
      await expect(link).toHaveAttribute('aria-current', 'location');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(strip.locator('[aria-current="location"]')).toHaveText('Sun');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(strip.locator('[aria-current="location"]')).toHaveText('Sat');
    await page.evaluate(() => window.scrollTo(0, 0));
    await strip.getByRole('link', { name: /Friday/ }).click();
    await expect(strip.locator('[aria-current="location"]')).toHaveText('Fri');
  });

  test('archive popover opens, closes on Escape, lists weeks with notes', async ({ page }) => {
    await gotoLatestWeek(page);

    const popover = page.locator('[data-archive-popover]');
    await expect(popover).toBeHidden();

    await page.click('[data-archive-toggle]');
    await expect(popover).toBeVisible();
    // Only the currently-visible month panel has rendered week-rows on-screen.
    await expect(popover.locator('.month .row-dot-on').first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
  });

  test('archive nav steps through months and disables at the bounds', async ({ page }) => {
    await gotoLatestWeek(page);
    await page.click('[data-archive-toggle]');

    const popover = page.locator('[data-archive-popover]');
    const visibleLabel = popover.locator('.month-label');
    const initialLabel = await visibleLabel.textContent();
    expect(initialLabel).toBeTruthy();

    // The "next" button should be disabled at the latest month after opening
    // on the most-recent week.
    await expect(popover.locator('[data-archive-next]')).toBeDisabled();

    await popover.locator('[data-archive-prev]').click();
    const afterPrev = await visibleLabel.textContent();
    expect(afterPrev).not.toBe(initialLabel);
  });

  test('prev-week button navigates to an earlier week', async ({ page }) => {
    await gotoLatestWeek(page);
    const startUrl = page.url();
    await page.click('[aria-label="Previous week"]');
    await expect(page).not.toHaveURL(startUrl);
    await expect(page.locator('[data-strip-chips] [data-current="true"]')).toHaveCount(1);
  });

  test('week strip scrolls with the mouse wheel and fades only the overflowing edges', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 720 });
    await gotoLatestWeek(page);
    const strip = page.locator('[data-strip-chips]');
    const metrics = () =>
      strip.evaluate((el) => ({
        left: el.scrollLeft,
        max: el.scrollWidth - el.clientWidth,
        before: el.dataset.moreBefore,
        after: el.dataset.moreAfter,
        scrollbar: getComputedStyle(el).scrollbarWidth,
      }));

    const start = await metrics();
    test.skip(start.max <= 0, 'example vault has too few weeks to overflow the strip');
    expect(start.scrollbar).toBe('none');

    // The newest week is active, so the strip opens scrolled to its end.
    expect(start.before).toBe('true');
    expect(start.after).toBe('false');

    await strip.hover();
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => (await metrics()).left).toBeLessThan(start.left);
    await expect.poll(async () => (await metrics()).after).toBe('true');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
