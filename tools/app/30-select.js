/* ==================================================================
   30-select.js — 判分、题库选择、列表会话构建、今日/混刷/模考组卷
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 填空归一与判分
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
  if (k === 'number' && allowExpr === false) return false;
  const numOf = (raw, normalized) => {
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
function gradeMulti(q, picked){
  const n = q.answer.length;
  let a = 0, b = 0;
  picked.forEach(p => { if (q.answer.indexOf(p) >= 0) a++; else b++; });
  return { score: (a - b) / n, a, b, n, full: a === n && b === 0, partial: a > 0 && !(a === n && b === 0) };
}
function normFillVal(v){
  return String(v == null ? '' : v).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}
function sameFillValues(a, b){
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((v, i) => normFillVal(v) === normFillVal(b[i]));
}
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
  const mapped = (q.answer || []).map(L => {
    const i = LET.indexOf(L);
    return (o && S.set.shuffleOpts && o.letterOf && i >= 0) ? o.letterOf[i] : L;
  });
  if (o && S.set.shuffleOpts && o.letterOf) mapped.sort((a, b) => LET.indexOf(a) - LET.indexOf(b));
  return mapped.join('');
}
function answerTextOf(q){
  if (q.type === 'fill') return (q.blanks || []).map(b => (b.accept || [])[0]).join(' / ');
  if (q.type === 'judge') return q.answer[0] === 'T' ? '正确' : '错误';
  if (q.type === 'calc' || q.type === 'short') return '见解析';
  return (q.answer || []).map(L => q.options[LET.indexOf(L)]).join(' / ');
}
function userAnswerText(q, resp, disp){
  if (resp && typeof resp === 'object' && !Array.isArray(resp)){
    if (typeof resp.rating === 'number') return resp.rating === 0 ? '闪记：不会' : resp.rating === 1 ? '闪记：模糊' : '闪记：会了';
    return resp.text || '（未填写）';
  }
  if (q.type === 'fill') return (Array.isArray(resp) ? resp : []).join(' / ') || '未作答';
  if (resp == null) return '未作答';
  if ((q.type === 'single' || q.type === 'multi') && Array.isArray(resp)){
    const mapped = resp.map(L => {
      const i = LET.indexOf(L);
      return (disp && disp[i]) ? disp[i] : L;
    }).sort((a, b) => LET.indexOf(a) - LET.indexOf(b));
    return mapped.join('') || '未作答';
  }
  return (Array.isArray(resp) ? resp : [resp]).join('') || '未作答';
}
function remapLetters(text, o){
  const s = String(text == null ? '' : text);
  if (!o || !S.set.shuffleOpts || !o.order || !o.order.length) return s;
  const n = o.order.length;
  // 解析里的字母引用（A–E）按原选项含义重映射到展示字母。
  // 支持「A 至 D」「A-D」「从A到D」等区间/范围写法：区间在乱序后不再连续，
  // 必须展开为对应的展示字母（按展示顺序排序，如 A、B、C、E），不能只映射两端。
  // 允许 **加粗** 标记紧贴字母（如 **A 至 D**），故边界不排除 *；
  // 但排除连字符/破折号，避免把 RGB-D、A–B 路径之类误当单个选项字母。
  const B = 'A-Za-z0-9_–—-';
  const preRe = `(^|[^${B}])`;
  const postRe = `(?![${B}])`;
  const rangeRe = new RegExp(`${preRe}(?:(?:从\\s*)?([A-E])\\s*(?:至|到|~|～|—|–|-|－)\\s*([A-E]))${postRe}`, 'g');
  const singleRe = new RegExp(`${preRe}([A-E])${postRe}`, 'g');
  const mappedSingle = (L) => {
    const i = LET.indexOf(L);
    return (i >= 0 && i < n && o.letterOf[i]) ? o.letterOf[i] : null;
  };
  // 先替换区间并保留映射结果，避免后续单字母替换二次映射
  const ranges = [];
  let out = s.replace(rangeRe, (m, pre, L1, L2) => {
    const a = LET.indexOf(L1), b = LET.indexOf(L2);
    if (a < 0 || b < 0 || a >= n || b >= n) return m;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const mapped = [];
    for (let i = lo; i <= hi; i++) if (o.letterOf[i]) mapped.push(o.letterOf[i]);
    if (!mapped.length) return m;
    mapped.sort((x, y) => LET.indexOf(x) - LET.indexOf(y));
    const idx = ranges.length;
    ranges.push(pre + mapped.join('、'));
    return `\u0000R${idx}\u0000`;
  });
  out = out.replace(singleRe, (m, pre, L, offset, str) => {
    // 非选项字母组成的区间（如「列标从 B 到 IV」「Z 到 D」）整体跳过，避免只改一端
    const before = str.slice(0, offset), after = str.slice(offset + m.length);
    if (/[A-Za-z]\s*(?:至|到|~|～|—|–|-|－)\s*$/.test(before) || /^\s*(?:至|到|~|～|—|–|-|－)\s*[A-Za-z]/.test(after)) return m;
    const dl = mappedSingle(L);
    return dl ? pre + dl : m;
  });
  out = out.replace(/\u0000R(\d+)\u0000/g, (m, i) => ranges[Number(i)] != null ? ranges[Number(i)] : m);
  return out;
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
function scoreOf(q, resp, pts){
  pts = pts || 1;
  if (q.type === 'fill'){ const g = gradeFill(q, resp); return Math.max(0, pts * g.score); }
  if (q.type === 'multi'){
    const g = gradeMulti(q, resp || []);
    let got = pts * g.score;
    if (g.n === 1 && got < -1) got = -1;
    return got;
  }
  if (q.type === 'short' && resp && typeof resp.coverage === 'number'){
    return pts * Math.max(0, Math.min(1, resp.coverage));
  }
  return isCorrect(q, resp) ? pts : 0;
}

/* ---------------------------------------------------------------
   2. 题目选择 / 顺序混排 / 每日 / 混刷
   --------------------------------------------------------------- */
const SEQ_OBJ_TYPES = new Set(['single', 'multi', 'judge', 'fill']);
const SEQ_ORDER_TAG = 'mix2';
function seqIsSubjective(q){ return !!q && !SEQ_OBJ_TYPES.has(q.type); }
function seqKeyFor(cid, dir){ return cid + '/' + (dir || 'ALL') + '/' + SEQ_ORDER_TAG; }
function seqInterleave(list){
  const src = (list || []).slice();
  const obj = [], subj = [];
  src.forEach(q => (SEQ_OBJ_TYPES.has(q.type) ? obj : subj).push(q));
  if (!obj.length || !subj.length) return src;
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
function seqUnseenListFor(c, dir){
  return seqListFor(c, dir).filter(q => !isDone(q.key));
}
function chooseRandWeighted(base){
  // 辅助：优先未刷题、其次错题次数（旧工具函数保留）
  return shuffle(base).sort((a, b) => {
    const xa = isDone(a.key) ? 1 : 0, xb = isDone(b.key) ? 1 : 0;
    if (xa !== xb) return xa - xb;
    return ((progressOf(b.key) || {}).wrong || 0) - ((progressOf(a.key) || {}).wrong || 0);
  });
}
function pickRandom(n, list){
  const base = (list || curCourse().qs).slice();
  const fresh = shuffle(base.filter(q => !isDone(q.key)));
  const seen = shuffle(base.filter(q => isDone(q.key))).sort((x, y) => ((progressOf(y.key) || {}).wrong || 0) - ((progressOf(x.key) || {}).wrong || 0));
  return fresh.concat(seen).slice(0, n);
}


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

/* ---------------------------------------------------------------
   3. 列表编辑联动 / 轮次兼容包装
   V2.1.0：进度不再按“列表×模式”拆会话；轮次挂在当前范围下的 5 个模式上。
   --------------------------------------------------------------- */
function reconcileSessionWithList(session, list, mode){
  // 轮次是开轮时的快照；旧接口保留为恒等，调用方改用轮次模型
  return session || null;
}
function reconcileListSessions(listId){
  const sc = currentScope();
  if (sc.kind === 'list' && sc.id === listId) clearRoundsOnScopeChange();
}
/** 更新列表题目集合；若它是当前范围，静默结束所有轮次（范围内容变了） */
function updateListKeys(list, newKeys, opts){
  opts = opts || {};
  if (!list) return;
  list.keys = unique((newKeys || []).filter(k => typeof k === 'string'));
  list.updatedAt = Date.now();
  if (opts.customized !== undefined) list.customized = !!opts.customized;
  else list.customized = true;
  if (!list.default && list.keys.length){
    const cids = unique(list.keys.map(k => BY_KEY[k] && BY_KEY[k].course).filter(Boolean));
    if (cids.length === 1) list.courseId = cids[0];
    else if (cids.length > 1) list.courseId = '__mix__';
  }
  reconcileListSessions(list.id);
  save();
}
/** 兼容旧查询：轮次按模式读取；旧 listId 参数被忽略 */
function getSession(listId, mode){ return getRound(mode && MODE_KEYS.indexOf(mode) >= 0 ? mode : (MODE_KEYS.indexOf(listId) >= 0 ? listId : S.mode)); }
function setSession(listId, mode, session, opts){
  const m = mode && MODE_KEYS.indexOf(mode) >= 0 ? mode : (MODE_KEYS.indexOf(listId) >= 0 ? listId : S.mode);
  return setRound(m, session, opts);
}
function listSessionSummary(list, mode){
  const session = getRound(mode);
  const st = roundStats(session);
  const opt = session ? session.opt : roundSettingsSnapshot(mode);
  const reason = modeBlockReason(mode);
  return { session, stats: st, hasProgress: sessionHasProgress(session), reason, opt };
}
function listAllProgress(list){
  const out = {};
  MODE_KEYS.forEach(m => { out[m] = listSessionSummary(list, m); });
  return out;
}

/* ---------------------------------------------------------------
   4. 模考组卷（沿用既有大纲与自定义卷型）
   --------------------------------------------------------------- */
function buildExam(cfg, course){
  const c = course || curCourse();
  const bp = (cfg && cfg.blueprint) || (c.exam && c.exam.blueprint);
  const pts = {}, secOf = {}, sections = [];
  let out = [];
  const warnings = [];
  const basePool = practicePool(c);
  if (bp && bp.length){
    const used = {};
    bp.forEach((b, idx) => {
      const sk = b.section || ('s' + (idx + 1));
      const sec = { key: sk, name: b.sectionName || ((TYPE_LABEL[b.type] || b.type) + '题'), cap: Number(b.cap) > 0 ? Number(b.cap) : null, order: idx, n: 0, pts: 0 };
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
      if (pool.length < b.n) warnings.push('题库中「' + (TYPE_LABEL[b.type] || b.type) + '」不足 ' + b.n + ' 题，已用现有题目');
      pool.forEach(q => { used[q.key] = 1; out.push(q); pts[q.key] = b.pts || 1; secOf[q.key] = sk; });
      sec.n = pool.length; sec.pts = pool.length * (b.pts || 1);
      sections.push(sec);
    });
    return { list: out, pts, secOf, sections, warnings };
  }
  const want = cfg && cfg.count ? Number(cfg.count) : 35;
  const dirs = c.dirs.filter(d => !d.special && !d.pseudo && !isDirHidden(c.id, d.k));
  const perDir = Math.max(1, Math.ceil(want / Math.max(1, dirs.length)));
  const pool = d => {
    let l = basePool.filter(q => q.dir === d.k);
    if (cfg && cfg.type === 'single') l = l.filter(q => q.type === 'single');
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
  return { list: out, pts, secOf, sections, warnings };
}

/* ---------------------------------------------------------------
   5. 搜索辅助
   --------------------------------------------------------------- */
const SEARCH_TYPES = [['', '全部题型'], ['single', '单选'], ['multi', '多选'], ['judge', '判断'], ['fill', '填空'], ['calc', '计算'], ['short', '综合']];
const SEARCH_TAG_HIDE = new Set(['睿科','参考资料','居白多','居白多整理','无答案补充','文档补充','文档补充2','doc2','乐学题库','回忆重构','单选','多选','判断','填空','计算','综合']);
function searchTokens(q){
  return String(q == null ? '' : q).trim().toLowerCase().split(/\s+/).filter(Boolean);
}
function searchPool(scope){
  return scope === 'all' ? ALLQ : curCourse().qs;
}
function searchAll(scope, query, type, tags, tagMode){
  const toks = searchTokens(query), selTags = tags || [];
  if (!toks.length && !selTags.length) return [];
  const pool = searchPool(scope);
  return pool.filter(q => {
    if (type && q.type !== type) return false;
    if (selTags.length){
      const qt = q.tags || [];
      const hit = tagMode === 'all' ? selTags.every(t => qt.indexOf(t) >= 0) : selTags.some(t => qt.indexOf(t) >= 0);
      if (!hit) return false;
    }
    if (!toks.length) return true;
    const d = dirOf(q);
    const hay = [q.id, q.stem, (q.options || []).join(' '), q.answerText || '', q.explain || '', q.topic || '', (q.tags || []).join(' '), d.name, d.short].join('\n').toLowerCase();
    return toks.every(t => hay.includes(t));
  });
}
function searchTagOptions(scope){
  const pool = searchPool(scope);
  const counts = {};
  pool.forEach(q => (q.tags || []).forEach(t => {
    if (!t || SEARCH_TAG_HIDE.has(t) || /^doc\d/i.test(t)) return;
    counts[t] = (counts[t] || 0) + 1;
  }));
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || String(a).localeCompare(String(b))).slice(0, 28).map(t => ({ t, n: counts[t] }));
}
