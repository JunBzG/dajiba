/* ==================================================================
   V2.1.0 存档兼容性测试（真实浏览器）
   覆盖：v1/v2/v3 与 QMB1/QMB2/QMB3 → V2.1.0 映射、QMB4 新存档往返、
        QMB4 导出/导入、旧今日列表、旧键隔离、首启引导、损坏存档拒绝、合并/覆盖规则。
   用法：node tests/browser/compat.mjs
   产物：tests/artifacts/<timestamp>/compat-report.json
   ================================================================== */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HTML = fileURLToPath(new URL('../../dist/期末大绩霸V2.5.1.html', import.meta.url));
const URL_HTML = pathToFileURL(HTML).href;
const RUN = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = fileURLToPath(new URL(`../artifacts/${RUN}/`, import.meta.url));
mkdirSync(OUT, { recursive: true });

const AI_KEY = 'ai-cs-a/c1-001', AI_KEY2 = 'ai-cs-a/c1-004';
const QMB_KEY = 'qmb/js-001', QMB_KEY2 = 'qmb/js-002';
const XG_KEY = 'xigai/xg-001';
const ALIAS_OLD = 'ai-cs-a/c1-038'; // alias → ai-cs-a/c1-001

let passed = 0, failed = 0, totalChecks = 0;
const results = [], failures = [];
let current = null;
function check(cond, msg, detail){
  totalChecks++;
  if (current) current.checks++;
  if (cond){ passed++; console.log('  ✓ ' + msg); return true; }
  failed++;
  const d = detail === undefined ? '' : ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail));
  console.log('  ✗ ' + msg + d);
  failures.push(msg + d);
  if (current) current.errors.push(msg + d);
  return false;
}
function eq(a, b, msg){ return check(JSON.stringify(a) === JSON.stringify(b), msg, { actual: a, expected: b }); }
function includes(h, n, msg){ return check(String(h).replace(/\s+/g, ' ').includes(String(n).replace(/\s+/g, ' ')), msg, { missing: n, sample: String(h).replace(/\s+/g, ' ').slice(0, 200) }); }

function crc32js(str){
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < str.length; i++){ let c = (crc ^ str.charCodeAt(i)) & 0xFF; for (let k = 0; k < 8; k++) c = (c & 1) ? ((c >>> 1) ^ 0xEDB88320) : (c >>> 1); crc = (crc >>> 8) ^ c; }
  return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}
function qmbCode(tag, payload){ const json = JSON.stringify(payload); return 'QMB' + tag + '-' + crc32js(json) + '-' + Buffer.from(json, 'utf8').toString('base64'); }

function rec(over = {}){ return { a: 1, r: 1, w: 0, s: 1, t: Date.now() - 60000, last: 'ok', ...over }; }
function v2Store(over = {}){
  return {
    v: 2, app: 'V1.1.2', bank: '多学科', created: 1700000000000, updated: 1700000005000, course: 'ai-cs-a',
    q: { [AI_KEY]: rec({ a: 3, r: 2, w: 1, s: 1, last: 'ok' }), [QMB_KEY]: rec({ a: 2, r: 1, w: 1, s: 0, last: 'bad' }), [XG_KEY]: rec({ a: 1, r: 1, w: 0, s: 1, last: 'ok' }) },
    wrong: { [QMB_KEY2]: { n: 2, s: 1, last: 1700000003000 } },
    fav: { [AI_KEY2]: 1700000004000 },
    notes: { [AI_KEY]: '旧版笔记：图灵测试不等于意识' },
    recite: { [AI_KEY]: { due: 1700000900000, mastery: 2, n: 2 } },
    spacing: { [AI_KEY]: { last: 1700000000000, due: 1700000900000, n: 2 } },
    pos: { 'ai-cs-a/ALL/mix2': 4 },
    exam: [{ at: 1700000100000, course: 'ai-cs-a', count: 1, score: 2, full: 2, correct: 1, sec: 10, rows: [{ id: AI_KEY, ok: true }] }],
    history: [{ at: 1700000000000, id: AI_KEY, course: 'ai-cs-a', ok: true, sec: 4, mode: 'seq', answer: { picked: ['B'] } }, { at: 1700000001000, id: QMB_KEY, course: 'qmb', ok: false, sec: 6, mode: 'seq', answer: { picked: ['A'] } }],
    daily: { 'ai-cs-a': { last: '2026-12-19', streak: 3, best: 5, done: 12 } },
    st: { 'ai-cs-a': { done: 10, right: 7, sec: 200 } },
    set: { theme: 'light', themeStyle: 'fresh', shuffleOpts: false, autoNext: false, sound: false, hiddenDirs: { 'ai-cs-a': ['c12', 'c9'] }, welcomed: true },
    ...over,
  };
}
function v1Store(over = {}){
  return {
    v: 1, app: 'V1.0', bank: '单课程', created: 1690000000000, updated: 1690000005000,
    q: { 'js-001': rec({ a: 2, r: 2, w: 0, s: 2, last: 'ok' }), 'js-002': rec({ a: 1, r: 0, w: 1, s: 0, last: 'bad' }) },
    wrong: { 'js-002': { n: 1, s: 0, last: 1690000001000 } },
    fav: { 'js-003': 1690000002000 },
    pos: {},
    daily: { last: '2026-12-18', done: 2, streak: 2, best: 3 },
    st: { done: 3, right: 2, sec: 25 },
    set: { theme: 'dark', shuffleOpts: false, autoNext: false, sound: false, welcomed: true },
    ...over,
  };
}
function v3Store(over = {}){
  const day = '2026-12-20';
  return {
    v: 3, app: 'V2.0.0', bank: '多学科', created: 1700000000000, updated: 1700000005000, course: 'ai-cs-a',
    q: { [AI_KEY]: rec({ a: 2, r: 1, w: 1, s: 0, last: 'bad' }), [QMB_KEY]: rec({ a: 2, r: 2, w: 0, s: 2, last: 'ok' }) },
    wrong: { [AI_KEY]: { n: 1, s: 0, last: 1700000001000 } }, fav: { [AI_KEY2]: 1700000004000 }, notes: {}, recite: {}, spacing: {},
    lists: [
      { id: 'default:ai-cs-a', name: '默认练习', courseId: 'ai-cs-a', default: true, keys: [AI_KEY, AI_KEY2], createdAt: 1, updatedAt: 1 },
      { id: 'default:qmb', name: '默认练习', courseId: 'qmb', default: true, keys: [QMB_KEY], createdAt: 1, updatedAt: 1 },
      { id: 'l-custom', name: '我的自建', courseId: 'ai-cs-a', default: false, source: 'manual', keys: [AI_KEY2, 'ai-cs-a/c1-005', 'ai-cs-a/c1-006'], createdAt: 2, updatedAt: 5 },
      { id: 'l-daily-saved', name: '今日练习 · ' + day, courseId: 'ai-cs-a', default: false, source: 'daily', keys: [AI_KEY, AI_KEY2], createdAt: 2, updatedAt: 3 },
      { id: 'daily:2026-12-28', name: '今日练习 · 12月28日', courseId: 'ai-cs-a', default: false, ephemeral: true, source: 'daily', keys: [AI_KEY], createdAt: 4, updatedAt: 4 },
    ],
    currentListId: 'l-custom', currentListByCourse: { 'ai-cs-a': 'l-custom', qmb: 'default:qmb' },
    listProgress: {
      'default:ai-cs-a': { seq: { mode: 'seq', keys: [AI_KEY, AI_KEY2], i: 2, answers: { [AI_KEY]: ['B'], [AI_KEY2]: ['B'] }, correct: { [AI_KEY]: false, [AI_KEY2]: true }, completed: true } },
      'l-custom': { seq: { mode: 'seq', keys: [AI_KEY2, 'ai-cs-a/c1-005', 'ai-cs-a/c1-006'], i: 1, answers: { [AI_KEY2]: ['B'] }, correct: { [AI_KEY2]: true }, completed: false }, remember: { mode: 'remember', keys: [AI_KEY2, 'ai-cs-a/c1-005'], i: 1, answers: { [AI_KEY2]: { rating: 2, self: true } }, correct: { [AI_KEY2]: true }, completed: false } },
    },
    modeByList: { 'l-custom': 'seq', 'default:ai-cs-a': 'seq' },
    modeOpts: { 'l-custom': { seq: { onlyUnseen: false, weakFirst: true }, remember: { onlyUnseen: false, order: 'due' } } },
    exam: [], history: [], set: { theme: 'dark', themeStyle: 'zine', welcomed: true, hiddenDirs: { 'ai-cs-a': ['c12'] } },
    ...over,
  };
}

const browser = await launchBrowser();
async function test(name, fn){
  console.log('\n## ' + name);
  current = { name, checks: 0, errors: [], contexts: [] };
  const t0 = Date.now();
  try { await fn(); current.ms = Date.now() - t0; results.push({ name, ok: true, checks: current.checks, errors: [], ms: current.ms }); }
  catch (e){ current.ms = Date.now() - t0; current.error = String(e && e.message ? e.message : e); results.push({ name, ok: false, checks: current.checks, errors: current.errors, error: current.error, ms: current.ms }); console.log('  FAIL: ' + name + ' — ' + current.error); }
  finally { for (const c of current.contexts) await c.close().catch(() => {}); }
}
async function open(opts = {}){
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  if (opts.seed || opts.old) await context.addInitScript(({ seed, old }) => { try { if (old) Object.keys(old).forEach(k => localStorage.setItem(k, old[k])); if (seed) localStorage.setItem('qmb_v21_bank', JSON.stringify(seed)); } catch (e) {} }, { seed: opts.seed, old: opts.old });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_HTML, { waitUntil: 'load' });
  await page.waitForFunction(() => { const a = document.getElementById('app'); return !!a && a.children.length > 0; }, null, { timeout: 15000 });
  await page.waitForTimeout(450);
  // 兼容用例按 AI 存档编写；默认课程改为工数后先切到 AI
  await page.evaluate(() => { if (typeof COURSE_MAP !== 'undefined' && COURSE_MAP['ai-cs-a'] && S.course !== 'ai-cs-a'){ S.course = 'ai-cs-a'; if (typeof clearRoundsOnScopeChange === 'function') clearRoundsOnScopeChange(); save(true); render(); } });
  await page.waitForTimeout(200);
  current.contexts.push(context); current.page = page; current.errors = errors;
  return { context, page, errors };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function nav(page, key){ await page.locator(`.side-nav [data-nav="${key}"]`).click(); await page.waitForFunction(v => document.body.dataset.view === v, key, { timeout: 8000 }); await wait(250); }
async function importCode(page, code, { mode = 'merge' } = {}){
  await nav(page, 'me');
  await page.locator('[data-act="open-import"]').first().click(); await wait(350);
  const before = await page.evaluate(() => ({ neu: localStorage.getItem('qmb_v21_bank'), old: localStorage.getItem('qmb_bank_v3') }));
  await page.locator('#importText').fill(code);
  await page.locator('[data-testid="import-parse"]').click(); await wait(850);
  if (mode === 'replace'){ await page.locator('input[name="importMode"][value="replace"]').check(); await wait(300); }
  const preview = await page.locator('#modalRoot').innerText();
  await page.locator('[data-testid="import-confirm"]').click(); await wait(700);
  const after = await page.evaluate(() => ({ neu: localStorage.getItem('qmb_v21_bank'), old: localStorage.getItem('qmb_bank_v3') }));
  return { before, after, preview };
}
const store = async (page, settle = 450) => { await wait(settle); return page.evaluate(() => { try { if (typeof savePending !== 'undefined' && savePending && typeof writeStore === 'function'){ clearTimeout(saveTimer); savePending = false; writeStore(); } } catch (e) {} return JSON.parse(localStorage.getItem('qmb_v21_bank') || 'null'); }); };

await test('v2 原始 JSON / QMB2 存档码：旧字段映射、pos 触发 seq 轮、默认列表退场', async () => {
  const { page, errors } = await open();
  const raw = await page.evaluate(v2 => { const r = parseSavePayload(JSON.stringify(v2)); return { ok: r.ok, meta: r.meta, p: Object.keys(r.incoming.progress), wrong: r.incoming.progress['qmb/js-002'] && r.incoming.progress['qmb/js-002'].wrongBook, fav: Object.keys(r.incoming.fav), lists: r.incoming.lists.length, scope: r.incoming.scopeByCourse['ai-cs-a'], rounds: Object.keys(r.incoming.rounds), inRound: r.incoming.rounds.seq && r.incoming.rounds.seq.scopeKey, mode: r.incoming.mode, only: r.incoming.onlyUnseen, hidden: r.incoming.set.hiddenDirs }; }, v2Store());
  check(raw.ok, 'v2 JSON 可解析');
  eq(raw.p.sort(), [AI_KEY, QMB_KEY, QMB_KEY2, XG_KEY].sort(), 'v2 题目/错题/旧复习映射为 progress');
  eq(raw.wrong, true, '旧错题 key 映射为 wrongBook');
  eq(raw.fav, [AI_KEY2], '收藏保留');
  eq(raw.lists, 0, '默认列表退场（默认练习=动态全部）');
  eq(raw.scope, { kind: 'dynamic', id: 'all' }, 'v2 默认当前 → 动态全部');
  eq(raw.rounds, ['seq'], '旧 pos>0 触发 seq 当前轮');
  check(!!raw.inRound, 'seq 轮绑定当前范围');
  eq(raw.mode, 'seq', '模式迁移 seq');
  eq(raw.only, true, '只刷未刷默认打开');
  eq(raw.hidden, { 'ai-cs-a': ['c12', 'c9'] }, '旧方向屏蔽保留');
  // QMB2 UI 导入
  const { page: p2 } = await open();
  const code = qmbCode(2, { v: 2, app: 'V1.1.2', bank: '多学科', data: v2Store() });
  const res = await importCode(p2, code);
  includes(res.preview, '存档码 QMB2', '预览识别 QMB2');
  includes(res.preview, 'v2 存档：已映射到 V2.1.0', '预览提示旧 v2 映射');
  includes(res.preview, '已练题目', '预览含已练题目');
  const st = await store(p2);
  eq(st.progress[AI_KEY].attempts, 3, 'QMB2 导入统计 attempts');
  eq(st.progress[QMB_KEY2].wrongBook, true, 'QMB2 导入错题');
  eq(st.fav[AI_KEY2] !== undefined, true, 'QMB2 导入收藏');
  eq(st.lists.length, 0, 'QMB2 导入后无默认列表');
  check(st.rounds.seq && st.rounds.seq.keys.length > 0 && st.rounds.seq.keys.every(k => !st.progress[k] || !st.progress[k].done), 'QMB2 导入的 seq 轮只含未答题');
  eq(errors.length, 0, 'v2 导入无页面错误');
});

await test('v1 / QMB1 单课程：题号补全、别名与默认范围', async () => {
  const { page } = await open();
  const v1 = v1Store(); v1.q[ALIAS_OLD] = rec({ a: 1, r: 1, w: 0, s: 1, last: 'ok' });
  const raw = await page.evaluate(v1 => { const r = parseSavePayload(JSON.stringify(v1)); return { ok: r.ok, p: Object.keys(r.incoming.progress), alias: r.incoming.progress['ai-cs-a/c1-001'] && r.incoming.progress['ai-cs-a/c1-001'].attempts, lists: r.incoming.lists.length, scope: r.incoming.scopeByCourse['qmb'], course: r.incoming.course, wrong: r.incoming.progress['qmb/js-002'] && r.incoming.progress['qmb/js-002'].wrongBook, fav: Object.keys(r.incoming.fav) }; }, v1);
  check(raw.ok, 'v1 JSON 可解析');
  check(raw.p.includes('qmb/js-001') && raw.p.includes('qmb/js-002'), 'v1 题号补全 qmb/ 前缀');
  eq(raw.alias, 1, '旧别名 c1-038→c1-001 合并 attempts');
  eq(raw.scope, { kind: 'dynamic', id: 'all' }, 'v1 单课程默认动态全部');
  eq(raw.course, 'qmb', 'v1 课程归属启明杯');
  eq(raw.wrong, true, 'v1 错题保留');
  eq(raw.fav, ['qmb/js-003'], 'v1 收藏保留');
  eq(raw.lists, 0, 'v1 默认列表退场（默认练习=动态全部）');
  // QMB1 UI
  const { page: p2 } = await open();
  const code = qmbCode(1, { v: 1, app: 'V1.0', bank: '单课程', data: v1Store() });
  const res = await importCode(p2, code);
  includes(res.preview, '存档码 QMB1', '预览识别 QMB1');
  includes(res.preview, '旧版 v1 存档：已映射到 V2.1.0', '预览提示 v1 映射');
  const st = await store(p2);
  eq(st.course, 'qmb', 'QMB1 导入后归启明杯');
  check(st.progress['qmb/js-001'] && st.progress['qmb/js-001'].right === 2, 'QMB1 统计映射');
  check(st.progress['qmb/js-002'].wrongBook, 'QMB1 错题映射');
});

await test('v3 / QMB3：自建当前范围、最近列表、各模式当前轮、旧今日列表', async () => {
  const { page } = await open();
  const res = await importCode(page, qmbCode(3, { v: 3, app: 'V2.0.0', bank: '多学科', data: v3Store() }));
  includes(res.preview, '存档码 QMB3', '预览识别 QMB3');
  includes(res.preview, '旧版 v3 存档：已映射到 V2.1.0', '预览提示 v3 映射');
  includes(res.preview, '旧版 v3 存档', '旧版提醒');
  const st = await store(page);
  eq(st.scopeByCourse['ai-cs-a'], { kind: 'list', id: 'l-custom' }, '旧当前自建 → 首页选中该自建');
  eq(st.scopeByCourse['qmb'], { kind: 'dynamic', id: 'all' }, '旧当前默认 → 动态全部');
  eq(st.recentListIds[0], 'l-custom', '当前自建置顶最近行');
  check(st.recentListIds.includes('l-daily-saved'), '旧已存今日列表进入最近');
  check(!st.lists.some(l => l.id === 'daily:2026-12-28'), '旧临时今日列表丢弃');
  check(st.lists.some(l => l.id === 'l-daily-saved'), '旧已存今日列表保留');
  // 轮次：每模式取进度最多旧会话为触发，按新范围第一道未答重建；只刷未刷默认开
  check(st.rounds.seq && st.rounds.seq.keys.length > 0 && st.rounds.seq.scopeKey === 'list:l-custom', 'seq 当前轮基于新范围');
  check(st.rounds.seq.keys.every(k => !st.progress[k] || !st.progress[k].done), 'seq 轮从第一道未答起（只刷未刷开）');
  check(st.rounds.remember && st.rounds.remember.keys.length > 0, '旧 remember 会话触发 remember 当前轮');
  eq(st.mode, 'seq', '旧当前列表模式保留');
  eq(st.modeOpts.seq.weakFirst, true, '旧模式设置（薄弱优先）迁移为全局模式设置');
  eq(st.onlyUnseen, true, '新默认只刷未刷');
  eq(st.set.themeStyle, 'zine', '旧主题风格保留');
});

await test('QMB4 新存档往返：导出/导入保留进度、范围与当前轮', async () => {
  const { page } = await open();
  await page.evaluate(() => { const qs = curCourse().qs.filter(q => q.type === 'single').slice(50, 53); qs.forEach((q, i) => recordAnswer(q, i !== 1, 3, 'seq', [q.answer[0]], false)); S.fav[qs[0].key] = Date.now(); createListFromKeys([qs[0].key, qs[1].key], '新存档小测', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); state.mode = 'seq'; S.onlyUnseen = false; save(true); startNewRound('seq'); save(true); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { if (typeof finishPracticeRound === 'function' && sess) { answerCurrent_dummy:; } });
  // 结束当前轮（不答）以生成结束轮次，验证轮次随存档
  await nav(page, 'me');
  await page.locator('[data-act="open-export"]').first().click(); await page.waitForTimeout(450);
  const code = await page.locator('#exportCode').inputValue();
  check(code.startsWith('QMB4-'), '导出 QMB4 码');
  await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(250);
  const local = await store(page);
  const { page: p2 } = await open();
  const r = await importCode(p2, code);
  includes(r.preview, '解析通过', 'QMB4 预览解析通过');
  includes(r.preview, '当前轮次', 'QMB4 预览含当前轮次');
  const st = await store(p2);
  eq(Object.keys(st.progress).length, Object.keys(local.progress).length, 'QMB4 题目进度数量一致');
  eq(st.progress[Object.keys(local.progress)[0]].attempts, local.progress[Object.keys(local.progress)[0]].attempts, 'QMB4 单题统计一致');
  eq(st.fav, local.fav, 'QMB4 收藏一致');
  eq(st.lists.length, local.lists.length, 'QMB4 列表数量一致');
  eq(st.scopeByCourse, local.scopeByCourse, 'QMB4 每课程范围一致');
  eq(st.recentListIds, local.recentListIds, 'QMB4 最近列表一致');
  eq(st.onlyUnseen, local.onlyUnseen, 'QMB4 只刷未刷设置一致');
  check(st.rounds && Object.keys(st.rounds).length >= 1, 'QMB4 当前轮随存档导入');
  eq(st.rounds.seq.keys, local.rounds.seq.keys, 'QMB4 当前轮 keys 一致');
});

await test('旧键隔离与首启引导：不自动导入、只读旧键、可稍后再说', async () => {
  const oldV3 = v3Store();
  const { page } = await open({ old: { qmb_bank_v3: JSON.stringify(oldV3), qmb_bank_v2: JSON.stringify(v2Store()) } });
  const guide = await page.locator('#modalRoot').innerText();
  includes(guide, '导入旧版存档', '首启显示导入旧版引导');
  includes(guide, '不会自动带入', '说明不自动带入');
  eq(await page.evaluate(() => !!localStorage.getItem('qmb_v21_bank')), true, '首启已有空的新键（不读旧进度）');
  eq(await page.evaluate(() => currentScope()), { kind: 'dynamic', id: 'all' }, '不自动导入：仍为默认全部');
  eq(await page.evaluate(() => Object.keys(S.progress).length), 0, '不自动导入：新进度为空');
  eq(await page.evaluate(() => localStorage.getItem('qmb_bank_v3')), JSON.stringify(oldV3), '引导阶段旧键原样');
  // 稍后再说
  await page.locator('[data-act="legacy-guide-dismiss"]').click(); await page.waitForTimeout(300);
  eq(await page.locator('#modalRoot').innerText().catch(() => ''), '', '稍后关闭引导');
  check(!(await page.evaluate(() => localStorage.getItem('qmb_v21_guide_seen') === null)), '记住已看过引导');
  // 再次刷新不重复弹
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(700);
  eq(await page.locator('#modalRoot').innerText().catch(() => ''), '', '已看过引导后首屏不再弹');
  // 从我的导入旧版码
  const code = qmbCode(3, { v: 3, app: 'V2.0.0', bank: '多学科', data: v3Store() });
  const r = await importCode(page, code);
  const st = await store(page);
  eq(st.scopeByCourse['ai-cs-a'], { kind: 'list', id: 'l-custom' }, '随后从我的导入也能映射');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('qmb_bank_v3')).v), 3, '旧键版本未被改写');
});

await test('损坏存档：校验和/JSON/版本/格式全部拒绝且不写入', async () => {
  const { page } = await open();
  const before = await page.evaluate(() => localStorage.getItem('qmb_v21_bank'));
  const r = await page.evaluate(({ good }) => {
    const badCrc = good.replace(/QMB4-([0-9a-f]{8})-/, 'QMB4-00000000-');
    const cases = [
      ['空内容', ''],
      ['乱码', 'not-json-at-all'],
      ['校验和错误', badCrc],
      ['更高版本', JSON.stringify({ v: 9, progress: {}, lists: [] })],
      ['缺字段', JSON.stringify({ v: 4, hello: 'world' })],
      ['旧存档 JSON 损坏', '{"v":2, "q": '],
    ];
    return cases.map(([name, text]) => { const x = parseSavePayload(text); return { name, ok: x.ok, code: x.code, error: x.error }; });
  }, { good: await page.evaluate(() => exportCode()) });
  for (const x of r){
    check(!x.ok, `${x.name} 被拒绝`, x.code || x.error);
    check(!!x.code, `${x.name} 返回错误码`, x.code);
  }
  eq(await page.evaluate(() => localStorage.getItem('qmb_v21_bank')), before, '损坏解析不写本机');
  // UI：错误内联展示
  await nav(page, 'me');
  await page.locator('[data-act="open-import"]').first().click(); await page.waitForTimeout(350);
  await page.locator('#importText').fill(r.find(x => x.name === '校验和错误') ? 'QMB4-00000000-AAAA' : '');
  await page.locator('[data-testid="import-parse"]').click(); await page.waitForTimeout(500);
  const mt = await page.locator('#modalRoot').innerText();
  includes(mt, '解析失败', '导入错误内联标题');
  includes(mt, '未写入本机', '导入错误说明未写入');
  eq(await page.evaluate(() => localStorage.getItem('qmb_v21_bank')), before, 'UI 解析失败不写本机');
});

await test('合并/覆盖规则：题目取作答更多、列表并集、当前轮保留本机', async () => {
  // 本机：一道题 attempts 2，一个自建列表 + 一轮；存档：同题 attempts 5，列表同名多 1 题
  const seed = {
    v: 4, app: 'V2.1.0', bank: '多学科', created: Date.now(), updated: Date.now(), course: 'ai-cs-a',
    progress: { [AI_KEY]: { done: true, mastery: 10, right: 2, wrong: 0, attempts: 2, wrongBook: false, streak: 2, due: 0, lastAt: 1000, lastResult: 'ok', sec: 4 } },
    fav: {}, notes: {}, exam: [], history: [],
    lists: [
      { id: 'default:ai-cs-a', name: '默认练习', courseId: 'ai-cs-a', default: true, keys: [AI_KEY], createdAt: 1, updatedAt: 1 },
      { id: 'default:qmb', name: '默认练习', courseId: 'qmb', default: true, keys: [QMB_KEY], createdAt: 1, updatedAt: 1 },
      { id: 'default:xigai', name: '默认练习', courseId: 'xigai', default: true, keys: [XG_KEY], createdAt: 1, updatedAt: 1 },
      { id: 'l-local', name: '本机列表', courseId: 'ai-cs-a', default: false, source: 'manual', keys: [AI_KEY], createdAt: 1, updatedAt: 1 },
    ],
    scopeByCourse: { 'ai-cs-a': { kind: 'list', id: 'l-local' }, qmb: { kind: 'dynamic', id: 'all' }, xigai: { kind: 'dynamic', id: 'all' } },
    recentListIds: ['l-local'], mode: 'seq', onlyUnseen: true, modeOpts: {}, roundSizes: { seq: 10, rand: 20, remember: 20, overview: 20, quick: 20 },
    rounds: { seq: { mode: 'seq', scopeKey: 'list:l-local', keys: [AI_KEY], i: 0, answers: {}, correct: {}, seen: {}, opt: { onlyUnseen: true, weakFirst: false, roundSize: 10 }, roundSize: 10 } },
    set: { theme: 'light', themeStyle: 'editorial', hiddenDirs: { 'ai-cs-a': ['c12'] }, welcomed: true, shuffleOpts: false, autoNext: false, sound: false },
  };
  // 存档：旧 v2 载荷里同题 attempts 5，且另带一个自建 l-local（同 id）
  const v2 = v2Store({ q: { [AI_KEY]: rec({ a: 5, r: 4, w: 1, s: 1, last: 'ok' }) } });
  const { page } = await open({ seed });
  const code = qmbCode(2, { v: 2, app: 'V1.1.2', bank: '多学科', data: v2 });
  const r = await importCode(page, code, { mode: 'merge' });
  const st = await store(page);
  eq(st.progress[AI_KEY].attempts, 5, '合并同题取 attempts 更多者（5 > 2）');
  eq(st.rounds.seq.keys, [AI_KEY], '合并保留本机当前轮');
  eq(st.scopeByCourse['ai-cs-a'], { kind: 'list', id: 'l-local' }, '合并保留本机当前范围');
  includes(r.preview, '本机', '预览含本机列');
  // 覆盖：使用存档
  await page.locator('[data-act="open-import"]').first().click(); await page.waitForTimeout(350);
  await page.locator('#importText').fill(code); await page.locator('[data-testid="import-parse"]').click(); await page.waitForTimeout(850);
  await page.locator('input[name="importMode"][value="replace"]').check(); await page.waitForTimeout(350);
  await page.locator('[data-testid="import-confirm"]').click(); await page.waitForTimeout(700);
  const st2 = await store(page);
  eq(st2.scopeByCourse['ai-cs-a'], { kind: 'dynamic', id: 'all' }, '覆盖使用存档范围（动态全部）');
  eq(st2.progress[AI_KEY].attempts, 5, '覆盖后使用存档统计 5');
  eq(st2.rounds.seq && st2.rounds.seq.scopeKey, 'dyn:all', '覆盖采用存档的 seq 轮（范围动态全部）');
});

await browser.close();
const failedTests = results.filter(r => !r.ok);
console.log('\n====================');
console.log(`兼容性测试: ${passed} 通过 / ${failed + failedTests.length} 失败（共 ${totalChecks} 条断言）`);
const report = { passed, failed: failed + failedTests.length, total: totalChecks, results, failures, artifacts: OUT };
writeFileSync(join(OUT, 'compat-report.json'), JSON.stringify(report, null, 2));
if (failed || failedTests.length) { for (const f of failures) console.log('  - ' + f); process.exit(1); }
process.exit(0);
