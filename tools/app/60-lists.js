/* ==================================================================
   60-lists.js — 选题页（纯列表库）与列表编辑器；当前范围卡已并入首页大卡片
   ================================================================== */
'use strict';

function fmtInt(n){ return Number(n || 0).toLocaleString('en-US'); }
function uniqueListName(base){
  let name = String(base || '新列表').trim().slice(0, 40) || '新列表';
  if (!S.lists.some(l => l.name === name)) return name;
  let i = 2;
  while (S.lists.some(l => l.name === name + '（' + i + '）')) i++;
  return name + '（' + i + '）';
}
function listCourseIdForKeys(keys){
  const cids = unique((keys || []).map(k => BY_KEY[k] && BY_KEY[k].course).filter(Boolean));
  if (cids.length === 1) return cids[0];
  if (cids.length > 1) return '__mix__';
  return S.course;
}
function touchNewListRecent(list){
  if (!list) return;
  touchRecentList(list.id);
}
function createListFromKeys(keys, name, opts){
  opts = opts || {};
  const valid = unique((keys || []).filter(validKey));
  if (!valid.length) return null;
  const nm = uniqueListName(name || ('新列表 · ' + fmtDate()));
  const list = {
    id: newListId(), name: nm,
    courseId: opts.courseId || listCourseIdForKeys(valid),
    default: false, ephemeral: false,
    source: opts.source || 'manual', keys: valid,
    createdAt: Date.now(), updatedAt: Date.now(),
    customized: true, note: opts.note || ''
  };
  if (!list.courseId || (list.courseId !== '__mix__' && !COURSE_MAP[list.courseId])) list.courseId = listCourseIdForKeys(valid);
  S.lists.push(list);
  if (opts.switchTo){
    const m = (opts.mode && MODE_KEYS.indexOf(opts.mode) >= 0) ? opts.mode : currentMode();
    setCurrentListAndMode(list.id, m);
    state.mode = m;
  }
  save();
  return list;
}

/* ---------------------------------------------------------------
   1. 列表摘要 / 筛选
   --------------------------------------------------------------- */
function listSummaryLine(list){
  const keys = listValidKeys(list);
  const answered = doneCountIn(S, keys);
  return { total: keys.length, answered, pct: keys.length ? Math.round(answered / keys.length * 100) : 0, missing: listMissingCount(list) };
}
function sortLists(lists, sort){
  const arr = lists.slice();
  if (sort === 'name') arr.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  else if (sort === 'count') arr.sort((a, b) => listValidKeys(b).length - listValidKeys(a).length || (b.updatedAt || 0) - (a.updatedAt || 0));
  else if (sort === 'created') arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  else arr.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return arr;
}
function listVisibleForHistory(list){
  if (!list) return false;
  if (list.courseId === '__mix__') return true;
  return !!COURSE_MAP[list.courseId] || listValidKeys(list).length > 0;
}
function listMatchesFilter(list, filter){
  if (filter === 'course') return list.courseId === S.course;
  if (filter === 'mix') return list.courseId === '__mix__' || listCourseIds(list).length > 1;
  return true;
}

/* ---------------------------------------------------------------
   2. 选题页（纯列表库；当前范围在首页）
   --------------------------------------------------------------- */
function tplLists(){
  const c = curCourse();
  const allLists = (S.lists || []).filter(l => listVisibleForHistory(l));
  const curScope = currentScope();
  const curListId = curScope.kind === 'list' ? curScope.id : null;
  const filter = state.lists.filter || 'all';
  const sort = state.lists.sort || 'recent';
  const shown = sortLists(allLists.filter(l => listMatchesFilter(l, filter)), sort);
  const manage = !!state.lists.manage;
  const selected = state.lists.selected || {};
  const selectedCount = Object.keys(selected).filter(id => !!listById(id)).length;

  // 快捷动作（今日练习入口已隐藏；8 种来源）
  const wrongN = wrongKeys(c.id).length;
  const favN = favKeys(c.id).length;
  const weakN = weakCountFor(c.id);
  const quick = [
    { act: 'new-list', icon: 'plus', title: '新建列表', sub: '8 种来源', tone: 'brand' },
    { act: 'open-weak', icon: 'target', title: '薄弱点列表', sub: weakN ? weakN + ' 道待加强' : '暂无薄弱数据', tone: 'warn' },
    { act: 'quick-wrong', icon: 'flag', title: '从错题生成', sub: wrongN ? wrongN + ' 道错题' : '错题本为空', tone: 'bad' },
    { act: 'quick-fav', icon: 'star', title: '从收藏生成', sub: favN ? favN + ' 道收藏' : '还没有收藏', tone: 'purple' },
    { act: 'practice-search', icon: 'search', title: '题库检索', sub: '搜索全部题目并勾选', tone: 'neutral' }
  ];
  const quickHtml = `<div class="quick-actions">${quick.map(q => `<button type="button" class="quick-action" data-act="${q.act}">
      <span class="quick-icon ${q.tone}">${icon(q.icon)}</span>
      <span class="quick-text"><b>${esc(q.title)}</b><small>${esc(q.sub)}</small></span>
    </button>`).join('')}</div>`;

  function listCardHtml(l){
    const sm = listSummaryLine(l);
    const isSel = manage && !!selected[l.id];
    const isCur = curListId === l.id;
    const mix = isMixedList(l);
    const cc = listCourseColor(l);
    return `<article class="card list-card ${isSel ? 'selected' : ''} ${isCur ? 'current' : ''}" data-testid="list-card" data-list-id="${esc(l.id)}" data-list-name="${esc(l.name)}">
      <div class="list-card-head">
        ${manage ? `<button type="button" class="list-select ${isSel ? 'on' : ''}" data-act="list-select" data-list-id="${esc(l.id)}" aria-label="选择列表 ${esc(l.name)}" aria-pressed="${isSel}">${icon(isSel ? 'check' : 'layers', 'sm')}</button>` : ''}
        <div class="list-card-title-wrap">
          <div class="list-title-row">
            <span class="list-course-dot ${mix ? 'mix' : ''}" style="${cc ? '--cc:' + esc(cc) : ''}" title="${mix ? '多学科' : esc(listCourseLabel(l))}" aria-hidden="true"></span>
            <span class="list-card-name">${esc(l.name)}</span>
            ${isCur ? badge('当前范围', 'brand') : ''}
            ${l.default ? badge('默认列表', 'neutral') : badge(listSourceLabel(l), 'purple')}
            ${mix ? `<span class="badge neutral">${esc(listCourseLabel(l))}</span>` : ''}
            ${sm.missing ? badge('含未安装题库题', 'warn') : ''}
          </div>
          <div class="list-card-meta">已作答 ${sm.answered}/${sm.total}</div>
        </div>
      </div>
      <div class="list-progress"><i style="width:${sm.pct}%"></i></div>
      <div class="list-card-actions">
        <button type="button" class="btn sm primary" data-act="list-open" data-list-id="${esc(l.id)}">${icon(isCur ? 'arrow-right' : 'play', 'sm')} ${isCur ? '去首页' : '开始刷题'}</button>
        <button type="button" class="btn sm secondary" data-act="open-editor" data-list-id="${esc(l.id)}">${icon('edit', 'sm')} 编辑</button>
        <button type="button" class="btn sm ghost" data-act="list-rename" data-list-id="${esc(l.id)}">${icon('edit', 'sm')} 改名</button>
        <button type="button" class="btn sm ghost" data-act="list-menu" data-list-id="${esc(l.id)}" aria-label="更多操作">${icon('more', 'sm')} 更多</button>
      </div>
    </article>`;
  }
  const listHtml = shown.length
    ? `<div class="list-cards">${shown.map(listCardHtml).join('')}</div>`
    : (allLists.length ? emptyState({
        icon: 'filter', title: '没有符合筛选的列表', desc: '换一个筛选条件，或查看全部列表。',
        actions: `<button type="button" class="btn secondary" data-act="lists-filter-all">${icon('refresh')} 查看全部列表</button>`
      }) : `<div class="empty-state compact">
        <div class="empty-illus" aria-hidden="true">${icon('inbox', 'lg')}</div>
        <div class="empty-title">还没有列表</div>
        <div class="empty-desc">新建列表，或从错题、薄弱点生成。</div>
        <div class="empty-actions"><button type="button" class="btn primary" data-act="new-list">${icon('plus')} 新建列表</button><button type="button" class="btn secondary" data-act="open-weak">${icon('target')} 生成薄弱点列表</button></div>
      </div>`);

  return `<div class="lists-page" data-view-root="lists">
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">选题</h1>
        <p class="page-sub">默认列表与自建列表；点列表回首页开始练习。</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn secondary" data-act="practice-search">${icon('search')} 题库检索</button>
        <button type="button" class="btn primary" data-act="new-list">${icon('plus')} 新建列表</button>
      </div>
    </header>
    <section class="section">
      <div class="section-head"><div><div class="section-title">快捷动作</div></div></div>
      ${quickHtml}
    </section>
    <section class="section">
      <div class="section-head">
        <div><div class="section-title">列表 <span class="count-pill">${allLists.length}</span></div></div>
        <div class="section-tools">
          <button type="button" class="btn sm ${manage ? 'primary' : 'secondary'}" data-act="lists-manage">${icon(manage ? 'check' : 'sliders', 'sm')} ${manage ? '完成管理' : '批量管理'}</button>
        </div>
      </div>
      <div class="list-toolbar">
        <div class="filter-chips" role="group" aria-label="列表筛选">
          ${[['all', '全部'], ['course', '本课程'], ['mix', '多学科']].map(([k, lb]) => `<button type="button" class="filter-chip ${filter === k ? 'on' : ''}" data-lists-filter="${k}">${lb}</button>`).join('')}
        </div>
        <label class="toolbar-select"><span>排序</span><select class="select sm" data-lists-sort aria-label="列表排序">
          ${[['recent', '最近使用'], ['created', '最近创建'], ['count', '题量从多到少'], ['name', '名称 A–Z']].map(([k, lb]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${lb}</option>`).join('')}
        </select></label>
      </div>
      ${listHtml}
    </section>
    ${manage ? `<div class="manage-bar"><div class="manage-bar-inner">
      <span class="manage-count">已选 <b>${selectedCount}</b> 个列表</span>
      <div class="manage-actions">
        <button type="button" class="btn sm secondary" data-act="batch-merge" ${selectedCount >= 2 ? '' : 'disabled'}>${icon('merge', 'sm')} 合并所选</button>
        <button type="button" class="btn sm danger" data-act="batch-delete" ${selectedCount ? '' : 'disabled'}>${icon('trash', 'sm')} 删除所选</button>
        <button type="button" class="btn sm ghost" data-act="lists-manage-cancel">取消</button>
      </div>
    </div></div>` : ''}
  </div>`;
}

/* ---------------------------------------------------------------
   3. 列表操作（切换 / 改名 / 菜单 / 删除 / 批量）
   --------------------------------------------------------------- */
function listOpen(listId){
  const l = listById(listId);
  if (!l){ notify('列表不存在', 'warn'); return; }
  setCurrentListAndMode(l.id, currentMode());
  state.mode = currentMode();
  go('practice');
}
function openRenameDialog(listId){
  const l = listById(listId);
  if (!l) return;
  openModal({
    title: '重命名列表',
    cls: 'narrow rename-modal',
    body: `<div class="field"><label class="field-label" for="renameInput">列表名称</label>
      <input class="input" id="renameInput" type="text" maxlength="40" value="${esc(l.name)}" data-autofocus autocomplete="off" placeholder="给列表起个名字">
      <div class="field-hint">最多 40 个字符，不可与已有列表重名。</div>
      <div class="inline-error" id="renameError" hidden></div></div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="rename-save" data-list-id="${esc(l.id)}">${icon('check')} 保存名称</button>`
  });
  state.renameListId = l.id;
}
function saveRename(){
  const l = listById(state.renameListId);
  const inp = $('#renameInput');
  const err = $('#renameError');
  if (!l || !inp) return;
  const name = inp.value.trim().replace(/\s+/g, ' ').slice(0, 40);
  const showErr = msg => { if (err){ err.textContent = msg; err.hidden = false; } inp.focus(); };
  if (!name) return showErr('列表名称不能为空，请输入名称。');
  if (S.lists.some(x => x.id !== l.id && x.name === name)) return showErr('已有同名列表「' + name + '」，请换一个名称。');
  if (name === l.name){ closeModal(true); return; }
  l.name = name; l.updatedAt = Date.now(); l.customized = true;
  save(true);
  closeModal(true);
  setFlash('列表已改名为「' + name + '」。', 'success');
  render();
  notify('已改名', 'success', { duration: 1400 });
}
function openListMenu(listId){
  const l = listById(listId);
  if (!l) return;
  const others = S.lists.filter(x => x.id !== l.id && !x.default);
  const canMerge = S.lists.some(x => x.id !== l.id) && (l.default ? others.length > 0 : (others.length > 0 || S.lists.some(x => x.default)));
  const isCur = currentScope().kind === 'list' && currentScope().id === l.id;
  openModal({
    title: esc(l.name),
    sub: (l.default ? '默认列表' : listSourceLabel(l)) + ' · ' + listValidKeys(l).length + ' 题 · ' + listCourseLabel(l),
    cls: 'narrow list-menu-modal',
    body: `<div class="menu-list">
      <button type="button" class="menu-row" data-act="list-open" data-list-id="${esc(l.id)}">${icon(isCur ? 'arrow-right' : 'play')}<span><b>${isCur ? '去首页' : '设为当前并回首页'}</b></span>${icon('chevron-right', 'sm')}</button>
      <button type="button" class="menu-row" data-act="open-editor" data-list-id="${esc(l.id)}">${icon('edit')}<span><b>编辑题目</b></span>${icon('chevron-right', 'sm')}</button>
      <button type="button" class="menu-row" data-act="list-rename" data-list-id="${esc(l.id)}">${icon('edit')}<span><b>重命名</b></span>${icon('chevron-right', 'sm')}</button>
      ${canMerge ? `<button type="button" class="menu-row" data-act="list-merge" data-list-id="${esc(l.id)}">${icon('merge')}<span><b>合并其他列表</b></span>${icon('chevron-right', 'sm')}</button>` : ''}
      ${l.default ? `<button type="button" class="menu-row" data-act="list-reset-default" data-list-id="${esc(l.id)}">${icon('refresh')}<span><b>重置为默认题目</b></span>${icon('chevron-right', 'sm')}</button>` : `<button type="button" class="menu-row danger" data-act="list-delete" data-list-id="${esc(l.id)}">${icon('trash')}<span><b>删除列表</b><small>作答统计与错题记录会保留</small></span>${icon('chevron-right', 'sm')}</button>`}
    </div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">关闭</button>`
  });
}
function resetDefaultListFlow(listId){
  const l = listById(listId);
  if (!l || !l.default) return;
  const c = COURSE_MAP[l.courseId] || curCourse();
  confirmDialog({
    title: '重置默认列表题目？',
    sub: l.name,
    body: '列表恢复为当前课程的可练题目池，并移除手动添加的题目；已有统计、错题与笔记保留。',
    okLabel: '重置为默认题目',
    onOk: () => {
      l.keys = defaultKeysForCourse(c);
      l.customized = false;
      l.updatedAt = Date.now();
      reconcileListSessions(l.id);
      save(true);
      closeModal(true);
      if (view === 'editor' || view === 'lists' || view === 'practice') render();
      notify('已重置默认列表题目', 'success');
    }
  });
}
function deleteListFlow(listId){
  const l = listById(listId);
  if (!l) return;
  if (l.default){
    openModal({
      title: '默认列表会保留',
      cls: 'narrow',
      body: '<p class="setting-desc">默认列表不可删除；可改名或重置题目，也可以新建列表来挑选题目。</p>',
      foot: `<button type="button" class="btn secondary grow" data-act="list-reset-default" data-list-id="${esc(l.id)}">${icon('refresh')} 重置题目</button><button type="button" class="btn primary grow" data-close="1">知道了</button>`
    });
    return;
  }
  const sm = listSummaryLine(l);
  confirmDialog({
    title: '删除列表「' + l.name + '」？',
    sub: sm.total + ' 题 · ' + listCourseLabel(l),
    body: `<div class="confirm-warn">${icon('alert')} 列表不可恢复；若它是当前范围，本轮进度也会结束。作答统计、错题、笔记、模考与日志保留。</div>`,
    okLabel: '删除列表',
    danger: true,
    onOk: () => performDeleteList(l.id)
  });
}
function cleanupScopeAfterRemoved(ids){
  const set = new Set(ids);
  if (currentScope().kind === 'list' && set.has(currentScope().id)) clearRoundsOnScopeChange();
  Object.keys(S.scopeByCourse || {}).forEach(cid => {
    const sc = S.scopeByCourse[cid];
    if (sc && sc.kind === 'list' && set.has(sc.id)) S.scopeByCourse[cid] = { kind: 'dynamic', id: 'all' };
  });
  S.recentListIds = (S.recentListIds || []).filter(id => !set.has(id));
}
function performDeleteList(listId){
  const l = listById(listId);
  if (!l || l.default) return;
  S.lists = S.lists.filter(x => x.id !== listId);
  cleanupScopeAfterRemoved([listId]);
  ensureDefaultLists();
  state.lists.selected = {};
  if (view === 'editor' && state.editor.listId === listId) view = 'lists';
  if (view === 'builder' && state.builder && state.builder.listId === listId) view = 'lists';
  save(true);
  closeModal(true);
  setFlash('已删除列表「' + l.name + '」。', 'success');
  render();
  notify('已删除列表', 'success', { duration: 1600 });
}
function batchDeleteLists(){
  const ids = Object.keys(state.lists.selected || {}).filter(id => listById(id));
  if (!ids.length){ notify('请先选择要删除的列表', 'info'); return; }
  const defaults = ids.filter(id => (listById(id) || {}).default);
  const deletable = ids.filter(id => (listById(id) || {}).default === false);
  if (!deletable.length){
    notify('默认列表不可删除，可重置题目', 'warn');
    return;
  }
  confirmDialog({
    title: '删除所选 ' + deletable.length + ' 个列表？',
    sub: defaults.length ? '默认列表保留。' : '',
    body: `<div class="confirm-warn">${icon('alert')} 这些列表不可恢复；若删除当前范围，本轮进度也会结束。题目统计、错题、笔记与日志保留。</div><div class="tiny" style="margin-top:8px">${deletable.map(id => '「' + esc(listById(id).name) + '」').join('、')}</div>`,
    okLabel: '删除 ' + deletable.length + ' 个列表',
    danger: true,
    onOk: () => {
      S.lists = S.lists.filter(x => deletable.indexOf(x.id) < 0);
      cleanupScopeAfterRemoved(deletable);
      ensureDefaultLists();
      state.lists.selected = {}; state.lists.manage = false;
      save(true); closeModal(true);
      setFlash('已删除 ' + deletable.length + ' 个列表。', 'success');
      render();
      notify('批量删除完成', 'success', { duration: 1600 });
    }
  });
}
function toggleManageMode(force){
  state.lists.manage = force != null ? !!force : !state.lists.manage;
  if (!state.lists.manage) state.lists.selected = {};
  render();
}

/* ---------------------------------------------------------------
   4. 列表编辑器
   --------------------------------------------------------------- */
function ensureEditor(listId){
  if (!state.editor || state.editor.listId !== listId){
    state.editor = { listId, page: 1, pageSize: 40, query: '', type: '', dir: '', status: '', sort: 'list', selected: {}, modeFilter: '' };
  }
  const ed = state.editor;
  ed.pageSize = 40;
  if (!ed.page) ed.page = 1;
  if (!ed.selected) ed.selected = {};
  return ed;
}
function openEditor(listId, opts){
  const l = listById(listId) || getCurrentList();
  if (!l){ notify('还没有列表', 'warn'); return; }
  ensureEditor(l.id);
  if (opts && opts.focusMode) state.editor.modeFilter = opts.focusMode;
  go('editor');
}
function typeKeyOf(q){
  if (!q) return '';
  if (q.type === 'short' && q.kind && ['short', 'material', 'essay'].indexOf(q.kind) >= 0) return q.kind;
  return q.type;
}
function sortedKeysBy(keys, sort){
  const arr = keys.slice();
  if (sort === 'list') return arr;
  if (sort === 'balanced') return arr.map((k, i) => ({ k, i, s: (weakInfo(k) || { score: 0 }).score })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.k);
  if (sort === 'wrongCount') return arr.map((k, i) => ({ k, i, w: weakInfo(k) })).sort((a, b) => ((b.w && b.w.wrongN) || 0) - ((a.w && a.w.wrongN) || 0) || ((b.w && b.w.lastWrong) || 0) - ((a.w && a.w.lastWrong) || 0) || a.i - b.i).map(x => x.k);
  if (sort === 'recentWrong') return arr.map((k, i) => ({ k, i, w: weakInfo(k) })).sort((a, b) => ((b.w && b.w.lastWrong) || 0) - ((a.w && a.w.lastWrong) || 0) || a.i - b.i).map(x => x.k);
  if (sort === 'mastery') return arr.map((k, i) => ({ k, i, w: weakInfo(k) })).sort((a, b) => ((a.w && a.w.mastery) || 0) - ((b.w && b.w.mastery) || 0) || a.i - b.i).map(x => x.k);
  if (sort === 'dueReview') return arr.map((k, i) => ({ k, i, w: weakInfo(k) })).sort((a, b) => {
    const da = (a.w && a.w.due) || Infinity, db = (b.w && b.w.due) || Infinity;
    return da - db || a.i - b.i;
  }).map(x => x.k);
  if (sort === 'difficulty') return arr.map((k, i) => ({ k, i, d: (BY_KEY[k] || {}).difficulty || 0 })).sort((a, b) => b.d - a.d || a.i - b.i).map(x => x.k);
  if (sort === 'type') return arr.map((k, i) => ({ k, i, t: TYPE_ORDER.indexOf(typeKeyOf(BY_KEY[k])) })).sort((a, b) => a.t - b.t || a.i - b.i).map(x => x.k);
  return arr;
}
function editorFilteredKeys(list){
  const ed = state.editor;
  let keys = list.keys.filter(k => BY_KEY[k]);
  const qstr = String(ed.query || '').trim().toLowerCase();
  if (qstr){
    const toks = qstr.split(/\s+/).filter(Boolean);
    keys = keys.filter(k => {
      const q = BY_KEY[k], d = dirOf(q);
      const hay = [q.id, q.stem, (q.options || []).join(' '), q.topic, q.explain || '', (q.tags || []).join(' '), d.name, d.short].join('\n').toLowerCase();
      return toks.every(t => hay.indexOf(t) >= 0);
    });
  }
  if (ed.type) keys = keys.filter(k => typeKeyOf(BY_KEY[k]) === ed.type);
  if (ed.dir) keys = keys.filter(k => BY_KEY[k].dir === ed.dir);
  if (ed.status === 'unseen') keys = keys.filter(k => !isDone(k));
  else if (ed.status === 'wrong') keys = keys.filter(k => { const p = progressOf(k); return !!(p && (p.wrongBook || (p.wrong || 0) > 0)); });
  else if (ed.status === 'mastered') keys = keys.filter(k => { const p = progressOf(k); return !!(p && p.done && !p.wrongBook && (p.mastery || 0) >= 60); });
  else if (ed.status === 'fav') keys = keys.filter(k => !!S.fav[k]);
  if (ed.sort !== 'list') keys = sortedKeysBy(keys, ed.sort);
  return keys;
}
function pagerHtml(kind, page, pages, total, start, end, pageSize){
  if (!total) return '';
  const ps = pageSize || 40;
  const btns = [];
  const from = Math.max(1, page - 2), to = Math.min(pages, page + 2);
  if (from > 1) btns.push(`<button type="button" class="page-btn" data-${kind}-page="1" aria-label="第 1 页">1</button>${from > 2 ? '<span class="page-gap">…</span>' : ''}`);
  for (let p = from; p <= to; p++) btns.push(`<button type="button" class="page-btn ${p === page ? 'on' : ''}" data-${kind}-page="${p}" ${p === page ? 'aria-current="page"' : ''} aria-label="第 ${p} 页">${p}</button>`);
  if (to < pages) btns.push(`${to < pages - 1 ? '<span class="page-gap">…</span>' : ''}<button type="button" class="page-btn" data-${kind}-page="${pages}" aria-label="第 ${pages} 页">${pages}</button>`);
  return `<nav class="pagination" aria-label="分页">
    <span class="pagination-info">第 ${fmtInt(start + 1)}–${fmtInt(end)} 题 / 共 ${fmtInt(total)} 题 · 每页 ${ps} 题</span>
    <span class="pagination-buttons">
      <button type="button" class="page-btn nav" data-${kind}-page="prev" ${page <= 1 ? 'disabled' : ''} aria-label="上一页">${icon('chevron-left', 'sm')} 上一页</button>
      ${btns.join('')}
      <button type="button" class="page-btn nav" data-${kind}-page="next" ${page >= pages ? 'disabled' : ''} aria-label="下一页">下一页 ${icon('chevron-right', 'sm')}</button>
    </span>
  </nav>`;
}
function editorDirs(list){
  const dirs = [];
  listValidKeys(list).forEach(k => { const q = BY_KEY[k]; if (!dirs.some(d => d.k === q.dir)) dirs.push(dirOf(q)); });
  return dirs;
}
function editorTypes(list){
  const qs = listValidKeys(list).map(k => BY_KEY[k]);
  try{ return typeOptions({ qs }); }catch(e){ return TYPE_ORDER.filter(t => qs.some(q => q.type === t)).map(t => ({ k: t, n: qs.filter(q => q.type === t).length })); }
}
function tplEditor(){
  const ed = state.editor || {};
  const list = listById(ed.listId);
  if (!list){
    return `<header class="page-head"><div class="page-head-main"><h1 class="page-title">列表不存在</h1><p class="page-sub">它可能已被删除，或来自其他课程/存档。</p></div></header>
      ${emptyState({ icon: 'layers', title: '这个列表可能已被删除', desc: '回到选题页选择其他列表，或新建一个列表。', actions: `<button type="button" class="btn primary" data-go="lists">${icon('lists')} 返回选题</button>` })}`;
  }
  ensureEditor(list.id);
  const ed2 = state.editor;
  const sm = listSummaryLine(list);
  const filtered = editorFilteredKeys(list);
  const total = filtered.length;
  const pageSize = ed2.pageSize || 40;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  ed2.page = clamp(ed2.page, 1, pages);
  const start = (ed2.page - 1) * pageSize;
  const pageKeys = filtered.slice(start, start + pageSize);
  const end = start + pageKeys.length;
  const selectedKeys = Object.keys(ed2.selected || {}).filter(k => list.keys.indexOf(k) >= 0 && BY_KEY[k]);
  const selectedCount = selectedKeys.length;
  const allPageSelected = pageKeys.length > 0 && pageKeys.every(k => ed2.selected[k]);
  const dirs = editorDirs(list), types = editorTypes(list);
  const hasFilter = !!(ed2.query || ed2.type || ed2.dir || ed2.status || ed2.sort !== 'list');
  const modeChips = '';
  const filterCount = filtered.length !== list.keys.filter(k => BY_KEY[k]).length;

  const rowsHtml = pageKeys.length ? pageKeys.map((k, idx) => {
    const q = BY_KEY[k], d = dirOf(q), c = courseOf(q);
    const rec = progressOf(k) || {};
    const w = rec.wrongBook ? rec : null;
    const wi = weakInfo(k) || {};
    const isSel = !!ed2.selected[k];
    const stats = [];
    if (rec.done) stats.push('对 ' + (rec.right || 0) + ' / 错 ' + (rec.wrong || 0) + ' · 熟练度 ' + (rec.mastery || 0));
    if (w) stats.push('错题本 ×' + (w.streak || 1));
    if ((rec.streak || 0) >= 3) stats.push('连对 ' + rec.streak);
    if (S.fav[k]) stats.push('已收藏');
    if (!rec.done) stats.push('未刷');
    return `<div class="question-row ${isSel ? 'selected' : ''}" data-edit-key="${esc(k)}">
      <label class="question-check" aria-label="选择第 ${start + idx + 1} 题"><input type="checkbox" data-editor-pick="${esc(k)}" ${isSel ? 'checked' : ''}></label>
      <span class="question-index">${start + idx + 1}</span>
      <div class="question-main">
        <button type="button" class="question-stem" data-act="open-question" data-key="${esc(k)}">${rich(q.stem || q.id)}</button>
        <div class="question-meta">
          ${typeBadgeFor(q)}
          ${list.courseId === '__mix__' || listCourseIds(list).length > 1 ? `<span class="chip subtle">${esc(c.short)}</span>` : ''}
          <span class="chip subtle">${esc(d.short || d.name)}</span>
          ${q.topic ? `<span class="tiny">${esc(q.topic)}</span>` : ''}
          ${stats.length ? `<span class="tiny">${esc(stats.join(' · '))}</span>` : ''}
        </div>
      </div>
      <div class="question-side">
        <span class="badge ${w ? 'bad' : rec.done ? ((rec.mastery || 0) >= 60 ? 'ok' : 'neutral') : 'neutral'}">${w ? '薄弱' : rec.done ? ((rec.mastery || 0) >= 60 ? '已掌握' : '已刷') : '未刷'}</span>
        <button type="button" class="btn sm ghost danger-text" data-act="editor-remove" data-key="${esc(k)}" aria-label="从列表移除第 ${start + idx + 1} 题">${icon('trash', 'sm')} 移除</button>
      </div>
    </div>`;
  }).join('') : emptyState({
    icon: list.keys.length ? 'search' : 'layers',
    title: list.keys.length ? '没有符合筛选的题目' : '这个列表还没有题目',
    desc: list.keys.length ? '换个关键词或筛选，或清除筛选。' : '添加题目后即可开始刷题。',
    actions: list.keys.length
      ? `<button type="button" class="btn secondary" data-act="editor-clear-filters">${icon('refresh')} 清除筛选</button>`
      : `<button type="button" class="btn primary" data-act="builder-add" data-list-id="${esc(list.id)}">${icon('plus')} 添加题目</button><button type="button" class="btn secondary" data-go="lists">${icon('lists')} 返回选题</button>`
  });

  return `<div class="list-editor" data-view-root="editor" data-list-id="${esc(list.id)}">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="lists">${icon('chevron-left', 'sm')} 返回选题</button></div>
    <header class="page-head editor-head">
      <div class="page-head-main">
        <h1 class="page-title editor-title">${esc(list.name)}</h1>
        <p class="page-sub">调整名称、题目与顺序；修改即时保存。</p>
        <div class="editor-meta">
          ${list.default ? badge('默认列表', 'neutral') : badge(listSourceLabel(list), 'purple')}
          <span>已作答 ${sm.answered}/${sm.total}</span>${sm.missing ? `<span>·</span><span class="warn-text">${sm.missing} 题暂不在当前题库</span>` : ''}
          ${modeChips ? `<span class="editor-mode-chips">${modeChips}</span>` : ''}
        </div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn primary" data-act="builder-add" data-list-id="${esc(list.id)}">${icon('plus')} 添加题目</button>
        <button type="button" class="btn secondary" data-act="list-open" data-list-id="${esc(list.id)}">${icon('play')} 去刷题</button>
        <button type="button" class="btn ghost icon-only" data-act="list-menu" data-list-id="${esc(list.id)}" aria-label="更多操作">${icon('more')}</button>
      </div>
    </header>
    <section class="card editor-toolbar">
      <div class="field-row editor-search-row">
        <div class="search-field">
          ${icon('search', 'sm')}
          <input class="search-input" id="editorSearch" type="search" value="${esc(ed2.query)}" placeholder="搜索题干、选项、解析、题号或知识点" autocomplete="off" aria-label="在列表中搜索题目">
        </div>
        ${hasFilter ? `<button type="button" class="btn sm ghost" data-act="editor-clear-filters">${icon('refresh', 'sm')} 清除筛选</button>` : ''}
      </div>
      <div class="filter-grid">
        <label class="field-inline"><span>状态</span><select class="select sm" data-editor-filter="status" aria-label="按状态筛选">
          ${[['', '全部'], ['unseen', '未刷'], ['wrong', '错题 / 薄弱'], ['mastered', '已掌握'], ['fav', '已收藏']].map(([k, lb]) => `<option value="${k}" ${ed2.status === k ? 'selected' : ''}>${lb}</option>`).join('')}
        </select></label>
        <label class="field-inline"><span>题型</span><select class="select sm" data-editor-filter="type" aria-label="按题型筛选">
          <option value="">全部题型</option>${types.map(t => `<option value="${t.k}" ${ed2.type === t.k ? 'selected' : ''}>${esc(t.label || TYPE_LABEL[t.k] || t.k)} · ${t.n}</option>`).join('')}
        </select></label>
        <label class="field-inline"><span>方向</span><select class="select sm" data-editor-filter="dir" aria-label="按方向筛选">
          <option value="">全部方向</option>${dirs.map(d => `<option value="${d.k}" ${ed2.dir === d.k ? 'selected' : ''}>${esc(d.short || d.name)}</option>`).join('')}
        </select></label>
        <label class="field-inline"><span>排序</span><select class="select sm" data-editor-filter="sort" aria-label="题目排序">
          ${[['list', '列表顺序'], ['balanced', '薄弱优先'], ['wrongCount', '错误次数'], ['recentWrong', '最近错误'], ['mastery', '掌握度从低到高'], ['dueReview', '到期复习优先'], ['difficulty', '难度从高到低'], ['type', '按题型']].map(([k, lb]) => `<option value="${k}" ${ed2.sort === k ? 'selected' : ''}>${lb}</option>`).join('')}
        </select></label>
      </div>
      <div class="result-summary">
        <span>${hasFilter ? `筛选出 <b>${fmtInt(total)}</b> / ${fmtInt(sm.total)} 题` : `共 <b>${fmtInt(total)}</b> 题`}</span>
        <span class="result-actions">
          ${ed2.sort !== 'list' ? `<button type="button" class="btn sm secondary" data-act="editor-apply-sort">${icon('sort', 'sm')} 把当前排序应用到列表</button>` : ''}
          <label class="check-inline"><input type="checkbox" data-editor-pick-page="1" ${allPageSelected ? 'checked' : ''} ${pageKeys.length ? '' : 'disabled'}> 全选本页</label>
        </span>
      </div>
    </section>
    <div class="question-rows">${rowsHtml}</div>
    ${pagerHtml('editor', ed2.page, pages, total, start, end, pageSize)}
    ${selectedCount ? `<div class="bulk-bar"><div class="bulk-bar-inner">
      <span class="manage-count">已选 <b>${selectedCount}</b> 题</span>
      <div class="manage-actions">
        <button type="button" class="btn sm danger" data-act="editor-bulk-remove">${icon('trash', 'sm')} 移除所选</button>
        <button type="button" class="btn sm secondary" data-act="editor-clear-selection">取消选择</button>
      </div>
    </div></div>` : ''}
  </div>`;
}

/* ---- 编辑器动作 ---- */
function editorRemoveSingle(key){
  const ed = state.editor || {};
  const list = listById(ed.listId);
  if (!list) return;
  const oldKeys = list.keys.slice();
  const idx = list.keys.indexOf(key);
  if (idx < 0) return;
  const newKeys = list.keys.slice(0, idx).concat(list.keys.slice(idx + 1));
  state.undoRemove = { listId: list.id, oldKeys, key };
  updateListKeys(list, newKeys);
  delete ed.selected[key];
  save(true);
  render();
  notify('已从列表移除 1 题', 'info', { duration: 4200, action: { label: '撤销', act: 'undo-remove' } });
}
function editorUndoRemove(){
  const u = state.undoRemove;
  state.undoRemove = null;
  if (!u) return;
  const list = listById(u.listId);
  if (!list) return;
  updateListKeys(list, u.oldKeys);
  save(true);
  render();
  notify('已撤销移除', 'success', { duration: 1600 });
}
function editorBulkRemove(){
  const ed = state.editor || {};
  const list = listById(ed.listId);
  if (!list) return;
  const keys = Object.keys(ed.selected || {}).filter(k => list.keys.indexOf(k) >= 0);
  if (!keys.length){ notify('请先选择要移除的题目', 'info'); return; }
  confirmDialog({
    title: '移除所选 ' + keys.length + ' 题？',
    sub: '从列表「' + list.name + '」中移除',
    body: '仅从该列表移除；统计、错题、笔记与日志保留。',
    okLabel: '移除 ' + keys.length + ' 题',
    danger: true,
    onOk: () => {
      const newKeys = list.keys.filter(k => keys.indexOf(k) < 0);
      updateListKeys(list, newKeys);
      ed.selected = {};
      const pages = Math.max(1, Math.ceil(editorFilteredKeys(list).length / (ed.pageSize || 40)));
      ed.page = clamp(ed.page, 1, pages);
      save(true); closeModal(true); render();
      notify('已移除 ' + keys.length + ' 题', 'success', { duration: 1800 });
    }
  });
}
function editorApplySort(){
  const ed = state.editor || {};
  const list = listById(ed.listId);
  if (!list || ed.sort === 'list') return;
  const all = sortedKeysBy(list.keys.filter(validKey), ed.sort);
  const missing = list.keys.filter(k => !BY_KEY[k]);
  updateListKeys(list, all.concat(missing));
  ed.sort = 'list';
  ed.page = 1;
  save(true);
  render();
  notify('已将当前排序应用到列表顺序', 'success', { duration: 1800 });
}
function editorClearFilters(){
  const ed = state.editor || {};
  ed.query = ''; ed.type = ''; ed.dir = ''; ed.status = ''; ed.sort = 'list'; ed.page = 1;
  render();
}
function editorGotoPage(p){
  const ed = ensureEditor(state.editor.listId);
  const list = listById(ed.listId);
  if (!list) return;
  const total = editorFilteredKeys(list).length;
  const pages = Math.max(1, Math.ceil(total / (ed.pageSize || 40)));
  if (p === 'prev') ed.page = Math.max(1, ed.page - 1);
  else if (p === 'next') ed.page = Math.min(pages, ed.page + 1);
  else ed.page = clamp(Number(p) || 1, 1, pages);
  render();
  try{ const el = $('.editor-toolbar'); if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){}
}

/* ---------------------------------------------------------------
   5. 重命名/其他小工具（由事件层调用）
   --------------------------------------------------------------- */
function quickListFromWrong(){
  openBuilder({ mode: 'new', source: 'wrong' });
}
function quickListFromFav(){
  openBuilder({ mode: 'new', source: 'fav' });
}
