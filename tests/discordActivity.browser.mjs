// Run with Vite started with VITE_DISCORD_CLIENT_ID=123456789012345678 VITE_APP_URL=https://web.example: npm run test:discord-activity.
// A fake Discord client answers the SDK's handshake and AUTHORIZE over postMessage (same-origin is in the SDK allow-list);
// API responses are fixtures, never production.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const BASE = process.env.DISCORD_TEST_URL || 'http://127.0.0.1:5173';
const OUT = process.env.DISCORD_TEST_OUTPUT || '/tmp/n3-discord-activity';
await mkdir(OUT, { recursive: true });
const fakeDiscord = () => {
  let n = 0;
  window.__authorize = [];
  window.__opened = [];
  window.addEventListener('message', event => {
    const [op, data] = Array.isArray(event.data) ? event.data : [];
    if (op === 0) window.postMessage([1, { cmd: 'DISPATCH', evt: 'READY', nonce: null, data: { v: 1, config: { api_endpoint: '//discord.com/api', environment: 'production' } } }], '*');
    if (op === 1 && data?.cmd === 'AUTHORIZE' && data.args) {
      window.__authorize.push(data.args);
      window.postMessage([1, { cmd: 'AUTHORIZE', evt: null, nonce: data.nonce, data: { code: 'code-' + (++n) } }], '*');
    }
    if (op === 1 && data?.cmd === 'OPEN_EXTERNAL_LINK' && data.args) {
      window.__opened.push(data.args.url);
      window.postMessage([1, { cmd: 'OPEN_EXTERNAL_LINK', evt: null, nonce: data.nonce, data: { opened: true } }], '*');
    }
  });
};
const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const user = (linked) => ({ id: '00000000-0000-0000-0000-000000000001', email: 'a@b.c', displayName: 'Phi', avatarUrl: null, role: 'USER', locale: 'vi-VN', timezone: 'Asia/Bangkok', createdAt: new Date().toISOString(), googleLinked: false, discordLinked: linked });
const browser = await chromium.launch();

// 1. Unlinked Discord user: chooser appears, Google hidden; "create" sends create=true with a fresh code.
{
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 900, height: 900 } });
  await page.addInitScript(fakeDiscord);
  const calls = [];
  await page.route('**/api/v1/auth/discord', route => {
    calls.push(JSON.parse(route.request().postData()));
    route.fulfill(calls.length === 1 ? json(409, { code: 'DISCORD_NOT_LINKED', message: 'not linked' }) : json(503, { code: 'DISCORD_DISABLED', message: 'Đăng nhập Discord chưa được cấu hình trên máy chủ.' }));
  });
  await page.goto(BASE + '/?frame_id=f1&instance_id=i1&platform=desktop');
  await page.getByText('Discord này chưa liên kết tài khoản học').waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500); await page.screenshot({ path: OUT + '/activity-unlinked.png' });
  assert.equal(await page.locator('iframe[src*="accounts.google.com"]').count(), 0);
  await page.getByRole('button', { name: /tạo tài khoản mới bằng Discord/ }).click();
  await page.getByText('Đăng nhập Discord chưa được cấu hình trên máy chủ.').waitFor();
  assert.deepEqual(calls.map(c => [c.code, c.create]), [['code-1', false], ['code-2', true]]);
  const args = await page.evaluate(() => window.__authorize);
  assert.deepEqual(args[0].scope, ['identify']);
  assert.equal(args[0].client_id, '123456789012345678');
  console.log('ok 1 unlinked chooser + create');
  await page.close();
}

// 2. Email sign-in inside Discord links the Discord user automatically.
{
  const page = await browser.newPage();
  await page.addInitScript(fakeDiscord);
  let linked = null;
  await page.route('**/api/v1/**', route => {
    const url = route.request().url();
    if (url.endsWith('/auth/discord')) return route.fulfill(json(409, { code: 'DISCORD_NOT_LINKED', message: 'x' }));
    if (url.endsWith('/auth/login')) return route.fulfill(json(200, { accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: user(false) }));
    if (url.endsWith('/users/me/discord')) { linked = JSON.parse(route.request().postData()); return route.fulfill(json(200, user(true))); }
    return route.fulfill(json(404, { message: 'stub' }));
  });
  await page.goto(BASE + '/?frame_id=f2&instance_id=i2&platform=desktop');
  await page.getByText('Discord này chưa liên kết tài khoản học').waitFor({ timeout: 20000 });
  await page.getByLabel('Email').fill('a@b.c');
  await page.locator('#auth-password').fill('password123');
  await page.locator('form.auth-form button.auth-submit').click();
  for (let i = 0; i < 50 && !linked; i++) await page.waitForTimeout(200);
  assert.ok(linked, 'link request sent');
  assert.match(linked.code, /^code-\d+$/);
  console.log('ok 2 email sign-in auto-links Discord');
  await page.close();
}

// 3. Google (or any method) through the browser: the Activity shows a code, opens the web page, and claims the session once approved.
{
  const page = await browser.newPage();
  await page.addInitScript(fakeDiscord);
  const claims = [];
  await page.route('**/api/v1/**', route => {
    const url = route.request().url();
    if (url.endsWith('/auth/discord')) return route.fulfill(json(409, { code: 'DISCORD_NOT_LINKED', message: 'x' }));
    if (url.endsWith('/auth/handoff')) return route.fulfill(json(200, { code: 'ABCD2345', secret: 'secret-1', expiresIn: 600 }));
    if (url.endsWith('/auth/handoff/claim')) {
      claims.push(JSON.parse(route.request().postData()));
      return claims.length < 2 ? route.fulfill({ status: 202 }) : route.fulfill(json(200, { accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: user(true) }));
    }
    return route.fulfill(json(404, { message: 'stub' }));
  });
  await page.goto(BASE + '/?frame_id=f3&instance_id=i3&platform=desktop');
  await page.getByRole('button', { name: 'Đăng nhập bằng Google hoặc cách khác' }).click({ timeout: 20000 });
  await page.getByText('ABCD-2345').waitFor();
  await page.screenshot({ path: OUT + '/activity-browser-code.png' });
  for (let i = 0; i < 50 && claims.length < 2; i++) await page.waitForTimeout(200);
  await page.getByText('Đang chờ xác nhận').waitFor({ state: 'detached', timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => window.__opened), ['https://web.example/discord-login?code=ABCD2345']);
  assert.deepEqual(claims[0], { code: 'ABCD2345', secret: 'secret-1', deviceName: 'Discord Activity' });
  assert.equal(await page.evaluate(() => localStorage.getItem('auth:refresh_token')), 'r');
  console.log('ok 3 browser sign-in claims the approved session');
  await page.close();
}

// 4. Normal web approval page: sign in (any method), then confirm the code.
{
  const page = await browser.newPage();
  let approved = null;
  await page.route('**/api/v1/**', route => {
    const url = route.request().url();
    if (url.endsWith('/auth/login')) return route.fulfill(json(200, { accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: user(false) }));
    if (url.endsWith('/users/me/handoff')) { approved = JSON.parse(route.request().postData()); return route.fulfill({ status: 204 }); }
    return route.fulfill(json(404, { message: 'stub' }));
  });
  await page.goto(BASE + '/discord-login?code=ABCD2345');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.getByLabel('Email').fill('a@b.c');
  await page.locator('#auth-password').fill('password123');
  await page.locator('dialog form.auth-form button.auth-submit').click();
  await page.getByRole('button', { name: 'Xác nhận đăng nhập vào Discord' }).click();
  await page.getByText('Quay lại Discord').waitFor();
  await page.screenshot({ path: OUT + '/web-discord-login-done.png' });
  assert.deepEqual(approved, { code: 'ABCD2345' });
  assert.equal(new URL(page.url()).pathname, '/discord-login');
  console.log('ok 4 web page approves the code');
  await page.close();
}

// 5. Normal web (no frame_id): Discord SDK is not loaded and no Discord panel.
{
  const page = await browser.newPage();
  const sdkRequests = [];
  page.on('request', r => { if (r.url().includes('embedded-app-sdk')) sdkRequests.push(r.url()); });
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: 'Đăng nhập' }).first().waitFor();
  assert.equal(await page.getByText('Đang đăng nhập bằng Discord').count(), 0);
  assert.equal(sdkRequests.length, 0);
  console.log('ok 5 plain web unaffected');
}
await browser.close();
