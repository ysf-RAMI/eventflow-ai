// V3 visual capture — desktop + mobile screenshots of every major page.
// Usage: node scripts/capture-v3.js [outputDir]
const { chromium } = require('playwright');

const BASE = 'http://localhost:4200';
const OUT = process.argv[2] || 'frontend/screenshots/v3';

const PAGES = [
  ['home', '/'],
  ['explore', '/events'],
  ['event-detail', null], // resolved dynamically from the catalog
  ['assistant', '/assistant'],
  ['bookings-guest', '/bookings'],
  ['account-guest', '/account'],
  ['admin-guest', '/admin/events'],
  ['not-found', '/definitely-not-a-page'],
];

const VIEWPORTS = [
  ['desktop', 1440, 900],
  ['mobile', 390, 844],
];

(async () => {
  const fs = require('fs');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const results = [];

  // Resolve a real event id from the gateway API for detail/seat pages.
  let eventId = null;
  try {
    const res = await fetch('http://localhost:8080/api/events?page=0&size=5');
    if (res.ok) {
      const body = await res.json();
      const list = body.content ?? body.events ?? body;
      if (Array.isArray(list) && list.length) eventId = list[0].id ?? list[0].eventId ?? null;
    }
  } catch (e) { results.push('event lookup failed: ' + e.message); }

  for (const [label, w, h] of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 200)));

    for (const [name, path] of PAGES) {
      if (name === 'event-detail' && !eventId) continue;
      const url = name === 'event-detail' ? `${BASE}/events/${eventId}` : BASE + path;
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch(async () => {
          await page.goto(url, { waitUntil: 'load', timeout: 30000 });
        });
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${OUT}/${name}-${label}.png`, fullPage: true });
        results.push(`${name}-${label} OK`);
      } catch (e) {
        results.push(`${name}-${label} FAILED: ${String(e).slice(0, 100)}`);
      }
    }
    // seat selection needs the event id too
    if (eventId) {
      try {
        await page.goto(`${BASE}/events/${eventId}/seats`, { waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${OUT}/seat-select-${label}.png`, fullPage: true });
        results.push(`seat-select-${label} OK`);
      } catch (e) { results.push(`seat-select-${label} FAILED: ${String(e).slice(0, 100)}`); }
    }
    if (errors.length) results.push(`console-${label}: ${errors.slice(0, 5).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
})();
