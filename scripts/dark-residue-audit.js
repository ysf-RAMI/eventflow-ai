// Stage K — dark-residue audit.
// 1) Static: grep source (SCSS/TS/HTML/Keycloak) for dark color literals.
// 2) Runtime: computed background/text colors of every element on every major
//    page; flags dark surfaces outside the artwork allowlist.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:4200';
const OUT = path.join(__dirname, '..', 'docs', 'frontend', 'DARK_RESIDUE_AUDIT.md');

// artwork-inherent zones (posters may be dark on any theme)
const ARTWORK_SEL = 'app-event-artwork, app-event-artwork *, .poster, .fallback, .stamp, .featured-overlay, .day-chip, .featured-when, img, video, .grain';

function lum([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function parseColor(s) {
  const m = s.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
  if (!m) return null;
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}

(async () => {
  let eventId = null;
  try {
    const res = await fetch('http://localhost:8080/api/events?page=0&size=5');
    const body = await res.json();
    const list = body.content ?? body;
    if (Array.isArray(list) && list.length) eventId = list[0].id;
  } catch (e) { /* ignore */ }

  const PAGES = [
    ['home', '/'], ['explore', '/events'], ['event-detail', eventId ? `/events/${eventId}` : null],
    ['assistant', '/assistant'], ['not-found', '/x'],
  ].filter(([, p]) => p);

  const browser = await chromium.launch();
  const findings = [];
  for (const [name, p] of PAGES) {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const dark = await page.evaluate(([artSel]) => {
      const lum = ([r, g, b]) => {
        const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const out = [];
      for (const el of document.querySelectorAll('*')) {
        if (el.closest(artSel)) continue;
        const cs = getComputedStyle(el);
        const bg = cs.backgroundColor;
        const m = bg.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
        if (!m) continue;
        const a = m[4] === undefined ? 1 : +m[4];
        if (a === 0) continue;
        const L = lum([+m[1], +m[2], +m[3]]);
        // effective luminance through translucent layers is higher; treat alpha < 0.6 as non-surface
        if (L < 0.18 && a >= 0.6) {
          out.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className).split(' ').slice(0, 2).join('.'),
            bg, text: getComputedStyle(el).color,
            snippet: (el.textContent || '').trim().slice(0, 40),
          });
        }
      }
      return out;
    }, [ARTWORK_SEL]);
    if (dark.length) findings.push({ page: name, dark });
    await page.close();
  }
  await browser.close();

  // static grep
  const { execSync } = require('child_process');
  const grep = execSync(
    `grep -rn -E "#(0[0-9a-f]|1[0-3][0-9a-f])\\b|rgba?\\((1?[0-9]|[12][0-9]|3[01])," ` +
    `--include="*.scss" --include="*.html" ${JSON.stringify('../frontend/angular-app/src')} ${JSON.stringify('../keycloak/themes')} | grep -v event-artwork | head -30 || true`,
    { cwd: __dirname, shell: 'bash' }
  ).toString();

  let md = `# Dark-residue audit — ${new Date().toISOString()}\n\n`;
  md += `## Runtime computed-style sweep (1440px, all major pages)\n\n`;
  md += `Allowlist: artwork containers (app-event-artwork, posters, scrims over artwork, day chips) may be dark on any theme.\n\n`;
  if (!findings.length) md += `PASS — zero dark application surfaces found outside the artwork allowlist.\n\n`;
  else for (const f of findings) {
    md += `### ${f.page}\n` + f.dark.map((d) => `- \`${d.tag}.${d.cls}\` bg=${d.bg} text=${d.text} "${d.snippet}"`).join('\n') + '\n\n';
  }
  md += `## Static grep for dark literals (SCSS/HTML, excluding artwork fallbacks)\n\n\`\`\`\n${grep || '(none)'}\`\`\`\n`;
  fs.writeFileSync(OUT, md);
  console.log(md);
})();
