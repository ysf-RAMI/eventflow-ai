// Shared authenticated-session helpers for the QA scripts.
// Credentials come from scripts/qa-credentials.json (git-ignored) — never commit them.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KEYCLOAK = 'http://localhost:8180';
const REALM = 'eventflow';
const CLIENT = 'eventflow-web';
const APP = 'http://localhost:4200';
const CRED_FILE = path.join(__dirname, '..', 'qa-credentials.json');
const STATE_DIR = path.join(__dirname, '.state');
fs.mkdirSync(STATE_DIR, { recursive: true });

function creds(role) {
  if (!fs.existsSync(CRED_FILE)) {
    throw new Error(
      `Missing ${CRED_FILE} — create it locally (git-ignored) with:\n` +
        `{"customer":{"username":"...","password":"..."},"admin":{"username":"...","password":"..."}}`,
    );
  }
  const c = JSON.parse(fs.readFileSync(CRED_FILE, 'utf8'))[role];
  if (!c) throw new Error(`No credentials for role "${role}" in qa-credentials.json`);
  return c;
}

const storagePath = (role) => path.join(STATE_DIR, `${role}-storage.json`);

/**
 * UI login through the EventFlow white Keycloak theme; persists SSO cookies
 * in a Playwright storageState so later contexts are authenticated on load.
 */
async function loginAndSave(browser, role) {
  const user = creds(role);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${APP}/bookings`, { waitUntil: 'domcontentloaded' }); // auth-guarded → redirects to Keycloak
  await page.waitForURL(/localhost:8180/, { timeout: 30000 });
  await page.fill('#username', user.username);
  await page.fill('#password', user.password);
  await page.click('#kc-login');
  await page.waitForURL(/localhost:4200/, { timeout: 30000 });
  await page.waitForTimeout(1500); // SPA restores the session via SSO
  fs.writeFileSync(storagePath(role), JSON.stringify(await ctx.storageState()));
  await ctx.close();
  return storagePath(role);
}

/** Authenticated context; logs in once per role then reuses SSO state. */
async function authContext(browser, role, options = {}) {
  const sp = storagePath(role);
  if (!fs.existsSync(sp)) await loginAndSave(browser, role);
  const ctx = await browser.newContext({ storageState: sp, ...options });
  return ctx;
}

/** Wait until the SPA has actually restored the authenticated session. */
async function waitSignedIn(page, role) {
  // Keycloak SSO runs on load; a signed-in header shows the account controls.
  const marker = role === 'admin' ? 'a:has-text("New event")' : 'a:has-text("My bookings")';
  await page.waitForSelector(marker, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
}

/**
 * Real admin access token via Authorization Code + PKCE, minted through the
 * browser login (direct grants are disabled on the eventflow-web client).
 * Used only for deterministic API setup (e.g. creating a draft event).
 */
async function getAdminToken(browser) {
  const user = creds('admin');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const redirect = `${APP}/callback-tmp`;
  const authUrl =
    `${KEYCLOAK}/realms/${REALM}/protocol/openid-connect/auth?client_id=${CLIENT}` +
    `&response_type=code&scope=openid&redirect_uri=${encodeURIComponent(redirect)}` +
    `&code_challenge=${challenge}&code_challenge_method=S256`;

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(authUrl, { waitUntil: 'domcontentloaded' });
  if (await page.locator('#username').count()) {
    await page.fill('#username', user.username);
    await page.fill('#password', user.password);
    await page.click('#kc-login');
  }
  await page.waitForURL(/\bcode=/, { timeout: 30000 });
  const code = new URL(page.url()).searchParams.get('code');
  await ctx.close();
  if (!code) throw new Error('Could not capture authorization code');

  const res = await fetch(`${KEYCLOAK}/realms/${REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirect,
      client_id: CLIENT,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) throw new Error(`Token exchange failed: ${res.status}`);
  return (await res.json()).access_token;
}

/** Gateway fetch with an admin bearer token. */
async function adminFetch(browser, path, options = {}) {
  const token = await getAdminToken(browser);
  const res = await fetch(`http://localhost:8080${path}`, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  });
  return res;
}

module.exports = { APP, KEYCLOAK, loginAndSave, authContext, waitSignedIn, getAdminToken, adminFetch };
