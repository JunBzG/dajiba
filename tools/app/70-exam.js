/* ==================================================================
   70-exam.js — 模考：配置、进行中、自评、报告与历史记录
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 模考配置辅助
   --------------------------------------------------------------- */
function customExamBP(c){
  const all = S.set && S.set.examBlueprint;
  const bp = all && all[c.id];
  return Array.isArray(bp) && bp.length ? bp : null;
}
function examRevealMode(c){
  return (S.set && S.set.examRevealMode && S.set.examRevealMode[c.id]) || (c.exam && c.exam.revealMode) || 'immediate';
}
function examAutoCard(c){ return !(S.set && S.set.examAutoCard && S.set.examAutoCard[c.id] === false); }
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
    if (pool.length < Number(b.n)) return { ok: false, type: b.type, need: Number(b.n), have: pool.length };
  }
  return { ok: true };
}
function setCustomExamBP(c, bp){
  S.set.examBlueprint = S.set.examBlueprint || {};
  if (bp && bp.length) S.set.examBlueprint[c.id] = bp;
  else delete S.set.examBlueprint[c.id];
  save(true);
}
function ensureExamState(){
  if (!state.exam) state.exam = {};
  const c = curCourse();
  const cmin = (c && c.exam && c.exam.minutes) || 120;
  if (!state.exam.minutes) state.exam.minutes = cmin;
  if (!state.exam.count) state.exam.count = (c && c.exam && c.exam.count) || 35;
  if (!state.exam.type) state.exam.type = 'mix';
  return state.exam;
}
function openCustomExam(){
  const c = curCourse();
  const cur = customExamBP(c) || (c.exam && c.exam.blueprint) || [];
  const map = {};
  cur.forEach(b => {
    const key = b.kind || b.type;
    const x = map[key] || (map[key] = { n: 0, pts: b.pts || 1 });
    x.n += Number(b.n) || 0; x.pts = b.pts || x.pts;
  });
  const defs = customTypes(c);
  const hidden = hiddenDirList(c.id);
  openModal({
    title: '自定义卷型',
    sub: '按题型设置题量与分值；留空或 0 表示不抽。',
    cls: 'wide custom-exam-modal',
    body: `${hidden.length ? `<div class="banner info compact" style="margin-bottom:10px"><span class="banner-icon">${icon('info', 'sm')}</span><div class="banner-body"><div class="banner-text">已屏蔽方向：${hidden.map(k => { const d = (c.dirs || []).find(x => x.k === k); return d ? d.short : k; }).join('、')}（不进入抽题）</div></div></div>` : ''}
      <div class="custom-exam-rows">
        ${defs.map(t => {
          const m = map[t.key] || { n: 0, pts: t.pts };
          return `<div class="custom-exam-row">
            <span class="ce-label">${esc(t.label)}</span>
            <label class="inline-number"><input name="ce-n-${t.key}" type="number" min="0" max="100" step="1" value="${m.n}" aria-label="${esc(t.label)}题量"><span>题</span></label>
            <span class="muted">×</span>
            <label class="inline-number"><input name="ce-pts-${t.key}" type="number" min="1" max="50" step="1" value="${m.pts}" aria-label="${esc(t.label)}分值"><span>分</span></label>
          </div>`;
        }).join('')}
      </div>
      <div class="btn-row" style="margin-top:12px">
        <button type="button" class="btn sm secondary" data-act="preset" data-preset="real">真实卷型</button>
        <button type="button" class="btn sm secondary" data-act="preset" data-preset="objective">客观题速刷</button>
        <button type="button" class="btn sm secondary" data-act="preset" data-preset="calcshort">计算+综合专项</button>
      </div>
      <div class="inline-error" id="customExamError" hidden></div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="savecustomexam">${icon('save')} 保存卷型</button>`
  });
}
function openSaveTemplateModal(){
  const c = curCourse();
  const bp = customExamBP(c);
  if (!bp){ notify('先保存一套自定义卷型，再存为模板', 'info'); return; }
  const arr = (S.set.examTemplates && S.set.examTemplates[c.id]) || [];
  openModal({
    title: '存为卷型模板',
    sub: '保存当前卷型与答题后设置。',
    cls: 'narrow',
    body: `<div class="field"><label class="field-label" for="tplName">模板名称</label><input class="input" id="tplName" type="text" maxlength="30" value="模板 ${arr.length + 1}" data-autofocus><div class="inline-error" id="tplError" hidden></div></div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="savetemplate-save">${icon('save')} 保存模板</button>`
  });
}
function saveTemplateNow(){
  const c = curCourse();
  const bp = customExamBP(c);
  const inp = $('#tplName'), err = $('#tplError');
  if (!bp){ closeModal(true); notify('先保存自定义卷型', 'info'); return; }
  const name = String((inp && inp.value) || '').trim().slice(0, 30);
  if (!name){ if (err){ err.textContent = '请填写模板名称。'; err.hidden = false; } if (inp) inp.focus(); return; }
  S.set.examTemplates = S.set.examTemplates || {};
  S.set.examTemplates[c.id] = S.set.examTemplates[c.id] || [];
  if (S.set.examTemplates[c.id].some(t => t.name === name)){ if (err){ err.textContent = '已有同名模板，请换一个名称。'; err.hidden = false; } return; }
  S.set.examTemplates[c.id].push({ name, blueprint: JSON.parse(JSON.stringify(bp)), revealMode: examRevealMode(c) });
  save(true);
  closeModal(true);
  render();
  notify('模板已保存', 'success', { duration: 1600 });
}
function openShortPick(c){
  const b = ((c.exam && c.exam.blueprint) || []).find(x => x.choose && x.choose.n);
  if (!b){ startExamNow(c); return; }
  const pool = shuffle(examPool(c, b)).slice(0, Math.max(b.choose.from || 0, b.choose.n));
  if (pool.length < b.choose.n){ notify('简答题库不足，暂时无法组卷', 'warn'); return; }
  openModal({
    title: '简答题：4 选 2',
    sub: '选 2 道作答，选完开始计时。',
    cls: 'wide shortpick-modal',
    body: `<div class="point-list">${pool.map(q => `<label class="point"><input type="checkbox" name="shortpick" value="${esc(q.key)}"> <span>${rich(q.stem)}</span></label>`).join('')}</div>
      <div class="tiny" style="margin-top:8px">已选 <b id="shortpickcount">0</b> / ${b.choose.n}</div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="startpickedexam">${icon('play')} 开始考试</button>`
  });
}

/* ---------------------------------------------------------------
   2. 模考页面
   --------------------------------------------------------------- */
function tplExam(){
  const c = curCourse();
  const ex = ensureExamState();
  const o = overall(c.id);
  const custom = customExamBP(c);
  const templates = (S.set.examTemplates && S.set.examTemplates[c.id]) || [];
  const bp = custom || (c.exam && c.exam.blueprint) || [];
  const pending = readExamSession();
  const pendingHere = pending && pending.course === c.id ? pending : null;
  const reveal = examRevealMode(c);
  const estimate = bp.length ? Math.max(10, Math.round(bp.reduce((a, b) => a + ((b.type === 'calc' || b.type === 'short') ? b.n * 15 : b.n * 0.8), 0))) : 0;
  const totalPts = bp.reduce((a, b) => a + Math.min(b.n * b.pts, b.cap != null ? Number(b.cap) : Infinity), 0);
  const examAll = allExamReports();
  const historyRows = examAll.filter(e => (e.course || 'qmb') === c.id);
  const best = historyRows.length ? Math.max.apply(null, historyRows.map(e => Number(e.score) || 0)) : null;
  const hiddenNote = hiddenDirList(c.id).length ? `<div class="source-note">${icon('shield', 'sm')} 已屏蔽方向：${hiddenDirList(c.id).map(k => { const d = (c.dirs || []).find(x => x.k === k); return d ? d.short : k; }).join('、')}。</div>` : '';
  const bpRows = bp.map(b => `<div class="bp-row"><span class="bp-label">${esc(b.sectionName || TYPE_LABEL[b.type] || b.type)}${b.section ? ' · ' + esc(b.section) : ''}</span><span class="bp-value">${b.n} 题 × ${b.pts} 分${b.cap != null ? ' · 上限 ' + b.cap + ' 分' : ''}</span></div>`).join('');
  const pendingHtml = pendingHere ? `<section class="card pending-card" data-testid="pending-exam">
      <div class="pending-head"><div class="icon-tile warn">${icon('clock')}</div><div class="grow"><div class="rail-title"><span>有一场未完成的模拟考</span><span class="badge warn" id="pendingtimer">${fmtClock(examSessionRemaining(pendingHere))} 剩余</span></div><div class="tiny" style="margin-top:3px">计时不暂停，继续后按实际用时计算。${pendingHere.phase === 'grading' ? ' 当前处于交卷后自评阶段。' : ''}</div></div></div>
      <div class="btn-row" style="margin-top:10px"><button type="button" class="btn primary grow" data-act="resumeexam">${icon('play')} 继续考试</button><button type="button" class="btn ghost grow" data-act="abandonexam">放弃这场</button></div>
    </section>` : '';
  const historyHtml = historyRows.length ? `<div class="exam-history">${historyRows.slice(0, 10).map((e, i) => {
    const idx = examAll.indexOf(e);
    const p = e.full ? Math.round(e.score / e.full * 100) : 0;
    return `<button type="button" class="exam-row" data-examrep="${idx}">
      <span class="exam-score ${p >= 75 ? 'ok' : p >= 60 ? 'warn' : 'bad'}">${fmtScore(e.score)}<small> / ${e.full}</small></span>
      <span class="exam-row-main"><b>${fmtDateTime(e.at)}</b><span class="tiny">${e.count} 题 · 用时 ${fmtClock(e.sec)} · 正确率 ${e.count ? Math.round(e.correct / e.count * 100) : 0}%${e.blueprint ? ' · 自定义卷型' : ''}</span></span>
      <span class="badge neutral">查看报告 ${icon('chevron-right', 'sm')}</span>
    </button>`;
  }).join('')}</div>` : `<div class="empty-state compact"><div class="empty-illus" aria-hidden="true">${icon('award', 'lg')}</div><div class="empty-title">还没有模考记录</div><div class="empty-desc">完成模考后，报告会保存在这里。</div></div>`;

  const examHasCardTypes = bp.length ? bp.some(b => b.type === 'multi' || b.type === 'single') : scopeHasPropositionCards();
  return `<div class="exam-page" data-view-root="exam">
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">模拟考</h1>
        <p class="page-sub">按课程大纲组卷，交卷后生成报告。</p>
      </div>
      <div class="page-actions"><button type="button" class="btn secondary" data-act="back-to-practice">${icon('practice')} 去刷题</button></div>
    </header>
    ${pendingHtml}
    <div class="exam-layout">
      <div class="exam-main">
        <section class="card exam-card">
          <div class="card-head"><div><div class="card-title">${custom ? '自定义卷型' : '本课程标准卷型'}</div><div class="card-sub">${bp.length ? '按试卷结构组卷' : '按方向均衡抽题'}</div></div><span class="badge ${custom ? 'ok' : 'brand'}">${totalPts} 分 · ${bp.reduce((a, b) => a + b.n, 0)} 题</span></div>
          ${bp.length ? `<div class="blueprint-list">${bpRows}</div>` : `<div class="source-note">${icon('info', 'sm')} 本课程未配置固定卷型：将按方向等量抽取，题量与时长为可调项。</div>`}
          <div class="exam-settings">
            <div class="setting-row"><div class="setting-main"><div class="setting-title">考试时长</div><div class="setting-sub">${estimate ? '建议 ' + estimate + ' 分钟；超时自动交卷' : '超时自动交卷'}</div></div>
              <div class="setting-control"><div class="numstep"><button type="button" data-act="exam-minutes" data-delta="-5" aria-label="减少 5 分钟">${icon('minus', 'sm')}</button><span>${ex.minutes} 分钟</span><button type="button" data-act="exam-minutes" data-delta="5" aria-label="增加 5 分钟">${icon('plus', 'sm')}</button></div></div></div>
            <div class="setting-row"><div class="setting-main"><div class="setting-title">答题后</div><div class="setting-sub">${reveal === 'after' ? '交卷后统一评分与自评' : '答完显示对错与解析；主观题可自评'}</div></div>
              <div class="setting-control"><div class="segmented" role="group" aria-label="答题后显示方式">
                <button type="button" class="seg ${reveal === 'immediate' ? 'on' : ''}" data-act="exam-reveal" data-reveal="immediate">立即显示</button>
                <button type="button" class="seg ${reveal === 'after' ? 'on' : ''}" data-act="exam-reveal" data-reveal="after">交卷后统一</button>
              </div></div></div>
            ${reveal === 'immediate' && examHasCardTypes && scopeHasPropositionCards() ? `<div class="setting-row"><div class="setting-main"><div class="setting-title">答题后展示闪记卡</div><div class="setting-sub">含命题卡的题答完后，自动弹出完整正确要点</div></div><div class="setting-control"><button type="button" class="switch ${examAutoCard(c) ? 'on' : ''}" role="switch" aria-checked="${examAutoCard(c)}" aria-label="答题后展示闪记卡" data-act="exam-toggle-autocard"></button></div></div>` : ''}
          </div>
          ${hiddenNote}
          <div class="exam-actions">
            <button type="button" class="btn primary lg grow" data-act="start-exam" data-testid="start-exam">${icon('play')} 开始考试</button>
            <button type="button" class="btn secondary" data-act="customexam">${icon('sliders')} 自定义卷型</button>
            ${custom ? `<button type="button" class="btn ghost" data-act="savetemplate">${icon('save', 'sm')} 存为模板</button><button type="button" class="btn ghost" data-act="resetcustomexam">恢复默认</button>` : ''}
          </div>
          ${templates.length ? `<div class="setting-row" style="margin-top:4px"><div class="setting-main"><div class="setting-title">已存模板</div></div><div class="setting-control"><select class="select sm" data-set="examtemplate" aria-label="加载已存模板"><option value="">选择模板…</option>${templates.map((t, i) => `<option value="${i}">${esc(t.name)}</option>`).join('')}</select></div></div>` : ''}
        </section>
        <section class="section">
          <div class="section-head"><div><div class="section-title">模考记录 <span class="count-pill">${historyRows.length}</span></div></div></div>
          ${historyHtml}
        </section>
      </div>
      <aside class="exam-side">
        <section class="card rail-card">
          <div class="rail-title"><span>当前水平</span></div>
          <div class="rail-stat-grid">
            <div class="rail-stat"><b>${o.seen}<span class="stat-of"> / ${o.pracTotal}</span></b><span>已练 / 可练</span></div>
            <div class="rail-stat"><b>${o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—'}</b><span>正确率</span></div>
            <div class="rail-stat"><b>${best == null ? '—' : fmtScore(best)}</b><span>最好成绩</span></div>
            <div class="rail-stat"><b>${wrongKeys(c.id).length}</b><span>错题</span></div>
          </div>
        </section>
        <section class="card rail-card exam-side-note">
          <div class="rail-title"><span>评分与自评</span></div>
          <div class="tiny" style="line-height:1.8;margin-top:6px">客观题按答案判分；主观题按自评或要点覆盖率计分。</div>
        </section>
        <section class="card rail-card">
          <div class="rail-title"><span>快捷工具</span></div>
          <div class="rail-tools">
            <button type="button" class="rail-tool" data-act="open-knowledge" data-dir="">${icon('book')}<span class="grow"><b>章节知识卡</b></span>${icon('chevron-right', 'sm')}</button>
            <button type="button" class="rail-tool" data-act="exam-wrong-list">${icon('flag')}<span class="grow"><b>错题列表</b></span>${icon('chevron-right', 'sm')}</button>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------
   3. 模考会话持久化
   --------------------------------------------------------------- */
function saveExamSession(){
  if (!sess || sess.mode !== 'exam') return;
  try{
    const hasDyn = !!(sess.instances && Object.keys(sess.instances).length);
    const data = {
      v: hasDyn ? 4 : 3, at: Date.now(), course: sess.course, i: sess.i,
      keys: (sess.list || []).map(q => q.key),
      answers: sess.answers || {}, ansSec: sess.ansSec || {}, drafts: sess.drafts || {}, fillDrafts: sess.fillDrafts || {},
      correct: sess.correct || {}, picked: sess.picked || {}, pointSel: sess.pointSel || {}, pointNo: sess.pointNo || {}, disp: sess.disp || {},
      submitted: sess.submitted || {}, pointCur: sess.pointCur || {}, pointExpanded: sess.pointExpanded || {}, pointSnap: sess.pointSnap || {},
      pending: sess.pending || [], pts: sess.pts || {}, secOf: sess.secOf || {}, sections: sess.sections || [],
      limit: sess.limit, t0all: sess.t0all || sess.startedAt, started: sess.startedAt || sess.t0all,
      revealMode: sess.revealMode || 'immediate', phase: sess.phase || null, examCfg: sess.examCfg || null,
      instances: sess.instances || {}
    };
    safeSet(LS_EXAM, JSON.stringify(data));
  }catch(e){ console.warn('模考进度保存失败', e); }
}
function clearExamSession(){ try{ safeRemove(LS_EXAM); }catch(e){} }
function readExamSession(){
  try{
    const raw = safeGet(LS_EXAM);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const v = Number(d && d.v);
    if (!d || (v !== 1 && v !== 2 && v !== 3 && v !== 4) || !d.course || !Array.isArray(d.keys)) return null;
    if (!COURSE_MAP[d.course]) return null;
    d.v = v === 4 ? 4 : 3;
    d.instances = d.instances || {};
    d.ansSec = d.ansSec || {}; d.drafts = d.drafts || {}; d.fillDrafts = d.fillDrafts || {}; d.pointSel = d.pointSel || {}; d.pointNo = d.pointNo || {};
    d.submitted = d.submitted || {}; d.pointCur = d.pointCur || {}; d.pointExpanded = d.pointExpanded || {}; d.pointSnap = d.pointSnap || {};
    d.pending = d.pending || []; d.sections = d.sections || []; d.revealMode = d.revealMode || 'immediate';
    d.phase = d.phase || null; d.examCfg = d.examCfg || null;
    if (v !== 3 && v !== 4){ try{ safeSet(LS_EXAM, JSON.stringify(d)); }catch(e){} }
    return d;
  }catch(e){ return null; }
}
function examSessionRemaining(d){
  if (!d) return 0;
  return Math.max(0, Number(d.limit || 0) - (Date.now() - Number(d.t0all || d.started || Date.now())) / 1000);
}
function restoreExamSession(d){
  if (!d) return null;
  const list = d.keys.map(k => BY_KEY[k]).filter(Boolean);
  if (list.length !== d.keys.length) return null;
  const limit = Number(d.limit) || 0;
  const t0all = Number(d.t0all) || Number(d.started) || Date.now();
  return {
    mode: 'exam', course: d.course, list, keys: d.keys.slice(),
    i: clamp(Number(d.i) || 0, 0, list.length),
    answers: d.answers || {}, ansSec: d.ansSec || {}, drafts: d.drafts || {}, fillDrafts: d.fillDrafts || {},
    correct: d.correct || {}, picked: d.picked || {}, pointSel: d.pointSel || {}, pointNo: d.pointNo || {}, disp: d.disp || {},
    submitted: d.submitted || {}, pointCur: d.pointCur || {}, pointExpanded: d.pointExpanded || {}, pointSnap: d.pointSnap || {},
    pending: d.pending || [], pts: d.pts || {}, secOf: d.secOf || {}, sections: d.sections || [],
    limit, t0all, startedAt: Number(d.started) || t0all, t0: Date.now(),
    revealMode: d.revealMode || 'immediate', phase: d.phase || null, examCfg: d.examCfg || null,
    instances: d.instances || {},
    listId: null, listName: '模拟考', opt: null, skipBefore: 0, quickSec: 0, completed: false, ended: false
  };
}

/* ---------------------------------------------------------------
   4. 开始 / 继续 / 放弃 / 计时
   --------------------------------------------------------------- */
function startExamNow(c, selected){
  c = c || curCourse();
  const pending = readExamSession();
  if (pending){
    confirmDialog({
      title: '还有一场未完成的模拟考',
      sub: '继续新的考试会放弃上一场',
      body: '当前未完成的模拟考进度将被清除。',
      okLabel: '放弃旧场并开始',
      danger: true,
      onOk: () => doStartExam(c, selected)
    });
    return;
  }
  doStartExam(c, selected);
}
function doStartExam(c, selected){
  c = c || curCourse();
  const ex = ensureExamState();
  const custom = customExamBP(c);
  if (custom){
    const fit = examBlueprintFit(c, custom);
    if (!fit.ok){
      notify('「' + (TYPE_LABEL[fit.type] || fit.type) + '」只有 ' + fit.have + ' 题，需要 ' + fit.need + ' 题；请恢复方向屏蔽或调整自定义卷型', 'warn', { duration: 3600 });
      return;
    }
  }
  const cfg = {
    count: ex.count, minutes: ex.minutes, type: ex.type,
    blueprint: custom || undefined, selected: selected || undefined,
    revealMode: examRevealMode(c)
  };
  const built = buildExam(cfg, c);
  if (!built.list.length){ notify('当前范围暂时没有可组卷的题目；请检查方向屏蔽或题库', 'warn'); return; }
  (built.warnings || []).forEach(w => notify(w, 'warn', { duration: 2600 }));
  const now = Date.now();
  sess = {
    mode: 'exam', course: c.id, list: built.list, keys: built.list.map(q => q.key), listName: '模拟考', listId: null,
    i: 0, skipBefore: 0, answers: {}, correct: {}, picked: {}, drafts: {}, fillDrafts: {}, pointSel: {}, pointNo: {}, submitted: {}, pointCur: {}, pointExpanded: {}, pointSnap: {}, ansSec: {},
    pending: [], pts: built.pts || {}, secOf: built.secOf || {}, sections: built.sections || [],
    limit: Math.max(1, Number(ex.minutes) || (c.exam && c.exam.minutes) || 120) * 60,
    t0all: now, startedAt: now, t0: now,
    revealMode: cfg.revealMode, phase: null,
    examCfg: { count: ex.count, minutes: ex.minutes, type: ex.type, blueprint: custom || null, selected: selected || null, revealMode: cfg.revealMode },
    quickSec: 0, opt: null, completed: false, ended: false
  };
  state.focus = false; state.reveal = false; state.flashFlip = false; opt = null;
  clearExamSession();
  saveExamSession();
  view = 'run';
  render();
  startExamTimer();
  try{ window.scrollTo(0, 0); }catch(e){}
}
function startExamTimer(){
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!sess || sess.mode !== 'exam'){ stopExamTimer(); return; }
    const left = (sess.t0all || sess.startedAt) + (sess.limit || 0) * 1000 - Date.now();
    updateExamTimerUi(left / 1000);
    if (left <= 0){ stopExamTimer(); finishExam(true); }
  }, 1000);
  updateExamTimerUi();
}
function stopExamTimer(){ clearInterval(timerId); timerId = null; }
function updateExamTimerUi(leftArg){
  if (!sess || sess.mode !== 'exam'){ return; }
  let left = leftArg;
  if (left == null) left = (sess.t0all || sess.startedAt) / 1000 + (sess.limit || 0) - Date.now() / 1000;
  left = Math.max(0, left);
  const rt = $('#runTimer');
  if (rt){ rt.hidden = false; rt.textContent = fmtClock(left); rt.classList.toggle('warn', left < 300); rt.classList.toggle('danger', left < 60); }
  const il = $('#examtimer-inline');
  if (il){ il.textContent = fmtClock(left); il.classList.toggle('warn', left < 300); il.classList.toggle('danger', left < 60); }
}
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
function stopPendingTimer(){ clearInterval(pendingTimer); pendingTimer = null; }
function afterRender(){
  if (typeof wsAfterRender === 'function') wsAfterRender();
  if (view === 'exam') startPendingTimer(); else stopPendingTimer();
  if (view === 'run' && sess && sess.mode === 'exam' && sess.phase !== 'grading') updateExamTimerUi();
}
function resumeExam(){
  const d = readExamSession();
  if (!d){ notify('没有可继续的模拟考', 'info'); return; }
  const s = restoreExamSession(d);
  if (!s){ clearExamSession(); notify('这场模考已无法恢复（题目可能已变动）', 'warn'); render(); return; }
  S.course = d.course;
  save(true);
  sess = s; view = 'run'; state.focus = false; state.reveal = false; opt = null;
  if (s.phase === 'grading'){ state.gradeIndex = 0; }
  render();
  if (s.phase !== 'grading'){
    if (examSessionRemaining(d) <= 0){ finishExam(true); return; }
    startExamTimer();
  }
  try{ window.scrollTo(0, 0); }catch(e){}
}
function abandonExam(){
  confirmDialog({
    title: '放弃这场模拟考？',
    body: '放弃后本场进度不可恢复；已提交的日志与统计保留。',
    okLabel: '放弃这场',
    danger: true,
    onOk: () => {
      stopExamTimer(); clearExamSession(); sess = null; state.phase = null;
      closeModal(true); view = 'exam'; render();
      notify('已放弃未完成的模考', 'info', { duration: 1800 });
    }
  });
}

/* ---------------------------------------------------------------
   5. 交卷 / 自评 / 报告
   --------------------------------------------------------------- */
function captureExamDrafts(){
  if (!sess || sess.mode !== 'exam') return;
  const q = activeQ();
  if (!q) return;
  const ta = $('.essayin');
  if (ta){ sess.drafts = sess.drafts || {}; sess.drafts[q.key] = ta.value; }
  const fills = $$('.fillin');
  if (fills.length){ sess.fillDrafts = sess.fillDrafts || {}; sess.fillDrafts[q.key] = fills.map(el => el.value); }
}
function hasPendingSelf(s){
  return (s.list || []).some(q => (q.type === 'calc' || q.type === 'short') && (!s.answers[q.key] || s.answers[q.key].self == null));
}
function requestFinishExam(){
  if (!sess || sess.mode !== 'exam') return;
  if (sess.phase === 'grading') return;
  const answered = sess.list.filter(q => sess.answers[q.key] != null).length;
  confirmDialog({
    title: '确定交卷？',
    sub: `已答 ${answered} / ${sess.list.length} 题 · 剩余 ${fmtClock(Math.max(0, (sess.t0all || Date.now()) + (sess.limit || 0) * 1000 - Date.now()) / 1000)}`,
    body: `未作答按 0 分计。${sess.revealMode === 'after' ? (hasPendingSelf(sess) ? '交卷后先完成主观题自评，再生成报告。' : '交卷后统一评分并生成报告。') : '交卷后立即评分并生成报告。'}`,
    okLabel: '交卷并评分',
    cancelLabel: '继续作答',
    onOk: () => { closeModal(true); finishExam(true); }
  });
}
function finishExam(auto){
  if (!sess || sess.mode !== 'exam') return;
  if (!auto){ requestFinishExam(); return; }
  stopTimers();
  closeModal(true);
  captureExamDrafts();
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
    paintRun();
    try{ window.scrollTo(0, 0); }catch(e){}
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
    const inst = s.instances && s.instances[q.key];
    const iq = inst ? Object.assign({}, q, inst) : q;
    const resp = s.answers[q.key] != null ? s.answers[q.key] : [];
    const pts = (s.pts && s.pts[q.key]) || 1;
    const got = scoreOf(iq, resp, pts);
    raw += got;
    const ok = isCorrect(iq, resp);
    if (ok) correctN++;
    const isSelf = (iq.type === 'calc' || iq.type === 'short');
    const dl = s.disp && s.disp[q.key];
    let pickedDisp = (!isSelf && Array.isArray(resp) && dl) ? resp.map(L => { const i = LET.indexOf(L); return i >= 0 && dl[i] ? dl[i] : L; }) : (isSelf ? [] : resp);
    if (iq.type === 'judge' && Array.isArray(pickedDisp)) pickedDisp = pickedDisp.map(v => v === 'T' ? '正确' : v === 'F' ? '错误' : v);
    const ansDisp = (dl && iq.type !== 'fill') ? answerLabel(iq, { letterOf: dl }) : answerTextOf(iq);
    rows.push({ id: q.key, picked: resp, dPicked: pickedDisp, dAns: ansDisp, ok, score: got, full: pts, type: iq.type, text: (resp && resp.text) || '', sec: (s.secOf && s.secOf[q.key]) || 'all', instance: inst || null });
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
  const sec = Math.round((Date.now() - (s.t0all || s.startedAt || Date.now())) / 1000);
  const c = COURSE_MAP[s.course] || curCourse();
  const rep = {
    at: Date.now(), course: s.course, count: s.list.length, score: realScore, raw: +raw.toFixed(2), full,
    sections: secResults,
    blueprint: (s.examCfg && s.examCfg.blueprint) || null,
    correct: correctN, sec, rows,
    byDir: (c.dirs || []).filter(d => !d.pseudo).map(d => {
      const rs = rows.filter(r => { const q = BY_KEY[r.id]; return q && q.dir === d.k; });
      const got = rs.reduce((a, r) => a + r.score, 0), tot = rs.reduce((a, r) => a + r.full, 0);
      return { k: d.k, got: +got.toFixed(2), tot, n: rs.length, acc: rs.length ? rs.filter(r => r.ok).length / rs.length : 0 };
    }).filter(b => b.n)
  };
  recordBulk(s.pending || [], 'exam', true);
  const hasDyn = rows.some(r => r.instance);
  if (hasDyn){
    rep.dynamic = true;
    S.examDynamic = Array.isArray(S.examDynamic) ? S.examDynamic : [];
    S.examDynamic.unshift(rep);
    if (S.examDynamic.length > EXAM_REPORT_MAX) S.examDynamic.length = EXAM_REPORT_MAX;
  } else {
    S.exam.unshift(rep);
    if (S.exam.length > EXAM_REPORT_MAX) S.exam.length = EXAM_REPORT_MAX;
  }
  save(true);
  state.examReport = rep;
  state.summary = null;
  view = 'examreport';
  render();
  try{ window.scrollTo(0, 0); }catch(e){}
}

function examGradeHtml(){
  const s = sess;
  if (!s) return '';
  const list = s.list.filter(q => q.type === 'calc' || q.type === 'short');
  const i = clamp(Number(state.gradeIndex) || 0, 0, list.length);
  if (i >= list.length){ return ''; }
  const q = list[i];
  const resp = s.answers[q.key] || { text: (s.drafts && s.drafts[q.key]) || '' };
  const plist = pointList(q);
  const psel = (s.pointSel && s.pointSel[q.key]) || [];
  const cov = pointCoverage(q, psel);
  return `<div class="run-shell grade-shell" data-run-mode="exam">
    <div class="qhead"><span class="idx">自评 ${i + 1}<small> / ${list.length}</small></span><span class="chip">交卷后自评</span><span class="chip">${esc(courseOf(q).short)}</span><span class="chip">${esc(dirLabel(q))}</span><span class="grow"></span><span class="tiny">完成全部自评后生成最终报告</span></div>
    <div class="qcard">
      ${q.material ? materialBox(q) : ''}
      ${questionStemBox(q)}
      <div class="answerbox yourans"><div class="tiny" style="margin-bottom:6px">你的作答</div><div class="body" style="white-space:pre-wrap">${resp.text ? rich(resp.text) : '<span class="muted">（未填写）</span>'}</div></div>
      <div class="answerbox"><div class="tiny" style="margin-bottom:6px">参考答案</div><div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div></div>
      ${plist.length ? `<div class="pointsbox"><div class="tiny" style="margin-bottom:6px">勾选你答到的要点</div>
        ${plist.map((p, j) => `<label class="point"><input type="checkbox" name="gradepoint" value="${j}" ${psel.indexOf(j) >= 0 ? 'checked' : ''}> <span>${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span></label>`).join('')}
        <div class="row-between" style="margin-top:8px"><span class="muted">覆盖 <b id="gradecov">${Math.round(cov * 100)}%</b></span><span id="gradestars">${pointStars(cov)}</span></div>
        <div class="tiny" style="margin-top:6px">覆盖率达到 60% 记为答对；模考按覆盖比例计分。</div>
      </div>` : ''}
      <div class="ansbar">
        ${plist.length ? `<button type="button" class="btn primary grow" data-act="gradeself">${icon('check')} 保存自评</button>` : `<button type="button" class="btn ok grow" data-act="gradeself" data-gradeok="1">我答对了</button><button type="button" class="btn danger grow" data-act="gradeself" data-gradeok="0">没答对</button>`}
      </div>
    </div>
  </div>`;
}
function gradeSelf(dataGradeOk){
  const s = sess;
  if (!s || s.mode !== 'exam' || s.phase !== 'grading') return;
  const list = s.list.filter(q => q.type === 'calc' || q.type === 'short');
  const q = list[state.gradeIndex || 0];
  if (!q) return;
  const sel = $$('input[name="gradepoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
  const plist = pointList(q);
  const cov = plist.length ? pointCoverage(q, sel) : (dataGradeOk === '1' ? 1 : 0);
  const self = plist.length ? cov >= 0.6 : dataGradeOk === '1';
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
  if (state.gradeIndex < list.length){ render(); try{ window.scrollTo(0, 0); }catch(e){} }
  else { sess = null; clearExamSession(); finalizeExam(s); }
}

/* ---------------------------------------------------------------
   6. 模考报告页
   --------------------------------------------------------------- */
function tplExamReport(){
  const rep = state.examReport || allExamReports()[0];
  if (!rep){
    return `<header class="page-head"><div class="page-head-main"><h1 class="page-title">还没有模考报告</h1><p class="page-sub">完成一次模拟考后，会在这里生成报告。</p></div></header>
      ${emptyState({ icon: 'award', title: '完成模考后查看报告', desc: '报告包含分数、各方向表现与错题回顾。', actions: `<button type="button" class="btn primary" data-go="exam">${icon('exam')} 去模考</button>` })}`;
  }
  const c = COURSE_MAP[rep.course] || curCourse();
  const pct = rep.full ? rep.score / rep.full : 0;
  const grade = pct >= .9 ? '优秀' : pct >= .75 ? '良好' : pct >= .6 ? '及格' : '需要加强';
  const gcls = pct >= .9 ? 'ok' : pct >= .75 ? 'brand' : pct >= .6 ? 'warn' : 'bad';
  const wrongs = (rep.rows || []).filter(r => !r.ok);
  return `<div class="exam-report" data-view-root="examreport">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="exam">${icon('chevron-left', 'sm')} 返回模考</button></div>
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">${fmtDateTime(rep.at)} 的模拟考</h1>
        <p class="page-sub">${rep.count} 题 · 满分 ${fmtScore(rep.full)} 分 · 用时 ${fmtClock(rep.sec)}${rep.blueprint ? ' · 自定义卷型' : ''}</p>
      </div>
      <div class="page-actions"><button type="button" class="btn primary" data-act="exam-again">${icon('refresh')} 再考一次</button><button type="button" class="btn secondary" data-go="exam">${icon('exam')} 返回模考</button></div>
    </header>
    <div class="score-hero ${gcls}">
      <div class="score-value">${fmtScore(rep.score)}<small> / ${fmtScore(rep.full)}</small></div>
      <div class="score-grade">${grade} · ${Math.round(pct * 100)}%</div>
      <div class="score-stats">
        <div><b>${rep.correct} / ${rep.count}</b><span>完全答对</span></div>
        <div><b>${fmtClock(rep.sec)}</b><span>总用时</span></div>
        <div><b>${wrongs.length}</b><span>错题数</span></div>
        <div><b>${rep.count ? Math.round(rep.correct / rep.count * 100) : 0}%</b><span>整卷正确率</span></div>
      </div>
    </div>
    ${(rep.sections && rep.sections.length) ? `<section class="report-section"><div class="section-head"><div><div class="section-title">各部分得分</div></div></div>
      <div class="card">${rep.sections.map(x => `<div class="dir-bar"><span class="dir-bar-name">${esc(x.name || '全卷')} <small>${x.n} 题</small></span><span class="dir-bar-track"><i class="dir-bar-fill" style="width:${x.full ? Math.max(0, Math.min(100, x.got / x.full * 100)).toFixed(1) : 0}%;background:${x.full && x.got / x.full >= .75 ? 'var(--ok)' : x.full && x.got / x.full >= .5 ? 'var(--warn)' : 'var(--bad)'}"></i></span><span class="dir-bar-val">${fmtScore(x.got)} / ${x.full}</span></div>`).join('')}</div>
    </section>` : ''}
    ${(rep.byDir && rep.byDir.length) ? `<section class="report-section"><div class="section-head"><div><div class="section-title">各方向表现</div></div></div>
      <div class="card">${rep.byDir.slice().sort((a, b) => (a.tot ? a.got / a.tot : 0) - (b.tot ? b.got / b.tot : 0)).map(b => {
        const d = DIRMAP[rep.course + ':' + b.k] || DIR_OTHER;
        const p = b.tot ? b.got / b.tot : 0;
        return `<div class="dir-bar"><span class="dir-bar-name">${esc(d.short || d.name)} <small>${b.n} 题</small></span><span class="dir-bar-track"><i class="dir-bar-fill" style="width:${Math.max(0, Math.min(100, p * 100)).toFixed(1)}%;background:${p >= .75 ? 'var(--ok)' : p >= .5 ? 'var(--warn)' : 'var(--bad)'}"></i></span><span class="dir-bar-val">${fmtScore(b.got)} / ${b.tot}</span></div>`;
      }).join('')}</div>
    </section>` : ''}
    ${rep.blueprint ? `<section class="report-section"><div class="section-head"><div><div class="section-title">本次卷型</div></div></div><div class="card">${rep.blueprint.map(b => `<div class="bp-row"><span class="bp-label">${esc(b.sectionName || TYPE_LABEL[b.type] || b.type)}</span><span class="bp-value">${b.n} 题 × ${b.pts} 分${b.cap != null ? ' · 上限 ' + b.cap : ''}</span></div>`).join('')}</div></section>` : ''}
    <section class="report-section">
      <div class="section-head"><div><div class="section-title">错题回顾 <span class="count-pill">${wrongs.length}</span></div></div>${wrongs.length ? `<button type="button" class="btn sm secondary" data-act="report-wrong-list">${icon('flag', 'sm')} 用错题建列表</button>` : ''}</div>
      ${wrongs.length ? `<div class="list">${wrongs.map(r => {
        const base = BY_KEY[r.id]; if (!base) return '';
        const q = r.instance ? Object.assign({}, base, r.instance) : base;
        return `<button type="button" class="li" data-act="open-question" data-key="${esc(r.id)}">
          <span class="li-no bad">${fmtScore(r.score)}</span>
          <span class="grow"><b>${rich(q.stem || q.id)}</b><span class="tiny">你的答案：${q.type === 'fill' ? esc((r.picked || []).join(' / ')) || '未答' : (q.type === 'calc' || q.type === 'short') ? esc(String(r.text || '').slice(0, 100)) || '未填写' : esc((r.dPicked || r.picked || []).join('')) || '未答'} · 正确答案：${rich(r.dAns || answerTextOf(q))} · ${esc(dirLabel(q))}</span></span>
          <span class="badge neutral">看解析</span></button>`;
      }).join('')}</div>` : `<div class="banner success"><span class="banner-icon">${icon('award')}</span><div class="banner-body"><div class="banner-title">全卷无错</div><div class="banner-text">可再考一场检验稳定性。</div></div></div>`}
    </section>
    <div class="btn-row" style="margin-top:16px">
      <button type="button" class="btn primary grow" data-act="exam-again">${icon('refresh')} 再考一次</button>
      <button type="button" class="btn secondary grow" data-go="exam">${icon('exam')} 返回模考</button>
      <button type="button" class="btn ghost grow" data-go="history">${icon('chart')} 查看答题日志</button>
    </div>
  </div>`;
}
function examAgain(){
  const rep = state.examReport || allExamReports()[0];
  if (rep && COURSE_MAP[rep.course] && rep.course !== S.course){ S.course = rep.course; }
  state.examReport = null;
  startExamNow(curCourse());
}
function reportWrongList(){
  const rep = state.examReport || allExamReports()[0];
  if (!rep) return;
  const keys = (rep.rows || []).filter(r => !r.ok).map(r => r.id).filter(validKey);
  if (!keys.length){ notify('这场模考没有错题', 'info'); return; }
  const list = createListFromKeys(keys, '模考错题 · ' + fmtDate(), { source: 'wrong', switchTo: true, mode: 'seq' });
  if (!list) return;
  state.mode = 'seq'; save(true);
  go('practice', { listId: list.id, mode: 'seq', flash: '已用本场模考的 ' + keys.length + ' 道错题创建列表「' + list.name + '」。' });
}
function examWrongList(){
  const c = curCourse();
  const keys = wrongKeys(c.id);
  if (!keys.length){ notify('当前课程错题本为空', 'info'); return; }
  openBuilder({ mode: 'new', source: 'wrong' });
}
function openExamReport(idx){
  const rep = allExamReports()[idx];
  if (!rep){ notify('模考记录不存在', 'warn'); return; }
  state.examReport = rep;
  go('examreport');
}
