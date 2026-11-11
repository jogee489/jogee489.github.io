// Draws the link preview images (Open Graph cards) that LinkedIn, Slack and others show when a
// page is shared, in the site's colours and fonts, and writes them to public/og/. Not part of the
// build: run it again after changing a card below, then commit the PNGs.
//
//   npm run og-images        (or node scripts/og-images.ts)
//
//   PLAYWRIGHT_CHROMIUM_PATH=<file>   use this Chromium instead of Playwright's own
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const OG_SIZE = { width: 1200, height: 630 };

// Each card's text. Keep a case study's card in step with its title and glance list.
const CARDS = [
  {
    out: 'public/og/home.png',
    kicker: 'jjdorko.com',
    title: 'JJ Dorko',
    lines: ['Software engineer in Osaka', 'Rails, Java and Linux · open to full-time roles and contract work'],
    big: true,
  },
  {
    out: 'public/og/case-studies/rails-upgrade.png',
    kicker: 'Case study · JJ Dorko',
    title: 'Upgrading a live school platform from Rails 4.2 to 7.1',
    lines: ['Ruby 2.5 / Rails 4.2 to Ruby 3.4 / Rails 7.1', '8,000+ unit tests, from none'],
    big: false,
  },
];

const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

const html = (c: (typeof CARDS)[number]) => `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; width: ${OG_SIZE.width}px; height: ${OG_SIZE.height}px; padding: 72px 80px;
    display: flex; flex-direction: column; justify-content: space-between;
    background: radial-gradient(ellipse at 85% 10%, rgb(233 164 64 / 0.16), transparent 55%), #12100d;
    color: #ebe4d7; font-family: 'Mona Sans', 'Helvetica Neue', Arial, sans-serif;
  }
  .kicker { font-size: 28px; font-weight: 500; color: #8f8676; }
  .kicker::before { content: ''; display: inline-block; width: 40px; height: 4px; margin: 0 18px 7px 0; background: #e9a440; }
  h1 {
    margin: 0; font-stretch: 118%; font-weight: 700; letter-spacing: -0.03em; line-height: 1.02;
    font-size: ${c.big ? 132 : 72}px; text-wrap: balance;
  }
  ul { margin: 28px 0 0; padding: 0; list-style: none; font-size: 32px; line-height: 1.4; color: #b8ae9e; }
</style></head>
<body>
  <div class="kicker">${esc(c.kicker)}</div>
  <div><h1>${esc(c.title)}</h1><ul>${c.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>
</body></html>`;

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: OG_SIZE });
for (const card of CARDS) {
  await page.setContent(html(card), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await mkdir(dirname(card.out), { recursive: true });
  await page.screenshot({ path: card.out });
  console.log(`wrote ${card.out}`);
}
await browser.close();
