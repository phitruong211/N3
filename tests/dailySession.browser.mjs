// The guided day at /session: study, check, stamp, come back for the timed cards.
// Run: node tests/dailySession.browser.mjs   (BASE_URL=http://localhost:5173 reuses a running dev server)
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = process.env.BASE_URL ? null : await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
let browser;
try {
  await server?.listen();
  const base = process.env.BASE_URL ?? `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch();
  const errors = [];
  const open = async (settings = {}) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(extra => {
      sessionStorage.setItem('guest:session', '1');
      localStorage.setItem('guest:n3_settings', JSON.stringify({ theme: 'light', autoPlayAudio: false, dailyGoal: 5, ...extra }));
    }, settings);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install();
    return page;
  };
  const stored = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), key);
  const cards = async page => (await Promise.all(['vocab', 'kanji', 'grammar'].map(kind => stored(page, `guest:srs_cards_${kind}_v1`)))).flat();
  const logs = page => stored(page, 'guest:guest_review_logs');
  const today = async page => (await stored(page, 'guest:n3_study_days'))[0];
  // Reveal, rate, and wait until that review is stored.
  const rate = async (page, key) => {
    const before = (await logs(page)).length;
    await page.locator('.study-session-reveal').click();
    await page.getByRole('button', { name: /^3 · Tốt/ }).waitFor();
    await page.keyboard.press(key);
    await page.waitForFunction(n => JSON.parse(localStorage.getItem('guest:guest_review_logs') || '[]').length > n, before);
  };
  const step = page => page.locator('.session-steps [aria-current="step"]').innerText();
  const summary = page => page.locator('.session-summary');

  const page = await open();
  await page.goto(`${base}/session`);
  await page.locator('.study-session-card').waitFor({ timeout: 60000 });
  assert.equal(await step(page), 'Học');
  assert.equal(await page.locator('.study-session-count').innerText(), '0 / 5');
  assert.equal(await page.locator('.study-clock').count(), 0, 'the guided session hides the clock');
  assert.equal(await page.locator('.study-session-card rt').count(), 0, 'no reading on the front for a new device');
  // Everything else sits behind one menu in the guided session.
  await page.getByRole('button', { name: 'Thêm tùy chọn' }).click();
  await page.getByRole('menuitem', { name: 'Ghi chú riêng' }).waitFor();
  await page.getByRole('menuitem', { name: 'Giao diện thẻ' }).waitFor();
  await page.getByRole('menuitem', { name: 'Cách dùng và phím tắt' }).click();
  await page.locator('#study-help').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#study-help').waitFor({ state: 'hidden' });
  await rate(page, '1');
  // Undo works inside the stage and takes the review back.
  await page.keyboard.press('Backspace');
  await page.getByRole('button', { name: /^3 · Tốt/ }).waitFor();
  assert.equal((await logs(page)).length, 0);
  await page.keyboard.press('1');
  // A kana-only word is shown once, even with furigana switched on.
  await page.locator('.study-session-card', { hasText: 'あなた' }).waitFor();
  await page.getByRole('button', { name: 'Furigana' }).click();
  assert.equal((await page.locator('.study-session-face').last().innerText()).match(/あなた/g).length, 1);
  await page.getByRole('button', { name: 'Furigana' }).click();
  await page.locator('.study-session-reveal').click();
  await page.getByRole('button', { name: /^3 · Tốt/ }).waitFor();
  await page.keyboard.press('3');
  await rate(page, '3'); await rate(page, '4'); await rate(page, '3');

  await page.locator('.session-check-head').waitFor();
  assert.equal(await step(page), 'Kiểm tra');
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('1');
    await page.getByRole('button', { name: /Câu tiếp theo|Xem kết quả/ }).click();
  }
  await page.locator('.ms-seal').waitFor();
  assert.equal(await step(page), 'Đóng dấu');
  assert.match(await summary(page).innerText(), /Bạn vừa viết 5 từ trong \d+ phút, đúng [0-5]\/5 câu kiểm tra\./);
  assert.match(await summary(page).innerText(), /4 thẻ cần gặp lại lúc \d/);
  const save = page.getByRole('button', { name: 'Lưu các từ này' });
  if (await save.count()) {
    await save.click();
    await page.getByRole('button', { name: 'Đã lưu' }).waitFor();
    assert.ok((await stored(page, 'guest:n3_bookmarks')).length > 0);
  }

  let saved = await cards(page);
  assert.equal(saved.length, 5);
  for (const card of saved) {
    assert.equal(card.algorithm, 'fsrs-6');
    assert.ok(card.stability > 0 && card.difficulty > 0 && card.reps >= 1);
    assert.ok(card.firstReviewedAt && card.lastReviewedAt && Date.parse(card.dueDate) > Date.parse(card.lastReviewedAt));
  }
  assert.equal((await logs(page)).length, 5);
  assert.deepEqual([(await today(page)).cardsReviewed, (await today(page)).newCardsLearned], [5, 5]);

  // The 1-minute card comes back first.
  await page.clock.fastForward('01:05');
  await page.getByRole('button', { name: 'Ôn lại 1 thẻ' }).click();
  await rate(page, '3');
  await page.locator('.session-end').waitFor();
  // Ten minutes on, the other learning cards are due too.
  await page.clock.fastForward('11:00');
  await page.getByRole('button', { name: 'Ôn lại 4 thẻ' }).click();
  for (let i = 0; i < 4; i++) await rate(page, '4');
  await page.locator('.ms-seal').waitFor();
  assert.equal(await page.getByRole('button', { name: /^Ôn lại/ }).count(), 0);
  assert.match(await page.locator('.session-actions .study-button-primary').innerText(), /Về trang hôm nay/);
  saved = await cards(page);
  assert.ok(saved.every(card => card.state === 'review'));
  assert.equal((await logs(page)).length, 10);
  assert.deepEqual([(await today(page)).cardsReviewed, (await today(page)).newCardsLearned], [10, 5]);
  assert.equal((await stored(page, 'guest:n3_study_days')).length, 1);

  // "Học thêm" admits fresh cards and the sheet grows.
  await page.getByRole('button', { name: /^Học thêm \d+ thẻ/ }).click();
  await page.locator('.study-session-count', { hasText: '0 / 10' }).waitFor();
  await rate(page, '4');
  await page.keyboard.press('Escape');
  await page.getByText('Trang còn 9 từ. Buổi sau viết tiếp.').waitFor();
  assert.equal(await page.locator('.ms-seal').count(), 0);
  await page.getByRole('button', { name: 'Về trang hôm nay', exact: true }).click();
  await page.waitForURL(/\/today/);

  // Leaving before answering goes straight back; browser back works.
  const quit = await open();
  await quit.goto(`${base}/today`);
  await quit.goto(`${base}/session`);
  await quit.locator('.study-session-card').waitFor({ timeout: 60000 });
  await quit.goBack();
  await quit.waitForURL(/\/today/);
  await quit.goto(`${base}/session`);
  await quit.locator('.study-session-card').waitFor();
  await quit.keyboard.press('Escape');
  await quit.waitForURL(/\/today/);
  assert.equal((await cards(quit)).length, 0);
  // Leaving midway shows the page as it stands, unstamped.
  await quit.goto(`${base}/session`);
  await quit.locator('.study-session-card').waitFor();
  await rate(quit, '3');
  await quit.getByRole('button', { name: 'Kết thúc phiên' }).click();
  await quit.getByText('Trang còn 4 từ. Buổi sau viết tiếp.').waitFor();
  await quit.waitForTimeout(800);
  assert.equal(await quit.locator('.ms-seal').count(), 0);

  // All planned words written but the daily goal not reached: no stamp yet.
  const short = await open({ dailyGoal: 80, srsDailyNewLimit: 80 });
  await short.goto(`${base}/session`);
  await short.locator('.study-session-card').waitFor({ timeout: 60000 });
  for (let i = 0; i < 60; i++) await rate(short, '4');
  await short.getByRole('button', { name: 'Bỏ qua kiểm tra' }).click();
  await short.getByText('Còn 20 thẻ nữa là kín trang.').waitFor();
  await short.waitForTimeout(800);
  assert.equal(await short.locator('.ms-seal').count(), 0);

  const empty = await open({ srsDailyNewLimit: 0 });
  await empty.goto(`${base}/session`);
  await empty.getByText('Không còn thẻ nào đến hạn hay đang chờ.').waitFor({ timeout: 60000 });
  assert.equal(await empty.locator('.ms-seal').count(), 0);

  assert.deepEqual(errors, []);
  console.log('daily session: ok');
} finally {
  await browser?.close();
  await server?.close();
}
