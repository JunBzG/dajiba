#!/usr/bin/env node
/* 功能烟测 V2.1.0 修订：真实 Chromium 快速冒烟
   覆盖：首页默认折叠/悬浮开始/手机靠右、三槽答题坞、2A 主观要点自评、
        闪记三档、导入切换原位刷新、禁用开始引导、IME 组合输入。
   用法：node tools/smoke2.mjs [dist/期末大绩霸V2.5.1.html] */
import { launchBrowser } from '../tests/browser/runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
const file = process.argv[2] || fileURLToPath(new URL('../dist/期末大绩霸V2.5.1.html', import.meta.url));
const URL_ = pathToFileURL(file).href;
let pass = 0, fail = 0; const failures = [];
function ok(name, cond, extra){ if (cond){ pass++; console.log('  ✓ ' + name); } else { fail++; const d = extra === undefined ? '' : ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)); failures.push(name + d); console.log('  ✗ ' + name + d); } }
function eq(a, b, name){ ok(name, JSON.stringify(a) === JSON.stringify(b), { actual: a, expected: b }); }
function inc(h, s, name){ const n = x => String(x).replace(/\s+/g, ' '); ok(name, n(h).includes(n(s)), { missing: s, sample: n(h).slice(0, 160) }); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await launchBrowser(); const errors = [];
async function open(vp, seed){
  const ctx = await browser.newContext({ viewport: vp }); if (seed) await ctx.addInitScript(seed);
  const page = await ctx.newPage(); page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_, { waitUntil: 'load' }); await wait(550);
  // 烟雾用例按 AI 课程编写；默认课程改为工数后先切到 AI（兼容旧用例）
  await page.evaluate(() => { if (typeof COURSE_MAP !== 'undefined' && COURSE_MAP['ai-cs-a'] && S.course !== 'ai-cs-a'){ S.course = 'ai-cs-a'; if (typeof clearRoundsOnScopeChange === 'function') clearRoundsOnScopeChange(); save(true); render(); } }); await wait(180);
  return { ctx, page };
}
const close = async ctx => { await ctx.close().catch(() => {}); };
const startFor = async (page, keys, mode, extra) => {
  await page.evaluate(({ keys, mode, extra }) => { createListFromKeys(keys, '烟测列表', { source: 'manual', switchTo: true, mode: mode || 'seq' }); setRoundSize(mode || 'seq', 10); S.mode = mode || 'seq'; S.set.autoNext = false; S.onlyUnseen = false; save(true); render(); }, { keys, mode, extra });
  await wait(320);
};
const hidePrompt = async page => { await page.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); }); await wait(120); };

console.log('\n## 1. 首页默认态与首屏');
{
  for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]){
    const { ctx, page } = await open(vp);
    const m = await page.evaluate(() => { const s = document.querySelector('[data-testid="home-start"]').getBoundingClientRect(); const n = document.querySelector('.bottom-nav').getBoundingClientRect(); return { theme: S.set.themeStyle, ov: document.querySelector('[data-testid="home-overview"]').dataset.open, right: Math.round(s.right), vw: innerWidth, bottom: Math.round(s.bottom), navTop: Math.round(n.top), w: Math.round(s.width), cardStart: !!document.querySelector('[data-testid="home-card"] [data-testid="home-start"]') }; });
    eq(m.theme, 'fresh', '新用户默认清爽蓝白');
    eq(m.ov, '0', '课程概览默认折叠');
    eq(m.cardStart, false, '卡片内无开始按钮');
    eq(m.right >= m.vw - 24, true, '手机开始胶囊靠右');
    eq(m.bottom <= m.navTop - 6, true, '开始胶囊在底栏上方');
    eq(m.w < m.vw - 120, true, '开始胶囊不横贯屏幕');
    const t = await page.locator('#app').innerText();
    for (const s of ['全部', '错题', '收藏', '薄弱', '未刷', '开始学习']) inc(t, s, '首页元素：' + s);
    eq(await page.locator('.home-config-head').count(), 0, '本轮设置标题已删除');
    await close(ctx);
  }
  const { ctx, page } = await open({ width: 360, height: 640 });
  await page.locator('[data-act="toggle-overview"]').click(); await wait(250);
  eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '1', '手动展开概览');
  await page.evaluate(() => window.scrollTo(0, 70)); await wait(350);
  eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '1', '滚动不改变概览状态');
  await close(ctx);
}

console.log('\n## 2. 三槽答题坞与开始按钮');
{
  const { ctx, page } = await open({ width: 1280, height: 900 });
  await startFor(page, ['ai-cs-a/c1-001', 'ai-cs-a/c1-004']);
  await page.locator('[data-testid="home-start"]').click(); await wait(500);
  inc(await page.locator('#focusPrompt').innerText(), '进入全屏专注', '进入运行显示专注引导');
  eq(await page.locator('.fp-dismiss').count(), 0, '专注引导无「暂不」');
  const g = await page.evaluate(() => { const p = document.querySelector('#focusPrompt').getBoundingClientRect(), d = document.querySelector('.run-dock').getBoundingClientRect(); return { gap: Math.round(d.top - p.bottom), dock: document.querySelector('.run-dock').innerText }; });
  check(g.gap >= 6 && g.gap <= 16, '专注胶囊在答题坞上方约 10px', g);
  eq(await page.locator('.run-dock .dock-prev').getAttribute('aria-label'), '上一题', '坞左槽为上一题（圆形图标按钮）');
  eq((await page.locator('.dock-center').innerText()).replace(/\s+/g, ' ').trim(), '收藏', '单选作答前中槽为收藏');
  eq(await page.locator('.run-dock .dock-next').getAttribute('aria-label'), '下一题', '坞右槽为下一题（圆形图标按钮）');
  eq(await page.locator('.dock-next').isDisabled(), true, '单选作答前下一题置灰');
  eq(await page.locator('#btnEndRound').isVisible(), true, '顶栏显示结束本轮入口');
  await hidePrompt(page);
  const ans = await page.evaluate(() => activeQ().answer[0]);
  await page.locator(`.opt[data-opt="${ans}"]`).click(); await wait(500);
  eq(await page.evaluate(() => ({ i: sess.i, nextDis: document.querySelector('.dock-next').disabled, fav: !!document.querySelector('.dock-fav') })), { i: 0, nextDis: false, fav: true }, '作答后下一题点亮、中槽为收藏');
  await page.locator('#btnEndRound').click(); await wait(350);
  inc(await page.locator('#modalRoot').innerText(), '结束本轮？', '顶栏结束本轮确认');
  await page.locator('[data-act="confirm-ok"]').click(); await wait(550);
  eq(await page.evaluate(() => document.body.dataset.view), 'summary', '结束进入小结');
  await page.locator('.summary-actions [data-go="practice"]').click(); await wait(500);
  inc(await page.locator('[data-testid="home-start"]').innerText(), '继续学习', '提前结束返回首页保留继续学习');
  await close(ctx);
}
function check(cond, name, extra){ ok(name, cond, extra); }

console.log('\n## 3. 主观题 2A：提交 → 要点卡 → 提交自评');
{
  const { ctx, page } = await open({ width: 1280, height: 900 });
  await startFor(page, ['ai-cs-a/c1-085', 'ai-cs-a/c3-069']);
  await page.locator('[data-testid="home-start"]').click(); await wait(500); await hidePrompt(page);
  eq(await page.locator('.dock-center').innerText().then(x => x.trim()), '提交', '提交前中槽为提交');
  eq(await page.locator('.dock-next').isDisabled(), true, '提交前下一题置灰');
  await page.locator('.essayin').fill('先建模，再比较路程与用时。');
  await page.locator('[data-act="submit-essay"]').click(); await wait(400);
  eq(await page.locator('.ratecard').count(), 1, '提交后出现要点卡');
  eq(await page.locator('.answerbox').count(), 1, '提交后只显示你的作答（不显示参考答案）');
  eq(await page.locator('.dock-fav').count(), 0, '待自评阶段不显示收藏');
  eq(await page.locator('.dock-center').innerText().then(x => x.trim()), '提交自评', '待自评中槽为提交自评');
  eq(await page.locator('.ratecard-collapsed').count(), 1, '要点卡默认折叠为一条');
  const cur = await page.evaluate(() => Number((sess.pointCur || {})['ai-cs-a/c1-085'] || 0));
  await page.locator('.rate-yes').click(); await wait(700);
  eq(await page.evaluate(() => ({ cur: (sess.pointCur || {})['ai-cs-a/c1-085'], sel: (sess.pointSel || {})['ai-cs-a/c1-085'] })), { cur: cur + 1, sel: [cur] }, '答到后自动到下一要点并写入选定状态');
  await page.locator('[data-act="point-expand"]').click(); await wait(300);
  eq(await page.locator('[data-point-toggle]').count(), 4, '展开显示全部要点');
  eq(await page.locator('[data-point-toggle]:checked').count(), 1, '展开与折叠共用状态');
  const boxes = page.locator('[data-point-toggle]'); const n = await boxes.count();
  for (let i = 0; i < n; i++) await boxes.nth(i).check();
  await wait(250); await page.locator('[data-act="selfpoints"]').click(); await wait(500);
  eq(await page.locator('.ratecard').count(), 0, '提交自评后隐藏要点卡');
  eq(await page.locator('.dock-fav').count(), 1, '提交自评后中槽变收藏');
  eq(await page.locator('.dock-next').isDisabled(), false, '提交自评后下一题点亮');
  eq(await page.evaluate(() => ({ right: S.progress['ai-cs-a/c1-085'].right, done: isDone('ai-cs-a/c1-085') })), { right: 1, done: true }, '自评写入进度');
  await close(ctx);
}

console.log('\n## 4. 闪记三档在坞内');
{
  const { ctx, page } = await open({ width: 1280, height: 900 });
  await startFor(page, ['ai-cs-a/c1-001', 'ai-cs-a/c1-004'], 'remember');
  await page.locator('[data-testid="home-start"]').click(); await wait(500); await hidePrompt(page);
  eq(await page.locator('.dock-center').innerText().then(x => x.trim()), '显示答案', '闪记揭示前中槽为显示答案');
  eq(await page.locator('.dock-next').isDisabled(), true, '闪记揭示前下一题置灰');
  await page.locator('[data-act="remember-reveal"]').click(); await wait(350);
  inc(await page.locator('.dock-center').innerText(), '不会', '揭示后中槽为三档评分');
  eq(await page.locator('.dock-next').isDisabled(), true, '评分前下一题置灰');
  await page.locator('[data-act="remember-rate"][data-rate="2"]').click(); await wait(400);
  eq(await page.locator('.dock-fav').count(), 1, '评分后中槽变收藏');
  eq(await page.locator('.dock-next').isDisabled(), false, '评分后下一题点亮');
  await close(ctx);
}

console.log('\n## 5. 禁用开始 → 定位 + 短引导');
{
  const { ctx, page } = await open({ width: 390, height: 844 });
  await page.locator('[data-act="home-pick-scope"][data-scope-key="dyn:wrong"]').click(); await wait(400);
  const b = await page.evaluate(() => { const s = document.querySelector('[data-testid="home-start"]'); return { text: s.innerText.trim(), blocked: s.classList.contains('is-blocked'), disabled: s.disabled }; });
  eq(b, { text: '开始学习', blocked: true, disabled: false }, '无可练题目时开始胶囊置灰但可点击');
  await page.locator('[data-testid="home-start"]').click(); await wait(450);
  inc(await page.locator('#modalRoot').innerText(), '暂时没有可练题目', '弹出短引导');
  eq(await page.locator('.home-guide-target').count(), 1, '定位并高亮对应区域');
  await page.locator('[data-act="home-fix-all"]').click(); await wait(500);
  eq(await page.evaluate(() => currentScope()), { kind: 'dynamic', id: 'all' }, '一键换到全部题目');
  await close(ctx);
}

console.log('\n## 6. 导入切换原位刷新、IME 不丢组合输入');
{
  const { ctx, page } = await open({ width: 1280, height: 900 });
  await page.evaluate(() => { const q = curCourse().qs.find(x => x.type === 'single'); recordAnswer(q, true, 2, 'seq', [q.answer[0]], false); save(true); render(); });
  await page.locator('.side-nav [data-nav="me"]').click(); await wait(400);
  await page.locator('[data-act="open-export"]').first().click(); await wait(350); const code = await page.locator('#exportCode').inputValue(); await page.locator('#modalRoot [data-close]').first().click(); await wait(250);
  await page.locator('[data-act="open-import"]').first().click(); await wait(300); await page.locator('#importText').fill(code); await page.locator('[data-testid="import-parse"]').click(); await wait(800);
  await page.evaluate(() => { const d = document.querySelector('#modalRoot .modal-dialog'); d.dataset.ident = 'same'; const b = document.querySelector('#modalRoot .modal-body'); if (b) b.scrollTop = 100; });
  await page.locator('input[name="importMode"][value="replace"]').check(); await wait(400);
  const st = await page.evaluate(() => { const d = document.querySelector('#modalRoot .modal-dialog'); const b = document.querySelector('#modalRoot .modal-body'); return { ident: d && d.dataset.ident, open: document.body.classList.contains('modal-open'), scroll: b ? b.scrollTop : -1, mode: state.import.mode, btn: document.querySelector('[data-testid="import-confirm"]')?.innerText || '' }; });
  eq(st.ident, 'same', '切换覆盖不重建弹层');
  eq(st.open, true, '弹层保持打开');
  eq(st.mode, 'replace', '模式切为覆盖');
  inc(st.btn, '确认覆盖导入', '按钮文案原位更新');
  eq(st.scroll, 100, '弹层滚动位置保持');
  await page.locator('#modalRoot [data-close]').first().click(); await wait(250);
  await page.locator('.side-nav [data-nav="lists"]').click(); await wait(350); await page.locator('[data-act="new-list"]').first().click(); await wait(400); await page.locator('[data-act="ws-add"]').click(); await wait(450); await page.locator('[data-act="ws-filter-toggle"]').click(); await wait(350);
  await page.evaluate(() => { const el = document.querySelector('#wsPickQuery'); el.dataset.ident = 'keep'; el.focus(); el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' })); el.value = "tu'l"; el.dispatchEvent(new InputEvent('input', { bubbles: true, data: "tu'l", isComposing: true, inputType: 'insertCompositionText' })); });
  await wait(550);
  eq(await page.evaluate(() => ({ val: document.querySelector('#wsPickQuery')?.value, ident: document.querySelector('#wsPickQuery')?.dataset.ident })), { val: "tu'l", ident: 'keep' }, '组合期间输入框不重建、不触发搜索');
  await page.evaluate(() => { const el = document.querySelector('#wsPickQuery'); el.value = '图灵'; el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '图灵' })); el.dispatchEvent(new InputEvent('input', { bubbles: true, data: '图灵', inputType: 'insertCompositionText' })); });
  await wait(650);
  inc(await page.locator('#app').innerText(), '找到 27 题', '组合结束后按最终关键词出结果');
  await close(ctx);
}

await browser.close();
console.log('\n====================');
console.log(`结果: ${pass} 通过 / ${fail} 失败`);
if (errors.length) console.log('页面错误：' + errors.join(' | '));
if (fail){ for (const f of failures) console.log('  FAIL: ' + f); process.exit(1); }
process.exit(0);
