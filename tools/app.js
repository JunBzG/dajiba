/* ==================================================================
   多学科刷题 · 单文件版 v2
   ------------------------------------------------------------------
   代码结构（从上到下）：
     1. 常量与课程数据
     2. 工具函数：转义、富文本、随机数、日期
     3. 数据层：题库索引、选项乱序、进度存档（localStorage）
     4. 计分：单选 / 多选 / 判断 / 填空 / 计算综合
     5. 出题：各种模式的组卷逻辑（含多课程混刷）
     6. 视图：首页 / 配置 / 刷题 / 模考 / 报告 / 错题本 / 我的
     7. 事件：全局点击委托 + 键盘快捷键
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 常量与课程数据
   --------------------------------------------------------------- */
const DATA = JSON.parse(document.getElementById('DATA').textContent);
const BUILTIN = (DATA.courses || []).slice().sort((a, b) => (a.order || 99) - (b.order || 99));
const KNOWLEDGE = DATA.knowledge || {};

const TYPE_CHIP = {
  single: '', multi: 'purple', judge: 'warn',
  fill: 'ok', calc: 'bad', short: 'purple'
};
const DIR_OTHER = { k: '?', name: '其他', short: '其他', icon: '📄', color: '#64748b' };

/** 当前生效的课程目录 = 内置课程 + 用户导入的题库包（同 id 时导入的覆盖内置） */
let COURSES = [];
let COURSE_MAP = {};
let ALLQ = [];
let BY_KEY = {};
let DIRMAP = {};

const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;
function safeColor(v){ return SAFE_COLOR.test(String(v || '')) ? String(v) : '#2a5cf0'; }
function safeIcon(v){ return String(v || '📚').replace(/[<>&"']/g, '').slice(0, 4) || '📚'; }

function normalizeCourse(c, imported){
  c.dirs = Array.isArray(c.dirs) ? c.dirs : [];
  c.qs = Array.isArray(c.questions) ? c.questions : [];
  c.color = safeColor(c.color);
  c.icon = safeIcon(c.icon);
  c.dirMap = {};
  c.dirs.forEach(d => {
    d.color = safeColor(d.color);
    d.icon = safeIcon(d.icon);
    c.dirMap[d.k] = d;
  });
  c.qs.forEach(q => {
    q.course = c.id;
    q.key = c.id + '/' + q.id;
    q.dir = q.dir || String(q.id).slice(0, 2);
    if (!TYPE_LABEL[q.type]) q.type = 'single';
    if (!q.source) q.source = { type: 'original', ref: '', url: '' };
    q.isCode = /```|\$[^$\n]+\$/.test(q.stem || '');
  });
  c.idAliases = (c.idAliases && typeof c.idAliases === 'object') ? c.idAliases : {};
  c.imported = !!imported;
  return c;
}

/** 旧题号 → 保留题号的完整 key 映射（课程内别名；目标必须真实存在） */
function aliasKeyMap(){
  const map = {};
  COURSES.forEach(c => {
    const a = c.idAliases || {};
    Object.keys(a).forEach(oldId => {
      const newId = a[oldId];
      if (!oldId || !newId || oldId === newId) return;
      const ok = c.id + '/' + oldId;
      const nk = c.id + '/' + newId;
      if (BY_KEY[nk]) map[ok] = nk;
    });
  });
  return map;
}
function mergeQStats(a, b){
  if (!a) return b;
  if (!b) return a;
  const later = (Number(b.t) || 0) > (Number(a.t) || 0) ? b : a;
  return {
    a: (Number(a.a) || 0) + (Number(b.a) || 0),
    r: (Number(a.r) || 0) + (Number(b.r) || 0),
    w: (Number(a.w) || 0) + (Number(b.w) || 0),
    s: Number(later.s) || 0,
    t: Math.max(Number(a.t) || 0, Number(b.t) || 0),
    last: later.last || ''
  };
}
/** 把旧存档里的弃用题号迁移到保留题：统计合并、错题/收藏/历史/笔记/复习调度/模考报告行一并改写 */
function applyIdAliases(st){
  if (!st || typeof st !== 'object') return 0;
  const map = aliasKeyMap();
  if (!Object.keys(map).length) return 0;
  let changed = 0;
  const mapKey = k => map[k] || null;
  // S.q 统计
  if (st.q && typeof st.q === 'object'){
    Object.keys(st.q).forEach(k => {
      const nk = mapKey(k); if (!nk) return;
      st.q[nk] = mergeQStats(st.q[nk], st.q[k]);
      delete st.q[k]; changed++;
    });
  }
  // 错题
  if (st.wrong && typeof st.wrong === 'object'){
    Object.keys(st.wrong).forEach(k => {
      const nk = mapKey(k); if (!nk) return;
      const old = st.wrong[k], cur = st.wrong[nk];
      if (cur && old){ cur.n = Math.max(cur.n || 0, old.n || 0); cur.s = Math.min(cur.s || 0, old.s || 0); }
      else if (!cur) st.wrong[nk] = old;
      delete st.wrong[k]; changed++;
    });
  }
  // 收藏
  if (st.fav && typeof st.fav === 'object'){
    Object.keys(st.fav).forEach(k => {
      const nk = mapKey(k); if (!nk) return;
      if (!st.fav[nk] || (st.fav[k] || 0) < st.fav[nk]) st.fav[nk] = st.fav[k] || Date.now();
      delete st.fav[k]; changed++;
    });
  }
  // 背诵调度
  if (st.recite && typeof st.recite === 'object'){
    Object.keys(st.recite).forEach(k => {
      const nk = mapKey(k); if (!nk) return;
      const old = st.recite[k], cur = st.recite[nk];
      if (!cur || (old.n || 0) > (cur.n || 0) || ((old.n || 0) === (cur.n || 0) && (old.due || 0) > (cur.due || 0))) st.recite[nk] = old;
      delete st.recite[k]; changed++;
    });
  }
  // 间隔复习
  if (st.spacing && typeof st.spacing === 'object'){
    Object.keys(st.spacing).forEach(k => {
      const nk = mapKey(k); if (!nk) return;
      const old = st.spacing[k], cur = st.spacing[nk];
      if (!cur || (old.n || 0) > (cur.n || 0) || ((old.n || 0) === (cur.n || 0) && (old.last || 0) > (cur.last || 0))) st.spacing[nk] = old;
      delete st.spacing[k]; changed++;
    });
  }
  // 笔记：保留题已有笔记优先，否则继承旧题笔记
  if (st.notes && typeof st.notes === 'object'){
    Object.keys(st.notes).forEach(k => {
      const nk = mapKey(k); if (!nk) return;
      if (!st.notes[nk] || !String(st.notes[nk]).trim()) st.notes[nk] = st.notes[k];
      delete st.notes[k]; changed++;
    });
  }
  // 答题历史：保留所有条目，只把题号指向保留题
  if (Array.isArray(st.history)){
    st.history.forEach(e => { if (e && e.id && mapKey(e.id)){ e.id = mapKey(e.id); changed++; } });
  }
  // 历史模考报告：报告行的 id 映射到保留题，便于错题回顾仍能打开
  if (Array.isArray(st.exam)){
    st.exam.forEach(r => { (r && r.rows || []).forEach(row => { if (row && row.id && mapKey(row.id)){ row.id = mapKey(row.id); changed++; } }); });
  }
  // 首页“上次练习”
  if (st.lastPracticeFirst && mapKey(st.lastPracticeFirst)){ st.lastPracticeFirst = mapKey(st.lastPracticeFirst); changed++; }
  return changed;
}

function buildCatalog(){
  const byId = {};
  BUILTIN.forEach(c => { byId[c.id] = normalizeCourse(Object.assign({}, c), false); });
  loadBankPackages().forEach(p => {
    const c = Object.assign({}, p.course);
    c.questions = p.questions;
    byId[c.id] = normalizeCourse(c, true);
  });
  COURSES = Object.keys(byId).map(k => byId[k])
    .sort((a, b) => (a.order || 50) - (b.order || 50) || String(a.name).localeCompare(String(b.name)));
  COURSE_MAP = {};
  COURSES.forEach(c => { COURSE_MAP[c.id] = c; });
  ALLQ = [].concat.apply([], COURSES.map(c => c.qs));
  BY_KEY = {};
  ALLQ.forEach(q => { BY_KEY[q.key] = q; });
  DIRMAP = {};
  COURSES.forEach(c => (c.dirs || []).forEach(d => {
    DIRMAP[c.id + ':' + d.k] = d;
    if (!DIRMAP[d.k]) DIRMAP[d.k] = d;
  }));
}

function applyCourseOrder(){
  if (typeof S === 'undefined' || !S || !S.set) return;
  const saved = Array.isArray(S.set.courseOrder) ? S.set.courseOrder : [];
  const rank = {};
  saved.forEach((id, i) => { rank[id] = i; });
  COURSES.sort((a, b) => {
    const ra = Object.prototype.hasOwnProperty.call(rank, a.id) ? rank[a.id] : 1e9;
    const rb = Object.prototype.hasOwnProperty.call(rank, b.id) ? rank[b.id] : 1e9;
    if (ra !== rb) return ra - rb;
    return (a.order || 50) - (b.order || 50) || String(a.name).localeCompare(String(b.name));
  });
  S.set.courseOrder = COURSES.map(c => c.id);
  ALLQ = [].concat.apply([], COURSES.map(c => c.qs));
  BY_KEY = {};
  ALLQ.forEach(q => { BY_KEY[q.key] = q; });
}

function moveCourse(id, delta){
  const i = COURSES.findIndex(c => c.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= COURSES.length) return;
  const x = COURSES.splice(i, 1)[0];
  COURSES.splice(j, 0, x);
  S.set.courseOrder = COURSES.map(c => c.id);
  save(true);
  render();
  // 只原地刷新弹窗列表，不关闭重建弹窗，避免排序时画面闪烁。
  const list = $('#courseOrderList');
  if (list) list.innerHTML = courseOrderRows();
}

function courseOrderRows(){
  return COURSES.map((c, i) => `<div class="li order-row" draggable="true" data-order-drag="${c.id}">
    <div class="no" style="background:${c.color}22;color:${c.color}">${c.icon}</div>
    <div class="grow"><b>${esc(c.name)}${c.imported ? ' <span class="chip">导入</span>' : ''}</b><div class="tiny">${c.qs.length} 题 · 当前第 ${i + 1} 位</div></div>
    <div class="btnrow" style="margin:0;flex-wrap:nowrap">
      <button class="btn sm" data-course-up="${c.id}" ${i === 0 ? 'disabled' : ''} aria-label="上移 ${esc(c.short)}">↑</button>
      <button class="btn sm" data-course-down="${c.id}" ${i === COURSES.length - 1 ? 'disabled' : ''} aria-label="下移 ${esc(c.short)}">↓</button>
    </div>
  </div>`).join('');
}

function openCourseOrderModal(){
  const m = $('.modal'); if (m) m.remove();
  modal('课程顺序', `
    <div class="tiny" style="line-height:1.8;margin-bottom:10px">调整首页课程条、课程切换、混刷列表和课程顺序；内置课程与导入题库都可调整。顺序保存在本机。</div>
    <div class="list" id="courseOrderList">${courseOrderRows()}</div>
    <div class="btnrow" style="margin-top:12px"><button class="btn" data-act="courseorder-reset">恢复默认顺序</button><button class="btn primary grow" data-close="1">完成</button></div>`);
}

function dirOf(q) { return DIRMAP[q.course + ':' + q.dir] || DIRMAP[q.dir] || DIR_OTHER; }
function courseOf(q) { return COURSE_MAP[q.course] || COURSES[0]; }

// 刷题模式
const QUIZ_MODES = [
  { k: 'seq',   icon: '📖', name: '顺序刷题',   desc: '客观题为主、穿插主观题，自动记住进度' },
  { k: 'rand',  icon: '🎲', name: '随机刷题',   desc: '打乱顺序，随时抽题检验' },
  { k: 'mix',   icon: '🌐', name: '多学科混刷', desc: '跨全部课程混合抽题，检验综合水平' },
  { k: 'dir',   icon: '🎯', name: '分方向刷题', desc: '专攻本课程某一个章节/方向' },
  { k: 'type',  icon: '🔀', name: '分题型刷题', desc: '按题型单独练，含材料、论述与真题' },
  { k: 'wrong', icon: '⚑', name: '错题本',     desc: '智能重练，连对 3 次才移出' },
  { k: 'fav',   icon: '★', name: '收藏夹',     desc: '标记重点，反复攻克' },
  { k: 'weak',  icon: '📈', name: '薄弱点专练', desc: '按错题方向自动组卷' },
  { k: 'exam',  icon: '⏱', name: '模拟考',     desc: '限时整卷，按真题规则评分' },
  { k: 'remember', icon: '🧠', name: '闪记模式', desc: '先自己回忆，再揭示答案；不会/模糊/会按间隔复习' },
  { k: 'overview', icon: '📖', name: '速览模式', desc: '直接看题目、答案和解析，适合考前快速过一遍' },
  { k: 'quick', icon: '🚀', name: '极速抢答',   desc: '每题 15 秒，连击加分' },
  { k: 'daily', icon: '📅', name: '每日一练',   desc: '按日期固定抽题，连签不断' }
];
const MODE_INFO = {}; QUIZ_MODES.forEach(m => MODE_INFO[m.k] = m);

const LS_KEY   = 'qmb_bank_v2';   // 存档主键（v2 支持多课程）
const LS_BACKUP = 'qmb_backup_v1'; // 存档备份：旧版 App 会删掉不认识的题号，用这份兜底恢复
const LS_BANKS = 'qmb_banks_v1';  // 用户导入的题库包（与进度分开存）
const LS_KEYS_OLD = ['qmb_bank_v1', 'qmb_bank', 'qmb_store', 'qmb_data_v0'];
const LS_SEED  = 'qmb_seed_v1';
const LS_EXAM  = 'qmb_exam_session_v1';
const LS_PRACTICE = 'qmb_practice_session_v1';
const LS_OVERVIEW = 'qmb_overview_session_v1';
const HISTORY_MAX = 2000;
const STORE_CHAR_BUDGET = 1800000;
const STORE_VER = 2;

// 有些内置 WebView（如微信打开本地 html）会禁用 localStorage。
// 这里统一做安全封装：不可用时退化为内存存储，至少保证页面能正常打开和使用。
const MEM_STORE = {};
const STORAGE_OK = (() => {
  try{
    const k = '__qmb_storage_probe__';
    window.localStorage.setItem(k, '1');
    const ok = window.localStorage.getItem(k) === '1';
    window.localStorage.removeItem(k);
    return ok;
  }catch(e){ return false; }
})();
function safeGet(k){
  try{ return window.localStorage.getItem(k); }
  catch(e){ return Object.prototype.hasOwnProperty.call(MEM_STORE, k) ? MEM_STORE[k] : null; }
}
function safeSet(k, v){
  try{ window.localStorage.setItem(k, v); return true; }
  catch(e){ MEM_STORE[k] = v; return false; }
}
function safeRemove(k){
  try{ window.localStorage.removeItem(k); }catch(e){}
  delete MEM_STORE[k];
}

// 先建立课程目录（内置 + 已导入），后面的 blankStore / 存档清洗都要用
buildCatalog();

/* ---------------------------------------------------------------
   2. 工具函数
   --------------------------------------------------------------- */
const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** 轻量富文本：KaTeX 公式 → 转义 → 代码块 → **加粗** → `行内代码` */
function rich(src){
  const raw = String(src == null ? '' : src);
  const tokens = [];
  const renderMath = (tex, display) => {
    try {
      if (typeof katex !== 'undefined' && katex && katex.renderToString){
        return katex.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: 'ignore', trust: false });
      }
    } catch (_) {}
    return '<span class="formula">' + esc(tex) + '</span>';
  };
  // 先把公式抽出来，避免 LaTeX 的反斜杠/星号被转义或 Markdown 规则破坏。
  let protectedText = raw;
  protectedText = protectedText.replace(/\$\$([\s\S]+?)\$\$/g, (m, f) => {
    const i = tokens.length; tokens.push('<div class="math-display">' + renderMath(f, true) + '</div>');
    return '\u0000MATH' + i + '\u0000';
  });
  protectedText = protectedText.replace(/\$([^$\n]+)\$/g, (m, f) => {
    const i = tokens.length; tokens.push('<span class="math-inline">' + renderMath(f, false) + '</span>');
    return '\u0000MATH' + i + '\u0000';
  });
  let s = esc(protectedText);
  s = s.replace(/```([a-zA-Z0-9+.#-]*)\n([\s\S]*?)```/g, (m, lang, code) =>
    '<pre><code>' + code.replace(/\n$/, '') + '</code></pre>');
  s = s.replace(/\*\*([^*]+)\*\*/g, (m, f) => '<span class="bold">' + f + '</span>');
  s = s.replace(/`([^`\n]+)`/g, (m, f) => '<code class="inl">' + f + '</code>');
  s = s.replace(/\u0000MATH(\d+)\u0000/g, (m, i) => tokens[Number(i)] != null ? tokens[Number(i)] : m);
  return s;
}

const bt = () => '<code class="inl">' + String.fromCharCode(96);

function rngFrom(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = () => Math.random();

function shuffle(arr, rand){
  const a = arr.slice(), r = rand || rnd;
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(r() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
const LET = 'ABCDE';
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayNum = s => Math.round(new Date(s + 'T00:00:00').getTime() / 86400000);
function fmtDur(sec){
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function fmtClock(sec){
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
}
function stars(n){
  let s = '';
  for (let i = 1; i <= 5; i++) s += (i <= n ? '★' : '<span class="off">★</span>');
  return '<span class="stars">' + s + '</span>';
}
function fmtScore(v){
  const r = Math.round(v * 100) / 100;
  return (Math.abs(r % 1) < 1e-9) ? String(r) : String(r.toFixed(2)).replace(/0+$/, '').replace(/\.$/, '');
}
function toast(msg, ms){
  const old = $('.toast'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, ms || 1700);
}

/* ---------------------------------------------------------------
   3. 数据层
   --------------------------------------------------------------- */
/** 选项乱序：order[i] = 第 i 个展示位置放的是第几个原始选项 */
function prepareOptions(q, doShuffle){
  const opts = q.options || [];
  const n = opts.length;
  const order = doShuffle ? shuffle(opts.map((_, i) => i)) : opts.map((_, i) => i);
  const letterOf = new Array(n), origOf = new Array(n);
  for (let i = 0; i < n; i++){ letterOf[order[i]] = LET[i]; origOf[i] = LET[order[i]]; }
  return {
    order,
    posOf: orig => order.indexOf(orig),
    letterOf,
    origOf
  };
}

/* ============ 存档导出 / 导入 ============
   1. 存档格式版本升级到 2：题目记录改用 "课程id/题号" 作为全局 key。
      旧存档（v1，只有启明杯）在读取时自动加上 qmb/ 前缀，进度不丢。
   2. 合并两台设备的进度时，每道题整条记录二选一（谁答得多用谁）。
   3. 孤儿题号（题库里已删除的题）导入时清洗掉。 */
const APP_VERSION = 'V1.3.1';
const BANK_VERSION = '多学科';
const AUTHOR = 'JunBzG';
const REPO_URL = 'https://github.com/JunBzG/dajiba';
const ISSUE_URL = 'https://github.com/JunBzG/dajiba/issues/new';
const FEEDBACK_EMAIL = '1141079898@qq.com';

function blankStore(){
  return {
    v: STORE_VER,
    app: APP_VERSION,
    bank: BANK_VERSION,
    created: Date.now(),
    updated: Date.now(),
    course: (COURSES[0] && COURSES[0].id) || (BUILTIN[0] && BUILTIN[0].id) || 'qmb',
    q: {},        // key -> {a,r,w,s,t,last}
    wrong: {},    // key -> {n,s}
    fav: {},      // key -> 时间戳
    notes: {},    // key -> 个人笔记
    recite: {},   // key -> {due,mastery,n}
    spacing: {},  // key -> {last,due,n} 间隔复习
    lastPracticeFirst: null,
    lastPracticeAt: 0,
    pos: {},      // 课程/方向 -> 下一题下标
    exam: [],     // 模考记录（最多 30 条）
    history: [],  // 作答事件（最多 HISTORY_MAX 条）
    daily: {},    // 课程id -> {last,streak,best,done}
    st: {},       // 课程id -> {done,right,sec,streakBest}
    set: { theme: 'auto', shuffleOpts: true, autoNext: true, autoDelay: 900, sound: true, bigFont: false, tbLabels: true, searchHistory: [], hiddenDirs: { 'ai-cs-a': ['c12'] }, welcomed: false, mixWeights: {}, examBlueprint: {}, examRevealMode: {}, examTemplates: {}, courseOrder: [] }
  };
}
let S = blankStore();

function courseDaily(cid){
  const d = S.daily[cid] || (S.daily[cid] = { last: '', streak: 0, best: 0, done: 0 });
  return d;
}
function courseSt(cid){
  const s = S.st[cid] || (S.st[cid] = { done: 0, right: 0, sec: 0, streakBest: 0 });
  return s;
}
function curCourse(){ return COURSE_MAP[S.course] || COURSES[0]; }

/** 把 v1（单课程）存档迁移成 v2 */
function migrateV1(o){
  const out = blankStore();
  out.course = 'qmb'; // v1 只有启明杯题库
  const pre = 'qmb/';
  ['q', 'wrong', 'fav'].forEach(k => {
    const src = o[k] || {};
    Object.keys(src).forEach(id => { out[k][pre + id] = src[id]; });
  });
  Object.keys(o.pos || {}).forEach(k => { out.pos[pre + k] = o.pos[k]; });
  (o.exam || []).forEach(e => {
    if (!e || !e.at) return;
    e.course = e.course || 'qmb';
    (e.rows || []).forEach(r => { if (r.id && String(r.id).indexOf('/') < 0) r.id = pre + r.id; });
    out.exam.push(e);
  });
  if (o.daily) out.daily.qmb = Object.assign({ last: '', streak: 0, best: 0, done: 0 }, o.daily);
  if (o.st) out.st.qmb = Object.assign({ done: 0, right: 0, sec: 0, streakBest: 0 }, o.st);
  out.set = Object.assign(blankStore().set, o.set || {});
  out.set.welcomed = true;   // 已有存档的用户不需要再看欢迎页
  // v2 起选项乱序默认开启（解析字母会同步重映射）；旧存档升级时也切到新默认，
  // 否则新题库里大量“正确答案在 A”的题会让人靠位置记答案。
  out.set.shuffleOpts = true;
  out.created = o.created || Date.now();
  out.app = o.app || '1.2';
  out.bank = o.bank || '单课程';
  return out;
}

function loadStore(){
  const keys = [LS_KEY].concat(LS_KEYS_OLD);
  let migrated = false;
  for (const k of keys){
    try{
      const raw = safeGet(k);
      if (!raw) continue;
      const o = JSON.parse(raw);
      S = migrateStore(o);
      migrated = (k !== LS_KEY);
      break;
    }catch(e){ console.warn('存档读取失败(' + k + ')', e); }
  }
  // 旧版（V1.0 及更早）打开新版存档时，会把不认识的题号当孤儿删掉并写回。
  // 备份里始终保留完整记录，这里把缺失的题号补回来。
  const restored = restoreFromBackup();
  const aliased = applyIdAliases(S);
  applyCourseOrder();
  // 只在“确实改动了存档”时回写：恢复过、迁移过，或还没有备份。
  // 不用无条件回写：避免加载即写、覆盖掉恢复失败时仍然完好的备份。
  if (restored || migrated || aliased || !safeGet(LS_BACKUP)) save(true);
}

/** 从备份里补回主存档缺失的题目记录（只增不减） */
function restoreFromBackup(){
  try{
    const raw = safeGet(LS_BACKUP);
    if (!raw) return 0;
    const b = JSON.parse(raw);
    const amap = aliasKeyMap();
    let n = 0;
    ['q', 'wrong', 'fav'].forEach(k => {
      const src = b && b[k];
      if (!src || typeof src !== 'object') return;
      if (!S[k] || typeof S[k] !== 'object') S[k] = {};
      Object.keys(src).forEach(key => {
        // 旧题号的备份记录：映射到保留题；保留题已有记录时不再重复并入（防止每次加载重复累加）
        const nk = amap[key] || key;
        if (!S[k][nk]){ S[k][nk] = src[key]; n++; }
      });
    });
    return n;
  }catch(e){ console.warn('备份恢复失败', e); return 0; }
}

/** 任意版本 → 当前格式：缺字段补默认值，坏字段剔除 */
function migrateStore(o){
  if (!o || typeof o !== 'object') return blankStore();
  if (o.v !== STORE_VER || !o.course) o = migrateV1(o);
  const base = blankStore();
  const s = Object.assign(base, o);
  ['q', 'wrong', 'fav', 'pos'].forEach(k => {
    if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  });
  // 兼容偶尔出现的数组式旧字段
  if (Array.isArray(s.wrong)) s.wrong = arrToMap(s.wrong, () => ({ n: 1, s: 0 }));
  if (Array.isArray(s.fav))   s.fav   = arrToMap(s.fav, () => Date.now());
  s.notes = (s.notes && typeof s.notes === 'object') ? s.notes : {};
  s.spacing = (s.spacing && typeof s.spacing === 'object') ? s.spacing : {};
  s.lastPracticeFirst = s.lastPracticeFirst || null;
  s.lastPracticeAt = Number(s.lastPracticeAt) || 0;
  s.recite = (s.recite && typeof s.recite === 'object') ? s.recite : {};
  s.q = pruneOrphans(s.q).kept;
  s.wrong = pruneOrphans(s.wrong).kept;
  s.fav = pruneOrphans(s.fav).kept;
  s.exam = Array.isArray(s.exam) ? s.exam.filter(e => e && e.at) : [];
  s.history = Array.isArray(s.history) ? s.history.filter(e => e && e.at && e.id) : [];
  if (s.history.length > HISTORY_MAX) s.history = s.history.slice(-HISTORY_MAX);
  if (!s.daily || typeof s.daily !== 'object') s.daily = {};
  if (!s.st || typeof s.st !== 'object') s.st = {};
  // v1 迁移后 daily/st 是扁平对象；这里兜底判断
  if (s.daily.last !== undefined) s.daily = { qmb: s.daily };
  if (s.st.done !== undefined) s.st = { qmb: s.st };
  s.set = Object.assign(blankStore().set, o.set || {});
  if (!s.set.hiddenDirs || typeof s.set.hiddenDirs !== 'object' || Array.isArray(s.set.hiddenDirs)) s.set.hiddenDirs = { 'ai-cs-a': ['c12'] };
  Object.keys(s.set.hiddenDirs).forEach(k => {
    if (!Array.isArray(s.set.hiddenDirs[k])) s.set.hiddenDirs[k] = [];
  });
  // 老存档没有 welcomed 字段：既然已经有进度，就不再弹欢迎页；新用户（无存档）才会看到
  if ((!o.set || !('welcomed' in o.set)) &&
      (o.updated || o.created || Object.keys(o.q || {}).length || (o.exam || []).length)) {
    s.set.welcomed = true;
  }
  s.v = STORE_VER;
  s.app = APP_VERSION;
  s.bank = s.bank || BANK_VERSION;
  if (!COURSE_MAP[s.course]) s.course = COURSES[0].id;
  applyIdAliases(s);
  return s;
}
function arrToMap(arr, mk){
  const m = {};
  arr.forEach(id => { if (typeof id === 'string') m[id] = mk(); });
  return m;
}
function pruneOrphans(map){
  // 不再自动删除“当前题库里没有”的题号：
  //   - 可能是新版 App 写入、旧版 App 不认识的新题；
  //   - 可能是导入题库暂时被移除。
  // 自动删除会造成不可逆的进度丢失，宁可保留（统计与错题本都按 BY_KEY 过滤，不会显示脏数据）。
  return { kept: Object.assign({}, map || {}), dropped: [] };
}
function cleanOrphans(s){
  const r = { q: 0, wrong: 0, fav: 0 };
  ['q', 'wrong', 'fav'].forEach(k => {
    const res = pruneOrphans(s[k]);
    s[k] = res.kept;
    r[k] = res.dropped.length;
  });
  return r;
}
let saveTimer = null, savePending = false;
function trimHistory(){
  if (!Array.isArray(S.history)) S.history = [];
  if (S.history.length > HISTORY_MAX) S.history.splice(0, S.history.length - HISTORY_MAX);
  let raw = JSON.stringify(S);
  while (S.history.length > 50 && raw.length > STORE_CHAR_BUDGET){
    S.history.splice(0, Math.max(1, Math.ceil(S.history.length * 0.15)));
    raw = JSON.stringify(S);
  }
}
function save(now){
  S.updated = Date.now();
  if (now){ clearTimeout(saveTimer); savePending = false; writeStore(); return; }
  savePending = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { savePending = false; writeStore(); }, 350);
}
function writeStore(){
  trimHistory();
  let raw = JSON.stringify(S);
  let saved = safeSet(LS_KEY, raw);
  if (!saved && STORAGE_OK){
    // 空间不足：优先丢最老的答题历史，再重试
    while (S.history.length > 20){
      S.history.splice(0, Math.max(1, Math.ceil(S.history.length * 0.25)));
      raw = JSON.stringify(S);
      if (safeSet(LS_KEY, raw)){ saved = true; break; }
    }
  }
  if (STORAGE_OK && !saved) toast('⚠️ 本地存档写入失败（存储空间不足或隐私模式）');
  // 备份只增不减地保留完整记录；旧版 App 不会读写这个键，所以降级打开也删不掉它。
  safeSet(LS_BACKUP, raw);
}
/* ---- 模考会话：刷新/退出后继续，计时按绝对时间 ---- */

function resetAll(){
  S = blankStore(); save(true);
  clearExamSession();
  try{ safeRemove(LS_SEED); }catch(e){}
  try{ safeRemove(LS_BACKUP); }catch(e){}
}

/* ---- 记录一次作答 ---- */
function answerSnapshot(q, resp){
  if (q.type === 'short' || q.type === 'calc'){
    return { text: (resp && resp.text) || '', self: !!(resp && resp.self), coverage: resp && typeof resp.coverage === 'number' ? resp.coverage : null, points: (resp && resp.points) || [] };
  }
  if (q.type === 'fill') return { values: Array.isArray(resp) ? resp.slice() : [] };
  return { picked: Array.isArray(resp) ? resp.slice() : [] };
}
function recordHistory(q, correct, sec, mode, answer){
  if (!q) return;
  S.history = Array.isArray(S.history) ? S.history : [];
  S.history.push({
    at: Date.now(), id: q.key, course: q.course || S.course,
    ok: !!correct, sec: sec || 0, mode: mode || 'practice',
    answer: answerSnapshot(q, answer)
  });
  trimHistory();
}
function recordAnswer(q, correct, sec, mode, answer, skipHistory){
  const rec = S.q[q.key] || (S.q[q.key] = { a: 0, r: 0, w: 0, s: 0, t: 0, last: '' });
  rec.a++; rec.t = Date.now(); rec.last = correct ? 'ok' : 'bad';
  if (correct){ rec.r++; rec.s++; } else { rec.w++; rec.s = 0; }
  if (!correct){
    const w = S.wrong[q.key] || (S.wrong[q.key] = { n: 0, s: 0 });
    w.n++; w.s = 0;
  }else if (S.wrong[q.key]){
    const w = S.wrong[q.key];
    w.s = (w.s || 0) + 1;
    if (w.s >= 3) delete S.wrong[q.key];
  }
  const st = courseSt(q.course);
  st.done++; if (correct) st.right++;
  st.sec += (sec || 0);
  const now = Date.now();
  const sp = S.spacing[q.key] || (S.spacing[q.key] = { last: 0, due: 0, n: 0 });
  sp.last = now; sp.n = (sp.n || 0) + 1;
  const days = correct ? [1, 3, 7, 14, 30][Math.min(4, sp.n - 1)] : 0;
  sp.due = now + (correct ? days * 86400000 : 30 * 60000);
  if (!skipHistory) recordHistory(q, correct, sec, mode || (sess && sess.mode), answer);
  save();
}
function recordBulk(rows, mode, skipHistory){
  rows.forEach(r => { const q = BY_KEY[r.id]; if (q) recordAnswer(q, r.correct, r.sec || 0, mode, r.picked || { text: r.text, self: r.ok }, skipHistory); });
}

const wrongKeys = cid => Object.keys(S.wrong).filter(k => BY_KEY[k] && BY_KEY[k].course === (cid || S.course));
const favKeys   = cid => Object.keys(S.fav).filter(k => BY_KEY[k] && BY_KEY[k].course === (cid || S.course));

function dirStats(cid){
  const c = COURSE_MAP[cid || S.course] || COURSES[0];
  return (c.dirs || []).filter(d => !d.pseudo).map(d => {
    const list = c.qs.filter(q => q.dir === d.k);
    let done = 0, right = 0, wrong = 0;
    list.forEach(q => {
      const r = S.q[q.key];
      if (r && r.a){ done++; right += r.r; wrong += r.w; }
    });
    const tot = right + wrong;
    return { d, total: list.length, done, right, wrong, acc: tot ? right / tot : 0, pct: list.length ? done / list.length : 0 };
  });
}
function hiddenDirList(cid){
  const map = (S.set && S.set.hiddenDirs) || {};
  return Array.isArray(map[cid]) ? map[cid] : [];
}
function isDirHidden(cid, k){
  return hiddenDirList(cid).indexOf(k) >= 0;
}
function practiceDirs(c){
  return (c && c.dirs || []).filter(d => !d.pseudo && !isDirHidden(c.id, d.k));
}
function practicePool(c){
  const ds = new Set(practiceDirs(c).map(d => d.k));
  // exampleOnly：仅用于知识卡/「先刷例题」，不进入日常抽题池（顺序/随机/模考等）。
  return (c && c.qs || []).filter(q => ds.has(q.dir) && !q.exampleOnly);
}
function practiceQuestionCount(c){ return practicePool(c).length; }
function dirPickChip(c, d, selected){
  const hidden = isDirHidden(c.id, d.k);
  return `<button class="chip ${selected ? 'on' : ''} ${hidden ? 'dir-hidden' : ''}" data-pickdir="${d.k}" ${hidden ? 'aria-disabled="true" title="该方向已在设置中屏蔽"' : ''}>${d.icon} ${esc(d.short || d.name)}${hidden ? ' · 已屏蔽' : ''}</button>`;
}
function dirHiddenCount(c, keys){
  return (keys || []).filter(k => { const q = BY_KEY[k]; return q && isDirHidden(q.course || c.id, q.dir); }).length;
}
function toggleHiddenDir(cid, k){
  const list = hiddenDirList(cid).slice();
  const i = list.indexOf(k);
  if (i >= 0) list.splice(i, 1); else list.push(k);
  const c = COURSE_MAP[cid];
  const visible = (c.dirs || []).filter(d => !d.pseudo && !list.includes(d.k));
  if (!visible.length) return false;
  S.set.hiddenDirs = S.set.hiddenDirs || {};
  S.set.hiddenDirs[cid] = list;
  if (state.pickDir && isDirHidden(cid, state.pickDir)) state.pickDir = '';
  save(true); return true;
}
function overall(cid){
  const c = COURSE_MAP[cid || S.course] || COURSES[0];
  let right = 0, wrong = 0, seen = 0;
  c.qs.forEach(q => {
    const r = S.q[q.key];
    if (r && r.a){ seen++; right += r.r; wrong += r.w; }
  });
  const tot = right + wrong;
  const st = S.st[c.id] || {};
  return {
    seen, total: c.qs.length, acc: tot ? right / tot : 0,
    right, wrong, done: st.done || 0, sec: st.sec || 0
  };
}
function allOverall(){
  let seen = 0, total = 0, right = 0, wrong = 0, sec = 0, done = 0;
  COURSES.forEach(c => {
    const o = overall(c.id);
    seen += o.seen; total += o.total; right += o.right; wrong += o.wrong; sec += o.sec; done += o.done;
  });
  return { seen, total, right, wrong, sec, done, acc: right + wrong ? right / (right + wrong) : 0 };
}

/* ---------------------------------------------------------------
   4. 计分
   --------------------------------------------------------------- */
function normFill(s){
  return String(s == null ? '' : s).normalize('NFKC').toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[，。、；;：:！!？?（）()【】\[\]"'“”‘’]/g, '')
    .replace(/[。.]$/, '');
}
function evalMathNumeric(raw){
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return null;
  // 必须在 NFKC 之前处理上标，否则 ² 会被 NFKC 变成普通 2，2² 会被当成 22。
  const sup = {'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9'};
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => '^' + Array.from(m).map(c => sup[c]).join(''));
  s = s.normalize('NFKC');
  s = s.replace(/[，,\s]/g, '')
       .replace(/[×·]/g, '*').replace(/[÷]/g, '/')
       .replace(/[−–—]/g, '-')
       .replace(/π/g, 'pi').replace(/√|根号/g, 'sqrt')
       .replace(/[（）]/g, m => m === '（' ? '(' : ')');
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];
  const eat = ch => s[i] === ch ? (i++, true) : false;
  function number(){
    const m = /^\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|^\.\d+(?:[eE][+-]?\d+)?/.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  }
  function primary(){
    if (eat('(')){ const v = expr(); if (!eat(')')) return null; return v; }
    if (s.startsWith('sqrt', i)){ i += 4; const v = unary(); return v == null ? null : Math.sqrt(v); }
    if (s.startsWith('pi', i)){ i += 2; return Math.PI; }
    return number();
  }
  function power(){
    let v = primary(); if (v == null) return null;
    if (eat('^')){ const e = unary(); if (e == null) return null; v = Math.pow(v, e); }
    return v;
  }
  function unary(){
    if (eat('+')) return unary();
    if (eat('-')){ const v = unary(); return v == null ? null : -v; }
    return power();
  }
  function term(){
    let v = unary(); if (v == null) return null;
    while (i < s.length && (peek() === '*' || peek() === '/')){
      const op = s[i++]; const r = unary(); if (r == null) return null;
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(){
    let v = term(); if (v == null) return null;
    while (i < s.length && (peek() === '+' || peek() === '-')){
      const op = s[i++]; const r = term(); if (r == null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const v = expr();
  if (v == null || i !== s.length || !isFinite(v)) return null;
  return v;
}
function blankOk(input, accepts, kind, allowExpr){
  const v = normFill(input);
  if (!v) return false;
  const k = kind || 'auto';
  const exact = (accepts || []).some(a => normFill(a) === v);
  if (exact) return true;
  if (k === 'text') return false;
  // 尺寸/编码等非标量数值：只允许原文精确匹配，避免把 24×24 求值成 576。
  if (k === 'number' && allowExpr === false) return false;
  const numOf = (raw, normalized) => {
    // 数值求值必须使用原始文本：normFill 的 NFKC 会把上标 ² 变成普通 2。
    if (k === 'number') { const e = evalMathNumeric(raw); if (e != null) return e; }
    const p = parseFloat(normalized != null ? normalized : raw);
    return isFinite(p) ? p : null;
  };
  const nv = numOf(input, v);
  if (nv == null) return false;
  return (accepts || []).some(a => {
    const nw = numOf(a, normFill(a));
    return nw != null && Math.abs(nv - nw) < 1e-9;
  });
}

function gradeSingle(q, picked){ return picked.length === 1 && picked[0] === q.answer[0]; }

/** 多选：n=正确项数，a=选对项数，b=选错项数，得分 = (a - b) * 3 / n（真题规则）；
 *  这里返回的是得分比例 (a-b)/n，乘每题满分由调用方处理，便于非 3 分制的试卷复用。 */
function gradeMulti(q, picked){
  const n = q.answer.length;
  let a = 0, b = 0;
  picked.forEach(p => { if (q.answer.indexOf(p) >= 0) a++; else b++; });
  return {
    score: (a - b) / n,
    a, b, n,
    full: a === n && b === 0,
    partial: a > 0 && !(a === n && b === 0)
  };
}
function normFillVal(v){
  return String(v == null ? '' : v).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}
function sameFillValues(a, b){
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((v, i) => normFillVal(v) === normFillVal(b[i]));
}
/** 判定时和历史里的“人工认可”记录比对；不改原题库。只匹配用户此前亲手标记为正确的填写文本。 */
function fillHistoryMatch(q, vals){
  if (!q || q.type !== 'fill' || !Array.isArray(vals) || !Array.isArray(S.history)) return false;
  return S.history.some(e => e && e.id === q.key && e.ok && e.override && e.answer && sameFillValues(e.answer.values, vals));
}
function gradeFill(q, vals){
  const blanks = q.blanks || [];
  const baseHits = blanks.map((b, i) => blankOk(vals && vals[i], b.accept, b.kind, b.expr));
  const n = blanks.length || 1;
  const baseOk = baseHits.length === n && baseHits.every(Boolean);
  const manual = !baseOk && fillHistoryMatch(q, vals);
  const hits = manual ? baseHits.map(() => true) : baseHits;
  const ok = baseOk || manual;
  return { hits, n, ok, score: manual ? 1 : baseHits.filter(Boolean).length / n, manual };
}
function answerLabel(q, o){
  if (q.type === 'fill') return (q.blanks || []).map(b => (b.accept || [])[0]).join(' / ');
  if (q.type === 'judge') return q.answer[0] === 'T' ? '正确' : '错误';
  if (q.type === 'calc' || q.type === 'short') return '见解析';
  return (q.answer || []).map(L => {
    const i = LET.indexOf(L);
    return (o && S.set.shuffleOpts && o.letterOf && i >= 0) ? o.letterOf[i] : L;
  }).join('');
}
/** 正确答案的文本（解析/报告里比字母更可靠） */
function answerTextOf(q){
  if (q.type === 'fill') return (q.blanks || []).map(b => (b.accept || [])[0]).join(' / ');
  if (q.type === 'judge') return q.answer[0] === 'T' ? '正确' : '错误';
  if (q.type === 'calc' || q.type === 'short') return '见解析';
  return (q.answer || []).map(L => q.options[LET.indexOf(L)]).join(' / ');
}
/** 用户作答的可读文本（用于小结/模考报告） */
function userAnswerText(q, resp){
  if (q.type === 'calc' || q.type === 'short') return (resp && resp.text) || '（未填写）';
  if (q.type === 'fill') return (resp || []).join(' / ') || '未作答';
  return (resp || []).join('') || '未作答';
}
/** 选项被乱序时，解析里的“A 错 / B 对”也要跟着换字母，否则解析与界面不一致 */
function remapLetters(text, o){
  const s = String(text == null ? '' : text);
  if (!o || !S.set.shuffleOpts || !o.order || !o.order.length) return s;
  const n = o.order.length;
  return s.replace(/(^|[^A-Za-z0-9*_])([A-E])(?![A-Za-z0-9*_])/g, (m, pre, L) => {
    const i = LET.indexOf(L);
    if (i < 0 || i >= n) return m;
    return pre + o.letterOf[i];
  });
}
function isCorrect(q, resp){
  if (resp == null) return false;
  if (q.type === 'fill') return gradeFill(q, resp).ok;
  if (q.type === 'calc' || q.type === 'short') return !!(resp && resp.self === true);
  if (!resp.length) return false;
  if (q.type === 'judge') return resp[0] === q.answer[0];
  if (q.type === 'multi'){
    if (resp.length !== q.answer.length) return false;
    return q.answer.every(x => resp.indexOf(x) >= 0);
  }
  return gradeSingle(q, resp);
}
/** 单题得分（0~pts），用于模考 */
function scoreOf(q, resp, pts){
  pts = pts || 1;
  if (q.type === 'fill'){
    const g = gradeFill(q, resp);
    return Math.max(0, pts * g.score);
  }
  if (q.type === 'multi'){
    const g = gradeMulti(q, resp || []);
    let got = pts * g.score;
    // 真题规则：正确答案只有 1 项时，选错最多倒扣 1 分（而不是 -3）
    if (g.n === 1 && got < -1) got = -1;
    return got;
  }
  if (q.type === 'short' && resp && typeof resp.coverage === 'number'){
    return pts * Math.max(0, Math.min(1, resp.coverage));
  }
  return isCorrect(q, resp) ? pts : 0;
}

/* ---------------------------------------------------------------
   5. 出题（各种模式的组卷）
   --------------------------------------------------------------- */
const SEQ_LEN = 20;

function pickSeq(offset, list){
  return list.slice(offset, offset + SEQ_LEN);
}

/* ---- 顺序刷题的题型混排（V1.3.0） ----
   例题按章节置顶后，AI 的 c1 一上来就是 5 道计算/综合，c2 开头又有 15 道计算例题；
   整段顺序刷题会连续撞上主观题。这里在“每个方向内部”按客观题为主、主观题均匀穿插，
   方向之间仍保持课程章节顺序；例题留在主观题队列里，不再堆在最前。
   客观题 = 单选/多选/判断/填空；主观题 = 计算/综合（含材料、论述）。 */
const SEQ_ORDER_TAG = 'mix2'; // 去重后题序变化：旧 mix1 位置不再使用，按“第一道未作答题”重新定位
const SEQ_OBJ_TYPES = new Set(['single', 'multi', 'judge', 'fill']);
function seqKeyFor(cid, dir){ return cid + '/' + (dir || 'ALL') + '/' + SEQ_ORDER_TAG; }
function seqIsSubjective(q){ return !!q && !SEQ_OBJ_TYPES.has(q.type); }
/** 把一个方向内的题目按“客观题为主、主观题均匀穿插”重排；保持各类型内部原有顺序 */
function seqInterleave(list){
  const src = (list || []).slice();
  const obj = [], subj = [];
  src.forEach(q => (SEQ_OBJ_TYPES.has(q.type) ? obj : subj).push(q));
  if (!obj.length || !subj.length) return src;
  // 把客观题分到 subj.length + 1 个间隙里；先保证第一题是客观题（题量允许时）。
  const gaps = subj.length + 1;
  const base = Math.floor(obj.length / gaps), extra = obj.length % gaps;
  const out = [];
  let oi = 0, si = 0;
  for (let g = 0; g < gaps; g++){
    const take = base + (g < extra ? 1 : 0);
    for (let k = 0; k < take; k++) out.push(obj[oi++]);
    if (g < subj.length) out.push(subj[si++]);
  }
  return out;
}
/** 顺序刷题的完整题目顺序：全部方向 = 各方向分别混排后按章节拼接 */
function seqListFor(c, dir){
  const base = practicePool(c);
  if (dir) return seqInterleave(base.filter(q => q.dir === dir));
  const out = [];
  practiceDirs(c).forEach(d => {
    const part = base.filter(q => q.dir === d.k);
    if (part.length) out.push.apply(out, seqInterleave(part));
  });
  return out;
}
/** “只刷未刷”：从未作答的题里按顺序刷题顺序取题（已答过的不再出现） */
function seqUnseenListFor(c, dir){
  return seqListFor(c, dir).filter(q => !(S.q && S.q[q.key]));
}
/** 读取新版顺序进度；老存档的旧键进度迁移为“新顺序里第一道还没做过的题” */
function seqPosFor(c, dir, list){
  if (!S.pos || typeof S.pos !== 'object') S.pos = {};
  const key = seqKeyFor(c.id, dir);
  if (Object.prototype.hasOwnProperty.call(S.pos, key)){
    const n = Number(S.pos[key]);
    return Math.max(0, Math.min(Number.isFinite(n) ? n : 0, list.length));
  }
  // 旧顺序（旧键 c1/ALL，或去重前的 c1/ALL/mix1）下标已不能对应新题序；
  // 统一改为从“新顺序中第一道还没做过的题”继续，避免映射到错题/跳过新题。
  const base = c.id + '/' + (dir || 'ALL');
  const legacyKeys = [base, base + '/mix1'];
  if (legacyKeys.some(k => Object.prototype.hasOwnProperty.call(S.pos, k))){
    let mapped = list.findIndex(q => !(S.q && S.q[q.key] && S.q[q.key].a > 0));
    if (mapped < 0) mapped = list.length;
    S.pos[key] = mapped;
    save();
    return mapped;
  }
  return 0;
}
/** 随机：优先未做过的题，做过的题按答错次数加权 */
function pickRandom(n, list){
  const base = (list || curCourse().qs).slice();
  const fresh = shuffle(base.filter(q => !S.q[q.key]));
  const seen  = shuffle(base.filter(q => S.q[q.key]))
    .sort((x, y) => (S.q[y.key].w - S.q[x.key].w));
  return fresh.concat(seen).slice(0, n);
}
function spacedPick(keys, n){
  const now = Date.now();
  const list = shuffle(keys.slice()).sort((a, b) => {
    const x = S.spacing[a] || {}, y = S.spacing[b] || {};
    const xDue = x.due && x.due > now ? 1 : 0, yDue = y.due && y.due > now ? 1 : 0;
    return xDue - yDue || (x.last || 0) - (y.last || 0);
  }).slice(0, n).map(k => BY_KEY[k]).filter(Boolean);
  if (list.length > 1 && S.lastPracticeFirst && now - (S.lastPracticeAt || 0) < 2 * 3600000 && list[0].key === S.lastPracticeFirst){
    const i = list.findIndex(q => q.key !== S.lastPracticeFirst);
    if (i > 0) list.unshift(list.splice(i, 1)[0]);
  }
  if (list.length){
    S.lastPracticeFirst = list[0].key;
    S.lastPracticeAt = now;
    save();
  }
  return list;
}
function pickWrong(n, cid){
  const ids = wrongKeys(cid).filter(k => { const q = BY_KEY[k]; return q && !isDirHidden(q.course || cid || S.course, q.dir); });
  ids.sort((a, b) => (S.wrong[b].n - S.wrong[a].n) || (S.q[a] ? 0 : 1) - (S.q[b] ? 0 : 1));
  return spacedPick(ids, n);
}
function pickFav(n, cid){
  const ids = favKeys(cid).filter(k => { const q = BY_KEY[k]; return q && !isDirHidden(q.course || cid || S.course, q.dir); });
  return spacedPick(ids.sort((a, b) => S.fav[b] - S.fav[a]), n);
}
/** 薄弱点：错题所属方向 + 该方向正确率低的题，混合组卷 */
function pickWeak(n){
  const c = curCourse();
  // 只在当前可练方向中找薄弱点；被屏蔽方向不参与，避免“最弱方向被屏蔽”时抽不到题。
  const allowed = new Set(practiceDirs(c).map(d => d.k));
  const ds = dirStats(c.id).filter(x => allowed.has(x.d.k) && !x.d.special && x.d.done > 0).sort((a, b) => a.acc - b.acc);
  const focus = ds.filter(x => x.acc < 0.8).map(x => x.d.k);
  const keys = focus.length ? focus : practiceDirs(c).filter(d => !d.special).map(d => d.k);
  const pool = shuffle(practicePool(c).filter(q => keys.indexOf(q.dir) >= 0));
  pool.sort((x, y) => (S.wrong[y.key] ? S.wrong[y.key].n : 0) - (S.wrong[x.key] ? S.wrong[x.key].n : 0));
  return spacedPick(pool.map(q => q.key), n);
}
/** 每日一练：以「日期 + 课程」为种子，同一天同一课程固定同一套题 */
function pickDaily(cid){
  const c = COURSE_MAP[cid || S.course];
  const seed = (dayNum(todayStr()) * 2654435761 + c.id.length * 97 + c.qs.length) % 4294967296;
  const rand = rngFrom(seed >>> 0);
  const out = [];
  practiceDirs(c).forEach(d => {
    const n = d.special ? 4 : 2;
    out.push.apply(out, shuffle(practicePool(c).filter(q => q.dir === d.k), rand).slice(0, n));
  });
  return shuffle(out, rand);
}
/** 多学科混刷：课程权重（0 = 不参与，1–10 = 相对权重） */
function mixWeight(id){
  const map = (S && S.set && S.set.mixWeights) || {};
  const w = map[id];
  return (typeof w === 'number' && w >= 0 && w <= 10) ? w : 5;
}
function setMixWeight(id, w){
  if (!S.set.mixWeights || typeof S.set.mixWeights !== 'object') S.set.mixWeights = {};
  S.set.mixWeights[id] = Math.max(0, Math.min(10, Math.round(w)));
  save(true);
}
/** 按权重把题量分配到各课程：最大余数法，题量足够时每门至少 1 题 */
function mixQuotas(n){
  const sel = COURSES.map(c => ({ c, w: mixWeight(c.id), pool: practicePool(c) })).filter(x => x.w > 0 && x.pool.length);
  const sum = sel.reduce((a, x) => a + x.w, 0);
  if (!sel.length || !sum) return [];
  const raw = sel.map(x => ({ x, exact: n * x.w / sum }));
  const q = raw.map(r => Math.floor(r.exact));
  let used = q.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r.exact - q[i] })).sort((a, b) => b.rem - a.rem);
  let k = 0;
  while (used < n && order.length){ q[order[k % order.length].i]++; used++; k++; }
  if (n >= sel.length){
    for (let i = 0; i < q.length; i++){
      if (q[i] === 0){
        let j = 0;
        for (let t = 1; t < q.length; t++) if (q[t] > q[j]) j = t;
        if (q[j] > 1){ q[j]--; q[i]++; }
      }
    }
  }
  return sel.map((x, i) => ({ course: x.c, pool: x.pool, want: q[i] }));
}
/** 多学科混刷：按用户设定的课程权重分配名额 */
function pickMix(n){
  const plan = mixQuotas(n);
  if (!plan.length) return [];
  const used = new Set();
  const out = [];
  plan.forEach(p => {
    const list = shuffle(p.pool.filter(q => !used.has(q.key)));
    list.slice(0, Math.min(p.want, list.length)).forEach(q => { used.add(q.key); out.push(q); });
  });
  if (out.length < n){
    const pools = plan.map(p => ({ course: p.course, qs: shuffle(p.pool.filter(q => !used.has(q.key))) }))
      .filter(x => x.qs.length);
    let i = 0;
    while (out.length < n && pools.length){
      const idx = i % pools.length;
      const q = pools[idx].qs.shift();
      if (q){ used.add(q.key); out.push(q); }
      if (!pools[idx].qs.length) pools.splice(idx, 1);
      i++;
    }
  }
  return shuffle(out).slice(0, n);
}
/** 模考组卷 */
function buildExam(cfg){
  const c = curCourse();
  const bp = (cfg && cfg.blueprint) || (c.exam && c.exam.blueprint);
  const pts = {}, secOf = {}, sections = [];
  let out = [];
  // 模考与练习共用“可练池”：遵循方向屏蔽，并排除伪方向（如启明杯 dq）。
  const basePool = practicePool(c);

  if (bp && bp.length){
    const used = {};
    bp.forEach((b, idx) => {
      const sk = b.section || ('s' + (idx + 1));
      const sec = {
        key: sk,
        name: b.sectionName || ((TYPE_LABEL[b.type] || b.type) + '题'),
        cap: Number(b.cap) > 0 ? Number(b.cap) : null,
        order: idx, n: 0, pts: 0
      };
      let pool = basePool.filter(q => q.type === b.type && !used[q.key]
        && (!b.kind || q.kind === b.kind)
        && (!b.dirs || b.dirs.indexOf(q.dir) >= 0)
        && (!b.excludeDirs || b.excludeDirs.indexOf(q.dir) < 0));
      const pickedKeys = cfg && cfg.selected && cfg.selected[b.section];
      if (Array.isArray(pickedKeys) && pickedKeys.length){
        const byKey = {};
        pool.forEach(q => byKey[q.key] = q);
        pool = pickedKeys.map(k => byKey[k]).filter(Boolean).slice(0, b.n);
      }else{
        pool = shuffle(pool).slice(0, b.n);
      }
      if (pool.length < b.n) toast('题库中「' + (TYPE_LABEL[b.type] || b.type) + '」不足 ' + b.n + ' 题，已用现有题目');
      pool.forEach(q => {
        used[q.key] = 1; out.push(q);
        pts[q.key] = b.pts || 1;
        secOf[q.key] = sk;
      });
      sec.n = pool.length;
      sec.pts = pool.length * (b.pts || 1);
      sections.push(sec);
    });
    // 按 blueprint 顺序出卷：第一部分、第二部分、第三部分……
    return { list: out, pts, secOf, sections };
  }

  // 兼容旧规则：可练方向等量抽取（隐藏方向与伪方向不参与）
  const want = cfg.count || 35;
  const dirs = c.dirs.filter(d => !d.special && !d.pseudo && !isDirHidden(c.id, d.k));
  const perDir = Math.max(1, Math.ceil(want / Math.max(1, dirs.length)));
  const pool = d => {
    let l = basePool.filter(q => q.dir === d.k);
    if (cfg.type === 'single') l = l.filter(q => q.type === 'single');
    return l;
  };
  dirs.forEach(d => { out.push.apply(out, shuffle(pool(d)).slice(0, perDir)); });
  if (out.length < want){
    const used = {};
    out.forEach(q => used[q.key] = 1);
    dirs.forEach(d => { out.push.apply(out, shuffle(pool(d).filter(q => !used[q.key]))); });
  }
  out = shuffle(out).slice(0, want);
  out.sort((a, b) => a.difficulty - b.difficulty);
  out.forEach(q => { pts[q.key] = q.type === 'multi' ? 3 : 1; secOf[q.key] = 'all'; });
  sections.push({ key: 'all', name: '综合卷', cap: null, order: 0, n: out.length, pts: out.reduce((a, q) => a + pts[q.key], 0) });
  return { list: out, pts, secOf, sections };
}
function pickType(n, t){
  const base = practicePool(curCourse());
  const hasKind = base.some(q => q.type === 'short' && q.kind);
  const kindPool = t === 'material' || t === 'essay' || (t === 'short' && hasKind);
  const pool = t === 'code' ? base.filter(q => q.isCode)
             : t === 'exam' ? base.filter(q => q.source && q.source.type === 'exam')
             : kindPool ? base.filter(q => q.type === 'short' && (q.kind || 'short') === t)
             : base.filter(q => q.type === t);
  return shuffle(pool).slice(0, n);
}

/** 生成一个刷题会话
 *    answers[key] —— 已提交的作答
 *    picked[key]  —— 多选题/填空题的暂存
 *    correct[key] —— 判分结果
 *    score[key]   —— 模考单题得分 */
function makeSession(mode, opt){
  opt = opt || {};
  const c = curCourse();
  const s = {
    mode, list: [], i: 0, answers: {}, picked: {}, correct: {}, score: {}, drafts: {}, fillDrafts: {}, pointSel: {},
    started: Date.now(), limit: 0, t0: Date.now(), opt, pts: {}, course: c.id
  };
  if (mode === 'seq'){
    const dir = opt.dir || null;
    if (opt.unseen){
      const list = seqUnseenListFor(c, dir);
      s.list = list.slice(0, SEQ_LEN);
      s.seqKey = seqKeyFor(c.id, dir) + '/unseen';
      s.seqOff = 0; s.seqTotal = list.length; s.seqUnseen = true;
    }else{
      const key = seqKeyFor(c.id, dir);
      const list = seqListFor(c, dir);
      const off = opt.offset != null
        ? Math.max(0, Math.min(Number(opt.offset) || 0, list.length))
        : seqPosFor(c, dir, list);
      s.list = list.slice(off, off + SEQ_LEN);
      s.seqKey = key; s.seqOff = off; s.seqTotal = list.length;
    }
  }
  else if (mode === 'rand')  s.list = pickRandom(opt.count || 20, opt.dir ? practicePool(c).filter(q => q.dir === opt.dir) : practicePool(c));
  else if (mode === 'mix')   s.list = pickMix(opt.count || 20);
  else if (mode === 'dir')   s.list = opt.shuffle === false ? practicePool(c).filter(q => q.dir === opt.dir) : shuffle(practicePool(c).filter(q => q.dir === opt.dir));
  else if (mode === 'type')  s.list = pickType(opt.count || 20, opt.t);
  else if (mode === 'wrong') s.list = pickWrong(opt.count || 20);
  else if (mode === 'fav')   s.list = pickFav(opt.count || 30);
  else if (mode === 'weak')  s.list = pickWeak(opt.count || 20);
  else if (mode === 'daily') s.list = pickDaily();
  else if (mode === 'quick'){ s.list = pickRandom(opt.count || 30, practicePool(c).filter(q => q.type === 'single' || q.type === 'multi' || q.type === 'judge')); s.quickSec = opt.sec || 15; }
  else if (mode === 'remember'){
    const base = opt.dir ? practicePool(c).filter(q => q.dir === opt.dir) : practicePool(c);
    s.list = shuffle(base).sort((a, b) =>
      ((S.recite[a.key] && S.recite[a.key].due) || 0) - ((S.recite[b.key] && S.recite[b.key].due) || 0)
    ).slice(0, opt.count || 20);
  }
  else if (mode === 'overview'){
    const base = opt.dir ? practicePool(c).filter(q => q.dir === opt.dir) : practicePool(c);
    s.list = (opt.shuffle === false ? base : shuffle(base));
  }
  else if (mode === 'exam'){
    const built = buildExam(opt);
    s.list = built.list;
    s.pts = built.pts;
    s.secOf = built.secOf;
    s.sections = built.sections;
    s.limit = (opt.minutes || c.exam.minutes || 30) * 60;
    s.examCfg = opt;
    s.revealMode = opt.revealMode || (c.exam && c.exam.revealMode) || 'immediate';
    s.ansSec = {};
    s.t0all = Date.now();
  }
  return s;
}

/* ---------------------------------------------------------------
   6. 视图
   --------------------------------------------------------------- */
let view = 'home';
let sess = null;
let opt = null;
let timerId = null;
let tick = null;
let pendingTimer = null;

let state = {
  pickMode: 'seq', pickDir: '', pickCount: 20, pickType: 'single', pickOrder: 'shuffle', pickTime: 15,
  examCount: 35, examMinutes: 35, examType: 'mix',
  flashFlip: false, qLeft: null, combo: 0, comboBest: 0, reveal: false, openedFrom: null, historyDate: '', historyQuery: '', historyCourse: '', historyResult: '', gradeIndex: 0,
  searchQuery: '', searchType: '', searchPicked: {}, searchScope: 'course', searchTags: [], searchTagMode: 'any', searchForceAllHidden: false, focusFor: null, focus: false, focusFullscreen: false
};

/* ---- 专注引导弹窗 & 全屏 ---- */
let focusPromptTimer = null;
function showFocusPrompt(){
  const el = $('#focusPrompt'); if (!el) return;
  el.classList.remove('hide');
  clearTimeout(focusPromptTimer);
  focusPromptTimer = setTimeout(() => { el.classList.add('hide'); }, 9000);
}
function hideFocusPrompt(){
  clearTimeout(focusPromptTimer);
  const el = $('#focusPrompt'); if (el) el.classList.add('hide');
}

/* ---- 顶栏状态 ---- */
function chrome(){
  const t = $('#ttl'), line = $('#topline i');
  const isWelcome = view === 'welcome';
  document.body.classList.toggle('welcome-mode', isWelcome);
  document.body.classList.toggle('tb-no-labels', !S.set.tbLabels);
  $('#btnHome').classList.toggle('hide', view === 'home' || isWelcome);
  const bs = $('#btnSearch'); if (bs){ bs.classList.toggle('hide', isWelcome); bs.classList.toggle('on', view === 'search'); }
  const hasSess = !!(sess && sess.list && sess.list.length && view === 'run');
  const q = hasSess ? sess.list[sess.i] : null;
  $('#btnStar').classList.toggle('hide', !q);
  if (q){ const sb = $('#btnStar b'); if (sb) sb.textContent = S.fav[q.key] ? '★' : '☆'; }
  $('#btnStar').classList.toggle('on', !!(q && S.fav[q.key]));
  $('#btnSheet').classList.toggle('hide', !hasSess || (sess && sess.mode === 'quick'));
  // 专注模式：不再自动进入；每个新会话首次进入答题时给一次可点击引导。
  const inRun = !!(view === 'run' && sess && sess.list && sess.list.length);
  let promptNow = false;
  if (inRun){
    if (state.focusFor !== sess){
      state.focusFor = sess;
      state.focus = false;
      state.focusFullscreen = false;
      // 每次进入新的答题会话都提示；同一轮内答下一题不会重复弹。
      promptNow = true;
    }
  } else { state.focusFor = null; state.focus = false; state.focusFullscreen = false; }
  const bf = $('#btnFocus');
  if (bf){ bf.classList.toggle('hide', !hasSess); bf.classList.toggle('on', !!state.focus); bf.setAttribute('aria-pressed', state.focus ? 'true' : 'false'); }
  const focused = !!(inRun && state.focus);
  document.body.classList.toggle('focus-mode', focused);
  if (promptNow) showFocusPrompt();
  if (!inRun || focused) hideFocusPrompt();
  if (!focused && document.fullscreenElement){
    try { document.exitFullscreen().catch(() => {}); } catch (_) {}
  }
  $$('nav button').forEach(b => b.classList.remove('on'));
  const navMap = { home: 'home', practice: 'practice', exam: 'exam', wrong: 'wrong', me: 'me' };
  if (view === 'run' && sess){
    t.textContent = (MODE_INFO[sess.mode] || { name: '刷题' }).name + (sess.mode === 'exam' ? ' · ' + sess.list.length + '题' : '');
    const nb = $('nav button[data-nav="' + (sess.mode === 'exam' ? 'exam' : 'practice') + '"]');
    if (nb) nb.classList.add('on');
    line.style.width = (sess.list.length ? Math.min(100, (sess.i + 1) / sess.list.length * 100) : 0) + '%';
  }else{
    const names = {
      home: curCourse().icon + ' ' + curCourse().short,
      practice: '选择模式', exam: '模拟考', wrong: '错题本', me: '我的',
      history: '答题日志', welcome: '欢迎使用', bankdoc: '题库格式', search: '题库检索'
    };
    t.textContent = names[view] || '刷题';
    if (navMap[view]){ const nb = $('nav button[data-nav="' + navMap[view] + '"]'); if (nb) nb.classList.add('on'); }
    line.style.width = view === 'home' ? '0%' : '100%';
  }
  document.title = isWelcome ? '期末大绩霸 ' + APP_VERSION : curCourse().short + ' · 刷题';
}
function go(v, keepSession){
  if (view === 'run' && v !== 'run' && !keepSession){
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (_) {}
    stopTimers();
    if (sess && sess.mode === 'exam') saveExamSession();
    else if (sess) { savePracticeSession(); sess = null; }
  }
  view = v; render(); window.scrollTo(0, 0);
}
function stopTimers(){ clearInterval(timerId); clearInterval(tick); timerId = tick = null; }
function stopPendingTimer(){ clearInterval(pendingTimer); pendingTimer = null; }
function startPendingTimer(){
  stopPendingTimer();
  if (view !== 'exam') return;
  const d = readExamSession();
  if (!d) return;
  const paint = () => {
    const el = $('#pendingtimer');
    if (!el) return;
    const left = examSessionRemaining(d);
    el.textContent = left > 0 ? fmtClock(left) + ' 剩余' : '已超时';
    el.classList.toggle('danger', left <= 0);
    el.classList.toggle('warn', left > 0 && left < 300);
  };
  paint();
  pendingTimer = setInterval(paint, 1000);
}

function render(){
  chrome();
  if (state.pickDir && isDirHidden(S.course, state.pickDir)) state.pickDir = '';
  const app = $('#app');
  if (view === 'home')          app.innerHTML = tplHome();
  else if (view === 'practice') app.innerHTML = tplPracticePicker();
  else if (view === 'exam')     app.innerHTML = tplExamPicker();
  else if (view === 'wrong')    app.innerHTML = tplWrongBook();
  else if (view === 'me')       app.innerHTML = tplMe();
  else if (view === 'history')  app.innerHTML = tplHistory();
  else if (view === 'welcome')  app.innerHTML = tplWelcome();
  else if (view === 'bankdoc')  app.innerHTML = tplBankDoc();
  else if (view === 'search')   app.innerHTML = tplSearch();
  else if (view === 'run')      renderRun();
  if (!STORAGE_OK) app.insertAdjacentHTML('afterbegin', '<div class="hint-line" style="margin:8px 0"><b>当前环境禁止本地存储</b>：进度只在本次打开期间保留。建议用系统浏览器打开本文件，或使用网页版。</div>');
  const nj = document.getElementById('noJsFallback'); if (nj) nj.style.display = 'none';
  if (view === 'exam') startPendingTimer(); else stopPendingTimer();
}

/* ---- 课程切换条 ---- */
function courseBar(){
  return `<div class="coursebar">${COURSES.map(c => `
    <button class="crs ${c.id === S.course ? 'on' : ''}" data-course="${c.id}" style="--cc:${c.color}">
      <span class="ic">${c.icon}</span><span class="nm">${esc(c.short)}</span><span class="ct">${c.qs.length}</span>
    </button>`).join('')}</div>`;
}

/* ============ 题库检索 ============ */
const SEARCH_TYPES = [['', '全部题型'], ['single', '单选'], ['multi', '多选'], ['judge', '判断'], ['fill', '填空'], ['calc', '计算'], ['short', '综合']];

function searchTokens(){
  return String(state.searchQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
}
function searchAll(){
  const toks = searchTokens(), selTags = state.searchTags || [];
  if (!toks.length && !selTags.length) return [];
  const pool = state.searchScope === 'all' ? ALLQ : curCourse().qs;
  return pool.filter(q => {
    if (state.searchType && q.type !== state.searchType) return false;
    if (selTags.length){
      const qt = q.tags || [];
      const hit = state.searchTagMode === 'all' ? selTags.every(t => qt.indexOf(t) >= 0) : selTags.some(t => qt.indexOf(t) >= 0);
      if (!hit) return false;
    }
    if (!toks.length) return true;
    const d = dirOf(q);
    const hay = [q.id, q.stem, (q.options || []).join(' '), q.answerText || '', q.explain || '', q.topic || '', (q.tags || []).join(' '), d.name, d.short].join('\n').toLowerCase();
    return toks.every(t => hay.includes(t));
  });
}
const SEARCH_TAG_HIDE = new Set(['睿科','参考资料','居白多','居白多整理','无答案补充','文档补充','文档补充2','doc2','乐学题库','回忆重构','单选','多选','判断','填空','计算','综合']);
function addSearchHistory(q){
  const v = String(q || '').trim();
  if (!v) return;
  const arr = (S.set.searchHistory || []).filter(x => x !== v);
  arr.unshift(v);
  S.set.searchHistory = arr.slice(0, 8);
  save(true);
}
function searchTagOptions(){
  const pool = state.searchScope === 'all' ? ALLQ : curCourse().qs;
  const counts = {};
  pool.forEach(q => (q.tags || []).forEach(t => {
    if (!t || SEARCH_TAG_HIDE.has(t) || /^doc\d/i.test(t)) return;
    counts[t] = (counts[t] || 0) + 1;
  }));
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || String(a).localeCompare(String(b))).slice(0, 28).map(t => ({t, n: counts[t]}));
}
function searchPickedCount(){ return Object.keys(state.searchPicked || {}).length; }
function searchResultsHtml(){
  const toks = searchTokens(), selTags = state.searchTags || [], all = searchAll();
  if (!toks.length && !selTags.length){
    return `<div class="search-empty">输入关键词，或点下方标签筛选开始检索。<br>可搜题干、选项、答案、解析、知识点、标签和题号。</div>`;
  }
  if (!all.length){
    return `<div class="search-empty">没有找到匹配的题目。<br>试试更短的关键词，或切换题型 / 课程。</div>`;
  }
  const shown = all.slice(0, 200), picked = state.searchPicked || {};
  return `<div class="sr-bar">
    <span class="grow">找到 <b>${all.length}</b> 题${all.length > shown.length ? `，显示前 ${shown.length} 题` : ''}</span>
    <button class="btn primary" data-act="searchpractice" id="searchPracticeSel" ${searchPickedCount() ? '' : 'disabled'}>练所选（${searchPickedCount()}）</button>
    <button class="btn" data-act="searchpracticeall">${state.searchForceAllHidden ? '强制全选（含已屏蔽）' : '练全部结果（' + all.length + '）'}</button>
  </div>
  ${shown.map(q => {
    const d = dirOf(q), c = courseOf(q);
    return `<div class="sr-item">
      <div class="stem">${rich(q.stem || q.id)}</div>
      <div class="meta">
        <span class="chip ${TYPE_CHIP[q.type] || ''}">${TYPE_LABEL[q.type] || '题目'}</span>
        <span class="chip">${c.icon} ${esc(c.short)}</span>
        <span class="chip">${d.icon} ${esc(d.short)}</span>
        <span class="chip">${esc(q.topic || '')}</span>
        <span class="tiny" style="align-self:center">${esc(q.id)}</span>
      </div>
      <div class="acts">
        <button class="btn sm" data-act="searchdetail" data-key="${esc(q.key)}">查看详情</button>
        <label class="sr-pick"><input type="checkbox" data-search-pick="${esc(q.key)}" ${picked[q.key] ? 'checked' : ''}> 练这题</label>
      </div>
    </div>`;
  }).join('')}`;
}
function syncSearchPickedUi(){
  const n = searchPickedCount(), b = $('#searchPracticeSel');
  if (b){ b.disabled = !n; b.textContent = '练所选（' + n + '）'; }
}
function paintSearchResults(){
  if (view !== 'search') return;
  const el = $('#searchResults'); if (el) el.innerHTML = searchResultsHtml();
}
function tplSearch(){
  const c = curCourse(), scopeAll = state.searchScope === 'all';
  const tags = searchTagOptions(), selTags = state.searchTags || [];
  const total = scopeAll ? ALLQ.length : c.qs.length;
  return `
  <h2 class="big" style="margin-top:14px">🔍 题库检索</h2>
  <div class="muted">检索${scopeAll ? '全部课程' : '当前课程「' + esc(c.name) + '」'}，共 ${total} 题。</div>
  <div class="searchbar">
    <input id="searchInput" type="search" value="${esc(state.searchQuery || '')}" placeholder="搜题干 / 选项 / 解析 / 知识点 / 标签" autocomplete="off">
    <button class="btn primary" data-act="searchgo">搜索</button>
  </div>
  <div class="searchmeta">
    <select id="searchScope" aria-label="检索范围"><option value="course" ${!scopeAll ? 'selected' : ''}>当前课程 · ${esc(c.short)}</option><option value="all" ${scopeAll ? 'selected' : ''}>全部课程 · ${ALLQ.length} 题</option></select>
    <select id="searchType" aria-label="题型">${SEARCH_TYPES.map(x => `<option value="${x[0]}" ${state.searchType === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select>
    <span>共 ${total} 题</span>
  </div>
  ${(() => {
    const hist = (S.set.searchHistory || []).slice(0, 8);
    return hist.length ? `<div class="searchhist"><span class="searchhist-label">最近搜索</span>${hist.map(x => `<button class="chip hist-chip" data-act="searchquick" data-q="${esc(x)}">${esc(x)}</button>`).join('')}<button class="searchhist-clear" data-act="searchhistoryclear">清空</button></div>` : '';
  })()}
  <div class="tagfilter">
    <div class="tf-head">
      <div class="tf-title"><b>按标签筛选</b>${selTags.length ? `<span class="muted tiny">已选 ${selTags.length}</span>` : ''}</div>
      <div class="tf-tools">
        <div class="segmented" role="group" aria-label="标签匹配方式">
          <button class="seg ${state.searchTagMode === 'any' ? 'on' : ''}" data-act="searchtagmode" data-mode="any">任一标签</button>
          <button class="seg ${state.searchTagMode === 'all' ? 'on' : ''}" data-act="searchtagmode" data-mode="all">同时满足</button>
        </div>
        ${selTags.length ? '<button class="tf-clear" data-act="searchtagclear">清空</button>' : ''}
      </div>
    </div>
    <div class="tagcloud">
      ${tags.map(x => `<button class="chip ${selTags.indexOf(x.t) >= 0 ? 'on' : ''}" data-act="searchtag" data-tag="${esc(x.t)}">${esc(x.t)} · ${x.n}</button>`).join('') || '<span class="muted tiny">暂无标签</span>'}
    </div>
  </div>
  <div id="searchResults">${searchResultsHtml()}</div>
  <div class="footer-note">点击“查看详情”看完整题目与解析；勾选后可组一轮练习。标签筛选可与关键词、题型、课程范围叠加。</div>`;
}
function searchDetail(key){
  const q = BY_KEY[key]; if (!q) return toast('题目不存在');
  const oldOpt = opt;
  opt = prepareOptions(q, false);
  const d = dirOf(q), c = courseOf(q);
  const html = `<div class="qhead">
      <span class="chip">${TYPE_LABEL[q.type] || '题目'}</span>
      <span class="chip">${c.icon} ${esc(c.short)}</span>
      <span class="chip">${d.icon} ${esc(d.short)}</span>
      <span class="chip">${esc(q.topic || '')}</span>
      <span class="tiny">${esc(q.id)}</span>
    </div>
    <div class="qcard">${questionContext(q, true, false)}</div>
    ${answerBody(q, false)}
    ${q.explain ? `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(q.explain)}</div></div>` : ''}
    ${q.source && (q.source.ref || q.source.url) ? `<div class="tiny" style="margin:10px 0">来源：${q.source.url ? `<a href="${esc(q.source.url)}" target="_blank" rel="noopener noreferrer">${esc(q.source.ref || q.source.url)}</a>` : esc(q.source.ref)}</div>` : ''}
    <div class="btnrow" style="margin-top:12px">
      <button class="btn primary grow" data-act="searchpracticeone" data-key="${esc(q.key)}">练这题</button>
      <button class="btn grow" data-close="1">关闭</button>
    </div>`;
  opt = oldOpt;
  modal('题目详情', html);
}
function startSearchPractice(keys){
  const list = (keys || []).map(k => BY_KEY[k]).filter(Boolean);
  if (!list.length) return toast('请先勾选要练的题');
  const m = $('.modal'); if (m) m.remove();
  if (sess && view === 'run' && sess.mode === 'exam'){
    if (!confirm('当前模考进行中，开始练习会离开模考，确定吗？')) return;
  }
  stopTimers();
  state.pickMode = 'seq';
  sess = { mode: 'seq', course: S.course, list, i: 0, answers: {}, picked: {}, correct: {}, score: {}, started: Date.now(), t0: Date.now(), drafts: {}, fillDrafts: {}, pointSel: {}, seqKey: '', seqOff: 0, seqTotal: 0 };
  opt = null; view = 'run'; state.flashFlip = false; state.reveal = false;
  render(); window.scrollTo(0, 0);
  toast('已开始练习：' + list.length + ' 题');
}
function openFeedback(){
  modal('反馈与关于', `
    <div class="tiny" style="line-height:1.8;margin-bottom:10px">遇到题目错误、排版异常、功能建议，或想补充自己的题库，都可以通过下面两个渠道反馈：</div>
    <a class="btn block primary" href="${esc(ISSUE_URL)}" target="_blank" rel="noopener noreferrer" style="text-align:center;text-decoration:none;margin-bottom:9px">GitHub Issue（公开反馈）</a>
    <a class="btn block" href="mailto:${esc(FEEDBACK_EMAIL)}" style="text-align:center;text-decoration:none;margin-bottom:9px">QQ 邮箱：${esc(FEEDBACK_EMAIL)}</a>
    <div class="tiny" style="line-height:1.8">反馈时请尽量附上：题号 / 题目原文、问题现象、复现步骤、浏览器或手机型号。涉及题库版权的内容请注明来源。</div>
    <div class="btnrow" style="margin-top:12px"><a class="btn grow" href="${esc(REPO_URL)}" target="_blank" rel="noopener noreferrer" style="text-align:center;text-decoration:none">GitHub 仓库</a><button class="btn grow" data-close="1">关闭</button></div>`);
}

/* ============ 首页 ============ */
function tplHome(){
  const c = curCourse();
  const o = overall(c.id);
  const last = S.exam.filter(e => (e.course || 'qmb') === c.id)[0];
  const d = courseDaily(c.id);
  const today = todayStr();
  const dailyDone = d.last === today;
  const wc = wrongKeys().length, fc = favKeys().length;
  return `
  ${courseBar()}
  <div class="hero" style="background:linear-gradient(135deg,${c.color},#6a3cf0 80%)">
    <h1>${esc(c.name)}</h1>
    <p>${esc(c.desc || '')} · 可练 ${practiceQuestionCount(c)} / 共 ${c.qs.length} 题</p>
    <div class="grid">
      <div><b>${o.seen}<small style="font-size:12px">/${practiceQuestionCount(c)}</small></b><span>已练 / 可练</span></div>
      <div><b>${o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—'}</b><span>正确率（${o.right}对/${o.wrong}错）</span></div>
      <div><b>${fmtClock(o.sec)}</b><span>累计用时</span></div>
    </div>
  </div>

  <div class="card cta" data-go="practice" style="cursor:pointer">
    <div class="ic">✎</div>
    <div class="grow">
      <b>${dailyDone ? '继续刷题' : '开始今天的练习'}</b>
      <span>${dailyDone ? '已练 ' + o.seen + ' 题，错题本 ' + wc + ' 题待复习' : '建议先做「每日一练」或「顺序刷题」'}</span>
    </div>
    <div class="chip on">进入 ›</div>
  </div>

  <div class="sec-title">刷题模式</div>
  <div class="modes">
    ${QUIZ_MODES.filter(m => m.k !== 'recite' || c.qs.some(q => q.type === 'short')).map(m => `
      <button class="mode" data-go="${m.k === 'exam' ? 'exam' : (m.k === 'wrong' ? 'wrong' : 'practice')}" data-mode="${m.k}">
        <div class="ic">${m.icon}</div><b>${m.name}</b><span>${m.desc}</span>
        ${m.k === 'wrong' && wc ? '<div class="chip bad" style="margin-top:7px">' + wc + ' 题</div>' : ''}
        ${m.k === 'fav' && fc ? '<div class="chip purple" style="margin-top:7px">' + fc + ' 题</div>' : ''}
        ${m.k === 'daily' ? '<div class="chip ok" style="margin-top:7px">连续 ' + d.streak + ' 天</div>' : ''}
        ${m.k === 'mix' ? '<div class="chip ok" style="margin-top:7px">' + COURSES.length + ' 门课程</div>' : ''}
      </button>`).join('')}
  </div>

  <div class="sec-title">${c.dirs.filter(d => !d.pseudo).length} 个方向覆盖</div>
  <div class="dirs">
    ${dirStats(c.id).map(x => {
      const hidden = isDirHidden(c.id, x.d.k);
      return `<button class="dir ${hidden ? 'dir-hidden' : ''}" data-dir-jump="${x.d.k}" style="text-align:left;cursor:pointer" ${hidden ? 'aria-disabled="true"' : ''}>
        <div class="n"><span>${x.d.icon} ${esc(x.d.name)}</span><em>${hidden ? '已屏蔽' : x.done + '/' + x.total}</em></div>
        <div class="bar"><i style="width:${Math.round(x.pct * 100)}%;background:${x.d.color}"></i></div>
        <div class="stat"><span>${hidden ? '不参与练习抽题' : '正确率 ' + (x.right + x.wrong ? Math.round(x.acc * 100) + '%' : '—')}</span><span>${hidden ? '可在设置恢复' : (x.done ? x.right + '对' + x.wrong + '错' : '未开始')}</span></div>
      </button>`;
    }).join('')}
  </div>

  ${hiddenDirList(c.id).length ? `<div class="hint-line" style="margin-top:8px">当前屏蔽：${hiddenDirList(c.id).map(k => { const d=(c.dirs||[]).find(x=>x.k===k); return d ? d.icon + ' ' + esc(d.name) : k; }).join('、')}；可在「我的 → 方向屏蔽」恢复。</div>` : ''}

  ${last ? `
  <div class="sec-title">最近模考</div>
  <div class="card">
    <div class="row between">
      <div class="grow">
        <b>${last.score} / ${last.full} 分</b>
        <div class="muted">${new Date(last.at).toLocaleString('zh-CN')} · ${last.count} 题 · 用时 ${fmtClock(last.sec)}</div>
      </div>
      <button class="btn sm" data-go="exam">再考一次</button>
    </div>
  </div>` : ''}

  <div class="footer-note">
    数据只保存在本机浏览器中 · 换设备请在「我的」里导出存档码
  </div>`;
}

/* ============ 模式选择 ============ */
function tplPracticePicker(){
  const c = curCourse();
  const mode = state.pickMode || 'seq';
  const m = MODE_INFO[mode];
  const o = overall(c.id);
  let body = '';

  if (mode === 'seq'){
    const dir = state.pickDir || null;
    const unseenMode = !!S.set.seqUnseen;
    const list = seqListFor(c, dir);
    const unseenList = unseenMode ? seqUnseenListFor(c, dir) : list;
    const total = unseenMode ? unseenList.length : list.length;
    const off = unseenMode ? 0 : Math.min(seqPosFor(c, dir, list), total);
    const done = !unseenMode && total > 0 && off >= total;
    const subjN = list.filter(seqIsSubjective).length;
    const objN = list.length - subjN;
    const exN = examplesForPractice(c, dir).length;
    const hint = !total ? '' : !subjN
      ? '本范围全为客观题，按章节顺序推进。'
      : !objN
        ? '本范围全为主观题，按章节顺序推进；想先回忆可改用「闪记模式」。'
        : objN >= subjN
          ? '客观题（选择/判断/填空）为主，计算/综合题均匀穿插' + (exN ? '；已移出日常池的例题可在下方入口集中练。' : '。')
          : '本范围主观题较多：填空会均匀穿插，简答/材料/论述按章节顺序推进；可改用「闪记模式」先回忆。';
    const savedUnseen = (() => { try{ const d = readPracticeSession(); return !!(d && d.mode === 'seq' && d.seqKey === seqKeyFor(c.id, dir) + '/unseen'); }catch(e){ return false; } })();
    body = `
      <div class="field" style="align-items:flex-start;gap:10px">
        <div class="lb">刷题范围<small>只刷某一个方向，或全部混刷</small></div>
        <div class="row" style="flex:0 0 auto;gap:7px;padding-top:2px">
          <span class="tiny" style="font-weight:700;color:${unseenMode ? 'var(--brand)' : 'var(--sub)'}">只刷未刷题</span>
          <button type="button" class="switch ${unseenMode ? 'on' : ''}" data-sequnseen="1" role="switch" aria-checked="${unseenMode}" aria-label="只刷未刷题"></button>
        </div>
      </div>
      <div class="btnrow" style="margin:0 0 10px">
        <button class="chip ${!state.pickDir ? 'on' : ''}" data-pickdir="">全部方向</button>
        ${c.dirs.filter(d => !d.pseudo).map(d => dirPickChip(c, d, state.pickDir === d.k)).join('')}
      </div>
      ${unseenMode ? '<div class="tiny" style="margin:0 0 10px;color:var(--sub)">只从未作答的题里按顺序抽题；已刷过的题不再出现</div>' : ''}
      ${unseenMode ? `
        <div class="card2 card tight" style="background:var(--card2);box-shadow:none">
          <div class="row between"><span class="muted">${total ? '待刷未刷题' : '当前范围已没有未刷题'}</span><span class="chip">${total ? total + ' 题待刷' : '已全部刷过'}</span></div>
          ${total ? `<div class="tiny" style="margin-top:6px">本轮先出前 ${Math.min(total, SEQ_LEN)} 道；答完后可再开启下一轮未刷题。</div>` : '<div class="tiny" style="margin-top:6px">关闭「只刷未刷题」可继续按顺序复习，或切换范围。</div>'}
        </div>
        ${total ? `<div class="btnrow" style="margin-top:10px"><button class="btn sm primary" data-start="seq-unseen">${savedUnseen ? '继续未刷练习' : '开始刷未刷题'}</button></div>` : ''}
      ` : `
        ${hint ? `<div class="hint-line">${hint}</div>` : ''}
        <div class="card2 card tight" style="background:var(--card2);box-shadow:none">
          <div class="row between"><span class="muted">${done ? '当前范围已刷完' : off ? '上次停在第 ' + Math.min(off + 1, total) + ' 题' : '从第 1 题开始'}</span><span class="chip">共 ${total} 题</span></div>
          <div class="bar" style="margin-top:8px"><i style="width:${total ? (Math.min(off, total) / total * 100).toFixed(1) : 0}%"></i></div>
        </div>
        <div class="btnrow" style="margin-top:10px">
          ${done
            ? '<button class="btn sm primary" data-start="seq-new">从第 1 题重新开始</button>'
            : `<button class="btn sm primary" data-start="seq">${off ? '从第 ' + (off + 1) + ' 题继续' : '开始刷题'}</button><button class="btn sm" data-start="seq-new">从第 1 题重新开始</button>`}
        </div>
      `}`;
  }
  else if (mode === 'remember'){
    body = `
      <div class="field"><div class="lb">复习范围</div></div>
      <div class="btnrow" style="margin:0 0 8px">
        <button class="chip ${!state.pickDir ? 'on' : ''}" data-pickdir="">全部</button>
        ${c.dirs.filter(d => !d.pseudo).map(d => dirPickChip(c, d, state.pickDir === d.k)).join('')}
      </div>
      <div class="field"><div class="lb">本轮题量<small>优先抽到期该复习的题</small></div>${numStep(state.pickCount || 20, 5, 100, 5, 'count')}</div>
      <div class="hint-line">先自己想，再揭示答案；客观题选自评，主观题先勾得分点再看覆盖率。不会 1 天、模糊 3 天、会 7 天。</div>
      <button class="btn block primary" style="margin-top:12px" data-start="remember">开始闪记</button>`;
  }
  else if (mode === 'dir'){
    body = `
      <div class="field"><div class="lb">选择方向<small>该方向的全部题目，可按随机顺序</small></div></div>
      <div class="btnrow" style="margin:0 0 10px">
        ${c.dirs.filter(d => !d.pseudo).map(d => {
          const n = practicePool(c).filter(q => q.dir === d.k).length;
          const hidden = isDirHidden(c.id, d.k);
          return `<button class="chip ${state.pickDir === d.k ? 'on' : ''} ${hidden ? 'dir-hidden' : ''}" data-pickdir="${d.k}" ${hidden ? 'aria-disabled="true" title="该方向已在设置中屏蔽"' : ''}>${d.icon} ${esc(d.name)} · ${n}题${hidden ? ' · 已屏蔽' : ''}</button>`;
        }).join('')}
      </div>
      <div class="field"><div class="lb">排序方式</div>
        <select data-set="order"><option value="shuffle" ${state.pickOrder !== 'asc' ? 'selected' : ''}>随机顺序</option><option value="asc" ${state.pickOrder === 'asc' ? 'selected' : ''}>按难度递增</option></select>
      </div>
      <button class="btn block primary" style="margin-top:12px" data-start="dir">开始刷题</button>`;
  }
  else if (mode === 'mix'){
    const plan = mixQuotas(state.pickCount || 20);
    const want = {};
    plan.forEach(p => { want[p.course.id] = Math.min(p.want, p.course.qs.length); });
    const chosen = COURSES.filter(x => mixWeight(x.id) > 0);
    body = `
      <div class="field"><div class="lb">本次题量</div>${numStep(state.pickCount || 20, 5, 100, 5)}</div>
      <div class="field"><div class="lb">参与课程<small>权重 0 = 不抽；按各课权重比例分配题量</small></div>
        <span class="chip ${chosen.length ? 'ok' : 'bad'}">${chosen.length}/${COURSES.length}</span></div>
      <div class="mixlist">
        ${COURSES.map(x => {
          const w = mixWeight(x.id), on = w > 0;
          return `<div class="mixrow ${on ? '' : 'off'}">
            <button class="switch ${on ? 'on' : ''}" data-mixtoggle="${x.id}" aria-label="${esc(x.short)} 参与混刷"></button>
            <div class="grow">
              <b>${x.icon} ${esc(x.short)}</b>
              <div class="tiny">${x.qs.length} 题 · ${on ? '约 ' + (want[x.id] || 0) + ' 题' : '不参与'}</div>
            </div>
            ${numStep(w, 0, 10, 1, 'mix:' + x.id)}
          </div>`;
        }).join('')}
      </div>
      <div class="btnrow" style="margin-top:10px">
        <button class="btn sm" data-mixpreset="equal">均衡权重</button>
        <button class="btn sm" data-mixpreset="size">按题量</button>
      </div>
      <button class="btn block primary" style="margin-top:12px" data-start="mix" ${chosen.length ? '' : 'disabled'}>开始混刷</button>
      ${chosen.length ? '' : '<div class="hint-line">至少选择一门课程，或把某门课的权重调到 1 以上。</div>'}`;
  }
  else if (mode === 'rand' || mode === 'weak' || mode === 'quick'){
    body = `
      <div class="field"><div class="lb">本次题量</div>${numStep(state.pickCount || 20, 5, 100, 5)}</div>
      ${mode === 'rand' ? `<div class="field"><div class="lb">出题偏好<small>优先未做过的题，同时穿插做错的题</small></div><span class="chip ok">智能混合</span></div>` : ''}
      ${mode === 'quick' ? `<div class="field"><div class="lb">限时规则<small>每题默认 15 秒，超时自动判错</small></div>${numStep(state.pickTime || 15, 5, 120, 5, 'time')}</div>` : ''}
      ${mode === 'weak' ? `<div class="field"><div class="lb">组卷依据<small>按各方向正确率，优先正确率低的方向与错题</small></div><span class="chip purple">自动分析</span></div>` : ''}
      <button class="btn block primary" style="margin-top:12px" data-start="${mode}">开始</button>`;
  }
  else if (mode === 'type'){
    const pool = practicePool(c); const allTs = typeOptions({ qs: pool }).concat([{ k: 'code', n: pool.filter(q => q.isCode).length }, { k: 'exam', n: pool.filter(q => q.source.type === 'exam').length }]);
    const ts = allTs.filter(t => t.n > 0);
    if (!ts.some(t => t.k === state.pickType)) state.pickType = ts[0] ? ts[0].k : 'single';
    body = `
      <div class="field"><div class="lb">题型</div></div>
      <div class="btnrow" style="margin:0 0 8px">
        ${ts.map(t => `<button class="chip ${state.pickType === t.k ? 'on' : ''}" data-picktype="${t.k}">${t.k === 'code' ? '代码/公式' : t.k === 'exam' ? '真题' : (t.label || TYPE_LABEL[t.k])} · ${t.n}</button>`).join('')}
      </div>
      <div class="field"><div class="lb">本次题量</div>${numStep(state.pickCount || 20, 5, 100, 5)}</div>
      <button class="btn block primary" style="margin-top:12px" data-start="type">开始</button>`;
  }
  else if (mode === 'wrong' || mode === 'fav'){
    const allKeys = mode === 'wrong' ? wrongKeys() : favKeys();
    const keys = allKeys.filter(k => { const q = BY_KEY[k]; return q && !isDirHidden(q.course || S.course, q.dir); });
    const hiddenN = allKeys.length - keys.length;
    const hint = hiddenN ? `<div class="hint-line">已排除 ${hiddenN} 道被屏蔽方向的${mode === 'wrong' ? '错题' : '收藏'}；被屏蔽方向不会进入本轮。</div>` : '';
    body = keys.length ? `
      <div class="field"><div class="lb">待复习<small>${mode === 'wrong' ? '答对 3 次后自动移出错题本' : '收藏的题目'}</small></div><span class="chip ${mode === 'wrong' ? 'bad' : 'purple'}">${keys.length} 题</span></div>
      ${hint}
      <div class="field"><div class="lb">本次题量</div>${numStep(Math.min(state.pickCount || 20, keys.length), 5, Math.max(5, keys.length), 5)}</div>
      <button class="btn block primary" style="margin-top:12px" data-start="${mode}">开始复习</button>`
    : `<div class="empty"><span class="ic">${mode === 'wrong' ? '🎉' : '★'}</span>${mode === 'wrong' ? (hiddenN ? '错题本里只有被屏蔽方向的题；请到「我的 → 方向屏蔽」恢复。' : '错题本是空的，继续加油！') : (hiddenN ? '收藏夹里只有被屏蔽方向的题；请到「我的 → 方向屏蔽」恢复。' : '还没有收藏任何题目<br>刷题时点右上角 ☆ 即可收藏')}</div>${hint}`;
  }
  else if (mode === 'overview'){
    const rec = readOverviewSession();
    const recCourse = rec && COURSE_MAP[rec.course];
    const recInfo = rec && recCourse ? `<div class="card tight" style="background:var(--card2);box-shadow:none;margin-bottom:10px">
      <div class="row between"><b>继续上次速览</b><span class="chip">${esc(recCourse.icon + ' ' + recCourse.short)}</span></div>
      <div class="tiny" style="margin-top:5px">上次看到第 ${Math.min(rec.i + 1, rec.keys.length)} / ${rec.keys.length} 题 · ${rec.order === 'asc' ? '题库顺序' : '随机顺序'}</div>
      <div class="btnrow" style="margin-top:8px"><button class="btn sm primary" data-start="overview-resume">继续上次</button></div>
    </div>` : '';
    body = `
      ${recInfo}
      <div class="field"><div class="lb">速览范围</div></div>
      <div class="btnrow" style="margin:0 0 8px">
        <button class="chip ${!state.pickDir ? 'on' : ''}" data-pickdir="">全部</button>
        ${c.dirs.filter(d => !d.pseudo).map(d => dirPickChip(c, d, state.pickDir === d.k)).join('')}
      </div>
      ${(() => { const n = state.pickDir ? practicePool(c).filter(q => q.dir === state.pickDir).length : practicePool(c).length; return `<div class="field"><div class="lb">范围与题量</div><span class="chip">${state.pickDir ? '当前方向' : '全部方向'} · ${n} 题</span></div>
      <div class="field"><div class="lb">排序方式</div>
        <select data-set="order"><option value="shuffle" ${state.pickOrder !== 'asc' ? 'selected' : ''}>随机顺序</option><option value="asc" ${state.pickOrder === 'asc' ? 'selected' : ''}>按题库顺序</option></select>
      </div>
      <div class="hint-line">速览会加载当前范围的全部题目；直接显示题目、全部选项、正确答案和解析，不做题、不评分、不写历史。</div>
      <button class="btn block primary" style="margin-top:12px" data-start="overview">开始速览 · ${n} 题</button>`; })()}`;
  }
  else if (mode === 'daily'){
    const d = courseDaily(c.id), today = todayStr(), done = d.last === today;
    const len = pickDaily(c.id).length;
    body = `
      <div class="card tight" style="background:var(--card2);box-shadow:none">
        <div class="row between"><b>今日 ${len} 题</b><span class="chip ${done ? 'ok' : ''}">${done ? '已完成 ✓' : '未完成'}</span></div>
        <div class="muted" style="margin-top:6px">每个方向抽 2 题（校史类 4 题），题目按日期固定，同一天重进也是同一套题</div>
        <div class="grid3" style="margin-top:12px">
          <div><b>${d.streak}</b><span>连续天数</span></div>
          <div><b>${d.best}</b><span>最长连签</span></div>
          <div><b>${d.done}</b><span>累计次数</span></div>
        </div>
      </div>
      <button class="btn block primary" style="margin-top:12px" data-start="daily">${done ? '再练一遍今日题' : '开始今日一练'}</button>`;
  }

  return `
    <div class="row" style="margin:14px 0 4px">
      <div class="grow"><h2 class="big">${m ? m.icon + ' ' + m.name : '选择模式'}</h2><div class="muted">${m ? m.desc : ''}</div></div>
    </div>
    <div class="card">${body}</div>
    ${knowledgeEntries(c)}
    <div class="sec-title">切换模式</div>
    <div class="modes">
      ${QUIZ_MODES.filter(x => x.k !== 'exam').map(x =>
        `<button class="mode" data-mode="${x.k}" style="${x.k === mode ? 'border-color:var(--brand)' : ''}">
          <div class="ic">${x.icon}</div><b>${x.name}</b><span>${x.desc}</span></button>`).join('')}
    </div>
    <div class="footer-note">${esc(c.short)}：可练 ${practiceQuestionCount(c)} / 共 ${c.qs.length} 题 · 已练 ${o.seen} 题 · 正确率 ${o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—'}</div>`;
}
function numStep(v, min, max, step, key){
  return `<div class="numstep" data-numkey="${key || 'pick'}">
    <button data-num="-1">−</button>
    <span data-numv="${min}|${max}|${step}">${v}</span>
    <button data-num="1">+</button>
  </div>`;
}

/* ============ 模考设置 ============ */
function customExamBP(c){
  const all = S.set && S.set.examBlueprint;
  const bp = all && all[c.id];
  return Array.isArray(bp) && bp.length ? bp : null;
}
function examRevealMode(c){
  return (S.set && S.set.examRevealMode && S.set.examRevealMode[c.id])
    || (c.exam && c.exam.revealMode) || 'immediate';
}
function examPool(c, b){
  return practicePool(c).filter(q => q.type === b.type
    && (!b.kind || q.kind === b.kind)
    && (!b.dirs || b.dirs.indexOf(q.dir) >= 0)
    && (!b.excludeDirs || b.excludeDirs.indexOf(q.dir) < 0));
}
function examBlueprintFit(c, bp){
  for (const b of bp){
    if (!(Number(b.n) > 0)) continue;
    const pool = examPool(c, b);
    if (pool.length < Number(b.n)){
      return { ok: false, type: b.type, need: Number(b.n), have: pool.length };
    }
  }
  return { ok: true };
}
function setCustomExamBP(c, bp){
  S.set.examBlueprint = S.set.examBlueprint || {};
  if (bp && bp.length) S.set.examBlueprint[c.id] = bp;
  else delete S.set.examBlueprint[c.id];
  save(true);
}
function openCustomExam(){
  const c = curCourse();
  const cur = customExamBP(c) || c.exam.blueprint || [];
  const map = {};
  cur.forEach(b => {
    const key = b.kind || b.type;
    const x = map[key] || (map[key] = { n: 0, pts: b.pts || 1 });
    x.n += Number(b.n) || 0;
    x.pts = b.pts || x.pts;
  });
  const defs = customTypes(c);
  modal('自定义卷型', `
    <div class="muted" style="margin-bottom:10px">按题型设置题量和每题分值；留空或 0 表示不抽。开始前会检查题库是否够用。</div>
  ${hiddenDirList(c.id).length ? `<div class="hint-line">当前有方向被屏蔽：${hiddenDirList(c.id).join('、')}。自定义卷型只按题型抽题，被屏蔽方向不会进入池子；如需包含请先恢复方向。</div>` : ''}
    ${defs.map(t => {
      const m = map[t.key] || { n: 0, pts: t.pts };
      return `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line);gap:8px">
        <span style="min-width:52px">${t.label}题</span>
        <input name="ce-n-${t.key}" type="number" min="0" max="100" step="1" value="${m.n}" style="width:72px;text-align:center" aria-label="${t.label}题量">
        <span class="muted">题 ×</span>
        <input name="ce-pts-${t.key}" type="number" min="1" max="50" step="1" value="${m.pts}" style="width:64px;text-align:center" aria-label="${t.label}分值">
        <span class="muted">分</span>
      </div>`;
    }).join('')}
    <div class="btnrow" style="margin-top:12px">
      <button class="btn sm" data-act="preset" data-preset="real">真实卷型</button>
      <button class="btn sm" data-act="preset" data-preset="objective">客观题速刷</button>
      <button class="btn sm" data-act="preset" data-preset="calcshort">计算+综合专项</button>
    </div>
    <div class="btnrow" style="margin-top:10px">
      <button class="btn primary grow" data-act="savecustomexam">保存并返回</button>
      <button class="btn grow" data-act="resetcustomexam">恢复默认</button>
      <button class="btn grow" data-close="1">取消</button>
    </div>`);
}
function startExamNow(c, selected){
  if (readExamSession() && !confirm('还有一场未完成的模拟考，开始新考试会放弃它。继续？')) return;
  clearExamSession();
  const custom = customExamBP(c);
  if (custom){
    const fit = examBlueprintFit(c, custom);
    if (!fit.ok){ toast('「' + (TYPE_LABEL[fit.type] || fit.type) + '」只有 ' + fit.have + ' 题，需要 ' + fit.need + ' 题'); return; }
  }
  sess = makeSession('exam', {
    count: state.examCount, minutes: state.examMinutes, type: state.examType,
    blueprint: custom || undefined, selected: selected || undefined,
    revealMode: examRevealMode(c)
  });
  if (!sess.list.length) return toast('这个范围暂时没有题目');
  sess.t0all = Date.now();
  sess.pending = [];
  saveExamSession();
  view = 'run'; state.flashFlip = false; state.reveal = false;
  render(); startExamTimer(); window.scrollTo(0, 0);
}
function openShortPick(c){
  const b = (c.exam.blueprint || []).find(x => x.choose && x.choose.n);
  if (!b) return startExamNow(c);
  const pool = shuffle(examPool(c, b)).slice(0, Math.max(b.choose.from || b.choose.n, b.choose.n));
  if (pool.length < b.choose.n) return toast('简答题库不足');
  modal('简答题：4 选 2', `
    <div class="muted" style="margin-bottom:10px">从下面 4 道题中选 2 道作答；选完开始计时。</div>
    ${pool.map(q => `<label class="point"><input type="checkbox" name="shortpick" value="${esc(q.key)}"> <span>${rich(q.stem)}</span></label>`).join('')}
    <div class="tiny" style="margin-top:8px">已选 <b id="shortpickcount">0</b> / ${b.choose.n}</div>
    <div class="btnrow" style="margin-top:12px">
      <button class="btn primary grow" data-act="startpickedexam">开始考试</button>
      <button class="btn grow" data-close="1">取消</button>
    </div>`);
}
function tplExamPicker(){
  const c = curCourse();
  const o = overall(c.id);
  const custom = customExamBP(c);
  const templates = (S.set.examTemplates && S.set.examTemplates[c.id]) || [];
  const bp = custom || (c.exam && c.exam.blueprint);
  const pending = readExamSession();
  const pendingHere = pending && pending.course === c.id ? pending : null;
  const reveal = examRevealMode(c);
  const estimate = bp ? Math.max(10, Math.round(bp.reduce((a, b) => a + (b.type === 'calc' || b.type === 'short' ? b.n * 15 : b.n * 0.8), 0))) : 0;
  const totalPts = bp ? bp.reduce((a, b) => a + Math.min(b.n * b.pts, b.cap != null ? Number(b.cap) : Infinity), 0) : 0;
  const body = bp ? `
    <div class="field"><div class="lb">试卷结构<small>依据本课程期末大纲自动组卷</small></div><span class="chip ${custom ? 'ok' : 'warn'}">${custom ? '自定义 · ' : ''}${totalPts} 分</span></div>
    ${bp.map(b => `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)">
      <span>${b.sectionName ? esc(b.sectionName) : (TYPE_LABEL[b.type] + '题')}${b.section ? ' · ' + esc(b.section) : ''}</span><span class="muted">${b.n} 题 × ${b.pts} 分${b.cap != null ? '（上限 ' + b.cap + ' 分）' : ''} = ${Math.min(b.n * b.pts, b.cap != null ? Number(b.cap) : Infinity)} 分</span></div>`).join('')}
    <div class="field" style="margin-top:8px"><div class="lb">时长<small>${estimate ? '建议预留约 ' + estimate + ' 分钟' : ''}</small></div>${numStep(state.examMinutes, 10, 180, 5, 'minutes')}</div>
    <div class="field"><div class="lb">答题后<small>答案与解析何时显示</small></div>
      <select data-set="examreveal">
        <option value="immediate" ${reveal === 'immediate' ? 'selected' : ''}>立即显示答案与解析</option>
        <option value="after" ${reveal === 'after' ? 'selected' : ''}>交卷后统一评分和显示</option>
      </select></div>
    ${reveal === 'after' ? '<div class="tiny">客观题作答后不显示对错，交卷前可反复修改；计算/综合为完成自评，仍可看参考答案。</div>' : ''}
  ` : `
    <div class="field"><div class="lb">题量<small>七个方向等量抽取</small></div>${numStep(state.examCount, 7, 100, 7, 'count')}</div>
    <div class="field"><div class="lb">时长<small>建议每 3~4 题留 1 分钟</small></div>${numStep(state.examMinutes, 5, 120, 5, 'minutes')}</div>
    <div class="field"><div class="lb">题型<small>混选更接近真实考试</small></div>
      <select data-set="examtype">
        <option value="mix" ${state.examType === 'mix' ? 'selected' : ''}>单选 + 多选混合</option>
        <option value="single" ${state.examType === 'single' ? 'selected' : ''}>仅单选</option>
      </select>
    </div>
    <div class="field"><div class="lb">答题后<small>答案与解析何时显示</small></div>
      <select data-set="examreveal">
        <option value="immediate" ${reveal === 'immediate' ? 'selected' : ''}>立即显示答案与解析</option>
        <option value="after" ${reveal === 'after' ? 'selected' : ''}>交卷后统一评分和显示</option>
      </select></div>`;
  return `
  <h2 class="big" style="margin-top:14px">⏱ 模拟考</h2>
  <div class="muted">${esc(c.name)} · 限时整卷，交卷后按规则评分并生成报告卡</div>
  ${pendingHere ? `<div class="card" style="border:1px solid var(--warn)">
    <div class="row between"><b>有一场未完成的模拟考</b><span class="chip warn" id="pendingtimer">${fmtClock(examSessionRemaining(pendingHere))} 剩余</span></div>
    <div class="tiny" style="margin-top:6px">退出期间计时不会暂停；继续后会按实际经过的时间计算。</div>
    <div class="btnrow" style="margin-top:10px">
      <button class="btn primary grow" data-act="resumeexam">继续考试</button>
      <button class="btn grow" data-act="abandonexam">放弃这场</button>
    </div>
  </div>` : ''}
  <div class="card">
    ${body}
    <div class="btnrow" style="margin-top:12px">
      <button class="btn grow" data-act="customexam">自定义卷型</button>
      ${custom ? '<button class="btn grow" data-act="savetemplate">存为模板</button>' : ''}
      ${custom ? '<button class="btn grow" data-act="resetcustomexam">恢复默认</button>' : ''}
    </div>
    ${templates.length ? `<div class="field" style="margin-top:8px"><div class="lb">已存模板</div><select data-set="examtemplate"><option value="">加载模板…</option>${templates.map((t, i) => `<option value="${i}">${esc(t.name)}</option>`).join('')}</select></div>` : ''}
    ${hiddenDirList(c.id).length ? `<div class="hint-line">已屏蔽方向：${hiddenDirList(c.id).map(k => { const d=(c.dirs||[]).find(x=>x.k===k); return d ? d.short : k; }).join('、')}；不会进入模考抽题，如需包含请先在「我的 → 方向屏蔽」恢复。</div>` : ''}
    <button class="btn block primary" style="margin-top:10px" data-start="exam">开始考试</button>
  </div>
  <div class="card tight">
    <div class="row between"><span class="muted">当前题库水平</span><span class="chip">已练 ${o.seen}/${o.total}</span></div>
    <div class="row between" style="margin-top:6px"><span class="muted">历史最好成绩</span><span class="chip ok">${S.exam.filter(e => (e.course || 'qmb') === c.id).length ? Math.max.apply(null, S.exam.filter(e => (e.course || 'qmb') === c.id).map(e => e.score)) + ' 分' : '暂无记录'}</span></div>
  </div>
  ${examList(c.id)}`;
}
function examList(cid){
  const rows = S.exam.filter(e => (e.course || 'qmb') === cid);
  if (!rows.length) return '';
  return `
  <div class="sec-title">模考记录</div>
  <div class="list">
    ${rows.slice(0, 10).map((e, i) => `
      <button class="li" data-examrep="${S.exam.indexOf(e)}">
        <div class="no">${i + 1}</div>
        <div class="grow"><b>${e.score} / ${e.full} 分</b><div class="tiny">${new Date(e.at).toLocaleString('zh-CN')} · ${e.count} 题 · 用时 ${fmtClock(e.sec)} · 正确率 ${Math.round(e.correct / e.count * 100)}%</div></div>
        <div class="chip">详情</div>
      </button>`).join('')}
  </div>`;
}

/* ============ 错题本 ============ */
function tplWrongBook(){
  const c = curCourse();
  const ids = wrongKeys(c.id);
  const hiddenWrongN = ids.filter(k => { const q = BY_KEY[k]; return q && isDirHidden(q.course || c.id, q.dir); }).length;
  const byDir = {};
  ids.forEach(k => { const d = BY_KEY[k].dir; (byDir[d] = byDir[d] || []).push(k); });
  return `
  <h2 class="big" style="margin-top:14px">⚑ 错题本</h2>
  <div class="muted">${esc(c.short)} · 答错的题会自动进来，连续答对 3 次后自动移出</div>
  ${hiddenWrongN ? `<div class="hint-line">其中 ${hiddenWrongN} 道属于被屏蔽方向，不会进入「错题模式」抽题；在「我的 → 方向屏蔽」可恢复。</div>` : ''}
  ${ids.length ? `
  <div class="card">
    <div class="grid3">
      <div><b>${ids.length}</b><span>待复习</span></div>
      <div><b>${favKeys(c.id).length}</b><span>收藏题</span></div>
      <div><b>${overall(c.id).right + overall(c.id).wrong ? Math.round(overall(c.id).acc * 100) + '%' : '—'}</b><span>总正确率</span></div>
    </div>
    <button class="btn block primary" style="margin-top:14px" data-go="practice" data-mode="wrong">开始复习错题</button>
  </div>
  <div class="sec-title">错题分布</div>
  <div class="card tight">
    ${c.dirs.filter(d => byDir[d.k]).map(d => `
      <div class="dbar">
        <div class="nm">${d.icon} ${esc(d.short)}</div>
        <div class="bar"><i style="width:${byDir[d.k].length / ids.length * 100}%;background:${d.color}"></i></div>
        <div class="pc">${byDir[d.k].length} 题</div>
      </div>`).join('')}
  </div>
  <div class="sec-title">错题清单</div>
  <div class="list">
    ${ids.sort((a, b) => S.wrong[b].n - S.wrong[a].n).slice(0, 100).map(k => {
      const q = BY_KEY[k], w = S.wrong[k], st = S.q[k] || { r: 0, w: 0 };
      return `<button class="li" data-open="${k}">
        <div class="no">错${w.n}</div>
        <div class="grow">${rich(q.stem || q.id)}
          <div class="tiny">${dirOf(q).short} · ${esc(q.topic)} · 连对 ${w.s}/3（再对 ${Math.max(0, 3 - (w.s || 0))} 次移出）· 共对${st.r}错${st.w}${isDirHidden(q.course || c.id, q.dir) ? ' · 已屏蔽方向' : ''}</div>
        </div>
        <div class="chip">${isDirHidden(q.course || c.id, q.dir) ? '已屏蔽' : '复习'}</div></button>`;
    }).join('')}
  </div>` : `
  <div class="empty"><span class="ic">🎉</span>${esc(c.short)}的错题本是空的<br>去刷题吧，做错的题会自动收集到这里</div>
  <button class="btn block primary" data-go="practice">开始刷题</button>`}`;
}

/* ============ 我的 ============ */
function tplMe(){
  const c = curCourse();
  const o = overall(c.id);
  const set = S.set;
  const all = allOverall();
  return `
  <h2 class="big" style="margin-top:14px">☰ 我的</h2>

  <div class="sec-title">课程</div>
  <div class="list">
    ${COURSES.map(x => {
      const xo = overall(x.id);
      return `<button class="li" data-course="${x.id}" style="${x.id === c.id ? 'border-color:var(--brand)' : ''}">
        <div class="no" style="background:${x.color}22;color:${x.color}">${x.icon}</div>
        <div class="grow"><b>${esc(x.name)}</b><div class="tiny">${x.qs.length} 题 · 已练 ${xo.seen} · 正确率 ${xo.right + xo.wrong ? Math.round(xo.acc * 100) + '%' : '—'}</div></div>
        <div class="chip ${x.id === c.id ? 'on' : ''}">${x.id === c.id ? '当前' : '切换'}</div>
      </button>`;
    }).join('')}
  </div>
  <div class="card tight" style="margin-top:10px">
    <div class="row between"><span class="muted">全部课程合计</span><span class="chip">${all.seen}/${all.total} 题</span></div>
    <div class="row between" style="margin-top:6px"><span class="muted">总正确率</span><span class="chip ok">${all.right + all.wrong ? Math.round(all.acc * 100) + '%' : '—'}</span></div>
  </div>

  <div class="sec-title">记录</div>
  <button class="li" data-go="history">
    <div class="no">🕘</div>
    <div class="grow"><b>答题日志</b><div class="tiny">每一次作答都留存，含你的答案</div></div>
    <div class="chip">查看</div>
  </button>

  <div class="sec-title">题库</div>
  <div class="card">
    <div class="btnrow">
      <button class="btn primary grow" data-act="importbank">＋ 导入题库</button>
      <button class="btn grow" data-act="bankdoc">格式说明</button>
    </div>
    <div class="tiny" style="margin-top:8px">题库包与进度分开保存；导入前会自动校验，格式不对不会写入任何数据。</div>
    ${(() => {
      const pkgs = loadBankPackages();
      if (!pkgs.length) return '<div class="empty" style="padding:20px 10px">还没有导入题库<br><span style="font-size:12px">点上方「导入题库」添加自己的课程</span></div>';
      return `<div class="list" style="margin-top:12px">${pkgs.map(p => {
        const cc = p.course || {};
        return `<div class="li histitem" style="cursor:default">
          <div class="no" style="background:${esc(cc.color || '#64748b')}22;color:${esc(cc.color || '#64748b')}">${esc(cc.icon || '📦')}</div>
          <div class="grow"><b>${esc(cc.name || cc.id)}</b><div class="tiny">${(p.questions || []).length} 题 · 导入于 ${new Date(p.importedAt || Date.now()).toLocaleDateString('zh-CN')}</div></div>
          <button class="btn sm" data-bank-export="${esc(cc.id)}">导出</button>
          <button class="btn sm danger" data-bank-remove="${esc(cc.id)}">移除</button>
        </div>`;
      }).join('')}</div>`;
    })()}
  </div>

  <div class="sec-title">本课程统计</div>
  <div class="card">
    <div class="grid3">
      <div><b>${o.seen}</b><span>已练题目</span></div>
      <div><b>${o.right}</b><span>答对次数</span></div>
      <div><b>${o.wrong}</b><span>答错次数</span></div>
    </div>
    <div class="grid3" style="margin-top:10px">
      <div><b>${wrongKeys(c.id).length}</b><span>错题本</span></div>
      <div><b>${favKeys(c.id).length}</b><span>收藏</span></div>
      <div><b>${fmtClock(o.sec)}</b><span>累计用时</span></div>
    </div>
  </div>

  <div class="sec-title">存档与迁移</div>
  <div class="card">
    <div class="muted" style="margin-bottom:12px">进度存在本机浏览器里。换手机/换浏览器时，用下面的「导出存档码」复制一段文字，在新设备打开本文件后「导入」即可接着刷。多门课程的进度在同一个存档里；<b>导入的题库不随存档码走</b>，需要在新设备单独导入题库包。</div>
    <div class="btnrow">
      <button class="btn primary grow" data-act="export">⬆ 导出存档码</button>
      <button class="btn grow" data-act="import">⬇ 导入存档码</button>
    </div>
    <div class="btnrow" style="margin-top:9px">
      <button class="btn sm" data-act="exportfile">下载为文件</button>
      <button class="btn sm" data-act="importfile">从文件导入</button>
      <button class="btn sm danger" data-act="reset">清空全部进度</button>
    </div>
    ${(() => {
      const all = Array.from(new Set([].concat(Object.keys(S.q), Object.keys(S.wrong), Object.keys(S.fav))));
      const orphanTotal = all.filter(k => !BY_KEY[k] && COURSE_MAP[String(k).split('/')[0]]).length;
      const uninstalled = all.filter(k => !BY_KEY[k] && !COURSE_MAP[String(k).split('/')[0]]).length;
      return `<div class="tiny" style="margin-top:12px;line-height:1.9">
        当前存档：<b>格式 v${S.v}</b> · App ${esc(S.app || APP_VERSION)} · 题库 ${esc(S.bank || BANK_VERSION)}<br>
        最近保存：${new Date(S.updated).toLocaleString('zh-CN')} · 大小约 ${(JSON.stringify(S).length / 1024).toFixed(1)} KB<br>
        ${orphanTotal ? '<span style="color:var(--warn)">有 ' + orphanTotal + ' 条记录暂未匹配当前题库，已保留（不会自动删除）</span>'
                      : '<span style="color:var(--ok)">✓ 存档与当前题库完全匹配，可放心导入旧版本存档</span>'}
        ${uninstalled ? '<br><span style="color:var(--sub)">另有 ' + uninstalled + ' 条记录属于已移除的题库，重新导入同 id 题库后自动恢复</span>' : ''}
      </div>`;
    })()}
    <details class="acc" style="margin-top:12px"><summary>存档兼容性说明</summary><div class="in">
      <b>能导入旧版本（单课程）的存档吗？</b>能。旧存档里的启明杯题目会自动归到启明杯课程下，进度不丢。<br><br>
      <b>题库变了怎么办？</b>旧存档里那些已经不在题库中的题，其记录会被忽略（不会报错、也不影响其它进度）。
      同一道题在两份存档里都有时，取"答得更多"的那一条，保证次数统计自洽。<br><br>
      <b>为什么合并时不相加次数？</b>因为两台设备的次数都只是"各自练过多少"的计数，相加会虚高。
    </div></details>
  </div>

  <div class="sec-title">偏好设置</div>
  <div class="card">
    <div class="field"><div class="lb">外观<small>跟随系统 / 强制浅色 / 强制深色</small></div>
      <select data-set="theme">
        <option value="auto" ${set.theme === 'auto' ? 'selected' : ''}>跟随系统</option>
        <option value="light" ${set.theme === 'light' ? 'selected' : ''}>浅色</option>
        <option value="dark" ${set.theme === 'dark' ? 'selected' : ''}>深色</option>
      </select></div>
    <div class="field"><div class="lb">选项乱序<small>打乱 ABCD 顺序，避免靠位置记答案</small></div>
      <button class="switch ${set.shuffleOpts ? 'on' : ''}" data-toggle="shuffleOpts"></button></div>
    <div class="field"><div class="lb">答对后自动下一题<small>错题会停下来让你看解析</small></div>
      <button class="switch ${set.autoNext ? 'on' : ''}" data-toggle="autoNext"></button></div>
    <div class="field"><div class="lb">自动跳转延迟</div>
      <select data-set="autoDelay">
        ${[500, 700, 900, 1400, 2000].map(v => `<option value="${v}" ${set.autoDelay == v ? 'selected' : ''}>${v / 1000} 秒</option>`).join('')}
      </select></div>
    <div class="field"><div class="lb">大字号<small>放大题干与解析文字</small></div>
      <button class="switch ${set.bigFont ? 'on' : ''}" data-toggle="bigFont"></button></div>
    <div class="field"><div class="lb">答对提示音<small>用极短提示音强化正确反馈</small></div>
      <button class="switch ${set.sound ? 'on' : ''}" data-toggle="sound"></button></div>
    <div class="field"><div class="lb">顶栏文字<small>图标下方显示“首页/检索/课程/收藏/答题卡/专注”；窄屏自动只留图标</small></div>
      <button class="switch ${set.tbLabels ? 'on' : ''}" data-toggle="tbLabels"></button></div>
  </div>

  <div class="sec-title">方向屏蔽</div>
  <div class="card">
    <div class="muted" style="margin-bottom:8px">关闭某方向后，它不会进入练习抽题；方向选择会置灰。错题本、收藏、检索、答题日志仍可访问。</div>
    <div class="dirshield">
      ${(c.dirs || []).filter(d => !d.pseudo).map(d => {
        const hidden = isDirHidden(c.id, d.k);
        const n = c.qs.filter(q => q.dir === d.k).length;
        return `<div class="dirshield-row">
          <div class="grow"><b>${d.icon} ${esc(d.name)}</b><div class="tiny">${n} 题${hidden ? ' · 已屏蔽' : ' · 参与练习'}</div></div>
          <button class="switch ${hidden ? '' : 'on'}" data-toggle-dir="${esc(d.k)}" aria-label="${hidden ? '恢复' : '屏蔽'} ${esc(d.short || d.name)}"></button>
        </div>`;
      }).join('')}
    </div>
    <details class="acc" style="margin-top:10px"><summary>屏蔽范围说明</summary><div class="in">
      屏蔽只影响：顺序/随机/分方向/分题型/闪记/速览/薄弱点/每日一练/混刷/模考的抽题。<br>
      不受影响：错题本列表、收藏列表、题库检索、答题日志/本题作答记录、知识卡。<br>
      错题/收藏模式的抽题会排除被屏蔽方向，并在对应界面提示。<br>
      至少保留一个方向；全部屏蔽会被阻止。
    </div></details>
  </div>

  <div class="sec-title">关于题库</div>
  <div class="card">
    ${COURSES.map(x => `<div class="row between" style="margin-top:6px"><span class="muted">${x.icon} ${esc(x.name)}</span><b>${x.qs.length} 题</b></div>`).join('')}
    <div class="row between" style="margin-top:10px"><span class="muted">合计</span><b>${ALLQ.length} 题</b></div>
    <div style="margin-top:10px" class="tiny">题型：${['single', 'multi', 'judge', 'fill', 'calc', 'short'].map(t => TYPE_LABEL[t] + ' ' + ALLQ.filter(q => q.type === t).length).join(' · ')}</div>
    <div class="btnrow" style="margin-top:10px"><button class="btn sm" data-act="courseorder">调整课程顺序</button></div>
    <div class="tiny" style="margin-top:10px;line-height:1.8">
      <b>站内资料</b>：<a href="https://ruik.xin/apps/exam/cse10001" target="_blank" rel="noopener noreferrer" style="color:var(--brand)">睿科 · 人工智能A课程工作台（需登录）</a>，含 2026 大纲、模拟卷 A/B、专项训练与 2025-2026 回忆卷。
    </div>
    <div class="tiny" style="margin-top:12px;line-height:1.8;border-top:1px solid var(--line);padding-top:10px">
      <b>资料鸣谢</b>：部分题目与考点整理参考了 <a href="https://ruik.xin/" target="_blank" rel="noopener noreferrer" style="color:var(--brand)">睿科资料库（ruik.xin）</a> 提供的课程资料与真题回忆版；其中《2024 复习手册》由 <b>lamaper</b> 编著，采用 <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer" style="color:var(--brand)">CC BY-NC-SA 4.0</a> 许可。仅用于个人复习，特此致谢。<br>
      人工智能 A 的参考资料补充题库由 <b>居白多</b> 整理提供（<a href="https://github.com/laodakebi380" target="_blank" rel="noopener noreferrer" style="color:var(--brand)">GitHub</a>）；原题、答案与解析版权归原出处/原命题人所有，本项目仅作学习交流。
    </div>
  </div>

  <div class="sec-title">作者与项目</div>
  <div class="card">
    <div class="row between"><span class="muted">作者</span><b>${AUTHOR}</b></div>
    <div class="row between" style="margin-top:7px"><span class="muted">项目地址</span><a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" style="color:var(--brand)">github.com/JunBzG/dajiba</a></div>
    <div class="tiny" style="margin-top:10px;line-height:1.8">本项目仅作个人学习交流：代码以 MIT 许可开源；题库与文档内容按 CC BY-NC-SA 4.0 及第三方原条款提供（详见仓库 LICENSE、LICENSE-CONTENT、NOTICE）；题目、答案与解析的版权归原出处/原命题人所有。</div>
    <div class="btnrow" style="margin-top:10px">
      <a class="btn sm grow" href="${REPO_URL}" target="_blank" rel="noopener noreferrer" style="text-align:center;text-decoration:none">GitHub 仓库</a>
      <button class="btn sm grow" data-act="feedback">反馈 / 联系作者</button>
    </div>
  </div>

  <div class="sec-title">使用帮助</div>
  <button class="btn block" style="margin-bottom:10px" data-act="welcome">📖 重新查看欢迎页 / 使用教程</button>
  <details class="acc"><summary>怎么在手机上用？</summary><div class="in">
    把本文件（一个 .html 文件）通过微信/QQ/邮件发到手机，点开时选择「用浏览器打开」即可。
    也可以存入手机「文件」App 后用 Chrome / Safari 打开。添加到主屏幕后就像一个 App。
  </div></details>
  <details class="acc"><summary>进度会丢吗？怎么换设备？</summary><div class="in">
    进度写在浏览器的 localStorage 里，<b>同一个文件、同一个浏览器</b>打开就能接着刷。以下情况会丢：
    清理浏览器数据、使用无痕模式、更换浏览器或换手机。<br><br>
    换设备的正确做法：在旧设备点「导出存档码」→ 把那段文字发给自己 → 在新设备打开同一份 html → 点「导入存档码」粘贴进去。
  </div></details>
  <details class="acc"><summary>键盘快捷键</summary><div class="in">
    <kbd>1</kbd>~<kbd>5</kbd> 或 <kbd>A</kbd>~<kbd>E</kbd> 选择选项 · <kbd>Enter</kbd>/<kbd>空格</kbd> 提交或下一题<br>
    <kbd>←</kbd> 上一题 · <kbd>→</kbd> 下一题（练习需先完成最靠前的未作答题；模考可自由跳题） · <kbd>F</kbd> 收藏 · <kbd>S</kbd> 答题卡 · <kbd>Esc</kbd> 返回/关闭
  </div></details>
  <div class="footer-note">
    期末大绩霸 ${APP_VERSION}<br>
    题库来源：启明杯真题与考纲原创 + 课程课件整理 · 仅供学习使用
  </div>`;
}

/* ============ 答题历史 ============ */
function localDay(ts){
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function answerPreview(a){
  if (!a) return '';
  if (a.text) return String(a.text).replace(/\s+/g, ' ').slice(0, 160);
  if (Array.isArray(a.values)) return a.values.join(' / ');
  if (Array.isArray(a.picked)) return a.picked.join('');
  return '';
}
function downloadLog(kind){
  const rows = (S.history || []).slice().reverse();
  let text, name, type;
  if (kind === 'csv'){
    const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const head = ['时间', '课程', '题号', '题干', '结果', '对错', '模式', '用时秒', '你的作答', '覆盖率'];
    text = [head.map(esc).join(',')].concat(rows.map(e => {
      const q = BY_KEY[e.id] || {};
      const o = histOutcome(q, e);
      return [new Date(e.at).toLocaleString('zh-CN'), e.course, e.id, q.stem || '', o.label, e.ok ? '对' : '错', e.mode, e.sec || 0, answerPreview(e.answer), e.answer && typeof e.answer.coverage === 'number' ? Math.round(e.answer.coverage * 100) + '%' : ''].map(esc).join(',');
    })).join('\r\n');
    name = '答题日志.csv'; type = 'text/csv;charset=utf-8';
  }else{
    const enriched = rows.map(e => { const q = BY_KEY[e.id] || {}; return Object.assign({}, e, { status: histOutcome(q, e).label, statusClass: histOutcome(q, e).cls }); });
    text = JSON.stringify({ exportedAt: new Date().toISOString(), count: enriched.length, records: enriched }, null, 2);
    name = '答题日志.json'; type = 'application/json;charset=utf-8';
  }
  const blob = new Blob(['\ufeff' + text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function tplHistory(){
  const date = state.historyDate || '';
  const query = (state.historyQuery || '').trim().toLowerCase();
  const course = state.historyCourse || '';
  const result = state.historyResult || '';
  const all = (S.history || []).slice().reverse();
  const rows = all.filter(e => {
    const q = BY_KEY[e.id];
    if (!q) return false;
    if (date && localDay(e.at) !== date) return false;
    if (course && e.course !== course) return false;
    const o = histOutcome(q, e);
    if (result && o.cls !== result) return false;
    if (query){
      const hay = (q.stem + ' ' + answerPreview(e.answer)).toLowerCase();
      if (hay.indexOf(query) < 0) return false;
    }
    return true;
  });
  const shown = rows.slice(0, 300);
  return `
  <h2 class="big" style="margin-top:14px">🕘 答题日志</h2>
  <div class="muted">共 ${all.length} 次作答；当前筛选 ${rows.length} 条；按本地空间动态保留，最多 2000 条。</div>
  <div class="card tight">
    <div class="row between" style="gap:8px">
      <input id="histsearch" value="${esc(state.historyQuery || '')}" placeholder="搜索题干或你的作答" style="flex:1;min-width:150px">
      <button class="btn sm" data-act="searchlog">搜索</button>
      <input type="date" data-history-date value="${esc(date)}" style="max-width:160px">
      ${date ? '<button class="btn sm" data-act="clearhistorydate">清除日期</button>' : ''}
    </div>
    <div class="row between" style="gap:8px;margin-top:8px">
      <select id="histcourse" style="flex:1">
        <option value="">全部课程</option>
        ${COURSES.map(c => `<option value="${esc(c.id)}" ${course === c.id ? 'selected' : ''}>${esc(c.short)}</option>`).join('')}
      </select>
      <select id="histresult" style="flex:1">
        <option value="">全部结果</option>
        <option value="ok" ${result === 'ok' ? 'selected' : ''}>完全正确</option>
        <option value="warn" ${result === 'warn' ? 'selected' : ''}>部分正确</option>
        <option value="bad" ${result === 'bad' ? 'selected' : ''}>错误</option>
      </select>
    </div>
    <div class="btnrow" style="margin-top:8px">
      <button class="btn sm grow" data-act="exportlogjson">导出 JSON</button>
      <button class="btn sm grow" data-act="exportlogcsv">导出 CSV</button>
    </div>
  </div>
  ${shown.length ? `<div class="list" style="margin-top:10px">
    ${shown.map(e => {
      const q = BY_KEY[e.id]; const c = COURSE_MAP[e.course] || {}; const o = histOutcome(q, e);
      return `<button class="li histitem" data-hist="${esc(e.id)}">
        <div class="no" style="background:var(--${o.cls})22;color:var(--${o.cls})">${o.cls === 'ok' ? '✓' : o.cls === 'warn' ? '△' : '✗'}</div>
        <div class="grow"><b>${rich(q.stem || q.id)}</b><div class="tiny">${esc(histWhen(e.at))} · ${esc(c.short || e.course || '')} · ${MODE_INFO[e.mode] ? MODE_INFO[e.mode].name : e.mode}</div><div class="tiny">你的作答：${esc(answerPreview(e.answer) || '（未记录）')}${e.answer && typeof e.answer.coverage === 'number' ? ' · 覆盖 ' + Math.round(e.answer.coverage * 100) + '%' : ''}</div></div>
        <div class="histbadge ${o.cls}">${o.label}</div>${e.override ? '<div class="manualmark">人工认可</div>' : ''}
      </button>`;
    }).join('')}
  </div>` : '<div class="empty"><span class="ic">🕘</span>还没有符合条件的作答记录</div>'}
  <div class="btnrow" style="margin-top:12px">
    <button class="btn grow" data-go="me">返回我的</button>
    ${all.length ? '<button class="btn danger grow" data-act="clearhistory">清空日志</button>' : ''}
  </div>`;
}


/* ============ 刷题主界面 ============ */
function examFeedbackOn(){
  return !sess || sess.mode !== 'exam' || sess.revealMode !== 'after';
}
/** 练习模式的“向后”导航锁。
 *  以“第一道还没做过的题”为前沿（frontier）：
 *   - 只能向后到前沿题本身，不能跨过它跳到更后面的题；
 *   - 即使退回到前面已答过的题，前沿之后的格子仍然锁住；
 *   - 答完前沿题后，前沿自动前移。
 *  例外：
 *   - 模考（含交卷后统一评分）允许自由跳题再回来——考试策略需要先跳过不会的题；
 *   - 闪记/速览的“下一题”本来就始终可用，不锁；
 *   - 极速抢答没有答题卡，上一题禁用，下一题同样按按钮逻辑锁；
 *   - 单题复习同样需先作答/自评当前题。 */
function freeNavMode(mode){ return mode === 'exam' || mode === 'remember' || mode === 'overview'; }
function firstUnansweredIndex(){
  if (!sess || !sess.list || !sess.list.length) return 0;
  const ix = sess.list.findIndex(q => sess.answers[q.key] == null);
  return ix < 0 ? sess.list.length : ix;
}
function canJumpForwardTo(ni){
  if (!sess || !sess.list || !sess.list.length) return false;
  if (ni < 0 || ni >= sess.list.length) return false;
  if (freeNavMode(sess.mode)) return true;
  if (ni <= sess.i) return true;
  const frontier = firstUnansweredIndex();
  return sess.i < frontier && ni <= frontier;
}
function navForwardLocked(){
  if (!sess || !sess.list || !sess.list.length) return true;
  if (freeNavMode(sess.mode)) return false;
  return sess.i >= firstUnansweredIndex();
}
function navBlockedMsg(){
  if (!sess || !sess.list) return '先完成当前题，再进入下一题';
  const f = firstUnansweredIndex();
  if (f < sess.list.length) return '请先完成第 ' + (f + 1) + ' 题，再往后跳';
  return '先完成当前题，再进入下一题';
}
function runActionBar(q, answered, resp, revealed){
  const last = sess.i >= sess.list.length - 1;
  const picked = (sess.picked && sess.picked[q.key]) || [];
  const deferredSelf = sess.mode === 'exam' && sess.revealMode === 'after' && (q.type === 'calc' || q.type === 'short');
  let primary = deferredSelf
    ? '<button class="btn" disabled title="交卷后统一评分，交卷前不可查看参考答案">看参考答案</button>'
    : '<button class="btn" disabled>提交</button>';
  if (isAfterExamEditable() && (q.type === 'single' || q.type === 'multi' || q.type === 'judge')){
    primary = '<button class="btn" disabled>交卷前可修改</button>';
  }else if (q.type === 'fill' && isAfterExamEditable()){
    primary = `<button class="btn primary grow" data-act="submitfill">${answered ? '更新答案' : '提交答案'}</button>`;
  }else if (!answered && q.type === 'multi'){
    primary = `<button class="btn primary grow" data-act="submit" ${picked.length ? '' : 'disabled'}>提交答案${picked.length ? '（已选 ' + picked.length + ' 项）' : ''}</button>`;
  }else if (!answered && q.type === 'fill'){
    primary = '<button class="btn primary grow" data-act="submitfill">提交答案</button>';
  }else if (!deferredSelf && !answered && !revealed && (q.type === 'calc' || q.type === 'short')){
    primary = '<button class="btn primary grow" data-act="reveal">看参考答案</button>';
  }
  const quick = sess.mode === 'quick';
  const isExam = sess.mode === 'exam';
  const canNext = !navForwardLocked();
  return `<div class="ansbar runactions">
    <button class="btn" data-nav-run="-1" ${(!quick && sess.i) ? '' : 'disabled'}>‹ 上一题</button>
    ${primary}
    <button class="btn ${answered ? 'primary' : ''}" data-nav-run="1" ${canNext ? '' : 'disabled'}>${last ? (isExam ? '交卷' : '完成本轮') : '下一题 ›'}</button>
    <button class="btn" data-act="togglefav">${S.fav[q.key] ? '★ 取消收藏' : '☆ 收藏'}</button>
  </div>`;
}
function materialBox(q){
  if (!q.material) return '';
  return `<details class="materialbox matacc"><summary><span class="tiny">材料</span><span class="mat-title">点击展开 / 收起材料</span></summary><div class="mat-body">${rich(q.material)}</div></details>`;
}
function essayCount(v){ return String(v || '').replace(/\s/g, '').length; }
function essayCountHtml(v){ return `<div class="tiny wordcount">已写 <b>${essayCount(v)}</b> 字</div>`; }
function questionStemBox(q){
  const extra = Array.isArray(q.subquestions) ? q.subquestions.filter(Boolean) : [];
  if (q.material && extra.length){
    return `<div class="subqs"><div class="tiny">结合材料回答</div><div class="subq"><b>1.</b> ${rich(q.stem)}</div>${extra.map((x, i) => `<div class="subq"><b>${i + 2}.</b> ${rich(x)}</div>`).join('')}</div>`;
  }
  return `<div class="stem">${rich(q.stem)}</div>`;
}
function wrongTip(q, answered){
  const w = S.wrong[q.key];
  const s = w ? (w.s || 0) : 0;
  if (!w){
    if (answered && sess && sess.correct[q.key]) return '<div class="wrongtip ok">✅ 已连续答对 3 次，已移出错题本</div>';
    return '<div class="wrongtip">本题已不在错题本</div>';
  }
  if (answered){
    if (sess.correct[q.key]){
      const left = Math.max(0, 3 - s);
      return `<div class="wrongtip ok">已连对 <b>${s}/3</b>${left > 0 ? '；再答对 ' + left + ' 次移出错题本' : '；已移出错题本'}</div>`;
    }
    return '<div class="wrongtip bad">答错了，连对已重置；再连续答对 <b>3</b> 次移出错题本</div>';
  }
  const left = Math.max(0, 3 - s);
  return `<div class="wrongtip">错题本连对 <b>${s}/3</b>；${left > 0 ? '再答对 ' + left + ' 次移出' : '答对即移出'}</div>`;
}
function reviewHead(q, mode){
  const c = courseOf(q);
  let idx = `${sess.i + 1}<span class="muted"> / ${sess.list.length}</span>`;
  if (mode === 'overview'){
    const all = curCourse().qs;
    const pos = all.findIndex(x => x.key === q.key) + 1;
    idx = `第 ${pos || sess.i + 1}<span class="muted"> / ${all.length}</span>`;
  }
  return `<div class="qhead">
    <span class="idx">${idx}</span>
    <span class="chip ${TYPE_CHIP[q.type] || ''}">${TYPE_LABEL[q.type] || '题目'}</span>
    <span class="chip">${c.icon} ${esc(c.short)}</span>
    <span class="chip">${dirOf(q).icon} ${esc(dirOf(q).short)}</span>
    <span class="chip">${esc(q.topic)}</span>
    ${stars(q.difficulty)}
    ${q.source && q.source.type === 'exam' ? '<span class="chip warn">真题</span>' : ''}
    <span class="grow"></span>
    ${S.fav[q.key] ? '<span class="chip purple">★ 已收藏</span>' : ''}
  </div>`;
}
function displayOptions(q, showAnswer){
  if (q.type === 'judge'){
    return ['T', 'F'].map(v => {
      const ok = showAnswer && q.answer[0] === v;
      return `<div class="opt ${ok ? 'ok' : ''}"><span class="k">${v === 'T' ? '√' : '×'}</span><span class="v">${v === 'T' ? '正确' : '错误'}</span>${ok ? '<span class="mk">✓</span>' : ''}</div>`;
    }).join('');
  }
  return (q.options || []).map((text, origI) => {
    const dispI = opt.posOf(origI);
    const origL = LET[origI];
    const ok = showAnswer && (q.answer || []).indexOf(origL) >= 0;
    return `<div class="opt ${ok ? 'ok' : ''}"><span class="k">${LET[dispI]}</span><span class="v">${rich(text)}</span>${ok ? '<span class="mk">✓</span>' : ''}</div>`;
  }).join('');
}
function fillDisplay(q, reveal, editable){
  const src = String(q.stem || '');
  const dvals = (sess && sess.fillDrafts && sess.fillDrafts[q.key]) || [];
  const one = (i) => {
    const b = (q.blanks || [])[i] || { accept: [] };
    const ans = (b.accept || [])[0] || '';
    if (reveal) return `<span class="blank ok">${esc(ans || '（空）')}</span>`;
    if (editable) return `<input class="fillin" value="${esc(dvals[i] || '')}" style="width:${blankWidth(b.accept)}ch" placeholder="第 ${i + 1} 空">`;
    return `<span class="blank">第 ${i + 1} 空</span>`;
  };
  if (!/\{\{\d+\}\}/.test(src)){
    return rich(src) + '<div class="fillrow">' + (q.blanks || []).map((_, i) => one(i)).join(' ') + '</div>';
  }
  let out = '';
  src.split(/\{\{(\d+)\}\}/).forEach((part, idx) => {
    if (idx % 2 === 0) out += rich(part);
    else out += one(Number(part) - 1);
  });
  return out;
}
function questionContext(q, revealed, editable){
  let out = q.material ? materialBox(q) : '';
  if (q.type === 'fill') return out + `<div class="stem">${fillDisplay(q, revealed, editable)}</div>`;
  out += questionStemBox(q);
  if (q.type === 'single' || q.type === 'multi' || q.type === 'judge'){
    out += `<div class="opts">${displayOptions(q, revealed)}</div>`;
  }
  return out;
}
function answerBody(q, withPoints){
  if (q.type === 'fill') return `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">每空答案</div><div class="body" style="white-space:pre-wrap">${(q.blanks || []).map((b, i) => `第 ${i + 1} 空：${rich((b.accept || [])[0] || '（空）')}`).join('<br>')}</div></div>`;
  if (q.type === 'calc' || q.type === 'short'){
    return `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">参考答案</div><div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div></div>` +
      (withPoints ? '' : '');
  }
  const ans = answerLabel(q, { letterOf: opt && opt.letterOf });
  return `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">正确答案：${rich(ans)}</div></div>`;
}
function reviewNextButtons(){
  return `<div class="reviewnav">
    <button class="btn" data-nav-run="-1" ${sess.i ? '' : 'disabled'}>‹ 上一题</button>
    <button class="btn primary" data-nav-run="1">${sess.i >= sess.list.length - 1 ? '完成' : '下一题 ›'}</button>
  </div>`;
}
function renderRemember(){
  if (!sess || !sess.list.length){ go('home'); return; }
  const q = sess.list[sess.i];
  if (!q) return;
  const answered = sess.answers[q.key] != null;
  const revealed = state.reveal || answered;
  const resp = answered ? sess.answers[q.key] : null;
  const plist = pointList(q);
  const psel = (sess.pointSel && sess.pointSel[q.key]) || [];
  const cov = pointCoverage(q, psel);
  const ratingText = answered ? (resp.rating === 0 ? '不会' : resp.rating === 1 ? '模糊' : resp.rating === 2 ? '会了' : '已记录') : '';
  $('#app').innerHTML = reviewHead(q) + `
    <div class="qcard">
      ${questionContext(q, revealed, !revealed)}
      ${!revealed && q.type === 'fill' ? '<div class="hint-line">答案不区分大小写与全半角；数字答案按数值比较。</div>' : ''}
      ${revealed ? `
        ${answerBody(q, false)}
        ${q.explain ? `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(q.explain)}</div></div>` : ''}
        ${plist.length ? `<div class="pointsbox"><div class="tiny" style="margin-bottom:6px">勾选你回忆到的要点</div>
          ${plist.map((p, i) => `<label class="point"><input type="checkbox" name="rememberpoint" value="${i}" ${psel.indexOf(i) >= 0 ? 'checked' : ''} ${answered ? 'disabled' : ''}> <span>${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span></label>`).join('')}
          <div class="tiny" style="margin-top:8px">覆盖 <b id="remembercov">${Math.round(cov * 100)}%</b> · <span id="rememberstars">${pointStars(cov)}</span></div>
        </div>` : ''}
        ${answered ? `<div class="chip ok" style="margin-top:10px">已记录：${ratingText}</div>` : `<div class="ansbar" style="margin-top:12px">
          <button class="btn ${plist.length ? 'primary' : 'danger'} grow" data-memory="0">不会</button>
          <button class="btn grow" data-memory="1">模糊</button>
          <button class="btn ${plist.length ? 'ok' : 'primary'} grow" data-memory="2">会了</button>
        </div>`}
      ` : `<div class="reviewnav">
        <button class="btn" data-nav-run="-1" ${sess.i ? '' : 'disabled'}>‹ 上一题</button>
        <button class="btn primary" data-act="rememberreveal">显示答案</button>
        <button class="btn" data-nav-run="1">下一题 ›</button>
      </div>`}
    </div>
    ${revealed ? reviewNextButtons() : ''}
    <div class="footer-note">闪记 ${sess.i + 1}/${sess.list.length} · 先回忆，再揭示答案</div>`;
}
function renderOverview(){
  if (!sess || !sess.list.length){ go('home'); return; }
  const q = sess.list[sess.i];
  if (!q) return;
  const all = curCourse().qs; const pos = all.findIndex(x => x.key === q.key) + 1;
  $('#app').innerHTML = reviewHead(q, 'overview') + `
    <div class="qcard">
      ${questionContext(q, true, false)}
      ${answerBody(q, false)}
      ${q.explain ? `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(q.explain)}</div></div>` : ''}
    </div>
    ${reviewNextButtons()}
    <div class="footer-note">本轮 ${sess.i + 1}/${sess.list.length} · 课程第 ${pos || sess.i + 1}/${all.length} · 不记分、不写历史</div>`;
}
function showReviewEnd(){
  stopTimers();
  if (sess && sess.mode === 'overview') clearOverviewSession();
  clearPracticeSession();
  const n = sess ? sess.list.length : 0;
  sess = null;
  $('#app').innerHTML = `<div class="empty" style="padding:36px 12px"><span class="ic">✅</span>本轮已完成<div style="margin-top:8px" class="muted">共 ${n} 题</div><div class="btnrow" style="margin-top:16px"><button class="btn primary" data-go="practice">继续</button><button class="btn" data-go="home">返回首页</button></div></div>`;
  view = 'run'; chrome(); window.scrollTo(0, 0);
}

function renderRun(){
  if (!sess || !sess.list.length){ go('home'); return; }
  const q = sess.list[sess.i];
  const app = $('#app');
  if (!q){ app.innerHTML = `<div class="empty"><span class="ic">✅</span>这一轮已完成<div style="margin-top:14px"><button class="btn primary" data-act="sessionend">查看小结</button></div></div>`; return; }
  if (!opt || opt.qid !== q.key) opt = Object.assign({ qid: q.key }, prepareOptions(q, S.set.shuffleOpts));
  if (sess && sess.list){
    sess.disp = sess.disp || {};
    sess.disp[q.key] = opt.letterOf;
  }

  if (sess.mode === 'remember'){ renderRemember(); return; }
  if (sess.mode === 'overview'){ renderOverview(); return; }
  const answered = sess.answers[q.key] != null;
  const resp = answered ? sess.answers[q.key] : ((sess.picked && sess.picked[q.key]) || []);
  const correct = sess.correct[q.key];
  const isFlash = sess.mode === 'flash';
  const flip = state.flashFlip;
  const c = courseOf(q);
  const feedback = examFeedbackOn();
  const editAfter = isAfterExamEditable();

  // 选项渲染（单选/多选）
  const optsHtml = (q.options || []).map((text, origI) => {
    const dispI = opt.posOf(origI);
    const dispL = LET[dispI];
    const origL = LET[origI];
    const isAns = q.answer.indexOf(origL) >= 0;
    const isPicked = resp.indexOf(origL) >= 0;
    let cls = 'opt';
    if (isFlash){
      if (flip && isAns) cls += ' ok';
    }else if (answered){
      if (!feedback){
        if (isPicked) cls += ' sel';
      }else if (q.type === 'multi'){
        // 多选：选中的正确项绿色；正确但漏选黄色；选中的错误项红色
        if (isAns && isPicked) cls += ' ok';
        else if (isAns && !isPicked) cls += ' miss';
        else if (!isAns && isPicked) cls += ' bad';
      }else{
        // 单选/判断：正确项始终绿色，不存在“漏选”概念
        if (isAns) cls += ' ok';
        else if (isPicked) cls += ' bad';
      }
    }else if (isPicked) cls += ' sel';
    let mk = '';
    if (isFlash && flip) mk = isAns ? '✓' : '';
    else if (answered && feedback) mk = isAns ? '✓' : (isPicked ? '✗' : '');
    return `<button class="${cls}" ${(!isFlash && answered && !editAfter) ? 'disabled' : ''} data-opt="${origL}">
      <span class="k">${dispL}</span><span class="v">${rich(text)}</span><span class="mk">${mk}</span></button>`;
  }).join('');

  const answeredCount = sess.list.filter(x => sess.answers[x.key] != null).length;
  const head = `
    <div class="qhead">
      <span class="idx">${sess.i + 1}<span class="muted"> / ${sess.list.length}</span></span>
      <span class="chip ${TYPE_CHIP[q.type] || ''}">${TYPE_LABEL[q.type] || '单选'}</span>
      <span class="chip">${c.icon} ${esc(c.short)}</span>
      <span class="chip">${dirOf(q).icon} ${esc(dirOf(q).short)}</span>
      <span class="chip">${esc(q.topic)}</span>
      ${stars(q.difficulty)}
      ${q.source && q.source.type === 'exam' ? '<span class="chip warn">真题</span>' : ''}
      ${sess.mode === 'quick' ? '<span class="timer" id="qtimer">' + (state.qLeft != null ? state.qLeft : (sess.quickSec || 15)) + '</span>' : ''}
      ${sess.limit ? '<span class="timer" id="examtimer">' + fmtClock(sess.limit - (Date.now() - (sess.t0all || sess.started)) / 1000) + '</span>' : ''}
      <span class="grow"></span>
      ${S.fav[q.key] ? '<span class="chip purple">★ 已收藏</span>' : ''}
    </div>
    ${sess.mode === 'wrong' ? wrongTip(q, answered) : ''}`;

  // 背诵模式：先自己复述，再看要点，记录熟练度
  if (sess.mode === 'recite'){
    const revealed = state.reveal;
    const draft = (sess.drafts && sess.drafts[q.key]) || '';
    const plist = pointList(q);
    const psel = (sess.pointSel && sess.pointSel[q.key]) || [];
    const cov = pointCoverage(q, psel);
    app.innerHTML = head + `
      <div class="qcard">
        ${q.material ? `${materialBox(q)}` : ''}
        ${questionStemBox(q)}
        ${!revealed ? `<div class="essay"><textarea class="essayin" placeholder="先自己复述一遍，再对照要点">${esc(draft)}</textarea>${essayCountHtml(draft)}</div>
        <div class="ansbar"><button class="btn primary block" data-act="recitereveal">看要点</button></div>` : `
        <div class="answerbox"><div class="tiny" style="margin-bottom:6px">答案要点</div><div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div></div>
        ${plist.length ? `<div class="pointsbox"><div class="tiny" style="margin-bottom:6px">勾选你复述到的要点</div>
          ${plist.map((p, i) => `<label class="point"><input type="checkbox" name="recitepoint" value="${i}" ${psel.indexOf(i) >= 0 ? 'checked' : ''}> <span>${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span></label>`).join('')}
          <div class="row between" style="margin-top:8px"><span class="muted">覆盖 <b id="recitecov">${Math.round(cov * 100)}%</b></span><span>${pointStars(cov)}</span></div>
        </div>` : ''}
        <div class="tiny" style="margin-top:8px">这次记得怎么样？</div>
        <div class="ansbar"><button class="btn danger grow" data-mastery="0">不会</button><button class="btn grow" data-mastery="1">模糊</button><button class="btn ok grow" data-mastery="2">会了</button></div>`}
      </div>
      <div class="btnrow" style="margin-top:10px"><button class="btn" data-nav-run="-1" ${sess.i ? '' : 'disabled'}>‹ 上一题</button><button class="btn" data-nav-run="1">下一题 ›</button></div>
      <div class="footer-note">背诵 ${sess.i + 1}/${sess.list.length} · 熟练度会影响下次出现时间</div>`;
    return;
  }

  // 闪卡模式：先看题 → 翻转看答案
  if (isFlash){
    app.innerHTML = head + `
      <div class="flash ${flip ? 'flip' : ''}" data-act="flip">
        <div class="inner">
          <div class="face"><div class="tiny" style="margin-bottom:8px">题干 · 先自己想答案</div><div class="stem">${rich(q.stem)}</div></div>
          <div class="face back">
            <div class="tiny" style="margin-bottom:8px">答案</div>
            <div class="stem">${flashAnswer(q)}</div>
            <div class="body" style="margin-top:10px;font-size:14px">${rich(q.explain)}</div>
          </div>
        </div>
      </div>
      <div class="hint">${flip ? '再点一下翻回题干' : '点击卡片查看答案'}</div>
      <div class="btnrow" style="margin-top:14px">
        <button class="btn grow" data-nav-run="-1">‹ 上一题</button>
        <button class="btn primary grow" data-nav-run="1">下一题 ›</button>
      </div>
      <div class="btnrow" style="margin-top:9px">
        <button class="btn sm" data-opt-answer="1">不会，标记错题</button>
        <button class="btn sm" data-act="sessionend">结束速览</button>
      </div>`;
    return;
  }

  // 判断题
  if (q.type === 'judge'){
    const mk = (v, label) => {
      let cls = 'opt judge';
      if (answered && feedback){
        if (q.answer[0] === v) cls += ' ok';
        else if (resp[0] === v) cls += ' bad';
      }else if (resp[0] === v) cls += ' sel';
      return `<button class="${cls}" ${answered && !editAfter ? 'disabled' : ''} data-judge="${v}">
        <span class="k">${v === 'T' ? '√' : '×'}</span><span class="v">${label}</span>
        <span class="mk">${answered && feedback ? (q.answer[0] === v ? '✓' : (resp[0] === v ? '✗' : '')) : ''}</span></button>`;
    };
    app.innerHTML = head + `
      <div class="qcard">
        <div class="stem">${rich(q.stem)}</div>
        <div class="opts">${mk('T', '正确')}${mk('F', '错误')}</div>
      </div>
      ${runActionBar(q, answered, resp, false)}
      ${answered && feedback ? expBox(q, resp, correct) : ''}
      <div class="footer-note">已答 ${answeredCount}/${sess.list.length}${sess.limit ? ' · <button class="btn sm" data-act="finish">交卷</button>' : ' · <button class="btn sm" data-act="sessionend">结束本轮</button>'}</div>`;
    return;
  }

  // 填空题
  if (q.type === 'fill'){
    if (editAfter && answered && (!sess.fillDrafts || sess.fillDrafts[q.key] == null)){
      sess.fillDrafts = sess.fillDrafts || {};
      sess.fillDrafts[q.key] = (resp || []).slice();
    }
    const fillAnswered = editAfter ? false : answered;
    app.innerHTML = head + `
      <div class="qcard">
        <div class="stem">${fillStem(q, fillAnswered, resp, feedback)}</div>
        ${editAfter
          ? (hasNumericBlanks(q) ? mathBarHtml() : '') + '<div class="hint-line">交卷前可随时修改；输入会自动保存，改完不必再点提交。</div>'
          : (!answered && hasNumericBlanks(q) ? mathBarHtml() + '<div class="hint-line">数值空可点符号条输入 ² / √ / × / ÷；也可以直接输入数字。</div>' : (!answered ? '<div class="hint-line">答案不区分大小写与全半角；数字答案按数值比较。</div>' : ''))}
      </div>
      ${runActionBar(q, answered, resp, false)}
      ${answered && feedback ? expBox(q, resp, correct) : ''}
      <div class="footer-note">已答 ${answeredCount}/${sess.list.length}${sess.limit ? ' · <button class="btn sm" data-act="finish">交卷</button>' : ' · <button class="btn sm" data-act="sessionend">结束本轮</button>'}</div>`;
    return;
  }

  // 计算 / 综合题（自评）
  if (q.type === 'calc' || q.type === 'short'){
    const waitingSelf = answered && sess.mode === 'exam' && sess.revealMode === 'after' && resp && resp.self == null;
    const revealed = state.reveal || (answered && !waitingSelf);
    const draft = answered ? ((resp && resp.text) || '') : ((sess.drafts && sess.drafts[q.key]) || '');
    const plist = pointList(q);
    const psel = (sess.pointSel && sess.pointSel[q.key]) || [];
    const cov = pointCoverage(q, psel);
    app.innerHTML = head + `
      <div class="qcard">
        ${q.material ? `${materialBox(q)}` : ''}
        ${questionStemBox(q)}
        ${(!answered || waitingSelf) && !revealed ? `
        <div class="essay">
          <textarea class="essayin" placeholder="先自己写下思路或答案，再对照参考答案（不参与判分）">${esc(draft)}</textarea>
          ${essayCountHtml(draft)}
        </div>` : ''}
        ${revealed ? `
        <div class="answerbox yourans">
          <div class="tiny" style="margin-bottom:6px">你的作答</div>
          <div class="body" style="white-space:pre-wrap">${draft ? rich(draft) : '<span class="muted">（未填写）</span>'}</div>
        </div>
        <div class="answerbox">
          <div class="tiny" style="margin-bottom:6px">参考答案</div>
          <div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div>
        </div>
        ${!answered ? (plist.length ? `
        <div class="pointsbox">
          <div class="tiny" style="margin-bottom:6px">勾选你答到的要点</div>
          ${plist.map((p, i) => `<label class="point"><input type="checkbox" name="point" value="${i}" ${psel.indexOf(i) >= 0 ? 'checked' : ''}> <span>${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span></label>`).join('')}
          <div class="row between" style="margin-top:8px"><span class="muted">覆盖 <b id="pointcov">${Math.round(cov * 100)}%</b></span><span id="pointstars">${pointStars(cov)}</span></div>
          <button class="btn primary block" data-act="selfpoints" style="margin-top:8px">提交自评</button>
          <div class="tiny" style="margin-top:6px">覆盖率达到 60% 记为答对；模考按覆盖比例给分。</div>
        </div>` : `
        <div class="ansbar">
          <button class="btn ok grow" data-self="1">我答对了</button>
          <button class="btn danger grow" data-self="0">没答对</button>
        </div>
        <div class="tiny" style="text-align:center;margin-top:8px">自评会计入正确率与错题本</div>`) : ''}` : ''}
      </div>
      ${runActionBar(q, answered, resp, revealed)}
      ${answered && feedback ? expBox(q, resp, correct) : ''}
      <div class="footer-note">已答 ${answeredCount}/${sess.list.length}${sess.limit ? ' · <button class="btn sm" data-act="finish">交卷</button>' : ' · <button class="btn sm" data-act="sessionend">结束本轮</button>'}</div>`;
    return;
  }

  // 普通选择题（单选 / 多选）
  const mg = (answered && q.type === 'multi') ? gradeMulti(q, resp) : null;
  const multiSel = resp.length;
  app.innerHTML = head + `
    <div class="qcard">
      <div class="stem">${rich(q.stem)}</div>
      <div class="opts">${optsHtml}</div>
      ${q.type === 'multi' ? `
      <div class="hint-line">
        多选题<b>选几项都可以直接提交</b>，不必凑满——得分按 <span class="formula">(选对项数 − 选错项数) × 3 ÷ 正确项数</span> 计算：
        <b>拿不准就别多选</b>，选错会扣分；少选只丢一部分分。
      </div>` : ''}
    </div>
    ${runActionBar(q, answered, resp, false)}
    ${answered && feedback ? expBox(q, resp, correct) : ''}
    <div class="footer-note">
      已答 ${answeredCount}/${sess.list.length}${sess.mode === 'quick' ? ' · 连击 ' + (state.combo || 0) : ''}
      ${sess.limit ? ' · <button class="btn sm" data-act="finish">交卷</button>' : ' · <button class="btn sm" data-act="sessionend">结束本轮</button>'}
    </div>`;

  // 计时器
  if (sess.mode === 'quick' && !answered){
    const qsec = sess.quickSec || 15;
    state.qLeft = state.qLeft != null ? state.qLeft : qsec;
    if (!tick || state.quickTimerKey !== q.key){
      state.quickTimerKey = q.key;
      clearInterval(tick);
      tick = setInterval(() => {
        state.qLeft--;
        const el = $('#qtimer'); if (el){ el.textContent = state.qLeft; el.classList.toggle('danger', state.qLeft <= 5); }
        if (state.qLeft <= 0){ clearInterval(tick); tick = null; doAnswer([], true); }
      }, 1000);
    }
  }else { clearInterval(tick); tick = null; state.quickTimerKey = null; }
}

function flashAnswer(q){
  if (q.type === 'fill') return (q.blanks || []).map((b, i) => `<div style="margin-bottom:6px"><b>第 ${i + 1} 空：</b>${rich((b.accept || [])[0] || '')}</div>`).join('');
  if (q.type === 'calc' || q.type === 'short') return '<div class="body" style="white-space:pre-wrap">' + rich(remapLetters(q.answerText || '', opt)) + '</div>';
  if (q.type === 'judge') return '<div class="stem"><b>' + (q.answer[0] === 'T' ? '正确' : '错误') + '</b></div>';
  return q.answer.map(l => { const dl = (S.set.shuffleOpts && opt) ? opt.letterOf[LET.indexOf(l)] : l; return '<div style="margin-bottom:6px"><b>' + dl + '.</b> ' + rich(q.options[LET.indexOf(l)]) + '</div>'; }).join('');
}

/** 输入框宽度：按答案长度估算（中文按 2 个字符宽），避免占位符被长提示撑变形 */
function blankWidth(accept){
  const s = String((accept || [])[0] || '');
  let units = 0;
  for (const ch of s) units += /[\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1;
  return Math.max(8, Math.min(18, units + 3));
}

function hasNumericBlanks(q){
  return (q.blanks || []).some(b => b && b.kind === 'number');
}
function mathBarHtml(){
  const syms = [['x²','²'],['√','√'],['×','×'],['÷','÷'],['(','('],[')',')'],['+','+'],['−','−'],['^','^'],['π','π']];
  return `<div class="mathbar hide" id="mathBar" role="toolbar" aria-label="数学符号">
    <span class="mathbar-label">数值符号</span>
    ${syms.map(([t,v]) => `<button type="button" class="mathbtn" data-math="${esc(v)}">${t}</button>`).join('')}
  </div>`;
}
function showMathBar(el){
  state.mathInput = el;
  const bar = $('#mathBar'); if (bar) bar.classList.remove('hide');
}
function hideMathBar(){
  state.mathInput = null;
  const bar = $('#mathBar'); if (bar) bar.classList.add('hide');
}
function insertMathSymbol(sym){
  let el = state.mathInput;
  if (!el || !el.isConnected){ el = $('.fillin.num'); if (!el) return; state.mathInput = el; }
  el.focus();
  const a = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
  const b = typeof el.selectionEnd === 'number' ? el.selectionEnd : a;
  if (typeof el.setRangeText === 'function') el.setRangeText(sym, a, b, 'end');
  else el.value = el.value.slice(0, a) + sym + el.value.slice(b);
  try {
    if (typeof Event !== 'undefined') el.dispatchEvent(new Event('input', { bubbles: true }));
    else if (document.createEvent){
      const ev = document.createEvent('Event'); ev.initEvent('input', true, true); el.dispatchEvent(ev);
    }
  } catch (_) {}

}

/** 题干里把 {{n}} 替换成输入框 / 已答标记
 *  注意：输入框里只写“第 N 空”，不显示任何提示——占位符里的提示等于直接给答案。 */
function fillStem(q, answered, resp, feedback){
  const src = String(q.stem || '');
  const dvals = (sess && sess.fillDrafts && sess.fillDrafts[q.key]) || [];
  const input = (b, i) => {
    const kind = b.kind || 'auto';
    const cls = 'fillin' + (kind === 'number' ? ' num' : '');
    const im = kind === 'number' ? ' inputmode="decimal"' : '';
    return `<input class="${cls}" value="${esc(dvals[i] || '')}" style="width:${blankWidth(b.accept)}ch" placeholder="第 ${i + 1} 空${kind === 'number' ? ' · 数值' : ''}"${im}>`;
  };
  const g = (answered && feedback) ? gradeFill(q, resp) : null;
  const shown = (b, i) => {
    const val = (resp && resp[i]) || '';
    if (!answered) return input(b, i);
    if (!feedback) return `<span class="blank">${esc(val || '（空）')}</span>`;
    const autoOk = blankOk(val, b.accept, b.kind, b.expr);
    // 人工认可：原题库未改动，但本次被判定为正确；用黄色与自动判对的绿色区分。
    if (g && g.manual && !autoOk) return `<span class="blank manual" title="人工认可（原题库未改动）">${esc(val || '（空）')}</span>`;
    return `<span class="blank ${autoOk ? 'ok' : 'bad'}">${esc(val || '（空）')}</span>`;
  };
  if (!/\{\{\d+\}\}/.test(src)){
    const inputs = (q.blanks || []).map((b, i) => shown(b, i)).join(' ');
    return rich(src) + '<div class="fillrow">' + inputs + '</div>';
  }
  let out = '';
  const parts = src.split(/\{\{(\d+)\}\}/);
  parts.forEach((p, idx) => {
    if (idx % 2 === 0) { out += rich(p); return; }
    const i = Number(p) - 1;
    const b = (q.blanks || [])[i] || { accept: [] };
    out += shown(b, i);
  });
  return out;
}

/* ---- 章节知识卡 ---- */
function knowledgeDirs(c){
  return (c && c.dirs || []).filter(d => !d.pseudo && KNOWLEDGE[d.k]);
}
function examplesForPractice(c, dir){
  return ((c && c.qs) || []).filter(q => q.example
    && (!dir || q.dir === dir)
    && !((c.dirs || []).find(d => d.k === q.dir) || {}).pseudo);
}
/** 刷题页的两个平行辅助入口：知识卡 / 例题。选择方向后自动收窄为“本章”。 */
function knowledgeEntries(c){
  if (!c) return '';
  const dir = state.pickDir || '';
  const ds = knowledgeDirs(c);
  const kdir = dir && KNOWLEDGE[dir] ? dir : '';
  const exs = examplesForPractice(c, dir);
  const tools = [];
  if (ds.length){
    const label = kdir ? '先看本章知识卡' : '先看各章知识卡';
    tools.push(`<button type="button" class="kn-tool" data-act="knowledge" data-dir="${esc(kdir)}" aria-label="${label}">
      <span class="kn-tool-ic" aria-hidden="true">📖</span>
      <span class="kn-tool-tx"><b>${label}</b><small>结论与易错提醒</small></span>
      <span class="kn-tool-arr" aria-hidden="true">›</span>
    </button>`);
  }
  if (exs.length){
    const label = dir ? '先刷本章例题' : '先刷各章例题';
    tools.push(`<button type="button" class="kn-tool" data-act="knowledge-examples" data-dir="${esc(dir)}" aria-label="${label}">
      <span class="kn-tool-ic" aria-hidden="true">📝</span>
      <span class="kn-tool-tx"><b>${label}</b><small>${exs.length} 道 · 集中练</small></span>
      <span class="kn-tool-arr" aria-hidden="true">›</span>
    </button>`);
  }
  if (!tools.length) return '';
  return `<div class="kn-tools${tools.length === 1 ? ' one' : ''}">${tools.join('')}</div>`;
}
function knowledgeLink(q){
  if (!q || !KNOWLEDGE[q.dir]) return '';
  return `<div class="kn-link"><button class="btn sm" data-act="knowledge" data-dir="${esc(q.dir)}">📖 回看本章知识点</button></div>`;
}
function openKnowledge(dir){
  const c = curCourse();
  let ds = dir ? [dir] : knowledgeDirs(c).map(d => d.k);
  ds = ds.filter(k => KNOWLEDGE[k]);
  if (!ds.length) return toast('当前课程暂无知识卡');
  const html = ds.map(k => {
    const d = (c.dirs || []).find(x => x.k === k) || { k, icon: '📄', name: k, short: k };
    const info = KNOWLEDGE[k] || {};
    const cards = (info.cards || []).map(card => `<div class="kn-card">
      <div class="kn-card-title">${esc(card.title || '')}</div>
      ${(card.points || []).length ? `<ul class="kn-points">${card.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
      ${(card.mistakes || []).length ? `<div class="kn-mistakes"><b>易错提醒</b>${card.mistakes.map(m => `<div>· ${esc(m)}</div>`).join('')}</div>` : ''}
    </div>`).join('');
    const exs = c.qs.filter(q => q.dir === k && q.example);
    const exHtml = exs.length ? `<div class="kn-ex"><div class="row between"><b>本章例题（${exs.length}）</b><button class="btn sm" data-act="knowledge-examples" data-dir="${k}">先刷例题</button></div>
      <div class="tiny" style="margin-top:6px">例题已收录在对应章节：可在「先刷例题」集中练，非真题例题不进入日常抽题池。</div>
      ${exs.slice(0, 6).map(q => `<div class="kn-exrow"><span class="grow">${esc(String(q.stem || '').replace(/\n/g, ' ').slice(0, 80))}${String(q.stem || '').length > 80 ? '…' : ''}</span><button class="btn sm" data-act="searchdetail" data-key="${esc(q.key)}">看解析</button></div>`).join('')}
      ${exs.length > 6 ? `<div class="tiny">还有 ${exs.length - 6} 道例题，点「先刷例题」可看全部。</div>` : ''}
    </div>` : '';
    return `<div class="kn-chapter"><h3>${d.icon} ${esc(info.title || d.name)}${info.subtitle ? '<span class="tiny"> · ' + esc(info.subtitle) + '</span>' : ''}</h3>${cards}${exHtml}</div>`;
  }).join('');
  modal(dir ? '本章知识卡' : '各章知识卡', `<div class="kn-wrap">${html}</div><div class="tiny" style="margin-top:10px;color:var(--sub)">依据睿科课程知识点与本地解析整理，用于考前快速回顾。</div><div class="btnrow" style="margin-top:10px"><button class="btn primary grow" data-close="1">看完了</button></div>`);
}

/* ---- 我的笔记下方：答题记录 ---- */
function histWhen(ts){
  const d = new Date(ts), now = new Date();
  if (isNaN(d.getTime())) return '';
  const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const n0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((n0 - d0) / 86400000);
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  if (diff <= 0) return '今天 ' + hm;
  if (diff === 1) return '昨天 ' + hm;
  if (diff === 2) return '前天 ' + hm;
  if (diff === 3) return '三天前 ' + hm;
  const md = (d.getMonth() + 1) + '月' + d.getDate() + '日';
  return (d.getFullYear() === now.getFullYear() ? md : d.getFullYear() + '年' + md) + ' ' + hm;
}
function histOutcome(q, h){
  if (!h) return {cls:'bad', label:'错误'};
  if (h.ok) return {cls:'ok', label:'完全正确'};
  const ans = h.answer || {};
  if (q.type === 'multi'){
    const mg = gradeMulti(q, ans.picked || []);
    if (mg.score > 0) return {cls:'warn', label:'部分正确'};
  }
  if (q.type === 'fill'){
    const g = gradeFill(q, ans.values || []);
    if (g.hits.some(Boolean)) return {cls:'warn', label:'部分正确'};
  }
  if (q.type === 'calc' || q.type === 'short'){
    if (typeof ans.coverage === 'number' && ans.coverage > 0) return {cls:'warn', label:'部分正确'};
  }
  return {cls:'bad', label:'错误'};
}
function histAnswerHtml(q, h){
  const ans = h && h.answer;
  if (!ans) return '<span class="muted">未记录作答内容</span>';
  if (q.type === 'single' || q.type === 'multi'){
    const picked = ans.picked || [];
    if (!picked.length) return '<span class="muted">未作答</span>';
    return picked.map(L => {
      const i = LET.indexOf(L), t = q.options && q.options[i];
      return '<div class="histopt"><b>' + esc(L) + '.</b> ' + rich(t || '') + '</div>';
    }).join('');
  }
  if (q.type === 'judge') return '<b>' + (ans.picked && ans.picked[0] === 'T' ? '正确' : '错误') + '</b>';
  if (q.type === 'fill'){
    const vals = ans.values || [];
    return (q.blanks || []).map((b, i) => '<div>第 ' + (i + 1) + ' 空：<b>' + esc(vals[i] || '空') + '</b><span class="muted">（参考：' + rich((b.accept || [])[0] || '') + '）</span></div>').join('');
  }
  const txt = (ans.text || '').trim();
  if (!txt) return '<span class="muted">未填写作答内容</span>';
  return '<div class="histessay">' + esc(txt).replace(/\n/g, '<br>') + '</div>';
}
function historyBox(q, opt){
  const rows = (S.history || []).filter(h => h && h.id === q.key).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!rows.length) return '';
  const latest = rows[0];
  const lo = histOutcome(q, latest);
  const modeName = m => ({practice:'练习', exam:'模考', quick:'极速', flash:'闪记', seq:'练习', overview:'速览'})[m] || '';
  const items = rows.map((h, idx) => {
    const o = histOutcome(q, h);
    const open = o.cls === 'ok' ? '' : ' open';
    return `<details class="histitem ${o.cls}"${open}>
      <summary><span class="histdot ${o.cls}"></span><span class="histwhen">${esc(histWhen(h.at))}</span><span class="histbadge ${o.cls}">${o.label}</span>${h.override ? '<span class="manualmark">人工认可</span>' : ''}<span class="histmeta">第 ${rows.length - idx} 次${modeName(h.mode) ? ' · ' + modeName(h.mode) : ''}</span></summary>
      <div class="histbody"><div class="histlabel">你的答案</div>${histAnswerHtml(q, h)}</div>
    </details>`;
  }).join('');
  return `<section class="histbox" aria-label="本题作答记录">
    <div class="histhead"><b>本题作答记录</b><span class="muted">共 ${rows.length} 次</span></div>
    <div class="histlast"><span class="muted">上次答题</span><span class="histbadge ${lo.cls}">${lo.label}</span><span class="muted">${esc(histWhen(latest.at))}</span></div>
    <div class="histlist">${items}</div>
  </section>`;
}
function noteBox(q){
  const v = (S.notes && S.notes[q.key]) || '';
  return `<details class="acc" style="margin-top:10px"><summary>我的笔记${v ? ' · 已记录' : ''}</summary><div class="in">
    <textarea class="notein" id="notebox" placeholder="记下易错点、记忆口诀、老师强调的内容……">${esc(v)}</textarea>
    <div class="btnrow" style="margin-top:8px"><button class="btn sm primary" data-act="savenote">保存笔记</button></div>
  </div></details>`;
}
/** 解析区：各题型通用的反馈卡片 */
function expBox(q, resp, correct){
  let detail = '';
  if (q.type === 'multi'){
    const mg = gradeMulti(q, resp || []);
    detail = `<div class="score-line ${correct ? 'ok' : (mg.partial ? 'warn' : 'bad')}">
      本题得分 <b>${fmtScore(mg.score * 3)}</b> / 3 分
      <span class="tiny">（选对 ${mg.a} 项、选错 ${mg.b} 项、正确项共 ${mg.n} 项：( ${mg.a} − ${mg.b} ) × 3 ÷ ${mg.n} = ${fmtScore(mg.score * 3)}）</span>
      ${mg.partial ? '<span class="tiny">💡 少选了正确选项，所以拿的是部分分。</span>' : ''}
      ${mg.b > 0 ? '<span class="tiny">💡 多选了错误选项，每题会被倒扣分。</span>' : ''}
    </div>`;
  }
  if (q.type === 'fill'){
    const g = gradeFill(q, resp);
    detail = `<div class="score-line ${g.ok ? 'ok' : 'warn'}">
      本题得分 <b>${g.hits.filter(Boolean).length}</b> / ${g.n} 分
      <div class="tiny">${(q.blanks || []).map((b, i) => `第 ${i + 1} 空：${g.hits[i] ? '✓' : '✗'} 你的答案「${esc(resp[i] || '空')}」 · 参考答案「${rich((b.accept || [])[0] || '')}」`).join('<br>')}</div>
      ${g.manual ? '<div class="tiny" style="margin-top:4px">已按你此前标记为正确的填写判定（原题库未改动）。</div>' : ''}
    </div>`;
  }
  if (q.type === 'calc' || q.type === 'short'){
    const cov = resp && typeof resp.coverage === 'number' ? Math.round(resp.coverage * 100) : null;
    detail = `<div class="score-line ${correct ? 'ok' : 'bad'}">自评：<b>${correct ? '答对' : '答错'}</b>${cov != null ? ' · 覆盖 ' + cov + '%' : ''}${correct ? '' : ' · 已加入错题本'}</div>`;
  }
  return `
    <div class="exp ${correct ? 'ok' : 'bad'}">
      <div class="top"><span class="res">${correct ? '✅' : '❌'}</span>
        <span>${correct ? '回答正确' : '回答错误'}</span>
        <span class="grow"></span>
        <span class="muted">正确答案：<b>${rich(answerLabel(q, opt))}</b></span>
      </div>
      ${detail}
      ${q.type === 'fill' && !correct && sess && sess.mode !== 'exam' ? `<div class="overridebar"><button class="btn sm primary" data-act="fillaccept">将本次填写答案记为正确</button><div class="tiny">不改原题库；以后相同填写会自动判对，并在答题日志标注“人工认可”。同一题可继续标记其他可接受写法（例如多个无序空的不同排列），每种写法会保留为独立的“人工认可”记录。</div></div>` : ''}
      <div class="body">${rich(remapLetters(q.explain, opt))}</div>
      ${q.tags && q.tags.length ? `<div class="tags">${q.tags.map(t => '<span class="chip">' + esc(t) + '</span>').join('')}</div>` : ''}
      <div class="src">
        <span class="chip ${q.source.type === 'exam' ? 'warn' : (q.source.type === 'web' ? 'on' : '')}">
          ${q.source.type === 'exam' ? '往年真题' : q.source.type === 'web' ? '公开题目改写' : (q.source.type === 'course' ? '课程课件' : '按考纲原创')}
        </span>
        ${q.source.ref ? '<span class="tiny">' + esc(q.source.ref) + '</span>' : ''}
        ${q.source.url ? '<a href="' + esc(q.source.url) + '" target="_blank" rel="noopener noreferrer">来源链接 ↗</a>' : ''}
      </div>
      ${knowledgeLink(q)}
      ${noteBox(q)}
      ${historyBox(q, opt)}
    </div>`;
}

/* ---- 作答处理 ---- */
/** 交卷后统一评分/显示答案的模考：选择题（含多选/判断/填空）在交卷前可反复修改，不提前记历史。
 *  正式记录/历史在交卷时一次性按最终答案写入（见 syncAfterExamFillDrafts / collectAfterExamObjective）。 */
function isAfterExamEditable(){
  return !!(sess && sess.mode === 'exam' && sess.revealMode === 'after' && sess.phase !== 'grading');
}
/** 记录/修改一道交卷后模式客观题的当前答案；作答时间记在 ansSec 里，交卷时用最后一次修改时间。 */
function afterExamMark(q, resp){
  if (!sess || !q) return;
  const arr = Array.isArray(resp) ? resp.slice() : resp;
  sess.ansSec = sess.ansSec || {};
  sess.ansSec[q.key] = Math.min(300, Math.round((Date.now() - (sess.t0 || Date.now())) / 1000));
  const empty = !arr || (Array.isArray(arr) && (!arr.length || arr.every(v => !String(v == null ? '' : v).trim())));
  if (empty){
    delete sess.answers[q.key];
    delete sess.correct[q.key];
  }else{
    sess.answers[q.key] = arr;
    sess.correct[q.key] = isCorrect(q, arr);
  }
  saveExamSession();
}
/** 交卷时把填空输入框里的最新内容同步成最终答案（避免改了输入框却没点“更新答案”而丢改动）。 */
function syncAfterExamFillDrafts(s){
  if (!s || s.revealMode !== 'after' || !s.fillDrafts) return;
  s.list.forEach(q => {
    if (q.type !== 'fill') return;
    const dv = s.fillDrafts[q.key];
    if (dv == null) return;
    const vals = dv.map(v => String(v == null ? '' : v));
    if (vals.every(v => !v.trim())){
      delete s.answers[q.key]; delete s.correct[q.key];
    }else{
      s.answers[q.key] = vals;
      s.correct[q.key] = isCorrect(q, vals);
    }
  });
}
/** 交卷后模式：交卷时把最终客观题答案一次性写入历史与 pending（统计/错题本只按最终答案计）。 */
function collectAfterExamObjective(s){
  if (!s || s.revealMode !== 'after') return;
  s.pending = s.pending || [];
  const seen = new Set(s.pending.map(p => p.id));
  s.list.forEach(q => {
    if (!SEQ_OBJ_TYPES.has(q.type) || s.answers[q.key] == null) return;
    const resp = s.answers[q.key];
    const correct = isCorrect(q, resp);
    s.correct[q.key] = correct;
    if (seen.has(q.key)){
      // 兼容升级前已作答的 after 模考会话：旧版在答题时就写了 pending/history；
      // 若用户升级后改了答案，这里同步为最终答案，避免历史/统计与报告不一致。
      const old = s.pending.find(p => p.id === q.key);
      if (old){
        old.correct = correct;
        if (Array.isArray(S.history)){
          for (let i = S.history.length - 1; i >= 0; i--){
            const h = S.history[i];
            if (h.id === q.key && h.mode === 'exam'){
              h.ok = correct;
              h.answer = answerSnapshot(q, resp);
              break;
            }
          }
        }
      }
      return;
    }
    const sec = (s.ansSec && s.ansSec[q.key]) || 0;
    recordHistory(q, correct, sec, 'exam', resp);
    s.pending.push({ id: q.key, correct, sec });
    seen.add(q.key);
  });
}
function doAnswer(resp, timeout){
  if (!sess) return;
  const q = sess.list[sess.i];
  if (!q) return;
  if (isAfterExamEditable() && SEQ_OBJ_TYPES.has(q.type)){
    afterExamMark(q, resp);
    state.reveal = false;
    renderRun(); chrome();
    return;
  }
  if (sess.answers[q.key] != null) return;
  sess.answers[q.key] = resp;
  const ok = isCorrect(q, resp);
  sess.correct[q.key] = ok;
  const sec = sess.mode === 'quick' ? (sess.quickSec || 15) : Math.min(300, Math.round((Date.now() - sess.t0) / 1000));
  sess.t0 = Date.now();
  if (sess.mode !== 'exam'){ recordAnswer(q, ok, sec, null, resp); savePracticeSession(); }
  else { sess.pending = sess.pending || []; sess.pending.push({ id: q.key, correct: ok, sec }); recordHistory(q, ok, sec, 'exam', resp); saveExamSession(); }

  if (sess.mode === 'quick'){
    state.combo = ok ? (state.combo || 0) + 1 : 0;
    state.comboBest = Math.max(state.comboBest || 0, state.combo);
  }
  if (timeout) toast('⏰ 超时，本题判错');
  else if (ok && sess.mode !== 'exam') beep(ok);

  if (sess.mode === 'seq' && sess.seqKey && !sess.seqUnseen){
    const total = sess.seqTotal || sess.list.length;
    S.pos[sess.seqKey] = Math.min(sess.seqOff + sess.i + 1, total); save();
  }

  renderRun(); chrome();
  if (ok && S.set.autoNext && sess.mode !== 'exam' && resp.length && sess.i < sess.list.length - 1){
    setTimeout(() => { if (sess && sess.list[sess.i] && sess.list[sess.i].key === q.key){ nextQ(1); } }, S.set.autoDelay);
  }
}
function gotoQuestion(ni){
  if (!sess || !sess.list.length) return;
  if (ni < 0 || ni >= sess.list.length) return;
  if (!canJumpForwardTo(ni)){
    toast(navBlockedMsg());
    return;
  }
  captureDraft();
  const q = sess.list[sess.i];
  if (q && sess.mode === 'exam' && sess.revealMode === 'after' && (q.type === 'calc' || q.type === 'short')){
    const prev = sess.answers[q.key];
    if (!prev || prev.self == null){
      sess.answers[q.key] = { text: (sess.drafts && sess.drafts[q.key]) || (prev && prev.text) || '', self: null };
      sess.correct[q.key] = false;
    }
  }
  sess.i = ni;
  sess.t0 = Date.now();
  state.flashFlip = false;
  state.reveal = false;
  state.qLeft = sess.quickSec || 15;
  state.quickTimerKey = null;
  if (sess.mode === 'exam') saveExamSession(); else savePracticeSession();
  clearInterval(tick);
  renderRun();
  chrome();
  window.scrollTo(0, 0);
}
function nextQ(d){
  if (!sess || !sess.list.length) return;
  if (d > 0 && navForwardLocked()){
    toast(navBlockedMsg());
    return;
  }
  const ni = sess.i + d;
  if (ni < 0) return;
  if (ni >= sess.list.length){
    if (sess.mode === 'exam'){ finishExam(); return; }
    if (sess.mode === 'remember' || sess.mode === 'overview'){ showReviewEnd(); return; }
    showSessionEnd(); return;
  }
  gotoQuestion(ni);
}

/* ---- 提示音 ---- */
let actx = null;
function beep(ok){
  if (!S.set.sound) return;
  try{
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = ok ? 880 : 320;
    g.gain.value = 0.05;
    o.connect(g); g.connect(actx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.12);
    o.stop(actx.currentTime + 0.13);
  }catch(e){}
}

/* ---- 本轮小结 ---- */
function showSessionEnd(){
  stopTimers();
  const m0 = $('.modal'); if (m0) m0.remove();
  clearPracticeSession();
  const list = sess.list;
  const done = list.filter(q => sess.answers[q.key] != null);
  const ok = done.filter(q => sess.correct[q.key]);
  const sec = Math.round((Date.now() - sess.started) / 1000);
  const wrongs = done.filter(q => !sess.correct[q.key]);
  const html = `
  <div class="score-hero" style="margin-top:14px">
    <div class="num">${ok.length}<small> / ${done.length}</small></div>
    <div class="grade">正确率 ${done.length ? Math.round(ok.length / done.length * 100) : 0}%</div>
    <div class="muted" style="margin-top:6px">用时 ${fmtClock(sec)} · 平均 ${done.length ? (sec / done.length).toFixed(1) : 0} 秒/题</div>
    ${sess.mode === 'quick' ? '<div class="chip warn" style="margin-top:10px">最高连击 ' + (state.comboBest || 0) + '</div>' : ''}
  </div>
  <div class="card">
    <div class="grid3">
      <div><b>${ok.length}</b><span>答对</span></div>
      <div><b>${wrongs.length}</b><span>答错</span></div>
      <div><b>${wrongKeys().length}</b><span>错题本累计</span></div>
    </div>
    ${wrongs.length ? `<div class="sec-title" style="margin-top:16px">本轮错题</div>
      <div class="list">${wrongs.map(q => `<button class="li" data-open="${q.key}">
        <div class="no">错</div><div class="grow">${rich(q.stem || q.id)}<div class="tiny">${dirOf(q).short} · 你的答案 ${esc(String(userAnswerText(q, sess.answers[q.key])).slice(0, 80))} · 正确答案 ${rich(answerTextOf(q))}</div></div>
        <div class="chip">看解析</div></button>`).join('')}</div>` : '<div class="empty" style="padding:22px">全部答对，太棒了 🎉</div>'}
  </div>
  <div class="btnrow">
    <button class="btn primary grow" data-go="practice">继续刷题</button>
    <button class="btn grow" data-act="reviewwrong">立即复习错题</button>
    <button class="btn grow" data-go="home">返回首页</button>
  </div>`;
  view = 'run'; sess.i = sess.list.length; $('#app').innerHTML = html; chrome();
  window.scrollTo(0, 0);
}

/* ============ 模考 ============ */
function startExamTimer(){
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!sess || sess.mode !== 'exam') return stopTimers();
    const l = sess.limit - (Date.now() - (sess.t0all || sess.started)) / 1000;
    const el = $('#examtimer');
    if (el){ el.textContent = fmtClock(l); el.classList.toggle('warn', l < 300); el.classList.toggle('danger', l < 60); }
    if (l <= 0) finishExam(true);
  }, 1000);
}
function hasPendingSelf(s){
  return (s.list || []).some(q => (q.type === 'calc' || q.type === 'short')
    && (!s.answers[q.key] || s.answers[q.key].self == null));
}
function finishExam(auto){
  stopTimers();
  if (!sess || sess.mode !== 'exam') return;
  if (!auto && !confirm('确定交卷？未作答的题目按 0 分计。')){ startExamTimer(); return; }
  const m0 = $('.modal'); if (m0) m0.remove();
  captureDraft();
  const s = sess;
  if (s.revealMode === 'after'){
    syncAfterExamFillDrafts(s);
    collectAfterExamObjective(s);
  }
  const cur = s.list[s.i];
  if (cur && s.revealMode === 'after' && (cur.type === 'calc' || cur.type === 'short')){
    const prev = s.answers[cur.key];
    if (!prev || prev.self == null) s.answers[cur.key] = { text: (s.drafts && s.drafts[cur.key]) || '', self: null };
  }
  if (s.revealMode === 'after' && hasPendingSelf(s)){
    s.phase = 'grading';
    state.gradeIndex = 0;
    saveExamSession();
    renderExamGrade();
    return;
  }
  sess = null;
  clearExamSession();
  finalizeExam(s);
}
function finalizeExam(s){
  s.phase = null;
  let raw = 0, correctN = 0;
  const rows = [];
  s.list.forEach(q => {
    const resp = s.answers[q.key] != null ? s.answers[q.key] : (q.type === 'fill' ? [] : []);
    const pts = s.pts[q.key] || 1;
    const got = scoreOf(q, resp, pts);
    raw += got;
    const ok = isCorrect(q, resp);
    if (ok) correctN++;
    const isSelf = (q.type === 'calc' || q.type === 'short');
    const dl = s.disp && s.disp[q.key];
    let pickedDisp = (!isSelf && Array.isArray(resp) && dl) ? resp.map(L => { const i = LET.indexOf(L); return i >= 0 && dl[i] ? dl[i] : L; }) : (isSelf ? [] : resp);
    if (q.type === 'judge' && Array.isArray(pickedDisp)) pickedDisp = pickedDisp.map(v => v === 'T' ? '正确' : v === 'F' ? '错误' : v);
    const ansDisp = (dl && q.type !== 'fill') ? answerLabel(q, { letterOf: dl }) : answerTextOf(q);
    rows.push({ id: q.key, picked: resp, dPicked: pickedDisp, dAns: ansDisp, ok, score: got, full: pts, type: q.type, text: (resp && resp.text) || '', sec: (s.secOf && s.secOf[q.key]) || 'all' });
  });
  const secDefs = (s.sections && s.sections.length) ? s.sections : [{ key: 'all', name: '全卷', cap: null, order: 0 }];
  const secResults = secDefs.map(sec => {
    const rs = rows.filter(r => r.sec === sec.key);
    const secRaw = rs.reduce((a, r) => a + r.score, 0);
    const secFull = sec.cap != null ? sec.cap : rs.reduce((a, r) => a + r.full, 0);
    const secScore = sec.cap != null ? Math.max(0, Math.min(sec.cap, secRaw)) : secRaw;
    return { key: sec.key, name: sec.name, cap: sec.cap, n: rs.length, raw: +secRaw.toFixed(2), got: +secScore.toFixed(2), full: secFull };
  });
  const score = secResults.reduce((a, x) => a + x.got, 0);
  const full = secResults.reduce((a, x) => a + x.full, 0);
  const realScore = Math.round(score * 100) / 100;
  const sec = Math.round((Date.now() - (s.t0all || s.started)) / 1000);
  const rep = {
    at: Date.now(), course: s.course, count: s.list.length, score: realScore, raw: +raw.toFixed(2), full: full,
    sections: secResults,
    blueprint: (s.examCfg && s.examCfg.blueprint) || null,
    correct: correctN, sec, rows,
    byDir: (COURSE_MAP[s.course].dirs || []).filter(d => !d.pseudo).map(d => {
      const rs = rows.filter(r => BY_KEY[r.id].dir === d.k);
      const got = rs.reduce((a, r) => a + r.score, 0), tot = rs.reduce((a, r) => a + r.full, 0);
      return { k: d.k, got: +got.toFixed(2), tot, n: rs.length, acc: rs.length ? rs.filter(r => r.ok).length / rs.length : 0 };
    }).filter(b => b.n)
  };
  recordBulk(s.pending || [], 'exam', true);
  S.exam.unshift(rep); if (S.exam.length > 30) S.exam.length = 30;
  save(true);
  renderExamReport(rep);
}
function renderExamGrade(){
  const s = sess;
  if (!s){ go('exam'); return; }
  const list = s.list.filter(q => q.type === 'calc' || q.type === 'short');
  const i = Math.max(0, Math.min(list.length, state.gradeIndex || 0));
  if (i >= list.length){
    sess = null; clearExamSession(); finalizeExam(s); return;
  }
  const q = list[i];
  const resp = s.answers[q.key] || { text: (s.drafts && s.drafts[q.key]) || '' };
  const plist = pointList(q);
  const psel = (s.pointSel && s.pointSel[q.key]) || [];
  const cov = pointCoverage(q, psel);
  $('#app').innerHTML = `
    <h2 class="big" style="margin-top:14px">📝 交卷后自评</h2>
    <div class="muted">主观题第 ${i + 1}/${list.length} 题 · 自评完成后生成最终报告</div>
    <div class="qcard" style="margin-top:10px">
      ${q.material ? `${materialBox(q)}` : ''}
      ${questionStemBox(q)}
      <div class="answerbox yourans"><div class="tiny" style="margin-bottom:6px">你的作答</div><div class="body" style="white-space:pre-wrap">${resp.text ? rich(resp.text) : '<span class="muted">（未填写）</span>'}</div></div>
      <div class="answerbox"><div class="tiny" style="margin-bottom:6px">参考答案</div><div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div></div>
      ${plist.length ? `<div class="pointsbox"><div class="tiny" style="margin-bottom:6px">勾选你答到的要点</div>
        ${plist.map((p, j) => `<label class="point"><input type="checkbox" name="gradepoint" value="${j}" ${psel.indexOf(j) >= 0 ? 'checked' : ''}> <span>${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span></label>`).join('')}
        <div class="tiny" style="margin-top:8px">覆盖 <b id="gradecov">${Math.round(cov * 100)}%</b> · <span id="gradestars">${pointStars(cov)}</span></div>
      </div>` : ''}
      <div class="ansbar">
        ${plist.length ? '<button class="btn primary grow" data-act="gradeself">保存自评</button>' : '<button class="btn ok grow" data-act="gradeself" data-gradeok="1">我答对了</button><button class="btn danger grow" data-act="gradeself" data-gradeok="0">没答对</button>'}
      </div>
    </div>`;
  view = 'run'; chrome(); window.scrollTo(0, 0);
}
function renderExamReport(rep){
  const pct = rep.full ? rep.score / rep.full : 0;
  const grade = pct >= .9 ? '优秀' : pct >= .75 ? '良好' : pct >= .6 ? '及格' : '需要加强';
  const gcolor = pct >= .75 ? 'var(--ok)' : pct >= .6 ? 'var(--warn)' : 'var(--bad)';
  const wrongs = rep.rows.filter(r => !r.ok);
  $('#app').innerHTML = `
  <div class="score-hero" style="margin-top:14px">
    <div class="num" style="color:${gcolor}">${fmtScore(rep.score)}<small> / ${rep.full}</small></div>
    <div class="grade" style="color:${gcolor}">${grade} · ${Math.round(pct * 100)}%</div>
    <div class="muted" style="margin-top:4px">${new Date(rep.at).toLocaleString('zh-CN')}</div>
    <div class="grid3" style="margin-top:16px">
      <div><b>${rep.correct}/${rep.count}</b><span>完全答对</span></div>
      <div><b>${fmtClock(rep.sec)}</b><span>总用时</span></div>
      <div><b>${wrongs.length}</b><span>错题数</span></div>
    </div>
  </div>
  ${rep.blueprint ? `
  <div class="sec-title">本次卷型</div>
  <div class="card">
    ${rep.blueprint.map(b => `<div class="row between" style="padding:5px 0"><span>${esc(b.sectionName || TYPE_LABEL[b.type] || b.type)}</span><span class="muted">${b.n} 题 × ${b.pts} 分${b.cap != null ? '（上限 ' + b.cap + ' 分）' : ''}</span></div>`).join('')}
  </div>` : ''}
  ${(rep.sections && rep.sections.length) ? `
  <div class="sec-title">试卷结构</div>
  <div class="card">
    ${rep.sections.map(x => `<div class="dbar">
      <div class="nm">${esc(x.name || '全卷')}</div>
      <div class="bar"><i style="width:${x.full ? Math.max(0, Math.min(100, x.got / x.full * 100)).toFixed(1) : 0}%;background:${x.full && x.got / x.full >= .75 ? 'var(--ok)' : x.full && x.got / x.full >= .5 ? 'var(--warn)' : 'var(--bad)'}"></i></div>
      <div class="pc">${fmtScore(x.got)}/${x.full}</div>
    </div>`).join('')}
    ${rep.sections.some(x => x.cap != null) ? '<div class="tiny" style="margin-top:8px">带“上限”的部分先累加原始分，再钳制在该部分满分范围内。</div>' : ''}
  </div>` : ''}
  <div class="sec-title">各方向表现（得分型）</div>
  <div class="card">
    ${rep.byDir.map(b => {
      const d = DIRMAP[rep.course + ':' + b.k] || DIR_OTHER;
      const p = b.tot ? b.got / b.tot : 0;
      return `<div class="dbar">
        <div class="nm">${d.icon} ${esc(d.short)}</div>
        <div class="bar"><i style="width:${Math.max(0, Math.min(100, p * 100)).toFixed(1)}%;background:${p >= .75 ? 'var(--ok)' : p >= .5 ? 'var(--warn)' : 'var(--bad)'}"></i></div>
        <div class="pc">${fmtScore(b.got)}/${b.tot}</div>
      </div>`;
    }).join('')}
    <div class="tiny" style="margin-top:10px">多选按 (选对项数 − 选错项数) × 3 ÷ 正确选项数 计分；填空按空给分；判断/单选答对得满分；计算/综合按自评结果计分，未作答按 0 分。</div>
  </div>
  ${wrongs.length ? `
  <div class="sec-title">错题回顾（${wrongs.length}）</div>
  <div class="list">
    ${wrongs.map(r => { const q = BY_KEY[r.id]; return `<button class="li" data-open="${r.id}">
      <div class="no" style="color:var(--bad)">${fmtScore(r.score)}</div>
      <div class="grow">${rich(q.stem || q.id)}
        <div class="tiny">你的答案 ${q.type === 'fill' ? (r.picked || []).join(' / ') || '未答' : (q.type === 'calc' || q.type === 'short') ? (r.text ? esc(String(r.text).slice(0, 100)) : '未填写') : (r.dPicked || r.picked || []).join('') || '未答'} · 正确答案 ${rich(r.dAns || answerTextOf(q))} · ${dirOf(q).short}</div></div>
      <div class="chip">解析</div></button>`; }).join('')}
  </div>` : '<div class="empty"><span class="ic">🏆</span>全卷无错，状态极佳！</div>'}
  <div class="btnrow" style="margin-top:16px">
    <button class="btn primary grow" data-start="exam">再考一次</button>
    <button class="btn grow" data-act="reviewwrong">复习错题</button>
    <button class="btn grow" data-go="home">回首页</button>
  </div>`;
  view = 'run'; window.scrollTo(0, 0); chrome();
}

/* ============ 答题卡 ============ */
function openSheet(){
  if (!sess) return;
  if (sess.mode === 'quick'){ toast('极速抢答模式不能使用答题卡'); return; }
  const frontier = firstUnansweredIndex();
  const body = sess.list.map((q, i) => {
    const a = sess.answers[q.key];
    let cls = 'done';
    if (a != null) cls = sess.correct[q.key] ? 'ok' : 'bad';
    if (i === sess.i) cls += ' cur';
    const blocked = !canJumpForwardTo(i);
    return `<button class="${cls}" data-jump="${i}" ${blocked ? 'disabled title="先完成第 ' + (frontier + 1) + ' 题"' : ''}>${i + 1}</button>`;
  }).join('');
  const hasBlockedCell = sess.list.some((_, i) => !canJumpForwardTo(i));
  const sheetHint = hasBlockedCell && !freeNavMode(sess.mode)
    ? `先完成第 ${frontier + 1} 题，再跳到后面的题；前面的题可回看。模考可自由跳题。`
    : '';
  modal('答题卡', `
    <div class="tiny" style="margin-bottom:10px">共 ${sess.list.length} 题 · 已答 ${sess.list.filter(q => sess.answers[q.key] != null).length} 题</div>
    ${sheetHint ? `<div class="tiny" style="margin-bottom:8px">${sheetHint}</div>` : ''}
    <div class="sheet">${body}</div>
    <div class="btnrow" style="margin-top:14px">
      <button class="btn grow" data-close="1">继续答题</button>
      ${sess.mode === 'exam' ? '<button class="btn primary grow" data-act="finish">交卷</button>' : '<button class="btn primary grow" data-act="sessionend">结束本轮</button>'}
    </div>`);
}
function modal(title, html){
  const old = $('.modal'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'modal';
  el.innerHTML = `<div class="sheetmodal"><div class="row between" style="margin-bottom:12px"><h3>${title}</h3><button class="icon-btn" data-close="1">✕</button></div>${html}</div>`;
  el.addEventListener('click', e => { if (e.target === el) el.remove(); });
  document.body.appendChild(el);
}

/* ============ 单题详情 ============ */
function openQuestion(key){
  const q = BY_KEY[key];
  if (!q) return;
  const m = $('.modal'); if (m) m.remove();
  state.openedFrom = view;
  sess = { mode: 'single', list: [q], i: 0, answers: {}, picked: {}, correct: {}, started: Date.now(), t0: Date.now(), limit: 0, pts: {} };
  opt = null; view = 'run'; state.flashFlip = false; state.reveal = false;
  render(); window.scrollTo(0, 0);
  toast('这是复习模式，退回可回到原列表');
}
function openHistoryQuestion(key){
  const q = BY_KEY[key];
  if (!q) return;
  const box = historyBox(q);
  modal('本题作答记录', `
    <div class="stem" style="margin-bottom:10px">${rich(q.stem || q.id)}</div>
    ${box || '<div class="empty" style="padding:16px">这道题还没有作答记录</div>'}
    <div class="btnrow" style="margin-top:12px">
      <button class="btn primary grow" data-open="${esc(key)}">打开题目</button>
      <button class="btn grow" data-close="1">关闭</button>
    </div>`);
}

function backFromReview(){
  if (state.openedFrom && state.openedFrom !== 'run'){ view = state.openedFrom; sess = null; render(); }
  else go('home');
  state.openedFrom = null;
}

/* ============ 课程切换 ============ */
function setCourse(id){
  if (!COURSE_MAP[id] || id === S.course) return;
  if (sess && view === 'run' && !confirm('切换课程会结束当前练习（进度已自动保存），确定切换？')) return;
  if (view === 'run') stopTimers();
  sess = null;
  S.course = id;
  state.pickDir = '';
  state.pickMode = (id === 'xigai') ? 'remember' : 'seq';
  state.searchPicked = {};
  state.reveal = false;
  const c = COURSE_MAP[id];
  state.examMinutes = (c.exam && c.exam.minutes) || 35;
  state.examCount = (c.exam && c.exam.count) || 35;
  save(true); applyTheme();
  go('home');
  toast(c.icon + ' 已切换到「' + c.short + '」');
}
function openCourseModal(){
  modal('切换课程', `
    <div class="list">
      ${COURSES.map(c => {
        const o = overall(c.id);
        return `<button class="li" data-course="${c.id}" style="${c.id === S.course ? 'border-color:var(--brand)' : ''}">
          <div class="no" style="background:${c.color}22;color:${c.color}">${c.icon}</div>
          <div class="grow"><b>${esc(c.name)}</b><div class="tiny">${c.qs.length} 题 · 已练 ${o.seen} · 正确率 ${o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—'}</div></div>
          <div class="chip ${c.id === S.course ? 'on' : ''}">${c.id === S.course ? '当前' : '切换'}</div>
        </button>`;
      }).join('')}
    </div>
    <div class="btnrow" style="margin-top:12px"><button class="btn sm grow" data-act="courseorder">调整课程顺序</button></div>
    <div class="tiny" style="margin-top:10px">切换课程不会清空任何进度；每门课的错题、统计、顺序位置分别记录。</div>`);
}

/* ============ 存档导出 / 导入 ============ */
function crc32(str){
  let c, crc = 0xFFFFFFFF;
  for (let i = 0; i < str.length; i++){
    c = (crc ^ str.charCodeAt(i)) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}
function toB64(str){
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin);
}
function fromB64(b64){
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function exportCode(){
  const payload = JSON.stringify({ v: STORE_VER, app: APP_VERSION, bank: BANK_VERSION, at: Date.now(), data: S });
  return 'QMB2-' + crc32(payload) + '-' + toB64(payload);
}
function doExport(){
  const code = exportCode();
  modal('导出存档码', `
    <div class="muted" style="margin-bottom:10px">复制下面整段文字（约 ${(code.length / 1024).toFixed(1)} KB），在新设备打开本文件后点「导入存档码」粘贴即可。多门课程的进度会一起带走。</div>
    <textarea class="code" id="expCode" readonly>${esc(code)}</textarea>
    <div class="btnrow" style="margin-top:12px">
      <button class="btn primary grow" data-act="copycode">一键复制</button>
      <button class="btn grow" data-close="1">关闭</button>
    </div>
    <div class="tiny" style="margin-top:10px">提示：若复制不便，也可用「下载为文件」得到 .json 存档再传入新设备。</div>`);
}
function doImport(){
  modal('导入存档码 / 存档文件', `
    <div class="muted" style="margin-bottom:10px">
      把存档码整段粘贴到下面（以 <code class="inl">QMB2-</code> 或旧版 <code class="inl">QMB1-</code> 开头），或者直接粘贴 .json 存档文件的内容。
    </div>
    <textarea class="code" id="impCode" placeholder="QMB2-xxxxxxxx-...."></textarea>
    <div class="field" style="margin-top:6px"><div class="lb">合并方式<small>你可以在任意设备上反复导入，进度会叠加</small></div>
      <select id="impMode"><option value="merge">合并（推荐）</option><option value="replace">覆盖本机进度</option></select></div>
    <div class="btnrow" style="margin-top:6px">
      <button class="btn primary grow" data-act="doimport">导入</button>
      <button class="btn grow" data-close="1">取消</button>
    </div>
    <div class="tiny" style="margin-top:12px;line-height:1.75">
      <b>兼容性说明</b>：本版本可导入旧版（单课程、无版本号）存档——旧题的记录会自动归到启明杯课程。<br>
      · 题库中已不存在的题号会被忽略，不影响其它进度；<br>
      · 同一道题两份存档都有时，取"答得更多"的那一条；<br>
      · 校验和不符时会给出提示，但仍尽力恢复内容。
    </div>`);
}
function importText(txt, mode){
  txt = (txt || '').trim();
  if (!txt) return toast('请先粘贴存档内容');
  const parsed = parseSavePayload(txt);
  if (parsed.error) return toast(parsed.error);
  const obj = parsed.obj;
  if (!obj || (!obj.q && !obj.wrong && !obj.fav)) return toast('❌ 存档格式不正确（没有找到题目记录）');

  const incoming = migrateStore(obj);
  const from = parsed.from || (incoming.app || '未知版本') + ' · ' + (incoming.bank || '未知题库');

  let report;
  if (mode === 'replace'){
    S = incoming;
    report = { orphanQ: 0, orphanWrong: 0, orphanFav: 0, examNew: 0, historyNew: 0, notesNew: 0, notesConflict: 0, reciteNew: 0, spacingNew: 0 };
  }else{
    report = mergeStore(incoming);
  }
  save(true); applyTheme(); render();

  const m = $('.modal'); if (m) m.remove();
  const bits = ['来源：' + from, '已练题目 ' + Object.keys(S.q).length + ' 道'];
  const orphanTotal = report.orphanQ + report.orphanWrong + report.orphanFav;
  if (orphanTotal) bits.push('已忽略 ' + orphanTotal + ' 条当前题库中不存在的题目记录');
  if (report.examNew) bits.push('并入 ' + report.examNew + ' 条模考记录');
  if (report.historyNew) bits.push('并入 ' + report.historyNew + ' 条作答记录');
  if (report.notesNew) bits.push('并入 ' + report.notesNew + ' 条笔记');
  if (report.notesConflict) bits.push('保留本机 ' + report.notesConflict + ' 条同题笔记');
  if (report.reciteNew) bits.push('并入 ' + report.reciteNew + ' 条背诵调度');
  if (report.spacingNew) bits.push('并入 ' + report.spacingNew + ' 条间隔复习');
  toast('✅ 导入成功：' + bits.join('；'), 3600);
}

/** 解析存档内容：兼容 QMB1/QMB2 存档码与各种历史 JSON 形态 */
function parseSavePayload(txt){
  const m = /^(QMB[12])-/.exec(txt);
  if (m){
    const parts = txt.split('-');
    const crc = parts[1];
    const b64 = parts.slice(2).join('-').replace(/\s/g, '');
    let payload;
    try{ payload = fromB64(b64); }
    catch(e){ return { error: '❌ 存档码无法解码，可能复制不完整（注意不要漏掉开头和结尾的字符）' }; }
    if (crc32(payload) !== crc) return { error: '❌ 存档码校验失败，可能复制不完整' };
    let j;
    try{ j = JSON.parse(payload); }
    catch(e){ return { error: '❌ 存档内容解析失败：' + e.message }; }
    const o = j.data || j;
    return { obj: o, from: (j.app || (o && o.app) || '旧版') + ' · ' + (j.bank || (o && o.bank) || '未知题库') + (j.at ? ' · ' + new Date(j.at).toLocaleDateString('zh-CN') : '') };
  }
  let j;
  try{ j = JSON.parse(txt); }
  catch(e){ return { error: '❌ 无法解析：既不是存档码，也不是合法的 JSON 文件内容' }; }
  if (j && typeof j === 'object' && j.crc && j.data){
    const payload = JSON.stringify(j.data);
    if (crc32(payload) !== j.crc) return { obj: j.data, from: 'JSON 文件（校验和不符，已尽力恢复）' };
  }
  let o = (j && j.data && typeof j.data === 'object') ? j.data : j;
  if (Array.isArray(o) && o.length) o = o.find(x => x && typeof x === 'object' && (x.q || x.wrong || x.fav)) || o[0];
  if (!o || typeof o !== 'object') return { error: '❌ 存档格式不正确' };
  const ver = (j && (j.app || j.v)) || o.app || o.v || '旧版';
  const bank = (j && j.bank) || o.bank || '未知题库';
  return { obj: o, from: 'JSON 文件 · ' + ver + ' · ' + bank };
}

/** 合并两份存档：每道题整条记录二选一 */
function mergeStore(o){
  const report = { orphanQ: 0, orphanWrong: 0, orphanFav: 0, examNew: 0, historyNew: 0, notesNew: 0, notesConflict: 0, reciteNew: 0, spacingNew: 0 };
  const wrongWasEmpty = Object.keys(S.wrong).length === 0;

  Object.keys(o.q || {}).forEach(k => S.q[k] = mergeRec(S.q[k], o.q[k]));
  Object.keys(o.wrong || {}).forEach(k => {
    const a = S.wrong[k], b = o.wrong[k];
    if (!a) S.wrong[k] = b;
    else { a.n = Math.max(a.n || 0, b.n || 0); a.s = Math.max(a.s || 0, b.s || 0); }
  });
  Object.keys(o.fav || {}).forEach(k => {
    if (!S.fav[k] || (o.fav[k] || 0) > S.fav[k]) S.fav[k] = o.fav[k] || Date.now();
  });
  Object.keys(o.pos || {}).forEach(k => { S.pos[k] = Math.max(S.pos[k] || 0, o.pos[k] || 0); });

  if (!Array.isArray(S.exam)) S.exam = [];
  (o.exam || []).forEach(e => { if (e && e.at && !S.exam.some(x => x.at === e.at)){ S.exam.push(e); report.examNew++; } });
  S.exam.sort((a, b) => b.at - a.at); if (S.exam.length > 30) S.exam.length = 30;

  // 作答历史也随存档合并：按 id + 时间 + 模式去重，保留最近 HISTORY_MAX 条。
  if (!Array.isArray(S.history)) S.history = [];
  const seenHist = new Set(S.history.map(e => e && (e.id + '|' + (e.at || 0) + '|' + (e.mode || ''))));
  (o.history || []).forEach(e => {
    if (!e || !e.at || !e.id) return;
    const k = e.id + '|' + e.at + '|' + (e.mode || '');
    if (seenHist.has(k)) return;
    seenHist.add(k); S.history.push(e); report.historyNew++;
  });
  S.history.sort((a, b) => (a.at || 0) - (b.at || 0));
  if (S.history.length > HISTORY_MAX) S.history = S.history.slice(-HISTORY_MAX);

  // 笔记：本机已有同题笔记时保留本机，避免合并覆盖当前编辑；本机为空则继承。
  if (!S.notes || typeof S.notes !== 'object') S.notes = {};
  Object.keys(o.notes || {}).forEach(k => {
    const v = o.notes[k];
    if (typeof v !== 'string' || !v.trim()) return;
    if (!S.notes[k] || !String(S.notes[k]).trim()){ S.notes[k] = v; report.notesNew++; }
    else if (S.notes[k] !== v) report.notesConflict++;
  });

  // 背诵调度：取复习次数更多的一条；次数相同取更晚到期。
  if (!S.recite || typeof S.recite !== 'object') S.recite = {};
  Object.keys(o.recite || {}).forEach(k => {
    const a = S.recite[k], b = o.recite[k];
    if (!b) return;
    if (!a){ S.recite[k] = b; report.reciteNew++; return; }
    if ((b.n || 0) > (a.n || 0) || ((b.n || 0) === (a.n || 0) && (b.due || 0) > (a.due || 0))) S.recite[k] = b;
  });

  // 间隔复习：取复习次数更多/最近的一条。
  if (!S.spacing || typeof S.spacing !== 'object') S.spacing = {};
  Object.keys(o.spacing || {}).forEach(k => {
    const a = S.spacing[k], b = o.spacing[k];
    if (!b) return;
    if (!a){ S.spacing[k] = b; report.spacingNew++; return; }
    if ((b.n || 0) > (a.n || 0) || ((b.n || 0) === (a.n || 0) && (b.last || 0) > (a.last || 0))) S.spacing[k] = b;
  });

  // 首页“上次练习”提示：取更晚的一次。
  if ((o.lastPracticeAt || 0) > (S.lastPracticeAt || 0)){
    S.lastPracticeAt = o.lastPracticeAt;
    S.lastPracticeFirst = o.lastPracticeFirst || S.lastPracticeFirst;
  }

  COURSES.forEach(c => {
    const d = courseDaily(c.id), i = (o.daily || {})[c.id] || {};
    d.done = Math.max(d.done || 0, i.done || 0, c.id === 'qmb' ? ((o.daily || {}).done || 0) : 0);
    d.best = Math.max(d.best || 0, i.best || 0, i.streak || 0, c.id === 'qmb' ? ((o.daily || {}).best || 0) : 0);
    if (dayNum(i.last || '1970-01-01') > dayNum(d.last || '1970-01-01')){
      d.last = i.last; d.streak = Math.max(i.streak || 0, d.streak || 0);
    }
    const st = courseSt(c.id), si = (o.st || {})[c.id] || (c.id === 'qmb' ? (o.st || {}) : {});
    st.done = Math.max(st.done || 0, si.done || 0);
    st.right = Math.max(st.right || 0, si.right || 0);
    st.sec = Math.max(st.sec || 0, si.sec || 0);
  });

  const c = cleanOrphans(S);
  report.orphanQ = c.q; report.orphanWrong = c.wrong; report.orphanFav = c.fav;
  if (!Object.keys(S.wrong).length && wrongWasEmpty) S.wrong = {};
  return report;
}
function mergeRec(a, b){
  if (!a) return b;
  if (!b) return a;
  return (b.a || 0) > (a.a || 0) ? b : a;
}
function download(name, text, type){
  const blob = new Blob([text], { type: type || 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

/* ==================================================================
   题库包：导入 / 校验 / 移除
   ------------------------------------------------------------------
   题库包是"课程元数据 + 题目数组"的 JSON，独立于存档保存（localStorage
   另一个键），所以换题库不会丢进度；同 id 的题库会覆盖内置课程，但题目
   记录仍按 "课程id/题号" 复用。 */
const BANK_FORMAT = 'qmb-bank';
const BANK_FORMAT_VERSION = 1;
const MAX_BANK_BYTES = 3 * 1024 * 1024;
const OPT_LETTERS = 'ABCDEF';

function loadBankPackages(){
  try{
    const raw = safeGet(LS_BANKS);
    if (!raw) return [];
    const o = JSON.parse(raw);
    const arr = Array.isArray(o) ? o : (o && Array.isArray(o.packages) ? o.packages : []);
    return arr.filter(p => p && p.course && typeof p.course === 'object' && !Array.isArray(p.course)
      && p.course.id && Array.isArray(p.questions));
  }catch(e){ console.warn('题库包读取失败', e); return []; }
}
function writeBankPackages(list){
  try{ safeSet(LS_BANKS, JSON.stringify({ v: 1, packages: list })); return true; }
  catch(e){ toast('⚠️ 题库保存失败：浏览器存储空间不足'); return false; }
}

/** 校验题库包，返回 { ok, errors, warnings, stats, courseId, courseName } */
function validateBankPackage(obj){
  const errors = [], warnings = [];
  const add = m => { if (errors.length < 30) errors.push(m); };
  const stats = { count: 0, byType: {}, byDir: {} };
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)){
    return { ok: false, errors: ['顶层必须是一个 JSON 对象（题库包），不能是数组'], warnings, stats };
  }
  if (obj.format !== BANK_FORMAT) add(`缺少或错误的 "format"，应为 "${BANK_FORMAT}"`);
  if (obj.formatVersion !== BANK_FORMAT_VERSION) add('"formatVersion" 必须为 1');
  const c = obj.course;
  if (!c || typeof c !== 'object' || Array.isArray(c)){
    add('缺少 course 对象（课程信息）');
    return { ok: false, errors, warnings, stats };
  }
  const cid = String(c.id || '');
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(cid)) add('course.id 需为 2–24 位小写字母/数字/连字符，且以字母开头');
  if (!c.name) add('course.name 不能为空');
  else if (String(c.name).length > 40) add('course.name 不能超过 40 字');
  if (c.color && !/^#[0-9a-fA-F]{3,8}$/.test(String(c.color))) add('course.color 需为 #RRGGBB 形式');
  const dirs = Array.isArray(c.dirs) ? c.dirs : [];
  if (!dirs.length) add('course.dirs 至少要有 1 个方向');
  if (dirs.length > 40) add('course.dirs 最多 40 个');
  const dirKeys = {};
  dirs.forEach((d, i) => {
    if (!d || typeof d !== 'object'){ add(`dirs[${i}] 不是对象`); return; }
    const k = String(d.k || '');
    if (!/^[a-z0-9]{1,12}$/.test(k)) add(`dirs[${i}].k 需为 1–12 位小写字母/数字`);
    else if (dirKeys[k]) add(`dirs 中 k 重复："${k}"`);
    dirKeys[k] = 1;
    if (!d.name) add(`dirs[${i}] 缺 name`);
    if (d.color && !/^#[0-9a-fA-F]{3,8}$/.test(String(d.color))) add(`dirs[${i}].color 需为 #RRGGBB 形式`);
  });
  if (c.exam && typeof c.exam === 'object'){
    if (c.exam.minutes != null && !(Number(c.exam.minutes) >= 1 && Number(c.exam.minutes) <= 300)) add('course.exam.minutes 需在 1–300 之间');
    if (c.exam.blueprint){
      if (!Array.isArray(c.exam.blueprint)) add('course.exam.blueprint 必须是数组');
      else c.exam.blueprint.forEach((b, i) => {
        if (!b || !TYPE_LABEL[b.type]) add(`exam.blueprint[${i}].type 非法`);
        if (!(Number(b.n) > 0)) add(`exam.blueprint[${i}].n 必须为正整数`);
        if (!(Number(b.pts) > 0)) add(`exam.blueprint[${i}].pts 必须为正数`);
      });
    }
  }

  const qs = Array.isArray(obj.questions) ? obj.questions : [];
  if (!qs.length) add('questions 不能为空');
  if (qs.length > 3000) add('单个题库包最多 3000 题');
  const seen = {};
  qs.forEach((q, i) => {
    if (!q || typeof q !== 'object'){ add(`questions[${i}] 不是对象`); return; }
    const id = String(q.id || '');
    const tag = id || `questions[${i}]`;
    if (!/^[a-z][a-z0-9]{0,5}-\d{3,4}$/.test(id)) add(`${tag}: id 格式应为 xx-001`);
    if (seen[id]) add(`${tag}: id 重复`);
    seen[id] = 1;
    if (!q.dir || !dirKeys[q.dir]) add(`${tag}: dir "${q.dir}" 没有在 course.dirs 中定义`);
    if (!TYPE_LABEL[q.type]) add(`${tag}: type 非法（single/multi/judge/fill/calc/short）`);
    if (!(Number.isInteger(q.difficulty) && q.difficulty >= 1 && q.difficulty <= 5)) add(`${tag}: difficulty 必须是 1–5 的整数`);
    if (!q.stem || !String(q.stem).trim()) add(`${tag}: 缺 stem（题干）`);
    if (!q.explain || !String(q.explain).trim()) add(`${tag}: 缺 explain（解析）`);
    if (!Array.isArray(q.tags) || !q.tags.length) add(`${tag}: tags 至少 1 个`);
    const src = q.source || {};
    if (src.url && !/^https?:\/\//i.test(String(src.url))) add(`${tag}: source.url 只允许 http/https 链接`);
    if (/[<>]/.test(String(q.stem || '') + String(q.explain || '') + String(q.answerText || ''))) {
      warnings.push(`${tag}: 文本里有 < 或 >，显示时会被转义`);
    }
    const opts = Array.isArray(q.options) ? q.options : [];
    const ans = Array.isArray(q.answer) ? q.answer : [];
    if (q.type === 'single'){
      if (opts.length < 2 || opts.length > 6) add(`${tag}: 单选需要 2–6 个选项`);
      if (ans.length !== 1) add(`${tag}: 单选 answer 必须恰好 1 项`);
      if (ans.some(a => !OPT_LETTERS.slice(0, opts.length).includes(a))) add(`${tag}: 答案超出选项范围`);
    } else if (q.type === 'multi'){
      if (opts.length < 2 || opts.length > 6) add(`${tag}: 多选需要 2–6 个选项`);
      if (ans.length < 2) add(`${tag}: 多选 answer 至少 2 项`);
      if (new Set(ans).size !== ans.length) add(`${tag}: 多选 answer 有重复`);
      if (ans.some(a => !OPT_LETTERS.slice(0, opts.length).includes(a))) add(`${tag}: 答案超出选项范围`);
    } else if (q.type === 'judge'){
      if (!(ans.length === 1 && (ans[0] === 'T' || ans[0] === 'F'))) add(`${tag}: 判断题 answer 必须是 ["T"] 或 ["F"]`);
    } else if (q.type === 'fill'){
      const blanks = Array.isArray(q.blanks) ? q.blanks : [];
      if (!blanks.length) add(`${tag}: 填空题缺 blanks`);
      blanks.forEach((b, bi) => {
        const acc = Array.isArray(b && b.accept) ? b.accept : [];
        if (!acc.length || acc.some(x => typeof x !== 'string' || !x.trim())) add(`${tag}: 第 ${bi + 1} 空需要非空 accept 数组`);
      });
      const ph = (String(q.stem || '').match(/\{\{\d+\}\}/g) || []).length;
      if (ph && ph !== blanks.length) add(`${tag}: 题干有 ${ph} 个空位，但 blanks 有 ${blanks.length} 个`);
    } else if (q.type === 'calc' || q.type === 'short'){
      if (!String(q.answerText || '').trim()) add(`${tag}: ${q.type} 缺 answerText（参考答案）`);
    }
    stats.count++;
    stats.byType[q.type] = (stats.byType[q.type] || 0) + 1;
    stats.byDir[q.dir] = (stats.byDir[q.dir] || 0) + 1;
  });
  return { ok: errors.length === 0, errors, warnings, stats, courseId: cid, courseName: c.name || cid };
}

/** 导入题库包；返回校验结果 + imported/replacedBuiltin */
function importBankPackage(obj){
  const v = validateBankPackage(obj);
  if (!v.ok) return v;
  const pkg = {
    format: BANK_FORMAT, formatVersion: 1,
    course: obj.course, questions: obj.questions, importedAt: Date.now()
  };
  const next = loadBankPackages().filter(p => p.course.id !== v.courseId).concat([pkg]);
  if (!writeBankPackages(next)){
    return Object.assign({}, v, { ok: false, errors: ['浏览器本地存储空间不足，题库未导入'] });
  }
  buildCatalog();
  applyCourseOrder();
  v.imported = true;
  v.replacedBuiltin = BUILTIN.some(c => c.id === v.courseId);
  return v;
}
function removeBankPackage(id){
  const next = loadBankPackages().filter(p => p.course.id !== id);
  if (!writeBankPackages(next)) return false;
  buildCatalog();
  applyCourseOrder();
  if (!COURSE_MAP[S.course]) S.course = COURSES[0].id;
  if (sess) sess = null;
  save(true);
  return true;
}
function bankPackageOf(id){
  return loadBankPackages().filter(p => p.course.id === id)[0] || null;
}

function sampleBankPackage(){
  return {
    format: BANK_FORMAT,
    formatVersion: 1,
    course: {
      id: 'demo-course', name: '示例课程', short: '示例', icon: '🧪', color: '#0891b2',
      desc: '六种题型各一道的示例题库，导入后可随时移除', order: 90,
      dirs: [{ k: 'd1', name: '示例章节', short: '示例', icon: '📘', color: '#2563eb', desc: '演示用' }]
    },
    questions: [
      {
        id: 'd1-001', dir: 'd1', topic: '示例单选', type: 'single', difficulty: 1,
        stem: '示例单选：下列哪个数是偶数？',
        options: ['3', '5', '8', '9'], answer: ['C'],
        explain: '**8 是偶数。** 偶数能被 2 整除，3、5、9 都是奇数。',
        source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '单选']
      },
      {
        id: 'd1-002', dir: 'd1', topic: '示例多选', type: 'multi', difficulty: 1,
        stem: '示例多选：下列哪些是质数？',
        options: ['2', '3', '4', '5'], answer: ['A', 'B', 'D'],
        explain: '**2、3、5 是质数。** 4 = 2×2 是合数；质数是只有 1 和自身两个因数的正整数。',
        source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '多选']
      },
      {
        id: 'd1-003', dir: 'd1', topic: '示例判断', type: 'judge', difficulty: 1,
        stem: '示例判断：0 是偶数。',
        answer: ['T'],
        explain: '**正确。** 0 能被 2 整除，所以 0 是偶数。',
        source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '判断']
      },
      {
        id: 'd1-004', dir: 'd1', topic: '示例填空', type: 'fill', difficulty: 1,
        stem: '1 + 1 = {{1}}，2 的 3 次方 = {{2}}。',
        blanks: [{ accept: ['2'] }, { accept: ['8'] }],
        explain: '**第一空 2，第二空 8。** 填空题按空给分，支持多个等价答案。',
        source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '填空']
      },
      {
        id: 'd1-005', dir: 'd1', topic: '示例计算', type: 'calc', difficulty: 2,
        stem: '示例计算：求 $1 + 2 + … + 10$ 的和，写出计算过程。',
        answerText: '**解：** 这是首项 1、末项 10、项数 10 的等差数列。\n\n$S = (1 + 10) × 10 ÷ 2 = 55$\n\n**答案：55。** 常见错误是只算到 9，得 45。',
        explain: '**等差数列求和 =（首项 + 末项）× 项数 ÷ 2。** 本题 (1+10)×10÷2 = 55。',
        source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '计算']
      },
      {
        id: 'd1-006', dir: 'd1', topic: '示例综合', type: 'short', difficulty: 2,
        stem: '示例综合：简述“导入题库”后，为什么移除题库不会立刻丢掉该课程的进度。',
        answerText: '1. **进度按「课程 id / 题号」记录**，与题库文件分开存放。\n2. **移除题库只是不再显示课程**，记录仍在存档里。\n3. **重新导入同 id 的题库**，题号对得上，进度就恢复了。\n4. 只有“课程还在、题号被删”的记录才会被当成孤儿清理。',
        explain: '**要点：进度与题库分离、按题号寻址、移除只是隐藏、重新导入即恢复。** 回答出前三点即可得大部分分。',
        source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '综合']
      }
    ]
  };
}

/* ---- 欢迎页 ---- */
function tplWelcome(){
  return `
  <div class="welcome">
    <div class="hero whero">
      <div class="wicon">📚</div>
      <h1>期末大绩霸 <span class="wver">${APP_VERSION}</span></h1>
      <p>${COURSES.length} 门课程 · ${ALLQ.length} 题 · 单文件离线 · 进度只存本机</p>
    </div>

    <div class="card">
      <div class="sec-title" style="margin-top:0">三分钟上手</div>
      <div class="wstep"><b>1</b><div><strong>选课程</strong><p>顶部胶囊或右上角 🎓 切换。每门课的错题、统计、模考记录各自独立。</p></div></div>
      <div class="wstep"><b>2</b><div><strong>选模式</strong><p>顺序、随机、多学科混刷（可自选课程与权重）、分方向、分题型、错题本、收藏、薄弱点、模考、闪记、速览、极速、每日——按当天状态挑一个。</p></div></div>
      <div class="wstep"><b>3</b><div><strong>答题</strong><p>单选点选项即判；多选可少选、点「提交答案」；判断点「正确/错误」；填空输入后提交；计算/综合先自己写，再看参考答案自评。</p></div></div>
      <div class="wstep"><b>4</b><div><strong>复习</strong><p>答错自动进错题本，<b>连对 3 次</b>才移出；★ 收藏重点；答题卡（☰）可跳题（练习只能走到最靠前的未作答题，模考可自由跳）；答对默认自动下一题。</p></div></div>
    </div>

    <div class="card">
      <div class="sec-title" style="margin-top:0">六种题型</div>
      <div class="wtypes">
        <span class="chip">单选</span><span class="chip purple">多选</span><span class="chip warn">判断</span>
        <span class="chip ok">填空</span><span class="chip bad">计算</span><span class="chip purple">综合</span>
      </div>
      <p class="tiny" style="margin:10px 0 0">题干支持 <b>**加粗**</b>、\`行内代码\`、$公式$ 与三反引号代码块。</p>
    </div>

    <div class="card">
      <div class="sec-title" style="margin-top:0">进度怎么保存</div>
      <p class="muted" style="margin:0">只保存在<b>本机浏览器</b>（localStorage），不联网、不上传。换手机/换浏览器时：旧设备「我的 → 导出存档码」→ 新设备「导入存档码」。
      清理浏览器数据、无痕模式会丢进度，重要进度建议定期导出。</p>
    </div>

    <div class="card">
      <div class="sec-title" style="margin-top:0">想加自己的题库？</div>
      <p class="muted" style="margin:0 0 10px">支持导入 JSON 题库包，导入前会自动校验格式；内置题库不会被改动，导入的题库可随时移除。</p>
      <div class="btnrow">
        <button class="btn grow" data-act="importbank">导入题库</button>
        <button class="btn grow" data-act="bankdoc">查看格式说明</button>
      </div>
    </div>

    <button class="btn primary block" style="margin-top:4px" data-act="startnow">开始刷题</button>
    <div class="tiny" style="text-align:center;margin-top:10px">以后可在「我的」里重新查看本页</div>
    <div class="tiny" style="text-align:center;margin-top:6px;opacity:.75">资料鸣谢：<a href="https://ruik.xin/" target="_blank" rel="noopener noreferrer" style="color:inherit">睿科资料库</a> · lamaper（CC BY-NC-SA 4.0）<br>人工智能 A 参考资料由 <b>居白多</b> 整理提供（<a href="https://github.com/laodakebi380" target="_blank" rel="noopener noreferrer" style="color:inherit">GitHub</a>）</div>
    <div class="tiny" style="text-align:center;margin-top:8px;opacity:.8">作者：<b>${AUTHOR}</b> · <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer" style="color:inherit">GitHub 仓库</a> · <a href="${ISSUE_URL}" target="_blank" rel="noopener noreferrer" style="color:inherit">反馈</a></div>
  </div>`;
}

/* ---- 题库格式说明页 ---- */
function tplBankDoc(){
  const sample = JSON.stringify(sampleBankPackage(), null, 2);
  return `
  <h2 class="big" style="margin-top:14px">📦 题库格式说明</h2>
  <div class="muted">题库包是一个 UTF-8 的 .json 文件，结构如下。导入时会逐项校验，错误会指出具体位置。</div>

  <div class="card">
    <div class="sec-title" style="margin-top:0">顶层结构</div>
    <table class="doc-table">
      <tr><th>字段</th><th>必填</th><th>说明</th></tr>
      <tr><td>format</td><td>✓</td><td>固定为 <code class="inl">qmb-bank</code></td></tr>
      <tr><td>formatVersion</td><td>✓</td><td>固定为 <code class="inl">1</code></td></tr>
      <tr><td>course</td><td>✓</td><td>课程信息：id、name、short、icon、color、dirs、exam（可选）</td></tr>
      <tr><td>questions</td><td>✓</td><td>题目数组，1–3000 题</td></tr>
    </table>
    <div class="tiny" style="margin-top:8px">course.id 需为 2–24 位小写字母/数字/连字符；与内置课程同 id 时会覆盖内置题库（进度按题号保留）。</div>
  </div>

  <div class="card">
    <div class="sec-title" style="margin-top:0">题目字段</div>
    <table class="doc-table">
      <tr><th>字段</th><th>说明</th></tr>
      <tr><td>id</td><td>形如 <code class="inl">d1-001</code>，同包内唯一</td></tr>
      <tr><td>dir</td><td>必须出现在 course.dirs 的 k 中</td></tr>
      <tr><td>type</td><td>single / multi / judge / fill / calc / short</td></tr>
      <tr><td>difficulty</td><td>1–5 的整数</td></tr>
      <tr><td>stem / explain</td><td>题干 / 解析（解析建议第一句 <b>加粗结论</b>）</td></tr>
      <tr><td>options + answer</td><td>单选/多选：选项数组 + 字母数组</td></tr>
      <tr><td>answer</td><td>判断：<code class="inl">["T"]</code> 或 <code class="inl">["F"]</code></td></tr>
      <tr><td>blanks</td><td>填空：<code class="inl">[{"accept":["答案","别名"]}]</code>，题干用 <code class="inl">{{1}}</code> 标空位</td></tr>
      <tr><td>answerText</td><td>计算/综合：参考答案（支持多行与轻量标记）</td></tr>
      <tr><td>source</td><td><code class="inl">{"type":"original","ref":"","url":""}</code>，url 仅允许 http/https</td></tr>
      <tr><td>tags</td><td>字符串数组，至少 1 个</td></tr>
    </table>
  </div>

  <div class="card">
    <div class="sec-title" style="margin-top:0">最小示例</div>
    <pre style="max-height:320px;overflow:auto">${esc(sample)}</pre>
  </div>

  <div class="card">
    <div class="sec-title" style="margin-top:0">校验会检查什么</div>
    <ul class="doc-list">
      <li>format / formatVersion / course / questions 是否存在；</li>
      <li>课程 id、方向 k 是否合法且不重复；题目 id 格式与唯一性；</li>
      <li>题型对应的字段：单选/多选选项与答案、判断 T/F、填空的 blanks 与空位数、计算/综合的 answerText；</li>
      <li>difficulty 是否 1–5；tags 是否为空；source.url 协议；</li>
      <li>单个题库包 ≤ 3 MB、≤ 3000 题；超限会被拒绝。</li>
    </ul>
  </div>

  <div class="btnrow">
    <button class="btn primary grow" data-act="importbank">去导入</button>
    <button class="btn grow" data-act="banksample">下载示例题库</button>
    <button class="btn grow" data-go="me">返回我的</button>
  </div>`;
}

/* ---- 导入题库弹层 ---- */
function openBankImport(){
  modal('导入题库', `
    <div class="muted" style="margin-bottom:10px">粘贴题库包 JSON，或选择 .json 文件。导入前会先校验，校验不通过不会写入任何数据。</div>
    <textarea class="code" id="bankCode" style="min-height:150px" placeholder='{"format":"qmb-bank","formatVersion":1,"course":{...},"questions":[...]}'></textarea>
    <div class="btnrow" style="margin-top:10px">
      <button class="btn grow" data-act="bankfile">选择文件</button>
      <button class="btn grow" data-act="banksample">下载示例</button>
      <button class="btn grow" data-act="bankdoc">格式说明</button>
    </div>
    <div id="bankResult" class="bankresult"></div>
    <div class="btnrow" style="margin-top:10px">
      <button class="btn primary grow" data-act="dobankimport">校验并导入</button>
      <button class="btn grow" data-close="1">取消</button>
    </div>`);
}

function bankResultHtml(res){
  const bits = [];
  if (res.errors && res.errors.length){
    bits.push('<div class="bankerr"><b>发现 ' + res.errors.length + ' 个问题：</b><ul>' +
      res.errors.map(e => '<li>' + esc(e) + '</li>').join('') + '</ul></div>');
  }
  if (res.warnings && res.warnings.length){
    bits.push('<div class="bankwarn"><b>' + res.warnings.length + ' 条提醒：</b><ul>' +
      res.warnings.slice(0, 8).map(e => '<li>' + esc(e) + '</li>').join('') + '</ul></div>');
  }
  if (res.ok && res.stats){
    bits.push('<div class="bankok"><b>校验通过：</b>' + esc(res.courseName || '') + ' · ' + res.stats.count + ' 题 · ' +
      Object.keys(res.stats.byType).map(t => (TYPE_LABEL[t] || t) + ' ' + res.stats.byType[t]).join(' / ') + '</div>');
  }
  return bits.join('');
}

function doBankImport(){
  const ta = $('#bankCode');
  if (!ta) return;
  const txt = String(ta.value || '').trim();
  if (!txt) return toast('请先粘贴题库内容或选择文件');
  if (txt.length > MAX_BANK_BYTES) return toast('题库包过大（上限 3 MB）');
  let obj;
  try{ obj = JSON.parse(txt); }
  catch(e){
    const box = $('#bankResult');
    if (box) box.innerHTML = '<div class="bankerr">JSON 解析失败：' + esc(e.message) + '</div>';
    return;
  }
  const res = validateBankPackage(obj);
  const box = $('#bankResult');
  if (box) box.innerHTML = bankResultHtml(res);
  if (!res.ok){ toast('校验未通过，请看下方问题列表'); return; }

  const builtin = BUILTIN.some(c => c.id === res.courseId);
  const msg = '导入「' + res.courseName + '」共 ' + res.stats.count + ' 题？' +
    (builtin ? '\n\n注意：课程 id 与内置课程相同，会覆盖内置题库；已做过的题按题号保留进度。' : '');
  if (!confirm(msg)) return;

  const r = importBankPackage(obj);
  if (!r.ok){
    if (box) box.innerHTML = bankResultHtml(r);
    return;
  }
  const m = $('.modal'); if (m) m.remove();
  S.course = r.courseId; save(true);
  const cc = COURSE_MAP[r.courseId] || {};
  state.examMinutes = (cc.exam && cc.exam.minutes) || 35;
  state.examCount = (cc.exam && cc.exam.count) || 35;
  go('home');
  toast('✅ 已导入「' + r.courseName + '」：' + r.stats.count + ' 题', 2600);
}

function pickBankFile(){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    if (f.size > MAX_BANK_BYTES) return toast('文件过大（上限 3 MB）');
    const fr = new FileReader();
    fr.onload = () => {
      const ta = $('#bankCode');
      if (ta){ ta.value = String(fr.result || ''); doBankImport(); }
    };
    fr.readAsText(f);
  };
  inp.click();
}

/* ---- 主题 ---- */
function applyTheme(){
  const t = S.set.theme;
  document.documentElement.className = t === 'auto' ? 'auto' : (t === 'dark' ? 'dark' : '');
  document.documentElement.style.setProperty('--fz', S.set.bigFont ? '17.5px' : '16px');
  document.body.style.fontSize = S.set.bigFont ? '17.5px' : '';
}

/* ==================================================================
   7. 事件（统一委托）
   ================================================================== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-mode],[data-start],[data-opt],[data-judge],[data-nav-run],[data-act],[data-toggle],[data-num],[data-set],[data-pickdir],[data-picktype],[data-sequnseen],[data-jump],[data-open],[data-hist],[data-close],[data-examrep],[data-opt-answer],[data-self],[data-course],[data-dir-jump],[data-bank-export],[data-bank-remove],[data-mixtoggle],[data-mixpreset],[data-preset],[data-mastery],[data-gradeok],[data-memory],[data-key],[data-q],[data-course-up],[data-course-down],[data-tag],[data-dir],[data-math],[data-toggle-dir]');
  if (!t) return;
  const g = k => t.getAttribute(k);

  if (g('data-close')){ const m = $('.modal'); if (m) m.remove(); return; }
  if (g('data-course')){ const m = $('.modal'); if (m) m.remove(); setCourse(g('data-course')); return; }
  if (g('data-mixtoggle')){
    const id = g('data-mixtoggle');
    setMixWeight(id, mixWeight(id) > 0 ? 0 : 5);
    render();
    return;
  }
  if (g('data-mixpreset')){
    const p = g('data-mixpreset');
    // 预设只作用于当前已启用的课程；已取消勾选的课程保持 0，不被自动重新勾选。
    const chosen = COURSES.filter(c => mixWeight(c.id) > 0);
    if (!chosen.length){
      toast('请至少保留一门课程，再使用预设');
      return;
    }
    if (p === 'equal'){
      chosen.forEach(c => setMixWeight(c.id, 5));
    }else{
      const maxN = Math.max.apply(null, chosen.map(c => c.qs.length)) || 1;
      chosen.forEach(c => setMixWeight(c.id, Math.max(1, Math.round(c.qs.length / maxN * 10))));
    }
    render();
    return;
  }
  if (g('data-bank-export')){
    const id = g('data-bank-export');
    const pkg = bankPackageOf(id);
    if (!pkg) return toast('没有找到这个题库包');
    download((pkg.course.short || pkg.course.id) + '-题库.json', JSON.stringify(pkg, null, 2));
    toast('已导出题库包');
    return;
  }
  if (g('data-bank-remove')){
    const id = g('data-bank-remove');
    const pkg = bankPackageOf(id);
    if (!pkg) return;
    if (!confirm('移除题库「' + (pkg.course.name || id) + '」？\n\n该课程的进度会保留在存档里，重新导入同 id 题库后还能看到。')) return;
    if (removeBankPackage(id)){ go('me'); toast('已移除题库'); }
    return;
  }
  if (g('data-toggle-dir')){
    const dk = g('data-toggle-dir');
    const ok = toggleHiddenDir(S.course, dk);
    if (!ok) toast('至少保留一个方向参与练习');
    else { render(); toast(isDirHidden(S.course, dk) ? '已屏蔽该方向' : '已恢复该方向'); }
    return;
  }
  if (g('data-toggle')){
    const tk = g('data-toggle');
    S.set[tk] = !S.set[tk];
    save(true); applyTheme();
    if (tk === 'tbLabels'){ render(); toast(S.set.tbLabels ? '顶栏文字已开启' : '顶栏文字已关闭'); return; }
    render();
    return;
  }
  if (g('data-num')){
    const box = t.closest('.numstep');
    const span = $('span', t.parentNode);
    const [mn, mx, st] = span.getAttribute('data-numv').split('|').map(Number);
    let v = parseInt(span.textContent, 10) + Number(g('data-num')) * st;
    v = Math.max(mn, Math.min(mx, v));
    span.textContent = v;
    const key = box ? box.getAttribute('data-numkey') : 'pick';
    if (key && key.indexOf('mix:') === 0){
      setMixWeight(key.slice(4), v);
      render();
      return;
    }
    if (key === 'minutes') state.examMinutes = v;
    else if (key === 'count') state.examCount = v;
    else if (key === 'time') state.pickTime = v;
    else state.pickCount = v;
    return;
  }
  if (g('data-set') === 'theme'){ S.set.theme = t.value; save(true); applyTheme(); return; }
  if (g('data-set') === 'autoDelay'){ S.set.autoDelay = +t.value; save(true); return; }
  if (g('data-set') === 'examreveal'){
    const c = curCourse();
    S.set.examRevealMode = S.set.examRevealMode || {};
    S.set.examRevealMode[c.id] = t.value;
    save(true); return;
  }
  if (g('data-set') === 'examtype'){ state.examType = t.value; return; }
  if (g('data-set') === 'order'){ state.pickOrder = t.value; return; }
  if (g('data-pickdir') != null){
    const dk = g('data-pickdir');
    if (dk && isDirHidden(S.course, dk)){ toast('该方向已在设置中屏蔽，可在「我的 → 方向屏蔽」恢复'); return; }
    state.pickDir = dk; render(); return;
  }
  if (g('data-picktype')){ state.pickType = g('data-picktype'); render(); return; }
  if (g('data-examrep') != null){ const rep = S.exam[+g('data-examrep')]; if (rep) renderExamReport(rep); return; }
  if (g('data-hist')){ openHistoryQuestion(g('data-hist')); return; }
  if (g('data-open')){ openQuestion(g('data-open')); return; }
  if (g('data-dir-jump')){
    const dk = g('data-dir-jump');
    if (isDirHidden(S.course, dk)){ toast('该方向已在设置中屏蔽，可在「我的 → 方向屏蔽」恢复'); return; }
    state.pickMode = 'dir'; state.pickDir = dk; view = 'practice'; render(); window.scrollTo(0, 0); return;
  }
  if (g('data-jump') != null){
    const m = $('.modal'); if (m) m.remove();
    gotoQuestion(+g('data-jump')); return;
  }
  if (g('data-nav-run')){ nextQ(Number(g('data-nav-run'))); return; }

  if (g('data-sequnseen') != null){
    S.set.seqUnseen = !S.set.seqUnseen;
    save(true); render(); return;
  }
  // 选项：单选/多选
  if (g('data-opt')){
    const q = sess.list[sess.i], L = g('data-opt');
    if (sess.mode === 'flash'){
      sess.answers[q.key] = [L]; sess.correct[q.key] = isCorrect(q, [L]);
      recordAnswer(q, sess.correct[q.key], 3, 'flash', [L]); savePracticeSession();
      state.flashFlip = true; renderRun(); return;
    }
    const editAfter = isAfterExamEditable();
    if (sess.answers[q.key] != null && !editAfter) return;
    if (q.type === 'multi'){
      sess.picked = sess.picked || {};
      const cur = sess.picked[q.key] || [];
      const i = cur.indexOf(L);
      if (i >= 0) cur.splice(i, 1); else cur.push(L);
      sess.picked[q.key] = cur;
      if (editAfter) afterExamMark(q, cur.slice());
      else if (sess.mode === 'exam') saveExamSession(); else savePracticeSession();
      renderRun();
    }else{
      doAnswer([L]);
    }
    return;
  }
  // 判断题
  if (g('data-judge')){
    const q = sess.list[sess.i];
    if (sess.mode === 'flash'){
      sess.answers[q.key] = [g('data-judge')]; sess.correct[q.key] = isCorrect(q, [g('data-judge')]);
      recordAnswer(q, sess.correct[q.key], 3, 'flash', [g('data-judge')]); savePracticeSession(); state.flashFlip = true; renderRun(); return;
    }
    if (sess.answers[q.key] != null && !isAfterExamEditable()) return;
    doAnswer([g('data-judge')]); return;
  }
  if (g('data-self')){
    const q = sess.list[sess.i];
    if (sess.answers[q.key] != null) return;
    const draft = (sess.drafts && sess.drafts[q.key]) || '';
    doAnswer({ self: g('data-self') === '1', text: draft }); return;
  }
  if (g('data-opt-answer')){
    const q = sess.list[sess.i];
    sess.answers[q.key] = []; sess.correct[q.key] = false;
    recordAnswer(q, false, 4, 'flash', []); savePracticeSession(); state.flashFlip = true; renderRun(); return;
  }

  const act = g('data-act');
  if (act === 'feedback'){ openFeedback(); return; }
  if (act === 'courseorder'){ openCourseOrderModal(); return; }
  if (act === 'courseorder-reset'){
    S.set.courseOrder = [];
    COURSES.sort((a,b) => (a.order || 50) - (b.order || 50) || String(a.name).localeCompare(String(b.name)));
    applyCourseOrder();
    save(true); render(); openCourseOrderModal();
    return;
  }
  if (g('data-course-up')){ moveCourse(g('data-course-up'), -1); return; }
  if (g('data-course-down')){ moveCourse(g('data-course-down'), 1); return; }
  if (act === 'fillaccept'){
    const q = sess && sess.list && sess.list[sess.i];
    if (!q || q.type !== 'fill' || !sess || sess.mode === 'exam') return;
    const resp = sess.answers && sess.answers[q.key];
    if (!resp || sess.correct[q.key]) return;
    const h = (S.history || []).slice().reverse().find(e => e && e.id === q.key && !e.ok && e.answer && sameFillValues(e.answer.values, resp));
    if (!h) return toast('没有找到本次作答记录');
    h.ok = true; h.override = true; h.overrideAt = Date.now();
    const rec = S.q[q.key];
    if (rec){ rec.w = Math.max(0, (rec.w || 0) - 1); rec.r = (rec.r || 0) + 1; rec.s = (rec.s || 0) + 1; rec.last = 'ok'; }
    delete S.wrong[q.key];
    const st = courseSt(q.course);
    if (st) st.right = (st.right || 0) + 1;
    const sp = S.spacing[q.key];
    if (sp){ sp.last = Date.now(); sp.due = Date.now() + 86400000; }
    sess.correct[q.key] = true;
    save(true); renderRun(); chrome();
    toast('已记为正确；以后相同填写会自动判对');
    return;
  }
  if (act === 'focus-enter'){ enterFocus(); return; }
  if (act === 'focus-dismiss'){ hideFocusPrompt(); return; }
  if (act === 'knowledge'){ openKnowledge(g('data-dir') || ''); return; }
  if (act === 'knowledge-examples'){
    const dir = g('data-dir') || '';
    const list = examplesForPractice(curCourse(), dir);
    if (!list.length) return toast(dir ? '本章暂无例题' : '当前课程暂无例题');
    const m = $('.modal'); if (m) m.remove();
    startSearchPractice(list.map(q => q.key)); return;
  }
  if (act === 'searchtag'){
    const t = g('data-tag'); state.searchTags = state.searchTags || [];
    const i = state.searchTags.indexOf(t); if (i >= 0) state.searchTags.splice(i, 1); else state.searchTags.push(t);
    state.searchPicked = {}; state.searchForceAllHidden = false; render(); return;
  }
  if (act === 'searchtagclear'){ state.searchTags = []; state.searchPicked = {}; state.searchForceAllHidden = false; render(); return; }
  if (act === 'searchtagmode'){ state.searchTagMode = g('data-mode') || 'any'; state.searchPicked = {}; state.searchForceAllHidden = false; render(); return; }
  if (act === 'searchgo'){
    const el = $('#searchInput'); if (el) state.searchQuery = el.value;
    state.searchPicked = {}; state.searchForceAllHidden = false;
    addSearchHistory(state.searchQuery);
    render(); return;
  }
  if (act === 'searchquick'){
    state.searchQuery = g('data-q') || ''; state.searchPicked = {}; state.searchForceAllHidden = false;
    addSearchHistory(state.searchQuery);
    render(); return;
  }
  if (act === 'searchhistoryclear'){ S.set.searchHistory = []; save(true); render(); return; }
  if (act === 'searchdetail'){ searchDetail(g('data-key')); return; }
  if (act === 'searchpracticeone'){ startSearchPractice([g('data-key')]); return; }
  if (act === 'searchpractice'){
    const keys = Object.keys(state.searchPicked || {}).filter(k => BY_KEY[k]);
    startSearchPractice(keys); return;
  }
  if (act === 'searchpracticeall'){
    const all = searchAll(); if (!all.length) return toast('没有可练习的搜索结果');
    const hidden = all.filter(q => isDirHidden(q.course || S.course, q.dir));
    if (hidden.length && !state.searchForceAllHidden){
      state.searchForceAllHidden = true;
      render();
      toast(`已排除 ${hidden.length} 道已屏蔽方向的题；再次点击“强制全选”才会全部练`);
      return;
    }
    state.searchForceAllHidden = false;
    startSearchPractice(all.map(q => q.key)); return;
  }
  if (g('data-memory') != null){
    const q = sess && sess.list[sess.i];
    if (!q || sess.mode !== 'remember' || sess.answers[q.key] != null) return;
    const rating = Number(g('data-memory'));
    const sel = $$('input[name="rememberpoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    const cov = pointCoverage(q, sel);
    const sec = Math.min(300, Math.round((Date.now() - (sess.t0 || Date.now())) / 1000));
    const resp = { self: rating >= 1, rating, coverage: cov, points: sel, text: '' };
    sess.answers[q.key] = resp;
    sess.correct[q.key] = rating >= 1;
    sess.pointSel = sess.pointSel || {};
    sess.pointSel[q.key] = sel;
    S.recite = S.recite || {};
    const old = S.recite[q.key] || { n: 0 };
    S.recite[q.key] = { due: Date.now() + (rating === 0 ? 1 : rating === 1 ? 3 : 7) * 86400000, mastery: rating, n: (old.n || 0) + 1 };
    recordAnswer(q, rating >= 1, sec, 'remember', resp);
    sess.t0 = Date.now();
    state.reveal = true;
    savePracticeSession();
    renderRun(); chrome();
    return;
  }
  if (act === 'rememberreveal'){
    state.reveal = true;
    renderRun(); return;
  }
  if (g('data-mastery') != null){
    const q = sess && sess.list[sess.i];
    if (!q) return;
    const mastery = Number(g('data-mastery'));
    const sel = $$('input[name="recitepoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    const cov = pointCoverage(q, sel);
    const draft = (sess.drafts && sess.drafts[q.key]) || '';
    const days = mastery >= 2 ? 7 : (mastery === 1 ? 3 : 1);
    S.recite = S.recite || {};
    const old = S.recite[q.key] || { n: 0 };
    S.recite[q.key] = { due: Date.now() + days * 86400000, mastery, n: (old.n || 0) + 1 };
    sess.answers[q.key] = { text: draft, self: mastery > 0, coverage: cov, points: sel };
    sess.correct[q.key] = mastery > 0;
    recordAnswer(q, mastery > 0, 0, 'recite', sess.answers[q.key]);
    state.reveal = false;
    nextQ(1);
    return;
  }
  if (act === 'recitereveal'){
    const q = sess && sess.list[sess.i];
    const ta = $('.essayin');
    if (q && ta){ sess.drafts = sess.drafts || {}; sess.drafts[q.key] = ta.value; }
    state.reveal = true; renderRun(); return;
  }
  if (act === 'gradeself'){
    const s = sess;
    if (!s) return;
    const list = s.list.filter(q => q.type === 'calc' || q.type === 'short');
    const q = list[state.gradeIndex || 0];
    if (!q) return;
    const sel = $$('input[name="gradepoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    const plist = pointList(q);
    const cov = plist.length ? pointCoverage(q, sel) : (g('data-gradeok') === '1' ? 1 : 0);
    const self = plist.length ? cov >= 0.6 : g('data-gradeok') === '1';
    const resp = { text: (s.answers[q.key] && s.answers[q.key].text) || (s.drafts && s.drafts[q.key]) || '', self, coverage: cov, points: sel };
    s.answers[q.key] = resp;
    s.correct[q.key] = self;
    s.pointSel = s.pointSel || {};
    s.pointSel[q.key] = sel;
    recordHistory(q, self, 0, 'exam', resp);
    s.pending = s.pending || [];
    s.pending.push({ id: q.key, correct: self, sec: 0 });
    state.gradeIndex = (state.gradeIndex || 0) + 1;
    saveExamSession();
    if (state.gradeIndex < list.length) renderExamGrade();
    else { sess = null; clearExamSession(); finalizeExam(s); }
    return;
  }
  if (act === 'savenote'){
    const q = sess && sess.list[sess.i];
    const box = $('#notebox');
    if (!q || !box) return;
    S.notes = S.notes || {};
    const v = box.value.trim();
    if (v) S.notes[q.key] = v; else delete S.notes[q.key];
    save(true); toast(v ? '笔记已保存' : '笔记已清空'); return;
  }
  if (act === 'startpickedexam'){
    const c = curCourse();
    const b = (c.exam.blueprint || []).find(x => x.choose && x.choose.n);
    const sel = $$('input[name="shortpick"]:checked').map(el => el.value);
    if (!b || sel.length !== b.choose.n) return toast('请选满 ' + (b ? b.choose.n : 2) + ' 道');
    const m = $('.modal'); if (m) m.remove();
    startExamNow(c, { [b.section]: sel }); return;
  }
  if (act === 'selfpoints'){
    const q = sess.list[sess.i];
    if (sess.answers[q.key] != null) return;
    const sel = $$('input[name="point"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {};
    sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const draft = (sess.drafts && sess.drafts[q.key]) || '';
    doAnswer({ self: cov >= 0.6, text: draft, coverage: cov, points: sel }); return;
  }
  if (act === 'preset'){
    const kind = g('data-preset');
    const c = curCourse();
    let map = {};
    if (kind === 'real'){
      (c.exam.blueprint || []).forEach(b => {
        const key = b.kind || b.type;
        const x = map[key] || (map[key] = { n: 0, pts: b.pts || 1 });
        x.n += b.n; x.pts = b.pts || x.pts;
      });
    }else if (kind === 'objective'){
      map = { single: { n: 20, pts: 1 }, multi: { n: 10, pts: 2 }, judge: { n: 10, pts: 1 }, fill: { n: 0, pts: 1 }, calc: { n: 0, pts: 10 }, short: { n: 0, pts: 5 }, material: { n: 0, pts: 5 }, essay: { n: 0, pts: 10 } };
    }else if (kind === 'calcshort'){
      map = { single: { n: 0, pts: 1 }, multi: { n: 0, pts: 2 }, judge: { n: 0, pts: 1 }, fill: { n: 0, pts: 1 }, calc: { n: 2, pts: 10 }, short: { n: 2, pts: 5 }, material: { n: 0, pts: 5 }, essay: { n: 0, pts: 10 } };
    }
    customTypes(c).forEach(t => {
      const v = map[t.key] || { n: 0, pts: t.pts };
      const nEl = $(`[name="ce-n-${t.key}"]`), pEl = $(`[name="ce-pts-${t.key}"]`);
      if (nEl) nEl.value = v.n;
      if (pEl) pEl.value = v.pts;
    });
    return;
  }
  if (act === 'customexam'){ openCustomExam(); return; }
  if (act === 'resumeexam'){
    const d = readExamSession();
    const s = restoreExamSession(d);
    if (!s || !d){ clearExamSession(); toast('这场模考已无法恢复'); render(); return; }
    S.course = d.course; save(true);
    sess = s;
    view = 'run'; state.flashFlip = false; state.reveal = false; state.qLeft = 15;
    if (s.phase === 'grading'){ state.gradeIndex = 0; renderExamGrade(); return; }
    render();
    if (examSessionRemaining(d) <= 0){ finishExam(true); return; }
    startExamTimer(); window.scrollTo(0, 0); return;
  }
  if (act === 'abandonexam'){
    if (!confirm('放弃这场模拟考？已作答内容不会计入成绩。')) return;
    clearExamSession(); sess = null; render(); toast('已放弃未完成的模考'); return;
  }
  if (act === 'savecustomexam'){
    const c = curCourse();
    const bp = [];
    customTypes(c).forEach(t => {
      const n = Number(($(`[name="ce-n-${t.key}"]`) || {}).value || 0);
      const pts = Number(($(`[name="ce-pts-${t.key}"]`) || {}).value || 1);
      if (n > 0) bp.push({ type: t.type, kind: t.kind, n: Math.floor(n), pts: Math.max(1, Math.floor(pts)), sectionName: t.label });
    });
    if (!bp.length) return toast('至少设置一种题型');
    setCustomExamBP(c, bp);
    const m = $('.modal'); if (m) m.remove();
    render(); toast('已保存自定义卷型'); return;
  }
  if (act === 'resetcustomexam'){
    setCustomExamBP(curCourse(), null);
    const m = $('.modal'); if (m) m.remove();
    render(); toast('已恢复课程默认卷型'); return;
  }
  if (act === 'savetemplate'){
    const c = curCourse();
    const bp = customExamBP(c);
    if (!bp) return toast('先保存一套自定义卷型');
    const name = prompt('模板名称', '模板 ' + (((S.set.examTemplates && S.set.examTemplates[c.id]) || []).length + 1));
    if (!name) return;
    S.set.examTemplates = S.set.examTemplates || {};
    S.set.examTemplates[c.id] = S.set.examTemplates[c.id] || [];
    S.set.examTemplates[c.id].push({ name: String(name).slice(0, 30), blueprint: JSON.parse(JSON.stringify(bp)), revealMode: examRevealMode(c) });
    save(true); render(); toast('模板已保存'); return;
  }
  if (act === 'flip'){ state.flashFlip = !state.flashFlip; renderRun(); return; }
  if (act === 'reveal'){
    const q = sess && sess.list[sess.i];
    const ta = $('.essayin');
    if (q && ta){
      sess.drafts = sess.drafts || {};
      sess.drafts[q.key] = ta.value;
    }
    state.reveal = true; if (sess && sess.mode === 'exam') saveExamSession(); renderRun(); return;
  }
  if (act === 'submitfill'){
    const q = sess.list[sess.i];
    const vals = $$('.fillin').map(el => el.value);
    if (!isAfterExamEditable() && vals.some(v => !String(v).trim())) return toast('还有空没填，请补全后再提交');
    doAnswer(vals); return;
  }
  if (act === 'submit'){
    const q = sess.list[sess.i];
    const sel = (sess.picked && sess.picked[q.key]) || [];
    if (!sel.length) return toast('请先勾选至少一个选项');
    doAnswer(sel.slice()); return;
  }
  if (act === 'togglefav'){
    const q = sess.list[sess.i];
    if (S.fav[q.key]) delete S.fav[q.key]; else S.fav[q.key] = Date.now();
    save(true); renderRun(); chrome(); toast(S.fav[q.key] ? '★ 已收藏' : '已取消收藏'); return;
  }
  if (act === 'sessionend'){
    if (sess.mode === 'single'){ backFromReview(); return; }
    showSessionEnd(); return;
  }
  if (act === 'finish'){ finishExam(); return; }
  if (act === 'reviewwrong'){
    if (!wrongKeys().length) return toast('错题本是空的');
    state.pickMode = 'wrong'; sess = makeSession('wrong', { count: 20 }); view = 'run'; state.flashFlip = false; renderRun(); chrome(); return;
  }
  if (act === 'searchlog'){
    const el = $('#histsearch'); state.historyQuery = el ? el.value : ''; render(); return;
  }
  if (act === 'exportlogjson'){ downloadLog('json'); return; }
  if (act === 'exportlogcsv'){ downloadLog('csv'); return; }
  if (act === 'clearhistorydate'){ state.historyDate = ''; render(); return; }
  if (act === 'clearhistory'){
    if (!confirm('清空全部答题历史？此操作不可撤销。')) return;
    S.history = []; save(true); render(); toast('已清空答题历史'); return;
  }
  if (act === 'welcome'){ go('welcome'); return; }
  if (act === 'startnow'){
    S.set.welcomed = true; save(true); go('home'); return;
  }
  if (act === 'importbank'){ openBankImport(); return; }
  if (act === 'bankfile'){ pickBankFile(); return; }
  if (act === 'dobankimport'){ doBankImport(); return; }
  if (act === 'banksample'){
    download('示例题库.json', JSON.stringify(sampleBankPackage(), null, 2));
    toast('已下载示例题库，可修改后导入');
    return;
  }
  if (act === 'bankdoc'){
    const m = $('.modal'); if (m) m.remove();
    go('bankdoc'); return;
  }
  if (act === 'export'){ doExport(); return; }
  if (act === 'import'){ doImport(); return; }
  if (act === 'copycode'){
    const ta = $('#expCode'); if (!ta) return;
    ta.select();
    const done = () => toast('✅ 已复制到剪贴板');
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(ta.value).then(done, () => { try{ document.execCommand('copy'); done(); }catch(e){ toast('复制失败，请手动长按选择'); } });
    }else{ try{ document.execCommand('copy'); done(); }catch(e){ toast('复制失败，请手动长按选择'); } }
    return;
  }
  if (act === 'exportfile'){ download('刷题存档-' + todayStr() + '.json', JSON.stringify({ v: STORE_VER, at: Date.now(), data: S }, null, 1)); toast('已生成存档文件'); return; }
  if (act === 'importfile'){
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => importText(String(fr.result), 'merge');
      fr.readAsText(f);
    };
    inp.click(); return;
  }
  if (act === 'doimport'){ importText($('#impCode').value, $('#impMode').value); return; }
  if (act === 'reset'){
    if (confirm('确定清空全部进度？此操作不可撤销，建议先导出存档。')){
      resetAll(); applyTheme(); go('home'); toast('已清空');
    }
    return;
  }

  // 开始会话
  if (g('data-start')){
    const mode = g('data-start');
    if (mode === 'seq'){
      const seqKey = seqKeyFor(curCourse().id, state.pickDir || null);
      if (resumePracticeSession('seq', seqKey)){ render(); toast('已恢复上次练习'); return; }
    }
    if (mode === 'seq-unseen'){
      const seqKey = seqKeyFor(curCourse().id, state.pickDir || null) + '/unseen';
      if (resumePracticeSession('seq', seqKey)){ render(); toast('已恢复未刷练习'); return; }
    }
    clearPracticeSession();
    if (mode === 'exam'){
      const c = curCourse();
      if (c.id === 'xigai' && !customExamBP(c)) openShortPick(c);
      else startExamNow(c);
      return;
    }
    if (mode === 'seq'){
      sess = makeSession('seq', { dir: state.pickDir || null, offset: null });
    }
    else if (mode === 'seq-unseen'){
      sess = makeSession('seq', { dir: state.pickDir || null, unseen: true, offset: 0 });
    }
    else if (mode === 'seq-new'){
      S.pos[seqKeyFor(curCourse().id, state.pickDir || null)] = 0;
      save();
      sess = makeSession('seq', { dir: state.pickDir || null, offset: 0 });
    }
    else if (mode === 'dir'){
      if (!state.pickDir) return toast('请先选择一个方向');
      sess = makeSession('dir', { dir: state.pickDir, shuffle: state.pickOrder !== 'asc' });
      if (state.pickOrder === 'asc') sess.list.sort((a, b) => a.difficulty - b.difficulty);
    }
    else if (mode === 'type'){ sess = makeSession('type', { count: state.pickCount, t: state.pickType }); }
    else if (mode === 'mix'){
      if (!mixQuotas(state.pickCount || 20).length) return toast('请至少选择一门课程');
      sess = makeSession('mix', { count: state.pickCount });
    }
    else if (mode === 'wrong' || mode === 'fav' || mode === 'weak' || mode === 'rand' || mode === 'quick'){
      sess = makeSession(mode, { count: state.pickCount, dir: state.pickDir || null, sec: state.pickTime || 15 });
    }
    else if (mode === 'remember'){
      sess = makeSession('remember', { count: state.pickCount || 20, dir: state.pickDir || null });
    }
    else if (mode === 'overview'){
      clearOverviewSession();
      sess = makeSession('overview', { dir: state.pickDir || null, shuffle: state.pickOrder !== 'asc' });
      sess.overviewDir = state.pickDir || '';
      sess.overviewOrder = state.pickOrder === 'asc' ? 'asc' : 'shuffle';
    }
    else if (mode === 'overview-resume'){
      const rec = readOverviewSession();
      if (!rec) return toast('没有可继续的速览记录');
      S.course = rec.course;
      state.pickDir = rec.dir || '';
      state.pickOrder = rec.order === 'asc' ? 'asc' : 'shuffle';
      sess = {
        mode: 'overview', course: rec.course, list: rec.list,
        i: Math.max(0, Math.min(rec.i, rec.list.length - 1)),
        answers: {}, correct: {}, picked: {}, drafts: {}, fillDrafts: {}, pointSel: {},
        started: Date.now(), t0: Date.now(),
        overviewDir: rec.dir || '', overviewOrder: rec.order || 'shuffle'
      };
    }
    else if (mode === 'daily'){
      sess = makeSession('daily');
      const today = todayStr(), d = courseDaily(S.course);
      if (d.last !== today){
        const y = new Date(Date.now() - 86400000);
        const ys = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
        d.streak = d.last === ys ? (d.streak || 0) + 1 : 1;
        d.last = today; d.done = (d.done || 0) + 1;
        d.best = Math.max(d.best || 0, d.streak);
        save(true);
      }
    }
    if (!sess.list.length) return toast(mode === 'seq-unseen' ? '当前范围已经没有未刷题；关闭「只刷未刷题」可继续复习' : '这个范围暂时没有题目');
    view = 'run'; state.flashFlip = false; state.qLeft = 15; state.combo = 0; state.comboBest = 0; state.reveal = false;
    render(); window.scrollTo(0, 0); return;
  }

  // 首页 / 底部导航的模式入口
  if (g('data-go')){
    const dest = g('data-go');
    const m = g('data-mode');
    if (dest === 'practice' && m) state.pickMode = m;
    if (dest === 'wrong'){ view = 'wrong'; render(); window.scrollTo(0, 0); return; }
    go(dest);
    return;
  }
  if (g('data-mode')){ state.pickMode = g('data-mode'); render(); window.scrollTo(0, 0); return; }
});

// 底部导航
$$('nav button').forEach(b => b.addEventListener('click', () => {
  const k = b.getAttribute('data-nav');
  if (view === 'run'){
    stopTimers();
    if (sess && sess.mode === 'exam') saveExamSession();
    else if (sess) { savePracticeSession(); sess = null; }
  }
  if (k === 'practice'){
    if (!sess && resumePracticeSession()){ render(); toast('已恢复上次练习'); return; }
    view = 'practice'; render();
  }
  else if (k === 'exam'){ view = 'exam'; render(); }
  else if (k === 'wrong'){ view = 'wrong'; render(); }
  else if (k === 'me'){ view = 'me'; render(); }
  else { view = 'home'; render(); }
  window.scrollTo(0, 0); chrome();
}));

// 下拉框
let examDraftTimer = null;
let practiceDraftTimer = null;
let searchDebounce = null;
document.addEventListener('input', e => {
  if (e.target && e.target.id === 'searchInput'){
    state.searchQuery = e.target.value; state.searchPicked = {};
    clearTimeout(searchDebounce); searchDebounce = setTimeout(paintSearchResults, 140); return;
  }
  if (e.target.classList && e.target.classList.contains('fillin')){
    if (!sess || !sess.list[sess.i]) return;
    const fq = sess.list[sess.i];
    sess.fillDrafts = sess.fillDrafts || {};
    const fvals = $$('.fillin').map(el => el.value);
    sess.fillDrafts[fq.key] = fvals;
    if (isAfterExamEditable()){
      afterExamMark(fq, fvals);
      return;
    }
    if (sess.mode === 'exam'){ clearTimeout(examDraftTimer); examDraftTimer = setTimeout(saveExamSession, 500); }
    else { clearTimeout(practiceDraftTimer); practiceDraftTimer = setTimeout(savePracticeSession, 300); }
    return;
  }
  if (!e.target.classList || !e.target.classList.contains('essayin')) return;
  { const wc = e.target.closest('.essay') && e.target.closest('.essay').querySelector('.wordcount b'); if (wc) wc.textContent = essayCount(e.target.value); }
  if (!sess || !sess.list[sess.i]) return;
  sess.drafts = sess.drafts || {};
  sess.drafts[sess.list[sess.i].key] = e.target.value;
  if (sess.mode !== 'exam'){
    clearTimeout(practiceDraftTimer); practiceDraftTimer = setTimeout(savePracticeSession, 300);
    return;
  }
  clearTimeout(examDraftTimer);
  examDraftTimer = setTimeout(saveExamSession, 500);
});
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'searchType'){
    state.searchType = e.target.value; state.searchPicked = {}; state.searchForceAllHidden = false; paintSearchResults(); return;
  }
  if (e.target && e.target.id === 'searchScope'){
    state.searchScope = e.target.value; state.searchPicked = {}; state.searchTags = []; state.searchForceAllHidden = false; render(); return;
  }
  if (e.target && e.target.matches && e.target.matches('[data-search-pick]')){
    const k = e.target.getAttribute('data-search-pick');
    state.searchPicked = state.searchPicked || {};
    if (e.target.checked) state.searchPicked[k] = 1; else delete state.searchPicked[k];
    syncSearchPickedUi(); return;
  }
  if (e.target.matches('input[name="gradepoint"]')){
    if (!sess || !sess.list.length) return;
    const glist = sess.list.filter(q => q.type === 'calc' || q.type === 'short');
    const q = glist[state.gradeIndex || 0];
    if (!q) return;
    const sel = $$('input[name="gradepoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {};
    sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const gc = $('#gradecov'); if (gc) gc.textContent = Math.round(cov * 100) + '%';
    const gs = $('#gradestars'); if (gs) gs.textContent = pointStars(cov);
    saveExamSession();
    return;
  }
  if (e.target.matches('input[name="recitepoint"]')){
    if (!sess || !sess.list[sess.i]) return;
    const q = sess.list[sess.i];
    const sel = $$('input[name="recitepoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {};
    sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const pc = $('#recitecov'); if (pc) pc.textContent = Math.round(cov * 100) + '%';
    savePracticeSession();
    return;
  }
  if (e.target.id === 'histcourse'){ state.historyCourse = e.target.value; render(); return; }
  if (e.target.id === 'histresult'){ state.historyResult = e.target.value; render(); return; }
  if (e.target.matches('input[name="shortpick"]')){
    const el = $('#shortpickcount'); if (el) el.textContent = $$('input[name="shortpick"]:checked').length;
    return;
  }
  if (e.target.matches('input[name="rememberpoint"]')){
    if (!sess || !sess.list[sess.i]) return;
    const q = sess.list[sess.i];
    const sel = $$('input[name="rememberpoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {};
    sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const pc = $('#remembercov'); if (pc) pc.textContent = Math.round(cov * 100) + '%';
    const ps = $('#rememberstars'); if (ps) ps.textContent = pointStars(cov);
    savePracticeSession();
    return;
  }
  if (e.target.matches('input[name="point"]')){
    if (!sess || !sess.list[sess.i]) return;
    const q = sess.list[sess.i];
    const sel = $$('input[name="point"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {};
    sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const pc = $('#pointcov'); if (pc) pc.textContent = Math.round(cov * 100) + '%';
    const ps = $('#pointstars'); if (ps) ps.textContent = pointStars(cov);
    if (sess.mode === 'exam') saveExamSession(); else savePracticeSession();
    return;
  }
  if (e.target.matches('[data-history-date]')){
    state.historyDate = e.target.value || '';
    render(); return;
  }
  const s = e.target.closest('[data-set]'); if (!s) return;
  const k = s.getAttribute('data-set');
  if (k === 'examtype') state.examType = s.value;
  else if (k === 'examtemplate'){
    const c = curCourse();
    const arr = (S.set.examTemplates && S.set.examTemplates[c.id]) || [];
    const t = arr[Number(s.value)];
    if (t && t.blueprint){
      S.set.examBlueprint = S.set.examBlueprint || {};
      S.set.examBlueprint[c.id] = JSON.parse(JSON.stringify(t.blueprint));
      S.set.examRevealMode = S.set.examRevealMode || {};
      S.set.examRevealMode[c.id] = t.revealMode || 'immediate';
      save(true); render(); toast('已加载模板');
    }
  }
  else if (k === 'order') state.pickOrder = s.value;
  else if (k === 'examreveal'){
    const c = curCourse();
    S.set.examRevealMode = S.set.examRevealMode || {};
    S.set.examRevealMode[c.id] = s.value;
    save(true);
  }
  else if (k === 'theme'){ S.set.theme = s.value; save(true); applyTheme(); }
  else if (k === 'autoDelay'){ S.set.autoDelay = +s.value; save(true); }
});

// 键盘快捷键
document.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' && e.target.classList.contains('fillin')){
    if (e.key === 'Enter'){ e.preventDefault(); const b = $('[data-act="submitfill"]'); if (b) b.click(); }
    return;
  }
  if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
  if (!sess || view !== 'run'){ if (e.key === 'Escape') go('home'); return; }
  const q = sess.list[sess.i];
  const k = e.key.toUpperCase();
  if (!q){ return; }

  if (q.type === 'judge' && (k === '1' || k === '2' || k === 'T' || k === 'F' || k === 'A' || k === 'B')){
    if (sess.answers[q.key] != null && !isAfterExamEditable()) return;
    const v = (k === '1' || k === 'T' || k === 'A') ? 'T' : 'F';
    doAnswer([v]); return;
  }
  if ((q.type === 'single' || q.type === 'multi') && (/^[1-5]$/.test(k) || /^[A-E]$/.test(k))){
    const pos = /^[1-5]$/.test(k) ? Number(k) - 1 : LET.indexOf(k);
    const orig = opt.order[pos];
    if (orig == null || pos >= q.options.length) return;
    const L = LET[orig];
    if (sess.answers[q.key] != null && !isAfterExamEditable()) return;
    if (q.type === 'multi'){
      sess.picked = sess.picked || {};
      const cur = sess.picked[q.key] || [];
      const i = cur.indexOf(L);
      if (i >= 0) cur.splice(i, 1); else cur.push(L);
      sess.picked[q.key] = cur;
      if (isAfterExamEditable()) afterExamMark(q, cur.slice());
      else if (sess.mode === 'exam') saveExamSession(); else savePracticeSession();
      renderRun();
    }
    else doAnswer([L]);
    return;
  }
  if (k === 'ENTER' || k === ' '){
    e.preventDefault();
    if (sess.answers[q.key] == null && q.type === 'multi'){
      const sel = (sess.picked && sess.picked[q.key]) || [];
      if (sel.length) doAnswer(sel.slice());
      else toast('请先勾选至少一个选项（点击选项即可）');
    }
    else nextQ(1);
    return;
  }
  if (k === 'ARROWRIGHT'){ nextQ(1); return; }
  if (k === 'ARROWLEFT'){ if (!sess || sess.mode !== 'quick') nextQ(-1); return; }
  if (k === 'F'){ const key = q.key; if (S.fav[key]) delete S.fav[key]; else S.fav[key] = Date.now(); save(true); renderRun(); chrome(); return; }
  if (k === 'S'){ if (!sess || sess.mode !== 'quick') openSheet(); return; }
  if (k === 'ESCAPE'){ const m = $('.modal'); if (m){ m.remove(); return; } go('home'); return; }
});

// 数值空格：聚焦时显示符号条；点按钮不丢输入焦点
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t && t.classList && t.classList.contains('fillin') && t.classList.contains('num')){ showMathBar(t); return; }
  if (t && t.closest && t.closest('.mathbar')) return;
  // 只在焦点进入其它输入类控件时收起；点击“提交答案”等按钮不主动收起，
  // 避免按钮上方符号条先消失导致布局上移、点击落空。
  if (t && t.matches && t.matches('input,textarea,select')) hideMathBar();
});
document.addEventListener('pointerdown', e => {
  const b = e.target && e.target.closest && e.target.closest('[data-math]');
  if (b) e.preventDefault();
});
document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('[data-math]');
  if (b){ insertMathSymbol(b.getAttribute('data-math')); return; }
});

// 课程顺序拖拽（桌面；移动端仍可用 ↑↓）
let dragCourseId = null;
function refreshOrderList(){
  const list = $('#courseOrderList');
  if (list) list.innerHTML = courseOrderRows();
}
document.addEventListener('dragstart', e => {
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (!row || !$('#courseOrderList')) return;
  dragCourseId = row.getAttribute('data-order-drag');
  row.classList.add('dragging');
  try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragCourseId); } catch (_) {}
});
document.addEventListener('dragover', e => {
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (!row || !dragCourseId) return;
  e.preventDefault();
  try { e.dataTransfer.dropEffect = 'move'; } catch (_) {}
  $$('#courseOrderList .order-row').forEach(x => x.classList.toggle('drag-over', x === row && x.getAttribute('data-order-drag') !== dragCourseId));
});
document.addEventListener('dragleave', e => {
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (row) row.classList.remove('drag-over');
});
document.addEventListener('drop', e => {
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (!row || !dragCourseId) return;
  e.preventDefault();
  const toId = row.getAttribute('data-order-drag');
  const from = COURSES.findIndex(c => c.id === dragCourseId), to = COURSES.findIndex(c => c.id === toId);
  dragCourseId = null;
  $$('#courseOrderList .order-row').forEach(x => x.classList.remove('drag-over', 'dragging'));
  if (from < 0 || to < 0 || from === to) return;
  const x = COURSES.splice(from, 1)[0]; COURSES.splice(to, 0, x);
  S.set.courseOrder = COURSES.map(c => c.id);
  save(true); render(); refreshOrderList();
});
document.addEventListener('dragend', () => {
  dragCourseId = null;
  $$('#courseOrderList .order-row').forEach(x => x.classList.remove('drag-over', 'dragging'));
});

// 专注模式：全屏优先 + CSS 回退；只在用户点击中请求全屏。
async function enterFocus(){
  if (!sess || view !== 'run') return;
  state.focusFor = sess; state.focus = true;
  hideFocusPrompt(); chrome();
  let fs = false;
  try {
    if (document.documentElement && document.documentElement.requestFullscreen){
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); }
      catch (_) { await document.documentElement.requestFullscreen(); }
      fs = !!document.fullscreenElement;
    }
  } catch (_) { fs = false; }
  state.focusFullscreen = fs;
  if (state.focus){
    if (fs) toast('已进入全屏专注，返回或按 Esc 退出');
    else toast('已进入专注模式，点右上角“显示导航”恢复');
  }
}
function exitFocus(){
  state.focus = false; state.focusFullscreen = false;
  hideFocusPrompt();
  try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (_) {}
  chrome();
}
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement){ state.focusFullscreen = true; return; }
  const wasFullscreen = state.focusFullscreen || state.focus === true && !!state.focusFor;
  state.focusFullscreen = false;
  if (state.focus && wasFullscreen){
    state.focus = false;
    hideFocusPrompt();
    chrome();
    toast('已退出全屏专注');
  }
});

// 顶栏按钮
$('#btnHome').addEventListener('click', () => {
  if (sess && sess.mode === 'single'){ backFromReview(); return; }
  if (sess && view === 'run'){
    if (sess.mode === 'exam'){
      if (confirm('退出模拟考？进度会保存，计时不会暂停。')){
        saveExamSession(); stopTimers(); go('home');
      }
      return;
    }
    if (confirm('暂时离开当前练习？进度会保留，可稍后继续。')){ stopTimers(); savePracticeSession(); sess = null; go('home'); }
    return;
  }
  go('home');
});
$('#btnStar').addEventListener('click', () => {
  if (!sess) return; const q = sess.list[sess.i];
  if (S.fav[q.key]) delete S.fav[q.key]; else S.fav[q.key] = Date.now();
  save(true); renderRun(); chrome();
});
$('#btnSheet').addEventListener('click', openSheet);
$('#btnSearch').addEventListener('click', () => { go('search'); });
$('#btnCourse').addEventListener('click', openCourseModal);
$('#btnFocus').addEventListener('click', () => {
  if (!sess || view !== 'run') return;
  if (state.focus) exitFocus(); else enterFocus();
});
$('#focusHandle').addEventListener('click', exitFocus);

// 页面隐藏/关闭时立即落盘；模考额外保存会话并提示
document.addEventListener('visibilitychange', () => {
  if (document.hidden){ captureDraft(); save(true); if (sess && sess.mode === 'exam') saveExamSession(); else if (sess && view === 'run') savePracticeSession(); }
});
window.addEventListener('beforeunload', (e) => {
  captureDraft();
  save(true);
  if (sess && sess.mode === 'exam' && view === 'run'){
    saveExamSession();
    e.preventDefault();
    e.returnValue = '';
  }
  if (sess && sess.mode !== 'exam' && view === 'run') savePracticeSession();
});
window.addEventListener('pagehide', () => { captureDraft(); save(true); if (sess && sess.mode === 'exam') saveExamSession(); else if (sess && view === 'run') savePracticeSession(); });
if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.set.theme === 'auto') applyTheme(); });

/* ---- 启动 ---- */
loadStore();             // 读取进度（需要 BY_KEY 来清洗孤儿题号）
applyTheme();
// 每次启动默认回到当前第一顺位课程；只有存在未完成的练习/模考会话时保留原课程。
const _pd = readPracticeSession(), _ed = readExamSession();
const _keepCourse = (_pd && _pd.course) || (_ed && _ed.course) || null;
if (_keepCourse && COURSE_MAP[_keepCourse]) S.course = _keepCourse;
else if (COURSES[0]) S.course = COURSES[0].id;
if (!_keepCourse && S.course === 'xigai') state.pickMode = 'remember';
state.examMinutes = (curCourse().exam && curCourse().exam.minutes) || 35;
state.examCount = (curCourse().exam && curCourse().exam.count) || 35;
if (!S.set.welcomed) view = 'welcome';
else if (resumePracticeSession()) setTimeout(() => toast('已恢复上次未完成的练习'), 400);
render();
