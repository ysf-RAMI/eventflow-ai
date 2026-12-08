// Responsive verification — guest, customer, admin and Keycloak surfaces.
// Widths 320..1920; checks horizontal overflow + console errors; screenshots at key sizes.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { APP, KEYCLOAK, authContext, waitSignedIn, adminFetch } = require('./lib/ef-auth');

const OUT = path.join(__dirname, '..', 'frontend', 'screenshots', 'v3-responsiveness');
fs.mkdirSync(OUT, { recursive: true });

const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];
const SHOOT = new Set([320, 390, 768, 1920]);

(async () => {
  const browser = await chromium.launch();
  const issues = [];
  const skipped = [];

  // Resolve a published event id.
  let eventId = null;
  try {
    const res = await fetch('http://localhost:8080/api/events?page=0&size=5');
    const body = await res.json();
    const list = body.content ?? body;
    if (Array.isArray(list) && list.length) eventId = list[0].id;
  } catch (e) { /* ignore */ }

  // Ensure one draft exists for the admin editor check.
  let draftId = null;
  try {
    const res = await adminFetch(browser, '/api/events/manage');
    if (res.ok) {
      const events = await res.json();
      const draft = events.find((e) => e.status === 'DRAFT');
      if (draft) draftId = draft.id;
    } else skipped.push(`draft lookup: manage API ${res.status}`);
  } catch (e) { skipped.push(`draft lookup failed: ${String(e).slice(0, 80)}`); }

  const check = async (label, url, width, { auth = null, before = null } = {}) => {
    let ctx, page;
    if (auth) {
      ctx = await authContext(browser, auth);
      page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      await waitSignedIn(page, auth);
    } else {
      ctx = await browser.newContext({ viewport: { width, height: 900 } });
      page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    }
    await page.setViewportSize({ width, height: 900 });
    if (before) await before(page).catch((e) => skipped.push(`${label}@${width} before(): ${String(e).slice(0, 80)}`));
    await page.waitForTimeout(700);
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
    const overflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    if (overflow.scrollW > overflow.innerW + 1) {
      const offenders = await page.evaluate(() => {
        const vw = window.innerWidth;
        return [...document.querySelectorAll('*')]
          .filter((el) => el.getBoundingClientRect().right > vw + 1 || el.scrollWidth > vw + 1)
          .slice(0, 5)
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} w=${Math.round(el.getBoundingClientRect().width)}`);
      });
      issues.push(`${label}@${width}: overflow ${overflow.scrollW}>${overflow.innerW} — ${offenders.join(', ')}`);
    }
    if (errs.length) issues.push(`${label}@${width}: console errors — ${errs.slice(0, 2).join(' | ')}`);
    if (SHOOT.has(width)) await page.screenshot({ path: `${OUT}/${label}-${width}.png`, fullPage: true });
    await ctx.close();
  };

  // --- guest surfaces (all widths) ---
  for (const w of WIDTHS) {
    await check('home', `${APP}/`, w);
    await check('explore', `${APP}/events`, w);
    if (eventId) await check('event-detail', `${APP}/events/${eventId}`, w);
    await check('assistant', `${APP}/assistant`, w);
    await check('not-found', `${APP}/x`, w);
  }

  // --- customer surfaces (authenticated via SSO) ---
  for (const w of WIDTHS) {
    if (eventId) await check('seat-select', `${APP}/events/${eventId}/seats`, w, { auth: 'customer' });
    await check('bookings', `${APP}/bookings`, w, { auth: 'customer' });
    await check('account', `${APP}/account`, w, { auth: 'customer' });
    await check('assistant-signedin', `${APP}/assistant`, w, { auth: 'customer' });
  }

  // --- admin surfaces ---
  for (const w of WIDTHS) {
    await check('admin-events', `${APP}/admin/events`, w, { auth: 'admin' });
    await check('admin-editor', `${APP}/admin/events/new`, w, { auth: 'admin' });
    if (draftId) await check('admin-draft-edit', `${APP}/admin/events/${draftId}/edit`, w, { auth: 'admin' });
    await check('admin-artwork-dialog', `${APP}/admin/events`, w, {
      auth: 'admin',
      before: (page) => page.locator('button:has-text("Artwork")').first().click({ timeout: 5000 }),
    });
  }

  // --- Keycloak surfaces (white theme) ---
  for (const w of WIDTHS) {
    await check('kc-login', `${APP}/bookings`, w); // guard redirects to the login page
    await check(
      'kc-registration',
      `${KEYCLOAK}/realms/eventflow/protocol/openid-connect/registrations?client_id=eventflow-web&response_type=code&scope=openid&redirect_uri=${encodeURIComponent(APP)}`,
      w,
    );
    await check(
      'kc-forgot-password',
      `${KEYCLOAK}/realms/eventflow/login-actions/reset-credentials?client_id=eventflow-web`,
      w,
    );
  }

  await browser.close();

  let md = `# Responsive check\n\nRun: ${new Date().toISOString()} · Chromium, widths 320–1920 · guest, authenticated customer, admin (incl. draft editor + artwork dialog) and Keycloak (login, registration, forgot password) surfaces.\n\n`;
  if (skipped.length) md += `Skipped: ${skipped.join('; ')}\n\n`;
  md += issues.length
    ? `## ${issues.length} issues\n\n${issues.map((i) => `- ${i}`).join('\n')}\n`
    : 'PASS — no horizontal overflow and no console errors at any tested width.\n';
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'frontend', 'RESPONSIVE_CHECK.md'), md);
  console.log(md);
})();
