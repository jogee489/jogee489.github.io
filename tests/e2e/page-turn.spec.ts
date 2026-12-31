// The page turn between the main page and a case study. Chrome may drop a real view transition
// while a page is busy (the 3D desk starting up, or software rendering in CI), and the page then
// simply changes, so these tests don't wait for one. They check the decision PageTurn.astro makes,
// by replaying pagereveal with a stand-in transition after a real navigation, that the slide is
// in the stylesheet, and that reduced motion turns it off.
import { expect, test, type Page } from '@playwright/test';

const PATH = '/case-studies/rails-upgrade/';

test.beforeEach(async ({ page }) => {
  await page.route('https://api.github.com/**', route => route.fulfill({ json: [] }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

/** what PageTurn.astro does with a transition into the page that's showing */
const decide = (page: Page) =>
  page.evaluate(() => {
    const types = new Set<string>();
    let skipped = false;
    const e = new Event('pagereveal');
    Object.defineProperty(e, 'viewTransition', { value: { types, skipTransition: () => { skipped = true; } } });
    dispatchEvent(e);
    return { types: [...types], skipped };
  });

const scrollBehavior = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);

async function openCaseStudy(page: Page) {
  await page.goto('/');
  const link = page.locator('#experience').getByRole('link', { name: 'Case study' });
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page).toHaveURL(PATH);
}

test('going into the case study turns the page forward', async ({ page }) => {
  await openCaseStudy(page);
  expect(await decide(page)).toEqual({ types: ['forward'], skipped: false });
});

test('the link back to the main page turns it back', async ({ page }) => {
  await openCaseStudy(page);
  await page.locator('.cs-back a').click();
  await expect(page).toHaveURL('/#experience');
  expect(await decide(page)).toEqual({ types: ['back'], skipped: false });
});

test('the Back button turns it back too', async ({ page }) => {
  await openCaseStudy(page);
  await page.goBack();
  await expect(page).toHaveURL('/');
  expect(await decide(page)).toEqual({ types: ['back'], skipped: false });
});

test('the link back lands on Experience instead of gliding down from the top', async ({ page }) => {
  await openCaseStudy(page);
  await page.locator('.cs-back a').click();
  await expect(page).toHaveURL('/#experience');
  await expect(page.locator('#experience .job').first()).toBeInViewport();
  // Smooth scrolling turns on only at the visitor's first click or key press, so the browser's
  // jump to #experience, which can come as late as after the page has loaded, isn't animated
  await page.waitForLoadState('load');
  expect(await scrollBehavior(page)).toBe('auto');
});

test('links within the main page glide from the first click, unless motion is reduced', async ({ page }) => {
  await page.goto('/');
  expect(await scrollBehavior(page)).toBe('auto');
  await page.mouse.click(5, 5);
  expect(await scrollBehavior(page)).toBe('smooth');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await scrollBehavior(page)).toBe('auto');
});

test('any other navigation skips the transition', async ({ page }) => {
  await page.goto(PATH);
  await page.goto(PATH);
  expect(await decide(page)).toEqual({ types: [], skipped: true });
});

test('the slide is in the stylesheet, only for visitors who allow motion', async ({ page }) => {
  await page.goto(PATH);
  const css = await page.evaluate(() => {
    // the site's own sheets; the browser won't show another site's rules, such as Google Fonts'
    const own = [...document.styleSheets].filter(s => !s.href || s.href.startsWith(location.origin));
    const rules = own.flatMap(s => [...s.cssRules]);
    return {
      optIn: rules.some(r => r instanceof CSSMediaRule && r.conditionText.includes('prefers-reduced-motion: no-preference')
        && /@view-transition\s*\{\s*navigation: auto/.test(r.cssText)),
      keyframes: rules.filter(r => r instanceof CSSKeyframesRule).map(r => (r as CSSKeyframesRule).name).filter(n => n.startsWith('turn-')).sort(),
    };
  });
  expect(css).toEqual({ optIn: true, keyframes: ['turn-in', 'turn-out', 'turn-rise', 'turn-sink'] });
});

test('with reduced motion there is no transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    addEventListener('pagereveal', e => {
      (window as unknown as { turn: unknown }).turn = (e as Event & { viewTransition: unknown }).viewTransition;
    });
  });
  await openCaseStudy(page);
  expect(await page.evaluate(() => (window as unknown as { turn: unknown }).turn)).toBeNull();
});
