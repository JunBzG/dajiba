/* 冒烟测试 v2：多课程 + 新题型的核心逻辑
   用法：node tools/smoke2.mjs [app.html]
   在 Node 的最小 DOM 桩里真实执行 App 代码，检查数据、组卷、判分、存档迁移、渲染与交互。 */
import fs from 'node:fs';
import vm from 'node:vm';

const file = process.argv[2] || 'dist/期末大绩霸V1.3.1.html';
const html = fs.readFileSync(file, 'utf8');

const dataRaw = html.match(/<script id="DATA"[^>]*>([\s\S]*?)<\/script>/)[1];
const appStart = html.lastIndexOf('<script>') + '<script>'.length;
const appCode = html.slice(appStart).replace(/<\/script>[\s\S]*$/, '');
const DATA = JSON.parse(dataRaw);

/* ---------- 最小 DOM 桩 ---------- */
const docListeners = {};
let lastHtml = '';
function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    textContent: '', innerHTML: '', value: '', files: [],
    style: new Proxy({}, { get: (t, k) => (k === 'setProperty' ? () => {} : ''), set: () => true }),
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    _attrs: {},
    getAttribute(k) { return this._attrs[k] === undefined ? null : this._attrs[k]; },
    setAttribute(k, v) { this._attrs[k] = v; },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {},
    click() {}, select() {}, focus() {},
    closest() { return null; },
    querySelector() { return makeEl('div'); },
    querySelectorAll() { return []; },
    get parentNode() { return null; },
  };
  return el;
}
function makeDataEl(attrs) {
  const el = makeEl('button');
  el._attrs = Object.assign({}, attrs);
  el.closest = function () { return this; };
  return el;
}
function probeClick(attrs) {
  const e = { target: makeDataEl(attrs), preventDefault() {}, key: '' };
  (docListeners.click || []).forEach(fn => fn(e));
}

const els = {};
const appEl = makeEl('main');
Object.defineProperty(appEl, 'innerHTML', { get: () => lastHtml, set: v => { lastHtml = String(v); } });
els['#app'] = appEl;
['#ttl', '#topline i', '#btnHome', '#btnStar', '#btnSheet', '#btnCourse', '#expCode', '#impCode', '#impMode']
  .forEach(k => { els[k] = makeEl(k === '#topline i' ? 'i' : 'div'); });

const dataEl = makeEl('script');
dataEl.textContent = dataRaw;

const document = {
  documentElement: makeEl('html'),
  body: Object.assign(makeEl('body'), { style: { fontSize: '' } }),
  hidden: false,
  addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); },
  removeEventListener() {},
  createElement: makeEl,
  getElementById(id) { return id === 'DATA' ? dataEl : makeEl('div'); },
  querySelector(sel) { return els[sel] || makeEl('div'); },
  querySelectorAll() { return []; },
  execCommand() { return true; },
};
const store = new Map();
const localStorage = {
  getItem: k => (store.has(String(k)) ? store.get(String(k)) : null),
  setItem: (k, v) => store.set(String(k), String(v)),
  removeItem: k => store.delete(String(k)),
};
const sandbox = {
  document, localStorage, console,
  navigator: {},
  setTimeout, clearTimeout, setInterval, clearInterval,
  TextEncoder, TextDecoder, btoa, atob, JSON, Math, Date, Object, Array, String, Number, RegExp, Error, Promise, Proxy,
  addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  scrollTo() {}, confirm: () => true, alert() {},
  __probeClick: probeClick,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);

vm.runInContext(appCode + `
;globalThis.__T = {
  DATA, COURSES, ALLQ, BY_KEY, getS: () => S, loadStore, migrateStore, migrateV1,
  makeSession, dirStats, overall, allOverall, gradeMulti, gradeFill, isCorrect, scoreOf,
  prepareOptions, exportCode, importText, parseSavePayload, parseSavePayloadRaw: parseSavePayload,
  rich, wrongKeys, favKeys, recordAnswer, flushSave: () => save(true), resetAll,
  go, render, renderRun, chrome, setCourse, curCourse, state, blankOk, normFill,
  finishExam, openSheet, stopTimers, doAnswer, TYPE_LABEL, crc32, b64: toB64,
  remapLetters, answerLabel, answerTextOf,
  getView: () => view, getCourses: () => COURSES, getAllQ: () => ALLQ, getBY: () => BY_KEY,
  validateBankPackage, importBankPackage, removeBankPackage, sampleBankPackage, bankPackageOf, buildCatalog,
  doBankImport, openBankImport,
  mixQuotas, mixWeight, setMixWeight, pickMix
};`, ctx, { filename: 'app.js' });
const T = sandbox.__T;
const run = code => vm.runInContext(code, ctx);

/* ---------- 断言 ---------- */
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  -> ' + extra : '')); }
};
const section = t => console.log('\n' + t);

/* ---------- 1. 数据 ---------- */
section('1) 课程与题库结构');
ok('首次启动进入欢迎页', T.getView() === 'welcome', T.getView());
ok('读到 3 门课程', T.COURSES.length === 3, T.COURSES.map(c => c.id).join(','));
ok('课程 id 唯一', new Set(T.COURSES.map(c => c.id)).size === T.COURSES.length);
ok('每门课都有题目', T.COURSES.every(c => c.qs.length > 0));
const allKeys = T.ALLQ.map(q => q.key);
ok('全局 key 唯一', new Set(allKeys).size === allKeys.length, `${new Set(allKeys).size}/${allKeys.length}`);
ok('启明杯 369 题', T.COURSES.find(c => c.id === 'qmb').qs.length === 369);
const xg = T.COURSES.find(c => c.id === 'xigai');
ok('习概 185 题（简答/材料/论述 + 金句填空）', xg && xg.qs.length === 185 && xg.qs.every(q => q.type === 'short' || q.type === 'fill'), xg && xg.qs.length);
const typeCounts = {};
T.ALLQ.forEach(q => { typeCounts[q.type] = (typeCounts[q.type] || 0) + 1; });
ok('全库每种题型至少 20 题', Object.values(typeCounts).every(n => n >= 20), JSON.stringify(typeCounts));
const materials = xg.qs.filter(q => q.kind === 'material');
ok('习概材料题 20 题', materials.length === 20, materials.length);
ok('材料题有 3 段材料和出处', materials.every(q => (q.material.match(/材料[一二三]/g) || []).length >= 3 && (q.material.match(/来源：/g) || []).length >= 3 && !q.material.includes('某')), materials.filter(q => (q.material.match(/来源：/g) || []).length < 3 || q.material.includes('某')).map(q => q.id).join(','));
ok('材料题有第二小问', materials.every(q => Array.isArray(q.subquestions) && q.subquestions.length >= 1));
ok('2025 B 卷真题 5 道', xg.qs.filter(q => (q.source.ref || '').includes('2025-2026')).length === 5, xg.qs.filter(q => (q.source.ref || '').includes('2025-2026')).length);
ok('2025 B 卷含 4 简答 + 1 论述', xg.qs.filter(q => (q.source.ref || '').includes('2025-2026') && q.kind === 'short').length === 4 && xg.qs.filter(q => (q.source.ref || '').includes('2025-2026') && q.kind === 'essay').length === 1);
ok('材料题第二小问均有对应得分点', materials.every(q => q.subquestions.length >= 1 && q.points.length >= 6));
ok('习概 13 个讲目录', xg && xg.dirs.length === 13, xg && xg.dirs.map(d => d.k).join(','));
ok('习概模考 60 分', xg && xg.exam.blueprint.reduce((a, b) => a + b.n * b.pts, 0) === 60);
const aiC = T.COURSES.find(c => c.id === 'ai-cs-a');
ok('人工智能课 9 个章节都有题', aiC.dirs.every(d => aiC.qs.some(q => q.dir === d.k)),
  aiC.dirs.map(d => d.k + ':' + aiC.qs.filter(q => q.dir === d.k).length).join(' '));
ok('人工智能课含 选择/判断/填空/计算/综合 多种题型',
  ['single', 'judge', 'fill', 'calc'].every(t => aiC.qs.some(q => q.type === t)),
  [...new Set(aiC.qs.map(q => q.type))].join(','));
ok('每题的 dir 都能映射到课程方向', T.ALLQ.every(q => !!q.dir && !!q.course));
ok('单选题都有 4~5 个选项且答案唯一', T.ALLQ.filter(q => q.type === 'single').every(q => q.options.length >= 4 && q.answer.length === 1));
ok('判断题答案为 T/F', T.ALLQ.filter(q => q.type === 'judge').every(q => q.answer[0] === 'T' || q.answer[0] === 'F'));

/* ---------- 2. 判分 ---------- */
section('2) 判分规则');
const mq = { type: 'multi', answer: ['A', 'B', 'C'], options: ['a', 'b', 'c', 'd'], key: 'x/1' };
ok('多选全对 = 1（满分比例）', Math.abs(T.gradeMulti(mq, ['A', 'B', 'C']).score - 1) < 1e-9);
ok('多选 (1对1错)/3 = 0', T.gradeMulti(mq, ['A', 'D']).score === 0);
ok('多选选错项扣分', T.gradeMulti(mq, ['A', 'D', 'E']).score < 0);
const fq = { type: 'fill', blanks: [{ accept: ['256', '2^8'] }, { accept: ['13'] }] };
ok('填空全对', T.isCorrect(fq, ['256', '13']));
ok('填空接受等价写法', T.isCorrect(fq, ['2^8', ' 13 ']));
ok('填空全角/大小写归一', T.isCorrect({ type: 'fill', blanks: [{ accept: ['ABC'] }] }, ['ａｂｃ']));
ok('填空数值等价（0.5 vs .50）', T.isCorrect({ type: 'fill', blanks: [{ accept: ['0.5'] }] }, ['.50']));
ok('填空漏答判错', !T.isCorrect(fq, ['256', '']));
ok('填空部分分 = 1/2', Math.abs(T.gradeFill(fq, ['256', '99']).score - 0.5) < 1e-9);
ok('判断判分', T.isCorrect({ type: 'judge', answer: ['T'] }, ['T']) && !T.isCorrect({ type: 'judge', answer: ['T'] }, ['F']));
ok('自评题判分', T.isCorrect({ type: 'calc' }, { self: true }) && !T.isCorrect({ type: 'calc' }, { self: false }));
ok('模考按分值计分（多选 3 分制）', T.scoreOf({ type: 'multi', answer: ['A', 'B'], options: ['a', 'b', 'c', 'd'] }, ['A', 'B'], 3) === 3);

/* ---------- 3. 组卷 ---------- */
section('3) 组卷');
run('S.course = "qmb"');
const seq = T.makeSession('seq', {});
ok('顺序刷题 20 题', seq.list.length === 20);
const rand = T.makeSession('rand', { count: 20 });
ok('随机刷题 20 题且不重复', rand.list.length === 20 && new Set(rand.list.map(q => q.key)).size === 20);
const mix = T.makeSession('mix', { count: 20 });
ok('混刷 20 题', mix.list.length === 20);
ok('混刷覆盖三门课程', new Set(mix.list.map(q => q.course)).size === 3, [...new Set(mix.list.map(q => q.course))].join(','));
const tyJ = T.makeSession('type', { count: 10, t: 'judge' });
ok('分题型：判断', tyJ.list.every(q => q.type === 'judge'));
const exQ = T.makeSession('exam', { minutes: 120 });
ok('启明杯模考 150 题', exQ.list.length === 150, exQ.list.length);
ok('启明杯模考限时 120 分钟', exQ.limit === 7200);
ok('启明杯模考含 90 道单选', exQ.list.filter(q => q.type === 'single').length === 90);
ok('启明杯模考含 60 道不定项', exQ.list.filter(q => q.type === 'multi').length === 60);
ok('启明杯模考核算满分 180', exQ.sections.reduce((a, s) => a + (s.cap != null ? s.cap : s.pts), 0) === 180,
  exQ.sections.map(s => s.name + ':' + (s.cap != null ? s.cap : s.pts)).join(' '));
ok('启明杯第二部分上限 90', exQ.sections.some(s => s.cap === 90));
run('S.course = "ai-cs-a"');
const exA = T.makeSession('exam', { minutes: 60 });
const bp = aiC.exam.blueprint;
ok('人工智能模考按试卷结构组卷', bp.every(b => exA.list.filter(q => q.type === b.type).length === Math.min(b.n, aiC.qs.filter(q => q.type === b.type).length)),
  bp.map(b => b.type + ':' + exA.list.filter(q => q.type === b.type).length).join(' '));
ok('人工智能模考包含计算题', exA.list.some(q => q.type === 'calc'));
ok('人工智能模考包含综合题', exA.list.some(q => q.type === 'short'));
ok('人工智能模考总分为 100', exA.list.reduce((a, q) => a + (exA.pts[q.key] || 0), 0) === 100,
  exA.list.reduce((a, q) => a + (exA.pts[q.key] || 0), 0));
ok('人工智能模考 44 题', exA.list.length === 44, exA.list.length);
const daily = T.makeSession('daily', {});
ok('每日一练按当前课程出题', daily.list.every(q => q.course === 'ai-cs-a') && daily.list.length > 0, daily.list.length);

/* ---------- 4. 选项乱序 ---------- */
section('4) 选项乱序映射');
let shrink = null;
for (const q of T.ALLQ.filter(x => x.type === 'single' || x.type === 'multi')) {
  const o = T.prepareOptions(q, true), n = q.options.length;
  if ([...o.order].sort((a, b) => a - b).join() !== [...Array(n).keys()].join()) { shrink = q.key; break; }
  for (let k = 0; k < n; k++) {
    if (o.order[o.posOf(k)] !== k || 'ABCDE'[o.posOf(k)] !== o.letterOf[k]) { shrink = q.key + '@' + k; break; }
  }
  if (shrink) break;
}
ok('乱序是排列且双映射互逆', !shrink, shrink);

/* ---------- 5. 富文本 ---------- */
section('5) 富文本');
ok('加粗', T.rich('**x**').includes('class="bold"'));
ok('防 XSS', !T.rich('<img src=x>').includes('<img'));
ok('公式', T.rich('$a^2$').includes('class="formula"'));

/* ---------- 6. 存档迁移 ---------- */
section('6) 存档（v1 → v2 迁移）');
const v1 = {
  v: 1, app: '1.2', bank: '378题', created: 1, updated: 2,
  q: { 'dq-001': { a: 4, r: 3, w: 1, s: 0, t: 1, last: 'bad' } },
  wrong: { 'dq-001': { n: 1, s: 0 } }, fav: {},
  pos: { ALL: 12, js: 5 },
  exam: [{ at: 1700000000000, count: 7, score: 5, full: 7, correct: 5, sec: 300, rows: [{ id: 'dq-001', picked: ['A'], ok: false, score: 0, full: 1 }], byDir: [] }],
  daily: { last: '2026-10-11', streak: 3, best: 3, done: 2 },
  st: { done: 8, right: 5, sec: 600 },
  set: { theme: 'dark' }
};
store.clear();
store.set('qmb_bank_v1', JSON.stringify(v1));
T.loadStore();
const S1 = T.getS();
ok('旧存档被识别并升到 v2', S1.v === 2);
ok('题目记录加上课程前缀', S1.q['qmb/dq-001'] && S1.q['qmb/dq-001'].a === 4);
ok('顺序位置迁移', S1.pos['qmb/ALL'] === 12 && S1.pos['qmb/js'] === 5);
ok('模考记录补上课程', S1.exam.length === 1 && S1.exam[0].course === 'qmb' && S1.exam[0].rows[0].id === 'qmb/dq-001');
ok('每日一练迁移到 qmb 下', S1.daily.qmb.streak === 3);
ok('统计迁移到 qmb 下', S1.st.qmb.done === 8);
ok('设置保留', S1.set.theme === 'dark');
ok('默认课程为启明杯', S1.course === 'qmb');

/* ---------- 7. 导出 / 导入 ---------- */
section('7) 存档导出导入');
const code = T.exportCode();
ok('存档码为 QMB2 格式', /^QMB2-[0-9a-f]{8}-/.test(code), code.slice(0, 20));
const snap = JSON.parse(JSON.stringify(T.getS()));
run('S.q = {}; S.wrong = {}; S.fav = {};');
T.importText(code, 'merge');
ok('导出再导入可还原', !!T.getS().q['qmb/dq-001']);
run('S.q = {}');
T.importText(code.slice(0, 30) + (code[30] === 'A' ? 'B' : 'A') + code.slice(31), 'merge');
ok('篡改的存档码被拒绝', Object.keys(T.getS().q).length === 0);
// 旧 QMB1 码
const payload = JSON.stringify({ v: 1, app: '1.2', bank: '378题', at: 1, data: v1 });
const code1 = 'QMB1-' + T.crc32(payload) + '-' + T.b64(payload);
T.importText(code1, 'merge');
ok('旧 QMB1 存档码可导入', !!T.getS().q['qmb/dq-001']);

/* ---------- 8. 设置课程 / 统计 ---------- */
section('8) 课程切换与统计');
T.setCourse('ai-cs-a');
ok('切换后当前课程正确', T.curCourse().id === 'ai-cs-a');
ok('切换不会丢进度', !!T.getS().q['qmb/dq-001']);
ok('切换持久化到存档', JSON.parse(store.get('qmb_bank_v2')).course === 'ai-cs-a');
ok('课程统计读取正确', T.overall('ai-cs-a').total === aiC.qs.length);
ok('全部课程统计合计', T.allOverall().total === T.ALLQ.length);

/* ---------- 9. 视图渲染 ---------- */
section('9) 视图渲染');
const tryRender = (name, fn) => {
  try { fn(); ok(name, true); } catch (e) { ok(name, false, e.message); }
};
for (const c of T.COURSES) {
  run(`S.course = ${JSON.stringify(c.id)}`);
  tryRender('首页 · ' + c.id, () => T.go('home'));
  tryRender('我的 · ' + c.id, () => T.go('me'));
  tryRender('错题本 · ' + c.id, () => T.go('wrong'));
  tryRender('模考设置 · ' + c.id, () => T.go('exam'));
  for (const m of ['seq', 'rand', 'mix', 'dir', 'type', 'wrong', 'fav', 'weak', 'exam', 'remember', 'overview', 'quick', 'daily']) {
    tryRender('模式页 ' + m + ' · ' + c.id, () => { T.state.pickMode = m; T.go('practice'); });
  }
}

/* ---------- 10. 各题型作答 ---------- */
section('10) 各题型渲染与作答');
function firstOf(type) { return T.ALLQ.find(q => q.type === type && q.course === 'ai-cs-a'); }
function openQ(q) {
  run(`sess = { mode:"single", list:[BY_KEY[${JSON.stringify(q.key)}]], i:0, answers:{}, picked:{}, correct:{}, pts:{}, started:Date.now(), t0:Date.now(), limit:0 }; opt = null; view = "run"; state.reveal = false; renderRun();`);
}
const qs = firstOf('single'), qm = firstOf('multi'), qj = firstOf('judge'), qf = firstOf('fill'), qc = firstOf('calc');
tryRender('单选渲染', () => { openQ(qs); if (!/data-opt=/.test(lastHtml)) throw new Error('无选项'); });
tryRender('多选渲染', () => { openQ(qm); if (!/data-opt=/.test(lastHtml)) throw new Error('无选项'); });
tryRender('判断渲染', () => { openQ(qj); if (!/data-judge="T"/.test(lastHtml)) throw new Error('无判断题按钮'); });
tryRender('填空渲染', () => { openQ(qf); if (!/fillin/.test(lastHtml)) throw new Error('无输入框'); });
ok('填空占位符只写“第 N 空”，不显示答案提示', /placeholder="第 1 空"/.test(lastHtml) && !/第 1 空（/.test(lastHtml), lastHtml.match(/placeholder="[^"]*"/g));
tryRender('计算题渲染', () => { openQ(qc); if (!/data-act="reveal"/.test(lastHtml)) throw new Error('无查看答案按钮'); });

const pickRight = q => q.type === 'multi' ? q.answer.slice() : [q.answer[0]];
openQ(qs);
probeClick({ 'data-opt': pickRight(qs)[0] });
ok('点击单选选项即判分', run(`sess.correct[sess.list[0].key] === true`));
openQ(qj);
probeClick({ 'data-judge': qj.answer[0] });
ok('点击判断题按钮即判分', run(`sess.correct[sess.list[0].key] === true`));
openQ(qm);
qm.answer.forEach(a => probeClick({ 'data-opt': a }));
ok('多选点击只暂存不判分', run(`sess.answers[sess.list[0].key] == null`));
probeClick({ 'data-act': 'submit' });
ok('多选提交后判对', run(`sess.correct[sess.list[0].key] === true`));
openQ(qf);
const fVals = JSON.stringify(qf.blanks.map(b => b.accept[0]));
run('doAnswer(' + fVals + ')');
ok('填空全对判对', run(`sess.correct[sess.list[0].key] === true`));
ok('填空解析显示每空结果', /第 1 空/.test(lastHtml));
openQ(qc);
run('doAnswer({ self: true })');
ok('计算题自评计入对错', run(`sess.correct[sess.list[0].key] === true`));

/* ---------- 11. 模考闭环 ---------- */
section('11) 模考评分');
run('S.course = "ai-cs-a"; S.exam = [];');
run(`sess = makeSession("exam", { minutes: 60 }); sess.t0all = Date.now(); view = "run"; renderRun();`);
run(`sess.list.forEach(q => { if (q.type === "fill") sess.answers[q.key] = q.blanks.map(b => b.accept[0]); else if (q.type === "calc" || q.type === "short") sess.answers[q.key] = { self: true, text: "自评通过" }; else sess.answers[q.key] = q.answer.slice(); sess.correct[q.key] = true; }); finishExam(true);`);
ok('满分 100 分', run('S.exam[0].score') === 100, run('S.exam[0].score + "/" + S.exam[0].full'));
ok('报告含各章节得分', run('S.exam[0].byDir.length') > 0);
ok('模考记录带课程标签', run('S.exam[0].course') === 'ai-cs-a');

run('S.course = "qmb"; S.exam = [];');
run(`sess = makeSession("exam", { minutes: 120 }); sess.t0all = Date.now(); view = "run"; renderRun();`);
run(`sess.list.forEach(q => { sess.answers[q.key] = q.answer.slice(); sess.correct[q.key] = true; }); finishExam(true);`);
ok('启明杯模考满分 180', run('S.exam[0].score') === 180, run('S.exam[0].score + "/" + S.exam[0].full'));
ok('启明杯第二部分封顶 90', run('S.exam[0].sections.find(x => x.cap === 90).got') === 90);
ok('n=1 多选选错最多扣 1 分', T.scoreOf({ type: 'multi', answer: ['A'], options: ['a', 'b'], explain: '' }, ['B'], 3) === -1);
ok('n=1 多选空答 0 分', T.scoreOf({ type: 'multi', answer: ['A'], options: ['a', 'b'], explain: '' }, [], 3) === 0);
run('S.course = "ai-cs-a"');

/* ---------- 12. 选项乱序与解析字母 ---------- */
section('12) 选项乱序与解析字母一致性');
run('S.set.shuffleOpts = true');
const mapped = T.remapLetters('A 错，B 对，C、D 无关', { order: [0, 1, 2, 3], letterOf: ['C', 'A', 'B', 'D'] });
ok('解析中的选项字母随乱序映射', mapped === 'C 错，A 对，B、D 无关', mapped);
ok('答案显示字母同步', T.answerLabel({ type: 'single', answer: ['A'], options: ['x', 'y'] }, { letterOf: ['B', 'A'] }) === 'B');
run('S.set.shuffleOpts = false');
ok('关闭乱序时解析字母不变', T.remapLetters('A 错', { order: [0], letterOf: ['B'] }) === 'A 错');
ok('关闭乱序时答案字母不变', T.answerLabel({ type: 'single', answer: ['A'], options: ['x', 'y'] }, { letterOf: ['B', 'A'] }) === 'A');

/* ---------- 13. V0.2：欢迎页 / 题库导入 / 存档兼容 ---------- */
section('13) V0.2 欢迎页 / 题库导入 / 存档兼容');
ok('新存档默认未看过欢迎页', run('blankStore().set.welcomed') === false);

const sample = T.sampleBankPackage();
const v0 = T.validateBankPackage(sample);
ok('示例题库通过校验', v0.ok, (v0.errors || []).join('; '));
const exampleFile = JSON.parse(fs.readFileSync('examples/示例题库.json', 'utf8'));
ok('examples/示例题库.json 通过校验', T.validateBankPackage(exampleFile).ok);
ok('示例文件覆盖全部六种题型', new Set(exampleFile.questions.map(q => q.type)).size === 6, [...new Set(exampleFile.questions.map(q => q.type))].join(','));
ok('示例文件与 App 内示例题号一致', exampleFile.questions.map(q => q.id).join() === sample.questions.map(q => q.id).join());
ok('校验统计正确（六种题型各一道）', v0.stats.count === 6 && ['single','multi','judge','fill','calc','short'].every(t => v0.stats.byType[t] === 1), JSON.stringify(v0.stats.byType));

const badAnswer = JSON.parse(JSON.stringify(sample)); badAnswer.questions[0].answer = ['E'];
ok('答案越界被拒绝', !T.validateBankPackage(badAnswer).ok);
const badId = JSON.parse(JSON.stringify(sample)); badId.questions[1].id = badId.questions[0].id;
ok('题目 id 重复被拒绝', !T.validateBankPackage(badId).ok);
const badUrl = JSON.parse(JSON.stringify(sample)); badUrl.questions[0].source.url = 'javascript:alert(1)';
ok('javascript: 链接被拒绝', !T.validateBankPackage(badUrl).ok);
const badFill = JSON.parse(JSON.stringify(sample)); badFill.questions.find(q => q.type === 'fill').blanks = [{ accept: ['2'] }];
ok('填空空位数与 blanks 不一致被拒绝', !T.validateBankPackage(badFill).ok);
const badType = JSON.parse(JSON.stringify(sample)); badType.questions[0].type = 'essay';
ok('非法题型被拒绝', !T.validateBankPackage(badType).ok);

const beforeQ = T.getAllQ().length;
const imp = T.importBankPackage(sample);
ok('导入题库包成功', imp.ok && imp.imported && imp.stats.count === 6, (imp.errors || []).join(';'));
ok('导入后课程与题量增加', T.getCourses().length === 4 && T.getAllQ().length === beforeQ + 6);
ok('题库包写入独立存储键', !!JSON.parse(store.get('qmb_banks_v1')).packages.length);
ok('导入的课程能切换并渲染', (() => { T.setCourse('demo-course'); T.go('home'); return T.curCourse().id === 'demo-course'; })());
ok('导入的课程能组卷', T.makeSession('seq', {}).list.length === 6);
run('S.set.welcomed = true');

// 移除题库：课程消失，但进度记录保留（重新导入可恢复）
const demoQ = T.getBY()['demo-course/d1-001'];
T.recordAnswer(demoQ, true, 1);
ok('移除题库成功', T.removeBankPackage('demo-course') && T.getCourses().length === 3);
T.loadStore();
ok('移除题库后进度记录仍保留', !!T.getS().q['demo-course/d1-001']);
const again = T.importBankPackage(sample);
ok('重新导入同 id 题库后进度恢复', again.ok && !!T.getS().q['demo-course/d1-001']);
T.removeBankPackage('demo-course');

// v2 老存档（V0.1）没有 welcomed 字段：不弹欢迎页
const v2old = { v: 2, app: 'V0.1', bank: '多学科', created: 1, updated: 2, course: 'qmb',
  q: {}, wrong: {}, fav: {}, pos: {}, exam: [], daily: {}, st: {}, set: { theme: 'auto' } };
const mig = T.migrateStore(v2old);
ok('V0.1 的 v2 存档升级后不弹欢迎页', mig.set.welcomed === true);
ok('迁移后仍为 v2 格式', mig.v === 2);

tryRender('欢迎页能渲染', () => T.go('welcome'));
tryRender('题库格式页能渲染', () => T.go('bankdoc'));
tryRender('导入题库弹层能渲染', () => probeClick({ 'data-act': 'importbank' }));

// 走一遍“弹层 → 校验 → 导入”的真实入口
els['#bankCode'] = makeEl('textarea');
els['#bankCode'].value = JSON.stringify(sample);
try {
  T.doBankImport();
  ok('导入弹层路径也能完成导入', T.getCourses().length === 4 && T.curCourse().id === 'demo-course');
} catch (e) {
  ok('导入弹层路径也能完成导入', false, e.message);
}
if (T.getCourses().length === 4) T.removeBankPackage('demo-course');

/* ---------- 14. V1.1 混刷：选课与权重 ---------- */
section('14) V1.1 混刷：选课与权重');
run('S.set.mixWeights = {}');
ok('默认每门课权重为 5', T.mixWeight('qmb') === 5 && T.mixWeight('ai-cs-a') === 5 && T.mixWeight('xigai') === 5);
const q20 = T.mixQuotas(20);
ok('默认按权重均分题量', q20.length === 3 && q20.every(p => p.want >= 6), q20.map(p => p.course.id + ':' + p.want).join(' '));
ok('默认配额合计等于题量', q20.reduce((a, p) => a + p.want, 0) === 20);

run('S.set.mixWeights = { qmb: 10, "ai-cs-a": 0, xigai: 0 }');
const qOnly = T.mixQuotas(20);
ok('权重 0 的课程被排除', qOnly.length === 1 && qOnly[0].course.id === 'qmb', qOnly.map(p => p.course.id).join(','));

run('S.set.mixWeights = { qmb: 3, "ai-cs-a": 1, xigai: 0 }');
const q31 = T.mixQuotas(20);
const w31 = Object.fromEntries(q31.map(p => [p.course.id, p.want]));
ok('3:1 权重按比例分题量', Math.abs((w31.qmb || 0) - 15) <= 1 && Math.abs((w31['ai-cs-a'] || 0) - 5) <= 1, JSON.stringify(w31));
ok('比例分配后总数不变', q31.reduce((a, p) => a + p.want, 0) === 20, q31.reduce((a, p) => a + p.want, 0));

run('S.set.mixWeights = { qmb: 0, "ai-cs-a": 0, xigai: 0 }');
ok('全部权重为 0 时没有可抽课程', T.mixQuotas(20).length === 0);

run('S.set.mixWeights = {}');
const mixS = T.makeSession('mix', { count: 20 });
ok('混刷会话 20 题且覆盖三门课', mixS.list.length === 20 && new Set(mixS.list.map(q => q.course)).size === 3);

run('S.set.mixWeights = { qmb: 10, "ai-cs-a": 1, xigai: 0 }');
const mixQ = T.makeSession('mix', { count: 30 });
const byC = {};
mixQ.list.forEach(q => { byC[q.course] = (byC[q.course] || 0) + 1; });
ok('混刷会话按权重倾斜', (byC.qmb || 0) > (byC['ai-cs-a'] || 0), JSON.stringify(byC));

T.state.pickMode = 'mix';
T.go('practice');
ok('混刷配置页有选课开关与权重步进器', /data-mixtoggle=/.test(lastHtml) && /data-numkey="mix:/.test(lastHtml));

run('S.set.mixWeights = {}');
probeClick({ 'data-mixtoggle': 'ai-cs-a' });
ok('关闭课程开关后权重为 0', T.mixWeight('ai-cs-a') === 0);
probeClick({ 'data-mixtoggle': 'ai-cs-a' });
ok('再次打开开关恢复权重 5', T.mixWeight('ai-cs-a') === 5);
probeClick({ 'data-mixpreset': 'size' });
const bigger = T.getCourses().reduce((a, b) => (a.qs.length >= b.qs.length ? a : b));
const smaller = T.getCourses().reduce((a, b) => (a.qs.length <= b.qs.length ? a : b));
ok('“按题量”预设让题多的课程权重更大', T.mixWeight(bigger.id) >= T.mixWeight(smaller.id),
  bigger.id + '=' + T.mixWeight(bigger.id) + ' ' + smaller.id + '=' + T.mixWeight(smaller.id));

run('S.set.mixWeights = {}');

/* ---------- 15. V1.1.1 存档防丢 ---------- */
section('15) V1.1.1 存档防丢');
const oldExam = { at: 1, course: 'qmb', count: 35, score: 30, full: 35, correct: 30, sec: 600, rows: [] };
const oldM = T.migrateStore({ v: 2, course: 'qmb', created: 1, updated: 2, q: {}, wrong: {}, fav: {}, pos: {}, exam: [oldExam], daily: {}, st: {}, set: { welcomed: true } });
ok('旧版 35 题模考记录保留', oldM.exam.length === 1 && oldM.exam[0].score === 30 && !oldM.exam[0].sections);
const migKeep = T.migrateStore({
  v: 2, course: 'qmb', created: 1, updated: 2,
  q: { 'qmb/dq-001': { a: 1, r: 1, w: 0, s: 1, t: 1, last: 'ok' }, 'c1-999': { a: 2, r: 1, w: 1, s: 0, t: 2, last: 'bad' } },
  wrong: { 'c1-999': { n: 1, s: 0 } }, fav: {}, pos: {}, exam: [], daily: {}, st: {},
  set: { theme: 'auto' }
});
ok('未知题号不再被自动删除', !!migKeep.q['c1-999'] && !!migKeep.wrong['c1-999']);
const sm = T.getS();
sm.course = 'qmb';
const qmbKeys = Object.keys(T.BY_KEY).filter(k => k.indexOf('qmb/') === 0).slice(0, 6);
sm.wrong = {};
qmbKeys.forEach((k, i) => { sm.wrong[k] = { n: 2, s: 0 }; });
sm.spacing = {};
sm.lastPracticeFirst = null;
sm.lastPracticeAt = 0;
const wrong1 = T.makeSession('wrong', { count: 3 });
const firstWrong = wrong1.list[0] && wrong1.list[0].key;
const wrong2 = T.makeSession('wrong', { count: 3 });
T.recordAnswer(T.BY_KEY[firstWrong], false, 0, 'wrong');
ok('连续两组错题首题不同', !!firstWrong && wrong2.list[0].key !== firstWrong, { firstWrong, second: wrong2.list[0] && wrong2.list[0].key });
ok('错题记录写入间隔字段', !!sm.spacing[firstWrong] && sm.spacing[firstWrong].due > Date.now());


store.clear();
const baseRec = { a: 1, r: 1, w: 0, s: 1, t: 1, last: 'ok' };
const lostRec = { a: 2, r: 1, w: 1, s: 0, t: 2, last: 'bad' };
store.set('qmb_bank_v2', JSON.stringify({
  v: 2, course: 'qmb', created: 1, updated: 2,
  q: { 'qmb/dq-001': baseRec }, wrong: {}, fav: {}, pos: {}, exam: [], daily: {}, st: {},
  set: { theme: 'auto' }
}));
store.set('qmb_backup_v1', JSON.stringify({
  q: { 'qmb/dq-001': baseRec, 'c1-019': lostRec },
  wrong: { 'c1-019': { n: 1, s: 0 } }, fav: {}
}));
T.loadStore();
ok('备份能补回被旧版删掉的记录', !!T.getS().q['c1-019'] && !!T.getS().wrong['c1-019']);
ok('恢复后立即写回主存档', !!JSON.parse(store.get('qmb_bank_v2')).q['c1-019']);
ok('主存档已有记录不被备份覆盖', T.getS().q['qmb/dq-001'].a === 1);

T.flushSave();
ok('保存时同步写备份', !!JSON.parse(store.get('qmb_backup_v1')).q['c1-019']);

T.resetAll();
ok('清空进度时同时清掉备份', !store.has('qmb_backup_v1'));

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
