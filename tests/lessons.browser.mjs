// The grammar lessons: list, a whole lesson to its score, what is remembered, and no sideways scroll on phones.
// Run: node tests/lessons.browser.mjs   (BASE_URL=http://localhost:5173 reuses a running dev server)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = process.env.BASE_URL ? null : await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
const loader = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
const { lessonSteps, levelLessons } = await loader.ssrLoadModule('/src/lib/lessons.ts');
const read = path => readFileSync(new URL(`../src/data/${path}`, import.meta.url), 'utf8');
const groups = JSON.parse(read('lessons/n4n3.json'));
const checks = JSON.parse(read('lessons/n4n3-check.json'));
const n2 = read('guide/N2.md');
const walk = (level, index) => lessonSteps(level, levelLessons(level, groups, n2), index, checks, groups).steps;
let browser;
try {
  await server?.listen();
  const base = process.env.BASE_URL ?? `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch();
  const errors = [];
  const open = async viewport => {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => {
      sessionStorage.setItem('guest:session', '1');
      localStorage.setItem('guest:n3_settings', JSON.stringify({ theme: 'light', autoPlayAudio: false }));
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    return page;
  };
  const stored = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(`guest:${key}`) || '{}'), key);
  const title = page => page.locator('.lp-h1');
  const next = page => page.locator('.lp-next');

  const page = await open({ width: 1280, height: 800 });
  await page.goto(`${base}/lessons`);
  await page.getByRole('button', { name: 'N4', pressed: true }).waitFor({ timeout: 60000 });
  assert.equal(await page.locator('.lib-route .study-button-primary').count(), 1);

  // Browser Back closes a lesson; the place is kept and the list says where.
  await page.getByRole('link', { name: 'Bắt đầu học' }).click();
  await page.waitForURL(/bai=n4-1/);
  await next(page).click();
  await next(page).click();
  await page.goBack();
  await page.getByText('Đang học: mẫu 2/12').waitFor();
  assert.equal(await page.locator('.lp').count(), 0);
  await page.getByRole('link', { name: 'Học tiếp' }).click();
  assert.match(await page.getByRole('progressbar').getAttribute('aria-valuetext'), /^Mẫu 2 trên 12, phần /);
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await page.getByRole('button', { name: 'Bắt đầu' }).waitFor();

  // Every step of lesson 1, every question answered right.
  const steps = walk('N4', 0);
  for (const step of steps) {
    if (step.kind === 'done') break;
    if (step.q) {
      assert.equal(await next(page).innerText(), 'Bỏ qua', `${step.key} shows ${await title(page).innerText()}`);
      const top = () => page.locator('.lp-option').first().evaluate(el => el.getBoundingClientRect().y);
      await page.waitForTimeout(150); // let the step finish fading in
      const before = await top();
      await page.locator('.lp-option').filter({ has: page.getByText(step.q.answer, { exact: true }) }).click();
      await page.getByText('Đúng.', { exact: true }).waitFor();
      assert.equal(await top(), before, `${step.key} moved when answered`);
      // The answer survives a look back.
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('.lp-option.is-right').count(), 1);
    }
    await next(page).click();
  }
  const exam = steps.filter(s => s.kind === 'check').length;
  await title(page).getByText(`Đúng ${exam}/${exam} câu`).waitFor();
  assert.deepEqual((await stored(page, 'lessons-score-v2'))['N4-2'], { right: exam, total: exam });
  assert.equal(await next(page).innerText(), 'Học bài 2');
  // "Bảng mẫu": covered meanings leave the page until asked for, and a row jumps to its pattern.
  await page.getByRole('button', { name: 'Bảng mẫu' }).click();
  const sheet = page.locator('dialog[open]');
  await sheet.getByRole('button', { name: 'Che nghĩa' }).click();
  assert.equal(await sheet.locator('.lp-row-meaning').count(), 0);
  await sheet.getByRole('button', { name: /^Xem nghĩa của/ }).first().click();
  assert.equal(await sheet.locator('.lp-row-meaning').count(), 1);
  await sheet.locator('.lp-row').nth(2).click();
  assert.equal(await title(page).innerText(), steps.filter(s => s.kind === 'pat')[2].p.n);
  await page.getByRole('button', { name: 'Thoát bài học' }).click();
  await page.getByRole('list', { name: 'Bài học N4' }).waitFor();
  await page.getByText('Đã xong').waitFor({ state: 'attached' });
  await page.reload();
  await page.getByText('Đã xong').waitFor({ state: 'attached', timeout: 60000 });

  await page.getByRole('button', { name: 'N2' }).click();
  await page.getByRole('link', { name: 'Bắt đầu học' }).click();
  await title(page).getByText('Thời gian, quá trình, kết quả').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'N3' }).click();
  await page.getByRole('link', { name: /15 cặp hay ra thi/ }).click();
  await page.locator('.lp-tops li').nth(14).waitFor();
  await page.goto(`${base}/lessons?bai=n3-99`);
  await page.getByRole('list', { name: 'Bài học N3' }).waitFor({ timeout: 60000 });

  // Leaving in the middle of the check comes back to its first question; under 80% asks for another go.
  await page.goto(`${base}/lessons?bai=n4-2`);
  await title(page).waitFor({ timeout: 60000 });
  const second = walk('N4', 1);
  const first = second.findIndex(s => s.kind === 'check');
  for (let i = 0; i < first; i++) await next(page).click();
  const sentence = () => page.locator('.lp-sentence').innerText();
  const opening = await sentence();
  await next(page).click();
  await next(page).click();
  await page.getByRole('button', { name: 'Thoát bài học' }).click();
  await page.getByRole('link', { name: 'Học tiếp' }).click();
  await title(page).waitFor();
  assert.equal(await sentence(), opening);
  for (const step of second.slice(first, -1)) {
    await page.locator('.lp-option').filter({ hasNot: page.getByText(step.q.answer, { exact: true }) }).first().click();
    await next(page).click();
  }
  await title(page).getByText(/^Đúng 0\//).waitFor();
  assert.equal(await next(page).innerText(), 'Làm lại phần kiểm tra');
  await page.getByRole('button', { name: 'Học bài 3' }).waitFor();
  await page.getByRole('button', { name: 'Thoát bài học' }).click();
  await page.getByRole('link', { name: 'Học lại' }).click();
  await title(page).waitFor();

  // Phones: the longest lessons never scroll sideways.
  const phone = await open({ width: 390, height: 844 });
  for (const [level, index] of [['N3', 10], ['N4', 8], ['N2', 4]]) {
    await phone.goto(`${base}/lessons?bai=${level.toLowerCase()}-${index + 1}`);
    await title(phone).waitFor({ timeout: 60000 });
    for (const step of walk(level, index)) {
      const wide = await phone.evaluate(() => Math.max(document.documentElement.scrollWidth,
        ...[...document.querySelectorAll('.lp-body')].map(el => el.scrollWidth - el.clientWidth + innerWidth)) - innerWidth);
      assert.ok(wide <= 0, `${level} ${index + 1} ${step.key} is ${wide}px too wide`);
      if (step.kind !== 'done') await next(phone).click();
    }
    await phone.getByRole('button', { name: 'Làm câu chưa làm' }).waitFor();
  }

  assert.deepEqual(errors, []);
  console.log('lessons: ok');
} finally {
  await browser?.close();
  await server?.close();
  await loader.close();
}
