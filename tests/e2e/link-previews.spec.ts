// Link previews: each page names a preview card that exists and is the size LinkedIn and Slack expect.
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/case-studies/rails-upgrade/'];

test.beforeEach(async ({ page }) => {
  await page.route('https://api.github.com/**', route => route.fulfill({ json: [] }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

for (const path of PAGES) {
  test(`${path} has a 1200×630 preview card`, async ({ page, request }) => {
    await page.goto(path);
    const meta = (property: string) => page.locator(`meta[property="${property}"]`);
    await expect(meta('og:url')).toHaveAttribute('content', `https://jjdorko.com${path}`);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    await expect(meta('og:image:alt')).toHaveAttribute('content', /\S/);

    const image = new URL((await meta('og:image').getAttribute('content'))!);
    expect(image.origin).toBe('https://jjdorko.com');
    // The live address can't be reached from the test, so fetch the same file from the local build
    const res = await request.get(image.pathname);
    expect(res.status()).toBe(200);
    const png = await res.body();
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    // A PNG's width and height sit at bytes 16 and 20 of its header
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    await expect(meta('og:image:width')).toHaveAttribute('content', '1200');
    await expect(meta('og:image:height')).toHaveAttribute('content', '630');
  });
}
