import assert from "node:assert/strict";
import { createServer } from "vite";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

// The dashboard runs against an in-page stand-in for the admin API; the real queries, role checks and
// lock/delete rules are covered by the backend tests (japanese-server: AdminIntegrationTest).
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, open: false },
  plugins: [{
    name: "admin-dashboard-fixture",
    enforce: "pre",
    load(id) {
      const path = id.replaceAll("\\", "/");
      if (path.endsWith("/src/hooks/useAuth.tsx")) return `export const useAuth=()=>({user:globalThis.__role?{id:'me',role:globalThis.__role,displayName:'Q',email:'q@x'}:null});`;
      if (path.endsWith("/src/lib/deckSharing.ts")) return `
        export const removeDeckFromSharing=async(id,reason)=>{globalThis.__calls.push(['remove',id,reason]);globalThis.__decks=globalThis.__decks.map(d=>d.id===id?{...d,moderation:'REMOVED',removedReason:reason,shareToken:null,visibility:'PRIVATE'}:d);};
        export const restoreDeckSharing=async id=>{globalThis.__calls.push(['restore',id]);};`;
      if (path.endsWith("/src/lib/adminApi.ts")) return `
        globalThis.__calls=[];
        const day=i=>{const d=new Date(Date.UTC(2026,10,1+i));return d.toISOString().slice(0,10);};
        const daily=n=>Array.from({length:n},(_,i)=>({date:day(i),views:i*3,guests:i%4,members:i%3,reviews:i*5,correct:i*4,learners:i%5,newUsers:i%2}));
        const hours=Array.from({length:24},(_,h)=>h===21?40:h%6);
        const learner={id:'u1',email:'lan@x.vn',displayName:'Chị Lan',role:'USER',status:'ACTIVE',google:false,createdAt:'2026-10-01T00:00:00Z',lastLoginAt:'2026-11-28T00:00:00Z',lastSeenAt:'2026-11-29T01:00:00Z',lastReviewAt:'2026-11-29T01:00:00Z',decks:2,reviews30:120,retention30:0.87};
        let users=[learner,{...learner,id:'me',email:'q@x',displayName:'Q',role:'ADMIN'}];
        globalThis.__decks=[{id:'d1',name:'N3 Kanji',ownerId:'u1',owner:'Chị Lan',ownerEmail:'lan@x.vn',sourceType:'IMPORT',visibility:'PUBLIC',moderation:'ACTIVE',cardCount:300,downloads:12,level:'N3',shareToken:'t1',createdAt:'2026-10-01T00:00:00Z',updatedAt:'2026-11-20T00:00:00Z',publishedAt:'2026-10-02T00:00:00Z',removedReason:null,openReports:1}];
        export const getAdminOverview=async days=>({days,totals:{users:2,newUsers:1,lockedUsers:0,activeLearners:1,guestVisitors:7,memberVisitors:2,views:91,reviews:120,retention:0.87,decks:1,publicDecks:1,underReview:0,removedDecks:0,openReports:1},
          daily:daily(days),hours,weekdays:[5,1,1,1,1,1,9],sections:[{key:'today',count:40},{key:'library/kanji',count:12}],topLearners:[learner]});
        export const listAdminUsers=async()=>({users,page:0,totalPages:1,total:users.length});
        export const getAdminUser=async id=>({user:users.find(u=>u.id===id),totalReviews:400,activeDays30:18,streak:6,avgAnswerSeconds:4.2,visits30:33,daily:daily(30),hours,weekdays:[1,1,1,1,1,1,1],sections:[{key:'review',count:20}],decks:globalThis.__decks});
        export const updateAdminUser=async(id,change)=>{globalThis.__calls.push(['user',id,change]);users=users.map(u=>u.id===id?{...u,...change}:u);return users.find(u=>u.id===id);};
        export const listAdminDecks=async(q,filter)=>({decks:globalThis.__decks.filter(d=>filter!=='removed'||d.moderation==='REMOVED'),page:0,totalPages:1,total:globalThis.__decks.length});
        export const unlistAdminDeck=async id=>{globalThis.__calls.push(['unlist',id]);globalThis.__decks=globalThis.__decks.map(d=>d.id===id?{...d,visibility:'PRIVATE'}:d);};
        export const deleteAdminDeck=async id=>{globalThis.__calls.push(['delete',id]);globalThis.__decks=globalThis.__decks.filter(d=>d.id!==id);};`;
    },
  }],
});
server.middlewares.use(async (request, response, next) => {
  if (!request.url?.startsWith("/__admin__")) return next();
  const role = new URL(request.url, "http://x").searchParams.get("role") || "";
  const html = await server.transformIndexHtml(request.url, `<html><body><div id="root"></div><script type="module">
    import React from 'react'; import {createRoot} from 'react-dom/client'; import {BrowserRouter} from 'react-router-dom';
    import {AdminPage} from '/src/components/admin/AdminPage.tsx'; import '/src/index.css';
    globalThis.__role=${JSON.stringify(role)};
    createRoot(document.getElementById('root')).render(React.createElement(BrowserRouter,null,React.createElement('main',{className:'mx-auto max-w-5xl p-4'},React.createElement(AdminPage))));
  </script></body></html>`);
  response.setHeader("Content-Type", "text/html"); response.end(html);
});
server.middlewares.stack.unshift(server.middlewares.stack.pop());

let browser;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/__admin__`;
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.type() === "prompt" ? dialog.accept("Vi phạm bản quyền") : dialog.accept());

  await page.goto(`${base}?role=USER`);
  assert.equal(await page.getByRole("heading", { name: "Quản trị" }).count(), 0);

  await page.goto(`${base}?role=ADMIN`);
  await page.getByText("Khách vãng lai", { exact: true }).waitFor();
  assert.match(await page.locator("#admin-panel").innerText(), /Khách vãng lai\s*7[\s\S]*Tỉ lệ nhớ\s*87%/i);
  assert.match(await page.locator("#admin-panel").innerText(), /cao điểm 21h[\s\S]*nhiều nhất CN/);
  assert.equal(await page.locator("figure").first().locator("[title]").count(), 30);
  await page.getByRole("button", { name: "7 ngày" }).click();
  await page.waitForFunction(() => document.querySelector("figure")?.querySelectorAll("[title]").length === 7);
  assert.match(await page.locator("#admin-panel").innerText(), /Kanji/);

  // A learner's habits open from the leaderboard; admins can lock them but not themselves.
  await page.getByRole("button", { name: /Chị Lan/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Chuỗi ngày học").waitFor();
  assert.match(await dialog.innerText(), /6 ngày[\s\S]*18\/30[\s\S]*4\.2 giây/i);
  await dialog.getByRole("button", { name: "Khóa tài khoản" }).click();
  await dialog.getByRole("button", { name: "Mở khóa" }).waitFor();
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Người dùng" }).click();
  await page.getByRole("button", { name: /^Q/ }).click();
  await page.getByRole("dialog").getByText(/không thể tự khóa/).waitFor();
  assert.equal(await page.getByRole("dialog").getByRole("button", { name: "Khóa tài khoản" }).count(), 0);
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Bộ thẻ" }).click();
  const deck = page.locator("li").filter({ hasText: "N3 Kanji" });
  await deck.getByText("1 báo cáo").waitFor();
  await deck.getByRole("button", { name: "Ẩn khỏi thư viện" }).click();
  await deck.getByText("Chia sẻ bằng link").waitFor();
  await deck.getByRole("button", { name: "Gỡ chia sẻ" }).click();
  await deck.getByText("Lý do gỡ: Vi phạm bản quyền").waitFor();
  await deck.getByRole("button", { name: "Xóa" }).click();
  await page.getByText("Không có bộ thẻ nào.").waitFor();
  assert.deepEqual(await page.evaluate(() => globalThis.__calls), [
    ["user", "u1", { status: "LOCKED" }], ["unlist", "d1"], ["remove", "d1", "Vi phạm bản quyền"], ["delete", "d1"]]);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Tổng quan" }).click();
  await page.getByText("Khách vãng lai", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: process.env.ADMIN_SCREENSHOT || "/dev/null", fullPage: true }).catch(() => {});
  assert.deepEqual(errors, []);
  console.log("PASS: dashboard hides from non-admins, shows guests/habits/retention, opens a learner, locks others but not self, unlists/removes/deletes decks, fits a phone.");
} finally {
  await browser?.close();
  await server.close();
}
