/* ---------------------------------------------------------------
   模考会话：草稿、schema v2、持久化
   依赖 app.js 中的全局 sess / S / LS_EXAM / BY_KEY；调用发生在启动之后。
   --------------------------------------------------------------- */
function captureDraft(){
  if (!sess || !sess.list || !sess.list[sess.i]) return;
  const q = sess.list[sess.i];
  const ta = document.querySelector('.essayin');
  if (ta){ sess.drafts = sess.drafts || {}; sess.drafts[q.key] = ta.value; }
  const fills = $$('.fillin');
  if (fills.length){ sess.fillDrafts = sess.fillDrafts || {}; sess.fillDrafts[q.key] = fills.map(el => el.value); }
}
function saveExamSession(){
  if (!sess || sess.mode !== 'exam') return;
  try{
    const data = {
      v: 2,
      at: Date.now(),
      course: sess.course,
      i: sess.i,
      keys: sess.list.map(q => q.key),
      answers: sess.answers || {},
      ansSec: sess.ansSec || {},
      drafts: sess.drafts || {},
      fillDrafts: sess.fillDrafts || {},
      correct: sess.correct || {},
      picked: sess.picked || {},
      pointSel: sess.pointSel || {},
      disp: sess.disp || {},
      pending: sess.pending || [],
      pts: sess.pts || {},
      secOf: sess.secOf || {},
      sections: sess.sections || [],
      limit: sess.limit,
      t0all: sess.t0all || sess.started,
      started: sess.started || sess.t0all,
      revealMode: sess.revealMode || 'immediate',
      phase: sess.phase || null,
      examCfg: sess.examCfg || null
    };
    safeSet(LS_EXAM, JSON.stringify(data));
  }catch(e){ console.warn('模考进度保存失败', e); }
}

function saveOverviewSession(){
  if (!sess || sess.mode !== 'overview' || !sess.list || !sess.list.length) return;
  try{
    safeSet(LS_OVERVIEW, JSON.stringify({
      v: 1, at: Date.now(), course: S.course || sess.course,
      dir: sess.overviewDir || '', order: sess.overviewOrder || 'shuffle',
      i: Math.max(0, Math.min(sess.i, sess.list.length - 1)),
      keys: sess.list.map(q => q.key)
    }));
  }catch(e){ /* 空间不足时忽略 */ }
}
function readOverviewSession(){
  try{
    const raw = safeGet(LS_OVERVIEW);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || !d.course || !COURSE_MAP[d.course] || !Array.isArray(d.keys) || !d.keys.length) return null;
    const list = d.keys.map(k => BY_KEY[k]).filter(Boolean);
    if (list.length !== d.keys.length) { safeRemove(LS_OVERVIEW); return null; }
    return Object.assign({}, d, { list });
  }catch(e){ return null; }
}
function clearOverviewSession(){ try{ safeRemove(LS_OVERVIEW); }catch(e){} }

function savePracticeSession(){
  if (!sess || sess.mode === 'exam' || !sess.list || !sess.list.length) return;
  if (sess.mode === 'overview'){ saveOverviewSession(); return; }
  if (!(sess.i < sess.list.length)){ clearPracticeSession(); return; }
  captureDraft();
  try{
    safeSet(LS_PRACTICE, JSON.stringify({
      v: 1, at: Date.now(), course: sess.course, mode: sess.mode, i: sess.i,
      keys: sess.list.map(q => q.key),
      answers: sess.answers || {}, drafts: sess.drafts || {}, fillDrafts: sess.fillDrafts || {},
      correct: sess.correct || {}, score: sess.score || {}, picked: sess.picked || {}, disp: sess.disp || {},
      pointSel: sess.pointSel || {}, started: sess.started || Date.now(), t0: sess.t0 || Date.now(),
      qLeft: state.qLeft, combo: state.combo || 0, comboBest: state.comboBest || 0,
      seqKey: sess.seqKey || null, seqOff: sess.seqOff || 0, seqUnseen: !!sess.seqUnseen
    }));
  }catch(e){ /* 空间不足时不影响刷题 */ }
}
function clearPracticeSession(){
  try{ safeRemove(LS_PRACTICE); }catch(e){}
}
function readPracticeSession(){
  try{
    const raw = safeGet(LS_PRACTICE);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || !d.course || !COURSE_MAP[d.course] || !Array.isArray(d.keys) || !d.keys.length) return null;
    return d;
  }catch(e){ return null; }
}
function restorePracticeSession(d){
  if (!d || !Array.isArray(d.keys)) return null;
  const list = d.keys.map(k => BY_KEY[k]).filter(Boolean);
  if (list.length !== d.keys.length) return null;
  return {
    mode: (d.mode === 'flash' || d.mode === 'recite') ? 'remember' : (d.mode || 'seq'), course: d.course, list,
    i: Math.max(0, Math.min(list.length - 1, Number(d.i) || 0)),
    answers: d.answers || {}, drafts: d.drafts || {}, fillDrafts: d.fillDrafts || {},
    correct: d.correct || {}, score: d.score || {}, picked: d.picked || {}, disp: d.disp || {},
    pointSel: d.pointSel || {}, started: Number(d.started) || Date.now(), t0: Date.now(),
    seqKey: d.seqKey || null, seqOff: Number(d.seqOff) || 0, seqUnseen: !!d.seqUnseen
  };
}
function resumePracticeSession(mode, seqKey){
  if (!S.set.welcomed) return false;
  const d = readPracticeSession();
  if (!d || (mode && d.mode !== mode) || (seqKey && d.seqKey !== seqKey)) return false;
  const s = restorePracticeSession(d);
  if (!s){ clearPracticeSession(); return false; }
  sess = s;
  S.course = d.course;
  state.qLeft = d.qLeft == null ? null : d.qLeft;
  state.combo = d.combo || 0;
  state.comboBest = d.comboBest || 0;
  state.flashFlip = false;
  state.reveal = false;
  view = 'run';
  save(true);
  return true;
}

function clearExamSession(){
  try{ safeRemove(LS_EXAM); }catch(e){}
}
function readExamSession(){
  try{
    const raw = safeGet(LS_EXAM);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const v = Number(d && d.v);
    if (!d || (v !== 1 && v !== 2) || !d.course || !Array.isArray(d.keys)) return null;
    if (!COURSE_MAP[d.course]) return null;
    const upgraded = v === 1;
    // v1 → v2：补齐后加字段，旧模考会话继续可恢复
    d.v = 2;
    d.ansSec = d.ansSec || {};
    d.drafts = d.drafts || {};
    d.fillDrafts = d.fillDrafts || {};
    d.pointSel = d.pointSel || {};
    d.pending = d.pending || [];
    d.sections = d.sections || [];
    d.revealMode = d.revealMode || 'immediate';
    d.phase = d.phase || null;
    d.examCfg = d.examCfg || null;
    if (upgraded) { try{ safeSet(LS_EXAM, JSON.stringify(d)); }catch(e){} }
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
    mode: 'exam',
    course: d.course,
    list,
    i: Math.max(0, Math.min(list.length - 1, Number(d.i) || 0)),
    answers: d.answers || {},
    ansSec: d.ansSec || {},
    drafts: d.drafts || {},
    fillDrafts: d.fillDrafts || {},
    correct: d.correct || {},
    picked: d.picked || {},
    pointSel: d.pointSel || {},
    disp: d.disp || {},
    pending: d.pending || [],
    pts: d.pts || {},
    secOf: d.secOf || {},
    sections: d.sections || [],
    limit,
    t0all,
    started: Number(d.started) || t0all,
    revealMode: d.revealMode || 'immediate',
    phase: d.phase || null,
    examCfg: d.examCfg || null,
    t0: Date.now()
  };
}

