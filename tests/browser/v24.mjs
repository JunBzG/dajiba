/* ==================================================================
   V2.7.1 专项浏览器测试
   覆盖：默认/排序/已有用户保留；core/full 与核心缺课；课程包来源/覆盖/信任；
        IndexedDB 持久化与旧 qmb_banks_v1 迁移；幽灵课程与进度存档缺课；
        完整备份/仅导出进度；数据管理与单课程重置/方向设置；删空/恢复；
        手动检查更新/课程库刷新/不自动联网；图标与 manifest。
   用法：node tests/browser/v24.mjs
   ================================================================== */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const URL_FULL = pathToFileURL(join(ROOT, 'dist/期末大绩霸V2.7.1.html')).href;
const URL_CORE = pathToFileURL(join(ROOT, 'dist/期末大绩霸V2.7.1-core.html')).href;
const QMB_TEXT = readFileSync(join(ROOT, 'packs/official/qmb.qmb-bank.json'), 'utf8');
const DEMO_TEXT = readFileSync(join(ROOT, 'packs/community/demo-course.qmb-bank.json'), 'utf8');
const XIGAI_OBJ_TEXT = readFileSync(join(ROOT, 'packs/community/xigai-obj.qmb-bank.json'), 'utf8');
const REGISTRY_TEXT = readFileSync(join(ROOT, 'packs/registry.json'), 'utf8');
const LATEST_TEXT = readFileSync(join(ROOT, 'latest.json'), 'utf8');
const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'site/site.webmanifest'), 'utf8'));

let passed = 0, failed = 0, failedTests = 0, totalChecks = 0;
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
function includes(h, n, msg){ return check(String(h).replace(/\s+/g, ' ').includes(String(n).replace(/\s+/g, ' ')), msg, { missing: n, sample: String(h).replace(/\s+/g, ' ').slice(0, 240) }); }

const browser = await launchBrowser();
async function test(name, fn){
  console.log('\n## ' + name);
  current = { name, checks: 0, errors: [], contexts: [] };
  const t0 = Date.now();
  try { await fn(); current.ms = Date.now() - t0; results.push({ name, ok: true, checks: current.checks, errors: [], ms: current.ms }); }
  catch (e){ current.ms = Date.now() - t0; current.error = String(e && e.message ? e.message : e); failedTests++; results.push({ name, ok: false, checks: current.checks, errors: current.errors, error: current.error, ms: current.ms }); console.log('  FAIL: ' + name + ' — ' + current.error); }
  finally { for (const c of current.contexts) await c.close().catch(() => {}); }
}
async function openPage(opts = {}){
  opts = opts || {};
  const context = await browser.newContext({ viewport: opts.vp || { width: 1280, height: 900 }, acceptDownloads: true });
  if (opts.seed || opts.old || opts.oldBanks){
    await context.addInitScript(({ seed, old, oldBanks }) => {
      try{
        if (oldBanks) localStorage.setItem('qmb_banks_v1', JSON.stringify(oldBanks));
        if (seed) localStorage.setItem('qmb_v21_bank', JSON.stringify(seed));
        if (old) Object.keys(old).forEach(k => localStorage.setItem(k, old[k]));
      }catch(e){}
    }, { seed: opts.seed || null, old: opts.old || null, oldBanks: opts.oldBanks || null });
  }
  await context.addInitScript(({ qmbText, demoText, xigaiObjText, registryText, latestText }) => {
    window.__fetches = [];
    window.__failFetch = false;
    window.__failGitee = false;
    const orig = window.fetch;
    window.fetch = async (url, init) => {
      const u = String(url);
      window.__fetches.push(u);
      if (window.__failFetch) throw new TypeError('模拟离线');
      if (window.__failGitee && /gitee\.com/i.test(u)) throw new TypeError('模拟 Gitee 不可用');
      const okText = (text, type) => ({ ok: true, status: 200, text: async () => text, blob: async () => new Blob([text], { type: type || 'application/json' }) });
      if (u.endsWith('/qmb.qmb-bank.json') || u.endsWith('/packs/official/qmb.qmb-bank.json')) return okText(qmbText, 'application/json');
      if (u.endsWith('/qimo-dajibaV2.7.1.html')) return okText('<!DOCTYPE html><html><head><title>App</title></head><body>app</body></html>', 'text/html');
      if (u.endsWith('/demo-course.qmb-bank.json') || u.endsWith('/packs/community/demo-course.qmb-bank.json')) return okText(demoText, 'application/json');
      if (u.endsWith('/xigai-obj.qmb-bank.json') || u.endsWith('/packs/community/xigai-obj.qmb-bank.json')) return okText(xigaiObjText, 'application/json');
      if (u.endsWith('/registry.json')) return okText(registryText, 'application/json');
      if (u.endsWith('/latest.json')) return okText(latestText, 'application/json');
      return orig ? orig(u, init) : Promise.reject(new Error('no fetch'));
    };
  }, { qmbText: QMB_TEXT, demoText: DEMO_TEXT, xigaiObjText: XIGAI_OBJ_TEXT, registryText: REGISTRY_TEXT, latestText: LATEST_TEXT });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.log('  PAGEERR ' + e.message); });
  page.on('console', m => { if (m.type() === 'error'){ errors.push(m.text()); console.log('  CONSOLE ' + m.text()); } });
  await page.goto(opts.core ? URL_CORE : URL_FULL, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof COURSES !== 'undefined' && typeof S !== 'undefined' && document.querySelector('#app') && document.querySelector('#app').children.length > 0, null, { timeout: 20000 });
  await page.waitForTimeout(700);
  current.contexts.push(context); current.page = page;
  return { context, page, errors };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitModal(page){ await page.waitForFunction(() => !!document.querySelector('#modalRoot .modal-dialog'), null, { timeout: 8000 }); await page.waitForTimeout(150); }
async function closeModal(page){ const b = page.locator('#modalRoot [data-close]').first(); if (await b.count()) await b.click(); await page.waitForTimeout(160); }
async function goMe(page){ await page.locator('.side-nav [data-nav="me"]').click(); await page.waitForFunction(() => document.body.dataset.view === 'me'); await page.waitForTimeout(300); }
async function importHome(page, txt){
  await page.evaluate((text) => { openImportDialog(); state.import.text = text; importParse(text); }, txt);
  await page.waitForFunction(() => state.import && state.import.step === 'preview', null, { timeout: 40000 });
  await page.waitForTimeout(250);
}

function tinyPack(id, over = {}){
  return Object.assign({
    format: 'qmb-bank', formatVersion: 2, packVersion: '1.0.0', updatedAt: '2026-12-30',
    author: 'V2.4 测试作者', authorUrl: 'https://example.com/author', license: 'CC BY-NC-SA 4.0',
    homepage: 'https://example.com/', credits: '仅测试用原创示例。', changelog: '测试包',
    minAppVersion: '2.4.0', packFormatVersion: 2,
    course: {
      id, name: '测试课程 ' + id, short: '测试', icon: '🧪', color: '#0891b2', desc: '测试用课程',
      order: 90, updatedAt: '2026-12-30', version: '1.0.0', author: 'V2.4 测试作者',
      authorUrl: 'https://example.com/author', license: 'CC BY-NC-SA 4.0', homepage: 'https://example.com/',
      dirs: [{ k: 'd1', name: '方向一', short: '方向一', icon: '📘', color: '#2563eb' }],
      knowledge: { d1: { title: '方向一', cards: [{ title: '示例', points: ['$x^2$'], mistakes: ['无'] }] } },
      exam: { minutes: 60, blueprint: [] },
    },
    questions: [
      { id: 'd1-001', dir: 'd1', topic: '测试', type: 'single', difficulty: 1, stem: '测试单选：选 A。', options: ['A 项', 'B 项', 'C 项', 'D 项'], answer: ['A'], explain: '**A 正确。**', source: { type: 'original', ref: '测试', url: '' }, tags: ['测试'] },
    ],
  }, over);
}

/* ================================================================== */
await test('默认排序与已有用户保留（1A / updatedAt / 排序第一）', async () => {
  const { page } = await openPage();
  const s0 = await page.evaluate(() => ({ course: S.course, order: S.set.courseOrder, ids: COURSES.map(c => c.id), ups: COURSES.map(c => c.updatedAt), defaultId: COURSES[0].id }));
  eq(s0.course, 'math-analysis', '新用户默认=排序第一（工数）');
  eq(s0.order, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '新用户初始排序按 updatedAt 降序、order 兜底');
  eq(s0.ups, ['2026-12-30', '2026-12-29', '2026-12-29', '2026-12-16'], '四门课程 updatedAt 正确');
  // 调整顺序：把 AI 移到第一；当前课程保留；第一门成为新的默认
  await page.evaluate(() => { moveCourse('ai-cs-a', -1); save(true); render(); });
  await page.waitForTimeout(300);
  const s1 = await page.evaluate(() => ({ order: S.set.courseOrder, ids: COURSES.map(c => c.id), cur: S.course, def: COURSES[0].id }));
  eq(s1.ids, ['ai-cs-a', 'math-analysis', 'xigai', 'qmb'], '上移后排序第一为 AI');
  eq(s1.cur, 'math-analysis', '排序变化不强行改已有用户当前课程');
  eq(s1.def, 'ai-cs-a', '默认=排序第一');
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(900);
  const s2 = await page.evaluate(() => ({ order: S.set.courseOrder, cur: S.course, def: COURSES[0].id }));
  eq(s2.order, ['ai-cs-a', 'math-analysis', 'xigai', 'qmb'], '排序重载后保留');
  eq([s2.cur, s2.def], ['math-analysis', 'ai-cs-a'], '重载后当前课程保留、默认跟随排序');

  // 已有用户：自定义顺序/当前/进度/主题/旧方向屏蔽全部保留，不强制迁移
  const seed = {
    v: 4, app: 'V2.2.0', bank: '多学科', course: 'xigai', created: 1, updated: 2,
    progress: { 'qmb/js-001': { done: true, right: 1, wrong: 0, attempts: 1, wrongBook: false, mastery: 5, streak: 1, due: 0, lastAt: 3, lastResult: 'ok', sec: 5 } },
    fav: {}, notes: {}, exam: [], history: [], lists: [], scopeByCourse: {}, recentListIds: [], rounds: {}, onlyUnseen: true, modeOpts: {}, roundSizes: {},
    set: { courseOrder: ['qmb', 'xigai', 'ai-cs-a', 'math-analysis'], theme: 'dark', themeStyle: 'editorial', hiddenDirs: { 'ai-cs-a': ['c12', 'c9'] }, welcomed: true },
  };
  const o = await openPage({ seed });
  const st = await o.page.evaluate(() => ({ cur: S.course, order: S.set.courseOrder, ids: COURSES.map(c => c.id), p: S.progress['qmb/js-001'], theme: S.set.theme, style: S.set.themeStyle, hidden: S.set.hiddenDirs['ai-cs-a'], def: COURSES[0].id }));
  eq(st.cur, 'xigai', '已有用户当前课程保留（非第一门）');
  eq(st.order, ['qmb', 'xigai', 'ai-cs-a', 'math-analysis'], '已有用户自定义课程顺序保留');
  eq(st.ids, ['qmb', 'xigai', 'ai-cs-a', 'math-analysis'], '实际课程目录按旧顺序列出');
  check(st.p.done && st.p.right === 1, '旧进度保留', st.p);
  eq([st.theme, st.style, st.hidden], ['dark', 'editorial', ['c12', 'c9']], '主题/风格/旧方向屏蔽状态保留');
  eq(st.def, 'qmb', '默认=排序第一（旧用户的自定义第一门）');
});

/* ================================================================== */
await test('core / full 构建、核心缺课与安装官方 qmb（IDB 持久化）', async () => {
  const full = await openPage();
  const f = await full.page.evaluate(() => ({ ids: COURSES.map(c => c.id), edition: DATA.edition, n: ALLQ.length, packs: DATA.registry.packs.map(p => [p.id, p.status]), cols: DATA.registry.collections.map(c => [c.id, c.packs.length]) }));
  eq(f.edition, 'full', '全量 App edition=full');
  eq(f.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '全量 App 预装 4 门官方');
  eq(f.n, 2329, '全量 2329 题');
  eq(f.packs.map(x => x[0]), ['math-analysis', 'ai-cs-a', 'xigai', 'qmb', 'demo-course', 'xigai-obj'], 'Registry 含 4 官方 + 2 社区');
  eq(f.cols, [['all-official', 4], ['community', 2]], 'Registry 集合：官方全量 / 社区合集');

  const { page } = await openPage({ core: true });
  const c = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), edition: DATA.edition, n: ALLQ.length, cur: S.course, order: S.set.courseOrder, fetchN: window.__fetches.length }));
  eq(c.edition, 'core', '核心 App edition=core');
  eq(c.ids, ['math-analysis', 'ai-cs-a', 'xigai'], '核心仅预装最近 3 门官方（不含 qmb）');
  eq(c.n, 1960, '核心 1960 题');
  eq([c.cur, c.order], ['math-analysis', ['math-analysis', 'ai-cs-a', 'xigai']], '核心默认课程=工数，初始顺序按 updatedAt');
  eq(c.fetchN, 0, '启动不自动联网');
  // 课程切换弹层显示核心缺官方课提示
  await page.locator('#sideCourse').click(); await waitModal(page);
  includes(await page.locator('#modalRoot').innerText(), '核心版', '课程弹层提示核心版');
  includes(await page.locator('#modalRoot').innerText(), '启明杯', '提示缺少的官方课程');
  await page.locator('[data-act="go-library"]').click(); await page.waitForTimeout(600);
  eq(await page.evaluate(() => document.body.dataset.view), 'library', '更多课程入口进入课程库');
  const row = await page.locator('[data-pack-id="qmb"]').innerText();
  includes(row, '未安装', '核心版课程库中 qmb 为未安装');
  includes(row, '官方', '课程库显示官方来源');
  includes(row, '作者', '课程库显示作者/许可信息');
  includes(await page.locator('[data-pack-id="qmb"]').innerText(), 'KB', '课程库显示包大小');
  await page.locator('[data-act="registry-install"][data-course="qmb"]').click();
  await page.waitForFunction(() => !!COURSE_MAP.qmb && PACK_RECORDS.some(r => r.id === 'qmb'), null, { timeout: 20000 });
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), order: S.set.courseOrder, cur: S.course, origin: COURSE_MAP.qmb.origin, over: COURSE_MAP.qmb.overridden, rec: packRecordOf('qmb') && packRecordOf('qmb').origin, idb: PACK_DB_OK, fetchN: window.__fetches.length, state: registryState(findRegistryEntry('qmb')).key, btn: !!document.querySelector('[data-act="registry-install"][data-course="qmb"]') }));
  eq(after.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '安装 qmb 后核心 App 有 4 门');
  eq(after.order, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '新安装课程追加末尾');
  eq(after.cur, 'math-analysis', '新安装不自动抢当前课程');
  eq([after.origin, after.over, after.rec], ['official-pack', false, 'official-pack'], '官方渠道安装来源=official-pack，非覆盖内置');
  eq([after.idb, after.state, after.btn], [true, 'installed', false], '安装记录在 IDB，卡片变为已安装');
  eq(after.fetchN, 1, '仅点击安装时联网一次');
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300);
  const reload = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), order: S.set.courseOrder, cur: S.course, origin: COURSE_MAP.qmb.origin, packs: PACK_RECORDS.map(r => r.id), n: ALLQ.length }));
  eq(reload.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '重载后 IDB 课程包仍在');
  eq(reload.origin, 'official-pack', '重载后来源仍为官方包（渠道记录）');
  eq(reload.n, 2329, '重载后题库完整 2329 题');
});

/* ================================================================== */
await test('来源判定：本地/官方包/社区/覆盖内置；自声明与 SHA 边界；minAppVersion 拒绝', async () => {
  const { page } = await openPage();
  // 本地导入示例：来源=local，追加末尾，不切当前
  const loc = await page.evaluate(() => { const r = importBankPackage(sampleBankPackage()); return { ok: r.ok, id: r.courseId, origin: COURSE_MAP['demo-course'] && COURSE_MAP['demo-course'].origin, order: S.set.courseOrder, cur: S.course, rec: packRecordOf('demo-course') && packRecordOf('demo-course').origin }; });
  check(loc.ok, '本地示例包通过校验并导入', loc);
  eq(loc.id, 'demo-course', '导入课程 id');
  eq([loc.origin, loc.rec], ['local', 'local'], '离线手工导入=本地/未验证');
  eq(loc.cur, 'math-analysis', '本地导入不自动切换当前课程');
  eq(loc.order[loc.order.length - 1], 'demo-course', '新安装课程追加末尾');
  await closeModal(page).catch(() => {});
  // 社区渠道安装
  await page.locator('#sideCourse').click(); await waitModal(page);
  await page.locator('[data-act="go-library"]').click(); await page.waitForTimeout(500);
  await page.locator('[data-act="registry-install"][data-course="demo-course"]').click().catch(() => {});
  // demo-course 已因本地导入存在且内容相同；registryState 为 installed-local，会重新按社区渠道安装（需要联网）
  await page.waitForFunction(() => { const r = packRecordOf('demo-course'); return r && r.origin === 'community'; }, null, { timeout: 15000 }).catch(() => {});
  const com = await page.evaluate(() => ({ origin: COURSE_MAP['demo-course'] && COURSE_MAP['demo-course'].origin, rec: packRecordOf('demo-course') && packRecordOf('demo-course').origin, state: registryState(findRegistryEntry('demo-course')).key, cur: S.course }));
  eq([com.origin, com.rec], ['community', 'community'], '从社区渠道安装来源=community');
  eq(com.state, 'installed', '社区包卡片显示已安装');
  eq(com.cur, 'math-analysis', '社区包不抢当前/默认');

  // 覆盖内置：用同 id 的最小包覆盖 xigai
  const over = await page.evaluate((pack) => {
    const r = installPackObject(pack, { origin: 'official-pack' });
    const c = COURSE_MAP.xigai;
    return { ok: r.ok, origin: c.origin, bundled: c.bundled, overridden: c.overridden, label: originLabelForCourse(c), rec: packRecordOf('xigai') && packRecordOf('xigai').origin, idempotent: installPackObject(pack, { origin: 'official-pack' }).ok };
  }, tinyPack('xigai', { packVersion: '2.0.0', updatedAt: '2026-12-30', course: Object.assign(tinyPack('xigai').course, { name: '习近平新时代中国特色社会主义思想概论（覆盖测试）', short: '习概', order: 80, icon: '📕' }) }));
  check(over.ok, '同 id 官方包覆盖内置成功', over);
  eq([over.origin, over.bundled, over.overridden], ['official-pack', true, true], '覆盖内置包：origin=official-pack + bundled/overridden 标记');
  includes(over.label, '覆盖内置', '来源标签显示覆盖内置');
  eq(over.rec, 'official-pack', '覆盖包记录为官方渠道');
  // 课程设置显示覆盖提示与恢复入口
  await page.evaluate(() => openCourseMenu('xigai')); await waitModal(page);
  const menu = await page.locator('#courseMenu').innerText();
  includes(menu, '覆盖内置', '课程设置显示覆盖内置');
  includes(menu, '移除覆盖并恢复预装', '覆盖包提供恢复预装入口');
  check(!/重置学习数据/.test(menu) || /请到.*数据管理/.test(menu), '课程设置不提供重置按钮（仅引导数据管理）', menu.slice(0, 80));
  await page.locator('[data-act="restore-preinstall"]').click(); await waitModal(page);
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(700);
  const restored = await page.evaluate(() => ({ origin: COURSE_MAP.xigai.origin, overridden: COURSE_MAP.xigai.overridden, rec: !!packRecordOf('xigai'), name: COURSE_MAP.xigai.name, cur: S.course }));
  eq([restored.origin, restored.overridden, restored.rec], ['bundled', false, false], '移除覆盖并恢复预装：恢复 bundle，删除覆盖记录');
  includes(restored.name, '习近平新时代中国特色社会主义思想概论', '恢复内置原课程');

  // 信任边界：自声明 origin/official 不生效；sha 不匹配只警告、不拒绝；minApp 拒绝
  const trust = await page.evaluate((pack) => {
    const p = JSON.parse(JSON.stringify(pack));
    p.course.id = 'trust-course'; p.course.name = '信任测试课程'; p.course.short = '信任';
    p.questions[0].id = 'd1-001'; p.questions[0].stem = '信任测试题：选 A。';
    p.origin = 'official'; p.official = true; p.sha256 = '0'.repeat(64);
    const v = validateBankPackage(p);
    const r = importBankPackage(p);
    const c = COURSE_MAP['trust-course'];
    return { ok: v.ok, warns: v.warnings || [], origin: c && c.origin, rec: packRecordOf('trust-course') && packRecordOf('trust-course').origin, errors: r.errors || [] };
  }, tinyPack('trust-course'));
  check(trust.ok, '包内自称 origin/official 但结构合法：校验通过（不据此认定官方）', trust);
  check(trust.warns.some(w => /sha256/.test(w)), '自声明 sha 与内容不一致只给警告', trust.warns);
  eq([trust.origin, trust.rec], ['local', 'local'], '包内 origin/official 自声明无效：仍按本地渠道标 local');
  const minApp = await page.evaluate((pack) => {
    const p = JSON.parse(JSON.stringify(pack));
    p.course.id = 'minapp-course'; p.course.name = 'minApp 测试课程'; p.course.short = 'minApp';
    p.questions[0].stem = 'minApp 测试题：选 A。';
    p.minAppVersion = '9.9.9';
    const v = validateBankPackage(p);
    const r = importBankPackage(p);
    return { ok: v.ok, errors: v.errors || [], installed: !!COURSE_MAP['minapp-course'], rOk: r.ok };
  }, tinyPack('minapp-course'));
  eq(minApp.ok, false, 'minAppVersion 高于当前 App：校验拒绝');
  check(minApp.errors.some(e => /要求 App ≥ 9\.9\.9/.test(e)), '给出 minAppVersion 不满足提示', minApp.errors);
  check(!minApp.installed && !minApp.rOk, '不满足 minAppVersion 的包不会安装', minApp);
  // 课程/方向 icon 展示（课程切换器）
  const icons = await page.evaluate(() => { openCourseSwitcher(); return { chrome: document.querySelector('#sideCourseMain').innerText, badges: [...document.querySelectorAll('.course-badge')].map(x => x.innerText) }; });
  includes(icons.chrome, '∫', '顶栏课程切换显示工数 icon');
  includes(icons.chrome, '工数上', '顶栏仍显示课程简称');
  check(icons.badges.some(x => x.includes('∫')), '课程切换器展示课程 icon', icons.badges);
  await closeModal(page);
});

/* ================================================================== */
await test('旧 qmb_banks_v1 → IndexedDB 迁移；旧键保留备份；重载持久化', async () => {
  const oldPack = {
    format: 'qmb-bank', formatVersion: 1,
    course: { id: 'legacy-course', name: '旧包课程', short: '旧包', icon: '📦', color: '#0891b2', order: 90, dirs: [{ k: 'd1', name: '旧包方向', short: '旧包方向' }] },
    questions: [{ id: 'd1-001', dir: 'd1', topic: '旧包', type: 'single', difficulty: 1, stem: '旧包示例题：选 A。', options: ['A 项', 'B 项', 'C 项', 'D 项'], answer: ['A'], explain: '**A 正确。**', source: { type: 'original', ref: '旧包', url: '' }, tags: ['旧包'] }],
    importedAt: 1767000000000,
  };
  const { page } = await openPage({ oldBanks: { v: 1, packages: [oldPack] } });
  const st = await page.evaluate(() => {
    const rec = packRecordOf('legacy-course');
    return {
      n: PACK_RECORDS.length, rec: rec && { id: rec.id, origin: rec.origin, n: rec.questions.length }, ids: COURSES.map(c => c.id), order: S.set.courseOrder,
      oldKey: !!localStorage.getItem('qmb_banks_v1'), backup: localStorage.getItem('qmb_banks_v1_backup'), migrated: PACK_MIGRATED_OLD, idb: PACK_DB_OK, cur: S.course,
    };
  });
  eq(st.rec, { id: 'legacy-course', origin: 'local', n: 1 }, '旧 qmb_banks_v1 包迁移为本地安装记录');
  eq(st.ids[st.ids.length - 1], 'legacy-course', '迁移课程追加到末尾');
  eq(st.cur, 'math-analysis', '迁移不改当前课程');
  check(st.oldKey && !!st.backup, '旧键保留且写入备份键', st);
  eq([st.migrated, st.idb], [true, true], '迁移完成且 IndexedDB 可用');
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1300);
  const r2 = await page.evaluate(() => ({ rec: packRecordOf('legacy-course') && packRecordOf('legacy-course').origin, order: S.set.courseOrder, oldKey: !!localStorage.getItem('qmb_banks_v1'), backup: !!localStorage.getItem('qmb_banks_v1_backup'), n: ALLQ.length }));
  eq(r2.rec, 'local', '重载后仍在 IndexedDB（迁移记录保留）');
  eq(r2.order[r2.order.length - 1], 'legacy-course', '重载后课程顺序保留');
  check(r2.oldKey && r2.backup, '重载后旧键与备份仍在');
});

/* ================================================================== */
await test('幽灵课程：卸载保留进度；灰色引导；恢复预装自动恢复；进度存档缺课提示', async () => {
  const { page } = await openPage();
  // qmb 进度 + 收藏 + 列表；卸载
  await page.evaluate(() => {
    const qs = COURSE_MAP.qmb.qs.filter(q => q.type === 'single').slice(0, 3);
    qs.forEach((q, i) => recordAnswer(q, i !== 1, 4, 'seq', [q.answer[0]], false));
    S.fav[qs[0].key] = Date.now();
    createListFromKeys(qs.map(q => q.key), '启明小测', { source: 'manual', switchTo: false });
    save(true);
    uninstallCourse('qmb');
    save(true); render();
  });
  await page.waitForTimeout(450);
  const g = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), cur: S.course, ghosts: ghostCourses().map(x => ({ id: x.id, title: x.title, counts: x.counts, total: x.total, origin: x.origin, bundled: x.bundledAvailable })), lists: S.lists.length, removed: S.set.removedBundled }));
  eq(g.ids, ['math-analysis', 'ai-cs-a', 'xigai'], '卸载后课程目录移除 qmb');
  eq(g.cur, 'math-analysis', '当前课程未被卸载时保留');
  eq(g.removed, ['qmb'], '预装卸载标记写入 removedBundled');
  check(g.ghosts.length === 1 && g.ghosts[0].id === 'qmb' && g.ghosts[0].bundled, 'qmb 成为灰色幽灵课程（可恢复预装）', g.ghosts);
  eq([g.ghosts[0].counts.done, g.ghosts[0].counts.wrong, g.ghosts[0].counts.fav, g.ghosts[0].counts.lists], [3, 1, 1, 1], '幽灵课程计数：已练/错题/收藏/列表（自建列表）');
  check(g.lists >= 1, '卸载保留自建列表（默认列表已退场）', g.lists);
  // 课程切换弹层中的灰色行 + 点击引导
  await page.locator('#sideCourse').click(); await waitModal(page);
  const modalText = await page.locator('#modalRoot').innerText();
  includes(modalText, '未安装', '课程弹层显示未安装灰色课程');
  includes(modalText, '仅有存档进度', '灰色行说明仅有存档进度');
  await page.locator('[data-act="ghost-guide"][data-course="qmb"]').click(); await page.waitForTimeout(350);
  const guide = await page.locator('#modalRoot').innerText();
  includes(guide, '只有存档进度', '幽灵课程点击后弹出安装/恢复引导');
  includes(guide, '恢复预装', '引导提供恢复预装（bundle 内）');
  includes(guide, '去课程库', '引导提供更多课程/课程库入口');
  includes(guide, '数据管理', '引导提供数据管理入口');
  const restoreBtn = page.locator('#modalRoot [data-act="restore-preinstall"][data-course="qmb"]');
  eq(await restoreBtn.count(), 1, '恢复预装按钮只出现一次（不重复）');
  await restoreBtn.click(); await waitModal(page);
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(750);
  const after = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), order: S.set.courseOrder, cur: S.course, ghosts: ghostCourses().length, done: Object.keys(S.progress).filter(k => k.startsWith('qmb/')).length, fav: Object.keys(S.fav).filter(k => k.startsWith('qmb/')).length, lists: S.lists.length, qmbKeys: S.lists.flatMap(l => l.keys).filter(k => k.startsWith('qmb/')).length }));
  eq(after.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '恢复预装后 qmb 回到课程目录');
  eq(after.order[after.order.length - 1], 'qmb', '恢复预装追加末尾');
  eq(after.ghosts, 0, '恢复后不再显示幽灵课程');
  eq([after.done, after.fav], [3, 1], '恢复预装后按题号自动恢复进度/收藏');
  check(after.qmbKeys >= 2, '恢复后列表题号重新可用', after.qmbKeys);

  // “仅导出进度”QMB4：不含题库正文、含 manifest；导入到缺课设备 → 缺课弹窗，进度保留
  const code = await page.evaluate(() => exportCode());
  const decoded = JSON.parse(Buffer.from(code.split('-')[2], 'base64').toString('utf8'));
  check(!('questions' in decoded) && !('questions' in (decoded.data || {})), 'QMB4 存档码不含题库正文');
  check(Array.isArray(decoded.data.packs) && decoded.data.packs.some(p => p.id === 'qmb'), 'QMB4 含课程清单 manifest（不含正文）');
  check(code.length < 200000, 'QMB4 体积保持在轻量级', code.length);
  // 清空 qmb 数据并卸载，再导入进度存档
  await page.evaluate(() => { uninstallCourse('qmb'); resetCourseData('qmb', { clearLists: true }); save(true); render(); });
  await page.waitForTimeout(300);
  await importHome(page, code);
  const pv = await page.evaluate(() => ({ missing: !!document.querySelector('[data-testid="preview-missing"]'), missChips: document.querySelectorAll('.miss-chip').length, packs: document.querySelectorAll('.pack-chip').length, warnings: [...document.querySelectorAll('.import-warnings .banner-text')].map(x => x.innerText) }));
  check(pv.missing && pv.missChips === 1, '进度存档预览提示 1 门缺课程', pv);
  eq(pv.packs, 4, '进度存档预览只列 manifest 课程清单（已安装+幽灵，不含正文/不安装包）');
  await page.locator('[data-act="import-confirm"]').click();
  await page.waitForSelector('#modalRoot .missing-modal', { timeout: 12000 });
  await page.waitForTimeout(300);
  const md = await page.evaluate(() => ({ ghosts: ghostCourses().map(x => ({ id: x.id, done: x.counts.done, lists: x.counts.lists })), courses: COURSES.map(c => c.id), modal: (document.querySelector('#modalRoot')?.innerText || '').replace(/\s+/g, ' ') }));
  includes(md.modal, '1 门课程只有存档进度', '导入后弹出缺课提示');
  check(md.ghosts.length === 1 && md.ghosts[0].id === 'qmb' && md.ghosts[0].done === 3, '缺课期间进度保留为幽灵课程', md.ghosts);
  includes(md.modal, '已练 3', '弹窗列出进度明细');
  await page.locator('#modalRoot [data-act="restore-preinstall"][data-course="qmb"]').click(); await waitModal(page);
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(700);
  const fin = await page.evaluate(() => ({ ghosts: ghostCourses().length, qmb: !!COURSE_MAP.qmb, done: Object.keys(S.progress).filter(k => k.startsWith('qmb/')).length }));
  eq([fin.ghosts, fin.qmb, fin.done], [0, true, 3], '安装/恢复后进度自动恢复，幽灵消失');
});

/* ================================================================== */
await test('完整备份（Q17B）：默认导出含全部已安装课程包；恢复包+进度+当前课程', async () => {
  const { page } = await openPage();
  await page.evaluate(() => {
    const qs = COURSE_MAP.qmb.qs.filter(q => q.type === 'single').slice(0, 4);
    qs.forEach((q, i) => recordAnswer(q, i !== 1, 3, 'seq', [q.answer[0]], false));
    createListFromKeys(qs.map(q => q.key), '启明备份小测', { source: 'manual', switchTo: false });
    S.course = 'qmb'; S.scopeByCourse.qmb = { kind: 'dynamic', id: 'all' };
    save(true); render();
  });
  await page.waitForTimeout(350);
  const bk = await page.evaluate(() => { const p = fullBackupPayload(); return { obj: p, packs: p.packs.map(x => x.course.id), body: p.packs.map(x => ['course', 'questions'].every(k => k in x)), data: p.data, dataHasPackBody: JSON.stringify(p.data).includes('"answerText"'), manifest: p.data.packs.map(x => x.id), current: p.data.course }; });
  eq(bk.packs, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '完整备份含全部已安装课程包（含预装）');
  eq(bk.body, [true, true, true, true], '每个课程包都含 course + questions 正文');
  eq(bk.dataHasPackBody, false, '完整备份的 data 部分只有学习数据与 manifest，不重复题库正文');
  eq(bk.manifest, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '完整备份含 manifest');
  eq(bk.current, 'qmb', '完整备份记录备份时当前课程');
  const backupText = JSON.stringify(bk.obj);
  // 卸载 + 清空 qmb 数据，状态与备份完全不同
  await page.evaluate(() => { uninstallCourse('qmb'); resetCourseData('qmb', { clearLists: true }); save(true); render(); });
  await page.waitForTimeout(350);
  const cleared = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), ghosts: ghostCourses().length, qmbP: Object.keys(S.progress).filter(k => k.startsWith('qmb/')).length, cur: S.course }));
  eq(cleared.ids, ['math-analysis', 'ai-cs-a', 'xigai'], '卸载后 qmb 不在目录');
  eq([cleared.ghosts, cleared.qmbP], [0, 0], '清除后无幽灵与 qmb 进度');
  // 导入完整备份并选择覆盖
  await importHome(page, backupText);
  const pv = await page.evaluate(() => ({ packs: document.querySelectorAll('.pack-chip').length, title: document.querySelector('[data-testid="preview-packs"]')?.innerText || '', missing: !!document.querySelector('[data-testid="preview-missing"]'), notes: document.querySelector('.import-notes')?.innerText || '' }));
  eq(pv.packs, 4, '预览列出完整备份中的 4 个课程包');
  includes(pv.title, '完整备份中的课程包', '预览标题标明完整备份课程包');
  includes(pv.title, '本地/未验证', '预览说明恢复来源按本地/未验证');
  check(!pv.missing, '完整备份预览不误报缺课程');
  check(/完整备份含 4 个课程包/.test(pv.notes), '预览说明恢复课程包规则', pv.notes.slice(0, 80));
  await page.locator('input[name="importMode"][value="replace"]').check(); await page.waitForTimeout(350);
  await page.locator('[data-act="import-confirm"]').click();
  await page.waitForTimeout(2600);
  const fin = await page.evaluate(() => ({ view: document.body.dataset.view, ids: COURSES.map(c => c.id), cur: S.course, removed: S.set.removedBundled, qmbP: Object.keys(S.progress).filter(k => k.startsWith('qmb/')).length, qmbFav: Object.keys(S.fav).filter(k => k.startsWith('qmb/')).length, qmbKeys: S.lists.flatMap(l => l.keys).filter(k => k.startsWith('qmb/')).length, qmbBundled: COURSE_MAP.qmb && COURSE_MAP.qmb.bundled, qmbOrigin: COURSE_MAP.qmb && COURSE_MAP.qmb.origin, packs: PACK_RECORDS.map(r => r.id), flash: (document.querySelector('.banner')?.innerText || '').replace(/\s+/g, ' ').slice(0, 180), missingModal: !!document.querySelector('#modalRoot .missing-modal') }));
  eq(fin.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '完整备份恢复后 4 门课程');
  eq(fin.removed, [], '备份中已安装的 qmb 不再标记为已卸载');
  eq([fin.qmbBundled, fin.qmbOrigin], [true, 'bundled'], '与预装完全一致的 qmb 按预装恢复（不产生本地覆盖）');
  eq(fin.cur, 'qmb', '覆盖恢复时恢复备份中的当前课程');
  eq([fin.qmbP, fin.qmbFav], [4, 0], '完整备份恢复 qmb 进度');
  check(fin.qmbKeys >= 4, '完整备份恢复课程列表题号', fin.qmbKeys);
  includes(fin.flash, '恢复课程包 4 个', '恢复提示课程包数量');
  check(!fin.missingModal, '完整备份恢复后无需缺课弹窗', fin.missingModal);
});

/* ================================================================== */
await test('数据管理：单课程重置保留列表/偏好；方向设置迁入课程菜单；清空全部保留课程', async () => {
  const { page } = await openPage();
  // 造进度：qmb + math；qmb 列表、笔记、收藏、模考、日志
  await page.evaluate(() => {
    const qs = COURSE_MAP.qmb.qs.filter(q => q.type === 'single').slice(0, 3);
    qs.forEach((q, i) => recordAnswer(q, i !== 1, 3, 'seq', [q.answer[0]], false));
    S.fav[qs[0].key] = Date.now(); S.notes[qs[1].key] = 'qmb 笔记';
    createListFromKeys(qs.map(q => q.key), '启明重置测试', { source: 'manual', switchTo: false });
    S.exam.push({ at: Date.now(), course: 'qmb', count: 1, score: 1, full: 1, correct: 1, sec: 2, rows: [{ id: qs[0].key, ok: true }] });
    const mq = COURSE_MAP['math-analysis'].qs.find(q => q.type === 'judge');
    recordAnswer(mq, true, 2, 'seq', [mq.answer[0]], false);
    save(true); render();
  });
  await page.waitForTimeout(350);
  const before = await page.evaluate(() => ({
    lists: S.lists.length, qmbKeys: S.lists.flatMap(l => l.keys).filter(k => k.startsWith('qmb/')).length,
    qmbP: Object.keys(S.progress).filter(k => k.startsWith('qmb/')).length, mathP: Object.keys(S.progress).filter(k => k.startsWith('math-analysis/')).length,
    qmbExam: S.exam.filter(e => e.course === 'qmb').length, qmbHist: S.history.filter(e => (e.course || '') === 'qmb' || String(e.id || '').startsWith('qmb/')).length,
    set: JSON.parse(JSON.stringify(S.set)), order: S.set.courseOrder.slice(), course: S.course,
  }));
  check(before.qmbExam >= 1 && before.qmbHist >= 3, '已造 qmb 模考与日志', before);
  // 我的 hub → 数据管理子页；课程菜单无重置
  await goMe(page);
  const me = await page.locator('#app').innerText();
  includes(me, '数据管理', '我的 hub 有数据管理入口');
  includes(me, '导出完整备份', '我的 hub 保留快捷导出');
  check(!/按课程重置 \/ 清除/.test(me), '重置列表不在我的 landing');
  check(!/方向屏蔽/.test(me), '方向设置不在我的 hub（只在课程菜单）');
  await page.locator('[data-testid="me-data-manage"]').click();
  await page.waitForFunction(() => document.body.dataset.view === 'data'); await page.waitForTimeout(350);
  const data = await page.locator('#app').innerText();
  includes(data, '按课程重置 / 清除', '数据页有按课程重置列表');
  includes(data, '清空全部进度', '数据页保留全部清空入口');
  const rows = await page.locator('.reset-row').count();
  eq(rows, 4, '重置列表列出 4 门已安装课程');
  eq(await page.locator('#app [data-toggle-dir]').count(), 0, '方向开关不在我的/数据页（已迁入课程菜单）');
  await page.evaluate(() => openCourseSwitcher()); await waitModal(page);
  await page.locator('#modalRoot [data-act="course-menu"][data-course="qmb"]').click(); await waitModal(page);
  const menu = await page.locator('#courseMenu').innerText();
  eq(await page.locator('#modalRoot [data-act="reset-course"]').count(), 0, '课程设置内没有重置按钮（8A）');
  includes(menu, '去数据管理', '课程设置引导去数据管理');
  includes(menu, '方向设置', '课程设置提供方向设置');
  // 方向设置弹层：切换一个方向
  await page.locator('#modalRoot [data-act="open-dir-settings"]').click(); await waitModal(page);
  const hid0 = await page.evaluate(() => hiddenDirList('qmb').slice());
  await page.locator('#courseDirModal [data-toggle-dir]').first().click(); await page.waitForTimeout(350);
  const hid1 = await page.evaluate(() => hiddenDirList('qmb').slice());
  eq(hid1.length, hid0.length + 1, '方向设置开关注入 hiddenDirs');
  // 至少保留 1 个可见方向
  const shield = await page.evaluate(() => {
    const c = COURSE_MAP.qmb; const vis = c.dirs.filter(d => !d.pseudo && !hiddenDirList(c.id).includes(d.k));
    vis.slice(1).forEach(d => { const ok = toggleHiddenDir(c.id, d.k); if (!ok) throw new Error('unexpected'); });
    const last = vis[0]; const blocked = toggleHiddenDir(c.id, last.k);
    return { blocked, hidden: hiddenDirList(c.id).length, visible: c.dirs.filter(d => !d.pseudo && !hiddenDirList(c.id).includes(d.k)).length };
  });
  eq(shield.blocked, false, '屏蔽最后一个可见方向被拒绝');
  check(shield.visible >= 1, '至少保留一个可见方向', shield);
  await closeModal(page);
  const preReset = await page.evaluate(() => ({ lists: S.lists.length, qmbKeys: S.lists.flatMap(l => l.keys).filter(k => k.startsWith('qmb/')).length, customKeys: (S.lists.find(l => l.name === '启明重置测试') || { keys: [] }).keys.length }));
  // 单课程重置 qmb（保留列表/偏好/课程包）
  await page.evaluate(() => resetCourseData('qmb', { clearLists: false }));
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({
    lists: S.lists.length, qmbKeys: S.lists.flatMap(l => l.keys).filter(k => k.startsWith('qmb/')).length,
    qmbP: Object.keys(S.progress).filter(k => k.startsWith('qmb/')).length, qmbFav: Object.keys(S.fav).filter(k => k.startsWith('qmb/')).length, qmbNotes: Object.keys(S.notes).filter(k => k.startsWith('qmb/')).length,
    qmbExam: S.exam.filter(e => e.course === 'qmb').length, qmbHist: S.history.filter(e => (e.course || '') === 'qmb' || String(e.id || '').startsWith('qmb/')).length,
    mathP: Object.keys(S.progress).filter(k => k.startsWith('math-analysis/')).length, customKeys: (S.lists.find(l => l.name === '启明重置测试') || { keys: [] }).keys.length,
    qmbInstalled: !!COURSE_MAP.qmb, course: S.course, order: S.set.courseOrder.slice(), theme: S.set.theme, hidden: hiddenDirList('qmb').length,
  }));
  eq([after.qmbP, after.qmbFav, after.qmbNotes, after.qmbExam, after.qmbHist], [0, 0, 0, 0, 0], '重置清除该课程作答/收藏/笔记/模考/日志');
  eq([after.lists, after.qmbKeys, after.customKeys], [preReset.lists, preReset.qmbKeys, preReset.customKeys], '单课程重置保留所有列表与题号（默认列表仍按方向屏蔽更新）');
  eq([after.qmbInstalled, after.mathP], [true, before.mathP], '保留课程包与其他课程进度');
  eq([after.course, after.order, after.theme], [before.course, before.order, before.set.theme], '保留当前课程、排序与主题');
  eq(after.hidden, 8 - 1, '方向屏蔽状态保留（7 个隐藏）');
  // 清空全部进度：保留课程/排序/主题/方向；恢复默认列表；无幽灵
  await page.evaluate(() => { S.set.theme = 'dark'; save(true); resetAll(); });
  await page.waitForTimeout(500);
  const all = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), order: S.set.courseOrder, cur: S.course, theme: S.set.theme, p: Object.keys(S.progress).length, fav: Object.keys(S.fav).length, notes: Object.keys(S.notes).length, exam: S.exam.length, hist: S.history.length, lists: S.lists.length, ghosts: ghostCourses().length, hidden: hiddenDirList('qmb').length }));
  eq(all.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '清空全部进度保留已安装课程');
  eq(all.order, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '清空全部进度保留课程顺序');
  eq([all.theme, all.cur], ['dark', 'math-analysis'], '清空全部进度保留主题/当前课程');
  eq([all.p, all.fav, all.notes, all.exam, all.hist, all.ghosts], [0, 0, 0, 0, 0, 0], '清空全部进度清掉学习数据与幽灵');
  eq(all.lists, 0, '清空全部进度后不恢复默认列表（默认练习为动态范围）');
  eq(all.hidden, 7, '清空全部进度保留方向屏蔽');
});

/* ================================================================== */
await test('删空课程列表 → 空状态 → 恢复预装；删当前课程切下一门', async () => {
  const { page } = await openPage();
  // 选 qmb 为当前，再卸载它：切到新第一门
  await page.locator('#sideCourse').click(); await waitModal(page);
  await page.locator('[data-act="course-pick"][data-course="qmb"]').click(); await page.waitForTimeout(500);
  await page.evaluate(() => { uninstallCourse('qmb'); save(true); render(); });
  await page.waitForTimeout(350);
  const c1 = await page.evaluate(() => ({ cur: S.course, ids: COURSES.map(c => c.id), ghosts: ghostCourses().length }));
  eq(c1.ids, ['math-analysis', 'ai-cs-a', 'xigai'], '卸载 qmb 后剩 3 门');
  eq([c1.cur, c1.ghosts], ['math-analysis', 0], '当前课程被卸载：切到新第一门；无进度则无幽灵');
  // 全部卸载 → 空状态
  await page.evaluate(() => { for (const c of COURSES.slice()) uninstallCourse(c.id); save(true); render(); });
  await page.waitForTimeout(500);
  const empty = await page.evaluate(() => ({ n: COURSES.length, cur: S.course, text: (document.querySelector('#app')?.innerText || '').replace(/\s+/g, ' ').slice(0, 500), hasRestore: !!document.querySelector('[data-act="restore-all-bundled"]'), ghosts: ghostCourses().length, view: view, lists: S.lists.length }));
  eq([empty.n, empty.cur], [0, ''], '允许删空：COURSES=0，当前课程为空');
  includes(empty.text, '还没有已安装课程', '空状态页显示');
  includes(empty.text, '恢复预装课程', '空状态提供恢复预装');
  includes(empty.text, '更多课程 / 课程库', '空状态提供更多课程');
  check(empty.hasRestore, '空状态恢复预装按钮存在');
  await page.locator('[data-act="restore-all-bundled"]').click(); await waitModal(page);
  includes(await page.locator('#modalRoot').innerText(), '恢复预装课程', '恢复预装确认弹窗');
  await page.locator('[data-act="confirm-ok"]').click(); await page.waitForTimeout(750);
  const restored = await page.evaluate(() => ({ ids: COURSES.map(c => c.id), order: S.set.courseOrder, cur: S.course, removed: S.set.removedBundled, ghosts: ghostCourses().length, view: view, lists: S.lists.length, scope: currentScope() }));
  eq(restored.ids, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '恢复预装回到 4 门');
  eq(restored.order, ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'], '恢复预装按默认顺序');
  eq([restored.cur, restored.removed, restored.ghosts], ['math-analysis', [], 0], '恢复后当前=第一门，无已卸载/幽灵');
  eq([restored.lists, restored.scope], [0, { kind: 'dynamic', id: 'all' }], '恢复预装后默认练习走动态范围（无默认列表）');
});

/* ================================================================== */
await test('手动检查更新 / 课程库刷新 / 不自动联网 / 下载直链 / 图标与 manifest', async () => {
  // 静态资产与 manifest
  check(existsSync(join(ROOT, 'dist/site.webmanifest')) && existsSync(join(ROOT, 'dist/icon-192.png')) && existsSync(join(ROOT, 'dist/icon-512.png')) && existsSync(join(ROOT, 'dist/icon-512-maskable.png')) && existsSync(join(ROOT, 'dist/apple-touch-icon.png')) && existsSync(join(ROOT, 'dist/favicon-32.png')), 'Pages 静态图标与 manifest 文件已生成');
  check(MANIFEST.icons.some(x => x.sizes === '192x192') && MANIFEST.icons.some(x => x.sizes === '512x512' && (x.purpose || '') !== 'maskable') && MANIFEST.icons.some(x => x.sizes === '512x512' && x.purpose === 'maskable'), 'manifest 含 192/512/maskable', MANIFEST.icons.map(x => [x.sizes, x.purpose || '']));
  eq([MANIFEST.start_url, MANIFEST.display], ['./', 'standalone'], 'manifest start_url/display 为快捷方式口径（无 SW/PWA 承诺）');
  const htmlIndex = readFileSync(join(ROOT, 'dist/index.html'), 'utf8');
  const htmlFull = readFileSync(join(ROOT, 'dist/full.html'), 'utf8');
  const htmlStandalone = readFileSync(join(ROOT, 'dist/期末大绩霸V2.7.1.html'), 'utf8');
  check(htmlIndex.includes('rel="manifest" href="site.webmanifest"') && htmlFull.includes('rel="manifest" href="site.webmanifest"'), 'Pages 入口 index/full 链接 manifest');
  check(!htmlStandalone.includes('rel="manifest"'), '离线单文件只保留 favicon，不引用外部 manifest');
  check(!/line truncated/.test(htmlIndex + htmlFull + htmlStandalone), '构建产物无 line truncated 截断');
  check(/rel="icon" type="image\/png" sizes="32x32" href="data:image\/png;base64,/.test(htmlStandalone), '单文件 favicon data URI 完整闭合');

  const { page } = await openPage();
  const boot = await page.evaluate(() => ({ fetches: window.__fetches.length, manifest: !!document.querySelector('link[rel="manifest"]'), fav: document.querySelector('link[rel="icon"]') && document.querySelector('link[rel="icon"]').href, iconLen: (document.querySelector('link[rel="icon"]') || {}).href?.length || 0 }));
  eq(boot.fetches, 0, '启动不自动联网（无 fetch）');
  eq(boot.manifest, false, '离线单文件不挂 manifest');
  check(boot.fav.startsWith('data:image/png;base64,') && boot.iconLen > 3000, 'favicon 为完整 data URI', boot.iconLen);
  // 课程 icon 与方向 icon
  check(await page.evaluate(() => document.querySelector('#sideCourseMain').innerText.includes('工数上')), '顶栏显示课程名称');
  await page.evaluate(() => { S.course = 'ai-cs-a'; clearRoundsOnScopeChange(); save(true); render(); });
  await page.waitForTimeout(350);
  await page.locator('[data-act="open-knowledge"]').first().click(); await waitModal(page);
  const knChips = await page.locator('.kn-chip').allInnerTexts();
  check(knChips.some(x => x.includes('📘')), '知识卡方向芯片显示方向 icon', knChips.slice(0, 5));
  await closeModal(page);
  // 我的 → 检查更新：手动读取；不自动
  await goMe(page);
  const meFetches = await page.evaluate(() => window.__fetches.length);
  eq(meFetches, 0, '进入我的不联网');
  await page.locator('[data-go="tools"]').click(); await page.waitForFunction(() => document.body.dataset.view === 'tools'); await page.waitForTimeout(250);
  await page.locator('[data-act="go-updates"]').first().click(); await page.waitForTimeout(500);
  eq(await page.evaluate(() => ({ view: document.body.dataset.view, fetches: window.__fetches.length })), { view: 'updates', fetches: 0 }, '进入检查更新页不自动请求');
  includes(await page.locator('#app').innerText(), '尚未检查更新', '检查更新初始为空闲态（手动）');
  await page.locator('[data-act="check-update"]').first().click();
  await page.waitForFunction(() => state.update && state.update.status === 'done', null, { timeout: 10000 });
  await page.waitForTimeout(350);
  const up = await page.evaluate(() => ({ fetches: window.__fetches.slice(), view: document.body.dataset.view, text: (document.querySelector('#app').innerText || '').replace(/\s+/g, ' '), result: !!document.querySelector('[data-testid="update-result"]'), links: [...document.querySelectorAll('#app a[href]')].map(a => a.getAttribute('href')), latest: state.update.latest && state.update.latest.app.version }));
  eq(up.fetches.length, 1, '点击检查更新才联网读取 latest.json');
  check(/latest\.json/.test(up.fetches[0]), '请求的是静态 latest.json', up.fetches);
  eq(up.latest, '2.7.1', '读取 latest 版本');
  check(up.result, '展示检查结果');
  includes(up.text, '已是最新', '当前版本等于 latest 时提示已是最新');
  check(up.links.some(h => /gitee\.com\/junbzg\/qmdjb\/releases\/download\/v2\.7\.1\/qimo-dajibaV2\.7\.1\.html/.test(h)), '全量 App 直链指向 Gitee 主源', up.links.filter(h => /qimo/.test(h)));
  check(up.links.some(h => /gitee\.com\/junbzg\/qmdjb\/releases\/download\/v2\.7\.1\/qimo-dajibaV2\.7\.1-core\.html/.test(h)), '核心 App 直链指向 Gitee 主源');
  includes(up.text, '更新前请先导出完整备份', '更新页提醒先导出完整备份');
  // 离线失败：给出错误与 Release 入口
  await page.evaluate(() => { window.__failFetch = true; });
  await page.locator('[data-act="check-update"]').first().click(); await page.waitForTimeout(1200);
  const err = await page.evaluate(() => ({ status: state.update.status, text: (document.querySelector('#app').innerText || '').replace(/\s+/g, ' '), releaseLinks: [...document.querySelectorAll('#app a[href]')].filter(a => /(gitee\.com\/junbzg\/qmdjb|github\.com\/JunBzG\/dajiba)/.test(a.getAttribute('href') || '')).length }));
  eq(err.status, 'error', '离线检查更新进入错误态');
  includes(err.text, '检查更新失败', '离线失败提示');
  includes(err.text, 'Release', '离线失败引导去 Release');
  check(err.releaseLinks >= 1, 'Release 链接可用', err.releaseLinks);
  // 课程库刷新：手动；失败回退；成功后使用在线列表
  await page.evaluate(() => { window.__failFetch = false; go('library'); }); await page.waitForTimeout(400);
  const lib0 = await page.evaluate(() => ({ fetches: window.__fetches.length, text: (document.querySelector('#app').innerText || '') }));
  includes(lib0.text, '内置（离线可用）', '课程库默认使用内置离线列表');
  await page.locator('[data-act="registry-refresh"]').click(); await page.waitForTimeout(900);
  const lib1 = await page.evaluate(() => ({ fetches: window.__fetches.slice(), source: state.library.registrySource, text: (document.querySelector('#app').innerText || '') }));
  check(lib1.fetches.some(u => u.endsWith('/registry.json')), '刷新课程列表请求 registry.json', lib1.fetches);
  includes(lib1.source, '在线刷新', '刷新后标记在线来源');
  await page.evaluate(() => { window.__failFetch = true; });
  await page.locator('[data-act="registry-refresh"]').click(); await page.waitForTimeout(900);
  const libErr = await page.evaluate(() => ({ error: state.library.error, text: (document.querySelector('#app').innerText || '') }));
  includes(libErr.error, '刷新课程列表失败', '离线刷新失败提示');
  includes(libErr.text, '内置课程库', '失败后仍可使用内置课程库');
  includes(await page.locator('#app').innerText(), '直接下载课程包', '课程包提供直接下载按钮');
  check(await page.locator('#app a[href*="qimo-dajibaV2.7.1.html"]').count() >= 1, '课程库提供下载全量 App 直链');
});

await test('直接下载：fetch → Blob 保存，不打开原始 JSON；失败不跳转、可重试', async () => {
  const { page } = await openPage();
  await page.evaluate(() => { go('library'); }); await page.waitForTimeout(650);
  const packLink = page.locator('[data-pack-id="qmb"] a[download]').first();
  eq(await packLink.count(), 1, '课程库提供直接下载课程包链接');
  const before = page.url();
  const [dl] = await Promise.all([ page.waitForEvent('download', { timeout: 15000 }), packLink.click() ]);
  await page.waitForTimeout(350);
  eq(page.url(), before, '点击直接下载不跳转到原始 JSON 页面');
  eq(dl.suggestedFilename(), 'qmb.qmb-bank.json', '下载文件名保持');
  const head = readFileSync(await dl.path(), 'utf8').slice(0, 80);
  check(/^\{[\s\S]*"format"\s*:\s*"qmb-bank"/.test(head), '保存的是课程包 JSON 内容', head.slice(0, 40));
  const fetched = await page.evaluate(() => window.__fetches.slice());
  check(fetched.some(u => /gitee\.com\/junbzg\/qmdjb\/releases\/download\/v2\.7\.1\/qmb\.qmb-bank\.json/.test(u)), '下载经 fetch 读取 Gitee 课程包', fetched.slice(-2));
  // 全量 App 直接下载：文件名不得重复 V（qimo-dajibaV2.7.1.html）
  const [dlApp] = await Promise.all([ page.waitForEvent('download', { timeout: 15000 }), page.locator('#app a[download][href*="qimo-dajibaV2.7.1.html"]').first().click() ]);
  await page.waitForTimeout(300);
  eq(dlApp.suggestedFilename(), 'qimo-dajibaV2.7.1.html', '全量 App 下载文件名不出现重复 V');
  eq(await page.evaluate(() => location.href), before, '下载全量 App 不跳转页面');
  const badUrls = await page.evaluate(() => [...document.querySelectorAll('#app a[download]')].map(a => ({ href: a.getAttribute('href') || '', text: (a.innerText || '').replace(/\s+/g, ' ').trim() })).filter(x => /qimo-dajibaVV|qimo-dajibaV\.html|\/qimo-dajibaVV/.test(x.href)));
  eq(badUrls, [], '页面所有下载链接均无重复 V / 错误路径');
  // 失败路径：网络不可用 → 弹窗提示，不导航、不下载、不打开原文件
  await page.evaluate(() => { window.__failFetch = true; });
  const downloads = []; page.on('download', d => downloads.push(d.suggestedFilename()));
  await page.locator('[data-pack-id="demo-course"] a[download]').first().click();
  await page.waitForSelector('[data-testid="download-error"]', { timeout: 8000 });
  await page.waitForTimeout(350);
  const fail = await page.evaluate(() => ({ modal: (document.querySelector('.download-error-modal')?.innerText || '').replace(/\s+/g, ' '), url: location.href }));
  includes(fail.modal, '下载未开始', '下载失败显示明确弹窗');
  includes(fail.modal, '没有跳转到原始 JSON', '失败提示说明不会打开原始文件');
  includes(fail.modal, '重试下载', '失败弹窗提供重试');
  includes(fail.modal, '复制下载链接', '失败弹窗提供复制链接');
  eq(fail.url, before, '失败时页面仍留在 App，不打开原始文件');
  eq(downloads.length, 0, '失败时没有触发下载');
  // 重试成功
  await page.evaluate(() => { window.__failFetch = false; });
  const [dl2] = await Promise.all([ page.waitForEvent('download', { timeout: 15000 }), page.locator('[data-act="download-retry"]').click() ]);
  await page.waitForTimeout(300);
  eq(dl2.suggestedFilename(), 'demo-course.qmb-bank.json', '重试后成功保存课程包');
  eq(page.url(), before, '重试后仍不跳转到原始 JSON');
  // Gitee 失败 → 自动回退 GitHub 备用源
  await page.evaluate(() => { window.__failGitee = true; window.__fetches = []; });
  const [dl3] = await Promise.all([ page.waitForEvent('download', { timeout: 15000 }), packLink.click() ]);
  await page.waitForTimeout(300);
  eq(dl3.suggestedFilename(), 'qmb.qmb-bank.json', 'Gitee 失败后从 GitHub 备用源下载成功');
  const fbFetches = await page.evaluate(() => window.__fetches.slice());
  check(fbFetches.some(u => /gitee\.com/.test(u)) && fbFetches.some(u => /packs\/official\/qmb\.qmb-bank\.json/.test(u)), '下载先试 Gitee 再回退 GitHub', fbFetches);
  await page.evaluate(() => { window.__failGitee = false; });
  // 说明：Playwright/Chromium 本身会遵守 download 属性；本用例锁定新实现为 fetch→Blob，且失败不导航。
});

await test('集合安装：社区合集/官方全部不再被内部 busy 守卫拦截', async () => {
  // 社区合集（全量版，demo-course 未安装）
  {
    const { page } = await openPage();
    await page.evaluate(() => { go('library'); }); await page.waitForTimeout(650);
    const col = page.locator('[data-collection-id="community"] [data-act="install-collection"]').first();
    eq(await col.count(), 1, '社区合集有安装按钮');
    await col.click(); await waitModal(page);
    includes(await page.locator('#modalRoot').innerText(), '安装社区课程集合', '社区合集先确认再安装');
    await page.locator('[data-act="confirm-ok"]').click();
    await page.waitForFunction(() => typeof COURSE_MAP !== 'undefined' && !!COURSE_MAP['demo-course'] && !!COURSE_MAP['xigai-obj'], null, { timeout: 20000 });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({
      installed: !!COURSE_MAP['demo-course'] && !!COURSE_MAP['xigai-obj'],
      rec: PACK_RECORDS.some(p => p.id === 'demo-course') && PACK_RECORDS.some(p => p.id === 'xigai-obj'),
      busy: state.library.collectionBusy,
      fail: /部分课程安装失败/.test((document.querySelector('#modalRoot')?.innerText || '')),
      fetches: window.__fetches.filter(u => u.includes('demo-course.qmb-bank.json')).length,
      fetches2: window.__fetches.filter(u => u.includes('xigai-obj.qmb-bank.json')).length
    }));
    check(r.installed, '社区合集安装 demo-course 与 xigai-obj 成功', r);
    check(r.rec, '社区合集写入用户课程包记录');
    check(r.fetches2 >= 1, '社区合集确实经 fetch 获取 xigai-obj 课程包', r.fetches2);
    eq(r.busy, '', '社区合集结束后 collectionBusy 清空');
    check(!r.fail, '社区合集没有出现部分课程安装失败弹窗');
    check(r.fetches >= 1, '社区合集确实经 fetch 获取课程包', r.fetches);
  }
  // 官方全部课程（核心版，qmb 未预装）
  {
    const { page } = await openPage({ core: true });
    await page.evaluate(() => { go('library'); }); await page.waitForTimeout(650);
    const col = page.locator('[data-collection-id="all-official"] [data-act="install-collection"]').first();
    eq(await col.count(), 1, '官方全部课程有安装按钮');
    await col.click(); await waitModal(page);
    includes(await page.locator('#modalRoot').innerText(), '安装全部官方课程包', '官方全部课程先确认再安装');
    await page.locator('[data-act="confirm-ok"]').click();
    await page.waitForFunction(() => typeof COURSE_MAP !== 'undefined' && !!COURSE_MAP['qmb'], null, { timeout: 20000 });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({
      installed: !!COURSE_MAP['qmb'],
      rec: PACK_RECORDS.some(p => p.id === 'qmb'),
      busy: state.library.collectionBusy,
      fail: /部分课程安装失败/.test((document.querySelector('#modalRoot')?.innerText || '')),
      fetches: window.__fetches.filter(u => u.includes('qmb.qmb-bank.json')).length
    }));
    check(r.installed, '核心版安装全部官方课程后 qmb 可用', r);
    check(r.rec, 'qmb 写入用户课程包记录');
    eq(r.busy, '', '官方集合结束后 collectionBusy 清空');
    check(!r.fail, '官方集合没有出现部分课程安装失败弹窗');
    check(r.fetches >= 1, '官方集合确实经 fetch 获取 qmb 课程包', r.fetches);
  }
});

await test('公式完整显示/行高自适应/超宽公式可横向滑动（V2.7.1）', async () => {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]){
    const { page } = await openPage({ vp });
    await page.evaluate(() => { S.course = 'math-analysis'; clearRoundsOnScopeChange(); save(true); render(); go('search'); });
    await page.waitForTimeout(900);
    const g = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.ws-row')];
      return {
        rows: rows.slice(0, 8).map(r => {
          const rr = r.getBoundingClientRect(), st = r.querySelector('.ws-stem-scroll'), meta = r.querySelector('.ws-row-meta').getBoundingClientRect();
          return { h: Math.round(rr.height), sh: st.scrollHeight, ch: st.clientHeight, ox: getComputedStyle(st).overflowX, metaOver: Math.round(meta.bottom - rr.bottom), metaGap: Math.round(meta.top - st.getBoundingClientRect().bottom) };
        }),
        docW: document.documentElement.scrollWidth, winW: innerWidth
      };
    });
    check(g.rows.length >= 4 && g.rows.every(x => x.sh <= x.ch + 1), `${vp.width}px 公式纵向不被裁剪（scrollHeight ≤ clientHeight）`, g.rows);
    check(g.rows.every(x => x.metaOver <= 0 && x.metaGap >= 0), `${vp.width}px 元信息在本行内、不压公式`, g.rows);
    check(g.rows.some(x => x.h > 120), `${vp.width}px 行高随公式自适应（不再固定 104px）`, g.rows.map(x => x.h));
    check(g.rows.every(x => x.ox === 'auto'), `${vp.width}px 公式区可横向滑动（overflow-x:auto）`);
    check(g.docW <= g.winW, `${vp.width}px 公式行不产生页面横向溢出`, { docW: g.docW, winW: g.winW });
    await page.close();
  }
  // 320px 窄屏：宽公式（katex-display / 行内公式）可横向滑动看到右侧
  {
    const { page } = await openPage({ vp: { width: 320, height: 800 } });
    await page.evaluate(() => { S.course = 'math-analysis'; clearRoundsOnScopeChange(); save(true); render(); go('search'); });
    await page.waitForTimeout(900);
    const hs = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.ws-row')];
      for (const r of rows){
        const els = [r.querySelector('.ws-stem-scroll'), ...r.querySelectorAll('.katex-display, .math-display')];
        for (const el of els){
          if (el && el.scrollWidth > el.clientWidth + 2){
            const meta = r.querySelector('.ws-row-meta').getBoundingClientRect(), rr = r.getBoundingClientRect(), st = r.querySelector('.ws-stem-scroll');
            const before = { cls: el.className, sw: el.scrollWidth, cw: el.clientWidth, left: el.scrollLeft, rowIdx: r.querySelector('.ws-row-index')?.innerText, h: Math.round(rr.height), sh: st.scrollHeight, ch: st.clientHeight, metaOver: Math.round(meta.bottom - rr.bottom), docW: document.documentElement.scrollWidth, winW: innerWidth };
            el.scrollLeft = 9999;
            return { before, left: Math.round(el.scrollLeft), max: Math.round(el.scrollWidth - el.clientWidth) };
          }
        }
      }
      return null;
    });
    check(!!hs && hs.before.sw > hs.before.cw + 2, '320px 宽公式超出题干区（可横向滑动）', hs);
    eq(!!hs && hs.left > 0 && hs.left <= hs.max + 1, true, '横向滑动可到公式右侧');
    check(!!hs && hs.before.sh <= hs.before.ch + 1 && hs.before.metaOver <= 0, '横向滑动不破坏纵向完整/元信息', hs && hs.before);
    check(!!hs && hs.before.docW <= hs.before.winW, '320px 无页面级横向溢出', hs && { docW: hs.before.docW, winW: hs.before.winW });
    await page.close();
  }
});

await test('移动端题库检索：默认展开筛选；输入法弹窗/键盘高度变化不收起输入（V2.7.1）', async () => {
  const { page } = await openPage({ vp: { width: 390, height: 844 } });
  await page.evaluate(() => { S.course = 'math-analysis'; clearRoundsOnScopeChange(); save(true); render(); go('search'); });
  await page.waitForTimeout(800);
  let st = await page.evaluate(() => ({ mode: state.picker.mode, open: state.picker.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), apply: document.querySelector('.ws-filter-mobile-apply')?.innerText.trim(), top: document.querySelector('.list-workspace-top')?.innerText.replace(/\s+/g, ' ') }));
  eq([st.mode, st.open, st.panel], ['search', true, true], '移动端题库检索默认展开筛选面板');
  includes(st.apply, '查看筛选结果', '移动端检索筛选固定底部按钮');
  includes(st.top, '题库检索', '检索顶栏保留');
  // 聚焦关键词后模拟手机软键盘弹出：只改高度、不改宽度
  await page.locator('#wsPickQuery').click(); await page.waitForTimeout(200);
  eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'wsPickQuery', '点击关键词输入框获得焦点');
  await page.setViewportSize({ width: 390, height: 520 }); await page.waitForTimeout(700);
  st = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, open: state.picker.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), val: document.querySelector('#wsPickQuery')?.value }));
  eq([st.active, st.open, st.panel], ['wsPickQuery', true, true], '键盘高度变化不收起输入法/筛选面板（焦点保留）');
  await page.keyboard.type('极限'); await page.waitForTimeout(700);
  st = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, open: state.picker.filterOpen, q: state.picker.q, val: document.querySelector('#wsPickQuery')?.value, count: document.getElementById('wsCount')?.innerText || '', rows: document.querySelectorAll('.ws-row').length }));
  eq([st.active, st.open, st.q, st.val], ['wsPickQuery', true, '极限', '极限'], '输入关键词后焦点/内容保留（可连续输入）');
  includes(st.count, '184', '输入关键词实时筛出 184 题');
  check(st.rows > 0, '关键词筛选后列表有结果', st.rows);
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, open: state.picker.filterOpen, hist: S.set.searchHistory || [], rows: document.querySelectorAll('.ws-row').length }));
  eq([st.active, st.open, st.hist[0]], ['wsPickQuery', true, '极限'], '回车提交后仍可继续输入并记录最近搜索');
  check(st.rows > 0, '回车后结果仍可见', st.rows);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);   // 模拟键盘收起后再点“查看筛选结果”
  await page.locator('[data-act="ws-filter-collapse"]').last().click(); await page.waitForTimeout(500);
  st = await page.evaluate(() => ({ open: state.picker.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), vh: Math.round(document.getElementById('wsVList').getBoundingClientRect().height), count: document.getElementById('wsCount')?.innerText || '' }));
  eq([st.open, st.panel], [false, false], '查看筛选结果后收起浮层');
  check(st.vh > 300, '收起后列表有完整高度', st.vh);
  includes(st.count, '184', '收起后结果数保持');
  // 添加页移动端仍默认收起（仅检索默认展开）
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  await page.evaluate(() => { const c = COURSE_MAP['math-analysis']; createListFromKeys(c.qs.slice(0, 3).map(q => q.key), '检索修复检查', { source: 'manual', switchTo: false }); save(true); openEditor(S.lists[S.lists.length - 1].id); });
  await page.waitForTimeout(600);
  await page.locator('[data-act="ws-add"]').click(); await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ mode: state.picker.mode, open: state.picker.filterOpen, panel: !!document.querySelector('.ws-filter-panel') }));
  eq([st.mode, st.open, st.panel], ['add', false, false], '添加页移动端保持默认收起');
  await page.close();
});

await test('移动端筛选：默认收起/浮层/固定查看按钮/清除保持展开（V2.7.1）', async () => {
  const { page } = await openPage({ vp: { width: 390, height: 844 } });
  await page.evaluate(() => { const c = COURSE_MAP['math-analysis']; createListFromKeys(c.qs.slice(0, 20).map(q => q.key), '移动筛选', { source: 'manual', switchTo: false }); save(true); render(); openEditor(S.lists[S.lists.length - 1].id); });
  await page.waitForTimeout(650);
  let st = await page.evaluate(() => { const t = document.querySelector('.ws-filter-toggle'), v = document.getElementById('wsVList'); return { open: state.ws.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), vh: Math.round(v.getBoundingClientRect().height), toggleH: Math.round(t.getBoundingClientRect().height), toggle: t.innerText.replace(/\s+/g, ' ') }; });
  eq([st.open, st.panel], [false, false], '移动端编辑页筛选默认收起');
  check(st.vh > 300 && st.toggleH >= 46, '收起后列表有空间且入口醒目', st);
  includes(st.toggle, '筛选题目', '收起态入口文案醒目');
  await page.locator('[data-act="ws-filter-toggle"]').click(); await page.waitForTimeout(450);
  st = await page.evaluate(() => { const v = document.getElementById('wsVList'), p = document.querySelector('.ws-filter-panel'); return { open: state.ws.filterOpen, panel: !!p, vh: Math.round(v.getBoundingClientRect().height), apply: document.querySelector('.ws-filter-mobile-apply')?.innerText.trim(), panelRect: p ? [Math.round(p.getBoundingClientRect().top), Math.round(p.getBoundingClientRect().bottom)] : null }; });
  check(st.open && st.panel, '移动端筛选以浮层打开');
  check(st.vh > 300, '浮层不挤压下方列表高度', st.vh);
  includes(st.apply, '查看筛选结果', '固定底部“查看筛选结果”按钮');
  await page.locator('[data-ws-filter="source"]').evaluate(el => { el.value = 'wrong'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(400);
  await page.locator('[data-act="ws-clear-filter"]').click(); await page.waitForTimeout(500);
  st = await page.evaluate(() => ({ open: state.ws.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), source: state.ws.source, apply: document.querySelector('.ws-filter-mobile-apply')?.innerText.trim() }));
  check(st.open && st.panel && st.source === 'all', '清除筛选后保持展开并清空条件', st);
  includes(st.apply, '20 题', '清除后按钮显示当前列表全部结果数');
  await page.locator('[data-act="ws-filter-collapse"]').last().click(); await page.waitForTimeout(400);
  st = await page.evaluate(() => ({ open: state.ws.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), vh: Math.round(document.getElementById('wsVList').getBoundingClientRect().height) }));
  eq([st.open, st.panel], [false, false], '查看筛选结果/收起后关闭浮层');
  check(st.vh > 300, '关闭后列表恢复空间', st.vh);
  // 桌面：筛选默认展开、内联、无移动端固定按钮
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { const id = S.lists[S.lists.length - 1].id; openEditor(id); }); await page.waitForTimeout(550);
  st = await page.evaluate(() => ({ open: state.ws.filterOpen, panel: !!document.querySelector('.ws-filter-panel'), apply: !!document.querySelector('.ws-filter-mobile-apply') && getComputedStyle(document.querySelector('.ws-filter-mobile-apply')).display !== 'none' }));
  eq([st.open, st.panel, st.apply], [true, true, false], '桌面端筛选默认展开且内联');
  await page.close();
});

await test('检索/添加共用选择器 + 全量可搜索标签（V2.7.1）', async () => {
  const { page } = await openPage({ vp: { width: 1280, height: 900 } });
  await page.evaluate(() => { S.course = 'ai-cs-a'; clearRoundsOnScopeChange(); save(true); render(); go('search'); });
  await page.waitForTimeout(700);
  let st = await page.evaluate(() => ({ view: view, mode: state.picker.mode, open: state.picker.filterOpen, course: state.picker.course, title: document.querySelector('.list-workspace-top')?.innerText.replace(/\s+/g, ' '), tagField: !!document.querySelector('.ws-tag-field'), bottom: [...document.querySelectorAll('.list-workspace-bottom button')].map(b => b.innerText.trim()), pageHead: !!document.querySelector('.page-head') }));
  eq([st.view, st.mode, st.open, st.course, st.tagField, st.pageHead], ['search', 'search', true, 'ai-cs-a', true, false], '检索使用共用全屏选择器并默认当前课程');
  includes(st.title, '题库检索', '检索标题');
  check(st.bottom.includes('全选') && st.bottom.includes('用所选新建列表'), '检索底部使用共用选择操作', st.bottom);
  // 全量标签：不再 28 个
  await page.locator('[data-act="ws-tag-all"]').click(); await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ chips: document.querySelectorAll('#wsTagOptions .ws-tag-chip').length, meta: document.querySelectorAll('#wsTagOptions .ws-tag-chip.meta').length, foot: document.getElementById('wsTagFoot')?.innerText || '' }));
  eq([st.chips, st.meta > 0, st.foot.includes('697')], [697, true, true], 'AI 课程全部 697 个标签可见（内部标签标注）');
  await page.locator('#wsTagSearch').fill('IEEE754'); await page.waitForTimeout(500);
  st = await page.evaluate(() => ({ opts: [...document.querySelectorAll('#wsTagOptions .ws-tag-chip')].map(x => x.innerText.replace(/\s+/g, ' ').trim()), q: state.picker.tagQuery }));
  check(st.opts.length === 1 && st.opts[0].includes('IEEE754'), '标签名搜索可定位非显式标签', st.opts);
  await page.locator('#wsTagOptions .ws-tag-chip').first().click(); await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ tags: state.picker.tags, count: document.getElementById('wsCount')?.innerText || '', rows: document.querySelectorAll('.ws-row').length, open: state.picker.filterOpen }));
  eq([st.tags, st.count, st.rows, st.open], [['IEEE754'], '找到 1 题', 1, true], '选中标签筛出题目且面板保持展开');
  await page.locator('.ws-tag-selected .ws-tag-chip').first().click(); await page.waitForTimeout(500);
  // 关键词命中隐藏/非显式标签 + 历史
  await page.locator('#wsPickQuery').fill('点阵字库'); await page.locator('#wsPickQuery').press('Enter'); await page.waitForTimeout(700);
  st = await page.evaluate(() => ({ q: state.picker.q, count: document.getElementById('wsCount')?.innerText || '', rows: document.querySelectorAll('.ws-row').length, hist: document.querySelector('.ws-search-hist')?.innerText || '', histStorm: (S.set.searchHistory || []).slice(0, 3) }));
  check(st.q === '点阵字库' && st.rows > 0, '关键词可命中未在标签面板展示的标签', st);
  includes(st.hist, '最近搜索', '检索记录并显示最近搜索');
  includes(st.hist, '点阵字库', '最近搜索包含刚提交关键词');
  // 行内查看
  await page.locator('.ws-row-view').first().click(); await page.waitForTimeout(450);
  eq(await page.locator('#modalRoot .modal-dialog').count() >= 1, true, '行内查看可打开题目详情');
  await page.locator('#modalRoot [data-close]').first().click(); await page.waitForTimeout(300);
  // 添加模式同款标签字段 + 筛选
  await page.evaluate(() => { const c = COURSE_MAP['ai-cs-a']; createListFromKeys(c.qs.slice(0, 4).map(q => q.key), '共用检查', { source: 'manual', switchTo: false }); save(true); openEditor(S.lists[S.lists.length - 1].id); });
  await page.waitForTimeout(600);
  await page.locator('[data-act="ws-add"]').click(); await page.waitForTimeout(600);
  st = await page.evaluate(() => ({ view: view, mode: state.picker.mode, open: state.picker.filterOpen, tagField: !!document.querySelector('.ws-tag-field'), bottom: [...document.querySelectorAll('.list-workspace-bottom button')].map(b => b.innerText.trim()) }));
  eq([st.view, st.mode, st.open, st.tagField, st.bottom.includes('确定添加 (0)')], ['builder', 'add', true, true, true], '添加模式复用同款筛选与标签');
  await page.close();
});

await test('选题卡片：仅继续/切换+齿轮菜单、精简与工具条间距（V2.7.1）', async () => {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]){
    const { page } = await openPage({ vp });
    await page.evaluate(() => { const c = COURSE_MAP['ai-cs-a']; createListFromKeys(c.qs.slice(0, 6).map(q => q.key), '卡片一', { source: 'manual', switchTo: false }); createListFromKeys(c.qs.slice(2, 9).map(q => q.key), '卡片二', { source: 'manual', switchTo: false }); save(true); render(); go('lists'); });
    await page.waitForTimeout(650);
    const g = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.list-card')];
      const bar = document.querySelector('.list-toolbar').getBoundingClientRect();
      return { cards: cards.map(c => ({ h: Math.round(c.getBoundingClientRect().height), top: Math.round(c.getBoundingClientRect().top), gear: c.querySelectorAll('.list-gear-btn').length, primary: c.querySelectorAll('.list-primary-btn').length, edit: c.querySelectorAll('[data-act="open-editor"]').length, pencil: c.querySelectorAll('.list-rename-btn').length, text: c.innerText.replace(/\s+/g, ' ') })), gap: cards.length ? Math.round(cards[0].getBoundingClientRect().top - bar.bottom) : 0, docW: document.documentElement.scrollWidth, winW: innerWidth };
    });
    check(g.cards.every(c => c.gear === 1 && c.primary === 1 && c.edit === 0 && c.pencil === 0), `${vp.width}px 卡片只有继续/切换+齿轮，编辑/改名/删除进菜单`, g.cards);
    check(g.cards.every(c => c.h <= 116), `${vp.width}px 卡片已缩小（≤116px）`, g.cards.map(c => c.h));
    check(g.gap >= 12, `${vp.width}px 工具条与卡片间距≥12px`, g.gap);
    check(g.docW <= g.winW, `${vp.width}px 选题页无横向溢出`, { docW: g.docW, winW: g.winW });
    includes(g.cards[0].text, '切换', '非当前卡片主操作显示切换');
    await page.locator('.list-card .list-gear-btn').first().click(); await page.waitForTimeout(400);
    const menu = await page.locator('#modalRoot').innerText();
    for (const s of ['编辑题目', '重命名', '删除列表']) includes(menu, s, '齿轮菜单：' + s);
    await page.locator('#modalRoot [data-act="list-rename"]').click(); await page.waitForTimeout(400);
    eq(await page.locator('#renameInput').count(), 1, '菜单重命名打开改名输入');
    await page.locator('#renameInput').fill('卡片一改名');
    await page.locator('[data-act="rename-save"]').click(); await page.waitForTimeout(500);
    includes(await page.locator('#app').innerText(), '卡片一改名', '重命名生效');
    await page.locator('.list-card .list-gear-btn').first().click(); await page.waitForTimeout(350);
    await page.locator('#modalRoot [data-act="open-editor"]').click(); await page.waitForTimeout(500);
    eq(await page.evaluate(() => view), 'editor', '菜单编辑进入列表工作区');
    await page.locator('[data-act="ws-back"]').first().click(); await page.waitForTimeout(500);
    // 切换到列表后，主按钮变继续刷题；不出现“当前”文字徽标
    await page.locator('.list-card .list-primary-btn').first().click(); await page.waitForTimeout(600);
    await page.evaluate(() => go('lists')); await page.waitForTimeout(500);
    const cur = await page.evaluate(() => { const c = document.querySelector('.list-card.current'); return c ? { text: c.innerText.replace(/\s+/g, ' '), badge: /当前/.test(c.innerText) } : null; });
    check(!!cur && cur.text.includes('继续刷题') && !cur.badge, `${vp.width}px 当前卡片：圆点+继续刷题，无“当前”文字徽标`, cur);
    await page.close();
  }
});

await test('全选/反选状态同步与关键词触发（V2.7.1）', async () => {
  const { page } = await openPage({ vp: { width: 1280, height: 900 } });
  await page.evaluate(() => { const c = COURSE_MAP['math-analysis']; createListFromKeys(c.qs.slice(0, 20).map(q => q.key), '交互检查', { source: 'manual', switchTo: false }); save(true); render(); openEditor(S.lists[S.lists.length - 1].id); });
  await page.waitForTimeout(650);
  // 短列表（自适应行高）全选/反选：checkbox 与行样式同步
  await page.locator('[data-act="ws-select-all"]').click(); await page.waitForTimeout(300);
  let st = await page.evaluate(() => ({ sel: Object.keys(state.ws.selected).length, checked: document.querySelectorAll('[data-ws-check]:checked').length, on: document.querySelectorAll('.ws-row.on').length, text: document.getElementById('wsSelCount')?.innerText }));
  eq([st.sel, st.checked, st.on, st.text], [20, 20, 20, '已选 20'], '全选同步选中状态与行样式');
  await page.locator('[data-act="ws-invert"]').click(); await page.waitForTimeout(300);
  st = await page.evaluate(() => ({ sel: Object.keys(state.ws.selected).length, checked: document.querySelectorAll('[data-ws-check]:checked').length, on: document.querySelectorAll('.ws-row.on').length, text: document.getElementById('wsSelCount')?.innerText }));
  eq([st.sel, st.checked, st.on, st.text], [0, 0, 0, '已选 0'], '反选同步选中状态与行样式');
  await page.locator('[data-ws-check]').first().check(); await page.waitForTimeout(150);
  await page.locator('[data-act="ws-invert"]').click(); await page.waitForTimeout(300);
  st = await page.evaluate(() => ({ sel: Object.keys(state.ws.selected).length, checked: document.querySelectorAll('[data-ws-check]:checked').length }));
  eq([st.sel, st.checked], [19, 19], '先选 1 题再反选 → 19 题');
  await page.locator('[data-act="ws-invert"]').click(); await page.waitForTimeout(200);
  // 行长列表（虚拟滚动）全选/反选：窗口内 checkbox 同样同步
  await page.evaluate(() => { const c = COURSE_MAP['ai-cs-a']; createListFromKeys(c.qs.slice(0, 600).map(q => q.key), '虚拟勾选', { source: 'manual', switchTo: false }); save(true); render(); openEditor(S.lists[S.lists.length - 1].id); });
  await page.waitForTimeout(650);
  await page.locator('[data-act="ws-select-all"]').click(); await page.waitForTimeout(350);
  st = await page.evaluate(() => ({ sel: Object.keys(state.ws.selected).length, checked: document.querySelectorAll('[data-ws-check]:checked').length, rows: document.querySelectorAll('.ws-row').length, text: document.getElementById('wsSelCount')?.innerText }));
  eq(st.sel, 600, '虚拟列表已选全量 600 题');
  eq([st.checked, st.rows], [st.rows, st.rows], '虚拟列表全选同步可见窗口 checkbox');
  check(st.rows >= 5 && st.rows <= 36, '变高虚拟列表只渲染可见窗口', st.rows);
  eq(st.text, '已选 600', '计数显示全量已选');
  await page.locator('[data-act="ws-invert"]').click(); await page.waitForTimeout(350);
  eq(await page.evaluate(() => [Object.keys(state.ws.selected).length, document.querySelectorAll('[data-ws-check]:checked').length]), [0, 0], '虚拟列表反选同步可见行 checkbox');
  // 关键词：回车触发
  await page.evaluate(() => { const c = COURSE_MAP['math-analysis']; createListFromKeys(c.qs.slice(0, 20).map(q => q.key), '关键词检查', { source: 'manual', switchTo: false }); save(true); render(); openEditor(S.lists[S.lists.length - 1].id); });
  await page.waitForTimeout(650);
  await page.waitForTimeout(350);
  await page.locator('#wsQuery').fill('极限');
  await page.locator('#wsQuery').press('Enter'); await page.waitForTimeout(600);
  let kw = await page.evaluate(() => ({ q: state.ws.q, applied: state.ws._qApplied, count: document.getElementById('wsCount')?.innerText || '', rows: document.querySelectorAll('.ws-row').length, focus: document.activeElement?.id }));
  check(kw.q === '极限' && kw.applied === '极限' && /筛选出 \d+ \/ 20 题/.test(kw.count) && kw.rows > 0, '回车立即应用关键词', kw);
  eq(kw.focus, 'wsQuery', '回车后输入框保持焦点');
  // 点击空白触发
  await page.locator('[data-act="ws-clear-filter"]').click(); await page.waitForTimeout(400);
  await page.waitForTimeout(350);
  await page.locator('#wsQuery').fill('图灵');
  await page.locator('.ws-summary').click(); await page.waitForTimeout(700);
  kw = await page.evaluate(() => ({ q: state.ws.q, applied: state.ws._qApplied, count: document.getElementById('wsCount')?.innerText || '', rows: document.querySelectorAll('.ws-row').length, empty: !!document.querySelector('.ws-empty') }));
  check(kw.q === '图灵' && kw.applied === '图灵' && kw.count.includes('筛选出 0 / 20 题') && kw.rows === 0 && kw.empty, '点击空白立即应用关键词', kw);
  await page.close();
});

await test('工作区行不重叠/题干与元信息不溢出行框（V2.7.1）', async () => {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]){
    const { page } = await openPage({ vp });
    await page.evaluate(() => { const c = COURSE_MAP['math-analysis']; createListFromKeys(c.qs.slice(0, 12).map(q => q.key), '公式重叠检查', { source: 'manual', switchTo: false }); save(true); render(); openEditor(S.lists[S.lists.length - 1].id); });
    await page.waitForTimeout(650);
    const g = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.ws-row')];
      const geo = rows.map((r, i) => {
        const rr = r.getBoundingClientRect(), meta = r.querySelector('.ws-row-meta')?.getBoundingClientRect(), stem = r.querySelector('.ws-row-stem')?.getBoundingClientRect();
        const next = rows[i + 1]?.getBoundingClientRect();
        return { i, rowTop: rr.top, rowBottom: rr.bottom, metaBottom: meta ? meta.bottom : rr.bottom, metaTop: meta ? meta.top : rr.top, stemBottom: stem ? stem.bottom : rr.top, nextTop: next ? next.top : Infinity, rowH: rr.height };
      });
      return { geo, innerW: Math.round(document.querySelector('.list-workspace-inner').getBoundingClientRect().width), docW: document.documentElement.scrollWidth, winW: innerWidth };
    });
    const overflow = g.geo.filter(x => x.metaBottom > x.rowBottom + 1 || x.stemBottom > x.metaTop + 1 || x.rowBottom > x.nextTop + 1);
    eq(overflow, [], `${vp.width}px 题干/元信息均留在本行、行间不重叠（${g.geo.length} 行）`);
    eq(g.geo.every(x => x.rowH >= 48), true, `${vp.width}px 短列表行高自适应（不压扁内容）`);
    check(g.docW <= g.winW, `${vp.width}px 公式行不产生横向溢出`, { docW: g.docW, winW: g.winW, innerW: g.innerW });
    await page.close();
  }
});

await test('默认列表退场：未改动丢弃、改过转普通列表、旧 scope/轮次迁移', async () => {
  const { page } = await openPage();
  const r = await page.evaluate(() => {
    const old = JSON.parse(JSON.stringify(S));
    const m = COURSE_MAP['math-analysis'], x = COURSE_MAP['xigai'];
    const mk = defaultKeysForCourse(m), xk = x.qs.slice(0, 3).map(q => q.key);
    old.lists = [
      { id: 'default:math-analysis', name: '默认练习', courseId: 'math-analysis', default: true, source: 'default', keys: mk, customized: false, createdAt: 1, updatedAt: 1 },
      { id: 'default:xigai', name: '我的默认练习', courseId: 'xigai', default: true, source: 'default', keys: xk, customized: true, createdAt: 1, updatedAt: 1 },
      { id: 'l-keep', name: '保留自建', courseId: 'math-analysis', default: false, source: 'manual', keys: mk.slice(0, 2), customized: true, createdAt: 1, updatedAt: 1 }
    ];
    old.scopeByCourse = { 'math-analysis': { kind: 'list', id: 'default:math-analysis' }, 'xigai': { kind: 'list', id: 'default:xigai' } };
    old.course = 'math-analysis';
    old.rounds = { seq: { mode: 'seq', scopeKey: 'list:default:math-analysis', keys: mk.slice(0, 10), i: 0, answers: {}, correct: {}, picked: {}, drafts: {}, fillDrafts: {}, pointSel: {}, pointNo: {}, submitted: {}, pointCur: {}, pointExpanded: {}, pointSnap: {}, ansSec: {}, disp: {}, seen: {}, startedAt: Date.now(), updatedAt: Date.now() } };
    const n = normalizeStore(old);
    return {
      lists: n.lists.map(l => ({ id: l.id, name: l.name, def: l.default, src: l.source, custom: l.customized, n: l.keys.length })),
      scopes: n.scopeByCourse,
      roundScope: n.rounds.seq && n.rounds.seq.scopeKey
    };
  });
  const names = r.lists.map(l => l.id);
  check(!names.includes('default:math-analysis'), '未改动默认列表丢弃', r.lists);
  check(r.lists.every(l => l.def === false), '剩余列表都不是默认列表');
  check(names.includes('default:xigai') && names.includes('l-keep'), '改过的默认列表与自建列表保留', names);
  const xg = r.lists.find(l => l.id === 'default:xigai');
  eq([xg.name, xg.src, xg.custom], ['我的默认练习', 'saved', true], '改过的默认列表转普通列表并保留内容');
  eq(r.scopes['math-analysis'], { kind: 'dynamic', id: 'all' }, '未改动默认列表的当前范围回动态全部');
  eq(r.scopes['xigai'], { kind: 'list', id: 'default:xigai' }, '改过的默认列表保留当前范围');
  eq(r.roundScope, 'dyn:all', '未改动默认列表的当前轮映射到动态全部');
});

await test('工作区滚动与宽度稳定：无无限滚动/宽度抽搐/移动端溢出（V2.7.1）', async () => {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]){
    const { page } = await openPage({ vp });
    await page.evaluate(() => { const c = COURSE_MAP['ai-cs-a']; createListFromKeys(c.qs.slice(0, 600).map(q => q.key), '滚动稳定', { source: 'manual', switchTo: false }); save(true); render(); openEditor(S.lists[S.lists.length - 1].id); });
    await page.waitForTimeout(650);
    const base = await page.evaluate(() => { const i = document.querySelector('.list-workspace-inner'), v = document.getElementById('wsVList'); return { innerW: Math.round(i.getBoundingClientRect().width), vW: Math.round(v.getBoundingClientRect().width), docW: document.documentElement.scrollWidth, winW: innerWidth, rows: document.querySelectorAll('.ws-row').length }; });
    check(base.rows <= 24, `${vp.width}px 初始只渲染可见窗口`, base.rows);
    check(base.docW <= base.winW, `${vp.width}px 初始无横向溢出`, base);
    await page.evaluate(() => { window.__wsLog = []; const v = document.getElementById('wsVList'); v.addEventListener('scroll', () => window.__wsLog.push({ st: Math.round(v.scrollTop), w: Math.round(document.querySelector('.list-workspace-inner').getBoundingClientRect().width) }), { passive: true }); });
    const box = await page.locator('#wsVList').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let k = 0; k < 24; k++){ await page.mouse.wheel(0, 500); await page.waitForTimeout(45); }
    await page.waitForTimeout(500);
    const mid = await page.evaluate(() => { const i = document.querySelector('.list-workspace-inner'), v = document.getElementById('wsVList'); return { innerW: Math.round(i.getBoundingClientRect().width), docW: document.documentElement.scrollWidth, winW: innerWidth, widths: [...new Set(window.__wsLog.map(x => x.w))], st: Math.round(v.scrollTop), n: window.__wsLog.length, rows: document.querySelectorAll('.ws-row').length }; });
    eq(mid.widths, [base.innerW], `${vp.width}px 滚动全程工作区宽度稳定`);
    check(mid.docW <= mid.winW, `${vp.width}px 滚动中无横向溢出`, mid);
    check(mid.rows <= 24, `${vp.width}px 滚动中行数受控`, mid.rows);
    check(mid.n >= 5 && mid.st > 1000, `${vp.width}px 已实际滚动`, mid);
    await page.evaluate(() => { const v = document.getElementById('wsVList'); v.scrollTop = v.scrollHeight; });
    await page.waitForTimeout(900);
    const end = await page.evaluate(() => { const v = document.getElementById('wsVList'), i = document.querySelector('.list-workspace-inner'); return { st: Math.round(v.scrollTop), max: v.scrollHeight - v.clientHeight, rows: document.querySelectorAll('.ws-row').length, last: [...document.querySelectorAll('.ws-row-index')].pop()?.innerText, innerW: Math.round(i.getBoundingClientRect().width), docW: document.documentElement.scrollWidth, winW: innerWidth }; });
    check(end.st >= end.max - 24, `${vp.width}px 滚动可到达底部（有界）`, end);
    eq([end.rows <= 24, end.last, end.innerW], [true, '600', base.innerW], `${vp.width}px 到底只渲染末页且宽度不变`);
    await page.evaluate(() => { window.__wsLog = []; });
    await page.waitForTimeout(800);
    eq(await page.evaluate(() => window.__wsLog.length), 0, `${vp.width}px 到底静置后无持续滚动`);
    if (!(await page.evaluate(() => state.ws.filterOpen))) await page.locator('[data-act="ws-filter-toggle"]').click();
    await page.waitForTimeout(450);
    const flt = await page.evaluate(() => { const i = document.querySelector('.list-workspace-inner'), g = document.querySelector('.ws-filter-grid'); return { innerW: Math.round(i.getBoundingClientRect().width), gridW: Math.round(g.getBoundingClientRect().width), docW: document.documentElement.scrollWidth, winW: innerWidth }; });
    eq(flt.innerW, base.innerW, `${vp.width}px 展开筛选后工作区宽度不变`);
    check(flt.docW <= flt.winW && flt.gridW <= flt.innerW, `${vp.width}px 筛选面板不超出视口`, flt);
    await page.close();
  }
});

await browser.close();
console.log('\n====================');
console.log(`V2.7.1 专项测试: ${passed} 通过 / ${failed} 失败（断言 ${totalChecks} 条）· 用例失败 ${failedTests}`);
for (const r of results) console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}（${r.checks} 条）${r.ok ? '' : ' → ' + r.error}`);
if (failed || failedTests){ for (const f of failures) console.log('  FAIL: ' + f); process.exit(1); }
process.exit(0);
