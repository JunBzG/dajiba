/* ==================================================================
   55-run.js — 运行态（5 种刷法 + 模考答题）、作答、答题卡、题目详情
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   0. 运行状态 / 启动计时器
   --------------------------------------------------------------- */
let view = 'practice';
let sess = null;
let opt = null;
let timerId = null;
let tick = null;
let pendingTimer = null;
let state = {
  mode: 'seq',
  overviewOpen: false,
  homeMenuOpen: false,
  flash: null,
  modal: null,
  confirmAction: null,
  snackAction: null,
  focus: false,
  focusFor: null,
  editor: { listId: null, page: 1, pageSize: 40, query: '', type: '', dir: '', status: '', sort: 'list', selected: {}, modeFilter: '' },
  builder: null,
  lists: { filter: 'all', sort: 'recent', manage: false, selected: {} },
  search: { query: '', scope: 'course', type: '', tags: [], tagMode: 'any', page: 1, picked: {}, forceHidden: false, submitted: false },
  history: { query: '', date: '', course: '', result: '', page: 1 },
  import: { state: 'idle', text: '', fileName: '', source: '', error: '', warnings: [], incoming: null, meta: null, mode: 'merge', preview: null, busy: false },
  exam: { minutes: 0, count: 0, type: 'mix' },
  examReport: null,
  summary: null,
  gradeIndex: 0,
  reveal: false,
  flashFlip: false,
  qLeft: null,
  quickTimerKey: null,
  combo: 0,
  comboBest: 0,
  mathInput: null,
  detailKey: null,
  library: { busy: '', collectionBusy: '', error: '', registrySource: '内置（离线可用）' },
  update: { status: 'idle', latest: null, error: '', checkedAt: 0 }
};
function stopTimers(){
  clearInterval(timerId); clearInterval(tick);
  timerId = null; tick = null; state.quickTimerKey = null;
}
function stopQuickTimer(){
  clearInterval(tick); tick = null; state.quickTimerKey = null;
}

/* ---------------------------------------------------------------
   1. 路由渲染（所有主视图）
   --------------------------------------------------------------- */
function render(){
  if (!S || !S.set) return;
  if (typeof closeSelectMenu === 'function') closeSelectMenu();
  if (!Array.isArray(S.lists) || !S.lists.length) ensureDefaultLists();
  chrome();
  const app = $('#app');
  if (!app) return;
  const viewRoot = app;
  app.dataset.view = view;
  if (view === 'run'){ paintRun(); return; }
  let html = '';
  // 全部课程可卸载：允许删空；没有已安装课程时，课程相关页统一显示空状态与安装/恢复入口
  const noCourse = !COURSES.length;
  if (noCourse && ['practice', 'lists', 'editor', 'builder', 'exam', 'examreport', 'search', 'summary', 'run'].includes(view)){
    if (view === 'run'){ persistRunBeforeLeave(); }
    html = bannerHtml() + tplNoCourse();
  }
  else if (view === 'practice') html = bannerHtml() + tplPractice();
  else if (view === 'lists') html = bannerHtml() + tplLists();
  else if (view === 'editor') html = bannerHtml() + tplEditor();
  else if (view === 'builder') html = bannerHtml() + tplBuilder();
  else if (view === 'exam') html = bannerHtml() + tplExam();
  else if (view === 'examreport') html = tplExamReport();
  else if (view === 'me') html = bannerHtml() + tplMe();
  else if (view === 'data') html = tplDataManage();
  else if (view === 'settings') html = tplSettings();
  else if (view === 'tools') html = tplTools();
  else if (view === 'about') html = tplAbout();
  else if (view === 'history') html = tplHistory();
  else if (view === 'search') html = bannerHtml() + tplSearchWorkspace();
  else if (view === 'welcome') html = tplWelcome();
  else if (view === 'bankdoc') html = tplBankDoc();
  else if (view === 'library') html = bannerHtml() + tplLibrary();
  else if (view === 'updates') html = bannerHtml() + tplUpdates();
  else if (view === 'summary') html = bannerHtml() + tplSummary();
  else html = bannerHtml() + tplPractice();
  viewRoot.innerHTML = html;
  if (typeof enhanceSelects === 'function') enhanceSelects(viewRoot);
  if (!STORAGE_OK) viewRoot.insertAdjacentHTML('afterbegin', `<div class="banner warn"><span class="banner-icon">${icon('alert')}</span><div class="banner-body"><div class="banner-text"><b>当前环境禁止本地存储</b>：进度只在本次打开期间保留。建议用系统浏览器打开本文件，或使用网页版。</div></div></div>`);
  if (typeof afterRender === 'function') afterRender();
  if (typeof resetFloatingBars === 'function') resetFloatingBars();
  if (view === 'practice' && typeof afterHomePaint === 'function') requestAnimationFrame(afterHomePaint);
}

/* ---------------------------------------------------------------
   2. 导航锁与共用辅助
   --------------------------------------------------------------- */
function activeQ(){
  const base = sess && sess.list && sess.list[sess.i] ? sess.list[sess.i] : null;
  if (!base) return null;
  const qv = dynamicView(base);
  sess.instances = sess.instances || {};
  if (isDynamicQuestion(qv)){
    let inst = sess.instances[base.key];
    if (!inst){ inst = makeDynamicInstance(qv); if (inst) sess.instances[base.key] = inst; }
    if (!inst) return qv;
    return Object.assign({}, qv, inst, { _instance: inst });
  }
  if (isDynamicFill(qv)){
    const forceAll = sess.mode === 'remember' || sess.mode === 'overview';
    let inst = sess.instances[base.key];
    if (!inst || (forceAll && (!inst.blankMeta || inst.blankMeta.length !== qv.blankPool.length))){
      inst = makeDynamicFillInstance(qv, forceAll);
      if (inst) sess.instances[base.key] = inst;
    }
    if (!inst) return qv;
    return Object.assign({}, qv, inst, { _instance: inst });
  }
  return qv;
}
function examFeedbackOn(){ return !sess || sess.mode !== 'exam' || sess.revealMode !== 'after'; }
function isAfterExamEditable(){ return !!(sess && sess.mode === 'exam' && sess.revealMode === 'after' && sess.phase !== 'grading'); }
function freeNavMode(mode){ return mode === 'exam' || mode === 'remember' || mode === 'overview'; }
function firstUnansweredIndex(){
  if (!sess || !sess.list || !sess.list.length) return 0;
  const from = clamp(sess.skipBefore || 0, 0, sess.list.length);
  for (let i = from; i < sess.list.length; i++){
    if (sess.answers[sess.list[i].key] == null) return i;
  }
  return sess.list.length;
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
function captureDraft(){
  if (!sess || !sess.list || !sess.list.length) return;
  if (sess.i >= sess.list.length) return;
  if (sess.mode === 'exam'){ if (typeof captureExamDrafts === 'function') captureExamDrafts(); return; }
  const q = sess.list[sess.i];
  const ta = document.querySelector('.essayin');
  if (ta){ sess.drafts = sess.drafts || {}; sess.drafts[q.key] = ta.value; }
  const fills = $$('.fillin');
  if (fills.length){ sess.fillDrafts = sess.fillDrafts || {}; sess.fillDrafts[q.key] = fills.map(el => el.value); }
}
function persistCurrentSession(){
  if (!sess) return;
  if (sess.mode === 'exam'){ if (typeof saveExamSession === 'function') saveExamSession(); return; }
  if (!sess.list) return;
  captureDraft();
  sess.keys = sess.list.map(q => q.key);
  const data = {
    mode: sess.mode, scopeKey: sess.scopeKey || scopeKeyOf(currentScope()),
    keys: sess.keys.slice(), i: sess.i, skipBefore: 0,
    answers: sess.answers || {}, correct: sess.correct || {}, picked: sess.picked || {}, drafts: sess.drafts || {}, fillDrafts: sess.fillDrafts || {},
    pointSel: sess.pointSel || {}, pointNo: sess.pointNo || {}, ansSec: sess.ansSec || {}, disp: sess.disp || {}, seen: sess.seen || {},
    submitted: sess.submitted || {}, pointCur: sess.pointCur || {}, pointExpanded: sess.pointExpanded || {}, pointSnap: sess.pointSnap || {},
    startedAt: sess.startedAt || Date.now(), updatedAt: Date.now(),
    completed: !!sess.completed, ended: !!sess.ended, endedAt: sess.endedAt || 0,
    combo: state.combo || 0, comboBest: state.comboBest || 0,
    opt: sess.opt, roundSize: sess.roundSize, instances: sess.instances || {}
  };
  setRound(sess.mode, data, { noSave: true });
  save();
}
function savePracticeSession(){ persistCurrentSession(); }

/* ---------------------------------------------------------------
   3. 开始 / 恢复 / 导航
   --------------------------------------------------------------- */
/** 进入当前模式的已有轮次（首页开始/继续、小结继续、导入恢复均走这里） */
function enterRound(mode){
  const m = (mode && MODE_KEYS.indexOf(mode) >= 0) ? mode : currentMode();
  const rd = getRound(m);
  if (!rd) return false;
  const listQ = (rd.keys || []).map(k => BY_KEY[k]).filter(Boolean);
  if (!listQ.length){ notify('本轮题目已不在当前题库', 'warn'); return false; }
  const keys = listQ.map(q => q.key);
  let i = clamp(Number(rd.i) || 0, 0, keys.length);
  // 顺序/乱序/极速：若停在已作答处，回到下一道未作答
  if (['seq', 'rand', 'quick'].indexOf(m) >= 0 && i < keys.length && rd.answers && rd.answers[keys[i]] != null){
    while (i < keys.length && rd.answers[keys[i]] != null) i++;
  }
  if (i >= keys.length || roundStats(rd).completed){
    sess = null; opt = null; state.focus = false;
    state.summary = { mode: m };
    view = 'summary'; render();
    return true;
  }
  sess = {
    mode: m, scopeKey: rd.scopeKey || scopeKeyOf(currentScope()),
    listId: (currentScope().kind === 'list' ? currentScope().id : null),
    listName: scopeLabel(currentScope()), list: listQ, keys,
    i, skipBefore: 0,
    answers: rd.answers || {}, correct: rd.correct || {}, picked: rd.picked || {},
    drafts: rd.drafts || {}, fillDrafts: rd.fillDrafts || {}, pointSel: rd.pointSel || {}, pointNo: rd.pointNo || {}, ansSec: rd.ansSec || {}, disp: rd.disp || {}, seen: rd.seen || {},
    submitted: rd.submitted || {}, pointCur: rd.pointCur || {}, pointExpanded: rd.pointExpanded || {}, pointSnap: rd.pointSnap || {},
    startedAt: rd.startedAt || Date.now(), t0: Date.now(),
    completed: false, ended: false, endedAt: 0,
    opt: rd.opt, roundSize: rd.roundSize, instances: rd.instances || {},
    quickSec: m === 'quick' ? (Number((rd.opt || {}).sec) || 15) : 0,
    combo: rd.combo || 0, comboBest: rd.comboBest || 0
  };
  if (m === 'overview'){
    sess.seen = sess.seen || {};
    const q = listQ[i];
    if (q) sess.seen[q.key] = true;
  }
  state.mode = m;
  state.combo = sess.combo; state.comboBest = sess.comboBest;
  state.reveal = false; state.flashFlip = false; state.focus = false; state.flash = null;
  state.homeMenuOpen = false;
  opt = null;
  state.qLeft = m === 'quick' ? sess.quickSec : null;
  state.quickTimerKey = null;
  if (m === 'overview') persistCurrentSession();
  view = 'run';
  render();
  try{ window.scrollTo(0, 0); }catch(e){}
  return true;
}
/* 旧接口兼容：轮次已存于 S.rounds，按模式进入 */
function loadSessionIntoRun(session, list, mode){
  return enterRound(mode || (session && session.mode) || currentMode());
}
function firstUnansweredInList(list, opt, mode){ return null; }

/* ---------------------------------------------------------------
   4. 运行页 HTML
   --------------------------------------------------------------- */
function qheadHtml(q, extra){
  const c = courseOf(q);
  const d = dirOf(q);
  const st = progressOf(q.key) || {};
  const inWrong = !!st.wrongBook;
  return `<div class="qhead">
    <span class="idx">${sess.i + 1}<small> / ${sess.list.length}</small></span>
    ${typeBadgeFor(q)}
    ${sess.mode !== 'exam' && q.course !== S.course ? `<span class="chip">${esc(c.short)}</span>` : ''}
    <span class="chip">${esc(d.short || d.name)}</span>
    ${q.topic ? `<span class="chip subtle">${esc(q.topic)}</span>` : ''}
    ${q.source && q.source.type === 'exam' ? '<span class="chip warn">真题</span>' : ''}
    ${inWrong ? `<span class="chip bad" title="答错会进入错题本；连续答对 3 次移出"><span class="dot"></span>错题本 ${Math.min(3, (st.streak || 0))}/3</span>` : ''}
    ${sess.opt && sess.opt.onlyUnseen ? '<span class="chip">只刷未刷</span>' : ''}
    ${sess.opt && sess.opt.weakFirst && sess.mode === 'seq' ? '<span class="chip">薄弱优先</span>' : ''}
    ${sess.mode === 'exam' ? `<span class="timer" id="examtimer-inline">${fmtClock(sess.limit - (Date.now() - (sess.t0all || sess.startedAt)) / 1000)}</span>` : ''}
    ${sess.mode === 'quick' ? `<span class="timer" id="qtimer">${state.qLeft != null ? state.qLeft : (sess.quickSec || 15)}</span>` : ''}
    <span class="grow"></span>
    ${S.fav[q.key] ? '<span class="chip purple">★ 已收藏</span>' : ''}
    ${extra || ''}
  </div>`;
}
function footerNote(){
  const st = roundStats(sess);
  const label = sess.mode === 'overview' ? '已看' : sess.mode === 'remember' ? '已评' : '已答';
  return `<div class="run-foot">
    <span>${label} ${st.processed} / ${sess.list.length}${sess.mode === 'quick' ? ' · 连击 ' + (state.combo || 0) : ''}${sess.mode === 'remember' ? ' · 闪记' : sess.mode === 'overview' ? ' · 速览不记分' : ''}</span>
  </div>`;
}
/** 取当前主观题的提交/自评状态 */
function subjectiveState(q){
  const answered = sess.answers[q.key] != null;
  const submitted = !!(sess.submitted && sess.submitted[q.key]);
  return { answered, submitted: submitted || answered };
}
/** 答题操作坞：一行三槽（上一题 / 主操作或收藏 / 下一题）；收藏在主操作完成后替换中槽 */
function runDockHtml(){
  if (!sess || sess.phase === 'grading' || !activeQ()) return '';
  const q = activeQ(), mode = sess.mode, isExam = mode === 'exam';
  const afterExam = isAfterExamEditable();
  const last = sess.i >= sess.list.length - 1;
  const prevDisabled = mode === 'quick' || sess.i <= 0;
  const answered = sess.answers[q.key] != null;
  const picked = (sess.picked && sess.picked[q.key]) || [];
  const favBtn = () => `<button type="button" class="btn secondary dock-fav ${S.fav[q.key] ? 'on' : ''}" data-act="togglefav" aria-label="${S.fav[q.key] ? '取消收藏' : '收藏'}">${S.fav[q.key] ? icon('star-fill', 'sm') : icon('star', 'sm')}<span>${S.fav[q.key] ? '已收藏' : '收藏'}</span></button>`;
  let center = '', nextEnabled = false, nextPrimary = false;
  if (mode === 'overview'){
    center = favBtn(); nextEnabled = true; nextPrimary = true;
  } else if (isExam && afterExam){
    center = favBtn(); nextEnabled = true; nextPrimary = true;
  } else if (isExam){
    // 模考保留自由跳题：下一题始终可点
    nextEnabled = true; nextPrimary = true;
    if (q.type === 'calc' || q.type === 'short'){
      const sub = subjectiveState(q);
      if (sub.answered) center = favBtn();
      else if (!sub.submitted) center = `<button type="button" class="btn primary dock-main" data-act="submit-essay">提交</button>`;
      else if (pointList(q).length) center = `<button type="button" class="btn primary dock-main" data-act="selfpoints">提交自评</button>`;
      else center = `<span class="dock-group"><button type="button" class="btn ok" data-act="self" data-self="1">答对了</button><button type="button" class="btn danger" data-act="self" data-self="0">没答对</button></span>`;
    } else if (q.type === 'multi' || q.type === 'fill'){
      if (answered) center = favBtn();
      else if (q.type === 'multi') center = `<button type="button" class="btn primary dock-main" data-act="submit" ${picked.length ? '' : 'disabled'}>提交答案</button>`;
      else center = '<button type="button" class="btn primary dock-main" data-act="submitfill">提交答案</button>';
    } else center = favBtn();
  } else if (mode === 'remember'){
    const revealed = state.reveal || answered;
    if (answered){ center = favBtn(); nextEnabled = true; nextPrimary = true; }
    else if (!revealed){
      center = '<button type="button" class="btn primary dock-main" data-act="remember-reveal">显示答案</button>';
    } else {
      center = `<span class="dock-group"><button type="button" class="btn danger" data-act="remember-rate" data-rate="0">不会</button><button type="button" class="btn secondary" data-act="remember-rate" data-rate="1">模糊</button><button type="button" class="btn ok" data-act="remember-rate" data-rate="2">会了</button></span>`;
    }
  } else if (q.type === 'calc' || q.type === 'short'){
    const sub = subjectiveState(q);
    if (sub.answered){ center = favBtn(); nextEnabled = true; nextPrimary = true; }
    else if (!sub.submitted){
      center = '<button type="button" class="btn primary dock-main" data-act="submit-essay">提交</button>';
    } else if (pointList(q).length){
      center = '<button type="button" class="btn primary dock-main" data-act="selfpoints">提交自评</button>';
    } else {
      center = `<span class="dock-group"><button type="button" class="btn ok" data-act="self" data-self="1">答对了</button><button type="button" class="btn danger" data-act="self" data-self="0">没答对</button></span>`;
    }
  } else if (q.type === 'multi' || q.type === 'fill'){
    if (answered){ center = favBtn(); nextEnabled = true; nextPrimary = true; }
    else if (q.type === 'multi') center = `<button type="button" class="btn primary dock-main" data-act="submit" ${picked.length ? '' : 'disabled'}>提交答案</button>`;
    else center = '<button type="button" class="btn primary dock-main" data-act="submitfill">提交答案</button>';
  } else {
    // 单选/判断：点选项即主操作；下一题作答后高亮
    center = favBtn();
    nextEnabled = !!answered; nextPrimary = !!answered;
  }
  // 自评坞：要点卡并入固定底部坞（答题坞向上扩展），你的作答留在页面内容中滚动
  let rateHtml = '';
  if (!afterExam && (q.type === 'calc' || q.type === 'short')){
    const sub = subjectiveState(q);
    const plist = pointList(q);
    if (sub.submitted && !sub.answered && plist.length) rateHtml = selfRateCardHtml(q, plist, (sess.pointSel && sess.pointSel[q.key]) || []);
  }
  const prev = `<button type="button" class="btn secondary dock-prev" data-nav-run="-1" ${prevDisabled ? 'disabled' : ''} aria-label="上一题" title="上一题">${icon('chevron-left', 'sm')}</button>`;
  const nextLabel = last ? (isExam ? '交卷' : '完成本轮') : '下一题';
  const nextInner = last ? `${nextLabel} ${icon('chevron-right', 'sm')}` : icon('chevron-right', 'sm');
  const next = `<button type="button" class="btn ${nextEnabled && nextPrimary ? 'primary' : 'secondary'} dock-next ${last ? 'is-end' : ''}" data-nav-run="1" ${nextEnabled ? '' : 'disabled'} aria-label="${nextLabel}" title="${nextLabel}">${nextInner}</button>`;
  return `<div class="run-dock${rateHtml ? ' has-rate' : ''}" data-testid="run-dock" role="group" aria-label="答题操作">
    ${rateHtml ? `<div class="dock-rate">${rateHtml}</div>` : ''}
    <div class="dock-row">${prev}<span class="dock-center">${center}</span>${next}</div>
  </div>`;
}
function paintRunKeepScroll(){
  const y = (typeof window !== 'undefined' && window.scrollY) || 0;
  paintRun();
  try{ window.scrollTo(0, y); }catch(e){}
}
function syncRunDockMetrics(){
  const d = document.querySelector('.run-dock');
  if (d) document.documentElement.style.setProperty('--run-dock-h', Math.round(d.getBoundingClientRect().height) + 'px');
  else document.documentElement.style.removeProperty('--run-dock-h');
}
function flashAnswer(q){
  if (q.type === 'fill') return (q.blanks || []).map((b, i) => `<div style="margin-bottom:6px"><b>第 ${i + 1} 空：</b>${rich((b.accept || [])[0] || '')}</div>`).join('');
  if (q.type === 'calc' || q.type === 'short') return '<div class="body" style="white-space:pre-wrap">' + rich(remapLetters(q.answerText || '', opt)) + '</div>';
  if (q.type === 'judge') return '<div class="stem"><b>' + (q.answer[0] === 'T' ? '正确' : '错误') + '</b></div>';
  const rows = (q.answer || []).map(l => {
    const oi = LET.indexOf(l);
    const dl = (S.set.shuffleOpts && opt && opt.letterOf) ? opt.letterOf[oi] : l;
    return { dl, text: (q.options || [])[oi] };
  });
  if (S.set.shuffleOpts && opt && opt.letterOf) rows.sort((a, b) => LET.indexOf(a.dl) - LET.indexOf(b.dl));
  return rows.map(r => '<div style="margin-bottom:6px"><b>' + r.dl + '.</b> ' + rich(r.text) + '</div>').join('');
}

/* ---- 闪记 ---- */
/** 闪记：命题卡题只看命题卡，不再显示干扰选项；全部正确要点、why 折叠 */
function rememberCardHtml(q){
  const answered = sess.answers[q.key] != null;
  const revealed = state.reveal || answered;
  const resp = answered ? sess.answers[q.key] : null;
  const ratingText = answered ? (resp.rating === 0 ? '不会 · 1 天后再见' : resp.rating === 1 ? '模糊 · 3 天后再见' : '会了 · 7 天后再见') : '';
  const answeredCount = sess.list.filter(x => sess.answers[x.key] != null).length;
  return `<div class="run-shell" data-run-mode="remember">
    ${qheadHtml(q)}
    <div class="qcard qcard-flashcard">
      ${propositionCardHtml(q, { revealed, checkable: true, disabled: answered, showExplain: true })}
      ${propsCardNote(q, revealed)}
      ${answered ? `<div class="banner success compact" style="margin-top:10px"><span class="banner-icon">${icon('check-circle', 'sm')}</span><div class="banner-body"><div class="banner-text">已记录：${ratingText}</div></div></div>` : ''}
    </div>
    ${footerNote(answeredCount)}
  </div>`;
}
function propsCardNote(q, revealed){
  return `<div class="tiny flashcard-note">${icon('info', 'sm')} 卡片只包含本命题的正确要点；${revealed ? '勾选你回忆到的条目。' : '先回忆，再显示全部要点。'}</div>`;
}
function overviewCardHtml(q){
  return `<div class="run-shell" data-run-mode="overview">
    ${qheadHtml(q, '<span class="chip">速览 · 不记分</span>')}
    <div class="qcard qcard-flashcard">
      ${propositionCardHtml(q, { revealed: true, checkable: false, showExplain: true })}
      <div class="tiny flashcard-note">${icon('info', 'sm')} 速览直接显示全部正确要点；不含干扰项。</div>
    </div>
    ${footerNote()}
  </div>`;
}
function rememberHtml(){
  const q = activeQ(); if (!q) return '';
  if (isPropositionCardQ(q)) return rememberCardHtml(q);
  const answered = sess.answers[q.key] != null;
  const revealed = state.reveal || answered;
  const resp = answered ? sess.answers[q.key] : null;
  const plist = pointList(q);
  const psel = (sess.pointSel && sess.pointSel[q.key]) || [];
  const cov = pointCoverage(q, psel);
  const ratingText = answered ? (resp.rating === 0 ? '不会 · 1 天后再见' : resp.rating === 1 ? '模糊 · 3 天后再见' : '会了 · 7 天后再见') : '';
  const answeredCount = sess.list.filter(x => sess.answers[x.key] != null).length;
  return `<div class="run-shell" data-run-mode="remember">
    ${qheadHtml(q)}
    <div class="qcard">
      ${questionContext(q, revealed, !revealed)}
      ${!revealed && q.type === 'fill' ? '<div class="hint-line">不区分大小写与全半角；数字按数值判分。</div>' : ''}
      ${revealed ? `
        ${answerBody(q, false)}
        ${q.type === 'fill' ? fillFullSentenceHtml(q) : ''}
        ${q.explain ? `<div class="answerbox explain-box"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(remapLetters(q.explain, opt))}</div></div>` : ''}
        ${fullPointsHtml(q)}
        ${optionAnalysisHtml(q, opt)}
        ${plist.length ? `<div class="pointsbox"><div class="tiny" style="margin-bottom:6px">勾选你回忆到的要点</div>
          ${plist.map((p, i) => `<label class="point"><input type="checkbox" name="rememberpoint" value="${i}" ${psel.indexOf(i) >= 0 ? 'checked' : ''} ${answered ? 'disabled' : ''}> <span>${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span></label>`).join('')}
          <div class="tiny" style="margin-top:8px">覆盖 <b id="remembercov">${Math.round(cov * 100)}%</b> · <span id="rememberstars">${pointStars(cov)}</span></div>
        </div>` : ''}
        ${answered ? `<div class="banner success compact" style="margin-top:10px"><span class="banner-icon">${icon('check-circle', 'sm')}</span><div class="banner-body"><div class="banner-text">已记录：${ratingText}</div></div></div>` : ''}
      ` : ''}
    </div>
    ${footerNote(answeredCount)}
  </div>`;
}

/* ---- 速览 ---- */
function overviewHtml(){
  const q = activeQ(); if (!q) return '';
  if (isPropositionCardQ(q)) return overviewCardHtml(q);
  const answeredCount = 0;
  return `<div class="run-shell" data-run-mode="overview">
    ${qheadHtml(q, '<span class="chip">速览 · 不记分</span>')}
    <div class="qcard">
      ${questionContext(q, true, false)}
      ${answerBody(q, false)}
      ${q.type === 'fill' ? fillFullSentenceHtml(q) : ''}
      ${q.explain ? `<div class="answerbox explain-box"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(remapLetters(q.explain, opt))}</div></div>` : ''}
      ${fullPointsHtml(q)}
      ${optionAnalysisHtml(q, opt)}
    </div>
    ${footerNote(answeredCount)}
  </div>`;
}

/* ---- 解析卡 ---- */
function expBox(q, resp, correct){
  let detail = '';
  if (q.type === 'multi'){
    const mg = gradeMulti(q, resp || []);
    detail = `<div class="score-line ${correct ? 'ok' : (mg.partial ? 'warn' : 'bad')}">
      本题得分 <b>${fmtScore(mg.score * 3)}</b> / 3 分
      <span class="tiny">（选对 ${mg.a} 项、选错 ${mg.b} 项、正确项共 ${mg.n} 项：( ${mg.a} − ${mg.b} ) × 3 ÷ ${mg.n} = ${fmtScore(mg.score * 3)}）</span>
      ${mg.partial ? '<span class="tiny">少选了正确选项，所以拿的是部分分。</span>' : ''}
      ${mg.b > 0 ? '<span class="tiny">多选了错误选项，会被倒扣分。</span>' : ''}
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
  const wrongInfo = (sess && sess.mode !== 'exam' && q.type !== 'calc' && q.type !== 'short' && q.type !== 'fill' && q.type !== 'multi') ? '' : '';
  return `
    <div class="exp ${correct ? 'ok' : 'bad'}">
      <div class="top"><span class="res">${correct ? icon('check-circle') : icon('x')}</span>
        <span>${correct ? '回答正确' : '回答错误'}</span>
        <span class="grow"></span>
        <span class="muted">正确答案：<b>${rich(answerLabel(q, opt))}</b></span>
      </div>
      ${detail}
      ${q.type === 'fill' && !correct && sess && sess.mode !== 'exam' ? `<div class="overridebar"><button type="button" class="btn sm primary" data-act="fillaccept">将本次填写答案记为正确</button></div>` : ''}
      ${!correct && sess && sess.mode !== 'exam' ? '<div class="wrongtip bad">已加入错题本；连续答对 <b>3</b> 次后自动移出。</div>' : ''}
      ${q.explain ? `<div class="tiny" style="margin:10px 0 4px;font-weight:700;letter-spacing:.04em">解析</div><div class="body">${rich(remapLetters(q.explain, opt))}</div>` : ''}
      ${q.type === 'fill' ? fillFullSentenceHtml(q) : ''}
      ${fullPointsHtml(q)}
      ${optionAnalysisHtml(q, opt)}
      ${isPropositionCardQ(q) && sess && sess.mode !== 'remember' && sess.mode !== 'overview' ? `<div class="card-reopen"><button type="button" class="btn sm secondary" data-act="show-card" data-key="${esc(q.key || '')}">${icon('book', 'sm')} 看闪记卡</button></div>` : ''}
      ${q.tags && q.tags.length ? `<div class="tags">${q.tags.slice(0, 8).map(t => '<span class="chip subtle">' + esc(t) + '</span>').join('')}</div>` : ''}
      <div class="src">
        <span class="chip ${q.source.type === 'exam' ? 'warn' : (q.source.type === 'web' ? 'on' : '')}">${q.source.type === 'exam' ? '往年真题' : q.source.type === 'web' ? '公开题目改写' : (q.source.type === 'course' ? '课程课件' : '按考纲原创')}</span>
        ${q.source.ref ? '<span class="tiny">' + esc(q.source.ref) + '</span>' : ''}
        ${q.source.url ? '<a href="' + esc(q.source.url) + '" target="_blank" rel="noopener noreferrer">来源链接 ↗</a>' : ''}
      </div>
      ${knowledgeFor(courseOf(q))[q.dir] ? `<div class="kn-link"><button type="button" class="btn sm secondary" data-act="open-knowledge" data-dir="${esc(q.dir)}">${icon('book', 'sm')} 回看本章知识点</button></div>` : ''}
      ${noteBox(q)}
      ${historyBox(q)}
    </div>`;
}

/* ---- 填空题输入渲染 ---- */
function fillStem(q, answered, resp, feedback){
  const src = String(q.stem || '');
  const dvals = (sess && sess.fillDrafts && sess.fillDrafts[q.key]) || [];
  const input = (b, i) => {
    const kind = b.kind || 'auto';
    const cls = 'fillin' + (kind === 'number' ? ' num' : '');
    const im = kind === 'number' ? ' inputmode="decimal"' : '';
    return `<input class="${cls}" value="${esc(dvals[i] || '')}" style="width:${blankWidth(b.accept)}ch" placeholder="第 ${i + 1} 空${kind === 'number' ? ' · 数值' : ''}"${im} aria-label="第 ${i + 1} 空">`;
  };
  const g = (answered && feedback) ? gradeFill(q, resp) : null;
  const shown = (b, i) => {
    const val = (resp && resp[i]) || '';
    if (!answered) return input(b, i);
    if (!feedback) return `<span class="blank">${esc(val || '（空）')}</span>`;
    const autoOk = blankOk(val, b.accept, b.kind, b.expr);
    if (g && g.manual && !autoOk) return `<span class="blank manual" title="人工认可（原题库未改动）">${esc(val || '（空）')}</span>`;
    return `<span class="blank ${autoOk ? 'ok' : 'bad'}">${esc(val || '（空）')}</span>`;
  };
  if (!/\{\{\d+\}\}/.test(src)){
    const inputs = (q.blanks || []).map((b, i) => shown(b, i)).join(' ');
    return rich(src) + '<div class="fillrow">' + inputs + '</div>';
  }
  let out = '';
  src.split(/\{\{(\d+)\}\}/).forEach((p, idx) => {
    if (idx % 2 === 0){ out += rich(p); return; }
    const i = Number(p) - 1;
    const b = (q.blanks || [])[i] || { accept: [] };
    out += shown(b, i);
  });
  return out;
}

/* ---- 普通题 / 极速 / 模考 ---- */
/** 主观题要点自评卡：默认折叠一次一条（答到/未答到 + 自动下一条），可展开为全部要点复选框 */
function selfRateCardHtml(q, plist, psel){
  const n = plist.length; if (!n) return '';
  const sel = Array.isArray(psel) ? psel : [];
  const no = ((sess.pointNo && sess.pointNo[q.key]) || []);
  const cur = clamp(Number((sess.pointCur || {})[q.key]) || 0, 0, n - 1);
  const expanded = !!(sess.pointExpanded && sess.pointExpanded[q.key]);
  const cov = pointCoverage(q, sel);
  const isSel = sel.indexOf(cur) >= 0;
  const isNo = no.indexOf(cur) >= 0;
  const head = `<button type="button" class="ratecard-head" data-act="point-expand" aria-expanded="${expanded}" aria-label="${expanded ? '收起要点卡' : '展开全部要点'}">
    <span class="ratecard-headicon">${icon(expanded ? 'chevron-down' : 'chevron-right', 'sm')}</span>
    <span class="ratecard-title">对照要点自评</span>
    <span class="ratecard-progress">${expanded ? '共 ' + n + ' 条' : '要点 ' + (cur + 1) + ' / ' + n}</span>
    <span class="ratecard-toggletext">${expanded ? '收起' : '展开全部'}</span>
  </button>`;
  let body = '';
  if (!expanded){
    const p = plist[cur];
    body = `<div class="ratecard-collapsed">
      <div class="ratecard-point">${rich(p.text || '')}</div>
      <div class="ratecard-acts">
        <button type="button" class="rate-btn rate-yes ${isSel ? 'on' : ''}" data-act="point-rate" data-point-index="${cur}" data-rate="1" aria-pressed="${isSel}">答到</button>
        <button type="button" class="rate-btn rate-no ${isNo ? 'on' : ''}" data-act="point-rate" data-point-index="${cur}" data-rate="0" aria-pressed="${isNo}">未答到</button>
      </div>
    </div>`;
  } else {
    body = `<div class="ratecard-expanded">
      <div class="ratecard-list">${plist.map((p, i) => `<label class="ratecard-row ${sel.indexOf(i) >= 0 ? 'on' : ''}">
        <input type="checkbox" data-point-toggle data-point-index="${i}" ${sel.indexOf(i) >= 0 ? 'checked' : ''} aria-label="要点 ${i + 1} 答到">
        <span class="ratecard-point">${rich(p.text || '')}</span><span class="chip">${Number(p.weight) || 1} 分</span>
      </label>`).join('')}</div>
      <div class="ratecard-foot"><span>已答到 <b>${sel.length}</b> / ${n} 点 · 覆盖 <b>${Math.round(cov * 100)}%</b></span><span>${pointStars(cov)}</span></div>
      <div class="tiny ratecard-note">覆盖率达到 60% 记为答对；模考按覆盖比例给分。</div>
    </div>`;
  }
  return `<section class="ratecard" data-testid="self-rate-card">${head}${body}</section>`;
}
function questionHtml(){
  const q = activeQ(); if (!q) return '';
  const answered = sess.answers[q.key] != null;
  const resp = answered ? sess.answers[q.key] : ((sess.picked && sess.picked[q.key]) || []);
  const correct = sess.correct[q.key];
  const feedback = examFeedbackOn();
  const editAfter = isAfterExamEditable();
  const c = courseOf(q);
  const answeredCount = sess.list.filter(x => sess.answers[x.key] != null).length;

  // 选择题选项：按 opt.order 的展示顺序渲染内容与字母，确保内容与字母一起乱序
  const rawOpts = q.options || [];
  const optOrder = (opt && Array.isArray(opt.order) && opt.order.length === rawOpts.length) ? opt.order : rawOpts.map((_, i) => i);
  const optsHtml = optOrder.map((origI, dispI) => {
    const text = rawOpts[origI];
    const dispL = LET[dispI];
    const origL = LET[origI];
    const isAns = q.answer.indexOf(origL) >= 0;
    const isPicked = resp.indexOf(origL) >= 0;
    let cls = 'opt';
    if (answered || (sess.picked && (sess.picked[q.key] || []).indexOf(origL) >= 0)){
      const pickedNow = answered ? isPicked : ((sess.picked[q.key] || []).indexOf(origL) >= 0);
      if (!answered) cls += pickedNow ? ' sel' : '';
      else if (!feedback){ if (pickedNow) cls += ' sel'; }
      else if (q.type === 'multi'){
        if (isAns && pickedNow) cls += ' ok';
        else if (isAns && !pickedNow) cls += ' miss';
        else if (!isAns && pickedNow) cls += ' bad';
      }else{
        if (isAns) cls += ' ok';
        else if (pickedNow) cls += ' bad';
      }
    }
    let mk = '';
    if (answered && feedback) mk = isAns ? '✓' : (isPicked ? '✗' : '');
    return `<button type="button" class="${cls}" ${(answered && !editAfter) ? 'disabled' : ''} data-opt="${origL}">
      <span class="k">${dispL}</span><span class="v">${rich(text)}</span><span class="mk">${mk}</span></button>`;
  }).join('');

  const head = qheadHtml(q);

  // 判断
  if (q.type === 'judge'){
    const mk = (v, label) => {
      let cls = 'opt judge';
      const pickedNow = resp[0] === v;
      if (answered && feedback){
        if (q.answer[0] === v) cls += ' ok';
        else if (pickedNow) cls += ' bad';
      }else if (pickedNow) cls += ' sel';
      return `<button type="button" class="${cls}" ${answered && !editAfter ? 'disabled' : ''} data-judge="${v}">
        <span class="k">${v === 'T' ? icon('check', 'sm') : icon('x', 'sm')}</span><span class="v">${label}</span>
        <span class="mk">${answered && feedback ? (q.answer[0] === v ? '✓' : (pickedNow ? '✗' : '')) : ''}</span></button>`;
    };
    return `<div class="run-shell" data-run-mode="${esc(sess.mode)}">
      ${head}
      <div class="qcard">
        <div class="stem">${rich(q.stem)}</div>
        <div class="opts">${mk('T', '正确')}${mk('F', '错误')}</div>
      </div>
      ${answered && feedback ? expBox(q, resp, correct) : ''}
      ${footerNote(answeredCount)}
    </div>`;
  }

  // 填空
  if (q.type === 'fill'){
    if (editAfter && answered && (!sess.fillDrafts || sess.fillDrafts[q.key] == null)){
      sess.fillDrafts = sess.fillDrafts || {};
      sess.fillDrafts[q.key] = (resp || []).slice();
    }
    const fillAnswered = editAfter ? false : answered;
    return `<div class="run-shell" data-run-mode="${esc(sess.mode)}">
      ${head}
      <div class="qcard">
        <div class="stem">${fillStem(q, fillAnswered, resp, feedback)}</div>
        ${editAfter
          ? (hasNumericBlanks(q) ? mathBarHtml() : '') + '<div class="hint-line">交卷前可修改，输入自动保存。</div>'
          : (!answered && hasNumericBlanks(q) ? mathBarHtml() + '<div class="hint-line">数值空可点符号条输入。</div>' : (!answered ? '<div class="hint-line">不区分大小写与全半角；数字按数值判分。</div>' : ''))}
      </div>
      ${answered && feedback ? expBox(q, resp, correct) : ''}
      ${footerNote(answeredCount)}
    </div>`;
  }

  // 计算 / 综合（自评）：提交 → 要点卡（默认折叠）→ 提交自评
  if (q.type === 'calc' || q.type === 'short'){
    const afterExam = isAfterExamEditable();
    const st = subjectiveState(q);
    const submitted = !afterExam && st.submitted;
    const waitingRating = submitted && !answered;
    const draft = answered ? ((resp && resp.text) || '') : ((sess.drafts && sess.drafts[q.key]) || '');
    const plist = pointList(q);
    const psel = (sess.pointSel && sess.pointSel[q.key]) || [];
    const showDraft = afterExam || (!submitted && !answered);
    const showYour = !afterExam && submitted;
    const showRef = !afterExam && (answered || (waitingRating && !plist.length));
    const showExplain = !afterExam && waitingRating && plist.length === 0 && q.explain;
    return `<div class="run-shell" data-run-mode="${esc(sess.mode)}">
      ${head}
      <div class="qcard">
        ${q.material ? materialBox(q) : ''}
        ${questionStemBox(q)}
        ${showDraft ? `
        <div class="essay">
          <textarea class="essayin" placeholder="${afterExam ? '写下你的思路或答案（交卷后统一评分）' : '先自己写下思路或答案，再提交对照要点'}">${esc(draft)}</textarea>
          ${essayCountHtml(draft)}
        </div>` : ''}
        ${showYour ? `
        <div class="answerbox yourans">
          <div class="tiny" style="margin-bottom:6px">你的作答</div>
          <div class="body" style="white-space:pre-wrap">${draft ? rich(draft) : '<span class="muted">（未填写）</span>'}</div>
        </div>` : ''}
        ${showRef ? `
        <div class="answerbox">
          <div class="tiny" style="margin-bottom:6px">参考答案</div>
          <div class="body" style="white-space:pre-wrap">${rich(q.answerText || '')}</div>
        </div>` : ''}
        ${showExplain ? `<div class="answerbox explain-box"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(remapLetters(q.explain, opt))}</div></div>` : ''}
      </div>
      ${answered && feedback ? expBox(q, resp, correct) : ''}
      ${footerNote(answeredCount)}
    </div>`;
  }

  // 单选 / 多选
  const multiSel = resp.length;
  return `<div class="run-shell" data-run-mode="${esc(sess.mode)}">
    ${head}
    <div class="qcard">
      <div class="stem">${rich(q.stem)}</div>
      <div class="opts">${optsHtml}</div>
    </div>
    ${answered && feedback ? expBox(q, resp, correct) : ''}
    ${footerNote(answeredCount)}
  </div>`;
}

function paintRun(){
  chrome();
  const app = $('#app');
  if (!app) return;
  if (!sess || !sess.list || !sess.list.length){ view = 'practice'; render(); return; }
  if (sess.phase === 'grading'){
    app.dataset.view = 'run';
    app.innerHTML = (typeof examGradeHtml === 'function') ? examGradeHtml() : '';
    return;
  }
  if (sess.i >= sess.list.length){
    app.dataset.view = 'run';
    app.innerHTML = `<div class="run-shell">${emptyState({ icon: 'check-circle', title: '这一轮已经完成', desc: '查看本轮小结，或再刷一遍。', actions: `<button type="button" class="btn primary" data-act="summary-open" data-mode="${esc(sess.mode)}">${icon('chart')} 查看本轮小结</button>` })}</div>`;
    return;
  }
  const q = activeQ();
  if (!q) return;
  if (!opt || opt.qid !== q.key) opt = Object.assign({ qid: q.key }, prepareOptions(q, S.set.shuffleOpts));
  sess.disp = sess.disp || {};
  sess.disp[q.key] = opt.letterOf;
  let html = '';
  if (sess.mode === 'remember') html = rememberHtml();
  else if (sess.mode === 'overview') html = overviewHtml();
  else html = questionHtml();
  app.dataset.view = 'run';
  app.innerHTML = html + runDockHtml();
  syncRunDockMetrics();
  if (sess.mode === 'quick') startQuickTimer();
  else stopQuickTimer();
  if (sess.mode === 'exam') updateExamTimerUi();
}

/* ---------------------------------------------------------------
   5. 答题计时与事件处理（由 90-events 调用）
   --------------------------------------------------------------- */
function startQuickTimer(){
  const q = activeQ();
  if (!sess || sess.mode !== 'quick' || !q || sess.completed || sess.answers[q.key] != null){ stopQuickTimer(); return; }
  if (tick && state.quickTimerKey === q.key) return;
  clearInterval(tick);
  state.quickTimerKey = q.key;
  if (state.qLeft == null) state.qLeft = sess.quickSec || 15;
  const paint = () => {
    const el = $('#qtimer');
    if (el){ el.textContent = Math.max(0, state.qLeft); el.classList.toggle('danger', state.qLeft <= 5); }
  };
  paint();
  tick = setInterval(() => {
    if (!sess || sess.mode !== 'quick' || sess.i >= sess.list.length || sess.answers[q.key] != null || q.key !== (sess.list[sess.i] || {}).key){
      stopQuickTimer(); return;
    }
    state.qLeft--;
    paint();
    if (state.qLeft <= 0){ stopQuickTimer(); doAnswer([], true); }
  }, 1000);
}
function beep(ok){
  if (!S.set.sound) return;
  try{
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const actx = beep._ctx || (beep._ctx = new AC());
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = ok ? 880 : 320;
    g.gain.value = 0.05;
    o.connect(g); g.connect(actx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.12);
    o.stop(actx.currentTime + 0.13);
  }catch(e){}
}

/** 当前题是否应自动弹出闪记卡：仅命题卡题；闪记/速览已经直接看卡；考试仅 immediate */
function shouldAutoCard(q){
  if (!q || !isPropositionCardQ(q) || !sess) return false;
  if (sess.mode === 'remember' || sess.mode === 'overview') return false;
  if (sess.mode === 'exam'){
    return sess.revealMode === 'immediate' && !isAfterExamEditable() && (typeof examAutoCard !== 'function' || examAutoCard(courseOf(q)));
  }
  if (sess.mode !== 'seq' && sess.mode !== 'rand' && sess.mode !== 'quick') return false;
  return !(sess.opt && sess.opt.autoCard === false);
}
function maybeAutoCard(q, opts){
  if (!shouldAutoCard(q)) return false;
  return openFlashcard(q, opts || {});
}
function doAnswer(resp, timeout){
  if (!sess) return;
  const q = activeQ();
  if (!q) return;
  if (isAfterExamEditable() && SEQ_OBJ_TYPES.has(q.type)){
    afterExamMark(q, resp);
    state.reveal = false;
    paintRun();
    return;
  }
  if (sess.answers[q.key] != null) return;
  sess.answers[q.key] = resp;
  const ok = isCorrect(q, resp);
  sess.correct[q.key] = ok;
  const sec = sess.mode === 'quick' ? (sess.quickSec || 15) : Math.min(300, Math.round((Date.now() - sess.t0) / 1000));
  sess.t0 = Date.now();
  if (sess.mode !== 'exam'){
    recordAnswer(q, ok, sec, sess.mode, resp, false, sess.disp && sess.disp[q.key]);
  }else{
    sess.pending = sess.pending || [];
    sess.pending.push({ id: q.key, correct: ok, sec });
    recordHistory(q, ok, sec, 'exam', resp, sess.disp && sess.disp[q.key]);
    saveExamSession();
  }
  if (sess.mode === 'quick'){
    state.combo = ok ? (state.combo || 0) + 1 : 0;
    state.comboBest = Math.max(state.comboBest || 0, state.combo);
    sess.combo = state.combo; sess.comboBest = state.comboBest;
  }
  if (timeout) notify('超时，本题判错', 'warn', { duration: 2600 });
  else if (ok && sess.mode !== 'exam') beep(true);
  persistCurrentSession();
  paintRun();
  const willAutoNext = ok && S.set.autoNext && sess.mode !== 'exam' && Array.isArray(resp) && sess.i < sess.list.length - 1 && (sess.mode === 'seq' || sess.mode === 'rand' || sess.mode === 'quick' || sess.mode === 'remember');
  const cardShown = maybeAutoCard(q, {
    onClose: willAutoNext ? () => {
      setTimeout(() => {
        if (sess && sess.mode !== 'exam' && sess.list[sess.i] && sess.list[sess.i].key === q.key && sess.answers[q.key] != null && (sess.mode === 'seq' || sess.mode === 'rand' || sess.mode === 'quick' || sess.mode === 'remember')) nextQ(1);
      }, 60);
    } : null
  });
  if (willAutoNext && !cardShown){
    const key = q.key;
    const delay = Math.max(250, Number(S.set.autoDelay) || 900);
    setTimeout(() => {
      if (sess && sess.mode !== 'exam' && sess.list[sess.i] && sess.list[sess.i].key === key && sess.answers[key] != null && (sess.mode === 'seq' || sess.mode === 'rand' || sess.mode === 'quick' || sess.mode === 'remember')){
        nextQ(1);
      }
    }, delay);
  }
}
function gotoQuestion(ni){
  if (!sess || !sess.list.length) return;
  if (ni < 0 || ni >= sess.list.length) return;
  if (!canJumpForwardTo(ni)){ notify(navBlockedMsg(), 'warn'); return; }
  captureDraft();
  const q = activeQ();
  if (q && isAfterExamEditable() && q.type === 'fill'){ const vals = $$('.fillin').map(el => el.value); if (typeof afterExamMark === 'function') afterExamMark(q, vals); }
  if (q && sess.mode === 'exam' && sess.revealMode === 'after' && (q.type === 'calc' || q.type === 'short')){
    const prev = sess.answers[q.key];
    if (!prev || prev.self == null){
      sess.answers[q.key] = { text: (sess.drafts && sess.drafts[q.key]) || (prev && prev.text) || '', self: null };
      sess.correct[q.key] = false;
    }
  }
  sess.i = ni;
  sess.t0 = Date.now();
  if (sess.mode === 'overview'){ sess.seen = sess.seen || {}; const nq = sess.list[ni]; if (nq) sess.seen[nq.key] = true; }
  state.reveal = false; state.flashFlip = false;
  state.qLeft = sess.quickSec || 15;
  state.quickTimerKey = null;
  stopQuickTimer();
  opt = null;
  persistCurrentSession();
  paintRun();
  try{ window.scrollTo(0, 0); }catch(e){}
}
function prefersReducedMotion(){
  try{ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){ return false; }
}
let slideSeq = 0, slideBusy = false;
function cancelSlideAnimation(){
  slideSeq++;
  slideBusy = false;
  document.querySelectorAll('.run-shell').forEach(el => { el.classList.remove('slide-anim', 'is-swiping'); el.style.transition = ''; el.style.transform = ''; });
}
function slideOutThenIn(dir, doNav, fromDx){
  const shell = document.querySelector('.run-shell');
  if (!shell || prefersReducedMotion()){ doNav(); return true; }
  const token = ++slideSeq;
  slideBusy = true;
  const w = shell.getBoundingClientRect().width || window.innerWidth || 360;
  const travel = Math.min(Math.max(w * 0.62, 180), 320);
  const outX = -dir * Math.max(travel, Math.min(w * 0.82, Math.abs(fromDx || 0) + 48));
  let done = false, tm = null;
  const finish = () => {
    if (done || token !== slideSeq) return;
    done = true;
    if (tm) clearTimeout(tm);
    shell.removeEventListener('transitionend', onEnd);
    doNav();
    if (token !== slideSeq) return;
    slideIn(dir, token);
  };
  const onEnd = e => { if (e.target === shell) finish(); };
  const tmRef = setTimeout(finish, 200); tm = tmRef;
  shell.addEventListener('transitionend', onEnd);
  shell.classList.add('slide-anim');
  shell.style.transition = 'none';
  shell.style.transform = 'translate3d(' + (fromDx || 0) + 'px,0,0)';
  void shell.offsetWidth;
  requestAnimationFrame(() => {
    if (token !== slideSeq) return;
    shell.style.transition = 'transform 160ms cubic-bezier(.4,0,.7,.35)';
    shell.style.transform = 'translate3d(' + outX + 'px,0,0)';
  });
  return true;
}
function slideIn(dir, token){
  const shell = document.querySelector('.run-shell');
  if (!shell || prefersReducedMotion()){ slideBusy = false; return; }
  const w = shell.getBoundingClientRect().width || window.innerWidth || 360;
  const travel = Math.min(Math.max(w * 0.52, 160), 260);
  let done = false, tm = null;
  const onEnd = e => { if (e.target === shell) finish(); };
  const finish = () => {
    if (done || token !== slideSeq) return;
    done = true;
    if (tm) clearTimeout(tm);
    shell.removeEventListener('transitionend', onEnd);
    shell.style.transition = '';
    shell.style.transform = '';
    shell.classList.remove('slide-anim');
    slideBusy = false;
  };
  const tmRef = setTimeout(finish, 390); tm = tmRef;
  shell.addEventListener('transitionend', onEnd);
  shell.classList.add('slide-anim');
  shell.style.transition = 'none';
  shell.style.transform = 'translate3d(' + (dir * travel) + 'px,0,0)';
  void shell.offsetWidth;
  requestAnimationFrame(() => {
    if (token !== slideSeq) return;
    shell.style.transition = 'transform 300ms cubic-bezier(.16,1.1,.3,1)';
    shell.style.transform = 'translate3d(0,0,0)';
  });
}
function springBackShell(shell, fromX){
  if (!shell || prefersReducedMotion()){ if (shell){ shell.classList.remove('is-swiping'); shell.style.transition = ''; shell.style.transform = ''; } return; }
  const token = ++slideSeq;
  shell.classList.add('is-swiping');
  shell.style.transition = 'none';
  shell.style.transform = 'translate3d(' + (fromX || 0) + 'px,0,0)';
  void shell.offsetWidth;
  let done = false, tm = null;
  const onEnd = e => { if (e.target === shell) finish(); };
  const finish = () => {
    if (done || token !== slideSeq) return;
    done = true;
    if (tm) clearTimeout(tm);
    shell.removeEventListener('transitionend', onEnd);
    shell.classList.remove('is-swiping');
    shell.style.transition = '';
    shell.style.transform = '';
  };
  const tmRef = setTimeout(finish, 360); tm = tmRef;
  shell.addEventListener('transitionend', onEnd);
  requestAnimationFrame(() => {
    if (token !== slideSeq) return;
    shell.style.transition = 'transform 300ms cubic-bezier(.16,1.12,.3,1)';
    shell.style.transform = 'translate3d(0,0,0)';
  });
}
function swipeAllowed(dir){
  if (!sess || !sess.list || !sess.list.length || sess.phase === 'grading' || !activeQ()) return false;
  const ni = sess.i + dir;
  if (ni < 0 || ni >= sess.list.length) return false; // 最后一题左滑不触发完成/交卷
  if (dir > 0 && sess.mode === 'remember' && sess.answers[activeQ().key] == null) return false;
  if (dir > 0 && navForwardLocked()) return false;
  if (dir < 0 && (sess.mode === 'quick' || sess.i <= 0)) return false;
  return true;
}
function nextQ(d, opts){
  opts = opts || {};
  if (!sess || !sess.list.length) return;
  if (opts.fromButton && slideBusy) cancelSlideAnimation();
  if (d > 0 && sess.mode === 'remember'){
    const rq = activeQ();
    if (rq && sess.answers[rq.key] == null){ notify('先完成评分，再进入下一题', 'info'); return; }
  }
  if (d > 0 && navForwardLocked()){
    notify(navBlockedMsg(), 'warn');
    return;
  }
  if (d > 0 && isAfterExamEditable()){
    const fq = activeQ();
    if (fq && fq.type === 'fill'){ const vals = $$('.fillin').map(el => el.value); if (typeof afterExamMark === 'function') afterExamMark(fq, vals); }
  }
  const ni = sess.i + d;
  if (ni < 0) return;
  if (ni >= sess.list.length){
    if (sess.mode === 'exam'){ if (typeof requestFinishExam === 'function') requestFinishExam(); return; }
    persistCurrentSession();
    finishPracticeRound(true);
    return;
  }
  if (opts.slide && !slideBusy && slideOutThenIn(d, () => gotoQuestion(ni), 0)) return;
  gotoQuestion(ni);
}
function finishPracticeRound(completed, opts){
  if (!sess || !sess.list) return;
  opts = opts || {};
  stopTimers();
  closeModal(true);
  captureDraft();
  sess.completed = !!completed;
  sess.ended = true;
  sess.endedAt = Date.now();
  if (completed) sess.i = sess.list.length;
  persistCurrentSession();
  const info = { mode: sess.mode, scopeKey: sess.scopeKey || scopeKeyOf(currentScope()) };
  sess = null; opt = null; state.focus = false;
  state.summary = info;
  go('summary');
}
function requestEndRound(){
  if (!sess) return;
  if (sess.mode === 'exam'){ if (typeof requestFinishExam === 'function') requestFinishExam(); return; }
  const st = roundStats(sess);
  const doEnd = () => finishPracticeRound(false);
  if (st.processed === 0 && st.i === 0){
    doEnd();
    return;
  }
  confirmDialog({
    title: '结束本轮？',
    sub: '进度会保留，可在小结里继续',
    body: '结束后会展示本轮小结；本轮题目与已答记录都会保留，可在小结里继续本轮，或再刷一轮。',
    okLabel: '结束并查看小结',
    cancelLabel: '继续答题',
    onOk: doEnd
  });
}
function rememberRate(rate){
  const q = activeQ();
  if (!q || !sess || sess.mode !== 'remember' || sess.answers[q.key] != null) return;
  const sel = $$('input[name="rememberpoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
  const cov = pointCoverage(q, sel);
  const sec = Math.min(300, Math.round((Date.now() - (sess.t0 || Date.now())) / 1000));
  const resp = { self: rate >= 1, rating: rate, coverage: cov, points: sel, text: '' };
  sess.answers[q.key] = resp;
  sess.correct[q.key] = rate >= 1;
  sess.pointSel = sess.pointSel || {};
  sess.pointSel[q.key] = sel;
  recordFlash(q, rate, sec, 'remember', resp, sess.disp && sess.disp[q.key]);
  sess.t0 = Date.now();
  state.reveal = true;
  persistCurrentSession();
  paintRun();
}
function fillAccept(){
  const q = activeQ();
  if (!q || q.type !== 'fill' || !sess || sess.mode === 'exam') return;
  const resp = sess.answers && sess.answers[q.key];
  if (!resp || sess.correct[q.key]) return;
  const h = allHistory().slice().reverse().find(e => e && e.id === q.key && !e.ok && e.answer && sameFillValues(e.answer.values, resp));
  if (!h){ notify('没有找到本次作答记录', 'warn'); return; }
  h.ok = true; h.override = true; h.overrideAt = Date.now();
  const rec = ensureProgress(q.key);
  // 本次由“错”改判为“对”：right +1、wrong -1，掌握度翻转（-5 → +5），清错题本与到期
  rec.wrong = Math.max(0, (rec.wrong || 0) - 1);
  rec.right = (rec.right || 0) + 1;
  rec.mastery = clamp(((rec.right || 0) - (rec.wrong || 0)) * 5, 0, 100);
  rec.lastResult = 'ok'; rec.lastAt = Date.now();
  rec.wrongBook = false; rec.streak = Math.max(rec.streak || 0, 1); rec.due = 0;
  sess.correct[q.key] = true;
  persistCurrentSession();
  paintRun();
  notify('已记为正确；以后相同填写会自动判对', 'success');
}
function toggleFavCurrent(){
  const q = activeQ();
  if (!q) return;
  if (S.fav[q.key]) delete S.fav[q.key]; else S.fav[q.key] = Date.now();
  save(true);
  if (view === 'run') paintRun();
  else if (state.detailKey){ save(true); }
  notify(S.fav[q.key] ? '已收藏本题' : '已取消收藏', 'info', { duration: 1400 });
}
function saveNoteAction(){
  const box = $('#notebox');
  if (!box) return;
  const key = box.dataset.noteKey || (activeQ() || {}).key;
  if (!key) return;
  S.notes = S.notes || {};
  const v = box.value.trim();
  if (v) S.notes[key] = v; else delete S.notes[key];
  save(true);
  notify(v ? '笔记已保存' : '笔记已清空', 'success', { duration: 1600 });
}
function selfPoints(){
  clearPointAdvance();
  const q = activeQ();
  if (!q || !sess || sess.answers[q.key] != null) return;
  const sel = ((sess.pointSel && sess.pointSel[q.key]) || []).slice().sort((a, b) => a - b);
  sess.pointSel = sess.pointSel || {};
  sess.pointSel[q.key] = sel;
  const cov = pointCoverage(q, sel);
  const draft = (sess.drafts && sess.drafts[q.key]) || '';
  doAnswer({ self: cov >= 0.6, text: draft, coverage: cov, points: sel });
}
/* ---- 主观题：提交答案 → 要点卡 → 提交自评 ---- */
function submitEssay(){
  const q = activeQ();
  if (!q || !sess || (q.type !== 'calc' && q.type !== 'short')) return;
  if (isAfterExamEditable()) return;
  const ta = document.querySelector('.essayin');
  if (ta){ sess.drafts = sess.drafts || {}; sess.drafts[q.key] = ta.value; }
  sess.submitted = sess.submitted || {}; sess.submitted[q.key] = true;
  sess.pointCur = sess.pointCur || {}; if (sess.pointCur[q.key] == null) sess.pointCur[q.key] = 0;
  sess.pointExpanded = sess.pointExpanded || {}; if (sess.pointExpanded[q.key] == null) sess.pointExpanded[q.key] = false;
  sess.pointNo = sess.pointNo || {};
  state.reveal = true;
  sess.pointSnap = sess.pointSnap || {};
  if (sess.pointSnap[q.key] == null) sess.pointSnap[q.key] = (((sess.pointSel && sess.pointSel[q.key]) || []).slice().sort((a, b) => a - b)).join(',');
  if (sess.mode === 'exam') saveExamSession(); else persistCurrentSession();
  paintRunKeepScroll();
  scrollToYourAnswer();
}
/** 提交后把「你的作答」滚到自评坞上方（固定坞不随页面滚动） */
function scrollToYourAnswer(){
  requestAnimationFrame(() => {
    const el = document.querySelector('.yourans');
    if (!el) return;
    const target = Math.max(0, window.scrollY + el.getBoundingClientRect().top - 72);
    try{ window.scrollTo({ top: target, behavior: 'smooth' }); }catch(e){ try{ window.scrollTo(0, target); }catch(_e){} }
  });
}
let pointAdvanceTimer = null;
function clearPointAdvance(){ if (pointAdvanceTimer){ clearTimeout(pointAdvanceTimer); pointAdvanceTimer = null; } }
function ratePoint(idx, rate){
  const q = activeQ(); if (!q || !sess || !sess.submitted || !sess.submitted[q.key]) return;
  const plist = pointList(q); if (!plist.length) return;
  idx = clamp(Number(idx) || 0, 0, plist.length - 1);
  clearPointAdvance();
  const arr = ((sess.pointSel && sess.pointSel[q.key]) || []).filter(x => x !== idx);
  const noArr = ((sess.pointNo && sess.pointNo[q.key]) || []).filter(x => x !== idx);
  if (rate) arr.push(idx); else noArr.push(idx);
  arr.sort((a, b) => a - b); noArr.sort((a, b) => a - b);
  sess.pointSel = sess.pointSel || {}; sess.pointSel[q.key] = arr;
  sess.pointNo = sess.pointNo || {}; sess.pointNo[q.key] = noArr;
  if (sess.mode === 'exam') saveExamSession(); else persistCurrentSession();
  // 先画出被选中的状态，再短暂停留后跳到下一要点（给用户明确反馈）
  paintRunKeepScroll();
  if (idx >= plist.length - 1) return;
  const key = q.key, target = Math.min(plist.length - 1, idx + 1);
  pointAdvanceTimer = setTimeout(() => {
    pointAdvanceTimer = null;
    if (!sess || !activeQ() || activeQ().key !== key) return;
    if (!sess.submitted || !sess.submitted[key] || sess.answers[key] != null) return;
    if ((sess.pointExpanded || {})[key]) return;
    sess.pointCur = sess.pointCur || {}; sess.pointCur[key] = target;
    if (sess.mode === 'exam') saveExamSession(); else persistCurrentSession();
    paintRunKeepScroll();
  }, 300);
}
function togglePointExpand(){
  const q = activeQ(); if (!q || !sess || !sess.submitted || !sess.submitted[q.key]) return;
  const plist = pointList(q); if (!plist.length) return;
  clearPointAdvance();
  sess.pointExpanded = sess.pointExpanded || {};
  const was = !!sess.pointExpanded[q.key];
  if (!was){
    // 展开：记录基线勾选，收起时据此判断本次是否有改动（2B）
    sess.pointExpanded[q.key] = true;
    sess.pointSnap = sess.pointSnap || {};
    sess.pointSnap[q.key] = (((sess.pointSel && sess.pointSel[q.key]) || []).slice().sort((a, b) => a - b)).join(',');
  } else {
    sess.pointExpanded[q.key] = false;
    const sel = (((sess.pointSel && sess.pointSel[q.key]) || []).slice().sort((a, b) => a - b));
    const base = sess.pointSnap && sess.pointSnap[q.key];
    const changed = base != null && base !== sel.join(',');
    if (changed){
      const cur = clamp(Number((sess.pointCur || {})[q.key]) || 0, 0, plist.length - 1);
      const noArr = ((sess.pointNo && sess.pointNo[q.key]) || []).slice();
      // 收起时当前条视为已处理（若是空则记未答到）；之后只找真正“未评”的要点
      if (sel.indexOf(cur) < 0 && noArr.indexOf(cur) < 0) noArr.push(cur);
      noArr.sort((a, b) => a - b);
      sess.pointNo = sess.pointNo || {}; sess.pointNo[q.key] = noArr;
      const unrated = k => sel.indexOf(k) < 0 && noArr.indexOf(k) < 0;
      let next = cur, found = false;
      for (let k = cur + 1; k < plist.length; k++){ if (unrated(k)){ next = k; found = true; break; } }
      if (!found){ for (let k = 0; k <= cur; k++){ if (unrated(k)){ next = k; found = true; break; } } }
      sess.pointCur = sess.pointCur || {};
      sess.pointCur[q.key] = found ? next : cur;
    }
    if (sess.pointSnap) delete sess.pointSnap[q.key];
  }
  if (sess.mode === 'exam') saveExamSession(); else persistCurrentSession();
  paintRunKeepScroll();
}
function pointCheckToggle(idx, checked){
  const q = activeQ(); if (!q || !sess || !sess.submitted || !sess.submitted[q.key]) return;
  const plist = pointList(q); if (!plist.length) return;
  idx = clamp(Number(idx) || 0, 0, plist.length - 1);
  const arr = ((sess.pointSel && sess.pointSel[q.key]) || []).filter(x => x !== idx);
  const noArr = ((sess.pointNo && sess.pointNo[q.key]) || []).filter(x => x !== idx);
  if (checked) arr.push(idx); else noArr.push(idx);
  arr.sort((a, b) => a - b); noArr.sort((a, b) => a - b);
  sess.pointSel = sess.pointSel || {}; sess.pointSel[q.key] = arr;
  sess.pointNo = sess.pointNo || {}; sess.pointNo[q.key] = noArr;
  if (sess.mode === 'exam') saveExamSession(); else persistCurrentSession();
  paintRunKeepScroll();
}

/* ---------------------------------------------------------------
   6. 答题卡
   --------------------------------------------------------------- */
function openSheet(){
  if (!sess) return;
  if (sess.mode === 'quick'){ notify('极速抢答模式不能使用答题卡', 'info'); return; }
  if (sess.phase === 'grading') return;
  const frontier = firstUnansweredIndex();
  const isOverview = sess.mode === 'overview';
  const seenNow = sess.seen || {};
  const body = sess.list.map((q, i) => {
    const a = sess.answers[q.key];
    let cls = '';
    if (isOverview) cls = i === sess.i ? 'cur' : (seenNow[q.key] ? 'done' : '');
    else if (a != null) cls = sess.correct[q.key] ? 'ok' : 'bad';
    if (i === sess.i) cls += ' cur';
    const blocked = !canJumpForwardTo(i);
    return `<button type="button" class="${cls}" data-jump="${i}" ${blocked ? 'disabled title="先完成第 ' + (frontier + 1) + ' 题"' : ''} aria-label="第 ${i + 1} 题${blocked ? '（未解锁）' : ''}">${i + 1}</button>`;
  }).join('');
  const hasBlockedCell = sess.list.some((_, i) => !canJumpForwardTo(i));
  const sheetHint = hasBlockedCell && !freeNavMode(sess.mode) ? `先完成第 ${frontier + 1} 题，再往后跳。` : '';
  const processed = sess.list.filter(q => isOverview ? !!seenNow[q.key] : (sess.answers[q.key] != null)).length;
  const processedLabel = isOverview ? '已看' : (sess.mode === 'remember' ? '已评' : '已答');
  openModal({
    title: '答题卡',
    sub: `共 ${sess.list.length} 题 · ${processedLabel} ${processed} 题` + (isOverview ? ' · 当前第 ' + (sess.i + 1) + ' 题' : ''),
    cls: 'sheet-modal',
    body: `${sheetHint ? `<div class="banner info compact" style="margin-bottom:10px"><span class="banner-icon">${icon('info', 'sm')}</span><div class="banner-body"><div class="banner-text">${sheetHint}</div></div></div>` : ''}
      <div class="sheet">${body}</div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">继续答题</button>${sess.mode === 'exam' ? `<button type="button" class="btn primary grow" data-act="finish-exam">${icon('check-circle')} 交卷</button>` : `<button type="button" class="btn primary grow" data-act="session-end">结束本轮</button>`}`
  });
}

/* ---------------------------------------------------------------
   7. 题目详情（检索 / 历史 / 小结 / 知识卡入口）
   --------------------------------------------------------------- */
function openQuestionDetail(key){
  const q = BY_KEY[key];
  if (!q){ notify('题目不存在', 'warn'); return; }
  const oldOpt = opt;
  opt = prepareOptions(q, false);
  const d = dirOf(q), c = courseOf(q);
  const editableList = currentListScope();
  const inCurrent = !!(editableList && editableList.keys.indexOf(key) >= 0);
  const inList = S.fav[key];
  const head = `<div class="qhead">
      <span class="idx">${esc(q.id)}</span>
      ${typeBadgeFor(q)}
      <span class="chip">${esc(c.short)}</span>
      <span class="chip">${esc(d.short || d.name)}</span>
      ${q.topic ? `<span class="chip subtle">${esc(q.topic)}</span>` : ''}
      ${q.source && q.source.type === 'exam' ? '<span class="chip warn">真题</span>' : ''}
      ${isWrongBook(key) ? '<span class="chip bad"><span class="dot"></span>错题本</span>' : ''}
    </div>`;
  const body = `<div class="detail-page">
    ${head}
    <div class="qcard">${questionContext(q, true, false)}</div>
    ${answerBody(q, false)}
    ${q.explain ? `<div class="answerbox explain-box"><div class="tiny" style="margin-bottom:6px">解析</div><div class="body">${rich(q.explain)}</div></div>` : ''}
    ${q.source && (q.source.ref || q.source.url) ? `<div class="tiny" style="margin:10px 0">来源：${q.source.url ? `<a href="${esc(q.source.url)}" target="_blank" rel="noopener noreferrer">${esc(q.source.ref || q.source.url)}</a>` : esc(q.source.ref)}</div>` : ''}
    ${noteBox(q)}
    ${historyBox(q)}
  </div>`;
  opt = oldOpt;
  state.detailKey = key;
  openModal({
    title: '题目详情',
    cls: 'wide question-modal',
    body,
    foot: `<button type="button" class="btn secondary grow" data-act="detail-fav" data-key="${esc(key)}">${inList ? icon('star-fill') + ' 取消收藏' : icon('star') + ' 收藏'}</button>
      <button type="button" class="btn secondary grow" data-act="detail-newlist" data-key="${esc(key)}">${icon('plus')} 用此题建列表</button>
      ${editableList ? `<button type="button" class="btn primary grow" data-act="detail-add" data-key="${esc(key)}">${inCurrent ? icon('check') + ' 已在当前列表' : icon('layers') + ' 加入当前列表'}</button>` : ''}`,
    onClose: () => { state.detailKey = null; }
  });
}
function detailAddCurrent(key){
  const list = currentListScope();
  if (!list){ notify('当前是动态范围，先切到自建/默认列表，或用此题新建列表', 'info'); return; }
  if (list.keys.indexOf(key) >= 0){ notify('这道题已经在「' + list.name + '」里了', 'info'); return; }
  const newKeys = list.keys.concat([key]);
  updateListKeys(list, newKeys);
  closeModal(true);
  notify('已加入「' + list.name + '」', 'success');
  if (view === 'practice' || view === 'editor' || view === 'lists') render();
}
function detailNewList(key){
  const q = BY_KEY[key];
  if (!q) return;
  const list = createListFromKeys([key], (q.topic || '单题') + ' · ' + fmtDate(), { source: 'manual', switchTo: true, mode: 'seq' });
  closeModal(true);
  state.mode = 'seq';
  go('practice', { flash: '已用「' + esc(q.topic || q.id) + '」创建列表。' });
}
function detailFav(key){
  if (S.fav[key]) delete S.fav[key]; else S.fav[key] = Date.now();
  save(true);
  notify(S.fav[key] ? '已收藏本题' : '已取消收藏', 'info', { duration: 1400 });
  openQuestionDetail(key);
}

/* ---------------------------------------------------------------
   8. 填空题符号条
   --------------------------------------------------------------- */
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
  if (!el || el.isConnected === false){ el = $('.fillin.num'); if (!el) return; state.mathInput = el; }
  el.focus();
  const a = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
  const b = typeof el.selectionEnd === 'number' ? el.selectionEnd : a;
  if (typeof el.setRangeText === 'function') el.setRangeText(sym, a, b, 'end');
  else el.value = el.value.slice(0, a) + sym + el.value.slice(b);
  try{
    if (typeof Event !== 'undefined') el.dispatchEvent(new Event('input', { bubbles: true }));
    else if (document.createEvent){
      const ev = document.createEvent('Event'); ev.initEvent('input', true, true); el.dispatchEvent(ev);
    }
  }catch(_){}
}

/* ---------------------------------------------------------------
   9. 模考答题相关的共用编辑逻辑（状态在 sess 中）
   --------------------------------------------------------------- */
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
function syncAfterExamFillDrafts(s){
  if (!s || s.revealMode !== 'after' || !s.fillDrafts) return;
  s.list.forEach(q => {
    if (q.type !== 'fill') return;
    const dv = s.fillDrafts[q.key];
    if (dv == null) return;
    const vals = dv.map(v => String(v == null ? '' : v));
    if (vals.every(v => !v.trim())){ delete s.answers[q.key]; delete s.correct[q.key]; }
    else { s.answers[q.key] = vals; s.correct[q.key] = isCorrect(q, vals); }
  });
}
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
      const old = s.pending.find(p => p.id === q.key);
      if (old){
        old.correct = correct;
        const hist = [].concat(Array.isArray(S.history) ? S.history : [], Array.isArray(S.historyDynamic) ? S.historyDynamic : []);
        for (let i = hist.length - 1; i >= 0; i--){
          const h = hist[i];
          if (h && h.id === q.key && h.mode === 'exam'){
            h.ok = correct; h.answer = answerSnapshot(q, resp); break;
          }
        }
      }
      return;
    }
    const sec = (s.ansSec && s.ansSec[q.key]) || 0;
    recordHistory(q, correct, sec, 'exam', resp, s.disp && s.disp[q.key]);
    s.pending.push({ id: q.key, correct, sec });
    seen.add(q.key);
  });
}


/* ---------------------------------------------------------------
   15. 左右滑切题：跟手拖动 + Q弹回弹/完成；按钮点击复用平移动画
   --------------------------------------------------------------- */
let swipeDrag = null;
let swipeSuppressClick = false;
function swipeIgnoredTarget(t){
  if (!t || !t.closest) return true;
  // 选项区允许左右滑：短按/轻触仍走 click；真正拖动后由 click 抑制保证不误选
  if (t.closest('.opt')) return false;
  return !!t.closest('textarea, input, select, button, a, label, [contenteditable="true"], .fillin, .essayin, .mathbar, pre, .katex-display, .math-display, .run-dock, .focus-prompt, .topbar, .bottom-nav, .runbar, #modalRoot');
}
function onSwipeStart(e){
  if (slideBusy || swipeDrag || !sess || sess.phase === 'grading') return;
  if (document.body.dataset.view !== 'run' || document.body.classList.contains('modal-open')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const t = e.target;
  if (!t || !t.closest || !t.closest('.run-shell') || swipeIgnoredTarget(t)) return;
  swipeDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, targetX: 0, raf: 0, shell: t.closest('.run-shell'), active: false, dir: 0, allowed: false, pointerType: e.pointerType };
}
function onSwipeMove(e){
  const s = swipeDrag;
  if (!s || e.pointerId !== s.id) return;
  const dx = e.clientX - s.x, dy = e.clientY - s.y;
  if (!s.active){
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) >= Math.abs(dx) * 1.1){ swipeDrag = null; return; }
    if (Math.abs(dx) <= Math.abs(dy)) return;
    s.active = true;
    s.dir = dx < 0 ? 1 : -1;
    s.allowed = swipeAllowed(s.dir);
    s.shell.classList.add('is-swiping');
    try{ const sel = window.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges(); }catch(_e){}
    try{ s.shell.setPointerCapture && s.shell.setPointerCapture(e.pointerId); }catch(_e){}
  }
  if (e.cancelable) e.preventDefault();
  s.dx = dx;
  const max = (window.innerWidth || 380) * 0.82;
  let x = Math.max(-max, Math.min(max, dx));
  if (!s.allowed) x *= 0.24;
  s.targetX = x;
  if (!s.raf){
    s.raf = requestAnimationFrame(() => {
      s.raf = 0;
      if (swipeDrag !== s) return;
      s.shell.style.transition = 'none';
      s.shell.style.transform = 'translate3d(' + s.targetX + 'px,0,0)';
    });
  }
}
function endSwipe(e, cancelled){
  const s = swipeDrag;
  if (!s || e.pointerId !== s.id) return;
  swipeDrag = null;
  if (s.raf){ cancelAnimationFrame(s.raf); s.raf = 0; }
  if (!s.active) return;
  s.shell.classList.remove('is-swiping');
  swipeSuppressClick = true;
  setTimeout(() => { swipeSuppressClick = false; }, 90);
  const width = s.shell.getBoundingClientRect().width || window.innerWidth || 360;
  const threshold = Math.max(56, Math.min(100, width * 0.22));
  const allowed = !cancelled && s.allowed && swipeAllowed(s.dir) && !slideBusy;
  if (allowed && Math.abs(s.dx) >= threshold){
    if (prefersReducedMotion()) nextQ(s.dir);
    else slideOutThenIn(s.dir, () => nextQ(s.dir), s.dx);
  } else {
    springBackShell(s.shell, s.dx);
  }
}
if (typeof document !== 'undefined'){
  document.addEventListener('pointerdown', onSwipeStart, { passive: true });
  document.addEventListener('pointermove', onSwipeMove, { passive: false });
  document.addEventListener('pointerup', e => endSwipe(e, false));
  document.addEventListener('pointercancel', e => endSwipe(e, true));
  document.addEventListener('click', e => {
    if (swipeSuppressClick){ e.preventDefault(); e.stopPropagation(); }
  }, true);
}
