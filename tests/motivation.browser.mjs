// Reasons to come back: full pages that stay full, the gentle return, the sentence, the exam goal and bound books.
// Run: node tests/motivation.browser.mjs   (BASE_URL=http://localhost:5173 reuses a running dev server)
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = process.env.BASE_URL ? null : await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
let browser;
const NOW = new Date(2026, 11, 22, 10);
const day = ago => { const d = new Date(2026, 11, 22 - ago); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const studied = (ago, cardsReviewed = 12) => ({ date: day(ago), cardsReviewed, newCardsLearned: cardsReviewed, accuracy: 1, timeSpent: 5 });
try {
  await server?.listen();
  const base = process.env.BASE_URL ?? `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch();
  const errors = [];
  const open = async (seed, settings = {}) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(data => {
      sessionStorage.setItem('guest:session', '1');
      if (localStorage.getItem('seeded')) return;
      localStorage.setItem('seeded', '1');
      for (const [key, value] of Object.entries(data)) localStorage.setItem(`guest:${key}`, JSON.stringify(value));
    }, { target_level: 'N5', ...seed, n3_settings: { theme: 'light', autoPlayAudio: false, dailyGoal: 20, ...settings } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({ time: NOW });
    return page;
  };
  const stored = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(`guest:${key}`)), key);
  const stamps = page => page.locator('.today-mini b').count();
  // A 44px target: the points 21px around the centre still hit the control.
  const reachable = async locator => {
    await locator.scrollIntoViewIfNeeded();
    assert.ok(await locator.evaluate(node => {
      node.scrollIntoView({ block: 'center' });
      const box = node.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      return [[0, -21], [0, 21], [-21, 0], [21, 0]].every(([dx, dy]) => node.contains(document.elementFromPoint(x + dx, y + dy)));
    }), `44px target: ${await locator.innerText()}`);
  };
  const study = async (page, count) => {
    await page.locator('.study-session-card').waitFor({ timeout: 60000 });
    for (let i = 0; i < count; i++) {
      const before = ((await stored(page, 'guest_review_logs')) ?? []).length;
      await page.locator('.study-session-reveal').click();
      await page.getByRole('button', { name: /^3 · Tốt/ }).waitFor();
      await page.keyboard.press('4');
      await page.waitForFunction(n => JSON.parse(localStorage.getItem('guest:guest_review_logs') || '[]').length > n, before);
    }
    await page.getByRole('button', { name: 'Bỏ qua kiểm tra' }).click();
    await page.locator('.ms-seal').waitFor({ state: 'attached' });
  };

  // Away five days: five cards fill the page, and it is still full tomorrow when the goal is 20 again.
  const back = await open({ n3_study_days: [studied(5, 20), studied(6, 20)] });
  await back.goto(`${base}/today`);
  await back.getByRole('heading', { name: 'Mừng bạn quay lại.' }).waitFor({ timeout: 60000 });
  await back.getByText('Hôm nay viết 5 thẻ là kín trang. 2 trang bạn đã viết vẫn ở đây.').waitFor();
  assert.equal(await back.locator('.today-streak, .today-exam').count(), 0);
  assert.equal(await back.locator('.study-button-primary').count(), 1);
  await back.getByRole('button', { name: 'Học đủ 20 thẻ' }).waitFor();
  await back.getByRole('button', { name: 'Học 5 thẻ' }).click();
  await back.locator('.study-session-count', { hasText: '0 / 5' }).waitFor({ timeout: 60000 });
  assert.equal(await stored(back, 'short_day'), day(0));
  await study(back, 5);
  await back.getByText('Trang 3 của quyển 1, còn 17 trang nữa là đóng quyển.').waitFor();
  const read = back.locator('.session-read');
  await read.waitFor();
  assert.equal(await read.locator('u').count(), 1);
  const sentence = await read.locator('[lang="ja"]').first().innerText();
  assert.equal(await read.locator('[aria-live]').innerText(), '');
  await read.getByRole('button', { name: 'Xem nghĩa' }).click();
  assert.ok((await read.locator('[aria-live]').innerText()).length > 3);
  assert.equal(await read.locator('[lang="ja"]').first().innerText(), sentence);
  assert.ok((await stored(back, 'full_pages_v1')).includes(day(0)));
  await back.getByRole('button', { name: 'Về trang hôm nay', exact: true }).click();
  await back.getByText('Trang hôm nay đã kín. 5 thẻ').waitFor();
  assert.equal(await stamps(back), 3);
  await back.clock.setSystemTime(new Date(2026, 11, 23, 9));
  await back.reload();
  await back.getByRole('button', { name: 'Bắt đầu buổi học' }).waitFor({ timeout: 60000 });
  assert.equal(await stamps(back), 3);
  await back.getByText('Quyển 1, trang 3/20').waitFor();

  // Raising the goal in Settings before ever visiting Today, and typing through "4" on the way, loses nothing.
  const typed = await open({ n3_study_days: [studied(1), studied(2), studied(3, 4)] }, { dailyGoal: 10 });
  await typed.goto(`${base}/settings`);
  await typed.locator('#settings-tab-study').click();
  const input = typed.getByLabel('Mục tiêu mỗi ngày (thẻ)');
  await input.fill('');
  await input.pressSequentially('40');
  await input.press('Enter');
  assert.equal((await stored(typed, 'n3_settings')).dailyGoal, 40);
  assert.deepEqual(await stored(typed, 'full_pages_v1'), [day(2), day(1)]);

  // Signing in and transferring guest data takes the stamps, the exam goal and the level along.
  const moved = await open({ n3_study_days: [studied(1, 25)], full_pages_v1: [day(9)], exam_goal: { level: 'N4', sitting: '2027-07' }, target_level: 'N4' });
  const state = { revision: 0, bookmarks: [], srsCards: [], studyDays: [] };
  await moved.context().route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    const reply = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/auth/me') return reply({ id: 'A', email: 'a@example.com', displayName: 'A' });
    if (path === '/users/me/learning') return reply(state);
    if (path === '/users/me/learning/guest') return reply({ state, bookmarksCreated: 0, srsCreated: 0, srsSkipped: 0, activitiesMerged: 1 });
    if (path === '/users/me/settings') return reply({ theme: 'light', dailyGoal: 20 });
    return reply({ content: [], fonts: [], limits: {} });
  });
  await moved.addInitScript(() => {
    sessionStorage.removeItem('guest:session');
    for (const key of ['auth:access_token', 'auth:refresh_token', 'auth:session_id']) localStorage.setItem(key, 'A');
  });
  await moved.goto(`${base}/settings`);
  await moved.locator('#settings-tab-account').click({ timeout: 60000 });
  await moved.getByLabel(/Tôi xác nhận dữ liệu này thuộc về tôi/).first().check();
  await moved.getByRole('button', { name: 'Chuyển dữ liệu vào tài khoản' }).click();
  await moved.waitForFunction(() => localStorage.getItem('user:A:exam_goal'));
  const account = await moved.evaluate(() => ['full_pages_v1', 'exam_goal', 'target_level'].map(key => JSON.parse(localStorage.getItem(`user:A:${key}`))));
  assert.deepEqual(account, [[day(9), day(1)], { level: 'N4', sitting: '2027-07' }, 'N4']);

  // Raising the daily goal takes no stamp back.
  const raised = await open({ n3_study_days: [studied(1), studied(2), studied(3, 4)] }, { dailyGoal: 10 });
  await raised.goto(`${base}/today`);
  await raised.locator('.today-mini b').first().waitFor({ timeout: 60000 });
  assert.equal(await stamps(raised), 2);
  await raised.evaluate(() => localStorage.setItem('guest:n3_settings', JSON.stringify({ theme: 'light', dailyGoal: 30 })));
  await raised.reload();
  await raised.getByText('Quyển 1, trang 2/20').waitFor({ timeout: 60000 });
  assert.equal(await stamps(raised), 2);

  // Exam goal: set, kept over a reload, changed, removed. The study level does not move.
  const exam = await open({ n3_study_days: [studied(1)] }, { dailyGoal: 10 });
  await exam.goto(`${base}/today`);
  await exam.getByRole('button', { name: 'Đặt mục tiêu thi JLPT' }).waitFor({ timeout: 60000 });
  await reachable(exam.getByRole('button', { name: 'Đặt mục tiêu thi JLPT' }));
  await exam.getByRole('button', { name: 'Đặt mục tiêu thi JLPT' }).click();
  const dialog = exam.getByRole('dialog', { name: 'Mục tiêu thi JLPT' });
  assert.ok(await dialog.getByRole('radio', { name: 'N5' }).isChecked());
  await dialog.getByRole('radio', { name: 'N4' }).check();
  await dialog.getByRole('radio', { name: 'Tháng 12/2027' }).check();
  await dialog.getByRole('button', { name: 'Lưu mục tiêu' }).click();
  await exam.getByRole('heading', { name: 'JLPT N4, tháng 12/2027' }).waitFor();
  await exam.reload();
  await exam.getByRole('heading', { name: 'JLPT N4, tháng 12/2027' }).waitFor({ timeout: 60000 });
  assert.match(await exam.locator('.today-exam').innerText(), /còn \d+ tuần[\s\S]*thẻ N5 đến N4/);
  await reachable(exam.getByRole('button', { name: 'Đổi mục tiêu thi' }));
  await exam.getByRole('button', { name: 'Đổi mục tiêu thi' }).click();
  await dialog.getByRole('radio', { name: 'Tháng 7/2027' }).check();
  await dialog.getByRole('button', { name: 'Lưu mục tiêu' }).click();
  assert.deepEqual(await stored(exam, 'exam_goal'), { level: 'N4', sitting: '2027-07' });
  assert.equal(await stored(exam, 'target_level'), 'N5');
  await exam.getByRole('button', { name: 'Đổi mục tiêu thi' }).click();
  await dialog.getByRole('button', { name: 'Bỏ mục tiêu' }).click();
  await exam.getByRole('button', { name: 'Đặt mục tiêu thi JLPT' }).waitFor();
  await exam.evaluate(() => localStorage.setItem('guest:exam_goal', JSON.stringify({ level: 'N4', sitting: '2026-07' })));
  await exam.reload();
  await exam.getByText('Kỳ thi tháng 7/2026 đã qua.').waitFor({ timeout: 60000 });
  await reachable(exam.getByRole('button', { name: 'Chọn kỳ mới' }));
  // N2 has no vocabulary here, and says so.
  await exam.evaluate(() => localStorage.setItem('guest:exam_goal', JSON.stringify({ level: 'N2', sitting: '2027-07' })));
  await exam.reload();
  await exam.getByText('SỔ NHẬT chưa có thẻ từ vựng N2, bạn cần học thêm nguồn khác.').waitFor({ timeout: 60000 });

  // The 20th page binds the first book, which then stands on the shelf.
  const full = await open({ n3_study_days: [studied(1, 5)], full_pages_v1: Array.from({ length: 19 }, (_, i) => day(19 - i)) }, { dailyGoal: 5 });
  await full.goto(`${base}/session`);
  await study(full, 5);
  const leave = full.getByRole('button', { name: 'Về trang hôm nay', exact: true });
  const before = await leave.boundingBox();
  await full.getByRole('heading', { name: 'Bạn vừa đóng quyển 1' }).waitFor();
  await full.getByText('Kín trang hôm nay. 20 trang, từ 3/12 đến 22/12.').waitFor();
  await full.getByRole('img', { name: 'Quyển 1, 20 trang, từ 3/12 đến 22/12' }).waitFor();
  assert.equal((await leave.boundingBox()).y, before.y, 'the buttons stay put');
  assert.equal(await full.locator('.ms-sheet').isVisible(), false);
  await reachable(full.getByRole('button', { name: 'Xem kệ sổ' }));
  await full.goto(`${base}/progress`);
  await full.getByRole('img', { name: 'Quyển 1, 20 trang, từ 3/12 đến 22/12' }).waitFor({ timeout: 60000 });
  await full.getByRole('img', { name: 'Quyển 2, 0 trên 20 trang' }).waitFor();
  // A second session the same day does not bind it again.
  await full.goto(`${base}/session`);
  await study(full, 5);
  await full.getByText('Trang 20 của quyển 1, quyển đã đủ.').waitFor();
  assert.equal(await full.getByRole('heading', { name: 'Bạn vừa đóng quyển 1' }).count(), 0);

  assert.deepEqual(errors, []);
  console.log('motivation: ok');
} finally {
  await browser?.close();
  await server?.close();
}
