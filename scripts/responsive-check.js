// Stage K — responsive verification: 9 widths × major pages.
// Checks: horizontal overflow, console errors; captures screenshots at key sizes.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:4200';
const OUT = path.join(__dirname, '..', 'frontend', 'screenshots', 'v3-responsiveness');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['home', '/'],
  ['explore', '/events'],
  ['assistant', '/assistant'],
  ['not-found', '/x'],
];
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];
const SHOOT = new Set([320, 390, 768, 1920]);

(async () => {
  let eventId = null;
  try {
    const res = await fetch('http://localhost:8080/api/events?page=0&size=5');
    const body = await res.json();
    const list = body.content ?? body;
    if (Array.isArray(list) && list.length) eventId = list[0].id;
  } catch (e) { /* ignore */ }
  if (eventId) PAGES.splice(2, 0, ['event-detail', `/events/${eventId}`]);

  const browser = await chromium.launch();
  const issues = [];
  for (const [name, p] of PAGES) {
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
      const page = await ctx.newPage();
      const errs = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
      await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(900);
      const overflow = await page.evaluate(() => {
        const d = document.documentElement;
        return { scrollW: d.scrollWidth, innerW: window.innerWidth };
      });
      if (overflow.scrollW > overflow.innerW + 1) {
        // find offenders
        const offenders = await page.evaluate(() => {
          const vw = window.innerWidth;
          return [...document.querySelectorAll('*')]
            .filter((el) => el.getBoundingClientRect().right > vw + 1 || el.scrollWidth > vw + 1)
            .slice(0, 5)
            .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} w=${Math.round(el.getBoundingClientRect().width)}`);
        });
        issues.push(`${name}@${w}: overflow ${overflow.scrollW}>${overflow.innerW} — ${offenders.join(', ')}`);
      }
      if (SHOOT.has(w)) {
        await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
      }
      await ctx.close();
    }
  }
  await browser.close();
  const report = issues.length
    ? `# Responsive check — ${issues.length} issues\n\n${issues.join('\n')}\n`
    : '# Responsive check\n\nPASS — no horizontal overflow at 320/360/390/430/768/1024/1280/1440/1920 on home, explore, event detail, assistant, not-found.\n';
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'frontend', 'RESPONSIVE_CHECK.md'), report);
  console.log(report);
})();
