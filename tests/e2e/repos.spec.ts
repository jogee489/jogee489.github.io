// The repo strip under "Everything else on GitHub": it drifts on its own, scrolls by hand
// (arrows, mouse drag, trackpad) and enlarges the card under the pointer.
import { expect, test, type Locator, type Page } from '@playwright/test';

const repo = (name: string) => ({
  name, full_name: `jogee489/${name}`, html_url: `https://github.com/jogee489/${name}`, fork: false, default_branch: 'main',
});
const MANY = Array.from({ length: 12 }, (_, i) => repo(`repo-${i + 1}`));

async function load(page: Page, repos = MANY, still = false) {
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('https://api.github.com/**', route => route.fulfill({ json: repos }));
  await page.route('https://raw.githubusercontent.com/**', route => route.fulfill({ status: 404 }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  await page.route('https://github.com/**', route => route.fulfill({ body: 'repo' }));
  await page.goto('/');
  await page.locator('#repos').scrollIntoViewIfNeeded();
}

const strip = (page: Page) => page.locator('#repo-strip');
const scrollLeft = (page: Page) => strip(page).evaluate(el => el.scrollLeft);
/** card width plus gap, and the width of one copy of the list */
const sizes = (page: Page) => strip(page).evaluate(el => {
  const [a, b] = el.querySelectorAll<HTMLElement>('.repo');
  const pitch = b.offsetLeft - a.offsetLeft;
  return { pitch, span: pitch * (el.querySelectorAll('.repo').length / 3) };
});

/** Moves the pointer onto a card as it is now. hover() waits for its target to hold still, and
    while the strip drifts it retries by scrolling the page to the card again, which can move the
    whole page and leave earlier measurements stale. */
async function pointAt(page: Page, card: Locator) {
  const b = (await card.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
}

// With reduced motion the strip doesn't drift and the arrows jump, so positions are exact
test.describe('without motion', () => {
  test('the arrows scroll by whole cards, both ways, and loop', async ({ page }) => {
    await load(page, MANY, true);
    const { pitch, span } = await sizes(page);
    const start = await scrollLeft(page);
    expect(start).toBe(span);  // the first card of the middle copy is on the left

    await page.getByRole('button', { name: 'Scroll repos forward' }).click();
    const fwd = await scrollLeft(page);
    expect(fwd - start).toBeGreaterThan(0);
    expect((fwd - start) % pitch).toBeCloseTo(0, 0);

    await page.getByRole('button', { name: 'Scroll repos back' }).click();
    expect(await scrollLeft(page)).toBe(start);

    // Going back from the first card wraps to the end instead of stopping
    await page.getByRole('button', { name: 'Scroll repos back' }).click();
    const back = await scrollLeft(page);
    expect(back).toBeGreaterThanOrEqual(span);
    expect(back).toBeLessThan(span * 2);
  });

  test('dragging scrolls the strip and does not open a repo', async ({ page }) => {
    await load(page, MANY, true);
    const before = await scrollLeft(page);
    const box = (await strip(page).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, y, { steps: 8 });
    await page.mouse.move(box.x + box.width * 0.3, y, { steps: 8 });
    await page.mouse.up();
    const moved = (await scrollLeft(page)) - before;
    expect(moved).toBeCloseTo(box.width * 0.4, -1);
    expect(page.context().pages()).toHaveLength(1);
  });

  test('a click still opens the repo', async ({ page }) => {
    await load(page, MANY, true);
    const popup = page.waitForEvent('popup');
    await page.locator('.repo:not([aria-hidden])').first().click();
    expect((await popup).url()).toBe('https://github.com/jogee489/repo-1');
  });
});

test('the strip drifts on its own and stops under the pointer', async ({ page }) => {
  await load(page);
  const a = await scrollLeft(page);
  // Headless software rendering manages only a few frames a second, so allow it time
  await expect.poll(() => scrollLeft(page), { timeout: 15_000 }).toBeGreaterThan(a + 2);

  await pointAt(page, page.locator('.repo:not([aria-hidden])').nth(1));
  await page.waitForTimeout(300);
  const b = await scrollLeft(page);
  await page.waitForTimeout(1500);
  expect(await scrollLeft(page)).toBe(b);
});

test('a hovered card at the faded edge grows away from it and stays inside the strip', async ({ page }) => {
  // Without motion the strip holds still, so the card can be placed exactly
  await load(page, MANY, true);
  // A card in the middle copy, scrolled so its right side sits just inside the faded edge
  const i = MANY.length + 5;
  await strip(page).evaluate((el, i) => {
    const c = el.querySelectorAll<HTMLElement>('.repo')[i];
    el.scrollLeft = c.offsetLeft + c.offsetWidth - el.clientWidth + 4;
  }, i);
  const card = page.locator('.repo').nth(i);
  // How far each side of the card is from the same side of the strip, measured in one go so a
  // page scroll can't skew it; positive means outside the strip
  const overhang = () => page.evaluate(i => {
    const s = document.querySelector('#repo-strip')!.getBoundingClientRect();
    const c = document.querySelectorAll('.repo')[i].getBoundingClientRect();
    return { top: s.top - c.top, right: c.right - s.right, bottom: c.bottom - s.bottom };
  }, i);
  const before = await overhang();

  await pointAt(page, card);
  const grown = () => card.evaluate(c => c.getBoundingClientRect().width / c.offsetWidth);
  await expect.poll(grown).toBeCloseTo(1.3, 2);

  const after = await overhang();
  // It grows to the left, into view, instead of further under the fade
  expect(after.right).toBeLessThanOrEqual(before.right + 1);
  expect(after.top).toBeLessThanOrEqual(1);
  expect(after.bottom).toBeLessThanOrEqual(1);
});

test('a short list sits still and shows each repo once', async ({ page }) => {
  await load(page, MANY.slice(0, 2));
  await expect(page.locator('.repo')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Scroll repos forward' })).toHaveCount(0);
});
