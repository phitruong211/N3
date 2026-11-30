// The card designer from a study session: pick a preset, see the real card change, edit the layout, save.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
const cards = [
  { id: 'c1', deckId: 'd', front: '猫', back: 'Con mèo', reading: 'ねこ', hanViet: 'MIÊU', type: 'VOCABULARY', tags: [], source: 'IMPORT', position: 0, noteType: 'vocab', fields: { front: '猫', frontReading: 'ねこ', back: 'Con mèo', hanViet: 'MIÊU' } },
  { id: 'c2', deckId: 'd', front: '犬', back: 'Con chó', reading: 'いぬ', type: 'VOCABULARY', tags: [], source: 'IMPORT', position: 1, noteType: 'vocab', fields: { front: '犬', frontReading: 'いぬ', back: 'Con chó' } },
];
server.middlewares.use(async (request, response, next) => {
  if (!request.url?.startsWith('/__designer')) return next();
  const html = await server.transformIndexHtml(request.url, `<html><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="root"></div><script type="module">
    import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter} from 'react-router-dom';
    import {AuthProvider} from '/src/hooks/useAuth.tsx';import {AppProvider} from '/src/hooks/useApp.tsx';
    import {StudySession} from '/src/components/flashcard/StudySession.tsx';import {builtinNoteTypes} from '/src/lib/deckFormat.ts';import '/src/index.css';
    localStorage.clear();sessionStorage.setItem('guest:session','1');
    window.saved=[];window.cardSaves=[];
    const config={version:5,noteTypes:builtinNoteTypes()};
    const view=c=>({id:c.id,deckId:'d',front:c.front,back:c.back,reading:c.reading,type:'VOCABULARY',tags:[],source:'IMPORT',position:0,noteType:c.noteType,fields:c.fields,style:c.style});
    createRoot(document.getElementById('root')).render(React.createElement(BrowserRouter,null,React.createElement(AuthProvider,null,React.createElement(AppProvider,null,
      React.createElement(StudySession,{cards:${JSON.stringify(cards)},deckName:'Động vật',mode:'flashcards',config,
        onConfigChange:async c=>{window.saved.push(c);},onCardChange:async c=>{window.cardSaves.push(c);return view(c);},onCardAdd:async c=>view(c),onExit:()=>{}})))));
  </script></body></html>`);
  response.setHeader('Content-Type', 'text/html'); response.end(html);
});
server.middlewares.stack.unshift(server.middlewares.stack.pop());

let browser;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/__designer`;
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  await page.getByRole('region', { name: 'Phiên học thẻ' }).waitFor();

  await page.getByRole('button', { name: 'Thêm tùy chọn' }).click();
  await page.getByRole('menuitem', { name: 'Giao diện thẻ' }).click();
  const designer = page.getByRole('dialog', { name: 'Động vật' });
  await designer.waitFor();
  // Every card shows on the left, front and back side by side; the session's card starts selected.
  const tiles = designer.locator('.card-designer-tile');
  assert.equal(await tiles.count(), 2);
  const preview = designer.locator('.card-designer-tile[data-selected] .card-designer-card[data-side="front"]');
  assert.match(await preview.innerText(), /猫/);

  // The designer opens on the simple side editor: untick a field on the front and every card's front loses it.
  assert.equal(await designer.getByRole('tab', { name: 'Mặt trước & sau' }).getAttribute('aria-selected'), 'true');
  assert.equal(await tiles.nth(1).locator('[data-side="front"] rt').count(), 1);
  await designer.getByRole('checkbox', { name: 'Cách đọc' }).uncheck();
  assert.equal(await designer.locator('.card-designer-card[data-side="front"] rt').count(), 0);
  assert.match(await tiles.nth(1).locator('[data-side="back"]').innerText(), /いぬ/, 'the back keeps its reading');
  await designer.getByRole('checkbox', { name: 'Cách đọc' }).check();
  // A furigana font of its own: the small kana above every front take it at once.
  const rtFont = () => tiles.nth(1).locator('[data-side="front"] rt').evaluate(el => getComputedStyle(el).fontFamily);
  assert.doesNotMatch(await rtFont(), /Klee One/);
  await designer.getByLabel('Font furigana mặt trước').selectOption('kleeOne');
  assert.match(await rtFont(), /^"?Klee One/);
  await page.waitForFunction(() => document.fonts.check("16px 'Klee One'", 'ごうかく'));
  // The quick size picker still works from the simple editor.
  const xlarge = designer.getByRole('radiogroup', { name: 'Cỡ chữ nhanh mặt trước' }).getByRole('radio', { name: 'Rất lớn' });
  await xlarge.click();
  assert.equal(await xlarge.getAttribute('aria-checked'), 'true');
  assert.equal(await designer.getByRole('spinbutton', { name: 'Cỡ chữ chính xác mặt trước' }).inputValue(), '36');
  // The side not being edited steps back in the grid.
  assert.equal(await tiles.nth(0).locator('.card-designer-face').nth(1).evaluate(el => getComputedStyle(el).opacity), '0.45');
  await page.waitForTimeout(300);
  await mkdir('artifacts/card-designer', { recursive: true });
  await page.screenshot({ path: 'artifacts/card-designer/sides.png' });
  // Scrolled down to the colours, the side switch stays pinned to the top of the panel with nothing above it.
  const pane = designer.locator('.card-designer-pane');
  await pane.evaluate(el => { el.scrollTop = 500; });
  const [paneTop, barTop] = await Promise.all([pane.evaluate(el => el.getBoundingClientRect().top), designer.locator('.side-editor-bar').evaluate(el => el.getBoundingClientRect().top)]);
  assert.ok(Math.abs(paneTop - barTop) <= 1, `bar pinned: pane ${paneTop}, bar ${barTop}`);
  await page.screenshot({ path: 'artifacts/card-designer/sides-scrolled.png' });
  await pane.evaluate(el => { el.scrollTop = 0; });

  // A preset changes the real card at once.
  await designer.getByRole('tab', { name: 'Mẫu' }).click();
  await designer.getByRole('button', { name: /Thư pháp/ }).click();
  assert.equal(await preview.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 236, 218)');
  assert.equal(await designer.getByRole('button', { name: /Thư pháp/ }).getAttribute('aria-pressed'), 'true');

  // Both faces of every card are visible at once, and a preset reaches every card.
  assert.match(await tiles.nth(0).locator('[data-side="back"]').innerText(), /Con mèo/);
  assert.match(await tiles.nth(1).locator('[data-side="back"]').innerText(), /Con chó/);
  assert.equal(await tiles.nth(1).locator('[data-side="front"]').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 236, 218)');
  // Picking a card selects it for "Thẻ này"; then open the layout tab with the note type editor.
  await designer.getByRole('button', { name: /^2\./ }).click();
  assert.match(await preview.innerText(), /犬/);
  assert.equal(await tiles.nth(1).getAttribute('data-selected'), 'true');
  await designer.getByRole('tab', { name: 'Nâng cao' }).click();
  await designer.getByRole('button', { name: 'Thêm trường' }).waitFor();
  // The panel is narrow beside the grid: every field name input must still be readable, not squeezed.
  const nameWidths = await designer.locator('section[aria-label="Các trường"] input:not([type])').evaluateAll(inputs => inputs.map(input => input.getBoundingClientRect().width));
  assert.ok(nameWidths.length > 0 && nameWidths.every(width => width >= 150), JSON.stringify(nameWidths));
  await mkdir('artifacts/card-designer', { recursive: true });
  await page.screenshot({ path: 'artifacts/card-designer/layout.png' });

  // This card's own look.
  await designer.getByRole('tab', { name: 'Thẻ này' }).click();
  await mkdir('artifacts/card-designer', { recursive: true });
  await designer.getByRole('tab', { name: 'Mẫu' }).click();
  await page.screenshot({ path: 'artifacts/card-designer/desktop.png' });

  await designer.getByRole('button', { name: 'Lưu thiết kế' }).click();
  await designer.waitFor({ state: 'detached' });
  const saved = await page.evaluate(() => window.saved);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].style.font.family, 'shipporiMincho');
  // The session card now wears the saved look.
  assert.equal(await page.locator('.study-session-card').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(244, 236, 218)');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Thêm tùy chọn' }).click();
  await page.getByRole('menuitem', { name: 'Giao diện thẻ' }).click();
  await designer.waitFor();
  await page.screenshot({ path: 'artifacts/card-designer/mobile.png' });
  await designer.getByRole('button', { name: 'Hủy' }).click();

  assert.deepEqual(errors, []);
  console.log('card designer: ok');
} finally {
  await browser?.close();
  await server.close();
}
