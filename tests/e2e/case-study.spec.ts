// The Rails upgrade case study: the ME Tech entry in Experience links to it, and it reads on a phone.
import { expect, test } from '@playwright/test';

const PATH = '/case-studies/rails-upgrade/';
// Markdown curls apostrophes, so match either kind
const SECTIONS = ['The problem', 'Constraints', 'Approach', 'Hardest problems', 'Results', /^What I[’']d do differently$/];

test.beforeEach(async ({ page }) => {
  await page.route('https://api.github.com/**', route => route.fulfill({ json: [] }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test('the ME Tech entry links to the case study, and only from Experience', async ({ page }) => {
  await page.goto('/');
  const job = page.locator('#experience .job[data-file="metech.txt"]');
  await job.scrollIntoViewIfNeeded();
  await expect(page.locator(`#experience a[href="${PATH}"]`)).toHaveCount(1);
  await expect(page.locator(`.side a[href*="case-studies"]`)).toHaveCount(0);
  await job.getByRole('link', { name: 'Case study' }).click();
  await expect(page).toHaveURL(PATH);
  await expect(page.locator('h1')).toHaveText('Upgrading a live school platform from Rails 4.2 to 7.1');
});

test('the case study renders every section and leads to Contact', async ({ page }) => {
  await page.goto(PATH);
  await expect(page).toHaveTitle(/^Upgrading a live school platform from Rails 4\.2 to 7\.1 · JJ Dorko$/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Rails 4\.2/);
  await expect(page.locator('.cs-context')).toHaveText('COO and technical lead, ME Tech · 2026');
  await expect(page.locator('.cs-glance li')).toHaveCount(3);
  await expect(page.locator('.cs-body h2')).toHaveText(SECTIONS);
  await expect(page.locator('.cs-body ol li')).toHaveCount(8);
  await page.locator('.cs-body').getByRole('link', { name: /^I[’']d like to hear about it$/ }).click();
  await expect(page).toHaveURL('/#contact');
});

test('the case study stays between 600 and 900 words', async ({ page }) => {
  await page.goto(PATH);
  const words = (await page.locator('.cs-body').innerText()).split(/\s+/).filter(Boolean).length;
  expect(words).toBeGreaterThanOrEqual(600);
  expect(words).toBeLessThanOrEqual(900);
});

test.describe('at phone width', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the page fits the screen with no sideways scroll', async ({ page }) => {
    await page.goto(PATH);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
    const size = await page.locator('.cs-body p').first().evaluate(p => parseFloat(getComputedStyle(p).fontSize));
    expect(size).toBeGreaterThanOrEqual(16);
  });
});
