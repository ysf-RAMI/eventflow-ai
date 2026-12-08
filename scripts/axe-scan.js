// Accessibility (axe-core) scan — WCAG 2.0/2.1/2.2 A+AA.
// Scope: guest, customer, admin and Keycloak surfaces at desktop 1440 + mobile 390.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { APP, KEYCLOAK, authContext, waitSignedIn, adminFetch } = require('./lib/ef-auth');

const AXE = require.resolve('axe-core/axe.min.js');
const OUT = path.join(__dirname, '..', 'docs', 'frontend', 'ACCESSIBILITY_AXE_REPORT.md');

(async () => {
  let eventId = null;
  try {
    const res = await fetch('http://localhost:8080/api/events?page=0&size=5');
    const body = await res.json();
    const list = body.content ?? body;
    if (Array.isArray(list) && list.length) eventId = list[0].id;
  } catch (e) { /* ignore */ }

  let draftId = null;
  const browser = await chromium.launch();
  try {
    const res = await adminFetch(browser, '/api/events/manage');
    if (res.ok) {
      const events = await res.json();
      draftId = (events.find((e) => e.status === 'DRAFT') || {}).id || null;
    }
  } catch (e) { /* draft edit scan is skipped when unavailable */ }

  const scan = async (page, name) => {
    await page.addScriptTag({ path: AXE });
    const r = await page.evaluate(() =>
      window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag22aa'] },
        resultTypes: ['violations'],
      }),
    );
    return {
      page: name,
      violations: r.violations.map((x) => ({
        id: x.id, impact: x.impact, nodes: x.nodes.length, summary: x.help,
      })),
      passes: r.passes.length,
    };
  };

  const goto = async (page, url) => {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1000);
  };

  const results = [];
  for (const [label, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    // Guest
    let ctx = await browser.newContext({ viewport: { width: w, height: h } });
    let page = await ctx.newPage();
    for (const [name, p] of [['home', '/'], ['explore', '/events'], ['assistant', '/assistant'], ['not-found', '/definitely-not-a-page']]) {
      await goto(page, APP + p);
      results.push(await scan(page, `${name}-${label}`));
    }
    if (eventId) {
      await goto(page, `${APP}/events/${eventId}`);
      results.push(await scan(page, `event-detail-${label}`));
      await goto(page, `${APP}/events/${eventId}/seats`);
      results.push(await scan(page, `seat-select-${label}`));
    }
    await ctx.close();

    // Customer
    ctx = await authContext(browser, 'customer', { viewport: { width: w, height: h } });
    page = await ctx.newPage();
    for (const [name, p] of [['bookings', '/bookings'], ['account', '/account']]) {
      await goto(page, APP + p);
      await waitSignedIn(page, 'customer');
      results.push(await scan(page, `${name}-${label}`));
    }
    await ctx.close();

    // Admin
    ctx = await authContext(browser, 'admin', { viewport: { width: w, height: h } });
    page = await ctx.newPage();
    for (const [name, p] of [['admin-events', '/admin/events'], ['admin-editor', '/admin/events/new']]) {
      await goto(page, APP + p);
      await waitSignedIn(page, 'admin');
      results.push(await scan(page, `${name}-${label}`));
    }
    if (draftId) {
      await goto(page, `${APP}/admin/events/${draftId}/edit`);
      await waitSignedIn(page, 'admin');
      results.push(await scan(page, `admin-draft-edit-${label}`));
    }
    // artwork dialog
    await goto(page, `${APP}/admin/events`);
    await waitSignedIn(page, 'admin');
    if (await page.locator('button:has-text("Artwork")').count()) {
      await page.locator('button:has-text("Artwork")').first().click();
      await page.waitForTimeout(700);
      results.push(await scan(page, `artwork-dialog-${label}`));
    }
    await ctx.close();

    // Keycloak (themed pages)
    ctx = await browser.newContext({ viewport: { width: w, height: h } });
    page = await ctx.newPage();
    await goto(page, `${APP}/bookings`); // unauthenticated → KC login
    results.push(await scan(page, `keycloak-login-${label}`));
    await goto(page, `${KEYCLOAK}/realms/eventflow/protocol/openid-connect/registrations?client_id=eventflow-web&response_type=code&scope=openid&redirect_uri=${encodeURIComponent(APP)}`);
    results.push(await scan(page, `keycloak-registration-${label}`));
    await goto(page, `${KEYCLOAK}/realms/eventflow/login-actions/reset-credentials?client_id=eventflow-web`);
    results.push(await scan(page, `keycloak-forgot-password-${label}`));
    await ctx.close();
  }
  await browser.close();

  let md = `# Accessibility (axe-core) report — WCAG 2.0/2.1/2.2 A+AA\n\nRun: ${new Date().toISOString()} · axe-core on Playwright Chromium, desktop 1440px + mobile 390px.\nScope: guest (home, explore, event detail, assistant, not-found), customer (seat selection, bookings, account), admin (events, event editor, draft editor, artwork dialog), Keycloak (login, registration, forgot password) — authenticated states run with real signed-in sessions.\n\n`;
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
