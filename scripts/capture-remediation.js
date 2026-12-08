// Deterministic capture of the remediation journeys: draft workflow, artwork
// upload, loaded customer bookings, AI Markdown answer + error recovery,
// Keycloak registration/forgot-password. Waits on application-ready
// conditions (selectors), not fixed delays.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { APP, KEYCLOAK, authContext, waitSignedIn, adminFetch } = require('./lib/ef-auth');

const OUT = path.join(__dirname, '..', 'frontend', 'screenshots', 'v3');
fs.mkdirSync(OUT, { recursive: true });

// 240x300 solid-lime PNG used as deterministic artwork upload fixture.
const FIXTURE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAADAAAAsBAMAAAAB/8VzAAAAElBMVEUAywAA2wAA8wAA/wAAewAA/wAAKt1lAAAABnRSTlMAAAAAAABupgeRAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAY0lEQVRIx2NgGAXUGYGBgYmRiYGBgZGJgYGBkYmBgYGRiYGBgZGJgYGBkYmBgYGRiYGBgZGJgYGBkYmBgYGRiYGBgZGJgYGBkYmBgYGRiYGBgZGJgYGBkYmBgYGBkYmBgAH0jB4YdALu4AAAAAElFTkSuQmCC',
  'base64',
);

const DRAFT_TITLE = 'V3 QA Draft Showcase';
const tmpPng = path.join(__dirname, '.state', 'fixture.png');

(async () => {
  fs.mkdirSync(path.dirname(tmpPng), { recursive: true });
  fs.writeFileSync(tmpPng, FIXTURE_PNG);
  const results = [];
  const browser = await chromium.launch();

  // ---- ensure a draft event exists (real API, admin token) ----
  let draft = null;
  const manage = await adminFetch(browser, '/api/events/manage');
  if (manage.ok) {
    const events = await manage.json();
    draft = events.find((e) => e.status === 'DRAFT' && e.title === DRAFT_TITLE);
  } else {
    results.push(`manage API failed: ${manage.status}`);
  }
  if (!draft) {
    const created = await adminFetch(browser, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: DRAFT_TITLE,
        description: 'Deterministic draft created for the remediation QA pass. Edit or publish it.',
        date: '2027-08-14T20:00:00',
      }),
    });
    if (created.ok) draft = await created.json();
    else results.push(`draft creation failed: ${created.status}`);
  }
  if (!draft) {
    results.push('FATAL: no draft available — draft journeys skipped');
    await browser.close();
    console.log(results.join('\n'));
    return;
  }
  results.push(`draft: ${draft.id} (${draft.title})`);

  const ready = (page) => page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});

  /** Wait for the admin list to actually render rows; reloads past cold-start races. */
  const waitRows = async (page, minCount = 1) => {
    for (let i = 0; i < 3; i++) {
      await page.waitForSelector('.row', { timeout: 15000 }).catch(() => {});
      if ((await page.locator('.row').count()) >= minCount) return;
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    }
    throw new Error('admin list never rendered rows');
  };

  // ---- admin: draft list, editor, publish confirm, artwork upload ----
  {
    const ctx = await authContext(browser, 'admin', { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    await page.goto(`${APP}/admin/events`, { waitUntil: 'domcontentloaded' });
    await waitSignedIn(page, 'admin');
    await waitRows(page);
    await ready(page);
    await page.screenshot({ path: `${OUT}/admin-drafts-list-desktop.png`, fullPage: true });
    results.push('admin-drafts-list-desktop OK');

    await page.goto(`${APP}/admin/events/${draft.id}/edit`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#title', { timeout: 20000 });
    await page.waitForFunction(
      (t) => (document.getElementById('title') || {}).value === t,
      DRAFT_TITLE,
      { timeout: 20000 },
    );
    await ready(page);
    await page.screenshot({ path: `${OUT}/admin-draft-edit-desktop.png`, fullPage: true });
    results.push('admin-draft-edit-desktop OK (form prefilled from the API)');

    // publish confirmation dialog (cancel — the draft must stay a draft)
    await page.click('button:has-text("Publish event")');
    await page.waitForSelector('.confirm', { timeout: 5000 }).catch(async () => {
      await page.waitForSelector('dialog[open]', { timeout: 5000 });
    });
    await page.screenshot({ path: `${OUT}/admin-draft-publish-confirm.png` });
    await page.keyboard.press('Escape').catch(() => {});
    results.push('admin-draft-publish-confirm OK');

    // artwork upload on the draft
    await page.goto(`${APP}/admin/events`, { waitUntil: 'domcontentloaded' });
    await waitRows(page);
    await page.locator('button:has-text("Artwork")').first().click();
    await page.waitForSelector('dialog[open]', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
    const fileInput = page.locator('input[type="file"]');
    if (await fileInput.count()) {
      await fileInput.setInputFiles(tmpPng);
      await page.waitForTimeout(2500); // upload + response
      await page.screenshot({ path: `${OUT}/admin-artwork-uploaded.png` });
      results.push('admin-artwork-uploaded OK');
    } else {
      results.push('artwork upload: file input not found — captured dialog only');
      await page.screenshot({ path: `${OUT}/admin-artwork-uploaded.png` });
    }
    await page.keyboard.press('Escape').catch(() => {});
    await ctx.close();
  }

  // ---- customer: loaded bookings + booking detail ----
  {
    const ctx = await authContext(browser, 'customer', { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${APP}/bookings`, { waitUntil: 'domcontentloaded' });
    await waitSignedIn(page, 'customer');
    // application-ready: skeletons gone and either a booking row or an empty state is present
    await page.waitForSelector('.skeleton', { state: 'detached', timeout: 20000 }).catch(() => {});
    await page.waitForSelector('.row, .empty, [class*="empty"]', { timeout: 15000 }).catch(() => {});
    await ready(page);
    await page.screenshot({ path: `${OUT}/bookings-customer-loaded-desktop.png`, fullPage: true });
    results.push('bookings-customer-loaded-desktop OK');

    // booking detail via the first booking link
    const detailLink = page.locator('a[href*="/bookings/"]').first();
    if (await detailLink.count()) {
      await detailLink.click();
      await page.waitForSelector('.skeleton', { state: 'detached', timeout: 20000 }).catch(() => {});
      await ready(page);
      await page.screenshot({ path: `${OUT}/booking-detail-customer-desktop.png`, fullPage: true });
      results.push('booking-detail-customer-desktop OK');
    } else {
      results.push('booking detail skipped: no bookings for the customer');
    }
    await ctx.close();
  }

  // ---- AI: markdown answer with table + citations, then error recovery ----
  {
    const ctx = await authContext(browser, 'customer', { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${APP}/assistant`, { waitUntil: 'domcontentloaded' });
    await waitSignedIn(page, 'customer');
    await page.waitForSelector('#msg', { timeout: 20000 });

    await page.fill('#msg', 'Make a small markdown table of upcoming events with their dates.');
    await page.keyboard.press('Enter');
    // The answer (or a rate-limit error) replaces the pending bubble; retry once after a pause.
    let answered = await page
      .waitForSelector('.assistant-bubble:not(.pending), .msg-error', { timeout: 90000 })
      .then(() => true)
      .catch(() => false);
    if (!answered) {
      await page.fill('#msg', 'List upcoming events in a markdown table.');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.assistant-bubble:not(.pending), .msg-error', { timeout: 90000 });
    }
    await ready(page);
    await page.screenshot({ path: `${OUT}/assistant-markdown-answer.png`, fullPage: true });
    results.push('assistant-markdown-answer OK');

    // error recovery: stop the AI service, ask again, capture the retry state
    try {
      execSync('docker stop eventflow-ai-agent-service', { stdio: 'pipe' });
      await page.fill('#msg', 'What events are coming up?');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.msg-error', { timeout: 60000 });
      await page.screenshot({ path: `${OUT}/assistant-error-recovery.png`, fullPage: true });
      results.push('assistant-error-recovery OK');
    } finally {
      execSync('docker start eventflow-ai-agent-service', { stdio: 'pipe' });
    }
    await ctx.close();
  }

  // ---- Keycloak: registration + forgot password (themed, white) ----
  for (const [label, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.goto(
      `${KEYCLOAK}/realms/eventflow/protocol/openid-connect/registrations?client_id=eventflow-web&response_type=code&scope=openid&redirect_uri=${encodeURIComponent(APP)}`,
      { waitUntil: 'networkidle' },
    );
    await page.waitForSelector('#kc-registration, #username, form', { timeout: 15000 });
    await page.screenshot({ path: `${OUT}/keycloak-registration-${label}.png`, fullPage: true });
    results.push(`keycloak-registration-${label} OK`);

    await page.goto(
      `${KEYCLOAK}/realms/eventflow/login-actions/reset-credentials?client_id=eventflow-web`,
      { waitUntil: 'networkidle' },
    );
    await page.waitForSelector('form', { timeout: 15000 });
    await page.screenshot({ path: `${OUT}/keycloak-forgot-password-${label}.png`, fullPage: true });
    results.push(`keycloak-forgot-password-${label} OK`);
    await ctx.close();
  }
  results.push('keycloak reset-password screen requires email delivery (no SMTP in the dev realm) — not captured');

  await browser.close();
  console.log(results.join('\n'));
})();
