/* ==================================================================
   50-practice.js — V2.1.0 首页（原刷题页）与当前轮小结
   首页：课程概览（自动折叠+手动覆盖）→ 动态范围 → 最近列表 →
         大卡片（列表信息+模式下拉+知识卡/例题+开始/继续+本轮）→ 当前模式设置
   ================================================================== */
'use strict';

const PRACTICE_MODES = [
  { k: 'seq', icon: 'practice', name: '顺序' },
  { k: 'rand', icon: 'shuffle', name: '乱序' },
  { k: 'remember', icon: 'cards', name: '闪记' },
  { k: 'overview', icon: 'eye', name: '速览' },
  { k: 'quick', icon: 'bolt', name: '极速抢答', tag: '仅客观题' }
];
const MODE_MAP = {};
PRACTICE_MODES.forEach(m => { MODE_MAP[m.k] = m; });
function practiceModeIcon(mode){ return icon((MODE_MAP[mode] || {}).icon || 'practice'); }
function practiceModeName(mode){ return (MODE_MAP[mode] || {}).name || runModeName(mode); }

/* ---------------------------------------------------------------
   首页辅助
   --------------------------------------------------------------- */
function scopeCounts(scope){
  const keys = scopeBaseKeys(scope || currentScope());
  return { total: keys.length, done: doneCountIn(S, keys) };
}
function homeRoundInfo(mode){
  const rd = getRound(mode);
  if (rd){
    const st = roundStats(rd);
    return { rd, st, a: st.processed, N: rd.keys.length };
  }
  return { rd: null, st: null, a: 0, N: predictedRoundSize(mode) };
}
function recentChipHtml(l, selected){
  const cc = listCourseColor(l) || 'var(--muted)';
  const courseName = listCourseLabel(l);
  return `<button type="button" class="home-recent-chip ${selected ? 'on' : ''}" data-act="home-pick-scope" data-scope-key="list:${esc(l.id)}" aria-pressed="${selected}" title="${esc(l.name + (courseName ? ' · ' + courseName : ''))}">
    <span class="home-course-dot" style="--cc:${esc(cc)}" aria-hidden="true"></span>
    <span class="home-recent-name">${esc(l.name)}</span>
  </button>`;
}
function homeOverviewHtml(){
  const c = curCourse();
  const o = overall(c.id);
  const open = !!state.overviewOpen;
  const acc = o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—';
  const summaryText = `已练 ${o.seen}/${o.pracTotal} · 正确率 ${acc}`;
  return `<section class="card home-overview" data-testid="home-overview" data-open="${open ? '1' : '0'}">
    <button type="button" class="home-overview-head" data-act="toggle-overview" aria-expanded="${open}" aria-controls="homeOverviewBody">
      <span class="home-overview-title">${icon('chart', 'sm')} 课程概览</span>
      <span class="home-overview-summary" ${open ? 'hidden' : ''}>${esc(summaryText)}</span>
      <span class="home-overview-chev">${icon(open ? 'chevron-up' : 'chevron-down', 'sm')}</span>
    </button>
    <div class="home-overview-body" id="homeOverviewBody" ${open ? '' : 'hidden'}>
      <div class="rail-stat-grid home-overview-stats">
        <div class="rail-stat"><b>${o.seen}<span class="stat-of"> / ${o.pracTotal}</span></b><span>已练 / 可练</span></div>
        <div class="rail-stat"><b>${acc}</b><span>正确率</span></div>
        <div class="rail-stat"><b>${fmtClock(o.sec)}</b><span>用时</span></div>
        <div class="rail-stat"><b>${o.wrongCount}</b><span>错题</span></div>
      </div>
      <div class="progress" aria-hidden="true"><i style="width:${o.pracTotal ? Math.min(100, Math.round(o.seen / o.pracTotal * 100)) : 0}%"></i></div>
    </div>
  </section>`;
}

function homeScopeRowHtml(){
  const sc = currentScope();
  const cc = (curCourse() && curCourse().color) || 'var(--brand)';
  const chips = SCOPE_DEFS.map(def => {
    const n = scopeBaseKeys({ kind: 'dynamic', id: def.id }).length;
    const on = sc.kind === 'dynamic' && sc.id === def.id;
    return `<button type="button" class="home-scope-chip ${on ? 'on' : ''}" data-act="home-pick-scope" data-scope-key="dyn:${def.id}" aria-pressed="${on}">
      <span class="home-course-dot" style="--cc:${esc(cc)}" aria-hidden="true"></span>
      <span class="home-scope-label">${esc(def.label)}</span><span class="home-scope-count">${n}</span>
    </button>`;
  }).join('');
  return `<div class="home-scope-row" data-testid="dynamic-row" role="group" aria-label="动态范围">${chips}</div>`;
}
function homeRecentRowHtml(){
  const recents = recentLists();
  if (!recents.length) return '';
  const sc = currentScope();
  return `<div class="home-recent-row" data-testid="recent-row" role="group" aria-label="最近使用的列表">${recents.map(l => recentChipHtml(l, sc.kind === 'list' && sc.id === l.id)).join('')}</div>`;
}
function homeModeMenuHtml(mode){
  if (!state.homeMenuOpen) return '';
  return `<div class="home-mode-menu" role="menu" aria-label="切换刷题模式">
    ${PRACTICE_MODES.map(m => `<button type="button" role="menuitemradio" aria-checked="${m.k === mode}" class="home-mode-item ${m.k === mode ? 'on' : ''}" data-act="home-mode-pick" data-mode="${m.k}">
      <span class="mode-icon small">${icon(m.icon, 'sm')}</span><span class="home-mode-item-name">${esc(m.name)}</span>${m.tag ? `<span class="home-tag">${esc(m.tag)}</span>` : ''}${m.k === mode ? `<span class="home-mode-check">${icon('check', 'sm')}</span>` : ''}
    </button>`).join('')}
  </div>`;
}
function homeCardHtml(mode){
  const scope = currentScope();
  const modeDef = MODE_MAP[mode] || PRACTICE_MODES[0];
  const isList = scope.kind === 'list';
  const list = isList ? listById(scope.id) : null;
  const counts = scopeCounts(scope);
  const info = homeStartInfo(mode);
  const ri = info.ri;
  const showDone = isList || (scope.kind === 'dynamic' && scope.id === 'all');
  const mainMeta = showDone ? `已作答 ${counts.done}/${counts.total}` : `共 ${counts.total} 题`;
  const missing = isList && list ? listMissingCount(list) : 0;
  const reason = info.reason;
  const blocked = info.blocked;
  const roundText = `本轮 ${ri.a}/${ri.N}`;
  const barPct = ri.N ? Math.min(100, Math.round(ri.a / ri.N * 100)) : 0;
  const titleBadges = [];
  if (isList){
    if (list.courseId === '__mix__' || listCourseIds(list).length > 1) titleBadges.push(`<span class="badge neutral">${esc(listCourseLabel(list))}</span>`);
  }
  const editBtn = isList ? `<button type="button" class="icon-btn home-edit-btn" data-act="home-edit-list" data-list-id="${esc(list.id)}" aria-label="编辑列表" title="编辑列表">${icon('edit')}</button>` : '';
  const noteHtml = blocked ? `<div class="banner warn compact home-block-note" data-testid="home-block-note"><span class="banner-icon">${icon('alert', 'sm')}</span><div class="banner-body"><div class="banner-text">${esc(blockReasonText(reason, scope))}</div></div></div>` : '';
  return `<section class="card home-card" data-testid="home-card">
    <div class="home-card-main">
      <div class="home-scope-title-row">
        <h2 class="home-scope-title">${esc(isList ? list.name : scopeLabel(scope))}</h2>
        ${titleBadges.join('')}
        ${editBtn}
      </div>
      <div class="home-scope-meta" data-testid="home-scope-meta">
        <span>${mainMeta}</span>${missing ? `<span>·</span><span>缺 ${missing} 题（未安装题库）</span>` : ''}
        <span class="home-meta-sep">·</span><span data-testid="home-round-meta">${roundText}</span>
      </div>
      <div class="home-progress" aria-hidden="true"><i style="width:${barPct}%"></i></div>
    </div>
    <div class="home-card-foot">
      <div class="home-entry-row">
        <button type="button" class="home-entry" data-act="open-knowledge" data-dir="">${icon('book', 'sm')} 知识卡</button>
        <button type="button" class="home-entry" data-act="practice-examples">${icon('layers', 'sm')} 例题</button>
      </div>
      <div class="home-mode-wrap">
        <button type="button" class="home-mode-btn" data-act="home-mode-menu" aria-haspopup="menu" aria-expanded="${!!state.homeMenuOpen}" aria-label="切换刷题模式">
          <span class="mode-icon small">${icon(modeDef.icon, 'sm')}</span><span class="home-mode-btn-name">${esc(modeDef.name)}</span>${icon('chevron-down', 'sm')}
        </button>
        ${homeModeMenuHtml(mode)}
      </div>
    </div>
    ${noteHtml}
  </section>`;
}
function homeSettingRow(title, control){
  return `<div class="setting-row"><div class="setting-main"><div class="setting-title">${title}</div></div><div class="setting-control">${control}</div></div>`;
}
function homeConfigHtml(mode){
  const size = currentRoundSize(mode);
  const opts = getModeOpts(mode);
  const sizeSeg = `<div class="segmented" role="group" aria-label="本轮题量">${ROUND_SIZE_OPTIONS.map(n => `<button type="button" class="seg ${n === size ? 'on' : ''}" data-act="home-set-size" data-size="${n}" aria-pressed="${n === size}">${n}</button>`).join('')}</div>`;
  let rows = homeSettingRow('本轮题量', sizeSeg);
  if (modeOnlyUnseenShown(mode)){
    const on = getOnlyUnseen();
    rows += homeSettingRow('只刷未刷题', `<button type="button" class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="只刷未刷题" data-act="home-toggle-unseen"></button>`);
  }
  if (mode === 'seq'){
    rows += homeSettingRow('薄弱优先', `<button type="button" class="switch ${opts.weakFirst ? 'on' : ''}" role="switch" aria-checked="${opts.weakFirst}" aria-label="薄弱优先" data-act="home-toggle-weakfirst"></button>`);
  } else if (mode === 'remember'){
    rows += homeSettingRow('出题顺序', `<div class="segmented" role="group" aria-label="闪记顺序">${[['due', '到期优先'], ['original', '列表顺序'], ['random', '乱序']].map(([k, lb]) => `<button type="button" class="seg ${opts.order === k ? 'on' : ''}" data-act="home-set-order" data-order="${k}" aria-pressed="${opts.order === k}">${lb}</button>`).join('')}</div>`);
  } else if (mode === 'overview'){
    rows += homeSettingRow('浏览顺序', `<div class="segmented" role="group" aria-label="速览顺序">${[['original', '列表顺序'], ['random', '乱序']].map(([k, lb]) => `<button type="button" class="seg ${opts.order === k ? 'on' : ''}" data-act="home-set-order" data-order="${k}" aria-pressed="${opts.order === k}">${lb}</button>`).join('')}</div>`);
  } else if (mode === 'quick'){
    const sec = Number(opts.sec) || 15;
    rows += homeSettingRow('每题限时', `<div class="segmented" role="group" aria-label="每题限时">${[10, 15, 20, 30].map(n => `<button type="button" class="seg ${sec === n ? 'on' : ''}" data-act="home-set-sec" data-sec="${n}" aria-pressed="${sec === n}">${n} 秒</button>`).join('')}</div>`);
  }
  if ((mode === 'seq' || mode === 'rand' || mode === 'quick') && scopeHasPropositionCards()){
    rows += homeSettingRow('答题后展示闪记卡', `<button type="button" class="switch ${opts.autoCard ? 'on' : ''}" role="switch" aria-checked="${!!opts.autoCard}" aria-label="答题后展示闪记卡" data-act="home-toggle-autocard"></button>`);
  }
  return `<section class="home-config" data-testid="home-config" aria-label="当前模式设置">
    <div class="settings-list">${rows}</div>
  </section>`;
}

function homeStartInfo(mode){
  const ri = homeRoundInfo(mode);
  const reason = ri.rd ? '' : modeBlockReason(mode);
  const blocked = !ri.rd && !!reason;
  const completedRound = !!(ri.rd && ri.st && ri.st.completed);
  const label = ri.rd && !completedRound ? '继续学习' : '开始学习';
  return { ri, reason, blocked, completedRound, label };
}
function homeStartFloatHtml(mode){
  const info = homeStartInfo(mode);
  const title = info.blocked ? ` title="${esc(blockReasonText(info.reason, currentScope()))}"` : '';
  return `<button type="button" class="fp-main home-start-float ${info.blocked ? 'is-blocked' : ''}" data-testid="home-start" data-act="home-start" ${title}>${icon('play', 'sm')} <span>${info.label}</span></button>`;
}
function tplPractice(){
  const mode = currentMode();
  state.mode = mode;
  return `<div class="home-shell" data-view-root="practice">
    <header class="page-head home-head"><div class="page-head-main"><h1 class="page-title">刷题</h1><p class="page-sub">选范围、定模式，按你的节奏练题。</p></div></header>
    ${homeOverviewHtml()}
    ${homeScopeRowHtml()}
    ${homeRecentRowHtml()}
    ${homeCardHtml(mode)}
    ${homeConfigHtml(mode)}
  </div>
  ${homeStartFloatHtml(mode)}`;
}
function afterHomePaint(){
  updateHomeRowFades();
  positionHomeModeMenu();
}
/** 大卡片底部模式菜单：优先向上；上方放不下再向下 */
function positionHomeModeMenu(){
  const wrap = document.querySelector('.home-card-foot .home-mode-wrap');
  const menu = wrap && wrap.querySelector('.home-mode-menu');
  if (!menu) return;
  const r = wrap.getBoundingClientRect();
  const mh = menu.getBoundingClientRect().height;
  const fitsUp = r.top - 6 - mh >= 8;
  menu.classList.toggle('open-down', !fitsUp);
}

/* ---------------------------------------------------------------
   首页横滑：溢出侧渐隐（只更新 class，不重绘）与选中胶囊滚入视野
   --------------------------------------------------------------- */
function updateHomeRowFades(){
  document.querySelectorAll('.home-scope-row, .home-recent-row').forEach(row => {
    const canL = row.scrollLeft > 4;
    const canR = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
    row.classList.toggle('fade-left', canL);
    row.classList.toggle('fade-right', canR);
  });
}
function homeRevealSelectedChip(){
  requestAnimationFrame(() => {
    const chip = document.querySelector('.home-scope-chip.on, .home-recent-chip.on');
    if (!chip) return;
    const row = chip.closest('.home-scope-row, .home-recent-row');
    if (!row) return;
    const rr = row.getBoundingClientRect(), cr = chip.getBoundingClientRect();
    if (cr.left >= rr.left - 1 && cr.right <= rr.right + 1) return;
    const left = row.scrollLeft + (cr.left - rr.left) - (row.clientWidth - cr.width) / 2;
    try{ row.scrollTo({ left: Math.max(0, left), behavior: 'smooth' }); }catch(e){ row.scrollLeft = Math.max(0, left); }
    setTimeout(updateHomeRowFades, 320);
  });
}

/* ---------------------------------------------------------------
   首页动作
   --------------------------------------------------------------- */
function homeToggleOverview(){
  const ov = $('[data-testid="home-overview"]');
  const curOpen = !!(ov && ov.dataset.open === '1');
  state.overviewOpen = !curOpen;
  render();
}
function homeSelectScope(scopeKey){
  if (!scopeKey) return;
  if (scopeKey.indexOf('list:') === 0){
    setCurrentListAndMode(scopeKey.slice(5), currentMode());
    state.mode = currentMode();
  } else if (scopeKey.indexOf('dyn:') === 0){
    const id = scopeKey.slice(4);
    if (!SCOPE_DEF_MAP[id]) return;
    const prev = scopeKeyOf(currentScope());
    const ns = { kind: 'dynamic', id };
    S.scopeByCourse[S.course] = ns;
    if (scopeKeyOf(ns) !== prev) clearRoundsOnScopeChange();
    save();
  }
  state.homeMenuOpen = false;
  render();
  try{ window.scrollTo(0, 0); }catch(e){}
  homeRevealSelectedChip();
}
function homePickMode(mode){
  if (MODE_KEYS.indexOf(mode) < 0) return;
  setCurrentMode(mode);
  state.homeMenuOpen = false;
  render();
}
function homeEditList(){
  const l = currentListScope();
  if (!l){ notify('当前范围是动态列表，不可编辑', 'info'); return; }
  openEditor(l.id);
}
function homeToggleUnseen(){
  setOnlyUnseen(!getOnlyUnseen());
  render();
}
function homeToggleWeakFirst(){
  const mode = currentMode();
  const cur = getModeOpts(mode);
  setModeOpts(mode, Object.assign({}, cur, { weakFirst: !cur.weakFirst }));
  render();
}
function homeToggleAutoCard(){
  const mode = currentMode();
  if (mode !== 'seq' && mode !== 'rand' && mode !== 'quick') return;
  const cur = getModeOpts(mode);
  setModeOpts(mode, Object.assign({}, cur, { autoCard: !cur.autoCard }));
  render();
}
function homeSetOrder(order){
  const mode = currentMode();
  const cur = getModeOpts(mode);
  setModeOpts(mode, Object.assign({}, cur, { order }));
  render();
}
function homeSetSec(sec){
  const mode = currentMode();
  const cur = getModeOpts(mode);
  setModeOpts(mode, Object.assign({}, cur, { sec: Number(sec) || 15 }));
  render();
}
function homeSetSize(size){
  const mode = currentMode();
  setRoundSize(mode, Number(size));
  render();
}
function homeStart(){
  const mode = currentMode();
  let rd = getRound(mode);
  if (rd && roundStats(rd).completed){
    setRound(mode, null, { noSave: true });
    save();
    rd = null;
  }
  if (rd){
    resumeCurrentRound(mode);
    return;
  }
  const reason = modeBlockReason(mode);
  if (reason){ homeBlockedGuide(reason, mode); return; }
  startNewRound(mode);
}
/** 4B：禁用态开始 → 滚到卡片/设置区并高亮，同时短弹窗引导调整 */
function homeBlockedGuide(reason, mode){
  const scope = currentScope();
  const isList = scope.kind === 'list';
  let target = null;
  if (reason === 'all-seen') target = document.querySelector('[data-act="home-toggle-unseen"]');
  else if (reason === 'quick-no-objective') target = document.querySelector('.home-mode-wrap');
  else if (reason === 'empty' && isList) target = document.querySelector('.home-card');
  else target = document.querySelector('[data-testid="dynamic-row"]');
  if (target){
    try{ target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }catch(e){}
    target.classList.add('home-guide-target');
    setTimeout(() => { try{ target.classList.remove('home-guide-target'); }catch(e){} }, 2600);
  }
  const suggestions = [];
  let primary = '';
  if (reason === 'all-seen'){
    suggestions.push('关闭下方「只刷未刷题」，再点开始学习；或换一个范围/模式。');
    primary = `<button type="button" class="btn primary grow" data-act="home-fix-unseen">关闭只刷未刷题</button>`;
  } else if (reason === 'quick-no-objective'){
    suggestions.push('把模式换成「顺序 / 闪记 / 速览」，或换一个含客观题的范围。');
    primary = `<button type="button" class="btn primary grow" data-act="home-fix-mode" data-mode="seq">改用顺序模式</button>`;
  } else if (reason === 'empty' && isList){
    suggestions.push('去选题页给这个列表添加题目，或换一个范围。');
    primary = `<button type="button" class="btn primary grow" data-act="home-fix-lists">去选题</button>`;
  } else if (reason === 'unseen-empty'){
    suggestions.push('当前课程已全部刷过；换到「全部」并关闭只刷未刷题即可复习。');
    primary = `<button type="button" class="btn primary grow" data-act="home-fix-all-unseen">换到全部并关闭只刷未刷</button>`;
  } else {
    suggestions.push('换一个范围（如「全部」），或调整列表内容。');
    primary = `<button type="button" class="btn primary grow" data-act="home-fix-all">换到全部题目</button>`;
  }
  openModal({
    title: '暂时没有可练题目',
    sub: '已经帮你定位到需要调整的位置',
    cls: 'narrow home-guide-modal',
    body: `<div class="home-guide-body"><div class="home-guide-reason">${esc(blockReasonText(reason, scope))}</div><ul class="home-guide-list">${suggestions.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">知道了</button>${primary}`
  });
}
/** 开始全新一轮（当前范围、当前模式设置、当前题量） */
function startNewRound(mode){
  const rd = buildRound(mode);
  if (!rd){
    const reason = modeBlockReason(mode);
    notify(blockReasonText(reason, currentScope()) || '当前范围暂时没有可用题目', 'warn', { duration: 3600 });
    go('practice');
    return false;
  }
  setRound(mode, rd, { noSave: true });
  save();
  enterRound(mode);
  return true;
}
/** 进入已有轮次；设置变更时先提示“新设置下一轮生效” */
function resumeCurrentRound(mode){
  const rd = getRound(mode);
  if (!rd){ homeStart(); return; }
  const goRun = () => enterRound(mode);
  if (roundSettingsChanged(mode)){
    confirmDialog({
      title: '设置已变更',
      sub: '当前轮仍按开轮时的设置继续',
      body: '本轮题量、出题顺序与「只刷未刷题」等仍按开轮时的设置执行；改动从下一轮开始生效。',
      okLabel: '继续本轮',
      cancelLabel: '返回',
      onOk: goRun,
      onClose: () => { render(); }
    });
  } else {
    goRun();
  }
}

/* 兼容旧调用名（事件层/其他模块引用） */
function practiceCurrentList(){ return getCurrentList(); }
function practiceSetMode(mode){ homePickMode(mode); }
function practiceStartMode(mode, opts){ if (opts && opts.forceNew) startNewRound(mode); else homeStart(); }
function practiceRestartMode(){ const m = currentMode(); setRound(m, null, { noSave: true }); save(); startNewRound(m); }
function practiceOpenWeak(){ if (typeof openWeakDialog === 'function') openWeakDialog(); }
function practiceOpenSearch(){ go('search'); }
function practiceOpenEditor(listId){ openEditor(listId || (getCurrentList() || {}).id); }
function practiceOpenSummary(mode){ state.summary = { mode: mode || currentMode() }; view = 'summary'; render(); try{ window.scrollTo(0, 0); }catch(e){} }

/** 例题入口：生成/切换到“例题集中练”自建列表，作为当前范围并在最近行首位 */
function practiceExamples(){
  const c = curCourse();
  const listQ = examplesForPractice(c);
  if (!listQ.length){ notify('当前课程暂无例题', 'info'); return; }
  let list = S.lists.find(l => l.source === 'examples' && l.courseId === c.id);
  if (!list){
    list = {
      id: newListId(), name: '例题集中练', courseId: c.id, ephemeral: false,
      source: 'examples', keys: listQ.map(q => q.key), createdAt: Date.now(), updatedAt: Date.now(),
      customized: true, note: '由课程例题生成'
    };
    S.lists.push(list);
  } else {
    list.keys = listQ.map(q => q.key);
    list.updatedAt = Date.now();
    list.customized = true;
  }
  if (currentScope().kind === 'list' && currentScope().id === list.id) reconcileListSessions(list.id);
  setCurrentListAndMode(list.id, currentMode());
  state.mode = currentMode();
  save(true);
  go('practice', { flash: '已切换到「例题集中练」列表（' + listQ.length + ' 题）。' });
}
function restoreDefaultList(){
  const prev = scopeKeyOf(currentScope());
  S.scopeByCourse[S.course] = { kind: 'dynamic', id: 'all' };
  if (prev !== scopeKeyOf({ kind: 'dynamic', id: 'all' })) clearRoundsOnScopeChange();
  save(true);
  setFlash('已回到「全部」范围。', 'success');
  render();
}

/* ---------------------------------------------------------------
   本轮小结
   --------------------------------------------------------------- */
function summaryInfo(){
  const info = state.summary || {};
  const mode = info.mode && MODE_KEYS.indexOf(info.mode) >= 0 ? info.mode : currentMode();
  return { mode, rd: getRound(mode), scope: currentScope() };
}
function tplSummary(){
  const info = summaryInfo();
  const { mode, rd, scope } = info;
  if (!rd){
    return `<header class="page-head"><div class="page-head-main"><h1 class="page-title">还没有可查看的记录</h1><p class="page-sub">完成一轮或提前结束后，小结会保留在这里。</p></div></header>
      ${emptyState({ icon: 'chart', title: '本轮记录不存在', desc: '回到首页重新开始。', actions: `<button type="button" class="btn primary" data-go="practice">${icon('practice')} 返回首页</button>` })}`;
  }
  const st = roundStats(rd);
  const keys = rd.keys || [];
  const listQ = keys.map(k => BY_KEY[k]).filter(Boolean);
  const isOverview = mode === 'overview';
  const isRemember = mode === 'remember';
  const doneQ = isOverview
    ? listQ.filter(q => rd.seen && rd.seen[q.key])
    : listQ.filter(q => rd.answers && rd.answers[q.key] != null);
  const okQ = doneQ.filter(q => rd.correct && rd.correct[q.key]);
  const wrongQ = isOverview ? [] : doneQ.filter(q => !(rd.correct && rd.correct[q.key]));
  const sec = Math.max(0, Math.round(((rd.endedAt || Date.now()) - (rd.startedAt || Date.now())) / 1000));
  const accuracy = doneQ.length ? Math.round(okQ.length / doneQ.length * 100) : 0;
  const scoreNum = isOverview ? doneQ.length : okQ.length;
  const scoreDen = isOverview ? listQ.length : doneQ.length;
  const grade = isOverview ? '已浏览' : (doneQ.length ? (accuracy >= 85 ? '状态极佳' : accuracy >= 60 ? '继续巩固' : '需要加强') : '未作答');
  const modeName = practiceModeName(mode);
  const endedPartial = rd.ended && !st.completed;
  const title = scopeLabel(scope);
  const wrongHtml = isOverview ? '' : (wrongQ.length ? `
    <section class="section">
      <div class="section-head"><div><div class="section-title">本轮错题</div><div class="section-sub">${wrongQ.length} 道 · 可回看解析或生成列表</div></div></div>
      <div class="list">${wrongQ.slice(0, 20).map(q => `<button type="button" class="li" data-act="open-question" data-key="${esc(q.key)}">
        <span class="li-no bad">${icon('x', 'sm')}</span><span class="grow"><b>${rich(q.stem || q.id)}</b><span class="tiny">${esc(dirLabel(q))} · 你的答案：${esc(String(userAnswerText(q, rd.answers[q.key], rd.disp && rd.disp[q.key])).slice(0, 80))}</span></span><span class="badge neutral">看解析</span></button>`).join('')}</div>
      ${wrongQ.length > 20 ? `<div class="tiny" style="margin-top:8px">仅展示前 20 道；完整错题可在“查看本轮题目”中回看。</div>` : ''}
    </section>` : `<div class="banner success"><span class="banner-icon">${icon('award')}</span><div class="banner-body"><div class="banner-title">${isRemember ? '本轮闪记没有“不会”' : '本轮没有错题'}</div><div class="banner-text">${isRemember ? '模糊 / 不会的题会按 3 / 1 天后再见。' : '全部答对，可再刷一轮或换个模式。'}</div></div></div>`);
  return `<div class="summary-page">
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">${esc(title)}</h1>
        <p class="page-sub">${listQ.length} 题 · ${endedPartial ? '本轮已结束' : st.completed ? '本轮已完成' : '进行中'}</p>
      </div>
      <div class="page-actions"><button type="button" class="text-link" data-go="practice">返回首页 ${icon('chevron-right', 'sm')}</button></div>
    </header>
    <div class="score-hero">
      <div class="score-value">${scoreNum}<small> / ${scoreDen}</small></div>
      <div class="score-grade">${isOverview ? '速览不记分 · 已看 ' + doneQ.length + ' 题' : (isRemember ? '已评分 ' + doneQ.length + ' 题 · 会/模糊 ' + okQ.length + ' 题' : '正确率 ' + accuracy + '% · ' + grade)}</div>
      <div class="setting-desc" style="margin-top:4px">${esc(modeName)} · ${fmtClock(sec)}${isOverview ? '' : ' · 已作答 ' + doneQ.length + ' / ' + listQ.length}</div>
      <div class="score-stats">
        <div><b>${doneQ.length}</b><span>${isOverview ? '已看' : (isRemember ? '已评分' : '已作答')}</span></div>
        <div><b>${okQ.length}</b><span>${isOverview ? '—' : (isRemember ? '会 / 模糊' : '答对')}</span></div>
        <div><b>${wrongQ.length}</b><span>${isOverview ? '—' : (isRemember ? '不会' : '答错')}</span></div>
        <div><b>${fmtClock(sec)}</b><span>用时</span></div>
      </div>
    </div>
    ${wrongHtml}
    <div class="btn-row summary-actions">
      ${endedPartial ? `<button type="button" class="btn primary grow" data-act="summary-continue">${icon('play')} 继续本轮</button>` : ''}
      <button type="button" class="btn ${endedPartial ? 'secondary' : 'primary'} grow" data-act="summary-restart">${icon('refresh')} 再刷一轮</button>
      ${wrongQ.length ? `<button type="button" class="btn secondary grow" data-act="summary-wrong-list">${icon('flag')} 用本轮错题建列表</button>` : ''}
      <button type="button" class="btn secondary grow" data-act="summary-review">${icon('chart')} 查看本轮题目</button>
      <button type="button" class="btn ghost grow" data-go="practice">${icon('practice')} 返回首页</button>
    </div>
  </div>`;
}
function summaryCurrent(){
  const info = summaryInfo();
  return { list: currentListScope(), mode: info.mode, session: info.rd, scope: info.scope };
}
function summaryContinue(){
  const { mode, session } = summaryCurrent();
  if (!session || roundStats(session).completed){ notify('本轮已完成，可再刷一轮', 'info'); return; }
  resumeCurrentRound(mode);
}
function summaryRestart(){
  const { mode, session } = summaryCurrent();
  if (!session) return;
  setRound(mode, null, { noSave: true });
  save();
  startNewRound(mode);
}
function summaryWrongList(){
  const { mode, session, scope } = summaryCurrent();
  if (!session) return;
  const keys = (session.keys || []).filter(k => session.answers && session.answers[k] != null && !(session.correct && session.correct[k]) && !(mode === 'remember' && session.answers[k].rating === 1));
  if (!keys.length){ notify('本轮没有错题', 'info'); return; }
  const cid = scope.kind === 'list' ? (listById(scope.id) || {}).courseId : S.course;
  const newList = createListFromKeys(keys, '本轮错题 · ' + fmtDate() + ' · ' + practiceModeName(mode), {
    source: 'wrong', courseId: cid, switchTo: true, mode: 'seq'
  });
  if (!newList){ notify('创建列表失败', 'error'); return; }
  state.mode = 'seq';
  save(true);
  go('practice', { flash: '已用本轮 ' + keys.length + ' 道错题创建列表「' + newList.name + '」。' });
}
function summaryReview(){
  const { mode, session, scope } = summaryCurrent();
  const rd = session;
  if (!rd) return;
  const listQ = (rd.keys || []).map(k => BY_KEY[k]).filter(Boolean);
  const rows = listQ.map((q, i) => {
    const a = rd.answers && rd.answers[q.key];
    const isSeen = mode === 'overview' ? !!(rd.seen && rd.seen[q.key]) : a != null;
    const ok = !!(rd.correct && rd.correct[q.key]);
    const tag = mode === 'overview' ? (isSeen ? '已看' : '未看') : (a == null ? '未答' : (ok ? '答对' : '答错'));
    return `<button type="button" class="li" data-act="open-question" data-key="${esc(q.key)}">
      <span class="li-no ${ok ? 'ok' : (isSeen ? 'bad' : '')}">${i + 1}</span>
      <span class="grow"><b>${rich(q.stem || q.id)}</b><span class="tiny">${esc(dirLabel(q))}${a != null ? ' · 你的答案：' + esc(String(userAnswerText(q, a, rd.disp && rd.disp[q.key])).slice(0, 60)) : ''}</span></span>
      <span class="badge ${ok ? 'ok' : (isSeen ? 'bad' : 'neutral')}">${tag}</span>
    </button>`;
  }).join('');
  openModal({
    title: '本轮题目',
    sub: `${scopeLabel(scope)} · ${practiceModeName(mode)} · ${listQ.length} 题`,
    cls: 'wide round-review-modal',
    body: `<div class="list round-review-list">${rows}</div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">返回小结</button>`
  });
}
