/* ==================================================================
   20-store.js — 数据模型、存档 v4（V2.1.0）、进度/范围/轮次、导入导出纯逻辑
   V2.1.0 信息架构：
     · 题目级 progress 全局共享（跨列表/模式）；按模式独立的 20 题轮次
     · 首页动态范围（全部/错题/收藏/薄弱/未刷）+ 自建/最近默认列表
     · 新存储键与旧版隔离；旧版存档仅在导入时映射；QMB1/2/3/4 均可解析
     · 今日练习入口隐藏；旧已存今日列表按普通列表保留
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 常量与课程数据
   --------------------------------------------------------------- */
const DATA = JSON.parse(document.getElementById('DATA').textContent);
const BUILTIN = (DATA.courses || []).slice().sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const KNOWLEDGE = DATA.knowledge || {};
const BUILTIN_KNOWLEDGE = Object.assign({}, KNOWLEDGE);

const APP_VERSION = 'V2.7.1';
const BANK_VERSION = '多学科';
const AUTHOR = 'JunBzG';
const REPO_URL = 'https://github.com/JunBzG/dajiba';
const ISSUE_URL = 'https://github.com/JunBzG/dajiba/issues/new';
const FEEDBACK_EMAIL = '1141079898@qq.com';

/* 全新存储键（V2.1.0）：与旧版 V1.x / V2.0.0 键完全隔离；旧键只读。 */
const LS_KEY = 'qmb_v21_bank';
const LS_BACKUP = 'qmb_v21_backup';
const LS_EXAM = 'qmb_v21_exam_session';
const LS_BANKS = 'qmb_banks_v1';           // 题库包（课程数据）沿用既有键，避免自定义课程丢失
const LS_PREFS_GUIDE = 'qmb_v21_guide_seen';
const LEGACY_SAVE_KEYS = ['qmb_bank_v3', 'qmb_bank_v2', 'qmb_bank_v1', 'qmb_bank', 'qmb_store', 'qmb_data_v0'];
const LEGACY_BACKUP_KEYS = ['qmb_backup_v3', 'qmb_backup_v1'];
const LEGACY_PRACTICE_KEYS = ['qmb_practice_session_v1', 'qmb_overview_session_v1'];
const HISTORY_MAX = 2000;
const STORE_CHAR_BUDGET = 1800000;
const STORE_VER = 4;
const EXAM_REPORT_MAX = 30;
const MODE_KEYS = ['seq', 'rand', 'remember', 'overview', 'quick'];
const MODE_LABEL = {
  seq: '顺序', rand: '乱序', remember: '闪记', overview: '速览', quick: '极速抢答',
  exam: '模考', single: '单题', daily: '今日练习'
};
const TYPE_CHIP = {
  single: '', multi: 'purple', judge: 'warn',
  fill: 'ok', calc: 'bad', short: 'purple'
};
const DIR_OTHER = { k: '?', name: '其他', short: '其他', icon: '', color: '#64748b' };
const SOURCE_LABEL = {
  default: '默认列表', all: '全部题目', wrong: '错题', fav: '收藏', weak: '薄弱点',
  unseen: '未刷题', dir: '方向', type: '题型', mix: '多学科混刷',
  manual: '手动勾选', exam: '模考', examples: '例题', saved: '自建列表', merge: '合并', intersect: '共同题'
};
const THEME_STYLES = [
  { k: 'editorial', name: '暖纸编辑', desc: '暖纸底 · 宋体标题 · 柔和海军蓝' },
  { k: 'fresh', name: '清爽蓝白', desc: '白卡浅底 · 蓝色点缀 · 极简克制' },
  { k: 'zine', name: '杂志手帐', desc: '高对比描边 · 点阵纸 · 手帐感' }
];
const THEME_STYLE_KEYS = THEME_STYLES.map(x => x.k);

/** 当前生效的课程目录 = 预装 bundle 中未卸载的 + 已安装用户包（同 id 用户包覆盖内置） */
let COURSES = [];
let COURSE_MAP = {};
let ALLQ = [];
let BY_KEY = {};
let DIRMAP = {};

const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;
function safeColor(v){ return SAFE_COLOR.test(String(v || '')) ? String(v) : '#2a5cf0'; }
function safeIcon(v){ return String(v || '').replace(/[<>&"']/g, '').slice(0, 4); }

function normalizeCourse(c, meta){
  c = Object.assign({}, c);
  meta = (meta && typeof meta === 'object') ? meta : { origin: meta ? 'local' : 'bundled', bundled: !meta };
  c.dirs = Array.isArray(c.dirs) ? c.dirs.map(d => Object.assign({}, d)) : [];
  c.qs = Array.isArray(c.questions) ? c.questions.map(q => Object.assign({}, q)) : [];
  c.color = safeColor(c.color);
  c.icon = safeIcon(c.icon);
  c.origin = meta.origin || 'bundled';
  c.bundled = !!meta.bundled;
  c.overridden = !!meta.overridden;
  c.installed = true;
  c.dirMap = {};
  c.dirs.forEach(d => {
    d.color = safeColor(d.color);
    if ('icon' in d) d.icon = safeIcon(d.icon);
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
  c.imported = c.origin !== 'bundled' || c.overridden;
  c.evidence = 'installed';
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
function courseDefaultCompare(a, b){
  const ua = String(a.updatedAt || ''), ub = String(b.updatedAt || '');
  if (ua !== ub) return ua < ub ? 1 : -1;
  return (a.order ?? 99) - (b.order ?? 99) || String(a.name).localeCompare(String(b.name), 'zh-CN');
}
function rebuildCatalogIndexes(){
  COURSE_MAP = {};
  COURSES.forEach(c => { COURSE_MAP[c.id] = c; });
  ALLQ = [].concat.apply([], COURSES.map(c => c.qs));
  BY_KEY = {};
  ALLQ.forEach(q => { BY_KEY[q.key] = q; });
  DIRMAP = {};
  COURSES.forEach(c => (c.dirs || []).forEach(d => {
    DIRMAP[c.id + ':' + d.id] = d;
    DIRMAP[c.id + ':' + d.k] = d;
    if (!DIRMAP[d.k]) DIRMAP[d.k] = d;
  }));
}
function activeBundledIds(){
  return new Set(BUILTIN.map(b => b.id));
}
function buildCatalog(){
  const packById = {};
  if (typeof PACK_RECORDS !== 'undefined' && Array.isArray(PACK_RECORDS)) PACK_RECORDS.forEach(r => { packById[r.id] = r; });
  const removed = new Set((typeof S !== 'undefined' && S && S.set && Array.isArray(S.set.removedBundled)) ? S.set.removedBundled : []);
  const byId = {};
  BUILTIN.forEach(b => {
    const pack = packById[b.id];
    if (pack){
      const c = Object.assign({}, pack.course);
      c.questions = pack.questions;
      if (!c.knowledge) c.knowledge = pack.knowledge;
      byId[b.id] = normalizeCourse(c, { origin: pack.origin, bundled: true, overridden: true });
    } else if (!removed.has(b.id)){
      byId[b.id] = normalizeCourse(b, { origin: 'bundled', bundled: true });
    }
  });
  Object.keys(packById).forEach(id => {
    if (byId[id]) return;
    const pack = packById[id];
    const c = Object.assign({}, pack.course);
    c.questions = pack.questions;
    if (!c.knowledge) c.knowledge = pack.knowledge;
    byId[id] = normalizeCourse(c, { origin: pack.origin, bundled: false });
  });
  const list = Object.keys(byId).map(k => byId[k]);
  const saved = (typeof S !== 'undefined' && S && S.set && Array.isArray(S.set.courseOrder)) ? S.set.courseOrder : [];
  if (saved.length){
    const rank = {};
    saved.forEach((id, i) => { if (!Object.prototype.hasOwnProperty.call(rank, id)) rank[id] = i; });
    list.sort((a, b) => {
      const ra = Object.prototype.hasOwnProperty.call(rank, a.id) ? rank[a.id] : 1e9;
      const rb = Object.prototype.hasOwnProperty.call(rank, b.id) ? rank[b.id] : 1e9;
      if (ra !== rb) return ra - rb;
      return courseDefaultCompare(a, b);
    });
  } else {
    list.sort(courseDefaultCompare);
  }
  COURSES = list;
  // 知识卡：预装取 bundle；用户覆盖/导入包取安装记录；社区/本地不继承内置
  Object.keys(KNOWLEDGE).forEach(k => { delete KNOWLEDGE[k]; });
  COURSES.forEach(c => {
    let kn = null;
    if (c.overridden){
      const p = packById[c.id];
      kn = p ? (p.knowledge || {}) : {};
    } else if (c.origin === 'bundled'){
      kn = BUILTIN_KNOWLEDGE[c.id] || {};
    } else {
      const p = packById[c.id];
      kn = p ? (p.knowledge || {}) : {};
    }
    if (kn && typeof kn === 'object' && !Array.isArray(kn)) KNOWLEDGE[c.id] = kn;
  });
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
  if (saved.length){
    const rank = {};
    saved.forEach((id, i) => { if (!Object.prototype.hasOwnProperty.call(rank, id)) rank[id] = i; });
    COURSES.sort((a, b) => {
      const ra = Object.prototype.hasOwnProperty.call(rank, a.id) ? rank[a.id] : 1e9;
      const rb = Object.prototype.hasOwnProperty.call(rank, b.id) ? rank[b.id] : 1e9;
      if (ra !== rb) return ra - rb;
      return courseDefaultCompare(a, b);
    });
  }
  S.set.courseOrder = COURSES.map(c => c.id);
  rebuildCatalogIndexes();
}
function syncCurrentCourse(){
  let changed = false;
  if (!COURSES.length){
    if (S.course !== ''){ S.course = ''; changed = true; }
  } else if (!COURSE_MAP[S.course]){
    S.course = COURSES[0].id;
    changed = true;
  }
  return changed;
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
  const list = $('#courseOrderList');
  if (list) list.innerHTML = courseOrderRows();
}

function courseOrderRows(){
  return COURSES.map((c, i) => `<div class="li order-row" draggable="true" data-order-drag="${esc(c.id)}">
    <div class="course-badge" style="--cc:${c.color}">${esc(courseInitial(c))}</div>
    <div class="grow"><b>${esc(c.name)}${c.imported ? ' <span class="badge neutral">导入</span>' : ''}</b><div class="tiny">${c.qs.length} 题 · 当前第 ${i + 1} 位</div></div>
    <div class="row" style="gap:6px">
      <button class="btn sm icon-only" data-course-up="${esc(c.id)}" ${i === 0 ? 'disabled' : ''} aria-label="上移 ${esc(c.short)}">${icon('chevron-up')}</button>
      <button class="btn sm icon-only" data-course-down="${esc(c.id)}" ${i === COURSES.length - 1 ? 'disabled' : ''} aria-label="下移 ${esc(c.short)}">${icon('chevron-down')}</button>
    </div>
  </div>`).join('');
}

function openCourseOrderModal(){
  modal('调整课程顺序', `<div class="list" id="courseOrderList">${courseOrderRows()}</div>`,
    { sub: '第一门为默认课程；新安装课程追加末尾，不自动抢默认；拖动或使用上下箭头，顺序保存在本机', foot: `<button type="button" class="btn secondary grow" data-act="courseorder-reset">恢复默认顺序</button><button type="button" class="btn primary grow" data-close="1">完成</button>` });
}

function dirOf(q) { return DIRMAP[q.course + ':' + q.dir] || DIRMAP[q.dir] || DIR_OTHER; }
function courseOf(q) { return COURSE_MAP[q.course] || COURSES[0]; }
function courseInitial(c){
  if (!c) return '?';
  if (c.icon) return c.icon;
  if (c.id === 'ai-cs-a') return 'AI';
  if (c.id === 'xigai') return '习';
  if (c.id === 'qmb') return '启';
  return String(c.short || c.name || '?').slice(0, 1);
}
function dirLabel(q){ const d = dirOf(q); return d.short || d.name || '其他'; }

/* ---------------------------------------------------------------
   2. 存储安全封装与工具
   --------------------------------------------------------------- */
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
function deepClone(o){ return o == null ? o : JSON.parse(JSON.stringify(o)); }

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const bt = () => '<code class="inl">' + String.fromCharCode(96);
const LET = 'ABCDEFGHIJ';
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
  const a = (arr || []).slice(), r = rand || rnd;
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(r() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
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
function fmtScore(v){
  const r = Math.round(v * 100) / 100;
  return (Math.abs(r % 1) < 1e-9) ? String(r) : String(r.toFixed(2)).replace(/0+$/, '').replace(/\.$/, '');
}
function fmtDate(ts){
  const d = new Date(ts || Date.now());
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}
function fmtDateTime(ts){
  const d = new Date(ts || Date.now());
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function relTime(ts){
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
  if (diff < 7 * 86400000) return Math.floor(diff / 86400000) + ' 天前';
  return fmtDate(ts);
}
function pct(n, d){ return d ? Math.round(n / d * 100) : 0; }
function clamp(n, a, b){ n = Number(n); return Math.max(a, Math.min(b, Number.isFinite(n) ? n : a)); }
function unique(arr){ const seen = new Set(); return (arr || []).filter(x => { if (seen.has(x)) return false; seen.add(x); return true; }); }
function chunk(arr, n){ const out = []; for (let i = 0; i < (arr || []).length; i += n) out.push(arr.slice(i, i + n)); return out; }
function download(name, text, type){
  const blob = new Blob([text], { type: type || 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------------------------------------------------------------
   3. V2.1.0 数据模型：设置 / 进度 / 范围 / 轮次
   --------------------------------------------------------------- */
const ROUND_SIZE_OPTIONS = [10, 20, 30, 50, 100];
const ROUND_SIZE_DEFAULT = 20;
const SCOPE_DEFS = [
  { id: 'all',    label: '全部', title: '全部题目', icon: 'layers' },
  { id: 'wrong',  label: '错题', title: '错题',     icon: 'flag' },
  { id: 'fav',    label: '收藏', title: '收藏',     icon: 'star' },
  { id: 'weak',   label: '薄弱', title: '薄弱点',   icon: 'target' },
  { id: 'unseen', label: '未刷', title: '未刷题',   icon: 'eye' }
];
const SCOPE_DEF_MAP = {};
SCOPE_DEFS.forEach(s => { SCOPE_DEF_MAP[s.id] = s; });

function defaultSettings(){
  return {
    theme: 'auto',              // auto | light | dark
    themeStyle: 'fresh',        // editorial | fresh | zine（新用户默认清爽蓝白）
    shuffleOpts: true,
    autoNext: true,
    autoDelay: 900,
    sound: true,
    bigFont: false,
    hiddenDirs: { 'ai-cs-a': ['c12'] },
    mixWeights: {},
    examBlueprint: {},
    examRevealMode: {},
    examAutoCard: {},
    examTemplates: {},
    courseOrder: [],
    removedBundled: [],
    searchHistory: [],
    welcomed: true
  };
}
function defaultModeOpts(mode){
  if (mode === 'seq') return { weakFirst: false, autoCard: true };
  if (mode === 'rand') return { autoCard: true };
  if (mode === 'remember') return { order: 'due' };
  if (mode === 'overview') return { order: 'original' };
  if (mode === 'quick') return { sec: 15, autoCard: true };
  return {};
}
function normalizeModeOpts(mode, o){
  const base = defaultModeOpts(mode);
  const src = (o && typeof o === 'object') ? o : {};
  const out = Object.assign({}, base);
  if ('weakFirst' in base) out.weakFirst = !!src.weakFirst;
  if ('autoCard' in base) out.autoCard = src.autoCard !== false;
  if ('order' in base){
    const allowed = mode === 'remember' ? ['due', 'original', 'random'] : ['original', 'random'];
    out.order = allowed.indexOf(src.order) >= 0 ? src.order : base.order;
  }
  if ('sec' in base){
    out.sec = Number(src.sec) || 15;
    if ([10, 15, 20, 30].indexOf(out.sec) < 0) out.sec = 15;
  }
  return out;
}
function normalizeRoundSize(n){
  n = Number(n);
  if (ROUND_SIZE_OPTIONS.indexOf(n) >= 0) return n;
  return ROUND_SIZE_DEFAULT;
}
function blankStore(){
  return {
    v: STORE_VER,
    app: APP_VERSION,
    bank: BANK_VERSION,
    created: Date.now(),
    updated: Date.now(),
    course: (COURSES[0] && COURSES[0].id) || '',
    progress: {},                 // 题目级进度（全局共享）
    fav: {}, notes: {},
    exam: [], history: [],        // 模考报告 / 事件日志
    examDynamic: [], historyDynamic: [], // 动态题实例；旧 App 不读取
    lists: [],
    scopeByCourse: {},            // 每门课记住当前范围
    recentListIds: [],            // 最近使用的列表（自建 + 被使用的默认）
    rounds: {},                   // 当前范围的 5 模式独立轮次
    mode: 'seq',
    onlyUnseen: true,             // 全局“只刷未刷题”，默认开
    modeOpts: {},                 // 按模式全局一份
    roundSizes: {},               // 每模式题量
    set: defaultSettings()
  };
}
let S = blankStore();

function newListId(){
  return 'l-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

/* ---- 列表读取与归一化 ---- */
function validKey(k){ return typeof k === 'string' && !!BY_KEY[k]; }
function normalizeListRecord(l){
  if (!l || typeof l !== 'object') return null;
  const id = String(l.id || '');
  if (!id) return null;
  const name = String(l.name || '未命名列表').trim().slice(0, 40) || '未命名列表';
  const keys = unique((Array.isArray(l.keys) ? l.keys : []).filter(k => typeof k === 'string'));
  const courseId = (l.courseId === '__mix__' || COURSE_MAP[l.courseId]) ? l.courseId : (keys.length ? (keys.every(k => BY_KEY[k] && BY_KEY[k].course === (BY_KEY[keys[0]] || {}).course) ? BY_KEY[keys[0]].course : '__mix__') : ((COURSES[0] && COURSES[0].id) || ''));
  let source = String(l.source || (l.default ? 'default' : 'saved'));
  const legacyDaily = !!(l.legacyDaily || source === 'daily');
  if (source === 'daily' && !l.ephemeral) source = 'saved'; // 旧已存今日列表按普通列表保留
  return {
    id, name, courseId,
    default: !!l.default,
    ephemeral: false,
    source,
    legacyDaily,
    keys,
    createdAt: Number(l.createdAt) || Date.now(),
    updatedAt: Number(l.updatedAt) || Date.now(),
    customized: !!l.customized,
    note: l.note ? String(l.note).slice(0, 200) : ''
  };
}
function listById(id){ return ((S && S.lists) || []).find(l => l.id === id) || null; }
function listValidKeys(list){
  if (!list) return [];
  return (list.keys || []).filter(k => BY_KEY[k]);
}
function listMissingCount(list){ return (list && list.keys || []).filter(k => !BY_KEY[k]).length; }
function listCourseLabel(list){
  if (!list) return '';
  if (list.courseId === '__mix__') return '多学科';
  const c = COURSE_MAP[list.courseId];
  return c ? c.short : (list.courseId || '');
}
function listCourseIds(list){
  return unique(listValidKeys(list).map(k => BY_KEY[k].course));
}
function listSourceLabel(list){
  if (!list) return '';
  if (list.default) return '默认列表';
  return SOURCE_LABEL[list.source] || '自建列表';
}
function isMixedList(list){
  if (!list) return false;
  return list.courseId === '__mix__' || listCourseIds(list).length > 1;
}
function isLegacyDailyList(list){
  if (!list) return false;
  return list.legacyDaily === true || /^今日练习/.test(String(list.name || ''));
}
function listCourseColor(list){
  if (!list || isMixedList(list)) return '';
  const c = COURSE_MAP[list.courseId];
  return c && c.color ? c.color : '';
}
function defaultKeysForCourse(c){
  if (!c) return [];
  try { return (typeof seqListFor === 'function' ? seqListFor(c, null) : practicePool(c)).map(q => q.key); }
  catch(e){ return practicePool(c).map(q => q.key); }
}

/* ---- 范围（首页动态/列表）与最近列表 ---- */
function normalizeScope(raw, cid){
  if (raw && raw.kind === 'list' && listById(raw.id)) return { kind: 'list', id: raw.id };
  if (raw && raw.kind === 'dynamic' && SCOPE_DEF_MAP[raw.id]) return { kind: 'dynamic', id: raw.id };
  return { kind: 'dynamic', id: 'all' };
}
function scopeKeyOf(scope){
  if (!scope) return '';
  return scope.kind === 'list' ? ('list:' + scope.id) : ('dyn:' + scope.id);
}
function currentScope(cid){
  const c = cid || S.course;
  let sc = S.scopeByCourse && S.scopeByCourse[c];
  if (sc && sc.kind === 'list' && !listById(sc.id)) sc = null;
  if (sc && sc.kind === 'dynamic' && !SCOPE_DEF_MAP[sc.id]) sc = null;
  if (!sc) sc = { kind: 'dynamic', id: 'all' };
  return sc;
}
function scopeDefOf(scope){
  if (scope && scope.kind === 'dynamic') return SCOPE_DEF_MAP[scope.id] || SCOPE_DEF_MAP.all;
  return null;
}
function scopeLabel(scope){
  if (scope.kind === 'list'){ const l = listById(scope.id); return l ? l.name : '列表'; }
  return (scopeDefOf(scope) || SCOPE_DEF_MAP.all).title;
}
function scopeShortLabel(scope){
  if (scope.kind === 'list'){ const l = listById(scope.id); return l ? l.name : '列表'; }
  return (scopeDefOf(scope) || SCOPE_DEF_MAP.all).label;
}
function scopeUsesOnlyUnseen(scope){
  if (!scope) return false;
  return scope.kind === 'list' || (scope.kind === 'dynamic' && scope.id === 'all');
}

function touchRecentList(listId){
  const l = listById(listId);
  if (!l || l.ephemeral) return;
  S.recentListIds = unique([listId].concat(Array.isArray(S.recentListIds) ? S.recentListIds : []))
    .filter(id => { const x = listById(id); return !!(x && !x.ephemeral && !isLegacyDailyList(x) && !isMixedList(x)); })
    .slice(0, 8);
}
function recentLists(){
  const ids = Array.isArray(S.recentListIds) ? S.recentListIds : [];
  const arr = ids.map(id => listById(id)).filter(l => !!(l && !l.ephemeral && !isLegacyDailyList(l) && !isMixedList(l) && (l.courseId === '__mix__' || COURSE_MAP[l.courseId])));
  const curId = S.course;
  const cur = arr.filter(l => l.courseId === curId);
  const other = arr.filter(l => l.courseId !== curId);
  const sc = currentScope();
  if (sc.kind === 'list'){
    const i = cur.findIndex(l => l.id === sc.id);
    if (i > 0) cur.unshift(cur.splice(i, 1)[0]);
  }
  return cur.concat(other).slice(0, 8);
}
function clearRounds(){
  S.rounds = {};
  if (state) state.roundTick = 0;
}
/** 范围变化（换列表/动态/课程）：静默结束所有模式轮次；不显示小结 */
function clearRoundsOnScopeChange(){ clearRounds(); }
function setScope(scope, opts){
  opts = opts || {};
  const cid = opts.courseId || S.course;
  const ns = normalizeScope(scope, cid);
  const prev = currentScope(cid);
  const changed = scopeKeyOf(prev) !== scopeKeyOf(ns) || (opts.courseChanged && opts.courseChanged === true);
  S.scopeByCourse = S.scopeByCourse || {};
  S.scopeByCourse[cid] = ns;
  if (ns.kind === 'list') touchRecentList(ns.id);
  if (changed) clearRoundsOnScopeChange();
  if (opts.mode && MODE_KEYS.indexOf(opts.mode) >= 0) S.mode = opts.mode;
  if (opts.save !== false) save();
  return true;
}
function currentListScope(){
  const sc = currentScope();
  return sc.kind === 'list' ? listById(sc.id) : null;
}
/** 兼容旧调用：只取当前列表范围（动态范围返回 null） */
function getCurrentList(){ return currentListScope(); }
/** 选中一个列表并切到指定/上次模式：等价于切范围（静默结束所有轮次） */
function setCurrentListAndMode(listId, mode){
  const l = listById(listId);
  if (!l) return false;
  let cid = S.course;
  let courseChanged = false;
  if (l.courseId !== '__mix__' && COURSE_MAP[l.courseId]){
    cid = l.courseId;
    if (S.course !== cid){
      courseChanged = true;
      S.course = cid;
      if (typeof ensureExamState === 'function' && typeof state !== 'undefined' && state && state.exam){
        const cc = COURSE_MAP[cid];
        const ex = ensureExamState();
        ex.minutes = (cc.exam && cc.exam.minutes) || 120;
        ex.count = (cc.exam && cc.exam.count) || 35;
      }
      if (typeof state !== 'undefined' && state){ state.examReport = null; if (state.search) state.search.picked = {}; }
    }
  }
  const m = (mode && MODE_KEYS.indexOf(mode) >= 0) ? mode : (S.mode && MODE_KEYS.indexOf(S.mode) >= 0 ? S.mode : 'seq');
  setScope({ kind: 'list', id: l.id }, { courseId: cid, mode: m, courseChanged, save: false });
  S.mode = m;
  save();
  return true;
}
function setCurrentList(id, opts){
  return setCurrentListAndMode(id, (opts && opts.mode) || S.mode);
}

/** 确保默认列表、范围、最近列表、轮次结构有效；返回值是否有变更 */
function ensureDefaultLists(){
  if (!S || !Array.isArray(S.lists)) S.lists = [];
  let changed = false;
  if (!S.scopeByCourse || typeof S.scopeByCourse !== 'object') { S.scopeByCourse = {}; changed = true; }
  if (!Array.isArray(S.recentListIds)) { S.recentListIds = []; changed = true; }
  if (!S.rounds || typeof S.rounds !== 'object') { S.rounds = {}; changed = true; }
  if (typeof S.onlyUnseen !== 'boolean') { S.onlyUnseen = true; changed = true; }
  if (!S.modeOpts || typeof S.modeOpts !== 'object') { S.modeOpts = {}; changed = true; }
  if (!S.roundSizes || typeof S.roundSizes !== 'object') { S.roundSizes = {}; changed = true; }
  if (!S.progress || typeof S.progress !== 'object') { S.progress = {}; changed = true; }
  if (!S.fav || typeof S.fav !== 'object') { S.fav = {}; changed = true; }
  if (!S.notes || typeof S.notes !== 'object') { S.notes = {}; changed = true; }
  if (!Array.isArray(S.exam)) { S.exam = []; changed = true; }
  if (!Array.isArray(S.history)) { S.history = []; changed = true; }
  if (!Array.isArray(S.examDynamic)) { S.examDynamic = []; changed = true; }
  if (!Array.isArray(S.historyDynamic)) { S.historyDynamic = []; changed = true; }
  // 旧临时今日列表在新版不再保留（主存档由导入转换时也会丢弃）；仅保留普通列表
  const ephemeral = S.lists.filter(l => l && l.ephemeral);
  if (ephemeral.length){
    const ids = new Set(ephemeral.map(l => l.id));
    S.lists = S.lists.filter(l => !ids.has(l.id));
    S.recentListIds = S.recentListIds.filter(id => !ids.has(id));
    changed = true;
  }
  S.lists = S.lists.map(normalizeListRecord).filter(Boolean);
  // 去重
  const seen = new Set();
  S.lists = S.lists.filter(l => { if (seen.has(l.id)) return false; seen.add(l.id); return true; });
  // 默认列表已退场：只保留用户自建列表；不再自动创建默认列表。
  // 卸载课程保留自建列表与进度；重新安装同 id 后按题号恢复。
  // 清理无主/无效列表（保留跨课程/混合列表）
  S.recentListIds = S.recentListIds.filter(id => { const l = listById(id); return !!(l && !l.ephemeral); }).slice(0, 8);
  // 每门课范围：默认动态全部；列表不存在则回全部
  const scopes = S.scopeByCourse || {};
  Object.keys(scopes).forEach(cid => {
    const sc = scopes[cid];
    if (!COURSE_MAP[cid] || !sc || (sc.kind === 'list' && !listById(sc.id)) || (sc.kind === 'dynamic' && !SCOPE_DEF_MAP[sc.id])){
      delete scopes[cid]; changed = true;
    }
  });
  COURSES.forEach(c => {
    if (!scopes[c.id]){ scopes[c.id] = { kind: 'dynamic', id: 'all' }; changed = true; }
  });
  if (syncCurrentCourse()) changed = true;
  // 模式设置 / 题量
  MODE_KEYS.forEach(m => {
    if (!S.modeOpts[m]){ S.modeOpts[m] = defaultModeOpts(m); changed = true; }
    else { const n = normalizeModeOpts(m, S.modeOpts[m]); if (JSON.stringify(n) !== JSON.stringify(S.modeOpts[m])){ S.modeOpts[m] = n; changed = true; } }
    if (!S.roundSizes[m]){ S.roundSizes[m] = ROUND_SIZE_DEFAULT; changed = true; }
    else { const n = normalizeRoundSize(S.roundSizes[m]); if (n !== S.roundSizes[m]){ S.roundSizes[m] = n; changed = true; } }
  });
  Object.keys(S.modeOpts).forEach(m => { if (MODE_KEYS.indexOf(m) < 0){ delete S.modeOpts[m]; changed = true; } });
  Object.keys(S.roundSizes).forEach(m => { if (MODE_KEYS.indexOf(m) < 0){ delete S.roundSizes[m]; changed = true; } });
  if (MODE_KEYS.indexOf(S.mode) < 0){ S.mode = 'seq'; changed = true; }
  // 轮次必须属于当前范围；换列表/切换课程后自动作废
  const curKey = scopeKeyOf(currentScope(S.course));
  Object.keys(S.rounds).forEach(m => {
    const rd = S.rounds[m];
    if (MODE_KEYS.indexOf(m) < 0 || !rd){ delete S.rounds[m]; changed = true; return; }
    if (rd.scopeKey && rd.scopeKey !== curKey){ delete S.rounds[m]; changed = true; return; }
    if (!Array.isArray(rd.keys) || !rd.keys.length){ delete S.rounds[m]; changed = true; }
  });
  return changed;
}
/* ---------------------------------------------------------------
   4. 范围取题 / 轮次构建 / 模式设置（支持传入 store，便于导入预览）
   --------------------------------------------------------------- */
function currentScopeFor(st, cid){
  const c = cid || (st && st.course) || S.course;
  let sc = st && st.scopeByCourse && st.scopeByCourse[c];
  if (sc && sc.kind === 'list' && !listByIdIn(st, sc.id)) sc = null;
  if (sc && sc.kind === 'dynamic' && !SCOPE_DEF_MAP[sc.id]) sc = null;
  return sc || { kind: 'dynamic', id: 'all' };
}
function isDoneIn(st, key){ return !!(st && st.progress && st.progress[key] && st.progress[key].done); }
function doneCountIn(st, keys){ return (keys || []).filter(k => isDoneIn(st, k)).length; }
function wrongKeysIn(st, cid){
  const course = cid || (st && st.course) || S.course;
  return Object.keys((st && st.progress) || {}).filter(k => BY_KEY[k] && BY_KEY[k].course === course && st.progress[k] && st.progress[k].wrongBook);
}
function favKeysIn(st, cid){
  const course = cid || (st && st.course) || S.course;
  return Object.keys((st && st.fav) || {}).filter(k => BY_KEY[k] && BY_KEY[k].course === course && st.fav[k]);
}
const wrongKeys = cid => wrongKeysIn(S, cid);
const favKeys = cid => favKeysIn(S, cid);

function weakInfoFor(st, key){
  const q = BY_KEY[key];
  if (!q) return null;
  const p = (st.progress && st.progress[key]) || null;
  if (!p || !p.done) return null;
  const now = Date.now();
  const attempts = p.attempts || 0;
  const rightTimes = p.right || 0;
  const wrongTimes = p.wrong || 0;
  const accuracy = attempts ? rightTimes / attempts : 0;
  const mastery = clamp(Number(p.mastery) || 0, 0, 100);
  const wrongBook = !!p.wrongBook;
  const due = Number(p.due) || 0;
  const overdue = !!(due && due <= now);
  const lastWrong = (p.lastResult === 'bad' ? (p.lastAt || 0) : 0);
  const recency = lastWrong ? Math.max(0, 1 - (now - lastWrong) / (14 * 86400000)) : 0;
  // 薄弱 = 在错题本 / 掌握度 < 60 / 复习到期；未做过不进薄弱
  const isWeak = wrongBook || mastery < 60 || overdue;
  let score = (100 - mastery) * 0.9 + (wrongBook ? 20 : 0) + Math.min(30, wrongTimes * 2) + (overdue ? 15 : 0) + recency * 4;
  return { key, wrongN: wrongTimes, wrongTimes, rightTimes, attempts, accuracy, mastery, wrongBook, lastWrong, due, overdue, isWeak, score };
}
function weakInfo(key){ return weakInfoFor(S, key); }
function weakFirstSortFor(st, keys){
  return keys.map((k, i) => ({ k, i, s: (weakInfoFor(st, k) || { score: 0 }).score }))
    .sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.k);
}
function weakFirstSort(keys){ return weakFirstSortFor(S, keys); }
const WEAK_SORTS = [
  { k: 'balanced', label: '综合薄弱度' },
  { k: 'wrongCount', label: '错误次数' },
  { k: 'recentWrong', label: '最近错误' },
  { k: 'mastery', label: '掌握度从低到高' },
  { k: 'dueReview', label: '到期复习优先' }
];
function weakKeysForStore(st, cid, opts){
  opts = opts || {};
  const courseId = cid || (st && st.course) || S.course;
  const sort = opts.sort || 'balanced';
  let pool = ALLQ.filter(q => q.course === courseId).map(q => weakInfoFor(st, q.key)).filter(x => x && x.isWeak);
  if (!pool.length) return [];
  if (sort === 'wrongCount') pool.sort((a, b) => b.wrongN - a.wrongN || b.lastWrong - a.lastWrong || a.key.localeCompare(b.key));
  else if (sort === 'recentWrong') pool.sort((a, b) => b.lastWrong - a.lastWrong || b.wrongN - a.wrongN || a.key.localeCompare(b.key));
  else if (sort === 'mastery') pool.sort((a, b) => a.mastery - b.mastery || b.wrongN - a.wrongN || b.lastWrong - a.lastWrong);
  else if (sort === 'dueReview') pool.sort((a, b) => {
    const da = a.due || Infinity, db = b.due || Infinity;
    if (da !== db) return da - db;
    return b.wrongN - a.wrongN;
  });
  else pool.sort((a, b) => b.score - a.score || b.wrongN - a.wrongN || b.lastWrong - a.lastWrong);
  const limit = opts.limit ? clamp(opts.limit, 1, 500) : pool.length;
  return pool.slice(0, limit).map(x => x.key);
}
function weakKeysFor(cid, opts){ return weakKeysForStore(S, cid, opts); }
function weakCountForStore(st, cid){
  const courseId = cid || (st && st.course) || S.course;
  return ALLQ.filter(q => q.course === courseId).filter(q => { const w = weakInfoFor(st, q.key); return w && w.isWeak; }).length;
}
function weakCountFor(cid){ return weakCountForStore(S, cid); }

/** 首页动态范围的基础题序（应用模式顺序前） */
function scopeBaseKeysFor(st, scope, cid){
  const c = COURSE_MAP[cid || (st && st.course) || S.course] || COURSES[0];
  if (!c) return [];
  if (scope && scope.kind === 'list'){
    const l = listByIdIn(st, scope.id);
    return listValidKeys(l);
  }
  const id = scope && scope.id;
  if (id === 'all') return defaultKeysForCourse(c);
  if (id === 'unseen') return defaultKeysForCourse(c).filter(k => !isDoneIn(st, k));
  if (id === 'wrong'){
    return wrongKeysIn(st, c.id).map(k => ({ k, w: weakInfoFor(st, k) || { score: 0, lastWrong: 0 } }))
      .sort((a, b) => b.w.score - a.w.score || b.w.lastWrong - a.w.lastWrong || a.k.localeCompare(b.k)).map(x => x.k);
  }
  if (id === 'fav'){
    return favKeysIn(st, c.id).sort((a, b) => ((st.fav && st.fav[b]) || 0) - ((st.fav && st.fav[a]) || 0) || a.localeCompare(b));
  }
  if (id === 'weak') return weakKeysForStore(st, c.id, { sort: 'balanced' });
  return [];
}
function scopeBaseKeys(scope, cid){ return scopeBaseKeysFor(S, scope, cid); }
/** 当前范围是否至少有一道可解析到命题卡的题（只见 propositionId，不把普通 points 当卡） */
function scopeHasPropositionCards(scope, st){
  const keys = scopeBaseKeysFor(st || S, scope || currentScope(), S.course) || [];
  for (const k of keys){
    const q = BY_KEY[k];
    if (!q || !q.propositionId) continue;
    const c = courseOf(q);
    if (c && c.propositions && c.propositions[q.propositionId]) return true;
  }
  return false;
}

/** 当前模式设置快照（用于轮次、变更比较） */
function roundSettingsSnapshotFor(st, mode, scope){
  const opt = normalizeModeOpts(mode, (st && st.modeOpts && st.modeOpts[mode]) || {});
  const out = Object.assign({}, opt);
  if (scopeUsesOnlyUnseen(scope) && mode !== 'overview') out.onlyUnseen = !!(st && st.onlyUnseen);
  out.roundSize = normalizeRoundSize(st && st.roundSizes && st.roundSizes[mode]);
  return out;
}
function roundSettingsSnapshot(mode){ return roundSettingsSnapshotFor(S, mode, currentScope()); }
function currentRoundSize(mode){ return normalizeRoundSize(S.roundSizes && S.roundSizes[mode]); }
function modeOnlyUnseenShown(mode){
  return mode !== 'overview' && scopeUsesOnlyUnseen(currentScope());
}

/** 按模式排序 / 过滤后的本轮候选题序 */
function buildRoundKeysForStore(st, mode, scopeArg){
  const scope = scopeArg || currentScopeFor(st);
  const opt = normalizeModeOpts(mode, (st.modeOpts && st.modeOpts[mode]) || {});
  let keys = scopeBaseKeysFor(st, scope);
  if (mode === 'quick') keys = keys.filter(k => BY_KEY[k] && SEQ_OBJ_TYPES.has(BY_KEY[k].type));
  if (mode !== 'overview' && scopeUsesOnlyUnseen(scope) && st.onlyUnseen) keys = keys.filter(k => !isDoneIn(st, k));
  if (mode === 'seq'){
    if (opt.weakFirst) keys = weakFirstSortFor(st, keys);
    return keys;
  }
  if (mode === 'rand') return shuffle(keys);
  if (mode === 'remember'){
    if (opt.order === 'random') return shuffle(keys);
    if (opt.order === 'due'){
      return keys.map((k, i) => ({ k, i, due: ((st.progress && st.progress[k] && st.progress[k].due) || 0) }))
        .sort((a, b) => a.due - b.due || a.i - b.i).map(x => x.k);
    }
    return keys;
  }
  if (mode === 'overview') return opt.order === 'random' ? shuffle(keys) : keys;
  if (mode === 'quick') return shuffle(keys);
  return keys;
}
function buildRoundKeys(mode){ return buildRoundKeysForStore(S, mode, currentScope()); }

function normalizeRound(rd, mode){
  if (!rd || typeof rd !== 'object' || !Array.isArray(rd.keys)) return null;
  const keys = unique(rd.keys.filter(k => typeof k === 'string'));
  if (!keys.length) return null;
  const m = MODE_KEYS.indexOf(mode || rd.mode) >= 0 ? (mode || rd.mode) : 'seq';
  const scope = currentScope();
  const fallbackOpt = roundSettingsSnapshotFor(S, m, scope);
  const rawOpt = (rd.opt && typeof rd.opt === 'object') ? rd.opt : {};
  const opt = normalizeModeOpts(m, rawOpt);
  if (typeof rawOpt.onlyUnseen === 'boolean') opt.onlyUnseen = rawOpt.onlyUnseen;
  else if (rawOpt.onlyUnseen == null && m !== 'overview' && scopeUsesOnlyUnseen(scope)) opt.onlyUnseen = !!S.onlyUnseen;
  opt.roundSize = normalizeRoundSize(rawOpt.roundSize || rd.roundSize || fallbackOpt.roundSize);
  const obj = (x, def) => (x && typeof x === 'object' && !Array.isArray(x)) ? x : (def || {});
  return {
    mode: m,
    scopeKey: rd.scopeKey || scopeKeyOf(scope),
    keys,
    i: clamp(Number(rd.i) || 0, 0, keys.length),
    answers: obj(rd.answers), correct: obj(rd.correct), picked: obj(rd.picked),
    drafts: obj(rd.drafts), fillDrafts: obj(rd.fillDrafts), pointSel: obj(rd.pointSel), pointNo: obj(rd.pointNo),
    submitted: obj(rd.submitted), pointCur: obj(rd.pointCur), pointExpanded: obj(rd.pointExpanded), pointSnap: obj(rd.pointSnap),
    ansSec: obj(rd.ansSec), disp: obj(rd.disp), seen: obj(rd.seen), instances: obj(rd.instances),
    startedAt: Number(rd.startedAt) || Date.now(),
    updatedAt: Number(rd.updatedAt) || Date.now(),
    completed: !!rd.completed || (Number(rd.i) >= keys.length),
    ended: !!rd.ended,
    endedAt: Number(rd.endedAt) || 0,
    combo: Number(rd.combo) || 0,
    comboBest: Number(rd.comboBest) || 0,
    opt,
    roundSize: opt.roundSize
  };
}
function getRound(mode){
  const rd = S.rounds && S.rounds[mode];
  if (!rd) return null;
  return normalizeRound(Object.assign({ mode }, rd), mode);
}
function setRound(mode, rd, opts){
  if (!S.rounds || typeof S.rounds !== 'object') S.rounds = {};
  if (!rd){ delete S.rounds[mode]; if (!(opts && opts.noSave)) save(); return null; }
  const ns = normalizeRound(rd, mode);
  if (!ns){ delete S.rounds[mode]; if (!(opts && opts.noSave)) save(); return null; }
  ns.mode = mode;
  ns.updatedAt = Date.now();
  S.rounds[mode] = ns;
  if (!(opts && opts.noSave)) save();
  return ns;
}
function roundStats(rd){
  if (!rd) return { total: 0, processed: 0, answered: 0, seen: 0, i: 0, completed: false, ended: false, pct: 0, label: '未开始', progress: 0 };
  const keys = rd.keys || [];
  const total = keys.length;
  const answered = keys.filter(k => rd.answers && rd.answers[k] != null).length;
  const seen = keys.filter(k => rd.seen && rd.seen[k]).length;
  const i = clamp(Number(rd.i) || 0, 0, total);
  const processed = rd.mode === 'overview' ? seen : answered;
  const completed = !!rd.completed || (rd.mode === 'overview' ? i >= total : answered >= total);
  const ended = !!rd.ended;
  let label = '未开始';
  if (rd.mode === 'overview') label = completed ? '已看完' : processed ? ('已看 ' + processed + ' / ' + total) : '未开始';
  else if (rd.mode === 'remember') label = completed ? '已完成' : processed ? ('已评 ' + processed + ' / ' + total) : '未开始';
  else label = completed ? '已完成' : processed ? ('已答 ' + processed + ' / ' + total) : '未开始';
  return { total, processed, answered, seen, i, completed, ended, pct: total ? Math.round(processed / total * 100) : 0, label, progress: total ? processed / total : 0 };
}
function sessionStats(rd){ return roundStats(rd); }
function sessionHasProgress(rd){
  if (!rd) return false;
  const st = roundStats(rd);
  return st.completed || st.ended || st.processed > 0 || st.i > 0;
}
function roundHasProgress(rd){ return sessionHasProgress(rd); }

function modeBlockReason(mode){
  const scope = currentScope();
  const base = scopeBaseKeys(scope);
  if (!base.length){
    if (scope.kind === 'dynamic' && scope.id === 'unseen') return 'unseen-empty';
    return 'empty';
  }
  const eligible = buildRoundKeys(mode);
  if (eligible.length) return '';
  if (mode === 'overview') return 'empty';
  if (mode === 'quick' && !base.some(k => BY_KEY[k] && SEQ_OBJ_TYPES.has(BY_KEY[k].type))) return 'quick-no-objective';
  if (scopeUsesOnlyUnseen(scope) && S.onlyUnseen) return 'all-seen';
  if (mode === 'quick') return 'quick-no-objective';
  return 'empty';
}
function blockReasonText(reason, scope){
  if (reason === 'all-seen') return '关闭「只刷未刷题」可继续复习，或换一个范围。';
  if (reason === 'quick-no-objective') return '换个范围，或改用顺序 / 闪记 / 速览。';
  if (reason === 'unseen-empty') return '当前课程已经全部刷过了。';
  if (scope && scope.kind === 'list') return '去选题页添加题目，或换个范围。';
  return '这个范围还没有题目，换个范围试试。';
}
function predictedRoundSize(mode){
  const scope = currentScope();
  const eligible = buildRoundKeys(mode);
  return Math.min(currentRoundSize(mode), eligible.length);
}
function eligibleCount(mode){ return buildRoundKeys(mode).length; }

/* ---- 模式设置（按模式全局一份） ---- */
function getModeOpts(modeOrListId, maybeMode){
  const mode = (maybeMode && MODE_KEYS.indexOf(maybeMode) >= 0) ? maybeMode : modeOrListId;
  return normalizeModeOpts(mode, S.modeOpts && S.modeOpts[mode]);
}
function setModeOpts(modeOrListId, maybeOpts, maybeMode){
  let mode = modeOrListId, opt = maybeOpts;
  if (maybeMode && MODE_KEYS.indexOf(maybeMode) >= 0){ mode = maybeMode; opt = maybeOpts; }
  if (MODE_KEYS.indexOf(mode) < 0) return;
  S.modeOpts = S.modeOpts || {};
  S.modeOpts[mode] = normalizeModeOpts(mode, opt);
  save();
}
function optsEqual(a, b){
  return JSON.stringify(normalizeModeOpts((a && a.mode) || 'seq', a)) === JSON.stringify(normalizeModeOpts((b && b.mode) || 'seq', b));
}
function currentMode(){ return S.mode && MODE_KEYS.indexOf(S.mode) >= 0 ? S.mode : 'seq'; }
function setCurrentMode(mode){
  if (MODE_KEYS.indexOf(mode) < 0) return false;
  S.mode = mode;
  if (typeof state !== 'undefined' && state) state.mode = mode;
  save();
  return true;
}
function getRoundSize(mode){ return normalizeRoundSize(S.roundSizes && S.roundSizes[mode]); }
function setRoundSize(mode, size){
  if (MODE_KEYS.indexOf(mode) < 0) return;
  S.roundSizes = S.roundSizes || {};
  S.roundSizes[mode] = normalizeRoundSize(size);
  save();
}
function getOnlyUnseen(){ return S.onlyUnseen !== false; }
function setOnlyUnseen(v){
  S.onlyUnseen = !!v;
  save();
}
/** 当前模式设置是否已偏离已有轮次的快照（用于“继续本轮”前的提示） */
function roundSettingsChanged(mode){
  const rd = getRound(mode);
  if (!rd) return false;
  const cur = roundSettingsSnapshot(mode);
  return JSON.stringify(cur) !== JSON.stringify(rd.opt);
}

/** 构造新轮（纯函数，基于 store） */
function buildRoundForStore(st, mode, scopeArg){
  const scope = scopeArg || currentScopeFor(st);
  const opt = roundSettingsSnapshotFor(st, mode, scope);
  const keys = buildRoundKeysForStore(st, mode, scope).slice(0, opt.roundSize);
  if (!keys.length) return null;
  const now = Date.now();
  return {
    mode, scopeKey: scopeKeyOf(scope), keys, i: 0,
    answers: {}, correct: {}, picked: {}, drafts: {}, fillDrafts: {}, pointSel: {}, pointNo: {},
    ansSec: {}, disp: {}, seen: {},
    startedAt: now, updatedAt: now, completed: false, ended: false, endedAt: 0,
    combo: 0, comboBest: 0, opt, roundSize: opt.roundSize
  };
}
function buildRound(mode){ return buildRoundForStore(S, mode, currentScope()); }
function buildListSession(list, mode, opts){
  // 兼容旧调用：列表 -> 列表范围；忽略旧 listId opts 维度
  const modeV = mode || 'seq';
  return buildRoundForStore(S, modeV, list ? { kind: 'list', id: list.id } : currentScope());
}

/* ---------------------------------------------------------------
   5. 题目级进度记录 / 日志 / 统计 / 薄弱
   --------------------------------------------------------------- */
function newProgressRecord(){
  return { done: false, mastery: 0, right: 0, wrong: 0, attempts: 0, wrongBook: false, streak: 0, due: 0, lastAt: 0, lastResult: '', sec: 0 };
}
function ensureProgress(key){
  if (!S.progress || typeof S.progress !== 'object') S.progress = {};
  let p = S.progress[key];
  if (!p || typeof p !== 'object'){
    p = newProgressRecord();
    S.progress[key] = p;
  } else {
    p.done = !!p.done;
    p.mastery = clamp(Number(p.mastery) || 0, 0, 100);
    p.right = Math.max(0, Number(p.right) || 0);
    p.wrong = Math.max(0, Number(p.wrong) || 0);
    p.attempts = Math.max(p.right + p.wrong, Number(p.attempts) || 0);
    p.wrongBook = !!p.wrongBook;
    p.streak = Math.max(0, Number(p.streak) || 0);
    p.due = Number(p.due) || 0;
    p.lastAt = Number(p.lastAt) || 0;
    p.lastResult = String(p.lastResult || '');
    p.sec = Math.max(0, Number(p.sec) || 0);
  }
  return p;
}
function progressOf(key){ return (S.progress && S.progress[key]) || null; }
function isDone(key){ return isDoneIn(S, key); }
function masteryOf(key){ const p = progressOf(key); return p ? p.mastery : 0; }
function dueOf(key){ const p = progressOf(key); return p ? (p.due || 0) : 0; }
function isWrongBook(key){ const p = progressOf(key); return !!(p && p.wrongBook); }

function recordHistory(q, correct, sec, mode, answer, disp){
  if (!q) return;
  const inst = q._instance || (sess && sess.instances && sess.instances[q.key]) || null;
  const dyn = !!(inst && (q.optionPool || q.blankPool || inst.optionMeta || inst.blankMeta));
  let target;
  if (dyn){
    S.historyDynamic = Array.isArray(S.historyDynamic) ? S.historyDynamic : [];
    target = S.historyDynamic;
  } else {
    S.history = Array.isArray(S.history) ? S.history : [];
    target = S.history;
  }
  const entry = {
    at: Date.now(), id: q.key, course: q.course || S.course,
    ok: !!correct, sec: sec || 0, mode: mode || (sess && sess.mode) || 'practice',
    answer: answerSnapshot(q, answer),
    disp: (Array.isArray(disp) && disp.length) ? disp.slice() : null
  };
  if (dyn && inst) entry.instance = deepClone(inst);
  target.push(entry);
  trimHistory();
}
function answerSnapshot(q, resp){
  if (q.type === 'short' || q.type === 'calc'){
    return { text: (resp && resp.text) || '', self: !!(resp && resp.self), coverage: resp && typeof resp.coverage === 'number' ? resp.coverage : null, points: (resp && resp.points) || [] };
  }
  if (resp && typeof resp === 'object' && !Array.isArray(resp) && typeof resp.rating === 'number'){
    return { picked: [], self: !!resp.self, rating: resp.rating, coverage: resp.coverage == null ? null : resp.coverage, points: resp.points || [] };
  }
  if (q.type === 'fill') return { values: Array.isArray(resp) ? resp.slice() : [] };
  return { picked: Array.isArray(resp) ? resp.slice() : [] };
}
function allHistory(){
  return [].concat(Array.isArray(S.history) ? S.history : [], Array.isArray(S.historyDynamic) ? S.historyDynamic : []);
}
function allExamReports(){
  return [].concat(Array.isArray(S.exam) ? S.exam : [], Array.isArray(S.examDynamic) ? S.examDynamic : []).filter(e => e && e.at).sort((a, b) => (b.at || 0) - (a.at || 0));
}
/** 客观/自评考试/普通答题：二值判定；写 right/wrong/attempts/错题本/连对/熟练度/due */
function recordAnswer(q, correct, sec, mode, answer, skipHistory, disp){
  if (!q) return;
  const p = ensureProgress(q.key);
  const now = Date.now();
  p.done = true;
  p.attempts += 1;
  p.sec += Math.max(0, Number(sec) || 0);
  p.lastAt = now;
  p.lastResult = correct ? 'ok' : 'bad';
  if (correct){
    p.right += 1;
    p.mastery = clamp(p.mastery + 5, 0, 100);
    p.streak = (p.streak || 0) + 1;
    if (p.wrongBook && p.streak >= 3){ p.wrongBook = false; p.streak = 0; }
    p.due = 0;
  } else {
    p.wrong += 1;
    p.mastery = clamp(p.mastery - 5, 0, 100);
    p.wrongBook = true;
    p.streak = 0;
    p.due = now + 86400000;
  }
  if (!skipHistory) recordHistory(q, correct, sec, mode || (sess && sess.mode), answer, disp);
  save();
}
/** 闪记自评：只影响 mastery/due/done/日志；不进正确率、错题本、连对 */
function recordFlash(q, rating, sec, mode, answer, disp){
  if (!q) return;
  const p = ensureProgress(q.key);
  const now = Date.now();
  const rate = clamp(Number(rating) || 0, 0, 2);
  p.done = true;
  p.lastAt = now;
  p.lastResult = rate >= 1 ? 'ok' : 'bad';
  if (rate === 2) p.mastery = clamp(p.mastery + 5, 0, 100);
  else if (rate === 0) p.mastery = clamp(p.mastery - 5, 0, 100);
  // 1（模糊）不加不减
  p.due = now + ([1, 3, 7][rate] || 1) * 86400000;
  recordHistory(q, rate >= 1, sec || 0, 'remember', answer, disp);
  save();
}
function recordBulk(rows, mode, skipHistory){
  (rows || []).forEach(r => {
    const q = BY_KEY[r.id];
    if (!q) return;
    recordAnswer(q, !!r.correct, r.sec || 0, mode, r.picked || { text: r.text || '', self: !!r.self, coverage: r.coverage == null ? null : r.coverage, points: r.points || [] }, skipHistory);
  });
}

/* ---- 方向 / 统计 ---- */
function hiddenDirList(cid){
  const map = (S.set && S.set.hiddenDirs) || {};
  return Array.isArray(map[cid]) ? map[cid] : [];
}
function isDirHidden(cid, k){ return hiddenDirList(cid).indexOf(k) >= 0; }
function practiceDirs(c){ return (c && c.dirs || []).filter(d => !d.pseudo && !isDirHidden(c.id, d.k)); }
function practicePool(c){
  const ds = new Set(practiceDirs(c).map(d => d.k));
  return (c && c.qs || []).filter(q => ds.has(q.dir) && !q.exampleOnly);
}
function practiceQuestionCount(c){ return practicePool(c).length; }
function toggleHiddenDir(cid, k){
  const list = hiddenDirList(cid).slice();
  const i = list.indexOf(k);
  if (i >= 0) list.splice(i, 1); else list.push(k);
  const c = COURSE_MAP[cid];
  const visible = (c.dirs || []).filter(d => !d.pseudo && !list.includes(d.k));
  if (!visible.length) return false;
  S.set.hiddenDirs = S.set.hiddenDirs || {};
  S.set.hiddenDirs[cid] = list;
  // 方向屏蔽影响默认可练池（动态“全部”/默认题池）；用户自建列表不自动改动。
  clearRoundsOnScopeChange();
  save(true); return true;
}
function dirStats(cid){
  const c = COURSE_MAP[cid || S.course] || COURSES[0];
  return (c.dirs || []).filter(d => !d.pseudo).map(d => {
    const list = c.qs.filter(q => q.dir === d.k);
    let done = 0, right = 0, wrong = 0;
    list.forEach(q => {
      const p = S.progress[q.key];
      if (p && p.done){ done++; right += p.right || 0; wrong += p.wrong || 0; }
    });
    const tot = right + wrong;
    return { d, total: list.length, done, right, wrong, acc: tot ? right / tot : 0, pct: list.length ? done / list.length : 0 };
  });
}
/** 本课程进度：以可练池为口径；统计/正确率从 progress 汇总 */
function curCourse(){ return COURSE_MAP[S.course] || COURSES[0] || null; }
function overall(cid){
  const c = COURSE_MAP[cid || S.course] || COURSES[0];
  const keys = defaultKeysForCourse(c);
  let seen = 0, right = 0, wrong = 0, sec = 0;
  keys.forEach(k => {
    const p = S.progress[k];
    if (p && p.done){
      seen++;
      right += p.right || 0;
      wrong += p.wrong || 0;
      sec += p.sec || 0;
    }
  });
  const tot = right + wrong;
  return {
    seen, total: c.qs.length, pracTotal: keys.length,
    acc: tot ? right / tot : 0, right, wrong, sec,
    done: seen, wrongCount: wrongKeysIn(S, c.id).length
  };
}
function allOverall(){
  let seen = 0, total = 0, right = 0, wrong = 0, sec = 0;
  COURSES.forEach(c => {
    const o = overall(c.id);
    seen += o.seen; total += o.total; right += o.right; wrong += o.wrong; sec += o.sec;
  });
  return { seen, total, right, wrong, sec, acc: right + wrong ? right / (right + wrong) : 0, done: seen, wrongCount: wrongKeysIn(S).length };
}

/* ---------------------------------------------------------------
   6. 保存 / 读取 / 备份（新键隔离，不读取旧存档）
   --------------------------------------------------------------- */
let saveTimer = null, savePending = false;
function trimHistory(){
  if (!Array.isArray(S.history)) S.history = [];
  if (!Array.isArray(S.historyDynamic)) S.historyDynamic = [];
  if (S.history.length > HISTORY_MAX) S.history.splice(0, S.history.length - HISTORY_MAX);
  if (S.historyDynamic.length > HISTORY_MAX) S.historyDynamic.splice(0, S.historyDynamic.length - HISTORY_MAX);
  let raw = JSON.stringify(S);
  while ((S.history.length > 50 || S.historyDynamic.length > 50) && raw.length > STORE_CHAR_BUDGET){
    if (S.historyDynamic.length >= S.history.length && S.historyDynamic.length > 20) S.historyDynamic.splice(0, Math.max(1, Math.ceil(S.historyDynamic.length * 0.2)));
    else if (S.history.length > 20) S.history.splice(0, Math.max(1, Math.ceil(S.history.length * 0.2)));
    else break;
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
    while (S.history.length > 20 || S.historyDynamic.length > 20){
      if (S.historyDynamic.length >= S.history.length && S.historyDynamic.length > 20) S.historyDynamic.splice(0, Math.max(1, Math.ceil(S.historyDynamic.length * 0.25)));
      else if (S.history.length > 20) S.history.splice(0, Math.max(1, Math.ceil(S.history.length * 0.25)));
      else break;
      raw = JSON.stringify(S);
      if (safeSet(LS_KEY, raw)){ saved = true; break; }
    }
  }
  if (STORAGE_OK && !saved && typeof notify === 'function') notify('本地存档写入失败（存储空间不足或隐私模式）', 'error');
  safeSet(LS_BACKUP, raw);
}
function resetAll(){
  const keepSet = deepClone(S.set || {});
  const keepCourse = S.course;
  S = blankStore();
  S.set = Object.assign(defaultSettings(), keepSet, { welcomed: true });
  S.course = COURSE_MAP[keepCourse] ? keepCourse : ((COURSES[0] && COURSES[0].id) || '');
  clearExamSession();
  safeRemove(LS_BACKUP);
  buildCatalog();
  S = normalizeStore(S);
  applyCourseOrder();
  S = normalizeStore(S);
  save(true);
}

function listByIdIn(store, id){ return ((store && store.lists) || []).find(l => l.id === id) || null; }
function sanitizeRoundForStore(st, mode, rd){
  if (!rd || typeof rd !== 'object' || !Array.isArray(rd.keys)) return null;
  const keys = unique(rd.keys.filter(k => typeof k === 'string'));
  if (!keys.length) return null;
  const rawOpt = (rd.opt && typeof rd.opt === 'object') ? rd.opt : {};
  const opt = normalizeModeOpts(mode, rawOpt);
  if (typeof rawOpt.onlyUnseen === 'boolean') opt.onlyUnseen = rawOpt.onlyUnseen;
  opt.roundSize = normalizeRoundSize(rawOpt.roundSize || rd.roundSize);
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x)) ? x : {};
  const i = clamp(Number(rd.i) || 0, 0, keys.length);
  return {
    mode, scopeKey: rd.scopeKey || '',
    keys, i,
    answers: obj(rd.answers), correct: obj(rd.correct), picked: obj(rd.picked),
    drafts: obj(rd.drafts), fillDrafts: obj(rd.fillDrafts), pointSel: obj(rd.pointSel), pointNo: obj(rd.pointNo),
    submitted: obj(rd.submitted), pointCur: obj(rd.pointCur), pointExpanded: obj(rd.pointExpanded), pointSnap: obj(rd.pointSnap),
    ansSec: obj(rd.ansSec), disp: obj(rd.disp), seen: obj(rd.seen),
    startedAt: Number(rd.startedAt) || Date.now(), updatedAt: Number(rd.updatedAt) || Date.now(),
    completed: !!rd.completed || (mode === 'overview' ? i >= keys.length : keys.every(k => rd.answers && rd.answers[k] != null)),
    ended: !!rd.ended, endedAt: Number(rd.endedAt) || 0,
    combo: Number(rd.combo) || 0, comboBest: Number(rd.comboBest) || 0,
    opt, roundSize: opt.roundSize
  };
}
/** 归一化任意新模型 store（纯结构，不依赖全局 S；用于导入/导出/读取） */
function normalizeStore(input){
  const st = Object.assign(blankStore(), deepClone(input || {}));
  st.v = STORE_VER;
  st.app = APP_VERSION;
  st.bank = st.bank || BANK_VERSION;
  st.created = Number(st.created) || Date.now();
  st.updated = Number(st.updated) || Date.now();
  st.set = Object.assign(defaultSettings(), (st.set && typeof st.set === 'object') ? st.set : {});
  st.set.theme = ['auto', 'light', 'dark'].indexOf(st.set.theme) >= 0 ? st.set.theme : 'auto';
  st.set.themeStyle = THEME_STYLE_KEYS.indexOf(st.set.themeStyle) >= 0 ? st.set.themeStyle : 'fresh';
  if (!st.set.hiddenDirs || typeof st.set.hiddenDirs !== 'object' || Array.isArray(st.set.hiddenDirs)) st.set.hiddenDirs = { 'ai-cs-a': ['c12'] };
  st.set.removedBundled = unique(Array.isArray(st.set.removedBundled) ? st.set.removedBundled : []).filter(id => BUILTIN.some(b => b.id === id));
  Object.keys(st.set.hiddenDirs).forEach(k => { if (Array.isArray(st.set.hiddenDirs[k]) === false) st.set.hiddenDirs[k] = []; });
  delete st.set.dailyEnabled;
  st.set.welcomed = true;
  // progress
  const prog = {};
  Object.keys(st.progress && typeof st.progress === 'object' ? st.progress : {}).forEach(k => {
    if (typeof k !== 'string' || !st.progress[k] || typeof st.progress[k] !== 'object') return;
    const p = st.progress[k];
    const r = Math.max(0, Number(p.right) || 0);
    const w = Math.max(0, Number(p.wrong) || 0);
    prog[k] = {
      done: !!p.done || r + w > 0,
      mastery: clamp(Number(p.mastery) || 0, 0, 100),
      right: r, wrong: w,
      attempts: Math.max(r + w, Number(p.attempts) || 0),
      wrongBook: !!p.wrongBook,
      streak: Math.max(0, Number(p.streak) || 0),
      due: Number(p.due) || 0,
      lastAt: Number(p.lastAt) || 0,
      lastResult: String(p.lastResult || ''),
      sec: Math.max(0, Number(p.sec) || 0)
    };
  });
  st.progress = prog;
  st.fav = (st.fav && typeof st.fav === 'object' && !Array.isArray(st.fav)) ? st.fav : {};
  st.notes = (st.notes && typeof st.notes === 'object' && !Array.isArray(st.notes)) ? st.notes : {};
  if (st.high !== undefined) delete st.high;
  // lists
  st.lists = (Array.isArray(st.lists) ? st.lists : []).map(l => normalizeListRecord(l)).filter(l => l && !l.ephemeral);
  const seen = new Set();
  st.lists = st.lists.filter(l => { if (seen.has(l.id)) return false; seen.add(l.id); return true; });
  // 默认列表退场（V2.5）：默认练习 = 动态“全部题目”范围，不再是用户列表。
  // 旧数据迁移：未改动过的默认列表丢弃；改过名/加过题/重置过题目的默认列表转为普通自建列表，
  // 保留内容与 id（旧 scope/rounds 仍可指向它）；当前 scope 若指向已丢弃的默认列表则归一到动态 all。
  const droppedDefaultIds = new Set();
  st.lists = st.lists.filter(l => {
    if (!l.default) return true;
    // 未改过名/未加过题/未改过顺序的默认列表随课程/方向自动维护，直接退场；
    // 只要 customized 或改过名，就视为用户内容，转普通列表保留。
    const modified = !!l.customized || l.name !== '默认练习';
    if (!modified){ droppedDefaultIds.add(l.id); return false; }
    l.default = false;
    l.source = 'saved';
    l.customized = true;
    if (l.name === '默认练习') l.name = '我的默认练习';
    return true;
  });
  // 课程 / 范围
  if (!COURSE_MAP[st.course]) st.course = (COURSES[0] && COURSES[0].id) || '';
  const scopes = {};
  Object.keys(st.scopeByCourse && typeof st.scopeByCourse === 'object' ? st.scopeByCourse : {}).forEach(cid => {
    if (!COURSE_MAP[cid]) return;
    const raw = st.scopeByCourse[cid];
    if (raw && raw.kind === 'list' && listByIdIn(st, raw.id)) scopes[cid] = { kind: 'list', id: raw.id };
    else if (raw && raw.kind === 'dynamic' && SCOPE_DEF_MAP[raw.id]) scopes[cid] = { kind: 'dynamic', id: raw.id };
  });
  COURSES.forEach(c => { if (!scopes[c.id]) scopes[c.id] = { kind: 'dynamic', id: 'all' }; });
  st.scopeByCourse = scopes;
  st.recentListIds = unique(Array.isArray(st.recentListIds) ? st.recentListIds : [])
    .filter(id => { const l = listByIdIn(st, id); return !!(l && !l.ephemeral); }).slice(0, 8);
  // 模式设置 / 题量 / 模式
  const oldModeOpts = (st.modeOpts && typeof st.modeOpts === 'object') ? st.modeOpts : {};
  st.modeOpts = {};
  MODE_KEYS.forEach(m => { st.modeOpts[m] = normalizeModeOpts(m, oldModeOpts[m] || (st.set && st.set.modeOpts && st.set.modeOpts[m]) || {}); });
  const oldRoundSizes = (st.roundSizes && typeof st.roundSizes === 'object') ? st.roundSizes : {};
  st.roundSizes = {};
  MODE_KEYS.forEach(m => { st.roundSizes[m] = normalizeRoundSize(oldRoundSizes[m]); });
  if (typeof st.onlyUnseen !== 'boolean') st.onlyUnseen = true;
  if (MODE_KEYS.indexOf(st.mode) < 0) st.mode = 'seq';
  // 轮次：只保留当前范围；清理非法。被丢弃的默认列表轮次映射到动态“全部”（题集相同）。
  if (droppedDefaultIds.size){
    Object.keys(st.rounds || {}).forEach(m => {
      const rd = st.rounds[m];
      if (rd && typeof rd.scopeKey === 'string' && rd.scopeKey.indexOf('list:') === 0){
        const id = rd.scopeKey.slice(5);
        if (droppedDefaultIds.has(id)) rd.scopeKey = 'dyn:all';
      }
    });
  }
  const scope = currentScopeFor(st, st.course);
  const curKey = scopeKeyOf(scope);
  const rounds = {};
  MODE_KEYS.forEach(m => {
    let rd = st.rounds && st.rounds[m];
    if (!rd) return;
    rd = sanitizeRoundForStore(st, m, rd);
    if (!rd) return;
    if (!rd.scopeKey) rd.scopeKey = curKey;
    if (rd.scopeKey !== curKey) return;
    rounds[m] = rd;
  });
  st.rounds = rounds;
  st.history = Array.isArray(st.history) ? st.history.filter(e => e && e.at && e.id) : [];
  if (st.history.length > HISTORY_MAX) st.history = st.history.slice(-HISTORY_MAX);
  st.historyDynamic = Array.isArray(st.historyDynamic) ? st.historyDynamic.filter(e => e && e.at && e.id) : [];
  if (st.historyDynamic.length > HISTORY_MAX) st.historyDynamic = st.historyDynamic.slice(-HISTORY_MAX);
  st.exam = Array.isArray(st.exam) ? st.exam.filter(e => e && e.at) : [];
  if (st.exam.length > EXAM_REPORT_MAX) st.exam.length = EXAM_REPORT_MAX;
  st.exam.sort((a, b) => b.at - a.at);
  st.examDynamic = Array.isArray(st.examDynamic) ? st.examDynamic.filter(e => e && e.at) : [];
  if (st.examDynamic.length > EXAM_REPORT_MAX) st.examDynamic.length = EXAM_REPORT_MAX;
  st.examDynamic.sort((a, b) => b.at - a.at);
  // 幽灵课程/存档 manifest：只保留元数据，不存题库正文；旧存档无此字段则空
  st.packs = (Array.isArray(st.packs) ? st.packs : []).filter(p => p && p.id).map(p => ({
    id: String(p.id),
    title: String(p.title || p.id),
    version: String(p.version || p.packVersion || ''),
    origin: String(p.origin || 'unknown'),
    sha256: String(p.sha256 || ''),
    updatedAt: String(p.updatedAt || ''),
    author: String(p.author || ''),
    authorUrl: String(p.authorUrl || ''),
    license: String(p.license || ''),
    download: String(p.download || ''),
  }));
  for (const k of ['permission', 'previousStore', 'backupFormat']) { if (k in st) delete st[k]; }
  return st;
}

/* ---------------------------------------------------------------
   7. 旧版存档 → V2.1.0（只做旧→新；不保留旧五套映射）
   --------------------------------------------------------------- */
function mergeProgressRecord(a, b){
  if (!a) return b;
  if (!b) return a;
  const aa = Number(a.attempts) || 0, ba = Number(b.attempts) || 0;
  if (ba > aa) return b;
  if (aa > ba) return a;
  return (Number(b.lastAt) || 0) > (Number(a.lastAt) || 0) ? b : a;
}
function mapLegacyKey(k, amap){
  if (typeof k !== 'string') return k;
  let nk = k;
  if (nk.indexOf('/') < 0) nk = 'qmb/' + nk;
  return (amap && amap[nk]) || nk;
}
function convertLegacyStore(raw){
  const o = (raw && typeof raw === 'object') ? raw : {};
  const amap = aliasKeyMap();
  const mapK = k => mapLegacyKey(k, amap);
  const out = blankStore();
  out.created = Number(o.created) || Date.now();
  out.updated = Number(o.updated) || Date.now();
  const legacyVer = Number(o.v) || 0;
  out.course = COURSE_MAP[o.course] ? o.course : (legacyVer === 1 && COURSE_MAP.qmb ? 'qmb' : ((COURSES[0] && COURSES[0].id) || ''));
  out.bank = o.bank || BANK_VERSION;
  const oldQ = (o.q && typeof o.q === 'object' && !Array.isArray(o.q)) ? o.q : {};
  const oldWrong = Array.isArray(o.wrong)
    ? o.wrong.reduce((m, id) => { m[id] = { n: 1, s: 0, last: 0 }; return m; }, {})
    : ((o.wrong && typeof o.wrong === 'object') ? o.wrong : {});
  const oldFav = Array.isArray(o.fav)
    ? o.fav.reduce((m, id) => { m[id] = Date.now(); return m; }, {})
    : ((o.fav && typeof o.fav === 'object') ? o.fav : {});
  const oldRecite = (o.recite && typeof o.recite === 'object') ? o.recite : {};
  const oldSpacing = (o.spacing && typeof o.spacing === 'object') ? o.spacing : {};
  const oldHist = Array.isArray(o.history) ? o.history.filter(e => e && e.at && e.id) : [];
  const oldExam = Array.isArray(o.exam) ? o.exam.filter(e => e && e.at) : [];
  // 旧日志里的耗时用于补齐 progress.sec
  const histSec = {};
  oldHist.forEach(e => {
    const nk = mapK(e.id);
    if (!nk) return;
    histSec[nk] = (histSec[nk] || 0) + (Number(e.sec) || 0);
  });
  // 题级 progress
  const union = new Set([].concat(Object.keys(oldQ), Object.keys(oldWrong), Object.keys(oldRecite), Object.keys(oldSpacing)));
  union.forEach(ok => {
    const k = mapK(ok);
    if (!k) return;
    const q = oldQ[ok] || {};
    const w = oldWrong[ok] || null;
    const rc = oldRecite[ok] || null;
    const sp = oldSpacing[ok] || null;
    const r = Number(q.r) || 0;
    const wc = Number(q.w) || 0;
    const a = Number(q.a) || (r + wc);
    const wrongBook = !!w;
    const done = a > 0 || wrongBook || (rc && (rc.n || 0) > 0);
    const rec = {
      done: !!done,
      mastery: clamp((r - wc) * 5, 0, 100),
      right: r, wrong: wc, attempts: a,
      wrongBook,
      streak: wrongBook ? ((w && w.s) || (q.s || 0)) : (q.s || 0),
      due: Math.max(Number(sp && sp.due) || 0, Number(rc && rc.n ? rc.due : 0) || 0),
      lastAt: Number(q.t) || Number(w && w.last) || 0,
      lastResult: q.last || (wrongBook ? 'bad' : ''),
      sec: histSec[k] || 0
    };
    out.progress[k] = mergeProgressRecord(out.progress[k], rec);
  });
  // 收藏 / 笔记
  Object.keys(oldFav).forEach(ok => {
    const k = mapK(ok);
    if (k && BY_KEY[k]) out.fav[k] = Number(oldFav[ok]) || Date.now();
  });
  Object.keys(o.notes && typeof o.notes === 'object' ? o.notes : {}).forEach(ok => {
    const k = mapK(ok);
    if (k && BY_KEY[k] && o.notes[ok] && String(o.notes[ok]).trim()) out.notes[k] = String(o.notes[ok]);
  });
  // 日志 / 模考
  out.history = oldHist.map(e => {
    const c = deepClone(e);
    c.id = mapK(c.id) || c.id;
    c.course = c.course || out.course;
    return c;
  });
  out.exam = oldExam.map(e => {
    const c = deepClone(e);
    (c.rows || []).forEach(r => { if (r && r.id) r.id = mapK(r.id) || r.id; });
    return c;
  });
  out.exam.sort((a, b) => b.at - a.at);
  if (out.exam.length > EXAM_REPORT_MAX) out.exam.length = EXAM_REPORT_MAX;
  // 列表（v3 才有）；旧临时今日列表丢弃；旧已存今日列表按普通列表保留
  const oldLists = Array.isArray(o.lists) ? o.lists.filter(l => l && l.id) : null;
  if (oldLists){
    out.lists = oldLists.filter(l => !l.ephemeral).map(l => {
      const nl = deepClone(l);
      nl.ephemeral = false;
      nl.keys = unique((Array.isArray(nl.keys) ? nl.keys : []).map(mapK));
      if (nl.source === 'daily') nl.source = 'saved';
      if (nl.default) nl.source = 'default';
      return nl;
    });
  }
  // 当前范围：旧当前为自建 → 选中它；旧当前为默认/临时/不存在 → 动态全部
  const oldCur = oldLists ? oldLists.find(l => l.id === o.currentListId) : null;
  const curScope = (oldCur && !oldCur.default && !oldCur.ephemeral && out.lists.some(l => l.id === oldCur.id))
    ? { kind: 'list', id: oldCur.id } : { kind: 'dynamic', id: 'all' };
  const scopes = {};
  COURSES.forEach(c => {
    const oid = o.currentListByCourse && o.currentListByCourse[c.id];
    const ol = oldLists && oldLists.find(l => l.id === oid);
    if (ol && !ol.default && !ol.ephemeral && out.lists.some(l => l.id === ol.id)) scopes[c.id] = { kind: 'list', id: ol.id };
    else scopes[c.id] = { kind: 'dynamic', id: 'all' };
  });
  scopes[out.course] = curScope;
  out.scopeByCourse = scopes;
  // 最近列表：自建列表（非默认）；当前自建置顶，其余按更新时间
  const custom = out.lists.filter(l => !l.default && !l.ephemeral).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (curScope.kind === 'list'){
    const i = custom.findIndex(l => l.id === curScope.id);
    if (i > 0){ const x = custom.splice(i, 1)[0]; custom.unshift(x); }
  }
  out.recentListIds = custom.slice(0, 8).map(l => l.id);
  // 模式与设置：旧当前列表（或默认列表）的对应值
  const optListId = oldCur ? oldCur.id : ('default:' + out.course);
  out.mode = (o.modeByList && MODE_KEYS.indexOf(o.modeByList[optListId]) >= 0) ? o.modeByList[optListId] : 'seq';
  MODE_KEYS.forEach(m => {
    const oldOpt = o.modeOpts && o.modeOpts[optListId] && o.modeOpts[optListId][m];
    out.modeOpts[m] = normalizeModeOpts(m, oldOpt || {});
    out.roundSizes[m] = ROUND_SIZE_DEFAULT;
  });
  out.onlyUnseen = true; // 新默认：只刷未刷题默认开
  // 旧多份“列表×模式”会话：每模式取进度最多的一份作为触发；已答取并集（已在 progress）；
  // 当前轮按新范围第一道未答重建（onlyUnseen 默认开），其余丢弃。
  const best = {};
  Object.keys(o.listProgress && typeof o.listProgress === 'object' ? o.listProgress : {}).forEach(lid => {
    const modes = o.listProgress[lid];
    if (!modes || typeof modes !== 'object') return;
    MODE_KEYS.forEach(m => {
      const s = modes[m];
      if (!s || !Array.isArray(s.keys)) return;
      const ans = (s.answers && Object.keys(s.answers).length) || 0;
      const i = clamp(Number(s.i) || 0, 0, s.keys.length);
      const prog = ans > 0 || i > 0 || !!s.completed || !!s.ended;
      if (!prog) return;
      const score = ans + i + (s.completed ? 1000 : 0) + (s.ended ? 100 : 0);
      if (!best[m] || score > best[m].score) best[m] = { score };
    });
  });
  // v1/v2 无 v3 会话：旧顺序位置 pos > 0 视为 seq 进度触发
  if (!oldLists && o.pos && typeof o.pos === 'object' && Object.keys(o.pos).some(k => Number(o.pos[k]) > 0)){
    if (!best.seq) best.seq = { score: 1 };
  }
  MODE_KEYS.forEach(m => {
    if (!best[m]) return;
    const rd = buildRoundForStore(out, m, curScope);
    if (rd) out.rounds[m] = rd;
  });
  // 设置
  out.set = Object.assign(defaultSettings(), (o.set && typeof o.set === 'object') ? o.set : {});
  delete out.set.dailyEnabled;
  out.set.welcomed = true;
  out.set.theme = ['auto', 'light', 'dark'].indexOf(out.set.theme) >= 0 ? out.set.theme : 'auto';
  out.set.themeStyle = THEME_STYLE_KEYS.indexOf(out.set.themeStyle) >= 0 ? out.set.themeStyle : 'fresh';
  if (!out.set.hiddenDirs || typeof out.set.hiddenDirs !== 'object' || Array.isArray(out.set.hiddenDirs)) out.set.hiddenDirs = { 'ai-cs-a': ['c12'] };
  out.set.courseOrder = Array.isArray(out.set.courseOrder) ? out.set.courseOrder.filter(id => !!COURSE_MAP[id]) : [];
  return normalizeStore(out);
}

/** 把旧题号别名应用到新模型（读取/导入时使用） */
function applyIdAliases(st){
  st = st || S;
  if (!st) return 0;
  const map = aliasKeyMap();
  if (!Object.keys(map).length) return 0;
  let changed = 0;
  const mk = k => map[k] || k;
  if (st.progress && typeof st.progress === 'object'){
    Object.keys(st.progress).forEach(k => {
      const nk = map[k]; if (!nk) return;
      st.progress[nk] = mergeProgressRecord(st.progress[nk], st.progress[k]);
      delete st.progress[k]; changed++;
    });
  }
  if (st.fav && typeof st.fav === 'object'){
    Object.keys(st.fav).forEach(k => { const nk = map[k]; if (!nk) return; if (!st.fav[nk] || (st.fav[k] || 0) > (st.fav[nk] || 0)) st.fav[nk] = st.fav[k]; delete st.fav[k]; changed++; });
  }
  if (st.notes && typeof st.notes === 'object'){
    Object.keys(st.notes).forEach(k => { const nk = map[k]; if (!nk) return; if (!st.notes[nk] || !String(st.notes[nk]).trim()) st.notes[nk] = st.notes[k]; delete st.notes[k]; changed++; });
  }
  ['history', 'historyDynamic'].forEach(field => {
    if (Array.isArray(st[field])) st[field].forEach(e => { if (e && e.id && map[e.id]){ e.id = map[e.id]; changed++; } });
  });
  ['exam', 'examDynamic'].forEach(field => {
    if (Array.isArray(st[field])) st[field].forEach(r => (r && r.rows || []).forEach(row => { if (row && row.id && map[row.id]){ row.id = map[row.id]; changed++; } }));
  });
  if (Array.isArray(st.lists)) st.lists.forEach(l => {
    if (!l || !Array.isArray(l.keys)) return;
    l.keys = unique(l.keys.map(k => mk(k)));
  });
  if (st.rounds && typeof st.rounds === 'object'){
    Object.keys(st.rounds).forEach(m => {
      const rd = st.rounds[m];
      if (!rd || !Array.isArray(rd.keys)) return;
      rd.keys = unique(rd.keys.map(k => mk(k)));
      ['answers', 'correct', 'picked', 'drafts', 'fillDrafts', 'pointSel', 'pointNo', 'ansSec', 'disp', 'seen'].forEach(f => {
        const src = rd[f]; if (!src || typeof src !== 'object') return;
        const dst = {};
        Object.keys(src).forEach(k => { const nk = mk(k); if (!Object.prototype.hasOwnProperty.call(dst, nk)) dst[nk] = src[k]; });
        rd[f] = dst;
      });
    });
  }
  return changed;
}

/* ---------------------------------------------------------------
   8. 归档 / 导出 / 导入（纯逻辑，不写本机）
   --------------------------------------------------------------- */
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
function exportSnapshot(){
  const snap = normalizeStore(deepClone(S));
  snap.lists = (snap.lists || []).filter(l => !l.ephemeral);
  const keep = new Set(snap.lists.map(l => l.id));
  snap.recentListIds = (snap.recentListIds || []).filter(id => keep.has(id));
  Object.keys(snap.scopeByCourse || {}).forEach(cid => {
    const sc = snap.scopeByCourse[cid];
    if (sc && sc.kind === 'list' && !keep.has(sc.id)) snap.scopeByCourse[cid] = { kind: 'dynamic', id: 'all' };
  });
  // 轮次只保留当前范围（normalizeStore 已保证）
  // 存档 manifest：所有已安装课程 + 有进度的幽灵课程元数据（不含题库正文）
  if (typeof buildArchiveManifest === 'function') snap.packs = buildArchiveManifest();
  return snap;
}
function archivePayload(){
  const data = exportSnapshot();
  return { v: STORE_VER, app: APP_VERSION, bank: BANK_VERSION, at: Date.now(), data };
}
function exportCode(){
  const payload = JSON.stringify(archivePayload());
  return 'QMB4-' + crc32(payload) + '-' + toB64(payload);
}
function archiveFileText(){
  return JSON.stringify(archivePayload(), null, 2);
}
function emptyCounts(){
  return { q: 0, wrong: 0, fav: 0, notes: 0, lists: 0, rounds: 0, exam: 0, history: 0, review: 0 };
}
function storeCounts(store){
  const s = normalizeStore(store || {});
  const q = Object.keys(s.progress).filter(k => s.progress[k] && s.progress[k].done).length;
  const wrong = Object.keys(s.progress).filter(k => s.progress[k] && s.progress[k].wrongBook).length;
  const fav = Object.keys(s.fav || {}).filter(k => BY_KEY[k]).length;
  const notes = Object.keys(s.notes || {}).filter(k => String(s.notes[k] || '').trim()).length;
  const lists = (s.lists || []).filter(l => !l.ephemeral).length;
  const rounds = MODE_KEYS.filter(m => s.rounds && s.rounds[m]).length;
  const review = Object.keys(s.progress).filter(k => s.progress[k] && (s.progress[k].due || 0) > 0).length;
  return {
    q, wrong, fav, notes, lists, rounds,
    exam: (Array.isArray(s.exam) ? s.exam.length : 0) + (Array.isArray(s.examDynamic) ? s.examDynamic.length : 0),
    history: (Array.isArray(s.history) ? s.history.length : 0) + (Array.isArray(s.historyDynamic) ? s.historyDynamic.length : 0),
    review
  };
}

/** 解析存档内容：不写任何本机数据；旧版映射到 V2.1.0；新版 v4 直接归一化 */
function parseSavePayload(txt){
  let raw = String(txt == null ? '' : txt).trim();
  if (!raw) return { ok: false, code: 'empty', error: '还没有可解析的内容。请粘贴存档码 / JSON，或先选择一个存档文件。' };
  let j = null, from = '', label = '', tag = 0;
  if (/^QMB[1-4]-/.test(raw)){
    raw = raw.replace(/\s+/g, '');
    const m = /^QMB([1-4])-([0-9a-fA-F]{8})-(.+)$/.exec(raw);
    if (!m) return { ok: false, code: 'format', error: '存档码格式不完整：应以 QMB4- / QMB3- / QMB2- / QMB1- 开头，后接 8 位校验码和正文。' };
    tag = Number(m[1]);
    const crc = m[2].toLowerCase(), b64 = m[3];
    let payload;
    try{ payload = fromB64(b64); }
    catch(e){ return { ok: false, code: 'decode', error: '存档码无法解码：内容可能被截断、复制不完整或混入了其他字符。请重新复制完整存档码。' }; }
    if (crc32(payload) !== crc) return { ok: false, code: 'checksum', error: '存档码校验失败：内容可能不完整或被修改。为避免损坏数据，本次不会导入，请重新复制完整的存档码。' };
    try{ j = JSON.parse(payload); }
    catch(e){ return { ok: false, code: 'json', error: '存档码正文不是合法的 JSON，可能已损坏：' + e.message }; }
    if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, code: 'format', error: '存档码内容格式不正确：缺少存档数据。' };
    label = '存档码 QMB' + tag;
    from = '存档码 QMB' + tag + (j.app ? ' · ' + j.app : '') + (j.bank ? ' · ' + j.bank : '') + (j.at ? ' · ' + fmtDate(j.at) : '');
  } else {
    try{ j = JSON.parse(raw); }
    catch(e){ return { ok: false, code: 'json', error: '无法解析：这既不是存档码（QMB4-… 开头），也不是合法的 JSON 文件。请检查文件内容是否完整。' }; }
    if (j && typeof j === 'object' && !Array.isArray(j) && j.crc && j.data){
      const payload = JSON.stringify(j.data);
      if (crc32(payload) !== String(j.crc).toLowerCase()) return { ok: false, code: 'checksum', error: 'JSON 存档内的校验和与内容不一致，文件可能已损坏或被修改。本次不会导入。' };
    }
    label = 'JSON 文件';
    from = 'JSON 文件' + (j && (j.app || j.v) ? ' · ' + (j.app || ('v' + j.v)) : '') + (j && j.bank ? ' · ' + j.bank : '');
  }
  // Q17B 完整备份：data=学习数据+manifest，packs=完整课程包；只解析，不安装/不写本机
  if (j && typeof j === 'object' && !Array.isArray(j) && j.format === 'qmb-full-backup'){
    if (j.formatVersion != null && Number(j.formatVersion) > 1) return { ok: false, code: 'version', error: '完整备份格式版本高于当前支持（v' + j.formatVersion + '），请升级 App 后再导入。' };
    if (!j.data || typeof j.data !== 'object' || Array.isArray(j.data)) return { ok: false, code: 'format', error: '完整备份缺少 data（学习数据）；本次不写入。' };
    const packs = Array.isArray(j.packs) ? j.packs : [];
    // 允许 packs 为空：用户可能已卸载全部课程；仍按完整备份恢复学习数据与存档清单
    let incoming, warnings = [];
    const wantedCourse = j.data && typeof j.data.course === 'string' ? j.data.course : '';
    try{ incoming = normalizeStore(deepClone(j.data)); }
    catch(e){ return { ok: false, code: 'migrate', error: '完整备份的学习数据迁移失败：' + (e && e.message ? e.message : '数据结构异常') }; }
    // 当前课程可能对应的包在本机尚未安装（完整备份会随后安装）；保留备份里的当前课程，安装后再恢复
    if (wantedCourse) incoming.course = wantedCourse;
    const checks = packs.map(p => {
      const v = validateBankPackage(p);
      return { id: (p && p.course && p.course.id) || '', title: (p && p.course && p.course.name) || '', ok: !!v.ok, errors: v.errors || [], warnings: v.warnings || [] };
    });
    const goodIds = new Set(checks.filter(x => x.ok).map(x => x.id));
    const invalid = checks.filter(x => !x.ok);
    if (invalid.length) warnings.push('备份中有 ' + invalid.length + ' 个课程包未通过校验，将跳过并保留其进度待安装：' + invalid.map(x => x.id || '未知').join('、') + '。');
    const installedIds = new Set(Object.keys(COURSE_MAP).concat(Array.from(goodIds)));
    let missing = [];
    if (typeof missingCoursesForStore === 'function') missing = missingCoursesForStore(incoming, installedIds);
    if (missing.length) warnings.push('有 ' + missing.length + ' 门课程在备份中有进度但没有可用课程包；已保留，安装后自动恢复。');
    const meta = {
      label: '完整备份（含课程包）', from: '完整备份 · ' + (j.app || '未知版本') + (j.at ? ' · ' + fmtDateTime(j.at) : ''),
      legacy: false, backup: true,
      version: '备份 v' + (j.formatVersion || 1), app: j.app || '', at: j.at || 0,
      counts: storeCounts(incoming),
      listNames: (incoming.lists || []).filter(l => !l.ephemeral).map(l => ({ name: l.name, n: l.keys.length, course: listCourseLabel(l), id: l.id })),
      warnings,
      packs: fullBackupPackList(packs), packChecks: checks, missing,
      packCount: packs.length, packBytes: packs.reduce((a, p) => a + (packSizeOf(p) || 0), 0),
    };
    return { ok: true, incoming, meta, fullPacks: packs, fullPackChecks: checks, fullBackup: true };
  }

  // 解包
  let o = j;
  if (j && !Array.isArray(j) && j.data && typeof j.data === 'object' && !j.q && !j.wrong && !j.lists && !j.progress) o = j.data;
  if (Array.isArray(o)){
    const hit = o.find(x => x && typeof x === 'object' && (x.q || x.wrong || x.fav || x.lists || x.progress));
    if (!hit) return { ok: false, code: 'format', error: '存档格式不正确：数组里没有找到题目记录或列表。' };
    o = hit;
  }
  if (!o || typeof o !== 'object') return { ok: false, code: 'format', error: '存档格式不正确：顶层不是对象。' };
  const verRaw = o.v != null ? o.v : (j && j.v != null ? j.v : undefined);
  const ver = verRaw == null ? null : Number(verRaw);
  if (ver != null && (!Number.isFinite(ver) || ver < 1)) return { ok: false, code: 'version', error: '存档版本号异常（v' + esc(String(verRaw)) + '），无法识别。' };
  if (ver != null && ver > STORE_VER) return { ok: false, code: 'version', error: '该存档来自更高版本（v' + ver + '），当前 ' + APP_VERSION + ' 最高支持 v' + STORE_VER + '，请升级后再导入。' };
  const looksNew = !!(o.progress || o.scopeByCourse || o.rounds || o.onlyUnseen !== undefined && o.roundSizes || (tag === 4));
  const looksOld = !looksNew && ['q', 'wrong', 'fav', 'lists', 'listProgress', 'exam', 'history', 'set', 'st', 'pos'].some(k => o[k] != null);
  if (!looksNew && !looksOld) return { ok: false, code: 'format', error: '存档格式不正确：没有找到题目记录、进度、列表或设置字段。' };
  let incoming, warnings = [];
  try{
    if (looksNew) incoming = normalizeStore(deepClone(o));
    else incoming = convertLegacyStore(o);
  }catch(e){ return { ok: false, code: 'migrate', error: '存档迁移失败：' + (e && e.message ? e.message : '数据结构异常') }; }
  if (!looksNew){
    if (tag === 1 || ver === 1) warnings.push('旧版 v1 存档：已映射到 V2.1.0 的进度字段与列表。');
    else if (tag === 2 || ver === 2) warnings.push('v2 存档：已映射到 V2.1.0 的进度字段与列表。');
    else warnings.push('旧版 v3 存档：已映射到 V2.1.0 的进度字段；旧的列表×模式会话已合并为各模式当前轮。');
  }
  const unknownKeys = [];
  ['progress', 'fav', 'notes'].forEach(k => {
    Object.keys(incoming[k] || {}).forEach(key => { if (!BY_KEY[key]) unknownKeys.push(key); });
  });
  const unk = unique(unknownKeys).length;
  if (unk) warnings.push('有 ' + unk + ' 个题号不在当前题库（未安装题库包），记录已保留。');
  const missing = (incoming.lists || []).reduce((a, l) => a + l.keys.filter(k => !BY_KEY[k]).length, 0);
  if (missing) warnings.push('列表中有 ' + missing + ' 个题号暂缺，安装题库包后恢复。');
  const meta = {
    label, from,
    legacy: !looksNew,
    version: ver == null ? '旧版 / 未标注' : ('v' + ver),
    app: (j && j.app) || o.app || '',
    bank: (j && j.bank) || o.bank || '',
    at: (j && j.at) || o.at || 0,
    counts: storeCounts(incoming),
    listNames: (incoming.lists || []).filter(l => !l.ephemeral).map(l => ({ name: l.name, n: l.keys.length, course: listCourseLabel(l), id: l.id })),
    warnings,
    missing: (typeof missingCoursesForStore === 'function') ? missingCoursesForStore(incoming) : []
  };
  return { ok: true, incoming, meta, fullPacks: [] };
}

/** 合并两份新模型存档（base 本机；inc 存档） */
function mergeStores(baseIn, incIn){
  const localRemoved = Array.isArray(baseIn && baseIn.set && baseIn.set.removedBundled) ? unique(baseIn.set.removedBundled).filter(id => BUILTIN.some(b => b.id === id)) : [];
  const base = normalizeStore(deepClone(baseIn));
  const inc = normalizeStore(deepClone(incIn));
  const report = { notesConflict: 0, listsAdded: 0, listsMerged: 0, progressAdopted: 0, roundsAdopted: 0 };
  // 存档 manifest（幽灵课程元数据）：按 id 合并，本机已有优先；不安装课程、不改已安装集合
  base.packs = Array.isArray(base.packs) ? base.packs : [];
  const packSeen = new Set(base.packs.map(p => p.id));
  (inc.packs || []).forEach(p => {
    if (!p || !p.id || packSeen.has(p.id)) return;
    base.packs.push(deepClone(p));
    packSeen.add(p.id);
  });
  // 本机是否为空壳（首次导入/新手用户）：空壳合并应继承存档的当前范围、最近列表与各模式轮次
  const pristine = !Object.keys(base.progress || {}).length && !Object.keys(base.fav || {}).length
    && !Object.keys(base.notes || {}).length && !(base.history || []).length && !(base.historyDynamic || []).length && !(base.exam || []).length && !(base.examDynamic || []).length
    && !Object.keys(base.rounds || {}).length && !(base.recentListIds || []).length
    && !(base.lists || []).length;
  Object.keys(inc.progress || {}).forEach(k => {
    const a = base.progress[k], b = inc.progress[k];
    if (!b) return;
    if (!a){ base.progress[k] = deepClone(b); report.progressAdopted++; return; }
    const chosen = mergeProgressRecord(a, b);
    if (chosen === b && chosen !== a){ base.progress[k] = deepClone(b); report.progressAdopted++; }
  });
  Object.keys(inc.fav || {}).forEach(k => {
    if (!base.fav[k] || (inc.fav[k] || 0) > base.fav[k]) base.fav[k] = inc.fav[k] || Date.now();
  });
  // 列表：同 id 合并并集；否则加入
  const baseMap = {};
  base.lists.forEach(l => { baseMap[l.id] = l; });
  (inc.lists || []).forEach(il => {
    if (il.ephemeral) return;
    const bl = baseMap[il.id];
    if (bl){
      const have = new Set(bl.keys || []);
      const add = (il.keys || []).filter(k => !have.has(k));
      if (add.length) bl.keys = (bl.keys || []).concat(add);
      bl.updatedAt = Math.max(bl.updatedAt || 0, il.updatedAt || 0);
      report.listsMerged++;
    } else {
      const nl = deepClone(il);
      base.lists.push(nl); baseMap[nl.id] = nl; report.listsAdded++;
    }
  });
  if (pristine){
    // 空壳合并：采用存档的课程、范围和轮次（旧当前自建/默认的映射在这里生效）
    if (COURSE_MAP[inc.course]) base.course = inc.course;
    base.scopeByCourse = deepClone(inc.scopeByCourse || {});
    base.recentListIds = (inc.recentListIds || []).filter(id => baseMap[id]).slice(0, 8);
    const ck = scopeKeyOf(currentScopeFor(base, base.course));
    base.rounds = {};
    MODE_KEYS.forEach(m => {
      const ir = inc.rounds && inc.rounds[m];
      if (ir && ir.scopeKey === ck){ base.rounds[m] = deepClone(ir); report.roundsAdopted++; }
    });
    base.mode = inc.mode;
    base.onlyUnseen = inc.onlyUnseen !== false;
    base.modeOpts = deepClone(inc.modeOpts || {});
    base.roundSizes = deepClone(inc.roundSizes || {});
    // 空壳首次导入：继承存档的主题/偏好（新用户默认清爽蓝白，但旧档作者原有外观应保留）
    base.set = Object.assign(defaultSettings(), deepClone(inc.set || {}));
    base.set.courseOrder = Array.isArray(inc.set.courseOrder) ? inc.set.courseOrder.slice() : [];
    // 不继承存档的 removedBundled：进度存档不应隐式改变本机已安装/已卸载的预装课程；
    // 完整备份通过 packs 显式安装/恢复，且覆盖模式直接采用存档状态。
    base.set.removedBundled = localRemoved;
    base.history = base.history || [];
    base.historyDynamic = base.historyDynamic || [];
  } else {
    // 最近列表：保留本机；若本机为空，继承存档；其余追加至 8 个
    base.recentListIds = Array.isArray(base.recentListIds) ? base.recentListIds : [];
    (inc.recentListIds || []).forEach(id => { if (baseMap[id] && base.recentListIds.indexOf(id) < 0 && base.recentListIds.length < 8) base.recentListIds.push(id); });
    base.recentListIds = base.recentListIds.filter(id => baseMap[id]).slice(0, 8);
    // 当前范围 / 课程：保留本机；每门课缺省范围继承存档
    const scopeMap = {};
    COURSES.forEach(c => {
      const bs = base.scopeByCourse && base.scopeByCourse[c.id];
      if (bs) scopeMap[c.id] = bs;
      const is = inc.scopeByCourse && inc.scopeByCourse[c.id];
      if (!bs && is) scopeMap[c.id] = is;
    });
    base.scopeByCourse = scopeMap;
    // 当前轮次：保留本机；本机无某模式轮且存档范围与本机一致时继承
    const curScope = currentScopeFor(base, base.course);
    const curKey = scopeKeyOf(curScope);
    MODE_KEYS.forEach(m => {
      if (base.rounds && base.rounds[m]) return;
      const ir = inc.rounds && inc.rounds[m];
      if (!ir) return;
      if (ir.scopeKey === curKey){ base.rounds[m] = deepClone(ir); report.roundsAdopted++; }
    });
  }
  // 模考去重（静态 + 动态）
  ['exam', 'examDynamic'].forEach(field => {
    base[field] = base[field] || [];
    (inc[field] || []).forEach(e => { if (e && e.at && !base[field].some(x => x.at === e.at)) base[field].push(e); });
    base[field].sort((a, b) => b.at - a.at);
    if (base[field].length > EXAM_REPORT_MAX) base[field].length = EXAM_REPORT_MAX;
  });
  // 日志去重（静态 + 动态）
  ['history', 'historyDynamic'].forEach(field => {
    base[field] = base[field] || [];
    const seenHist = new Set((base[field] || []).map(e => e && (e.id + '|' + e.at + '|' + (e.mode || ''))));
    (inc[field] || []).forEach(e => {
      if (!e || !e.at || !e.id) return;
      const k = e.id + '|' + e.at + '|' + (e.mode || '');
      if (seenHist.has(k)) return;
      seenHist.add(k); base[field].push(e);
    });
    base[field].sort((a, b) => (a.at || 0) - (b.at || 0));
    if (base[field].length > HISTORY_MAX) base[field] = base[field].slice(-HISTORY_MAX);
  });
  // 笔记：本机优先
  Object.keys(inc.notes || {}).forEach(k => {
    const v = inc.notes[k];
    if (typeof v !== 'string' || !v.trim()) return;
    if (!base.notes[k] || !String(base.notes[k]).trim()) base.notes[k] = v;
    else if (base.notes[k] !== v) report.notesConflict++;
  });
  // 设置/课程/范围/模式偏好/题量：保留本机
  base.set = Object.assign(defaultSettings(), base.set || {});
  if (!pristine){
    base.modeOpts = base.modeOpts || {};
    base.roundSizes = base.roundSizes || {};
    MODE_KEYS.forEach(m => {
      if (!base.modeOpts[m]) base.modeOpts[m] = normalizeModeOpts(m, (inc.modeOpts && inc.modeOpts[m]) || {});
      if (!base.roundSizes[m]) base.roundSizes[m] = normalizeRoundSize(inc.roundSizes && inc.roundSizes[m]);
    });
    if (base.onlyUnseen == null) base.onlyUnseen = inc.onlyUnseen !== false;
    base.course = baseIn.course || base.course;
  }
  base.v = STORE_VER; base.app = APP_VERSION;
  return { next: normalizeStore(base), report };
}
function previewRows(local, incoming, next, mode){
  const L = storeCounts(local), A = storeCounts(incoming), N = storeCounts(next);
  const row = (name, key, fmt) => ({
    name, key,
    local: fmt ? fmt(local, L[key]) : L[key],
    archive: fmt ? fmt(incoming, A[key]) : A[key],
    after: fmt ? fmt(next, N[key]) : N[key]
  });
  return [
    row('已练题目', 'q'),
    row('错题', 'wrong'),
    row('收藏', 'fav'),
    row('笔记', 'notes'),
    row('题目列表', 'lists'),
    row('当前轮次', 'rounds'),
    row('模考记录', 'exam'),
    row('答题日志', 'history'),
    row('复习到期', 'review'),
    { name: '偏好设置', key: 'settings', local: '本机偏好', archive: '随存档携带', after: mode === 'replace' ? '使用存档' : '保留本机', text: true }
  ];
}
function previewListsFor(store){
  return (store.lists || []).filter(l => !l.ephemeral).map(l => ({ name: l.name, n: l.keys.length, course: listCourseLabel(l), id: l.id }));
}
function packCollisionsForImport(fullPacks){
  const out = [];
  (Array.isArray(fullPacks) ? fullPacks : []).forEach(p => {
    const cid = p && p.course && p.course.id;
    if (!cid || !COURSE_MAP[cid]) return;
    const cur = COURSE_MAP[cid];
    const curPack = packObjectForCourse(cur);
    const newSha = packSha256(p);
    if (curPack && curPack.sha256 !== newSha){
      out.push({ id: cid, title: cur.name, currentOrigin: cur.origin, currentVersion: cur.version || '', newVersion: p.packVersion || (p.course && p.course.version) || '' });
    }
  });
  return out;
}
function computeImportPreview(incoming, mode, fullPacks){
  const m = mode === 'replace' ? 'replace' : 'merge';
  const packs = Array.isArray(fullPacks) ? fullPacks : [];
  let next, report = null;
  if (m === 'replace'){
    next = normalizeStore(deepClone(incoming));
  } else {
    const merged = mergeStores(S, incoming);
    next = merged.next; report = merged.report;
  }
  const local = exportSnapshot();
  const incSnap = normalizeStore(deepClone(incoming));
  const wantedCourse = incoming && typeof incoming.course === 'string' ? incoming.course : '';
  if (wantedCourse){
    incSnap.course = wantedCourse;
    if (m === 'replace') next.course = wantedCourse;
  }
  const rows = previewRows(local, incSnap, next, m);
  const localLists = previewListsFor(local);
  const incLists = previewListsFor(incSnap);
  const nextLists = previewListsFor(next);
  const notes = m === 'merge'
    ? [
        '保留本机主题、偏好、当前课程与当前范围。',
        '题目记录取作答更多者；错题、收藏、笔记按规则合并；模考与日志去重。',
        '同 id 列表合并题目；新增列表全部加入。',
        '当前轮次保留本机；本机无该模式轮且范围一致时继承存档。'
      ]
    : [
        '用存档替换本机进度、列表、轮次、日志、模考与偏好；当前课程与范围随存档。',
        '本机原数据将被覆盖且不可恢复；如需保留请先导出。',
        packs.length ? '备份内的课程包会安装/更新；同 id 不同内容的课程包将被覆盖（备份恢复按本地/未验证处理，与预装完全一致的按预装恢复）。' : '仅进度存档，不含题库包；缺少的课程可稍后从课程库/本地导入安装。'
      ];
  if (packs.length) notes.push('完整备份含 ' + packs.length + ' 个课程包；恢复后课程包按本地/未验证记录，SHA 校验仅用于完整性。');
  const warnings = [];
  if (incoming && incoming.set && local.set && (incoming.set.theme !== local.set.theme || incoming.set.themeStyle !== local.set.themeStyle) && m === 'merge'){
    warnings.push('存档主题与本机不同：合并保留本机主题，覆盖使用存档主题。');
  }
  const installingIds = new Set(packs.map(p => p && p.course && p.course.id).filter(Boolean));
  // 列表缺题警告由 parseSavePayload 与 missingCoursesForStore 给出，避免重复刷屏
  if (report && report.notesConflict) warnings.push(report.notesConflict + ' 道题笔记内容不同：合并保留本机，覆盖使用存档。');
  // 恢复后缺失课程：当前已安装 + 备份中可安装的课程包；替换时考虑已卸载预装
  const installedIds = new Set(Object.keys(COURSE_MAP));
  packs.forEach(p => { if (p && p.course && p.course.id) installedIds.add(p.course.id); });
  if (m === 'replace'){
    (next.set.removedBundled || []).forEach(id => { if (!packs.some(p => p && p.course && p.course.id === id)) installedIds.delete(id); });
  }
  const missing = (typeof missingCoursesForStore === 'function') ? missingCoursesForStore(next, installedIds) : [];
  if (missing.length) warnings.push('导入后有 ' + missing.length + ' 门课程的进度缺少课程包（已保留，安装后自动恢复）：' + missing.map(x => x.title || x.id).join('、') + '。');
  const collisions = packCollisionsForImport(packs);
  if (collisions.length) warnings.push('备份中有 ' + collisions.length + ' 个同 id 课程包与本机内容不同，恢复时将覆盖：' + collisions.map(x => x.title).join('、') + '。');
  const packList = fullBackupPackList(packs.length ? packs : ((incSnap.packs || []).map(p => ({ course: { id: p.id, name: p.title }, packVersion: p.version, updatedAt: p.updatedAt, author: p.author, license: p.license }))));
  let successText = '';
  if (m === 'merge'){
    const parts = [];
    const addQ = rows.find(r => r.key === 'q');
    if (addQ) parts.push('题目记录 ' + addQ.after + ' 条');
    parts.push('列表 ' + rows.find(r => r.key === 'lists').after + ' 个');
    if (report && report.listsAdded) parts.push('新增列表 ' + report.listsAdded + ' 个');
    if (report && report.listsMerged) parts.push('合并同 id 列表 ' + report.listsMerged + ' 个');
    successText = '已合并：' + parts.join('，') + '。';
  } else {
    successText = '已覆盖：题目记录 ' + rows.find(r => r.key === 'q').after + ' 条，列表 ' + rows.find(r => r.key === 'lists').after + ' 个。';
  }
  if (packs.length) successText += ' 恢复课程包 ' + packs.length + ' 个。';
  return {
    mode: m, next, incoming: incSnap, local,
    rows, localLists, incLists, nextLists,
    notes, warnings, successText,
    report: report || null,
    fullPacks: packs, packList, collisions, missing
  };
}
function applyImportResult(preview){
  if (!preview || !preview.next) return false;
  S = normalizeStore(deepClone(preview.next));
  buildCatalog();
  applyCourseOrder();
  S = normalizeStore(S);
  syncCurrentCourse();
  applyIdAliases(S);
  ensureDefaultLists();
  save(true);
  if (typeof applyTheme === 'function') applyTheme();
  return true;
}

/* ---- 本机旧版存档：只读检测 / 解析（首启引导用；不自动导入） ---- */
function legacySaveKeysPresent(){
  const present = [];
  LEGACY_SAVE_KEYS.forEach(k => { if (safeGet(k)) present.push(k); });
  LEGACY_BACKUP_KEYS.forEach(k => { if (safeGet(k)) present.push(k); });
  return present;
}
function hasLegacySave(){ return legacySaveKeysPresent().length > 0; }
function legacyGuideSeen(){ return !!safeGet(LS_PREFS_GUIDE); }
function markLegacyGuideSeen(){ safeSet(LS_PREFS_GUIDE, '1'); }
/** 读取本机旧版存档：只读旧键；返回与 parseSavePayload 相同的结构 */
function parseLegacyLocalSave(){
  const keys = legacySaveKeysPresent();
  if (!keys.length) return { ok: false, code: 'empty', error: '没有找到本机旧版存档。' };
  let pickedKey = '', raw = '';
  for (const k of keys){
    raw = safeGet(k);
    if (raw){ pickedKey = k; break; }
  }
  if (!raw) return { ok: false, code: 'empty', error: '本机旧版存档为空。' };
  let j;
  try{ j = JSON.parse(raw); }catch(e){ return { ok: false, code: 'json', error: '本机旧版存档无法解析：' + e.message }; }
  // 旧 backup 形状可能是旧存档；也兼容 {data}
  let o = j;
  if (o && !Array.isArray(o) && o.data && typeof o.data === 'object' && !o.q && !o.wrong && !o.lists && !o.progress) o = o.data;
  if (!o || typeof o !== 'object') return { ok: false, code: 'format', error: '本机旧版存档格式不正确。' };
  let incoming, warnings = [];
  try{
    incoming = (o.progress || o.scopeByCourse || o.rounds) ? normalizeStore(deepClone(o)) : convertLegacyStore(o);
  }catch(e){ return { ok: false, code: 'migrate', error: '旧版存档迁移失败：' + (e && e.message ? e.message : '数据结构异常') }; }
  if (!(o.progress || o.scopeByCourse || o.rounds)) warnings.push('本机旧版存档：已映射到 V2.1.0 的进度字段与列表；原旧档仍保留不删。');
  const missing = (incoming.lists || []).reduce((a, l) => a + l.keys.filter(k => !BY_KEY[k]).length, 0);
  if (missing) warnings.push('列表中有 ' + missing + ' 个题号暂缺，安装题库包后恢复。');
  const meta = {
    label: '本机旧版存档', from: '本机旧版存档（只读读取，不修改旧键）', legacy: true,
    version: o.v != null ? 'v' + o.v : '旧版 / 未标注',
    app: o.app || '', bank: o.bank || '', at: o.at || o.updated || 0,
    counts: storeCounts(incoming),
    listNames: (incoming.lists || []).filter(l => !l.ephemeral).map(l => ({ name: l.name, n: l.keys.length, course: listCourseLabel(l), id: l.id })),
    warnings,
    missing: (typeof missingCoursesForStore === 'function') ? missingCoursesForStore(incoming) : []
  };
  return { ok: true, incoming, meta, fullPacks: [] };
}

/* ---------------------------------------------------------------
   9. 读取 / 启动 / 题库包
   --------------------------------------------------------------- */
function ensureDefaultLists(){
  const before = JSON.stringify({
    lists: (S.lists || []).map(l => [l.id, l.name, l.keys, l.default, l.source]),
    scopes: S.scopeByCourse || {}, recent: S.recentListIds || [],
    rounds: S.rounds || {}, mode: S.mode, modeOpts: S.modeOpts || {}, sizes: S.roundSizes || {}
  });
  S = normalizeStore(S);
  const after = JSON.stringify({
    lists: (S.lists || []).map(l => [l.id, l.name, l.keys, l.default, l.source]),
    scopes: S.scopeByCourse || {}, recent: S.recentListIds || [],
    rounds: S.rounds || {}, mode: S.mode, modeOpts: S.modeOpts || {}, sizes: S.roundSizes || {}
  });
  return before !== after;
}
function restoreFromBackup(){
  // 仅从新键备份恢复；不读旧版备份
  try{
    const raw = safeGet(LS_BACKUP);
    if (!raw) return 0;
    const b = JSON.parse(raw);
    if (!b || (!b.progress && !b.lists && !b.rounds)) return 0;
    S = normalizeStore(b);
    applyCourseOrder();
    S = normalizeStore(S);
    applyIdAliases(S);
    ensureDefaultLists();
    return storeCounts(S).q || storeCounts(S).lists;
  }catch(e){ console.warn('备份恢复失败', e); return 0; }
}
function loadStore(){
  let loaded = false, restored = false;
  const rawNew = safeGet(LS_KEY);
  if (rawNew){
    try{ S = normalizeStore(JSON.parse(rawNew)); loaded = true; }
    catch(e){ console.warn('新存档读取失败', e); }
  }
  if (!loaded){
    const rawB = safeGet(LS_BACKUP);
    if (rawB){
      try{ S = normalizeStore(JSON.parse(rawB)); restored = true; loaded = true; }
      catch(e){ console.warn('新备份读取失败', e); }
    }
  }
  if (!loaded) S = blankStore();
  applyCourseOrder();
  S = normalizeStore(S);
  applyIdAliases(S);
  ensureDefaultLists();
  // 不读取旧版键；首启引导由 UI 检测 hasLegacySave 后展示
  if (!rawNew || restored) save(true);
}

/* ---------------------------------------------------------------
   10. 题库包存储（课程数据）与启动目录
   --------------------------------------------------------------- */
function loadBankPackages(){
  try{
    const raw = safeGet(LS_BANKS);
    if (!raw) return [];
    const obj = JSON.parse(raw);
    const arr = Array.isArray(obj && obj.packages) ? obj.packages : (Array.isArray(obj) ? obj : []);
    return arr.filter(p => p && p.course && typeof p.course === 'object' && !Array.isArray(p.course) && p.course.id && Array.isArray(p.questions));
  }catch(e){ return []; }
}
function writeBankPackages(list){
  try{ return safeSet(LS_BANKS, JSON.stringify({ v: 1, packages: list || [] })); }
  catch(e){ return false; }
}
function bankPackageOf(id){
  const rec = packRecordOf(id);
  if (rec) return packRecordToObject(rec);
  const c = COURSE_MAP[id];
  return c ? packObjectForCourse(c) : null;
}
