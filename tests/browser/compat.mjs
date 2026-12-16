import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HTML = fileURLToPath(new URL('../../dist/期末大绩霸V1.3.1.html', import.meta.url));
const V112 = fileURLToPath(new URL('../fixtures/legacy/v1.1.2.html', import.meta.url));
const V110 = fileURLToPath(new URL('../fixtures/legacy/v1.0.html', import.meta.url));
const RUN = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = fileURLToPath(new URL(`../artifacts/${RUN}/`, import.meta.url));
mkdirSync(OUT, { recursive: true });

const html = readFileSync(HTML, 'utf8');
const data = JSON.parse(html.match(/<script id="DATA"[^>]*>([\s\S]*?)<\/script>/)[1]);
const byCourse = id => data.courses.find(c => c.id === id).questions.map(q => q.key);
const QMB = byCourse('qmb');
const AI = byCourse('ai-cs-a');
const XG = byCourse('xigai');

function rec(offset = 0) {
  return { a: 2, r: 1, w: 1, s: 1, t: Date.now() - offset, last: 'ok' };
}
function store(over = {}) {
  return {
    v: 2, app: 'V1.1.2', bank: '多学科', created: Date.now(), updated: Date.now(),
    course: 'qmb', q: {}, wrong: {}, fav: {}, pos: {}, exam: [], daily: {}, st: {},
    set: { theme: 'light', shuffleOpts: false, autoNext: false, autoDelay: 0, sound: false, bigFont: false, welcomed: true, mixWeights: {} },
    ...over,
  };
}
function summarize(s) {
  return {
    v: s.v, app: s.app, course: s.course,
    q: s.q ? Object.keys(s.q).length : -1,
    wrong: s.wrong ? Object.keys(s.wrong).length : -1,
    fav: s.fav ? Object.keys(s.fav).length : -1,
    exam: Array.isArray(s.exam) ? s.exam.length : -1,
    history: Array.isArray(s.history) ? s.history.length : -1,
    notes: s.notes ? Object.keys(s.notes).length : -1,
    recite: s.recite ? Object.keys(s.recite).length : -1,
    hasXg: !!(s.q && XG.some(k => s.q[k])),
  };
}

let passed = 0, failed = 0;
const results = [];
function check(cond, msg, detail) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.log('  ✗ ' + msg + (detail ? ' — ' + JSON.stringify(detail) : '')); }
  results.push({ ok: !!cond, msg, detail });
}
async function newPage(seed, backup) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (seed || backup) {
    await context.addInitScript(({ seed, backup }) => {
      if (seed && !localStorage.getItem('qmb_bank_v2')) localStorage.setItem('qmb_bank_v2', JSON.stringify(seed));
      if (backup && !localStorage.getItem('qmb_backup_v1')) localStorage.setItem('qmb_backup_v1', JSON.stringify(backup));
    }, { seed, backup });
  }
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  return { context, page, errors };
}
async function goto(page, file) {
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
  await page.waitForTimeout(700);
}
async function readStore(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('qmb_bank_v2') || '{}'));
}

const browser = await launchBrowser();

const baseQ = { [QMB[0]]: rec(10), [AI[0]]: rec(20) };
const baseWrong = { [QMB[1]]: { n: 2, s: 1 } };
const baseFav = { [AI[1]]: Date.now() };

/* 1. V1.3.1 读取 V1.1.2 存档 */
{
  const { context, page, errors } = await newPage(store({ q: baseQ, wrong: baseWrong, fav: baseFav }));
  await goto(page, HTML);
  const s = await readStore(page);
  const sum = summarize(s);
  console.log('\n## V1.3.1 ← V1.1.2');
  check(sum.v === 2, '格式升级为 v2', sum);
  check(sum.app === 'V1.3.1', 'App 标记更新', sum);
  check(sum.q === 2 && sum.wrong === 1 && sum.fav === 1, '进度/错题/收藏保留', sum);
  check(sum.history === 0 && sum.notes === 0 && sum.recite === 0, '新增字段补空默认', sum);
  check(errors.length === 0, '无页面错误', errors);
  await context.close();
}

/* 2. V1.3.1 读取 V1.0 存档 */
{
  const old = store({ app: 'V1.0', bank: '单课程', q: baseQ, wrong: baseWrong, fav: baseFav });
  old.set = { theme: 'dark', shuffleOpts: false, autoNext: false };
  const { context, page, errors } = await newPage(old);
  await goto(page, HTML);
  const s = await readStore(page);
  const sum = summarize(s);
  console.log('\n## V1.3.1 ← V1.0');
  check(sum.v === 2, '格式升级为 v2', sum);
  check(sum.app === 'V1.3.1', 'App 标记更新', sum);
  check(sum.q === 2 && sum.wrong === 1 && sum.fav === 1, '进度/错题/收藏保留', sum);
  check(errors.length === 0, '无页面错误', errors);
  await context.close();
}

/* 3. V1.3.1 读取 v1 模考会话 */
{
  const key = QMB[0];
  const d = {
    v: 1, at: Date.now(), course: 'qmb', i: 0, keys: [key],
    answers: {}, drafts: {}, fillDrafts: {}, correct: {}, picked: {}, pending: {}, pts: {},
    secOf: {}, sections: [], limit: 3600, t0all: Date.now(), started: Date.now(),
    revealMode: 'immediate'
  };
  const { context, page, errors } = await newPage(store({ q: baseQ }), null);
  await page.addInitScript(({ d }) => localStorage.setItem('qmb_exam_session_v1', JSON.stringify(d)), { d });
  await goto(page, HTML);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  const body = await page.locator('body').innerText();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('qmb_exam_session_v1') || '{}'));
  check(body.includes('有一场未完成的模拟考'), 'v1 模考会话可识别', body.slice(0, 80));
  check(saved.v === 2, 'v1 会话加载后升级为 v2', { v: saved.v });
  check(errors.length === 0, '无页面错误', errors);
  await context.close();
}

/* 4. V1.1.2 打开 V1.3.1 存档，再回 V1.3.1 备份恢复 */
{
  const seed = store({ q: { ...baseQ, [XG[0]]: rec(30) }, wrong: baseWrong, fav: baseFav, notes: { [QMB[0]]: '重点' }, recite: { [QMB[0]]: { due: Date.now() + 86400000, mastery: 2, n: 1 } }, history: [{ at: Date.now(), id: QMB[0], ok: true, mode: 'seq', answer: { text: 'A' } }] });
  const { context, page, errors } = await newPage(seed);
  await goto(page, HTML);
  const before = summarize(await readStore(page));
  await goto(page, V112);
  const oldSum = summarize(await readStore(page));
  await goto(page, HTML);
  const after = summarize(await readStore(page));
  console.log('\n## V1.3.1 → V1.1.2 → V1.3.1');
  check(before.hasXg, '新存档含习概记录', before);
  check(oldSum.hasXg, 'V1.1.2 保留不认识的习概题号', oldSum);
  check(after.hasXg, '回 V1.3.1 后习概记录仍在', after);
  check(oldSum.notes >= 1 && oldSum.recite >= 1 && oldSum.history >= 1 && after.notes >= 1 && after.recite >= 1 && after.history >= 1, '笔记/闪记/日志跨旧版保留', { oldSum, after });
  check(errors.length === 0, '无页面错误', errors);
  await context.close();
}

/* 5. V1.0 打开 V1.3.1 存档，再回 V1.3.1 备份恢复 */
{
  const seed = store({ q: { ...baseQ, [XG[0]]: rec(30) }, wrong: baseWrong, fav: baseFav, notes: { [QMB[0]]: '重点' }, recite: { [QMB[0]]: { due: Date.now() + 86400000, mastery: 2, n: 1 } }, history: [{ at: Date.now(), id: QMB[0], ok: true, mode: 'seq', answer: { text: 'A' } }] });
  const { context, page, errors } = await newPage(seed);
  await goto(page, HTML);
  await goto(page, V110);
  const oldSum = summarize(await readStore(page));
  await goto(page, HTML);
  const after = summarize(await readStore(page));
  console.log('\n## V1.3.1 → V1.0 → V1.3.1');
  check(oldSum.hasXg, 'V1.0 保留不认识的习概题号', oldSum);
  check(after.hasXg, '回 V1.3.1 后习概记录仍在', after);
  check(oldSum.notes >= 1 && oldSum.recite >= 1 && oldSum.history >= 1 && after.notes >= 1 && after.recite >= 1 && after.history >= 1, '笔记/闪记/日志跨旧版保留', { oldSum, after });
  check(errors.length === 0, '无页面错误', errors);
  await context.close();
}

await browser.close();
const report = { run: RUN, passed, failed, results };
writeFileSync(join(OUT, 'compat-report.json'), JSON.stringify(report, null, 2));
console.log(`\n兼容性测试: ${passed} 通过 / ${failed} 失败`);
console.log('产物: ' + OUT);
process.exit(failed ? 1 : 0);
