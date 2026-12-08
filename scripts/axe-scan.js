// Stage J — axe-core WCAG 2.2 AA scan of every major page (desktop + mobile).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const AXE = require.resolve('axe-core/axe.min.js');
const BASE = 'http://localhost:4200';
const OUT = path.join(__dirname, '..', 'docs', 'frontend', 'ACCESSIBILITY_AXE_REPORT.md');

const PAGES = [
  ['home', '/'],
  ['explore', '/events'],
  ['event-detail', null],
  ['assistant', '/assistant'],
  ['not-found', '/definitely-not-a-page'],
];

(async () => {
  // resolve an event id
  let eventId = null;
  try {
    const res = await fetch('http://localhost:8080/api/events?page=0&size=5');
    const body = await res.json();
    const list = body.content ?? body;
    if (Array.isArray(list) && list.length) eventId = list[0].id;
  } catch (e) { /* ignore */ }

  const browser = await chromium.launch();
  const results = [];
  for (const [label, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    for (const [name, p] of PAGES) {
      const url = name === 'event-detail' && eventId ? `${BASE}/events/${eventId}` : BASE + p;
      if (name === 'event-detail' && !eventId) continue;
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(1200);
      await page.addScriptTag({ path: AXE });
      const r = await page.evaluate(() => window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag22aa'] },
        resultTypes: ['violations'],
      }));
      const v = r.violations.map((x) => ({
        id: x.id, impact: x.impact, nodes: x.nodes.length,
        summary: x.help, helpUrl: x.helpUrl,
      }));
      results.push({ page: `${name}-${label}`, violations: v, passes: r.passes.length });
    }
    await ctx.close();
  }
  await browser.close();

  // report
  let md = `# Accessibility (axe-core) report — WCAG 2.0/2.1/2.2 A+AA\n\nRun: ${new Date().toISOString()} · engine axe-core on Playwright Chromium, desktop 1440px + mobile 390px.\n\n`;
  let total = 0;
  for (const r of results) {
    md += `## ${r.page} — ${r.violations.length} violation rules, ${r.passes} passing rules\n\n`;
    for (const v of r.violations) {
      total += v.nodes;
      md += `- **${v.id}** (${v.impact}, ${v.nodes} node${v.nodes > 1 ? 's' : ''}): ${v.summary}\n`;
    }
    md += '\n';
  }
  md += `Total violating nodes: ${total}\n`;
  fs.writeFileSync(OUT, md);
  console.log(md);
})();
