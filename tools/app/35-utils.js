/* ==================================================================
   35-utils.js — 富文本、选项乱序、题目展示与作答历史组件
   ================================================================== */
'use strict';

/** 选项乱序：order[i] = 第 i 个展示位置放的是第几个原始选项 */
function prepareOptions(q, doShuffle){
  const opts = q.options || [];
  const n = opts.length;
  const order = doShuffle ? shuffle(opts.map((_, i) => i)) : opts.map((_, i) => i);
  const letterOf = new Array(n), origOf = new Array(n);
  for (let i = 0; i < n; i++){ letterOf[order[i]] = LET[i]; origOf[i] = LET[order[i]]; }
  return { order, posOf: orig => order.indexOf(orig), letterOf, origOf };
}

/** 动态题：points + optionPool + draw；返回一次作答的选项实例。 */
function isDynamicQuestion(q){ return !!(q && Array.isArray(q.points) && q.points.length && q.optionPool && typeof q.optionPool === 'object'); }
function dynamicView(q){
  if (!q) return q;
  if (q.propositionId && typeof courseOf === 'function'){
    const c = courseOf(q);
    const prop = c && c.propositions && c.propositions[q.propositionId];
    if (prop){
      const out = Object.assign({}, q);
      if (!Array.isArray(out.points) || !out.points.length) out.points = prop.points || [];
      if (!out.explain) out.explain = prop.explain || '';
      out._proposition = prop;
      return out;
    }
  }
  return q;
}
function dynRange(v, def){
  if (Array.isArray(v) && v.length >= 2){ const a = Math.max(0, Number(v[0]) || 0), b = Math.max(a, Number(v[1]) || a); return [a, b]; }
  return def.slice();
}
function dynRandInt(a, b){ a = Math.max(0, Math.floor(a)); b = Math.max(a, Math.floor(b)); return a + Math.floor(Math.random() * (b - a + 1)); }
function dynPick(arr){ return arr.length ? arr[Math.floor(Math.random() * arr.length)] : null; }
function dynNormPoolItem(x){ return (typeof x === 'string') ? { text: x, why: '' } : ((x && typeof x === 'object') ? { text: String(x.text || ''), why: String(x.why || '') } : null); }
function makeDynamicInstance(q){
  if (!isDynamicQuestion(q)) return null;
  const points = (q.points || []).map(x => dynNormPoolItem(x)).filter(x => x && x.text);
  if (!points.length) return null;
  const draw = (q.draw && typeof q.draw === 'object') ? q.draw : {};
  const pool = q.optionPool || {};
  const cats = ['wrong', 'confusing', 'irrelevant'];
  const catPools = {};
  const usedText = new Set(points.map(x => x.text));
  let allDist = [];
  cats.forEach(c => {
    const arr = (Array.isArray(pool[c]) ? pool[c] : []).map(dynNormPoolItem).filter(x => x && x.text && !usedText.has(x.text));
    const seen = new Set();
    catPools[c] = arr.filter(x => { if (seen.has(x.text)) return false; seen.add(x.text); usedText.add(x.text); return true; });
    allDist = allDist.concat(catPools[c].map(x => Object.assign({}, x, { category: c })));
  });
  const cRange = dynRange(draw.correct, q.type === 'single' ? [1, 1] : [2, Math.min(4, points.length)]);
  const tRange = dynRange(draw.total, q.type === 'single' ? [4, 10] : [5, 10]);
  let maxTotal = Math.min(10, tRange[1], points.length + allDist.length);
  let minC = q.type === 'multi' ? Math.max(1, cRange[0]) : 1;
  let maxC = Math.min(points.length, cRange[1], maxTotal - 1);
  if (maxC < 1) return null;
  minC = Math.min(minC, maxC);
  const cCount = dynRandInt(minC, maxC);
  let minTotal = Math.max(cCount + 1, Math.min(tRange[0], maxTotal));
  let total = dynRandInt(minTotal, Math.max(minTotal, maxTotal));
  let dCount = Math.max(0, total - cCount);
  // 正确项：随机抽点，按原顺序保留
  const pIdx = shuffle(points.map((_, i) => i));
  const chosenIdx = pIdx.slice(0, cCount).sort((a, b) => a - b);
  const correct = chosenIdx.map(i => points[i]);
  // 干扰项：先满足每类下限，再随机补足
  const chosen = [];
  const countOf = Object.create(null);
  const shuffledCats = {};
  cats.forEach(c => { shuffledCats[c] = shuffle(catPools[c].slice()); });
  cats.forEach(c => {
    const r = dynRange(draw[c], [0, catPools[c].length]);
    const want = Math.min(r[0], catPools[c].length, dCount);
    for (let k = 0; k < want; k++){
      const it = shuffledCats[c].shift(); if (!it) break;
      chosen.push(Object.assign({}, it, { category: c })); countOf[c] = (countOf[c] || 0) + 1;
    }
  });
  while (chosen.length < dCount){
    const cand = cats.filter(c => shuffledCats[c].length && (countOf[c] || 0) < (dynRange(draw[c], [0, catPools[c].length])[1] || catPools[c].length));
    let c = null;
    if (cand.length) c = dynPick(cand);
    else { const any = cats.filter(c => shuffledCats[c].length); c = any.length ? dynPick(any) : null; }
    if (!c) break;
    const it = shuffledCats[c].shift(); if (!it) break;
    chosen.push(Object.assign({}, it, { category: c })); countOf[c] = (countOf[c] || 0) + 1;
  }
  if (!chosen.length) return null;
  dCount = chosen.length;
  // 组合：正确项 + 干扰项，随机打乱一次；prepareOptions 之后仍会再做展示乱序
  const items = [];
  correct.forEach(p => items.push({ text: p.text, correct: true, category: 'correct', why: p.why || '' }));
  chosen.forEach(d => items.push({ text: d.text, correct: false, category: d.category, why: d.why || '' }));
  shuffle(items);
  const options = items.map(x => x.text);
  const answer = items.map((x, i) => x.correct ? LET[i] : null).filter(Boolean);
  return {
    options, answer, optionMeta: items,
    points: points.map(p => Object.assign({}, p)),
    drawMeta: { correct: cCount, total: items.length, categories: countOf }
  };
}
function ensureDynamicInstance(q, map){
  if (!isDynamicQuestion(q)) return null;
  if (map && map[q.key]) return map[q.key];
  const inst = makeDynamicInstance(q);
  if (inst && map) map[q.key] = inst;
  return inst;
}
/** 命题卡：仅 points（正确要点），不含 optionPool 干扰项 */
function propositionForQ(q){
  if (!q || !q.propositionId) return null;
  try{
    const c = courseOf(q);
    return (c && c.propositions && c.propositions[q.propositionId]) || null;
  }catch(_){ return null; }
}
function isPropositionCardQ(q){ return !!propositionForQ(q); }
function propositionCardHtml(q, o){
  o = o || {};
  const card = propositionForQ(q);
  if (!card) return '';
  const pts = (Array.isArray(card.points) ? card.points : []).map(x => ({ text: String((x && (x.text || x.full)) || ''), full: String((x && (x.full || x.text)) || ''), why: String((x && x.why) || ''), mnemonic: String((x && x.mnemonic) || '') })).filter(x => x.text);
  const revealed = o.revealed !== false;
  const checkable = !!o.checkable;
  const disabled = !!o.disabled;
  const top = o.hideBadge ? '' : `<span class="flashcard-badge">闪记卡</span>`;
  const pointHtml = pts.map((p, i) => {
    const check = checkable ? `<label class="flashcard-check"><input type="checkbox" name="rememberpoint" value="${i}" ${disabled ? 'disabled' : ''} aria-label="第 ${i + 1} 个正确要点"><span class="flashcard-num">${i + 1}</span></label>` : `<span class="flashcard-num">${i + 1}</span>`;
    const why = p.why ? `<details class="flashcard-why"><summary>看解释</summary><div class="flashcard-why-body">${rich(p.why)}</div></details>` : '';
    return `<div class="flashcard-point">${check}<div class="flashcard-point-main"><div class="flashcard-point-text">${rich(p.full || p.text || '')}</div>${p.mnemonic ? `<div class="flashcard-mnemonic"><span class="chip subtle">口诀：${esc(p.mnemonic)}</span></div>` : ''}${why}</div></div>`;
  }).join('');
  const body = revealed
    ? `<div class="flashcard-points">${pointHtml || '<div class="flashcard-empty">本命题暂无正确要点</div>'}</div>`
    : `<div class="flashcard-front"><div class="flashcard-prompt">先回忆这个命题的全部正确要点，再显示答案。</div><div class="flashcard-hidden">${pts.length} 个正确要点已遮住</div></div>`;
  const explain = (card.explain && o.showExplain !== false) ? `<details class="flashcard-explain"><summary>命题解析</summary><div class="flashcard-explain-body">${rich(card.explain)}</div></details>` : '';
  return `<section class="flashcard" data-testid="flashcard">
    <div class="flashcard-top">${top}<span class="chip subtle">${esc(dirLabel(q))}</span><span class="flashcard-count">${pts.length} 个正确要点</span></div>
    <h3 class="flashcard-title">${rich(card.title || '')}</h3>
    ${body}
    ${explain}
  </section>`;
}
/** 动态填空：blankPool + sentence；普通模式抽 1–2 空，闪记/速览强制全部空 */
function isDynamicFill(q){ return !!(q && q.type === 'fill' && q.sentence && Array.isArray(q.blankPool) && q.blankPool.length); }
function makeDynamicFillInstance(q, forceAll){
  if (!isDynamicFill(q)) return null;
  const sentence = String(q.sentence || '');
  const pool = [];
  for (const x of (q.blankPool || [])){
    const text = String((x && x.text) || '').trim();
    if (!text || !sentence.includes(text)) continue;
    const accept = (Array.isArray(x && x.accept) ? x.accept : [text]).map(v => String(v).trim()).filter(Boolean);
    pool.push({ text, accept: accept.length ? accept : [text], why: String((x && x.why) || ''), pos: sentence.indexOf(text) });
  }
  if (!pool.length) return null;
  const allOk = pool.every((x, i) => pool.every((y, j) => i === j || x.pos + x.text.length <= y.pos || y.pos + y.text.length <= x.pos));
  let chosen;
  if (forceAll || !allOk){
    chosen = pool.slice();
  } else {
    const r = dynRange(q.draw && q.draw.blanks, [1, 2]);
    const lo = Math.max(1, Math.min(r[0], pool.length));
    const hi = Math.max(lo, Math.min(r[1], pool.length));
    const n = dynRandInt(lo, hi);
    chosen = shuffle(pool.slice()).slice(0, n);
  }
  chosen.sort((a, b) => a.pos - b.pos);
  let stem = sentence;
  for (let i = chosen.length - 1; i >= 0; i--){
    const it = chosen[i];
    stem = stem.slice(0, it.pos) + '{{' + (i + 1) + '}}' + stem.slice(it.pos + it.text.length);
  }
  const blanks = chosen.map(it => ({ accept: it.accept.slice(), kind: 'text' }));
  return { stem, blanks, sentence, blankMeta: chosen.map(x => ({ text: x.text, accept: x.accept.slice(), why: x.why })), drawMeta: { blanks: chosen.length, total: pool.length } };
}
function fillFullSentence(q){
  if (!q) return '';
  if (q.sentence) return String(q.sentence);
  let s = String(q.stem || '');
  (q.blanks || []).forEach((b, i) => {
    const ans = (b && b.accept && b.accept[0]) || '';
    s = s.split('{{' + (i + 1) + '}}').join(ans);
  });
  return s;
}
function fillFullSentenceHtml(q){
  const full = fillFullSentence(q);
  if (!full) return '';
  return `<div class="answerbox fillsentence"><div class="tiny" style="margin-bottom:6px">完整句子</div><div class="body">${rich(full)}</div></div>`;
}
/** 答题后自动闪记卡：只展示命题卡的正确要点；手动重开也走这里 */
function openFlashcard(q, opts){
  opts = opts || {};
  const card = propositionForQ(q);
  if (!card) return false;
  openModal({
    title: '闪记卡',
    sub: `${dirLabel(q)} · 仅正确要点`,
    cls: 'flashcard-modal',
    body: propositionCardHtml(q, { revealed: true, hideBadge: true, showExplain: true }),
    foot: `<button type="button" class="btn primary grow" data-close="1">继续答题</button>`,
    onClose: opts.onClose || null
  });
  return true;
}
function fullPointsHtml(q){
  const pts = Array.isArray(q && q.points) ? q.points : [];
  if (!pts.length) return '';
  return `<div class="answerbox fullpoints"><div class="tiny" style="margin-bottom:6px">本命题完整要点（${pts.length} 条）</div><div class="body">${pts.map((p, i) => `<div class="fullpoint"><b>${i + 1}.</b> ${rich(p.full || p.text || '')}${p.mnemonic ? `<span class="chip subtle">口诀：${esc(p.mnemonic)}</span>` : ''}</div>`).join('')}</div></div>`;
}
function optionAnalysisHtml(q, o){
  const meta = Array.isArray(q && q.optionMeta) ? q.optionMeta : null;
  if (!meta || !meta.length) return '';
  const n = meta.length;
  const order = (o && Array.isArray(o.order) && o.order.length === n) ? o.order : meta.map((_, i) => i);
  const catLabel = { correct: '正确', wrong: '错误', confusing: '混淆', irrelevant: '无关' };
  return `<div class="answerbox optwhy"><div class="tiny" style="margin-bottom:6px">本题选项解析</div><div class="body">${order.map((oi, di) => {
    const it = meta[oi] || {}; const ok = !!it.correct; const label = catLabel[it.category] || (ok ? '正确' : '错误');
    return `<div class="optwhy-row ${ok ? 'ok' : 'bad'}"><div class="optwhy-line"><b>${LET[di]}.</b> <span class="optwhy-mark">${ok ? '✓' : '✗'}</span> <span class="optwhy-text">${rich(it.text || '')}</span> <span class="chip subtle">${label}</span></div>${it.why ? `<div class="optwhy-why">${rich(it.why)}</div>` : ''}</div>`;
  }).join('')}</div></div>`;
}

/** 轻量富文本：KaTeX 公式 → 转义 → 代码块 → **加粗** → `行内代码` */
function rich(src){
  const raw = String(src == null ? '' : src);
  const tokens = [];
  const renderMath = (tex, display) => {
    try{
      if (typeof katex !== 'undefined' && katex && katex.renderToString){
        return katex.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: 'ignore', trust: false });
      }
    }catch(_){}
    return '<span class="formula">' + esc(tex) + '</span>';
  };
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
  s = s.replace(/```([a-zA-Z0-9+.#-]*)\n([\s\S]*?)```/g, (m, lang, code) => '<pre><code>' + code.replace(/\n$/, '') + '</code></pre>');
  s = s.replace(/\*\*([^*]+)\*\*/g, (m, f) => '<span class="bold">' + f + '</span>');
  s = s.replace(/`([^`\n]+)`/g, (m, f) => '<code class="inl">' + f + '</code>');
  s = s.replace(/\u0000MATH(\d+)\u0000/g, (m, i) => tokens[Number(i)] != null ? tokens[Number(i)] : m);
  return s;
}

/* ---- 题目展示组件 ---- */
function answerBody(q, withPoints){
  if (q.type === 'fill'){
    return `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">每空答案</div><div class="body" style="white-space:pre-wrap">${(q.blanks || []).map((b, i) => `第 ${i + 1} 空：${rich((b.accept || [])[0] || '（空）')}`).join('<br>')}</div></div>`;
  }
  if (q.type === 'calc' || q.type === 'short'){
    return `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">参考答案</div><div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div></div>`;
  }
  const ans = answerLabel(q, { letterOf: opt && opt.letterOf });
  return `<div class="answerbox"><div class="tiny" style="margin-bottom:6px">正确答案：${rich(ans)}</div></div>`;
}
function materialBox(q){
  if (!q.material) return '';
  const body = rich(q.material);
  return `<div class="materialbox matacc" data-open="0">
    <button type="button" class="mat-head" data-act="material-toggle" aria-expanded="false">
      <span class="mat-badge">材料</span>
      <span class="mat-status"><span class="mat-when-closed">已折叠 · 可上下滑动预览全文</span><span class="mat-when-open">已展开</span></span>
      <span class="mat-head-chev">${icon('chevron-down', 'sm')}</span>
    </button>
    <div class="mat-clip">
      <div class="mat-body">${body}</div>
    </div>
  </div>`;
}
function questionStemBox(q){
  const extra = Array.isArray(q.subquestions) ? q.subquestions.filter(Boolean) : [];
  if (q.material && extra.length){
    return `<div class="subqs"><div class="tiny">结合材料回答</div><div class="subq"><b>1.</b> ${rich(q.stem)}</div>${extra.map((x, i) => `<div class="subq"><b>${i + 2}.</b> ${rich(x)}</div>`).join('')}</div>`;
  }
  return `<div class="stem">${rich(q.stem)}</div>`;
}
function displayOptions(q, showAnswer){
  if (q.type === 'judge'){
    return ['T', 'F'].map(v => {
      const ok = showAnswer && q.answer[0] === v;
      return `<div class="opt ${ok ? 'ok' : ''}"><span class="k">${v === 'T' ? icon('check', 'sm') : icon('x', 'sm')}</span><span class="v">${v === 'T' ? '正确' : '错误'}</span>${ok ? '<span class="mk">✓</span>' : ''}</div>`;
    }).join('');
  }
  const raw = q.options || [];
  const order = (opt && Array.isArray(opt.order) && opt.order.length === raw.length) ? opt.order : raw.map((_, i) => i);
  return order.map((origI, dispI) => {
    const ok = showAnswer && (q.answer || []).indexOf(LET[origI]) >= 0;
    return `<div class="opt ${ok ? 'ok' : ''}"><span class="k">${LET[dispI]}</span><span class="v">${rich(raw[origI])}</span>${ok ? '<span class="mk">✓</span>' : ''}</div>`;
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
    if (idx % 2 === 0) out += rich(part); else out += one(Number(part) - 1);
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
function blankWidth(accept){
  const s = String((accept || [])[0] || '');
  let units = 0;
  for (const ch of s) units += /[\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 2 : 1;
  return Math.max(8, Math.min(18, units + 3));
}
function hasNumericBlanks(q){ return (q.blanks || []).some(b => b && b.kind === 'number'); }
function mathBarHtml(){
  const syms = [['x²','²'],['√','√'],['×','×'],['÷','÷'],['(', '('],[')',')'],['+','+'],['−','−'],['^','^'],['π','π']];
  return `<div class="mathbar hide" id="mathBar" role="toolbar" aria-label="数学符号"><span class="mathbar-label">数值符号</span>${syms.map(([t, v]) => `<button type="button" class="mathbtn" data-math="${esc(v)}">${t}</button>`).join('')}</div>`;
}
function essayCount(v){ return String(v || '').replace(/\s/g, '').length; }
function essayCountHtml(v){ return `<div class="tiny wordcount">已写 <b>${essayCount(v)}</b> 字</div>`; }

/* ---- 作答历史 ---- */
function localDay(ts){
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function answerPreview(a, disp){
  if (!a) return '';
  if (typeof a.rating === 'number') return '闪记：' + (a.rating === 0 ? '不会' : a.rating === 1 ? '模糊' : '会了');
  if (a.text) return String(a.text).replace(/\s+/g, ' ').slice(0, 160);
  if (Array.isArray(a.values)) return a.values.join(' / ');
  if (Array.isArray(a.picked)){
    if (Array.isArray(disp) && disp.length){
      return a.picked.map(L => { const i = LET.indexOf(L); return (i >= 0 && disp[i]) ? disp[i] : L; })
        .sort((x, y) => LET.indexOf(x) - LET.indexOf(y)).join('');
    }
    return a.picked.join('');
  }
  return '';
}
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
  if (!h) return { cls: 'bad', label: '错误' };
  if (h.ok) return { cls: 'ok', label: '完全正确' };
  const ans = h.answer || {};
  if (q.type === 'multi'){
    const mg = gradeMulti(q, ans.picked || []);
    if (mg.score > 0) return { cls: 'warn', label: '部分正确' };
  }
  if (q.type === 'fill'){
    const g = gradeFill(q, ans.values || []);
    if (g.hits.some(Boolean)) return { cls: 'warn', label: '部分正确' };
  }
  if (q.type === 'calc' || q.type === 'short'){
    if (typeof ans.coverage === 'number' && ans.coverage > 0) return { cls: 'warn', label: '部分正确' };
  }
  return { cls: 'bad', label: '错误' };
}
function histAnswerHtml(q, h){
  const ans = h && h.answer;
  if (!ans) return '<span class="muted">未记录作答内容</span>';
  if (typeof ans.rating === 'number') return '<b>闪记自评：' + (ans.rating === 0 ? '不会' : ans.rating === 1 ? '模糊' : '会了') + '</b>';
  if (q.type === 'single' || q.type === 'multi'){
    const picked = ans.picked || [];
    if (!picked.length) return '<span class="muted">未作答</span>';
    const map = (h.disp && Array.isArray(h.disp) && h.disp.length === (q.options || []).length) ? h.disp : null;
    const rows = picked.map(L => {
      const i = LET.indexOf(L), t = q.options && q.options[i];
      return { L, dl: (map && map[i]) ? map[i] : L, t: t || '' };
    });
    if (map) rows.sort((a, b) => LET.indexOf(a.dl) - LET.indexOf(b.dl));
    return rows.map(r => '<div class="histopt"><b>' + esc(r.dl) + '.</b> ' + rich(r.t) + '</div>').join('');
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
function historyBox(q){
  const rows = allHistory().filter(h => h && h.id === q.key).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!rows.length) return '';
  const latest = rows[0];
  const hqOf = h => (h && h.instance) ? Object.assign({}, q, h.instance) : q;
  const lo = histOutcome(hqOf(latest), latest);
  const modeName = m => ({ practice: '练习', exam: '模考', quick: '极速', remember: '闪记', overview: '速览', seq: '顺序', rand: '随机' })[m] || '';
  const items = rows.slice(0, 8).map((h, idx) => {
    const hq = hqOf(h);
    const o = histOutcome(hq, h);
    const open = o.cls === 'ok' ? '' : ' open';
    return `<details class="histitem ${o.cls}"${open}>
      <summary><span class="histdot ${o.cls}"></span><span class="histwhen">${esc(histWhen(h.at))}</span><span class="histbadge ${o.cls}">${o.label}</span>${h.override ? '<span class="manualmark">人工认可</span>' : ''}<span class="histmeta">第 ${rows.length - idx} 次${modeName(h.mode) ? ' · ' + modeName(h.mode) : ''}</span></summary>
      <div class="histbody"><div class="histlabel">你的答案</div>${histAnswerHtml(hq, h)}</div>
    </details>`;
  }).join('');
  return `<section class="histbox" aria-label="本题作答记录">
    <div class="histhead"><b>本题作答记录</b><span class="muted">共 ${rows.length} 次${rows.length > 8 ? ' · 显示最近 8 次' : ''}</span></div>
    <div class="histlast"><span class="muted">上次答题</span><span class="histbadge ${lo.cls}">${lo.label}</span><span class="muted">${esc(histWhen(latest.at))}</span></div>
    <div class="histlist">${items}</div>
  </section>`;
}
function noteBox(q){
  const v = (S.notes && S.notes[q.key]) || '';
  return `<details class="acc note-acc"><summary>我的笔记${v ? ' · 已记录' : ''}</summary><div class="in">
    <textarea class="notein" id="notebox" data-note-key="${esc(q.key)}" placeholder="记下易错点、记忆口诀、老师强调的内容……">${esc(v)}</textarea>
    <div class="btn-row" style="margin-top:8px"><button type="button" class="btn sm primary" data-act="savenote">${icon('save', 'sm')} 保存笔记</button></div>
  </div></details>`;
}
function histModeLabel(mode){ return MODE_LABEL[mode] || (mode === 'practice' ? '练习' : mode || '练习'); }
