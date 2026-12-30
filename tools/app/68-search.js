/* ==================================================================
   68-search.js — 题库检索（跨课程检索、标签筛选、勾选建列表/加入列表）
   ================================================================== */
'use strict';

const SEARCH_PAGE_SIZE = 20;
function ensureSearchState(){
  if (!state.search) state.search = {};
  const s = state.search;
  if (!Array.isArray(s.tags)) s.tags = [];
  if (!s.picked || typeof s.picked !== 'object') s.picked = {};
  if (!s.scope) s.scope = 'course';
  if (!s.tagMode) s.tagMode = 'any';
  if (!s.page) s.page = 1;
  return s;
}
function searchActive(){
  const s = ensureSearchState();
  return !!(String(s.query || '').trim() || (s.tags && s.tags.length));
}
function searchResultList(){
  const s = ensureSearchState();
  if (!searchActive()) return [];
  return searchAll(s.scope, s.query, s.type, s.tags, s.tagMode);
}
function searchSelectedKeys(){
  return Object.keys(ensureSearchState().picked || {}).filter(validKey);
}
function searchRowHtml(q){
  const s = ensureSearchState();
  const d = dirOf(q), c = courseOf(q);
  const picked = !!s.picked[q.key];
  const hidden = isDirHidden(q.course, q.dir);
  return `<article class="search-result-row ${picked ? 'selected' : ''}" data-search-key="${esc(q.key)}">
    <label class="search-check" aria-label="选择第 ${esc(q.id)} 题"><input type="checkbox" data-search-pick="${esc(q.key)}" ${picked ? 'checked' : ''}></label>
    <div class="search-result-main">
      <div class="search-result-stem">${rich(q.stem || q.id)}</div>
      <div class="search-result-meta">
        ${typeBadgeFor(q)}
        ${s.scope === 'all' ? `<span class="chip subtle">${esc(c.short)}</span>` : ''}
        <span class="chip subtle">${esc(d.short || d.name)}</span>
        ${q.topic ? `<span class="tiny">${esc(q.topic)}</span>` : ''}
        ${isWrongBook(q.key) ? '<span class="chip bad">错题</span>' : ''}
        ${S.fav[q.key] ? '<span class="chip purple">收藏</span>' : ''}
        ${hidden ? '<span class="chip warn">已屏蔽方向</span>' : ''}
        <span class="tiny mono">${esc(q.id)}</span>
      </div>
    </div>
    <div class="search-result-actions">
      <button type="button" class="btn sm ghost" data-act="open-question" data-key="${esc(q.key)}">${icon('eye', 'sm')} 查看</button>
      ${currentListScope() ? `<button type="button" class="btn sm secondary" data-act="search-add-one" data-key="${esc(q.key)}">${icon('plus', 'sm')} 加入当前列表</button>` : ''}
    </div>
  </article>`;
}
function searchResultsHtml(){
  const s = ensureSearchState();
  if (!searchActive()){
    return `<div class="empty-state">
      <div class="empty-illus" aria-hidden="true">${icon('search', 'lg')}</div>
      <div class="empty-title">搜一搜题库</div>
      <div class="empty-desc">输入关键词或点选标签；勾选后可组成列表${currentListScope() ? '，或加入当前列表' : ''}。</div>
      <div class="empty-actions"><button type="button" class="btn secondary" data-act="search-focus">${icon('search')} 聚焦搜索框</button><button type="button" class="btn ghost" data-act="search-suggest" data-q="神经网络">试试「神经网络」</button></div>
    </div>`;
  }
  const all = searchResultList();
  if (!all.length){
    return `<div class="empty-state">
      <div class="empty-illus" aria-hidden="true">${icon('filter', 'lg')}</div>
      <div class="empty-title">没有找到匹配的题目</div>
      <div class="empty-desc">换个关键词，或调整范围、题型与标签。</div>
      <div class="empty-actions"><button type="button" class="btn primary" data-act="search-clear">${icon('refresh')} 清除检索条件</button></div>
    </div>`;
  }
  const pages = Math.max(1, Math.ceil(all.length / SEARCH_PAGE_SIZE));
  s.page = clamp(Number(s.page) || 1, 1, pages);
  const start = (s.page - 1) * SEARCH_PAGE_SIZE;
  const shown = all.slice(start, start + SEARCH_PAGE_SIZE);
  const picked = searchSelectedKeys();
  const pickedCount = picked.length;
  const allPage = shown.length > 0 && shown.every(q => s.picked[q.key]);
  const cur = currentListScope();
  return `<div class="search-meta">
      <span>找到 <b>${fmtInt(all.length)}</b> 题${all.length > SEARCH_PAGE_SIZE ? ' · 每页 ' + SEARCH_PAGE_SIZE + ' 题' : ''}</span>
      <label class="check-inline"><input type="checkbox" data-search-pick-page="1" ${allPage ? 'checked' : ''}> 全选本页（${shown.length} 题）</label>
    </div>
    <div class="search-result-list">${shown.map(searchRowHtml).join('')}</div>
    ${pagerHtml('search', s.page, pages, all.length, start, start + shown.length, SEARCH_PAGE_SIZE)}
    <div class="search-selected-bar ${pickedCount ? 'show' : ''}" data-testid="search-selected-bar">
      <span class="manage-count">已选 <b>${pickedCount}</b> 题</span>
      <div class="manage-actions">
        <button type="button" class="btn sm primary" data-act="search-new-list" ${pickedCount ? '' : 'disabled'}>${icon('layers', 'sm')} 用所选新建列表</button>
        ${cur ? `<button type="button" class="btn sm secondary" data-act="search-add-current" ${pickedCount ? '' : 'disabled'}>${icon('plus', 'sm')} 加入当前列表「${esc(cur.name)}」</button>` : ''}
        ${pickedCount ? `<button type="button" class="btn sm ghost" data-act="search-clear-picked">清空选择</button>` : ''}
      </div>
    </div>`;
}
function paintSearchResults(){
  if (view !== 'search') return;
  const el = $('#searchResults');
  if (el) el.innerHTML = searchResultsHtml();
}
function tplSearch(){
  const c = curCourse();
  const s = ensureSearchState();
  const scopeAll = s.scope === 'all';
  const tags = searchTagOptions(s.scope);
  const selectedTags = s.tags || [];
  const hist = (S.set.searchHistory || []).slice(0, 8);
  return `<div class="search-page" data-view-root="search">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="lists">${icon('chevron-left', 'sm')} 返回选题</button></div>
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">题库检索</h1>
        <p class="page-sub">按题干、解析、知识点或题号检索；勾选后可组成列表。</p>
      </div>
    </header>
    <section class="card search-toolbar">
      <div class="searchbar">
        <div class="search-field big">${icon('search')}<input class="search-input" id="searchInput" type="search" value="${esc(s.query || '')}" placeholder="搜题干、解析、知识点或题号" autocomplete="off" aria-label="搜索题目"></div>
        <button type="button" class="btn primary" data-act="search-go">${icon('search')} 搜索</button>
      </div>
      <div class="search-filters">
        <label class="field-inline"><span>范围</span><select class="select sm" id="searchScope" aria-label="检索范围"><option value="course" ${!scopeAll ? 'selected' : ''}>当前课程 · ${esc(c.short)}</option><option value="all" ${scopeAll ? 'selected' : ''}>全部课程 · ${ALLQ.length} 题</option></select></label>
        <label class="field-inline"><span>题型</span><select class="select sm" id="searchType" aria-label="题型">${SEARCH_TYPES.map(x => `<option value="${x[0]}" ${s.type === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>
        ${searchActive() ? `<button type="button" class="btn sm ghost" data-act="search-clear">${icon('refresh', 'sm')} 清除条件</button>` : ''}
      </div>
      ${hist.length ? `<div class="search-hist"><span class="searchhist-label">最近搜索</span>${hist.map(x => `<button type="button" class="chip chip-button" data-act="search-quick" data-q="${esc(x)}">${esc(x)}</button>`).join('')}<button type="button" class="text-link small" data-act="search-history-clear">清空</button></div>` : ''}
      <div class="tagfilter">
        <div class="tf-head">
          <div class="tf-title"><b>按标签筛选</b>${selectedTags.length ? `<span class="muted tiny">已选 ${selectedTags.length}</span>` : ''}</div>
          <div class="tf-tools">
            <div class="segmented" role="group" aria-label="标签匹配方式">
              <button type="button" class="seg ${s.tagMode === 'any' ? 'on' : ''}" data-act="search-tag-mode" data-mode="any">任一标签</button>
              <button type="button" class="seg ${s.tagMode === 'all' ? 'on' : ''}" data-act="search-tag-mode" data-mode="all">同时满足</button>
            </div>
            ${selectedTags.length ? `<button type="button" class="btn sm ghost" data-act="search-tag-clear">清空标签</button>` : ''}
          </div>
        </div>
        <div class="tag-cloud">${tags.map(x => `<button type="button" class="tag-chip ${selectedTags.indexOf(x.t) >= 0 ? 'on' : ''}" data-act="search-tag" data-tag="${esc(x.t)}">${esc(x.t)} <small>${x.n}</small></button>`).join('') || '<span class="muted tiny">暂无标签</span>'}</div>
      </div>
    </section>
    <div id="searchResults" class="search-results">${searchResultsHtml()}</div>
  </div>`;
}

/* ---- 检索动作 ---- */
function searchGo(){
  const s = ensureSearchState();
  const el = $('#searchInput');
  if (el) s.query = el.value.trim();
  s.submitted = true;
  s.page = 1;
  if (s.query){
    const arr = (S.set.searchHistory || []).filter(x => x !== s.query);
    arr.unshift(s.query);
    S.set.searchHistory = arr.slice(0, 8);
    save(true);
  }
  render();
  try{ window.scrollTo(0, 0); }catch(e){}
}
function searchInputChanged(val){
  const s = ensureSearchState();
  s.query = String(val || '').trim();
  s.page = 1;
  paintSearchResults();
}
function searchQuick(q){
  const s = ensureSearchState();
  s.query = q; s.page = 1; s.submitted = true;
  const arr = (S.set.searchHistory || []).filter(x => x !== q);
  arr.unshift(q);
  S.set.searchHistory = arr.slice(0, 8);
  save(true);
  render();
}
function searchClear(){
  const s = ensureSearchState();
  s.query = ''; s.tags = []; s.type = ''; s.page = 1; s.picked = {}; s.submitted = false;
  render();
}
function searchToggleTag(tag){
  const s = ensureSearchState();
  const i = s.tags.indexOf(tag);
  if (i >= 0) s.tags.splice(i, 1); else s.tags.push(tag);
  s.page = 1; s.submitted = true;
  render();
}
function searchClearTags(){
  const s = ensureSearchState();
  s.tags = []; s.page = 1;
  render();
}
function searchTagMode(mode){
  const s = ensureSearchState();
  s.tagMode = mode === 'all' ? 'all' : 'any';
  s.page = 1;
  render();
}
function searchClearHistory(){
  S.set.searchHistory = [];
  save(true);
  render();
}
function searchGotoPage(p){
  const s = ensureSearchState();
  const all = searchResultList();
  const pages = Math.max(1, Math.ceil(all.length / SEARCH_PAGE_SIZE));
  if (p === 'prev') s.page = Math.max(1, s.page - 1);
  else if (p === 'next') s.page = Math.min(pages, s.page + 1);
  else s.page = clamp(Number(p) || 1, 1, pages);
  paintSearchResults();
  try{ const el = $('#searchResults'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){}
}
function searchSelectedCount(){ return searchSelectedKeys().length; }
function searchPickOne(key, checked){
  const s = ensureSearchState();
  if (checked) s.picked[key] = 1; else delete s.picked[key];
  paintSearchResults();
}
function searchPickPage(checked){
  const s = ensureSearchState();
  const all = searchResultList();
  const pages = Math.max(1, Math.ceil(all.length / SEARCH_PAGE_SIZE));
  s.page = clamp(s.page, 1, pages);
  const start = (s.page - 1) * SEARCH_PAGE_SIZE;
  all.slice(start, start + SEARCH_PAGE_SIZE).forEach(q => { if (checked) s.picked[q.key] = 1; else delete s.picked[q.key]; });
  paintSearchResults();
}
function searchClearPicked(){
  ensureSearchState().picked = {};
  paintSearchResults();
}
function searchAddOne(key){
  const list = currentListScope();
  if (!list){ notify('当前是动态范围，先切到自建/默认列表，或用所选新建列表', 'info'); return; }
  if (!validKey(key)) return;
  if (list.keys.indexOf(key) >= 0){ notify('这道题已经在当前列表里了', 'info'); return; }
  updateListKeys(list, list.keys.concat([key]));
  notify('已加入当前列表「' + list.name + '」', 'success', { duration: 1600 });
  paintSearchResults();
}
function searchAddSelected(){
  const list = currentListScope();
  if (!list){ notify('当前是动态范围，先切到自建/默认列表，或用所选新建列表', 'info'); return; }
  const keys = searchSelectedKeys();
  if (!keys.length){ notify('请先勾选题目', 'info'); return; }
  const existing = new Set(list.keys);
  const add = keys.filter(k => !existing.has(k));
  if (!add.length){ notify('所选题目都已经在当前列表里了', 'info'); return; }
  updateListKeys(list, list.keys.concat(add));
  ensureSearchState().picked = {};
  save(true);
  notify('已把 ' + add.length + ' 题加入当前列表「' + list.name + '」' + (add.length < keys.length ? '（跳过 ' + (keys.length - add.length) + ' 道重复题）' : ''), 'success', { duration: 2200 });
  paintSearchResults();
}
function searchNewList(){
  const keys = searchSelectedKeys();
  if (!keys.length){ notify('请先勾选题目', 'info'); return; }
  const name = uniqueListName('检索选题 · ' + fmtDate() + ' · ' + keys.length + ' 题');
  const m = currentMode();
  const list = createListFromKeys(keys, name, { source: 'manual', switchTo: true, mode: m });
  if (!list){ notify('创建失败', 'error'); return; }
  ensureSearchState().picked = {};
  state.mode = m;
  save(true);
  go('practice', { flash: '已用检索到的 ' + keys.length + ' 道题创建列表「' + list.name + '」。' });
  notify('已创建列表「' + list.name + '」', 'success', { duration: 1800 });
}
function searchFocus(){
  const el = $('#searchInput');
  if (el){ el.focus(); try{ el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }catch(e){} }
}
