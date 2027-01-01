/* ==================================================================
   V2.1.0 真实浏览器端到端测试（Playwright Core + Chromium）
   覆盖：首页结构与首屏、动态/最近列表、模式与设置、每模式独立轮次、
        共享 progress、只刷未刷、闪记/速览/极速、列表库/编辑、检索、
        模考、我的、新旧存档与隔离、持久化、移动端折叠。
   用法：node tests/browser/run.mjs
   产物：tests/artifacts/<timestamp>/（report.json + 截图）
   ================================================================== */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HTML = fileURLToPath(new URL('../../dist/期末大绩霸V2.6.0.html', import.meta.url));
const URL_HTML = pathToFileURL(HTML).href;
const RUN = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = fileURLToPath(new URL(`../artifacts/${RUN}/`, import.meta.url));
mkdirSync(OUT, { recursive: true });
const HTML_TEXT = readFileSync(HTML, 'utf8');
const DATA = JSON.parse(HTML_TEXT.match(/<script id="DATA"[^>]*>([\s\S]*?)<\/script>/)[1]);
const COURSE = Object.fromEntries(DATA.courses.map(c => [c.id, c]));
const QBY = new Map();
DATA.courses.forEach(c => c.questions.forEach(q => QBY.set(q.key, q)));
const K = {
  single: 'ai-cs-a/c1-001', single2: 'ai-cs-a/c1-004', single3: 'ai-cs-a/c1-019',
  judgeT: 'ai-cs-a/c1-030', judgeF: 'ai-cs-a/c1-014', multiBC: 'ai-cs-a/c10-019',
  fillText: 'ai-cs-a/c1-016', calcPts: 'ai-cs-a/c1-085', shortNoPts: 'ai-cs-a/c3-069',
};

/* ---------------- 断言与产物 ---------------- */
const results = [];
let current = null;
let passed = 0, failed = 0, totalChecks = 0;
function check(cond, msg, detail){
  if (current) current.checks++;
  totalChecks++;
  if (cond){ passed++; console.log('  ✓ ' + msg); return true; }
  failed++;
  const d = detail === undefined ? '' : ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail));
  console.log('  ✗ ' + msg + d);
  current.errors.push(msg + d);
  throw new Error(msg + d);
}
function eq(a, b, msg){ return check(JSON.stringify(a) === JSON.stringify(b), msg, { actual: a, expected: b }); }
function includes(h, n, msg){ return check(String(h).replace(/\s+/g, ' ').includes(String(n).replace(/\s+/g, ' ')), msg, { missing: n, sample: String(h).replace(/\s+/g, ' ').slice(0, 220) }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------- 浏览器 ---------------- */
const browser = await launchBrowser();
async function test(name, fn){
  console.log('\n## ' + name);
  current = { name, checks: 0, errors: [], contexts: [], shots: [] };
  const t0 = Date.now();
  try {
    await fn();
    current.ms = Date.now() - t0;
    results.push({ name, ok: true, checks: current.checks, errors: [], ms: current.ms });
  } catch (e){
    current.ms = Date.now() - t0;
    try { if (current.page) await current.page.screenshot({ path: join(OUT, 'FAIL-' + current.name.replace(/[^\w\u4e00-\u9fa5]+/g, '_').slice(0, 40) + '.png') }); } catch (_){}
    console.log('  FAIL: ' + current.name + ' — ' + (e && e.message ? e.message : e));
    results.push({ name, ok: false, checks: current.checks, errors: current.errors, error: String(e && e.message ? e.message : e), ms: current.ms });
  } finally {
    for (const c of current.contexts) { try { await c.close(); } catch (_){} }
    current = null;
  }
}
async function open(vp = { width: 1280, height: 900 }, opts = {}){
  const context = await browser.newContext({ viewport: vp, acceptDownloads: true });
  if (opts.seed){
    await context.addInitScript(seed => {
      try {
        if (seed.old) Object.keys(seed.old).forEach(k => localStorage.setItem(k, typeof seed.old[k] === 'string' ? seed.old[k] : JSON.stringify(seed.old[k])));
        if (seed.store) localStorage.setItem('qmb_v21_bank', JSON.stringify(seed.store));
      } catch (e) {}
    }, opts.seed);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => { errors.push('pageerror: ' + e.message); console.log('  PAGEERR ' + e.message); });
  page.on('console', m => { if (m.type() === 'error'){ errors.push('console: ' + m.text()); console.log('  CONSOLE ' + m.text()); } });
  return { context, page, errors };
}
async function fresh(opts = {}, vp = { width: 1280, height: 900 }){
  const o = await open(vp, opts);
  current.contexts.push(o.context); current.page = o.page; current.pageErrors = o.errors;
  await boot(o.page, 420, { keepDefault: !!(opts.keepDefault || opts.seed) });
  return o;
}
async function boot(page, wait = 420, opt = {}){
  await page.goto(URL_HTML, { waitUntil: 'load' });
  await page.waitForFunction(() => { const a = document.getElementById('app'); return !!a && a.children.length > 0; }, null, { timeout: 15000 });
  await page.waitForTimeout(wait);
  // 既有测试按 AI 课程编写；默认课程改为工数后，测试统一先切到 AI（专项默认课程测试用 keepDefault）
  if (!opt.keepDefault){
    await page.evaluate(() => { if (typeof COURSE_MAP !== 'undefined' && COURSE_MAP['ai-cs-a'] && S.course !== 'ai-cs-a'){ S.course = 'ai-cs-a'; if (typeof clearRoundsOnScopeChange === 'function') clearRoundsOnScopeChange(); save(true); render(); } });
    await page.waitForTimeout(180);
  }
}
async function waitView(page, view){
  await page.waitForFunction(v => document.body.dataset.view === v, view, { timeout: 10000 });
  await page.waitForTimeout(180);
}
async function nav(page, key){
  await page.locator(`.side-nav [data-nav="${key}"]`).click();
  await waitView(page, key);
}
const appText = p => p.locator('#app').innerText();
const modalText = p => p.locator('#modalRoot').innerText();
async function closeModal(page){ await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(200); }
async function store(page, settle = 450){
  await page.waitForTimeout(settle);
  return page.evaluate(() => {
    try { if (typeof savePending !== 'undefined' && savePending && typeof writeStore === 'function'){ clearTimeout(saveTimer); savePending = false; writeStore(); } } catch (e) {}
    return JSON.parse(localStorage.getItem('qmb_v21_bank') || 'null');
  });
}
async function dismissPrompt(page){
  await page.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); });
  await page.waitForTimeout(120);
}
async function currentInfo(page){
  return page.evaluate(() => {
    const q = activeQ();
    if (!q || !sess) return null;
    return { key: q.key, type: q.type, answer: q.answer || null, letters: q.options ? q.options.map((_, i) => 'ABCDE'[i]) : null,
      blanks: (q.blanks || []).map(b => ({ accept: b.accept || [] })), points: (q.points || []).length, mode: sess.mode, i: sess.i, len: sess.list.length };
  });
}
async function answerCurrent(page, correct = true){
  const q = await currentInfo(page);
  if (!q) throw new Error('answerCurrent: 不在运行页');
  const wait = ms => page.waitForTimeout(ms);
  if (q.type === 'single'){ await page.locator(`.opt[data-opt="${correct ? q.answer[0] : q.letters.find(L => !q.answer.includes(L))}"]`).click(); await wait(220); }
  else if (q.type === 'judge'){ await page.locator(`.opt[data-judge="${correct ? q.answer[0] : (q.answer[0] === 'T' ? 'F' : 'T')}"]`).click(); await wait(220); }
  else if (q.type === 'multi'){
    const picks = correct ? q.answer : q.letters.filter(L => !q.answer.includes(L)).slice(0, 1);
    for (const L of picks) await page.locator(`.opt[data-opt="${L}"]`).click();
    await wait(120); await page.locator('[data-act="submit"]').click(); await wait(220);
  } else if (q.type === 'fill'){
    const vals = q.blanks.map((b, i) => (correct ? b.accept[0] : '错误答案' + (i + 1)));
    const inputs = page.locator('.fillin');
    for (let i = 0; i < vals.length; i++) await inputs.nth(i).fill(vals[i]);
    await page.locator('[data-act="submitfill"]').click(); await wait(220);
  } else {
    await page.locator('[data-act="submit-essay"]').click(); await wait(220);
    if (q.points){
      if (correct){ await page.locator('[data-act="point-expand"]').click(); await wait(150); const boxes = page.locator('[data-point-toggle]'); const n = await boxes.count(); for (let i = 0; i < n; i++) await boxes.nth(i).check(); await wait(120); }
      await page.locator('[data-act="selfpoints"]').click();
    } else {
      await page.locator(`[data-act="self"][data-self="${correct ? '1' : '0'}"]`).click();
    }
    await wait(260);
  }
  return q;
}
/** 快速准备一个 n 道单选的列表并设为当前范围 */
async function prepList(page, n = 5, opts = {}){
  await page.evaluate(({ n, name, mode, size, autoNext }) => {
    const keys = curCourse().qs.filter(q => q.type === 'single').slice(30, 30 + n).map(q => q.key);
    if (autoNext === false){ S.set.autoNext = false; }
    createListFromKeys(keys, name || ('测试清单' + n), { source: 'manual', switchTo: true, mode: mode || 'seq' });
    setRoundSize(mode || 'seq', size || n);
    state.mode = mode || 'seq';
    save(true); render();
  }, { n, name: opts.name, mode: opts.mode, size: opts.size, autoNext: opts.autoNext });
  await page.waitForTimeout(320);
  await page.evaluate(() => { S.set.autoNext = S.set.autoNext; });
  await dismissPrompt(page).catch(() => {});
}
async function pickMode(page, mode){
  await page.locator('[data-act="home-mode-menu"]').click(); await page.waitForTimeout(220);
  await page.locator(`[data-act="home-mode-pick"][data-mode="${mode}"]`).click(); await page.waitForTimeout(300);
}
async function startRound(page){
  await page.locator('[data-testid="home-start"]').click();
  await waitView(page, 'run');
  await page.waitForTimeout(220);
  await dismissPrompt(page);
}
async function finishLoop(page, count, { correct = true, auto = false } = {}){
  for (let i = 0; i < count; i++){
    if (await page.evaluate(() => document.body.dataset.view !== 'run')) break;
    if (auto && i > 0) await page.waitForTimeout(900);
    await answerCurrent(page, correct);
    if (auto) await page.waitForTimeout(1000);
    else {
      const last = await page.evaluate(() => sess && sess.i >= sess.list.length - 1);
      if (!last){ await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(260); }
    }
  }
}
async function finishRound(page){
  const btn = page.locator('[data-nav-run="1"]').first();
  if (await btn.count() && !(await btn.isDisabled())){ await btn.click(); await page.waitForTimeout(500); }
  await waitView(page, 'summary').catch(() => {});
}
async function seedStore(page, seed){
  await page.evaluate(s => { localStorage.removeItem('qmb_v21_bank'); localStorage.setItem('qmb_v21_bank', JSON.stringify(s)); }, seed);
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(650);
}

/* ==================================================================
   用例
   ================================================================== */
await test('默认首选：工科数学分析（上）· 545 题 + 知识卡 + 署名', async () => {
  const { page } = await fresh({ keepDefault: true }, { width: 1280, height: 900 });
  const st = await page.evaluate(() => ({ course: S.course, first: COURSES[0].id, n: COURSES.length, total: ALLQ.length, qs: curCourse().qs.length, name: curCourse().name, order: curCourse().order, credits: curCourse().credits || '', kn: Object.keys(knowledgeFor(curCourse())).length, bp: curCourse().exam && curCourse().exam.blueprint.map(b => [b.type, b.kind || '', b.n, b.pts]) }));
  eq(st.course, 'math-analysis', '新用户默认课程为工数');
  eq(st.first, 'math-analysis', '课程顺序工数第一');
  eq(st.n, 4, '共 4 门课程');
  eq([st.qs, st.total], [545, 2329], '工数 545 题 / 全站 2329 题');
  eq(st.name, '工科数学分析（上）', '课程名');
  check(st.order === 0 && /刘一凡/.test(st.credits) && /Liuyifan616161/.test(st.credits), '工数 order=0 且 course.credits 署名刘一凡/GitHub', st);
  eq(st.kn, 5, '工数 5 章知识卡');
  eq(st.bp, [['judge', '', 5, 2], ['fill', '', 3, 4], ['calc', '', 6, 8], ['short', 'proof', 3, 10]], '工数默认模考蓝图（5判断+3填空+6计算+3证明）');
  // 课程切换器/关于页可见署名与默认课程
  const chrome = await page.evaluate(() => ({ side: document.querySelector('#sideCourseMain')?.innerText || '', pill: document.querySelector('#coursePill')?.innerText || '' }));
  check(/工数上/.test(chrome.side + chrome.pill) && /545 题可练/.test(chrome.side), '课程切换器显示工数简称与题量', chrome);
  await page.locator('.side-nav [data-nav="me"]').click(); await waitView(page, 'me');
  await page.locator('[data-go="about"]').click(); await waitView(page, 'about');
  await page.locator('#app details').first().evaluate(el => { el.open = true; });
  const me = await appText(page);
  check(/刘一凡/.test(me) && /工科数学分析（上）/.test(me), '关于页署名刘一凡与工数课程');
  check(await page.locator('a[href*="Liuyifan616161"]').count() > 0, '关于页含刘一凡 GitHub 链接');
});

await test('首页：结构、动态范围、首屏与自动折叠', async () => {
  for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]){
    const { page } = await fresh({}, vp);
    const vis = await page.evaluate(() => { const b = document.querySelector('[data-testid="home-start"]').getBoundingClientRect(); const n = document.querySelector('.bottom-nav').getBoundingClientRect(); return { bottom: Math.round(b.bottom), navTop: Math.round(n.top), ov: document.querySelector('[data-testid="home-overview"]').dataset.open }; });
    check(vis.bottom <= vis.navTop - 4, `${vp.width}x${vp.height} 开始按钮首屏可见`, vis);
    const t = await appText(page);
    for (const s of ['课程概览', '全部', '错题', '收藏', '薄弱', '未刷', '知识卡', '例题', '开始学习']) includes(t, s, '首页元素：' + s);
    eq(await page.locator('.home-config-head').count(), 0, '首页已删除「本轮设置」标题');
    check(!/今日练习|今日 \d+ 题|今日已完成/.test(t), '首页无今日练习');
    eq(await page.locator('.page-head').count(), 1, '刷题页有新的大标题区');
    eq(await page.locator('.page-head .page-title').innerText(), '刷题', '大标题为「刷题」');
    eq(await page.locator('.page-head .page-sub').innerText(), '选范围、定模式，按你的节奏练题。', '刷题页副标题');
    eq(await page.locator('.eyebrow').count(), 0, '无蓝色小字 eyebrow');
    eq(await page.locator('.home-scope-chip').count(), 5, '动态范围 5 类');
    eq(await page.locator('.home-scope-chip .icon').count(), 0, '动态范围无图标');
    eq(await page.locator('.home-config-mode').count(), 0, '设置区不重复模式名');
    eq(await page.locator('[data-testid="current-list-card"], .mode-card').count(), 0, '无旧当前列表卡/模式网格');
    eq((await page.locator('.home-scope-chip').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')), ['全部 1006', '错题 0', '收藏 0', '薄弱 0', '未刷 1006'], '动态范围初始数量');
    eq(await page.evaluate(() => S.set.themeStyle), 'fresh', '新用户默认主题为清爽蓝白');
    eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '0', '课程概览默认折叠');
    eq(await page.locator('#focusPrompt .fp-dismiss, .fp-dismiss').count(), 0, '专注引导没有「暂不」');
  }
  // 360x640：默认折叠、只手动切换；滚动/尺寸变化不再自动开合
  {
    const { page } = await fresh({}, { width: 360, height: 640 });
    const a = await page.evaluate(() => ({ open: document.querySelector('[data-testid="home-overview"]').dataset.open, bottom: Math.round(document.querySelector('[data-testid="home-start"]').getBoundingClientRect().bottom), navTop: Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().top), right: Math.round(document.querySelector('[data-testid="home-start"]').getBoundingClientRect().right) }));
    eq(a.open, '0', '360x640 概览默认折叠');
    check(a.bottom <= a.navTop - 4, '开始按钮固定在底栏上方可见', a);
    await page.locator('[data-act="toggle-overview"]').click(); await page.waitForTimeout(250);
    eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '1', '手动展开生效');
    await page.evaluate(() => window.scrollTo(0, 80)); await page.waitForTimeout(350);
    eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '1', '滚动不会自动收起/展开概览');
    await page.locator('[data-act="toggle-overview"]').click(); await page.waitForTimeout(250);
    eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '0', '手动收起生效');
    eq((await page.locator('.home-scope-chip').count()), 5, '五类范围在窄屏全部存在');
  }
});

await test('首页：模式下拉、本轮设置与只刷未刷', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.locator('[data-act="home-mode-menu"]').click(); await page.waitForTimeout(250);
  eq((await page.locator('.home-mode-item').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')), ['顺序', '乱序', '闪记', '速览', '极速抢答 仅客观题'], '模式下拉 5 项');
  await page.locator('[data-act="home-mode-pick"][data-mode="rand"]').click(); await page.waitForTimeout(300);
  includes(await page.locator('.home-mode-btn').innerText(), '乱序', '切换为乱序');
  includes(await page.locator('[data-testid="home-config"]').innerText(), '只刷未刷题', '乱序显示只刷未刷');
  eq(await page.locator('[data-act="home-toggle-unseen"]').getAttribute('aria-checked'), 'true', '只刷未刷默认开');
  await page.locator('[data-act="home-set-size"][data-size="30"]').click(); await page.waitForTimeout(250);
  eq(await page.locator('[data-act="home-set-size"][data-size="30"]').getAttribute('aria-pressed'), 'true', '本轮题量切到 30');
  eq(await page.evaluate(() => S.roundSizes.rand), 30, '题量按模式记忆');
  await pickMode(page, 'seq');
  eq(await page.evaluate(() => S.roundSizes.seq), 20, '顺序题量不受乱序影响');
  eq(await page.locator('[data-act="home-toggle-weakfirst"]').count(), 1, '顺序有薄弱优先');
  await pickMode(page, 'remember');
  includes(await page.locator('[data-testid="home-config"]').innerText(), '到期优先', '闪记默认到期优先');
  await pickMode(page, 'overview');
  eq(await page.locator('[data-act="home-toggle-unseen"]').count(), 0, '速览不参与只刷未刷');
  includes(await page.locator('[data-testid="home-config"]').innerText(), '浏览顺序', '速览有浏览顺序');
  await pickMode(page, 'quick');
  includes(await page.locator('[data-testid="home-config"]').innerText(), '每题限时', '极速有每题限时');
  eq(await page.locator('[data-act="home-toggle-unseen"]').count(), 1, '极速仍参与只刷未刷');
  await page.locator('[data-act="home-toggle-unseen"]').click(); await page.waitForTimeout(250);
  eq(await page.evaluate(() => S.onlyUnseen), false, '只刷未刷可全局关闭');
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(650);
  eq(await page.evaluate(() => ({ only: S.onlyUnseen, mode: S.mode, sizes: S.roundSizes })), { only: false, mode: 'quick', sizes: { seq: 20, rand: 30, remember: 20, overview: 20, quick: 20 } }, '设置与模式持久化');
});

await test('顺序轮次：只刷未刷、暂停/继续、设置变更提示与完成小结', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await prepList(page, 6, { name: '顺序六题' });
  includes(await page.locator('[data-testid="home-card"]').innerText(), '已作答 0/6', '卡片显示已作答/总数');
  includes(await page.locator('[data-testid="home-card"]').innerText(), '本轮 0/6', '卡片显示本轮 0/6');
  await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run');
  includes(await page.locator('#focusPrompt').innerText(), '进入全屏专注', '进入答题显示全屏专注引导');
  eq(await page.locator('#focusPrompt .fp-dismiss, .fp-dismiss').count(), 0, '专注引导不再有「暂不」');
  await dismissPrompt(page);
  includes(await page.locator('.qhead').innerText(), '只刷未刷', '题头显示只刷未刷芯片');
  eq(await page.locator('.run-dock .dock-prev').getAttribute('aria-label'), '上一题', '坞左槽为上一题（圆形图标按钮）');
  eq(await page.locator('.dock-center').innerText().then(x => x.replace(/\s+/g, ' ').trim()), '收藏', '单选作答前中槽为收藏');
  eq(await page.locator('.dock-next').isDisabled(), true, '单选作答前下一题置灰');
  eq(await page.locator('.dock-next').getAttribute('aria-label'), '下一题', '坞右槽为下一题（圆形图标按钮）');
  await answerCurrent(page, true); await page.waitForTimeout(1000);
  eq(await page.evaluate(() => ({ i: sess.i, done: isDone(sess.keys[0]) })), { i: 1, done: true }, '答对后自动下一题并写入全局 done');
  await page.locator('[data-act="run-back"]').click(); await waitView(page, 'practice');
  includes(await page.locator('[data-testid="home-card"]').innerText(), '已作答 1/6 · 本轮 1/6', '暂停后首页进度更新');
  includes(await page.locator('[data-testid="home-start"]').innerText(), '继续学习', '暂停后悬浮主按钮继续学习');
  await page.locator('[data-act="home-set-size"][data-size="30"]').click(); await page.waitForTimeout(250);
  includes(await page.locator('[data-testid="home-card"]').innerText(), '本轮 1/6', '改题量不改变当前轮');
  await page.locator('[data-testid="home-start"]').click(); await page.waitForTimeout(350);
  includes(await modalText(page), '设置已变更', '继续旧轮前提示设置已变更');
  includes(await modalText(page), '下一轮开始生效', '提示新设置下一轮生效');
  await page.locator('[data-act="confirm-ok"]').click(); await waitView(page, 'run');
  await page.waitForTimeout(350); await dismissPrompt(page);
  eq(await page.evaluate(() => sess.list.length), 6, '确认后仍按开轮 6 题继续');
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  for (let i = 1; i < 6; i++){
    await answerCurrent(page, true);
    if (i < 5){ await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(260); }
  }
  await finishRound(page);
  eq(await page.evaluate(() => document.body.dataset.view), 'summary', '完成本轮进入小结');
  const st = await appText(page);
  for (const s of ['本轮已完成', '正确率 100%', '状态极佳']) includes(st, s, '小结文案：' + s);
  eq((await page.locator('.summary-actions button').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')), ['再刷一轮', '查看本轮题目', '返回首页'], '完成后动作');
  await page.locator('[data-act="summary-review"]').click(); await page.waitForTimeout(350);
  includes(await modalText(page), '本轮题目', '查看本轮题目弹层');
  await closeModal(page);
  await page.locator('.summary-actions [data-go="practice"]').click(); await waitView(page, 'practice');
  eq(await page.evaluate(() => Object.keys(S.rounds).length), 0, '回到首页后已完成轮次清除');
  includes(await page.locator('[data-testid="home-start"]').innerText(), '开始学习', '完成全部后回到开始学习');
  includes(await page.locator('[data-testid="home-card"]').innerText(), '关闭「只刷未刷题」', '无未刷题时提示关闭开关');
});

await test('提前结束、继续本轮、用错题建列表与再刷一轮', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await prepList(page, 3, { name: '错题三题', autoNext: false });
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  await startRound(page);
  await answerCurrent(page, false); // 第一题答错
  await page.locator('[data-act="session-end"]').click(); await page.waitForTimeout(300);
  includes(await modalText(page), '结束后会展示本轮小结', '提前结束确认说明');
  await page.locator('[data-act="confirm-ok"]').click(); await waitView(page, 'summary');
  const st = await appText(page);
  includes(st, '本轮已结束', '提前结束小结显示本轮已结束');
  includes(st, '本轮错题', '小结列出本轮错题');
  eq((await page.locator('.summary-actions button').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')), ['继续本轮', '再刷一轮', '用本轮错题建列表', '查看本轮题目', '返回首页'], '提前结束动作');
  // 继续本轮
  await page.locator('[data-act="summary-continue"]').click(); await waitView(page, 'run');
  await page.waitForTimeout(300); await dismissPrompt(page);
  eq(await page.evaluate(() => ({ i: sess.i, len: sess.len || sess.list.length })), { i: 1, len: 3 }, '继续本轮从第 2 题继续');
  await page.locator('[data-act="run-back"]').click(); await waitView(page, 'practice');
  // 首页查看本轮小结入口不存在；继续学习保留提前结束的轮
  eq(await page.locator('[data-act="summary-open"], [data-act="restart-mode"]').count(), 0, '首页无本轮小结/重新开始入口');
  includes(await page.locator('[data-testid="home-start"]').innerText(), '继续学习', '提前结束返回首页后可继续');
  // 重新进入运行并结束，再用错题建列表
  await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(250); await dismissPrompt(page);
  await page.locator('[data-act="session-end"]').click(); await page.waitForTimeout(300);
  await page.locator('[data-act="confirm-ok"]').click(); await waitView(page, 'summary');
  await page.locator('[data-act="summary-wrong-list"]').click(); await waitView(page, 'practice');
  const card = await page.locator('[data-testid="home-card"]').innerText();
  includes(card, '本轮错题', '用错题建列表后首页选中新列表');
  includes(card, '已作答 1/1', '错题列表包含 1 道题');
  includes(await page.locator('[data-testid="recent-row"]').innerText(), '本轮错题', '新列表进入最近行');
  // 再刷一轮：关闭只刷未刷后可重复复习已答题目
  await page.locator('[data-act="home-toggle-unseen"]').click(); await page.waitForTimeout(250);
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  await startRound(page); await answerCurrent(page, true); await finishRound(page);
  eq(await page.evaluate(() => document.body.dataset.view), 'summary', '再次完成进入小结');
  await page.locator('[data-act="summary-restart"]').click(); await waitView(page, 'run');
  eq(await page.evaluate(() => ({ i: sess.i, len: sess.list.length })), { i: 0, len: 1 }, '再刷一轮重新从第 1 题开始');
});

await test('列表库、当前范围与编辑入口', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  const lid = await page.evaluate(() => { const ai = COURSE_MAP['ai-cs-a']; const keys = ai.qs.filter(q => q.type === 'single').slice(0, 3).map(q => q.key); return createListFromKeys(keys, 'AI 小测', { source: 'manual', switchTo: false }).id; });
  await nav(page, 'lists');
  const lt = await appText(page);
  for (const s of ['选题', '列表', 'AI 小测', '切换', '管理列表']) includes(lt, s, '列表页：' + s);
  eq(await page.locator('[data-testid="list-card"]').count(), 1, '列表库展示自建列表（无默认列表）');
  eq(await page.locator('.list-gear-btn').count(), 1, '卡片只保留一个齿轮操作入口');
  eq(await page.locator('[data-testid="list-card"] [data-act="open-editor"]').count(), 0, '卡片不再直接放编辑按钮');
  eq(await page.locator('[data-testid="current-list-card"], [data-testid="current-list-hero"], .current-list-hero').count(), 0, '选题页无当前范围卡');
  await page.locator('.list-gear-btn').first().click(); await page.waitForTimeout(350);
  includes(await modalText(page), '编辑题目', '齿轮菜单含编辑题目');
  includes(await modalText(page), '重命名', '齿轮菜单含重命名');
  includes(await modalText(page), '删除列表', '齿轮菜单含删除');
  await closeModal(page);
  await page.locator('[data-testid="list-card"][data-list-name="AI 小测"] [data-act="list-open"]').click(); await waitView(page, 'practice');
  includes(await page.locator('[data-testid="home-card"]').innerText(), 'AI 小测', '点列表后首页选中');
  eq(await page.evaluate(() => currentScope()), { kind: 'list', id: lid }, '当前范围是所选列表');
  const rec = await page.locator('[data-testid="recent-row"]').innerText();
  includes(rec, 'AI 小测', '列表进入最近行');
  const firstChip = await page.locator('.home-recent-chip').first().innerText();
  includes(firstChip, 'AI 小测', '列表在最近行首位');
  eq(await page.locator('.home-recent-chip.on').first().innerText().then(x => x.includes('AI 小测')), true, '最近行选中列表');
  eq(await page.locator('[data-act="home-edit-list"]').count(), 1, '列表范围卡片有编辑入口');
  await page.locator('[data-act="home-edit-list"]').click(); await waitView(page, 'editor');
  includes(await appText(page), '保存', '编辑入口打开列表工作区');
  await page.locator('[data-act="ws-back"]').first().click(); await waitView(page, 'lists');
  // 切换课程再切回：每门课记范围（列表页切换课程后停留在列表页）
  await page.locator('#sideCourse').click(); await page.waitForTimeout(300);
  await page.locator('[data-act="course-pick"][data-course="xigai"]').click(); await page.waitForTimeout(500);
  await waitView(page, 'lists');
  eq(await page.evaluate(() => ({ c: S.course, kind: currentScope().kind, id: currentScope().id })), { c: 'xigai', kind: 'dynamic', id: 'all' }, '新课程默认动态全部');
  await page.locator('.side-nav [data-nav="practice"]').click(); await waitView(page, 'practice');
  await page.locator('#sideCourse').click(); await page.waitForTimeout(300);
  await page.locator('[data-act="course-pick"][data-course="ai-cs-a"]').click(); await waitView(page, 'practice');
  eq(await page.evaluate(() => currentScope()), { kind: 'list', id: lid }, '切回课程恢复上次列表范围');
});

await test('动态范围实时更新、只未刷隐藏与错题/收藏/薄弱', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.evaluate(() => {
    const qs = curCourse().qs.filter(q => q.type === 'single').slice(40, 43);
    recordAnswer(qs[0], false, 4, 'seq', ['A'], false);
    recordAnswer(qs[1], true, 2, 'seq', [qs[1].answer[0]], false);
    recordAnswer(qs[2], true, 2, 'seq', [qs[2].answer[0]], false);
    S.fav[qs[1].key] = Date.now(); save(true); render();
  });
  await page.waitForTimeout(350);
  eq((await page.locator('.home-scope-chip').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')), ['全部 1006', '错题 1', '收藏 1', '薄弱 3', '未刷 1003'], '动态数量实时更新');
  eq(await page.evaluate(() => S.progress[curCourse().qs.filter(q => q.type === 'single')[40].key].mastery), 0, '首答错 mastery 为 0');
  eq(await page.evaluate(() => S.progress[curCourse().qs.filter(q => q.type === 'single')[41].key].mastery), 5, '答对 mastery +5');
  await page.locator('[data-act="home-pick-scope"][data-scope-key="dyn:wrong"]').click(); await page.waitForTimeout(300);
  const wc = await page.locator('[data-testid="home-card"]').innerText();
  includes(wc, '共 1 题', '错题范围显示共 1 题');
  includes(wc, '本轮 0/1', '错题范围预测轮量 1');
  eq(await page.locator('[data-act="home-toggle-unseen"]').count(), 0, '错题范围隐藏只刷未刷');
  await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await dismissPrompt(page);
  await answerCurrent(page, true); await page.waitForTimeout(700);
  await finishRound(page);
  // 回到错题范围：不轮换，重新生成 1 题（本轮题量仍为 1）
  await page.locator('.summary-actions [data-go="practice"]').click(); await waitView(page, 'practice');
  includes(await page.locator('[data-testid="home-card"]').innerText(), '共 1 题', '错题答对 1 次未满 3 次，仍在错题本');
  await page.locator('[data-act="home-pick-scope"][data-scope-key="dyn:all"]').click(); await page.waitForTimeout(300);
  includes(await page.locator('[data-testid="home-card"]').innerText(), '已作答 3/1006', '全部范围显示全局已作答');
  awaits: {
    await page.locator('[data-act="home-pick-scope"][data-scope-key="dyn:unseen"]').click(); await page.waitForTimeout(250);
    eq(await page.locator('[data-act="home-toggle-unseen"]').count(), 0, '未刷范围隐藏开关');
    includes(await page.locator('[data-testid="home-card"]').innerText(), '共 1003 题', '未刷范围显示剩余题数');
  }
});

await test('闪记、速览、极速：字段权限与本轮口径', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await prepList(page, 4, { name: '四题混合', autoNext: false });
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  // 闪记
  await pickMode(page, 'remember');
  includes(await page.locator('[data-testid="home-card"]').innerText(), '本轮 0/4', '闪记卡片本轮 0/4');
  await startRound(page);
  await page.locator('[data-act="remember-reveal"]').click(); await page.waitForTimeout(250);
  await page.locator('[data-act="remember-rate"][data-rate="2"]').click(); await page.waitForTimeout(350);
  const pAfter = await page.evaluate(() => { const k = sess.keys[0]; return { p: S.progress[k], done: isDone(k) }; });
  eq(pAfter.p.attempts, 0, '闪记不增加 attempts');
  eq(pAfter.p.right, 0, '闪记不增加 right');
  eq(pAfter.p.wrong, 0, '闪记不增加 wrong');
  eq(pAfter.p.wrongBook, false, '闪记不进错题本');
  eq(pAfter.p.mastery, 5, '闪记会 +5 mastery');
  check(pAfter.p.due > Date.now() + 6 * 86400000, '闪记会到期约 7 天');
  eq(pAfter.done, true, '闪记任意评分标 done');
  await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(280);
  // 速览：不写字段
  await page.locator('[data-act="run-back"]').click(); await waitView(page, 'practice');
  await pickMode(page, 'overview');
  eq(await page.locator('[data-act="home-toggle-unseen"]').count(), 0, '速览不参与只刷未刷');
  await startRound(page);
  await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(300);
  const ov = await page.evaluate(() => ({ i: sess.i, seen: Object.keys(sess.seen || {}).length, done: isDone(sess.keys[1]) }));
  eq(ov, { i: 1, seen: 2, done: false }, '速览按已看计数且不写 done');
  await page.locator('[data-act="session-end"]').click(); await page.waitForTimeout(280);
  await page.locator('[data-act="confirm-ok"]').click(); await waitView(page, 'summary');
  const ovs = await appText(page);
  includes(ovs, '速览不记分', '速览小结不记分');
  includes(ovs, '2', '速览小结已看 2 题');
  await page.locator('.summary-actions [data-go="practice"]').click(); await waitView(page, 'practice');
  // 极速：仅客观题
  await prepList(page, 5, { name: '极速五题', autoNext: false });
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  await pickMode(page, 'quick');
  eq(await page.evaluate(() => buildRoundKeys('quick').every(k => ['single', 'multi', 'judge', 'fill'].includes(BY_KEY[k].type))), true, '极速仅取客观题');
  await startRound(page);
  eq(await page.evaluate(() => sess.quickSec), 15, '极速默认 15 秒');
  await answerCurrent(page, true); await page.waitForTimeout(600);
  eq(await page.evaluate(() => state.combo), 1, '极速连击 +1');
  eq(await page.evaluate(() => sess.list.every(q => ['single', 'multi', 'judge', 'fill'].includes(q.type))), true, '极速本轮全为客观题');
});

await test('判分、人工认可与全局 progress', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  // 构造 4 道混合题列表
  await page.evaluate(({ k }) => { createListFromKeys([k.judgeT, k.multiBC, k.fillText, k.calcPts], '混合四题', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); state.mode = 'seq'; save(true); render(); }, { k: K });
  await page.waitForTimeout(300);
  await startRound(page);
  // 判断题答错
  const j = await currentInfo(page);
  await page.locator(`.opt[data-judge="${j.answer[0] === 'T' ? 'F' : 'T'}"]`).click(); await page.waitForTimeout(300);
  let p = await page.evaluate(k => S.progress[k], K.judgeT);
  eq([p.attempts, p.right, p.wrong, p.wrongBook, p.mastery], [1, 0, 1, true, 0], '答错写入 attempts/wrong/错题本/掌握度');
  check(p.due > Date.now() + 20 * 3600000, '答错 due 约次日');
  await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(280);
  // 多选少选判错
  const m = await currentInfo(page);
  for (const L of m.answer.slice(0, Math.max(1, m.answer.length - 1))) await page.locator(`.opt[data-opt="${L}"]`).click();
  await page.locator('[data-act="submit"]').click(); await page.waitForTimeout(300);
  p = await page.evaluate(k => S.progress[k], K.multiBC);
  eq([p.attempts, p.right, p.wrong, p.wrongBook], [1, 0, 1, true], '多选少选按错计入');
  await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(280);
  // 填空：先答错，再人工认可
  const f = await currentInfo(page);
  const inputs = page.locator('.fillin');
  await inputs.nth(0).fill('错误'); await inputs.nth(1).fill('错误');
  await page.locator('[data-act="submitfill"]').click(); await page.waitForTimeout(300);
  p = await page.evaluate(k => S.progress[k], K.fillText);
  eq([p.wrong, p.wrongBook], [1, true], '填空部分/错误计入 wrongBook');
  await page.locator('[data-act="fillaccept"]').click(); await page.waitForTimeout(350);
  p = await page.evaluate(k => S.progress[k], K.fillText);
  eq([p.wrong, p.right, p.wrongBook, p.mastery], [0, 1, false, 5], '人工认可：wrong→right，掌握度重组，清错题本');
  eq(await page.evaluate(k => S.history.find(h => h.id === k && h.override), K.fillText) && true, true, '人工认可写入日志标记');
  await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(280);
  // 主观题 2A：提交 → 要点卡（折叠一条 / 展开全选）→ 提交自评
  const c = await currentInfo(page);
  eq(await page.locator('.dock-center').innerText(), '提交', '主观题提交前中槽为提交');
  eq(await page.locator('.dock-next').isDisabled(), true, '主观题提交前下一题置灰');
  eq(await page.locator('.dock-fav').count(), 0, '提交前不显示收藏');
  await page.locator('.essayin').fill('先建立模型，再比较路程与用时。');
  await page.locator('[data-act="submit-essay"]').click(); await page.waitForTimeout(350);
  eq(await page.locator('.ratecard').count(), 1, '提交后出现要点卡');
  eq(await page.locator('.answerbox').count(), 1, '提交后只显示你的作答，不显示参考答案');
  eq(await page.locator('.dock-fav').count(), 0, '待自评阶段不显示收藏');
  eq(await page.locator('.dock-center').innerText(), '提交自评', '待自评阶段中槽为提交自评');
  eq(await page.locator('.dock-next').isDisabled(), true, '待自评阶段下一题置灰');
  const cur0 = await page.evaluate(k => Number((sess.pointCur || {})[k] || 0), K.calcPts);
  eq(await page.locator('.ratecard-collapsed').count(), 1, '要点卡默认折叠（只显示当前一条）');
  await page.locator('.rate-yes').click(); await page.waitForTimeout(700);
  const afterRate = await page.evaluate(k => ({ cur: Number((sess.pointCur || {})[k] || 0), sel: (sess.pointSel || {})[k] || [] }), K.calcPts);
  eq(afterRate.cur, Math.min(c.points - 1, cur0 + 1), '答到后自动到下一个要点');
  check(afterRate.sel.includes(cur0), '答到写入选定状态');
  await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(300);
  eq(await page.locator('[data-point-toggle]').count(), c.points, '展开显示全部要点');
  eq(await page.locator('[data-point-toggle]:checked').count(), 1, '展开与折叠共用已选状态');
  const boxes = page.locator('[data-point-toggle]'); const n = await boxes.count();
  for (let i = 0; i < n; i++) if (!(await boxes.nth(i).isChecked())) await boxes.nth(i).check();
  await page.waitForTimeout(250);
  await page.locator('[data-act="selfpoints"]').click(); await page.waitForTimeout(450);
  eq(await page.locator('.ratecard').count(), 0, '提交自评后隐藏要点卡');
  eq(await page.locator('.dock-fav').count(), 1, '提交自评后中槽变收藏');
  includes(await page.locator('.dock-center').innerText(), '收藏', '提交自评后收藏替换提交自评');
  eq(await page.locator('.dock-next').isDisabled(), false, '提交自评后下一题可点');
  p = await page.evaluate(k => S.progress[k], K.calcPts);
  eq(p.right, 1, '主观自评答对写 right');
  eq(p.wrongBook, false, '自评答对不进错题本');
  eq(await page.evaluate(k => isDone(k), K.calcPts), true, '自评后 done');
  includes(await page.locator('.exp').innerText(), '自评', '自评后显示结果');
});

await test('列表新建、批量并/交、编辑移除与删除', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.evaluate(() => { S.set.autoNext = false; save(true); });
  await nav(page, 'lists');
  await page.locator('[data-act="new-list"]').first().click(); await waitView(page, 'editor');
  includes(await appText(page), '列表还是空的', '新建列表从空列表开始');
  await page.locator('[data-act="ws-add"]').click(); await waitView(page, 'builder');
  includes(await appText(page), '添加题目', '新增进入候选题目页');
  await page.locator('[data-ws-check]').nth(0).check();
  await page.locator('[data-ws-check]').nth(1).check();
  await page.locator('[data-act="ws-pick-confirm"]').click(); await waitView(page, 'editor');
  await page.locator('#wsName').fill('手动两题');
  await page.locator('[data-act="ws-save"]').click(); await waitView(page, 'lists');
  includes(await appText(page), '手动两题', '新建列表出现在选题页');
  eq(await page.evaluate(() => currentScope().kind), 'list', '新建列表成为当前范围');
  // 编辑并移除 1 题（显式保存）
  await page.locator('[data-testid="list-card"][data-list-name="手动两题"] .list-gear-btn').click(); await page.waitForTimeout(350);
  await page.locator('#modalRoot [data-act="open-editor"]').click(); await waitView(page, 'editor');
  const before = await page.evaluate(() => listById(currentScope().id).keys.length);
  await page.locator('[data-ws-check]').first().check();
  await page.locator('[data-act="ws-remove-selected"]').click(); await page.waitForTimeout(350);
  includes(await modalText(page), '从列表移除', '移除所选先确认');
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(500);
  await page.locator('[data-act="ws-save"]').click(); await waitView(page, 'lists');
  const after = await page.evaluate(() => listById(currentScope().id).keys.length);
  eq(after, before - 1, '工作区移除 1 题并显式保存');
  // 再建一个列表：并集/交集均保留原列表
  await page.evaluate(() => { const c = COURSE_MAP['math-analysis']; const ai = COURSE_MAP['ai-cs-a']; createListFromKeys(ai.qs.slice(1, 4).map(q => q.key), '列表B', { source: 'manual', switchTo: false }); save(true); render(); });
  await page.waitForTimeout(350);
  await page.locator('[data-act="lists-manage"]').click(); await page.waitForTimeout(250);
  await page.locator('[data-testid="list-card"][data-list-name="手动两题"] [data-act="list-select"]').click();
  await page.locator('[data-testid="list-card"][data-list-name="列表B"] [data-act="list-select"]').click();
  await page.locator('[data-act="batch-union"]').click(); await page.waitForTimeout(500);
  const union = await page.evaluate(() => ({ names: S.lists.map(l => l.name), merge: S.lists.find(l => l.source === 'merge') }));
  check(!!union.merge && union.merge.keys.length === 3, '并集生成新列表（3 题）', union.merge && union.merge.keys.length);
  check(union.names.includes('手动两题') && union.names.includes('列表B'), '并集保留原列表');
  includes(union.merge.name, '合并列表', '并集命名合并列表');
  // 交集：手动两题剩 1 题，列表B 3 题，交集 1 题
  await page.locator('[data-act="lists-manage"]').click(); await page.waitForTimeout(250);
  await page.locator('[data-testid="list-card"][data-list-name="手动两题"] [data-act="list-select"]').click();
  await page.locator('[data-testid="list-card"][data-list-name="列表B"] [data-act="list-select"]').click();
  await page.locator('[data-act="batch-intersect"]').click(); await page.waitForTimeout(500);
  const inter = await page.evaluate(() => ({ names: S.lists.map(l => l.name), hit: S.lists.find(l => l.source === 'intersect') }));
  check(!!inter.hit && inter.hit.keys.length === 1, '交集只保留共同题（1 题）', inter.hit && inter.hit.keys.length);
  check(inter.names.includes('手动两题') && inter.names.includes('列表B'), '交集保留原列表');
  includes(inter.hit.name, '共同题列表', '交集命名共同题列表');
  // 打开手动两题设为当前，再批量删除它：当前范围回动态全部
  await page.locator('[data-testid="list-card"][data-list-name="手动两题"] [data-act="list-open"]').click(); await waitView(page, 'practice');
  await nav(page, 'lists');
  await page.locator('[data-act="lists-manage"]').click(); await page.waitForTimeout(250);
  await page.locator('[data-testid="list-card"][data-list-name="手动两题"] [data-act="list-select"]').click();
  await page.locator('[data-act="batch-delete"]').click(); await page.waitForTimeout(350);
  includes(await modalText(page), '不可恢复', '批量删除确认说明');
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(500);
  check(!(await page.locator('[data-testid="list-card"][data-list-name="手动两题"]').count()), '删除后列表消失');
  eq(await page.evaluate(() => currentScope().kind), 'dynamic', '删除当前范围后回到动态全部');
});

await test('题库检索：共用选择器、查看/新建/加入当前与历史', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.evaluate(() => go('search')); await waitView(page, 'search');
  eq(await page.evaluate(() => ({ mode: state.picker.mode, course: state.picker.course, view: view })), { mode: 'search', course: 'ai-cs-a', view: 'search' }, '检索使用共用选择器，默认当前课程');
  includes(await appText(page), '题库检索', '共用选择器检索模式标题');
  await page.locator('#wsPickQuery').fill('图灵');
  await page.locator('#wsPickQuery').press('Enter'); await page.waitForTimeout(700);
  includes(await page.locator('#wsCount').innerText(), '找到 25 题', '检索显示命中数');
  eq(await page.locator('[data-act="ws-search-add-current"]').count(), 0, '动态范围不提供加入当前列表');
  eq(await page.locator('.ws-row-view').count() >= 1, true, '结果行提供查看题目');
  await page.locator('.ws-search-hist .chip-button').first().click(); await page.waitForTimeout(500);
  eq(await page.evaluate(() => state.picker.q), '图灵', '最近搜索可回填');
  await page.locator('[data-ws-check]').first().check(); await page.waitForTimeout(250);
  await page.locator('#wsSearchNew').click(); await waitView(page, 'practice');
  includes(await page.locator('[data-testid="home-card"]').innerText(), '检索选题', '检索新建列表回首页选中');
  includes(await page.locator('[data-testid="recent-row"]').innerText(), '检索选题', '新列表进入最近行');
  // 切到自建列表后检索可加入当前列表
  await page.locator('.side-nav [data-nav="lists"]').click(); await waitView(page, 'lists');
  await page.evaluate(() => go('search')); await waitView(page, 'search');
  await page.waitForTimeout(450);
  eq(await page.evaluate(() => state.picker.course), 'ai-cs-a', '再次进入检索仍默认当前课程');
  check(await page.locator('[data-act="ws-search-add-current"]').count() >= 1, '列表范围检索提供加入当前列表');
  await page.locator('[data-ws-check]').first().check(); await page.waitForTimeout(200);
  await page.locator('#wsSearchAdd').click(); await page.waitForTimeout(600);
  eq(await page.evaluate(() => ({ sel: Object.keys(state.picker.selected).length })), { sel: 0 }, '加入当前列表后清空检索选择');
  check(await page.evaluate(() => listValidKeys(currentListScope()).length >= 2), '加入当前列表写入成功');
});

await test('模考：短选、交卷、主观自评与报告；进度写入', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.locator('#sideCourse').click(); await page.waitForTimeout(300);
  await page.locator('[data-act="course-pick"][data-course="xigai"]').click(); await waitView(page, 'practice');
  await nav(page, 'exam');
  await page.locator('[data-act="start-exam"]').first().click(); await page.waitForTimeout(400);
  includes(await modalText(page), '选 2 道作答', '习概模考短选 4 选 2');
  await page.locator('input[name="shortpick"]').nth(0).check(); await page.locator('input[name="shortpick"]').nth(1).check();
  await page.locator('[data-act="startpickedexam"]').click(); await waitView(page, 'run'); await page.waitForTimeout(300);
  includes(await page.locator('#focusPrompt').innerText(), '进入全屏专注', '模考进入显示专注引导');
  await dismissPrompt(page);
  for (let i = 0; i < 4; i++){
    const q = await page.evaluate(() => { const q = activeQ(); return { type: q.type, points: (q.points || []).length, blanks: (q.blanks || []).map(b => b.accept[0]) }; });
    if (q.type === 'fill'){
      const ins = page.locator('.fillin'); for (let j = 0; j < await ins.count(); j++) await ins.nth(j).fill(q.blanks[j] || '');
      await page.locator('[data-act="submitfill"]').click();
    } else {
      await page.locator('.essayin').first().fill('模考主观题作答 ' + (i + 1));
      await page.locator('[data-act="submit-essay"]').click(); await page.waitForTimeout(300);
      if (q.points){
        await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(200);
        const boxes = page.locator('[data-point-toggle]'); const n = await boxes.count();
        for (let j = 0; j < n; j++) await boxes.nth(j).check();
        await page.waitForTimeout(150);
        await page.locator('[data-act="selfpoints"]').click();
      } else {
        await page.locator('[data-act="self"][data-self="1"]').click();
      }
    }
    await page.waitForTimeout(600);
    if (i < 3){ await page.locator('.dock-next').click(); await page.waitForTimeout(350); }
  }
  eq(await page.evaluate(() => Object.keys(sess.answers).length), 4, '模考 4 题均已作答');
  await page.locator('[data-act="finish-exam"]').first().click(); await page.waitForTimeout(350);
  includes(await modalText(page), '已答 4 / 4 题', '交卷确认显示已答 4/4');
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(800);
  await waitView(page, 'examreport');
  const rt = await appText(page);
  for (const s of ['各方向表现', '错题回顾', '各部分得分']) includes(rt, s, '模考报告：' + s);
  const saved = await store(page);
  eq(saved.exam.length, 1, '模考报告写入新存档');
  eq(saved.history.filter(h => h.mode === 'exam').length, 4, '模考 4 题均有日志');
  check(saved.progress[K.single] === undefined, '模考不污染未作答的列表题统计');
});

await test('我的：日志、导出 QMB4、导入合并/覆盖与预览', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.evaluate(() => { const q = curCourse().qs.find(x => x.type === 'single'); recordAnswer(q, true, 2, 'seq', [q.answer[0]], false); S.fav[q.key] = Date.now(); save(true); render(); });
  await nav(page, 'me');
  const mt = await appText(page);
  for (const s of ['我的', '导出完整备份', '仅导出进度', '导入存档', '数据管理', '课程管理', '记录与工具', '设置', '帮助与关于']) includes(mt, s, '我的 hub：' + s);
  check(!/今日练习入口/.test(mt), '我的页无今日练习入口开关');
  // 日志（经记录与工具子页）
  await page.locator('[data-go="tools"]').first().click(); await waitView(page, 'tools');
  await page.locator('[data-go="history"]').first().click(); await waitView(page, 'history');
  includes(await appText(page), '共 1 次作答', '答题日志显示总次数');
  await page.evaluate(() => go('me')); await waitView(page, 'me');
  // 导出
  await page.locator('[data-act="open-export"]').first().click(); await page.waitForTimeout(400);
  const code = await page.locator('#exportCode').inputValue();
  check(code.startsWith('QMB4-') && code.length > 400, '导出 QMB4 码');
  const ex = await modalText(page);
  includes(ex, '当前轮次', '导出摘要含当前轮次');
  includes(ex, 'QMB4', '导出摘要标注 QMB4');
  await closeModal(page);
  // 导入合并
  await page.locator('[data-act="open-import"]').first().click(); await page.waitForTimeout(350);
  includes(await modalText(page), 'QMB4 / QMB3 / QMB2 / QMB1', '导入提示支持新旧存档码');
  await page.locator('#importText').fill(code); await page.locator('[data-testid="import-parse"]').click(); await page.waitForTimeout(850);
  const pv = await modalText(page);
  for (const s of ['解析通过', '合并到本机', '覆盖本机', '已练题目', '当前轮次', '复习到期', '存档码 QMB4']) includes(pv, s, '导入预览：' + s);
  await page.locator('[data-testid="import-confirm"]').click(); await page.waitForTimeout(700);
  await waitView(page, 'me');
  includes(await page.locator('.banner').first().innerText(), '已合并：', '合并成功内联提示');
  // 覆盖模式预览
  await page.locator('[data-act="open-import"]').first().click(); await page.waitForTimeout(350);
  await page.locator('#importText').fill(code); await page.locator('[data-testid="import-parse"]').click(); await page.waitForTimeout(850);
  await page.locator('input[name="importMode"][value="replace"]').check(); await page.waitForTimeout(350);
  includes(await modalText(page), '当前：覆盖', '切换覆盖模式提示');
  includes(await modalText(page), '确认覆盖导入', '覆盖确认按钮');
  await page.locator('[data-testid="import-confirm"]').click(); await page.waitForTimeout(700);
  includes(await page.locator('.banner').first().innerText(), '已覆盖：', '覆盖成功提示');
  const after = await store(page);
  eq(Object.keys(after.progress).length, 1, '覆盖后进度条数');
  eq(after.fav ? Object.keys(after.fav).length : 0, 1, '覆盖后收藏保留');
});

await test('旧版存档导入：v1/v2/v3、旧今日列表与旧键隔离', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  const oldV2={ v: 2, app: 'V1.1.2', bank: '多学科', course: 'ai-cs-a', q: { 'ai-cs-a/c1-001': { a: 3, r: 2, w: 1, s: 1, t: Date.now()-1000, last: 'ok' } }, wrong: { 'qmb/js-002': { n: 2, s: 1, last: Date.now()-2000 } }, fav: { 'ai-cs-a/c1-004': Date.now() }, pos: { 'ai-cs-a/ALL/mix2': 3 }, set: { theme: 'light' } };
  const oldV1={ v: 1, app: 'V1.0', bank: '单课程', q: { 'js-001': { a: 2, r: 2, w: 0, s: 2, last: 'ok' }, 'js-002': { a: 1, r: 0, w: 1, s: 0, last: 'bad' } }, wrong: { 'js-002': { n: 1, s: 0, last: 1 } }, fav: { 'js-003': 1 }, pos: {}, set: { theme: 'dark' } };
  const r = await page.evaluate(({ v1, v2 }) => {
    function enc(tag, obj){ const s = JSON.stringify(obj); let c=0xFFFFFFFF; for(let i=0;i<s.length;i++){ let x=(c^s.charCodeAt(i))&0xFF; for(let k=0;k<8;k++) x=x&1?(x>>>1)^0xEDB88320:x>>>1; c=(c>>>8)^x; } c=((c^0xFFFFFFFF)>>>0).toString(16).padStart(8,'0'); return 'QMB'+tag+'-'+c+'-'+btoa(unescape(encodeURIComponent(s))); }
    const a = parseSavePayload(JSON.stringify(v2));
    const b = parseSavePayload(enc(2, { v: 2, app: 'V1.1.2', bank: '多学科', data: v2 }));
    const c = parseSavePayload(enc(1, { v: 1, app: 'V1.0', bank: '单课程', data: v1 }));
    return { a: { ok:a.ok, legacy:a.meta?.legacy, keys:Object.keys(a.incoming.progress), rounds:Object.keys(a.incoming.rounds), scope:a.incoming.scopeByCourse['ai-cs-a'], lists:a.incoming.lists.length }, b: { ok:b.ok, label:b.meta?.label }, c: { ok:c.ok, label:c.meta?.label, keys:Object.keys(c.incoming.progress), scope:c.incoming.scopeByCourse['qmb'] } };
  }, { v1: oldV1, v2: oldV2 });
  check(r.a.ok && r.a.legacy, 'v2 原始 JSON 解析为旧版');
  eq(r.a.keys, ['ai-cs-a/c1-001', 'qmb/js-002'], 'v2 统计/错题映射为 progress');
  eq(r.a.rounds, ['seq'], 'v2 pos>0 触发 seq 当前轮');
  eq(r.a.scope, { kind: 'dynamic', id: 'all' }, 'v2 默认列表映射为动态全部');
  eq(r.a.lists, 0, 'v2 默认列表退场（默认练习=动态全部）');
  check(r.b.ok && r.b.label === '存档码 QMB2', 'QMB2 存档码可解析');
  check(r.c.ok && r.c.label === '存档码 QMB1', 'QMB1 存档码可解析');
  eq(r.c.keys, ['qmb/js-001', 'qmb/js-002'], 'v1 单课程题号补全 qmb/ 前缀');
  // 旧已存今日列表按普通列表保留；旧临时今日列表丢弃
  const oldV3 = { v: 3, app: 'V2.0.0', bank: '多学科', course: 'ai-cs-a', q: {}, wrong: {}, fav: {}, notes: {}, lists: [{ id: 'default:ai-cs-a', name: '默认练习', courseId: 'ai-cs-a', default: true, keys: ['ai-cs-a/c1-001'], createdAt: 1, updatedAt: 1 }, { id: 'l-daily', name: '今日练习 · 12月20日', courseId: 'ai-cs-a', default: false, source: 'daily', keys: ['ai-cs-a/c1-001'], createdAt: 1, updatedAt: 1 }, { id: 'daily:2026-12-28', name: '今日练习 · 12月28日', courseId: 'ai-cs-a', default: false, ephemeral: true, source: 'daily', keys: ['ai-cs-a/c1-001'], createdAt: 1, updatedAt: 1 }], currentListId: 'daily:2026-12-28', listProgress: {}, set: { theme: 'light' } };
  const v3res = await page.evaluate(old => { const r = parseSavePayload(JSON.stringify(old)); return { ok: r.ok, lists: r.incoming.lists.map(l => ({ name: l.name, source: l.source, eph: l.ephemeral })), scope: r.incoming.scopeByCourse['ai-cs-a'] }; }, oldV3);
  check(v3res.ok, 'v3 原始 JSON 可解析');
  check(v3res.lists.some(l => l.name.includes('12月20日') && l.source === 'saved'), '旧已存今日列表转普通列表保留');
  check(!v3res.lists.some(l => l.id === 'default:ai-cs-a'), '旧默认列表退场');
  check(!v3res.lists.some(l => l.name.includes('12月28日')), '旧临时今日列表丢弃');
  eq(v3res.scope, { kind: 'dynamic', id: 'all' }, '旧临时当前列表回动态全部');
  // 旧键隔离：导入前后旧键不变
  const keysBefore = await page.evaluate(() => localStorage.getItem('qmb_v21_bank'));
  const oldSeed = { old: { qmb_bank_v3: JSON.stringify(oldV3) } };
  const { page: p2 } = await fresh({ seed: oldSeed });
  const guide = await modalText(p2);
  includes(guide, '导入旧版存档', '首启显示导入旧版存档引导');
  includes(guide, '不会自动带入', '引导说明不会自动带入');
  await p2.locator('[data-act="legacy-guide-read"]').click(); await p2.waitForTimeout(900);
  includes(await modalText(p2), '本机旧版存档', '读取本机旧版存档进入预览');
  await p2.locator('[data-testid="import-confirm"]').click(); await p2.waitForTimeout(750);
  await waitView(p2, 'practice');
  check(await p2.evaluate(() => !!localStorage.getItem('qmb_bank_v3')), '导入后旧键仍保留');
  check(await p2.evaluate(() => !!localStorage.getItem('qmb_v21_bank')), '导入后新键写入');
});

await test('新增回归：横滑渐隐/仅点击滚入、禁用引导、IME、导入原位刷新', async () => {
  // 横滑：隐藏滚动条、溢出侧渐隐、仅点击时滚入选中项
  {
    const { page } = await fresh({}, { width: 280, height: 760 });
    await page.evaluate(() => {
      const singles = curCourse().qs.filter(q => q.type === 'single').slice(0, 8);
      for (let i = 0; i < 8; i++) createListFromKeys([singles[i].key], '很长很长的自建列表名称' + (i + 1), { source: 'manual', switchTo: true, mode: 'seq' });
      S.scopeByCourse[S.course] = { kind: 'dynamic', id: 'all' }; save(true); render();
    });
    await page.waitForTimeout(700);
    const rows = await page.evaluate(() => { const r = document.querySelector('[data-testid="recent-row"]'); const d = document.querySelector('[data-testid="dynamic-row"]'); return { recentOverflow: r.scrollWidth > r.clientWidth + 4, dynOverflow: d.scrollWidth > d.clientWidth + 4, fadeR: r.classList.contains('fade-right'), fadeL: r.classList.contains('fade-left'), scrollbar: getComputedStyle(r).scrollbarWidth, dynScrollbar: getComputedStyle(d).scrollbarWidth }; });
    check(rows.recentOverflow, '最近列表溢出');
    eq(rows.fadeR, true, '右侧溢出时渐隐');
    eq(rows.fadeL, false, '左侧未溢出时不渐隐');
    const initMask = await page.evaluate(() => { const d = document.querySelector('[data-testid="dynamic-row"]'); const c = getComputedStyle(d); return c.maskImage || c.webkitMaskImage || ''; });
    check(!/transparent 0/.test(initMask), '初始最左端只做右侧渐隐（左侧「全部」不被虚化）', initMask);
    eq(rows.scrollbar, 'none', '最近列表滚动条已隐藏');
    eq(rows.dynScrollbar, 'none', '动态范围滚动条已隐藏');
    check(rows.dynOverflow, '280 宽动态范围溢出（窄屏渐隐回归）');
    // 点击最右的动态胶囊（未刷）：选中后应自动滚入可见
    await page.locator('.home-scope-chip').last().click(); await page.waitForTimeout(900);
    const afterClick = await page.evaluate(() => { const r = document.querySelector('[data-testid="dynamic-row"]'); const c = r.querySelector('.home-scope-chip.on'); const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { visible: cr.left >= rr.left - 1 && cr.right <= rr.right + 1, fadeL: r.classList.contains('fade-left'), fadeR: r.classList.contains('fade-right'), scrollLeft: Math.round(r.scrollLeft) }; });
    eq(afterClick.visible, true, '点击胶囊后选中项自动滚入可见');
    eq(afterClick.fadeL, true, '滚入后左侧出现渐隐');
    // 手动滑回最左：不应触发自动滚回（可见性检查只在点击时）
    await page.evaluate(() => { document.querySelector('[data-testid="dynamic-row"]').scrollLeft = 0; }); await page.waitForTimeout(500);
    const afterManual = await page.evaluate(() => { const r = document.querySelector('[data-testid="dynamic-row"]'); const c = r.querySelector('.home-scope-chip.on'); const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { visible: cr.left >= rr.left - 1 && cr.right <= rr.right + 1, fadeL: r.classList.contains('fade-left'), fadeR: r.classList.contains('fade-right') }; });
    eq(afterManual.visible, false, '手动滑动不会触发自动滚入（可见性检查只在点击时）');
    eq(afterManual.fadeL, false, '手动滑到最左后渐隐状态更新');
    eq(afterManual.fadeR, true, '手动滑回最左后右侧仍渐隐');
    // 点击最近列表最后一项：重排到首位并可见
    await page.locator('.home-recent-chip').last().click(); await page.waitForTimeout(800);
    const rec = await page.evaluate(() => { const r = document.querySelector('[data-testid="recent-row"]'); const c = r.querySelector('.home-recent-chip.on'); const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { first: r.querySelector('.home-recent-chip') === c, visible: cr.left >= rr.left - 1 && cr.right <= rr.right + 1 }; });
    eq(rec, { first: true, visible: true }, '点击最近列表后置首并可见');
  }
  // 4B：禁用态开始仍为「开始学习」；点击 → 高亮定位 + 短引导 + 一键换到全部
  {
    const { page } = await fresh({}, { width: 390, height: 844 });
    await page.locator('[data-act="home-pick-scope"][data-scope-key="dyn:wrong"]').click(); await page.waitForTimeout(350);
    const blocked = await page.evaluate(() => { const s = document.querySelector('[data-testid="home-start"]'); return { text: s.innerText.trim(), blocked: s.classList.contains('is-blocked'), disabled: s.disabled }; });
    eq(blocked, { text: '开始学习', blocked: true, disabled: false }, '无可练题目时开始胶囊置灰但可点击');
    await page.locator('[data-testid="home-start"]').click(); await page.waitForTimeout(450);
    includes(await modalText(page), '暂时没有可练题目', '弹出短引导');
    includes(await modalText(page), '换到全部题目', '引导提供可执行建议');
    eq(await page.locator('.home-guide-target').count(), 1, '已滚动并高亮对应区域');
    await page.locator('[data-act="home-fix-all"]').click(); await page.waitForTimeout(500);
    eq(await page.evaluate(() => currentScope()), { kind: 'dynamic', id: 'all' }, '一键换到全部题目');
    eq(await page.locator('#modalRoot').innerText().then(x => x.trim()), '', '引导关闭');
  }
  // IME：组合输入期间不重绘、不搜索；结束后再出结果（工作区新增候选页）
  {
    const { page } = await fresh({}, { width: 1280, height: 900 });
    await nav(page, 'lists'); await page.locator('[data-act="new-list"]').first().click(); await waitView(page, 'editor');
    await page.locator('[data-act="ws-add"]').click(); await waitView(page, 'builder');
    await page.waitForTimeout(350);
    await page.evaluate(() => { const el = document.querySelector('#wsPickQuery'); el.dataset.ident = 'keep'; el.focus(); el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' })); el.value = "tu'l"; el.dispatchEvent(new InputEvent('input', { bubbles: true, data: "tu'l", isComposing: true, inputType: 'insertCompositionText' })); });
    await page.waitForTimeout(550);
    const during = await page.evaluate(() => { const el = document.querySelector('#wsPickQuery'); return { val: el && el.value, ident: el && el.dataset.ident, summary: document.getElementById('wsSummary')?.innerText || '' }; });
    eq([during.val, during.ident], ["tu'l", 'keep'], '拼音组合期间输入框未重建');
    includes(during.summary, '1,230', '组合期间不提前筛选');
    await page.evaluate(() => { const el = document.querySelector('#wsPickQuery'); el.value = '图灵'; el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '图灵' })); el.dispatchEvent(new InputEvent('input', { bubbles: true, data: '图灵', inputType: 'insertCompositionText' })); });
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => ({ val: document.querySelector('#wsPickQuery')?.value, summary: document.getElementById('wsSummary')?.innerText || '' }));
    eq(after.val, '图灵', '组合结束后保留最终中文');
    includes(after.summary, '找到 25 题', '组合结束后按最终关键词筛选');
  }
  // 导入：切换合并/覆盖原位刷新，不重建弹层、不丢滚动位置
  {
    const { page } = await fresh({}, { width: 1280, height: 900 });
    await page.evaluate(() => { const q = curCourse().qs.find(x => x.type === 'single'); recordAnswer(q, true, 2, 'seq', [q.answer[0]], false); save(true); render(); });
    await nav(page, 'me');
    await page.locator('[data-act="open-export"]').first().click(); await page.waitForTimeout(400); const code = await page.locator('#exportCode').inputValue();
    await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(250);
    await page.locator('[data-act="open-import"]').first().click(); await page.waitForTimeout(300);
    await page.locator('#importText').fill(code); await page.locator('[data-testid="import-parse"]').click(); await page.waitForTimeout(850);
    await page.evaluate(() => { const d = document.querySelector('#modalRoot .modal-dialog'); d.dataset.ident = 'same'; const b = document.querySelector('#modalRoot .modal-body'); if (b){ const max = Math.max(0, b.scrollHeight - b.clientHeight); b.scrollTop = Math.min(100, max); window.__importScrollBefore = b.scrollTop; } else window.__importScrollBefore = 0; });
    await page.locator('input[name="importMode"][value="replace"]').check(); await page.waitForTimeout(400);
    const st = await page.evaluate(() => { const d = document.querySelector('#modalRoot .modal-dialog'); const b = document.querySelector('#modalRoot .modal-body'); return { ident: d && d.dataset.ident, open: document.body.classList.contains('modal-open'), scroll: b ? b.scrollTop : -1, before: window.__importScrollBefore, mode: state.import.mode, btn: document.querySelector('[data-testid="import-confirm"]')?.innerText || '', hint: document.querySelector('#importModeHint')?.innerText || '' }; });
    eq(st.ident, 'same', '切换模式不重建弹层');
    eq(st.open, true, '弹层保持打开');
    eq(st.mode, 'replace', '模式切为覆盖');
    includes(st.btn, '确认覆盖导入', '底部按钮原位更新为覆盖');
    includes(st.hint, '当前：覆盖', '预览提示原位更新');
    check(st.before > 0, '导入预览内容可滚动（保存滚动位置前提）', st.before);
    eq(st.scroll, st.before, '弹层滚动位置保持');
  }
});

await test('下拉列表统一：列表/工作区/检索/弹窗/日志', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  await page.evaluate(() => { const c = curCourse(); createListFromKeys(c.qs.slice(0, 3).map(q => q.key), '下拉测试', { source: 'manual', switchTo: false }); save(true); render(); });
  await nav(page, 'lists'); await page.waitForTimeout(350);
  eq(await page.locator('select:not(.dd-native)').count(), 0, '列表页原生 select 全部隐藏');
  eq(await page.locator('.dd-trigger').count(), 1, '列表排序改为 1 个自定义触发');
  check(await page.locator('.dd-trigger').first().evaluate(el => el.classList.contains('home-mode-btn')), '触发沿用图2胶囊材质');
  await page.locator('.dd-trigger').first().click(); await page.waitForTimeout(300);
  eq(await page.locator('.dd-menu.home-mode-menu').count(), 1, '菜单复用图2面板材质');
  includes(await page.locator('.dd-menu').innerText(), '最近使用', '含排序选项');
  eq(await page.locator('.dd-menu .dd-item.on .home-mode-check').count(), 1, '当前项高亮并带 check');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  eq(await page.evaluate(() => state.lists.sort), 'created', '键盘下移+回车选择最近创建');
  eq(await page.locator('.dd-menu').count(), 0, '选择后菜单关闭');
  includes(await page.locator('.dd-trigger').first().innerText(), '最近创建', '触发文案同步');
  eq(await page.evaluate(() => document.querySelector('[data-lists-sort]').value), 'created', '原生 select 值同步');
  // 工作区筛选（展开筛选面板后）
  await page.locator('[data-testid="list-card"][data-list-name="下拉测试"] .list-gear-btn').click(); await page.waitForTimeout(350);
  await page.locator('#modalRoot [data-act="open-editor"]').click(); await waitView(page, 'editor');
  await page.waitForTimeout(350);
  eq(await page.locator('.dd-trigger').count(), 6, '工作区 6 个筛选均自定义');
  eq(await page.locator('select:not(.dd-native)').count(), 0, '工作区原生 select 全部隐藏');
  await page.locator('.dd-trigger').nth(4).click(); await page.waitForTimeout(250);
  await page.locator('.dd-menu .dd-item').filter({ hasText: '错题 / 薄弱' }).click(); await page.waitForTimeout(450);
  eq(await page.evaluate(() => state.ws.status), 'wrong', '状态筛选经自定义菜单生效');
  // 检索使用共用选择器：同样 6 个筛选下拉
  await page.evaluate(() => go('search')); await waitView(page, 'search');
  await page.waitForTimeout(350);
  eq(await page.locator('.dd-trigger').count(), 6, '检索 6 个筛选均自定义');
  await page.locator('.dd-trigger').nth(1).click(); await page.waitForTimeout(250);
  await page.locator('.dd-menu .dd-item').filter({ hasText: '全部课程' }).click(); await page.waitForTimeout(500);
  eq(await page.evaluate(() => state.picker.course), 'all', '课程筛选经自定义菜单切到全部课程');
  includes(await page.locator('.dd-trigger').nth(1).innerText(), '全部课程', '触发文案更新为全部课程');
  // 弹窗内下拉（薄弱点弹窗）
  await page.evaluate(() => { recordAnswer(curCourse().qs.find(q => q.type === 'single'), false, 4, 'seq', ['A'], false); save(true); render(); openWeakDialog(); });
  await page.waitForTimeout(500);
  eq(await page.locator('#modalRoot .dd-trigger').count(), 1, '弹窗内下拉也增强');
  await page.locator('#modalRoot .dd-trigger').click(); await page.waitForTimeout(250);
  eq(await page.locator('.dd-menu').count(), 1, '弹窗内菜单打开');
  check(await page.evaluate(() => Number(getComputedStyle(document.querySelector('.dd-menu')).zIndex) > 100), '菜单层级高于弹窗');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  eq(await page.locator('.dd-menu').count(), 0, 'Escape 先关菜单');
  eq(await page.locator('.modal-dialog').count(), 1, 'Escape 不关闭弹窗');
  await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(250);
  // 我的 hub 无下拉；日志页保留 2 个（先离开检索全屏层）
  await page.evaluate(() => go('me')); await waitView(page, 'me');
  eq(await page.locator('select:not(.dd-native)').count(), 0, '我的页无原生 select 残留');
  eq(await page.locator('.dd-trigger').count(), 0, '我的 hub 无筛选下拉');
  await page.evaluate(() => go('history')); await waitView(page, 'history');
  eq(await page.locator('.dd-trigger').count(), 2, '日志页 2 个筛选均自定义');
  eq(await page.locator('select:not(.dd-native)').count(), 0, '日志页原生 select 全部隐藏');
});

await test('修订二：固定自评坞、2B 收起落点、圆形侧钮与判断图标', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  await page.evaluate(({ j, c }) => {
    createListFromKeys([j, c, 'ai-cs-a/c1-001'], '自评坞演示', { source: 'manual', switchTo: true, mode: 'seq' });
    setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render();
  }, { j: K.judgeT, c: K.calcPts });
  await page.waitForTimeout(380);
  const hl = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="home-card"]');
    const row = card.querySelector('.home-scope-title-row');
    const t = row.querySelector('.home-scope-title'), e = row.querySelector('.home-edit-btn');
    const mode = card.querySelector('.home-card-foot .home-mode-btn');
    const tr = t.getBoundingClientRect(), er = e ? e.getBoundingClientRect() : null, mr = mode.getBoundingClientRect();
    return { firstRow: row === card.querySelector('.home-card-main').firstElementChild, aligned: er ? (Math.abs(er.top - tr.top) <= 2 && er.right >= tr.right) : null, modeInFoot: !!mode, modeH: Math.round(mr.height), noHead: !document.querySelector('.home-config-head'), noTitle: !card.innerText.includes('本轮设置') };
  });
  eq(hl.firstRow, true, '卡片首行是标题行');
  eq(hl.aligned, true, '编辑按钮与标题平齐居右');
  eq(hl.modeInFoot, true, '模式选择器位于卡片底部');
  check(hl.modeH <= 40, '模式选择器已缩小（≤40px）', hl.modeH);
  eq(hl.noHead, true, '本轮设置标题已删除');
  eq(hl.noTitle, true, '卡片内无本轮设置字样');
  await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await dismissPrompt(page);
  // 判断题图标
  const jk = await page.evaluate(() => [...document.querySelectorAll('.opt .k')].map(k => ({ svg: !!k.querySelector('svg'), text: k.innerText.trim() })));
  eq(jk.length, 2, '判断题 2 个选项');
  eq(jk.every(x => x.svg && x.text === ''), true, '判断题正确/错误用 SVG 图标（不再是 √ 字符）');
  await page.locator('.opt[data-judge="T"]').click(); await page.waitForTimeout(300);
  await page.locator('.dock-next').click(); await page.waitForTimeout(420);
  // 第 2 题：圆形侧钮 + 可点/置灰对比
  const dk = await page.evaluate(() => {
    const g = el => { const c = getComputedStyle(el); return { r: c.borderRadius, w: Math.round(el.getBoundingClientRect().width), op: c.opacity, dis: el.disabled, label: el.getAttribute('aria-label'), text: el.innerText.trim() }; };
    return { i: sess.i, prev: g(document.querySelector('.dock-prev')), next: g(document.querySelector('.dock-next')) };
  });
  eq(dk.i, 1, '进入第 2 题');
  eq([dk.prev.r, dk.next.r], ['50%', '50%'], '上一题/下一题改为圆形');
  eq(dk.prev.w, 44, '侧钮 44px');
  eq([dk.prev.text, dk.next.text], ['', ''], '侧钮仅图标、无文字');
  eq([dk.prev.label, dk.next.label], ['上一题', '下一题'], '侧钮保留 aria-label');
  eq([dk.prev.dis, dk.next.dis], [false, true], '上一题可点、下一题置灰');
  check(Number(dk.prev.op) === 1 && Number(dk.next.op) < 0.6, '可点/置灰透明度明显区分', { prev: dk.prev.op, next: dk.next.op });
  // 专注模式坞上移
  await page.locator('#btnFocus').click(); await page.waitForTimeout(320);
  const fb = await page.evaluate(() => { const d = document.querySelector('.run-dock').getBoundingClientRect(); return { bottom: Math.round(innerHeight - d.bottom), focus: document.body.classList.contains('focus-mode') }; });
  eq(fb.focus, true, '进入全屏专注');
  check(fb.bottom >= 28, '手机全屏专注时坞上移（≥28px）', fb);
  await page.locator('#focusHandle').click(); await page.waitForTimeout(320);
  // 提交 → 固定自评坞
  await page.locator('.essayin').fill('先建模，再比较路程与用时。');
  await page.locator('[data-act="submit-essay"]').click(); await page.waitForTimeout(1000);
  const sd = await page.evaluate(() => {
    const d = document.querySelector('.run-dock'), rc = document.querySelector('.run-dock .ratecard'), y = document.querySelector('.yourans'), qc = document.querySelector('.qcard');
    const dr = d.getBoundingClientRect(), yr = y.getBoundingClientRect();
    return { hasRate: d.classList.contains('has-rate'), rateInDock: !!rc, rateInQcard: !!qc.querySelector('.ratecard'), pos: getComputedStyle(d).position, dockBottom: Math.round(innerHeight - dr.bottom), answerAbove: yr.bottom <= dr.top + 2, answerExists: !!y };
  });
  eq(sd.hasRate, true, '自评态坞展开为面板');
  eq(sd.rateInDock, true, '要点卡位于固定自评坞内');
  eq(sd.rateInQcard, false, '题目内容流中不再放要点卡');
  eq(sd.pos, 'fixed', '自评坞固定不随内容滚动');
  eq(sd.dockBottom, 20, '手机普通运行坞底边距 20px');
  eq([sd.answerExists, sd.answerAbove], [true, true], '提交后你的作答在坞上方可见');
  // 2B：展开勾选后收起跳下一条未勾选；无改动则不跳
  await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(350);
  const n = await page.locator('[data-point-toggle]').count();
  check(n >= 4, '本题至少 4 个要点', n);
  await page.locator('[data-point-toggle]').nth(1).check(); await page.locator('[data-point-toggle]').nth(2).check(); await page.waitForTimeout(260);
  await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(450);
  const c1 = await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), prog: (document.querySelector('.ratecard-progress')?.innerText || '').replace(/\s+/g, ' ').trim() }));
  eq(c1.cur, 3, '2B：勾选第 2/3 条后收起跳到第 4 条');
  eq(c1.prog, '要点 4 / ' + n, '进度显示要点 4');
  await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(300); await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(450);
  eq(await page.evaluate(() => Number((sess.pointCur || {})[activeQ().key] || 0)), 3, '2B：只展开不改动，收起停在当前条');
});

await test('V2.4.2：知识卡按课程/公式渲染/导入题库携带', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  // 按课程取卡，不再使用全局 key
  const shapes = await page.evaluate(() => ({ ai: Object.keys(knowledgeFor({ id: 'ai-cs-a' })).length, xigai: Object.keys(knowledgeFor({ id: 'xigai' })).length, ai1: Object.keys(knowledgeFor({ id: 'ai-cs-a' })).includes('c1'), xigai1: Object.keys(knowledgeFor({ id: 'xigai' })).includes('c1') }));
  eq(shapes.ai, 10, 'AI 课程按课程命名空间挂 10 章知识卡');
  eq(shapes.xigai, 0, '习概没有知识卡');
  check(shapes.ai1 && !shapes.xigai1, '知识卡按课程隔离，不串课', shapes);
  // 知识卡公式走 KaTeX
  await page.evaluate(() => { knowledgeFor({ id: 'ai-cs-a' }).c1.cards[0].points[0] = '公式测试 $x^2+1$ 与粗体 **要点**'; });
  await page.locator('[data-act="open-knowledge"]').first().click(); await page.waitForTimeout(450);
  const kf = await page.evaluate(() => ({ katex: document.querySelectorAll('.kn-points .katex').length, text: document.querySelector('.kn-points')?.innerText || '', bold: document.querySelectorAll('.kn-points .bold').length }));
  check(kf.katex > 0, '知识卡要点渲染 KaTeX 公式', kf);
  check(kf.bold > 0, '知识卡要点支持粗体', kf.bold);
  await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(250);
  // 导入题库包携带知识卡（含公式）；示例包同时验证 7 题 + 证明 + 知识卡
  const imp = await page.evaluate(() => { const r = importBankPackage(sampleBankPackage()); return { ok: r.ok, errs: r.errors, n: r.stats && r.stats.count }; });
  check(imp.ok, '示例题库包通过导入校验', imp);
  eq(imp.n, 7, '示例题库含 6 题型 + 证明共 7 题');
  const kn = await page.evaluate(() => { const r = importBankPackage(sampleBankPackage()); S.course = 'demo-course'; render(); return { n: Object.keys(knowledgeFor({ id: 'demo-course' })).length, c: knowledgeFor({ id: 'demo-course' }).d1.cards[0].title }; });
  eq(kn.n, 1, '导入课程携带 knowledge');
  await page.locator('[data-act="open-knowledge"]').first().click(); await page.waitForTimeout(450);
  const ik = await page.evaluate(() => ({ title: document.querySelector('.kn-card-title')?.innerText || '', katex: document.querySelectorAll('.kn-card .katex').length, body: document.body.innerText.includes('勾股定理') }));
  check(ik.body && ik.katex > 0, '导入课程知识卡可展示并渲染公式', ik);
});

await test('V2.4.2：知识卡章节筛选、最近列表课程色点、旧列表保留与空工作区', async () => {
  const { page } = await fresh({}, { width: 1280, height: 900 });
  // 知识卡筛选：全部 + 各章；点章节只显示本章；不再有旧说明
  await page.locator('[data-act="open-knowledge"]').first().click(); await page.waitForTimeout(400);
  const kh = await page.evaluate(() => ({ title: document.querySelector('#modalTitle')?.innerText || '', sub: document.querySelector('.modal-sub')?.innerText || '', chips: [...document.querySelectorAll('.kn-chip')].map(x => x.innerText), on: document.querySelectorAll('.kn-chip.on').length, chapters: document.querySelectorAll('.kn-chapter').length, visible: [...document.querySelectorAll('.kn-chapter')].filter(x => !x.hidden).length }));
  eq(kh.title, '各章知识卡', '各章知识卡标题');
  check(kh.chips.length >= 3 && kh.chips[0] === '全部', '顶部有全部+章节筛选', kh.chips);
  eq(kh.on, 1, '默认只选中全部');
  eq(kh.visible, kh.chapters, '默认显示全部章节');
  check(!/选择方向后可只看本章/.test(kh.sub), '旧说明文字已移除');
  await page.locator('.kn-chip').nth(1).click(); await page.waitForTimeout(250);
  const kf = await page.evaluate(() => ({ title: document.querySelector('#modalTitle')?.innerText || '', on: [...document.querySelectorAll('.kn-chip.on')].map(x => x.innerText), visible: [...document.querySelectorAll('.kn-chapter')].filter(x => !x.hidden).length, total: document.querySelectorAll('.kn-chapter').length }));
  eq(kf.title, '本章知识卡', '筛选后标题变本章知识卡');
  eq(kf.visible, 1, '筛选后只显示所选章节');
  eq(kf.on.length, 1, '仅所选章节芯片高亮');
  await page.locator('.kn-chip').first().click(); await page.waitForTimeout(200);
  eq(await page.evaluate(() => document.querySelectorAll('.kn-chapter:not([hidden])').length), kf.total, '点全部恢复所有章节');
  await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(250);
  // 动态行与最近行都带课程色点；当前课程色为 AI 青绿
  const dots = await page.evaluate(() => ({ dyn: [...document.querySelectorAll('.home-scope-chip')].map(x => x.querySelector('.home-course-dot')?.style.getPropertyValue('--cc')) }));
  eq(dots.dyn.length, 5, '动态行 5 个色点');
  eq(dots.dyn.every(c => c === '#0f766e'), true, '动态行统一当前课程色');
  // 准备跨课程最近 + 旧今日 + 旧混刷（默认列表已退场）
  await page.evaluate(() => {
    const ai = COURSE_MAP['ai-cs-a'], qmb = COURSE_MAP.qmb, math = COURSE_MAP['math-analysis'];
    const keys = c => c.qs.slice(0, 2).map(q => q.key);
    const a = createListFromKeys(keys(ai), 'AI自定义', { source: 'manual', switchTo: false, mode: 'seq' });
    const q = createListFromKeys(keys(qmb), '启明自定义', { source: 'manual', switchTo: false, mode: 'seq' });
    const m = createListFromKeys(keys(math), '工数自定义', { source: 'manual', switchTo: false, mode: 'seq' });
    S.lists.push({ id: 'legacy-daily', name: '今日练习 · 12-24', courseId: 'ai-cs-a', default: false, ephemeral: false, source: 'saved', legacyDaily: true, keys: keys(ai), createdAt: 1, updatedAt: 1 });
    S.lists.push({ id: 'legacy-mix', name: '全部可练题', courseId: '__mix__', default: false, ephemeral: false, source: 'mix', keys: [...keys(ai), ...keys(qmb)], createdAt: 1, updatedAt: 1 });
    touchRecentList('legacy-daily'); touchRecentList('legacy-mix'); touchRecentList(q.id); touchRecentList(m.id); touchRecentList(a.id);
    save(true); render();
  });
  await page.waitForTimeout(400);
  const rc = await page.evaluate(() => [...document.querySelectorAll('.home-recent-chip')].map(c => ({ t: c.innerText.replace(/\s+/g, ' ').trim(), cc: c.querySelector('.home-course-dot')?.style.getPropertyValue('--cc'), title: c.getAttribute('title') || '' })));
  check(rc.length >= 3, '最近行有多个列表', rc.length);
  check(!rc.some(x => /今日练习/.test(x.t)), '历史今日练习不进入最近行');
  check(!rc.some(x => /全部可练题/.test(x.t)), '旧混刷列表不进入最近行');
  const colors = new Set(rc.map(x => x.cc));
  check(colors.has('#0f766e') && colors.has('#6d4ce0') && colors.has('#2a5cf0'), '最近行用三课程色区分', rc);
  eq(rc[0].title.includes('人工智能A'), true, '当前课程列表排最前', rc[0]);
  check(rc.every(x => x.cc), '最近行每个列表都有色点');
  // 选题页：自建/旧混刷/旧今日列表带课程色点；默认列表不再出现
  await nav(page, 'lists'); await page.waitForTimeout(350);
  const lc = await page.evaluate(() => [...document.querySelectorAll('[data-testid="list-card"]')].map(c => ({ name: c.getAttribute('data-list-name'), dots: c.querySelectorAll('.list-course-dot').length, mix: !!c.querySelector('.list-course-dot.mix'), badge: c.innerText.replace(/\s+/g, ' ') })));
  check(lc.every(x => x.dots === 1), '选题页每个列表一个课程色点');
  check(lc.some(x => x.name === '全部可练题' && x.mix), '旧混刷列表保留且用多色点');
  check(lc.some(x => /今日练习/.test(x.name)), '旧今日列表仍在选题页');
  check(!lc.some(x => x.name === '默认练习'), '默认列表不再出现在选题页');
  // 新建：空工作区 → 新增候选页；不再有 8 来源卡片
  await page.locator('[data-act="new-list"]').first().click(); await waitView(page, 'editor');
  includes(await appText(page), '列表还是空的', '新建列表从空工作区开始');
  await page.locator('[data-act="ws-add"]').click(); await waitView(page, 'builder');
  const bt = await page.evaluate(() => ({ text: document.querySelector('#app').innerText, rows: document.querySelectorAll('.ws-row').length }));
  includes(bt.text, '添加题目', '添加进入候选题目页');
  check(!/多学科混刷/.test(bt.text), '旧 8 来源/多学科混刷入口已下架');
  check(bt.rows > 0, '候选页有题目可勾选');
});

await test('V2.4.2：左右滑切题（跟手/Q弹/锁定与末题不交卷）', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  await page.evaluate(() => { const keys = defaultKeysForCourse(curCourse()).filter(k => BY_KEY[k].type === 'single').slice(0, 3); createListFromKeys(keys, '滑动演示', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); });
  await page.waitForTimeout(350); await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await dismissPrompt(page);
  const box = await page.locator('.qcard').boundingBox();
  const y = box.y + 34, xm = box.x + box.width / 2;
  const drag = async (dx, dy = 0) => {
    await page.mouse.move(xm, y); await page.mouse.down();
    for (let i = 1; i <= 8; i++){ await page.mouse.move(xm + dx * i / 8, y + dy * i / 8); await page.waitForTimeout(12); }
    await page.waitForTimeout(60);
    const mid = await page.evaluate(() => ({ t: getComputedStyle(document.querySelector('.run-shell')).transform, i: sess.i }));
    await page.mouse.up(); await page.waitForTimeout(950);
    return { mid, after: await page.evaluate(() => ({ i: sess.i, view: document.body.dataset.view, modal: !!document.querySelector('#modalRoot .modal-dialog'), t: getComputedStyle(document.querySelector('.run-shell')).transform })) };
  };
  // 未作答左滑：跟手但阻尼、回弹不切题
  let r = await drag(-130);
  check(/matrix/.test(r.mid.t) && Math.abs(parseFloat(r.mid.t.split(',')[4] || '0')) < 70, '未作答时跟手有阻尼', r.mid.t);
  eq([r.after.i, r.after.view], [0, 'run'], '未作答左滑不切题');
  // 作答后左滑 → 下一题；跟手位移 + 松手完成后到第 2 题
  const ans = await page.evaluate(() => activeQ().answer[0]); await page.locator(`.opt[data-opt="${ans}"]`).click(); await page.waitForTimeout(600);
  r = await drag(-140);
  check(parseFloat(r.mid.t.split(',')[4] || '0') < -90, '跟手拖动卡片随手指移动', r.mid.t);
  eq(r.after.i, 1, '作答后左滑进入下一题');
  eq(r.after.t, 'none', '切换后卡片动画结束归位');
  // 右滑 → 上一题
  await page.waitForTimeout(150);
  r = await drag(140);
  eq(r.after.i, 0, '右滑回到上一题');
  // q1 已作答，点下一题到 q2；作答 q2 后到最后一题；末题左滑不触发完成/交卷
  await page.locator('.dock-next').click(); await page.waitForTimeout(850);
  const ans2 = await page.evaluate(() => activeQ().answer[0]); await page.locator(`.opt[data-opt="${ans2}"]`).click(); await page.waitForTimeout(650);
  await page.locator('.dock-next').click(); await page.waitForTimeout(850);
  eq(await page.evaluate(() => sess.i), 2, '到最后一题');
  r = await drag(-140);
  eq([r.after.i, r.after.view, r.after.modal], [2, 'run', false], '最后一题左滑不完成、不弹确认');
  // 主观题待自评时左滑锁定；提交自评后左滑可用（用另一轮少量主观题）
  await page.locator('[data-act="run-back"]').click(); await waitView(page, 'practice'); await page.waitForTimeout(300);
  await page.evaluate(() => { createListFromKeys(['ai-cs-a/c1-085', 'ai-cs-a/c3-069'], '主观滑动', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; save(true); render(); });
  await page.waitForTimeout(350); await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await dismissPrompt(page);
  await page.locator('.essayin').fill('先建模，再比较路程与用时。'); await page.locator('[data-act="submit-essay"]').click(); await page.waitForTimeout(950);
  const b2 = await page.locator('.qcard').boundingBox(); const y2 = b2.y + 34, xm2 = b2.x + b2.width / 2;
  await page.mouse.move(xm2, y2); await page.mouse.down(); for (let i = 1; i <= 8; i++){ await page.mouse.move(xm2 - 130 * i / 8, y2); await page.waitForTimeout(12); } await page.mouse.up(); await page.waitForTimeout(800);
  eq(await page.evaluate(() => ({ i: sess.i, pending: !!document.querySelector('.ratecard') })), { i: 0, pending: true }, '待自评时左滑锁定');
  // 点答到（最后一条? 本题 4 点），展开全选并提交自评；然后左滑可进下一题
  await page.locator('[data-act="point-expand"]').click(); await page.waitForTimeout(300);
  const boxes = page.locator('[data-point-toggle]'); for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check().catch(() => {});
  await page.waitForTimeout(250); await page.locator('[data-act="selfpoints"]').click(); await page.waitForTimeout(700);
  await page.mouse.move(xm2, y2); await page.mouse.down(); for (let i = 1; i <= 8; i++){ await page.mouse.move(xm2 - 130 * i / 8, y2); await page.waitForTimeout(12); } await page.mouse.up(); await page.waitForTimeout(950);
  eq(await page.evaluate(() => sess.i), 1, '提交自评后左滑可进入下一题');
});

await test('V2.4.2：标题/副标题统一、字号层级、悬浮顶底栏与滚动收起', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  const hd = await page.evaluate(() => {
    const bar = document.querySelector('.topbar').getBoundingClientRect(), nav = document.querySelector('.bottom-nav').getBoundingClientRect();
    const start = document.querySelector('[data-testid="home-start"]').getBoundingClientRect();
    const barCs = getComputedStyle(document.querySelector('.topbar')), navCs = getComputedStyle(document.querySelector('.bottom-nav'));
    return { barPos: barCs.position, barLeft: Math.round(bar.left), barRightGap: Math.round(innerWidth - bar.right), barTop: Math.round(bar.top), barRadius: parseFloat(barCs.borderTopLeftRadius), navPos: navCs.position, navLeft: Math.round(nav.left), navRightGap: Math.round(innerWidth - nav.right), navBottomGap: Math.round(innerHeight - nav.bottom), navRadius: parseFloat(navCs.borderTopLeftRadius), startBottomGap: Math.round(innerHeight - start.bottom), navTopGap: Math.round(innerHeight - nav.top), pagePt: parseFloat(getComputedStyle(document.querySelector('.page')).paddingTop), eyebrow: document.querySelectorAll('.eyebrow').length };
  });
  eq([hd.barPos, hd.navPos], ['fixed', 'fixed'], '移动端顶栏/底栏悬浮固定');
  check(hd.barLeft >= 8 && hd.barRightGap >= 8 && hd.navLeft >= 8 && hd.navRightGap >= 8, '顶栏/底栏左右留边', hd);
  check(hd.barRadius >= 12 && hd.navRadius >= 12, '顶栏/底栏圆角悬浮', hd);
  check(hd.navBottomGap >= 6, '底栏与安全区留边', hd.navBottomGap);
  check(hd.startBottomGap >= hd.navTopGap + 8, '开始胶囊位于悬浮底栏上方', { start: hd.startBottomGap, navTop: hd.navTopGap });
  check(hd.pagePt >= 80, '悬浮顶栏后内容顶部留白', hd.pagePt);
  eq(hd.eyebrow, 0, '首页无 eyebrow');
  eq(await page.locator('.home-head .page-title').innerText(), '刷题', '刷题大标题');
  eq(await page.locator('.home-head .page-sub').innerText(), '选范围、定模式，按你的节奏练题。', '刷题副标题');
  // 各页大标题 + 副标题 + 无 eyebrow
  await page.locator('.bottom-nav [data-nav="me"]').click(); await waitView(page, 'me'); await page.waitForTimeout(350);
  const me = await page.evaluate(() => ({ title: document.querySelector('.page-head .page-title')?.innerText || '', sub: !!document.querySelector('.page-head .page-sub'), eb: document.querySelectorAll('.eyebrow').length }));
  eq([me.title, me.sub, me.eb], ['我的', false, 0], '我的 hub：大标题、无副标题、无 eyebrow');
  await page.evaluate(() => go('history')); await waitView(page, 'history');
  const his = await page.evaluate(() => ({ title: document.querySelector('.page-head .page-title')?.innerText || '', sub: !!document.querySelector('.page-head .page-sub'), eb: document.querySelectorAll('.eyebrow').length }));
  eq([his.title, his.sub, his.eb], ['答题日志', true, 0], '日志页大标题+副标题+无 eyebrow');
  await page.locator('.bottom-nav [data-nav="lists"]').click(); await waitView(page, 'lists');
  eq((await page.locator('.page-head .page-title').innerText()), '选题', '选题大标题');
  eq(await page.locator('.page-head .page-sub').count(), 0, '选题无副标题');
  await page.locator('.bottom-nav [data-nav="exam"]').click(); await waitView(page, 'exam');
  eq(await page.locator('.page-head .page-title').innerText(), '模拟考', '模拟考大标题');
  eq(await page.locator('.page-head .page-sub').count(), 1, '模拟考有副标题');
  eq(await page.locator('.eyebrow').count(), 0, '模拟考无 eyebrow');
  // 运行页：runbar 字号、顶/底栏隐藏、runbar 仍为非悬浮通栏
  await page.locator('.bottom-nav [data-nav="lists"]').click(); await waitView(page, 'lists'); await page.waitForTimeout(250);
  await page.evaluate(() => { const c = curCourse(); const keys = defaultKeysForCourse(c).filter(k => BY_KEY[k].type === 'single').slice(0, 5); createListFromKeys(keys, '字号演示', { source: 'manual', switchTo: true, mode: 'quick' }); setRoundSize('quick', 10); S.mode = 'quick'; save(true); render(); });
  await page.waitForTimeout(350); await page.locator('.bottom-nav [data-nav="practice"]').click(); await waitView(page, 'practice'); await page.waitForTimeout(300);
  await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await page.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); });
  const run = await page.evaluate(() => { const eb = document.querySelector('.runbar-eyebrow'), rb = document.querySelector('.runbar'); return { tb: getComputedStyle(document.querySelector('.topbar')).display, bn: getComputedStyle(document.querySelector('.bottom-nav')).display, rbPos: getComputedStyle(rb).position, fs: getComputedStyle(eb).fontSize, text: eb.innerText }; });
  eq([run.tb, run.bn], ['none', 'none'], '运行页隐藏顶栏/底栏');
  eq(run.rbPos, 'sticky', '运行页 runbar 保持原样（不悬浮）');
  eq(run.fs, '13px', '运行页上下文标题字号为 13px');
  includes(run.text, '极速抢答', '运行页显示模式+列表名');
  // 滚动：下滑收起、上滑出现
  await page.locator('[data-act="run-back"]').click(); await waitView(page, 'practice'); await page.waitForTimeout(350);
  await page.locator('.bottom-nav [data-nav="lists"]').click(); await waitView(page, 'lists'); await page.waitForTimeout(350);
  await page.evaluate(() => { const c = curCourse(); for (let i = 0; i < 8; i++) createListFromKeys(c.qs.slice(i * 2, i * 2 + 2).map(q => q.key), '滚动测试' + i, { source: 'manual', switchTo: false }); save(true); render(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => window.scrollTo(0, 420)); await page.waitForTimeout(600);
  const down = await page.evaluate(() => { const b = document.querySelector('.topbar').getBoundingClientRect(), n = document.querySelector('.bottom-nav').getBoundingClientRect(); return { y: Math.round(scrollY), tucked: document.body.classList.contains('bars-tucked'), barBottom: Math.round(b.bottom), navTop: Math.round(n.top), ih: innerHeight }; });
  eq(down.tucked, true, '下滑后顶栏/底栏收起');
  check(down.y > 100 && down.barBottom <= 0, '下滑后顶栏移出视口', down);
  check(down.navTop >= down.ih, '下滑后底栏移出视口', down);
  await page.evaluate(() => window.scrollTo(0, 120)); await page.waitForTimeout(600);
  const up = await page.evaluate(() => { const b = document.querySelector('.topbar').getBoundingClientRect(), n = document.querySelector('.bottom-nav').getBoundingClientRect(); return { tucked: document.body.classList.contains('bars-tucked'), barTop: Math.round(b.top), navBottomGap: Math.round(innerHeight - n.bottom) }; });
  eq(up.tucked, false, '上滑后顶栏/底栏出现');
  check(up.barTop >= 0 && up.navBottomGap >= 6, '上滑后顶栏/底栏回到视口', up);
  // 回到顶部仍显示
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
  eq(await page.evaluate(() => document.body.classList.contains('bars-tucked')), false, '回到顶部保持显示');
});

await test('V2.4.2：鼠标按下与答题坞状态变化不产生位移', async () => {
  const { page } = await fresh({}, { width: 1280, height: 800 });
  // 开始胶囊：鼠标按下（未松开）期间位置/尺寸不变；桌面居中 transform 保留
  const r0 = await page.locator('[data-testid="home-start"]').boundingBox();
  const c = { x: r0.x + r0.width / 2, y: r0.y + r0.height / 2 };
  await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.waitForTimeout(220);
  const r1 = await page.locator('[data-testid="home-start"]').boundingBox();
  const st = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="home-start"]')).transform);
  eq([Math.round(r1.x), Math.round(r1.y), Math.round(r1.width), Math.round(r1.height)], [Math.round(r0.x), Math.round(r0.y), Math.round(r0.width), Math.round(r0.height)], '鼠标按下时开始按钮不位移');
  check(/matrix|translate/.test(st) && r1.x > 300, '桌面开始按钮保持居中定位', st);
  await page.mouse.move(20, 20); await page.mouse.up(); await page.waitForTimeout(300);
  // 进入答题，观察答题坞在作答前后（仅颜色变化）的几何位置
  await prepList(page, 5, { name: '位移测试', autoNext: false });
  await page.waitForTimeout(250);
  await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await dismissPrompt(page);
  const d0 = await page.locator('.run-dock').boundingBox();
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.run-dock')).animationName);
  eq(anim, 'none', '答题坞不再重播位移动画');
  await answerCurrent(page, true); await page.waitForTimeout(600);
  const d1 = await page.locator('.run-dock').boundingBox();
  eq([Math.round(d1.x), Math.round(d1.y), Math.round(d1.width), Math.round(d1.height)], [Math.round(d0.x), Math.round(d0.y), Math.round(d0.width), Math.round(d0.height)], '作答前后（仅颜色变化）答题坞不位移');
  // 下一题按钮鼠标按下也不位移
  const nb = await page.locator('.run-dock .dock-next').boundingBox();
  await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2); await page.mouse.down(); await page.waitForTimeout(200);
  const nb1 = await page.locator('.run-dock .dock-next').boundingBox();
  eq([Math.round(nb1.x), Math.round(nb1.y)], [Math.round(nb.x), Math.round(nb.y)], '下一题按钮按下不位移');
  await page.mouse.up(); await page.waitForTimeout(300);
});

await test('V2.1.x：要点首次不预选；点击后先反馈选中再跳转（2A）', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  await page.evaluate(({ c }) => { createListFromKeys([c, 'ai-cs-a/c1-001'], '自评反馈', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); }, { c: K.calcPts });
  await page.waitForTimeout(350); await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await dismissPrompt(page);
  await page.locator('.essayin').fill('先建模，再比较路程与用时。'); await page.locator('[data-act="submit-essay"]').click(); await page.waitForTimeout(900);
  // 首次见到要点 1：两个按钮都不选中
  eq(await page.locator('.ratecard-collapsed .rate-btn.on').count(), 0, '首次见到要点：答到/未答到都不预选');
  eq(await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), sel: ((sess.pointSel || {})[activeQ().key] || []).length, no: ((sess.pointNo || {})[activeQ().key] || []).length })), { cur: 0, sel: 0, no: 0 }, '初始未评状态');
  // 点答到：先看到「答到」选中，再跳下一条
  await page.locator('.rate-yes').click(); await page.waitForTimeout(120);
  eq(await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), yesOn: !!document.querySelector('.ratecard-collapsed .rate-yes.on'), noOn: !!document.querySelector('.ratecard-collapsed .rate-no.on') })), { cur: 0, yesOn: true, noOn: false }, '点击答到后先显示答到选中（不立即跳）');
  await page.waitForTimeout(600);
  eq(await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), anyOn: !!document.querySelector('.ratecard-collapsed .rate-btn.on') })), { cur: 1, anyOn: false }, '停留后跳到下一要点，且新要点未预选');
  // 点未答到：先反馈，再跳下一条
  await page.locator('.rate-no').click(); await page.waitForTimeout(120);
  eq(await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), noOn: !!document.querySelector('.ratecard-collapsed .rate-no.on'), yesOn: !!document.querySelector('.ratecard-collapsed .rate-yes.on') })), { cur: 1, noOn: true, yesOn: false }, '点击未答到后先显示未答到选中');
  await page.waitForTimeout(600);
  eq(await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), anyOn: !!document.querySelector('.ratecard-collapsed .rate-btn.on'), sel: (sess.pointSel || {})[activeQ().key] || [], no: (sess.pointNo || {})[activeQ().key] || [] })), { cur: 2, anyOn: false, sel: [0], no: [1] }, '跳转后新要点未预选，前两点已记录答到/未答到');
  // 最后一题：答到后停留当前并保持选中
  await page.evaluate(() => { const k = activeQ().key; sess.pointCur = sess.pointCur || {}; sess.pointCur[k] = 3; if (sess.pointExpanded) sess.pointExpanded[k] = false; paintRunKeepScroll(); }); await page.waitForTimeout(300);
  await page.locator('.rate-yes').click(); await page.waitForTimeout(500);
  eq(await page.evaluate(() => ({ cur: Number((sess.pointCur || {})[activeQ().key] || 0), yesOn: !!document.querySelector('.ratecard-collapsed .rate-yes.on') })), { cur: 3, yesOn: true }, '最后一个要点点答到后保持选中');
});

await test('V2.4.2：题库修订（判断/要点）与材料框预览', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  const data = await page.evaluate(() => {
    const g = k => { const q = BY_KEY[k]; return { type: q.type, ans: q.answer || null, blanks: !!q.blanks, stem: q.stem, tags: q.tags || [], points: q.points || [], at: q.answerText || '' }; };
    return { j: g('ai-cs-a/c10-071'), x8: g('xigai/xg-008'), x20: g('xigai/xg-020'), x44: g('xigai/xg-044'), x51: g('xigai/xg-051'), x56: g('xigai/xg-056'), x128: g('xigai/xg-128'), counts: { judge: ALLQ.filter(q => q.type === 'judge').length, fill: ALLQ.filter(q => q.type === 'fill').length } };
  });
  eq(data.j.type, 'judge', 'c10-071 判断→judge');
  eq(data.j.ans, ['F'], 'c10-071 答案 F');
  eq(data.j.blanks, false, 'c10-071 不再有填空 blanks');
  eq(data.j.stem.includes('{{'), false, 'c10-071 题干不再含空位占位');
  check(data.j.tags.includes('判断'), 'c10-071 标签改为判断');
  eq([data.x8.points.length, data.x20.points.length, data.x44.points.length, data.x51.points.length, data.x56.points.length, data.x128.points.length], [14, 7, 3, 7, 5, 8], '合并要点按最小条目拆分（xg-008/020/044/051/056/128）');
  check(data.x8.points[0].text === '坚持党对一切工作的领导，', 'xg-008 第一条去掉序号');
  check(!data.x20.points.some(p => /^B\.|\. B\.$|B\.$/.test(p.text)), 'xg-020 点内不再夹杂 B. 标签');
  check(data.x8.points.every(p => Number(p.weight) === 1) && data.x128.points.every(p => Number(p.weight) === 1), '拆出的要点 weight 均为 1');
  check(data.x20.at.startsWith('1. ') && data.x20.at.includes('\n7. '), 'xg-020 answerText 重排为 1..7');
  check(data.x51.at.startsWith('1. ') && data.x51.at.includes('\n7. '), 'xg-051 answerText 重排为 1..7');
  check(data.x128.at.startsWith('1. ') && data.x128.at.includes('\n8. '), 'xg-128 answerText 重排为 1..8');
  // 材料题：默认 3 行预览 + 渐隐 + 明确折叠文案；四角圆角；展开/收起可用
  await page.evaluate(() => { createListFromKeys(['xigai/xg-132'], '材料演示', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); });
  await page.waitForTimeout(350); await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(400); await dismissPrompt(page);
  const m0 = await page.evaluate(() => { const d = document.querySelector('.materialbox.matacc'), b = d.querySelector('.mat-body'), cs = getComputedStyle(d), bd = getComputedStyle(d.querySelector('.mat-badge')), bs = getComputedStyle(b); return { open: d.getAttribute('data-open'), status: d.querySelector('.mat-status').innerText.replace(/\s+/g, ' ').trim(), controls: d.querySelectorAll('[data-act="material-toggle"]').length, toggles: d.querySelectorAll('.mat-toggle').length, fades: d.querySelectorAll('.mat-fade').length, h: Math.round(b.getBoundingClientRect().height), sh: b.scrollHeight, overflow: bs.overflowY, radius: parseFloat(cs.borderTopLeftRadius), left: cs.borderLeftWidth, bg: cs.backgroundColor, badgeBg: bd.backgroundColor, badgeColor: bd.color }; });
  eq([m0.open, m0.status], ['0', '已折叠 · 可上下滑动预览全文'], '材料默认折叠且文案明确可滑动');
  eq([m0.controls, m0.toggles, m0.fades], [1, 0, 0], '只保留右上角一个展开控件，无渐隐遮罩');
  check(m0.overflow === 'auto' && m0.h < m0.sh, '折叠预览可上下滑动（高度小于全文）', { overflow: m0.overflow, h: m0.h, sh: m0.sh });
  check(m0.radius >= 10, '材料框四角圆角', m0.radius);
  eq(m0.left, '4px', '左侧强调条宽度与作答/参考一致');
  check(m0.badgeBg !== m0.badgeColor, '材料标签有实色高对比底');
  await page.screenshot({ path: join(OUT, 'v213-material-preview.png') });
  // 折叠状态内可滚动，且无需展开
  const scrolled = await page.evaluate(() => { const b = document.querySelector('.materialbox .mat-body'); b.scrollTop = 60; return { top: b.scrollTop, overflow: getComputedStyle(b).overflowY }; });
  check(scrolled.top > 0 && scrolled.overflow === 'auto', '折叠态预览可滚动查看后续内容', scrolled);
  await page.locator('.mat-head').click(); await page.waitForTimeout(300);
  const m1 = await page.evaluate(() => { const d = document.querySelector('.materialbox.matacc'), b = d.querySelector('.mat-body'); return { open: d.getAttribute('data-open'), status: d.querySelector('.mat-status').innerText.replace(/\s+/g, ' ').trim(), controls: d.querySelectorAll('[data-act="material-toggle"]').length, h: Math.round(b.getBoundingClientRect().height), sh: b.scrollHeight, overflow: getComputedStyle(b).overflowY }; });
  eq([m1.open, m1.status, m1.controls], ['1', '已展开', 1], '展开后状态切换且仍只有一个控件');
  check(m1.h >= m1.sh - 1 && m1.overflow === 'visible', '展开显示完整材料且不再限高', { h: m1.h, sh: m1.sh, overflow: m1.overflow });
  await page.locator('.mat-head').click(); await page.waitForTimeout(250);
  eq(await page.locator('.materialbox.matacc').getAttribute('data-open'), '0', '点右上角控件可收起');
});

await test('V2.4.2：选项区可左右滑动且轻触不误选', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  await page.evaluate(() => { const keys = defaultKeysForCourse(curCourse()).filter(k => BY_KEY[k].type === 'single').slice(0, 3); createListFromKeys(keys, '选项滑动', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); });
  await page.waitForTimeout(350); await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(350); await dismissPrompt(page);
  const ob = await page.locator('.opt').nth(1).boundingBox();
  const x = ob.x + ob.width / 2, y = ob.y + ob.height / 2;
  // 未作答：从选项上左滑，只阻尼回弹；不切题，也不误选该选项
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++){ await page.mouse.move(x - 130 * i / 8, y); await page.waitForTimeout(12); }
  const mid = await page.evaluate(() => getComputedStyle(document.querySelector('.run-shell')).transform);
  await page.mouse.up(); await page.waitForTimeout(700);
  eq(await page.evaluate(() => ({ i: sess.i, answers: Object.keys(sess.answers || {}).length })), { i: 0, answers: 0 }, '从选项上左滑：锁定回弹，不切题也不误选');
  check(/^matrix/.test(mid) && parseFloat(mid.split(',')[4] || '0') < -20, '选项区能跟手拖动', mid);
  // 轻触选项（无拖动）仍正常作答
  const ans = await page.evaluate(() => activeQ().answer[0]);
  await page.locator(`.opt[data-opt="${ans}"]`).click(); await page.waitForTimeout(500);
  eq(await page.evaluate(() => Object.keys(sess.answers || {}).length), 1, '轻触选项仍正常选中（不误触）');
  // 速览模式：选项区（非锁定态）可滑动切到下一题
  await page.locator('[data-act="run-back"]').click(); await waitView(page, 'practice'); await page.waitForTimeout(300);
  await page.evaluate(() => { const keys = defaultKeysForCourse(curCourse()).filter(k => BY_KEY[k].type === 'single').slice(0, 3); createListFromKeys(keys, '速览滑动', { source: 'manual', switchTo: true, mode: 'overview' }); setRoundSize('overview', 10); S.mode = 'overview'; save(true); render(); });
  await page.waitForTimeout(350); await page.locator('[data-testid="home-start"]').click(); await waitView(page, 'run'); await page.waitForTimeout(400); await dismissPrompt(page);
  const oo = await page.locator('.opt').first().boundingBox();
  const ox = oo.x + oo.width / 2, oy = oo.y + oo.height / 2;
  await page.mouse.move(ox, oy); await page.mouse.down();
  for (let i = 1; i <= 8; i++){ await page.mouse.move(ox - 130 * i / 8, oy); await page.waitForTimeout(12); }
  await page.mouse.up(); await page.waitForTimeout(900);
  eq(await page.evaluate(() => ({ i: sess.i, view: document.body.dataset.view })), { i: 1, view: 'run' }, '速览模式选项区左滑进入下一题');
});

await test('V2.4.2：证明题 kind 标签接口', async () => {
  const { page } = await fresh({}, { width: 390, height: 844 });
  const r = await page.evaluate(() => {
    const proof = { type: 'short', kind: 'proof', stem: '证明题' };
    const essay = { type: 'short', kind: 'essay', stem: '论述题' };
    const c = { qs: [proof, { type: 'single', options: ['a', 'b', 'c', 'd'], answer: ['A'] }] };
    return {
      label: typeLabelFor(proof), badge: typeBadgeFor(proof), essayLabel: typeLabelFor(essay),
      typeOpts: typeOptions(c).map(x => x.label || x.k),
      custom: customTypes(c).map(x => x.label),
    };
  });
  eq(r.label, '证明', 'short+kind=proof 显示“证明”');
  check(r.badge.includes('证明') && r.badge.includes('type-short'), '证明题徽标沿用 short 样式并显示证明', r.badge);
  eq(r.essayLabel, '综合', '既有 essay 保持“综合”，不改变旧课程');
  check(r.typeOpts.includes('证明'), '题型选项包含证明', r.typeOpts);
  check(r.custom.includes('证明'), '自定义模考题型包含证明', r.custom);
});

await test('移动端：横滑/全宽开始/概览折叠/底部导航', async () => {
  const { page } = await fresh({}, { width: 360, height: 800 });
  const info = await page.evaluate(() => {
    const b = document.querySelector('[data-testid="home-start"]').getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
    const row = document.querySelector('[data-testid="dynamic-row"]');
    return { startW: Math.round(b.width), startRight: Math.round(b.right), startBottom: Math.round(b.bottom), navTop: Math.round(nav.top), vw: innerWidth, rowFit: row.scrollWidth <= row.clientWidth + 1, bottomNav: nav.height, cardHasStart: !!document.querySelector('[data-testid="home-card"] [data-testid="home-start"]') };
  });
  check(info.startW < info.vw - 120, '手机开始按钮为紧凑胶囊（不横贯屏幕）', info);
  check(info.startRight >= info.vw - 24, '手机开始按钮靠右', info);
  check(info.startBottom <= info.navTop - 6, '开始按钮位于底栏上方', info);
  eq(info.cardHasStart, false, '卡片内不再重复开始按钮');
  eq(await page.locator('[data-testid="home-overview"]').getAttribute('data-open'), '0', '手机端概览默认折叠');
  check(info.rowFit, '动态范围 5 类无需横滑即可见');
  check(info.bottomNav > 40, '底部导航可见');
  // 选一个自建列表后，最近行横滑
  await page.evaluate(() => { const keys = defaultKeysForCourse(curCourse()).filter(k => BY_KEY[k].type === 'single').slice(0, 3); createListFromKeys(keys, '移动列表', { source: 'manual', switchTo: false }); save(true); render(); });
  await page.locator('.bottom-nav [data-nav="lists"]').click(); await waitView(page, 'lists');
  await page.locator('[data-testid="list-card"] [data-act="list-open"]').first().click(); await waitView(page, 'practice');
  includes(await page.locator('[data-testid="recent-row"]').innerText(), '移动列表', '移动端最近行出现');
  // 编辑入口
  await page.locator('[data-act="home-edit-list"]').click(); await waitView(page, 'editor');
  includes(await appText(page), '保存', '移动端编辑入口可用');
});

/* ---------------- 汇总 ---------------- */
await browser.close();
console.log('\n====================');
console.log(`结果: ${results.filter(r => r.ok).length} 通过 / ${results.filter(r => !r.ok).length} 失败 / 共 ${totalChecks} 条断言`);
const report = { browser: process.env.EDGE_PATH || 'playwright-chromium', passed: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, totalChecks, results, artifacts: OUT };
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
for (const r of results) if (!r.ok) console.log('  FAIL ' + r.name + ': ' + r.error);
process.exit(report.failed ? 1 : 0);
