/* ==================================================================
   66-workspace.js — V2.5 统一列表工作区（编辑 / 新建）与添加题目选择器
   ------------------------------------------------------------------
   · 全屏、隐藏上下导航；顶部筛选（可折叠）、底部操作；连续虚拟列表
   · 编辑/新建都维护一份草稿；显式保存；保存前清筛选并总览；空列表禁止保存
   · “来源”按包含关系：题目是否属于某动态范围（错题/收藏/薄弱/未刷）或某用户列表
   · 新增：进入同样带筛选的候选列表，底部全选/反选/确定添加
   ================================================================== */
'use strict';

const WS_ROW_EST = 100;   // 初始估算行高（含间距），测量后以真实高度为准
const WS_ROW_GAP = 6;
const WS_WINDOW = 20;
const WS_AUTO_MAX = 100;
let wsQueryTimer = null;
const WS_TAG_META = new Set(['睿科','参考资料','居白多','居白多整理','无答案补充','文档补充','文档补充2','doc2','乐学题库','回忆重构','章节练习','Office','单选','多选','判断','填空','计算','综合']);
function wsTagMeta(t){ return WS_TAG_META.has(t) || /^doc\d/i.test(String(t || '')); }
function wsIsMobile(){ return typeof window !== 'undefined' && window.innerWidth <= 719; }

function wsDefaultState(list){
  const edit = !!list;
  return {
    mode: edit ? 'edit' : 'new',
    listId: edit ? list.id : null,
    name: edit ? list.name : '新列表',
    origName: edit ? list.name : '新列表',
    keys: edit ? (list.keys || []).slice() : [],
    origKeys: edit ? (list.keys || []).slice() : [],
    selected: {}, q: '', source: 'all', course: 'all', dir: '', type: '', status: '',
    tags: [], tagQuery: '', tagShowAll: false,
    andOr: 'and', sort: 'list', filterOpen: !wsIsMobile(), overview: false, _qApplied: '', _viewKeys: []
  };
}
function wsPickerState(init){
  init = init || {};
  const c = curCourse();
  const o = {
    mode: init.mode === 'search' ? 'search' : 'add',
    selected: {}, q: '', source: 'all', course: (c && c.id) || 'all', dir: '', type: '', status: '',
    tags: [], tagQuery: '', tagShowAll: false,
    andOr: 'and', sort: 'list',
    filterOpen: (init.filterOpen !== undefined ? !!init.filterOpen : (init.mode === 'search' || !wsIsMobile())),
    overview: false, _qApplied: '', _viewKeys: []
  };
  Object.keys(init).forEach(k => { if (k !== 'selected' && k !== 'tags' && k !== 'mode') o[k] = init[k]; });
  if (init.selected) o.selected = Object.assign({}, init.selected);
  if (Array.isArray(init.tags)) o.tags = init.tags.slice();
  o._qApplied = String(o.q || '');
  return o;
}
function wsSearchState(init){ return wsPickerState(Object.assign({ mode: 'search', filterOpen: true }, init || {})); }
function wsKind(){ return (view === 'builder' || view === 'search') ? 'pick' : 'edit'; }
function wsObj(kind){ return kind === 'pick' ? state.picker : state.ws; }
function wsFilterActive(o){
  if (!o) return false;
  return !!(String(o.q || '').trim() || o.source !== 'all' || o.course !== 'all' || o.dir || o.type || o.status || (o.tags && o.tags.length) || o.sort !== 'list');
}
function wsClearFilters(o, keepOpen){
  o.q = ''; o.source = 'all'; o.course = 'all'; o.dir = ''; o.type = ''; o.status = ''; o.sort = 'list'; o.andOr = 'and'; o.tags = []; o.tagQuery = ''; o.tagShowAll = false; o._qApplied = '';
  if (!keepOpen) o.filterOpen = false;
}
function wsSourceSet(source, excludeId){
  if (!source || source === 'all') return null;
  if (source.indexOf('list:') === 0){
    const l = listById(source.slice(5));
    return new Set(l ? listValidKeys(l) : []);
  }
  const out = new Set();
  if (source === 'wrong'){
    Object.keys(S.progress || {}).forEach(k => { if (S.progress[k] && S.progress[k].wrongBook) out.add(k); });
  } else if (source === 'fav'){
    Object.keys(S.fav || {}).forEach(k => { if (S.fav[k]) out.add(k); });
  } else if (source === 'weak'){
    ALLQ.forEach(q => { const w = weakInfo(q.key); if (w && w.isWeak) out.add(q.key); });
  } else if (source === 'unseen'){
    ALLQ.forEach(q => { if (!isDone(q.key)) out.add(q.key); });
  }
  return out;
}
function wsDirOptions(course){
  const arr = [];
  COURSES.forEach(c => {
    if (course !== 'all' && c.id !== course) return;
    (c.dirs || []).filter(d => !d.pseudo).forEach(d => arr.push({ value: c.id + '|' + d.k, label: c.short + ' · ' + (d.short || d.name) }));
  });
  return arr;
}
function wsSourceOptions(excludeId){
  const arr = [
    { value: 'all', label: '全部题目' },
    { value: 'wrong', label: '错题' },
    { value: 'fav', label: '收藏' },
    { value: 'weak', label: '薄弱点' },
    { value: 'unseen', label: '未刷题' }
  ];
  S.lists.forEach(l => { if (l.id !== excludeId && listVisibleForHistory(l)) arr.push({ value: 'list:' + l.id, label: '列表 · ' + l.name }); });
  return arr;
}
function wsCountText(kind, o){
  const keys = o._viewKeys || [];
  if (kind === 'pick') return '找到 ' + fmtInt(keys.length) + ' 题';
  const total = (state.ws && state.ws.keys || []).filter(validKey).length;
  if (o.overview) return '总览 · 共 ' + fmtInt(keys.length) + ' 题';
  if (wsFilterActive(o)) return '筛选出 ' + fmtInt(keys.length) + ' / ' + fmtInt(total) + ' 题';
  return '共 ' + fmtInt(keys.length) + ' 题';
}
function wsFilterSummary(o){
  if (!wsFilterActive(o)) return '未筛选';
  let n = 0;
  if (String(o.q || '').trim()) n++;
  if (o.source !== 'all') n++;
  if (o.course !== 'all') n++;
  if (o.dir) n++;
  if (o.type) n++;
  if (o.status) n++;
  if (o.sort !== 'list') n++;
  if (o.tags && o.tags.length) n++;
  return '已筛选 ' + n + ' 项';
}
function wsFilterHtml(o, kind){
  const pre = kind === 'pick' ? 'wsPick' : 'ws';
  const sourceOpts = wsSourceOptions(state.ws ? state.ws.listId : null);
  const dirOpts = wsDirOptions(o.course);
  const typeOpts = TYPE_ORDER.filter(t => TYPE_LABEL[t]);
  const sel = (v, cur) => v === cur ? 'selected' : '';
  const qId = pre + 'Query';
  const active = wsFilterActive(o);
  const resultN = (o._viewKeys || []).length;
  return `<div class="ws-filter">
    <button type="button" class="ws-filter-toggle ${active ? 'has-active' : ''}" data-act="ws-filter-toggle" aria-expanded="${!!o.filterOpen}">
      ${icon('filter', 'sm')} <span class="ws-filter-label">筛选题目</span><span class="ws-filter-summary">${esc(wsFilterSummary(o))}</span>${icon(o.filterOpen ? 'chevron-up' : 'chevron-down', 'sm')}
    </button>
    ${o.filterOpen ? `<div class="ws-filter-panel">
      <div class="ws-filter-mobile-head"><b>筛选题目</b><span class="tiny">结果 ${fmtInt(resultN)} 题</span><button type="button" class="btn sm ghost" data-act="ws-filter-collapse">收起</button></div>
      <div class="ws-filter-body">
      <div class="ws-filter-grid">
        <label class="field-inline"><span>关键词</span><input class="input" id="${qId}" type="search" data-ws-filter="q" value="${esc(o.q || '')}" placeholder="题干、解析、知识点、题号、标签" autocomplete="off"></label>
        <label class="field-inline"><span>来源（包含于）</span><select class="select" data-ws-filter="source">${sourceOpts.map(x => `<option value="${esc(x.value)}" ${sel(x.value, o.source)}>${esc(x.label)}</option>`).join('')}</select></label>
        <label class="field-inline"><span>课程</span><select class="select" data-ws-filter="course"><option value="all" ${sel('all', o.course)}>全部课程</option>${COURSES.map(c => `<option value="${esc(c.id)}" ${sel(c.id, o.course)}>${esc(c.short)}</option>`).join('')}</select></label>
        <label class="field-inline"><span>方向</span><select class="select" data-ws-filter="dir"><option value="" ${sel('', o.dir)}>全部方向</option>${dirOpts.map(x => `<option value="${esc(x.value)}" ${sel(x.value, o.dir)}>${esc(x.label)}</option>`).join('')}</select></label>
        <label class="field-inline"><span>题型</span><select class="select" data-ws-filter="type"><option value="" ${sel('', o.type)}>全部题型</option>${typeOpts.map(t => `<option value="${esc(t)}" ${sel(t, o.type)}>${esc(TYPE_LABEL[t])}</option>`).join('')}</select></label>
        <label class="field-inline"><span>状态</span><select class="select" data-ws-filter="status"><option value="" ${sel('', o.status)}>全部状态</option><option value="unseen" ${sel('unseen', o.status)}>未刷</option><option value="wrong" ${sel('wrong', o.status)}>错题 / 薄弱</option><option value="mastered" ${sel('mastered', o.status)}>已掌握</option><option value="fav" ${sel('fav', o.status)}>已收藏</option></select></label>
        <label class="field-inline"><span>排序</span><select class="select" data-ws-filter="sort"><option value="list" ${sel('list', o.sort)}>列表顺序</option><option value="balanced" ${sel('balanced', o.sort)}>薄弱优先</option><option value="wrongCount" ${sel('wrongCount', o.sort)}>错误次数</option><option value="recentWrong" ${sel('recentWrong', o.sort)}>最近错误</option><option value="mastery" ${sel('mastery', o.sort)}>掌握度从低到高</option><option value="dueReview" ${sel('dueReview', o.sort)}>到期复习优先</option><option value="difficulty" ${sel('difficulty', o.sort)}>难度从高到低</option><option value="type" ${sel('type', o.sort)}>按题型</option></select></label>
      </div>
      ${wsTagFieldHtml(kind, o)}
      <div class="ws-filter-foot">
        <div class="segmented" role="group" aria-label="条件组合方式">
          <button type="button" class="seg ${o.andOr === 'and' ? 'on' : ''}" data-act="ws-andor" data-andor="and" aria-pressed="${o.andOr === 'and'}">满足全部</button>
          <button type="button" class="seg ${o.andOr === 'or' ? 'on' : ''}" data-act="ws-andor" data-andor="or" aria-pressed="${o.andOr === 'or'}">满足任一</button>
        </div>
        <span class="tiny">来源＝题目包含于所选范围或列表；选用户列表即可并入当前列表</span>
        ${active ? `<button type="button" class="btn sm ghost" data-act="ws-clear-filter">${icon('refresh', 'sm')} 清除筛选</button>` : ''}
      </div>
      </div>
      <div class="ws-filter-mobile-apply"><button type="button" class="btn primary" data-act="ws-filter-collapse">查看筛选结果（${fmtInt(resultN)} 题）</button></div>
    </div>` : ''}
  </div>`;
}

function wsBaseKeys(kind, o){
  if (kind === 'pick') return ALLQ.map(q => q.key);
  return (state.ws && state.ws.keys || []).filter(validKey);
}
function wsNonTagConditions(o){
  const conds = [];
  const toks = String(o.q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (toks.length){
    conds.push(k => {
      const q = BY_KEY[k]; if (!q) return false;
      const d = dirOf(q);
      const hay = [q.id, q.stem, (q.options || []).join(' '), q.topic, q.explain || '', (q.tags || []).join(' '), d.name, d.short].join('\n').toLowerCase();
      return toks.every(t => hay.indexOf(t) >= 0);
    });
  }
  const src = wsSourceSet(o.source, state.ws ? state.ws.listId : null);
  if (src) conds.push(k => src.has(k));
  if (o.course !== 'all') conds.push(k => BY_KEY[k] && BY_KEY[k].course === o.course);
  if (o.dir){
    const idx = String(o.dir).indexOf('|');
    const cid = idx >= 0 ? o.dir.slice(0, idx) : '';
    const dk = idx >= 0 ? o.dir.slice(idx + 1) : o.dir;
    conds.push(k => BY_KEY[k] && BY_KEY[k].course === cid && BY_KEY[k].dir === dk);
  }
  if (o.type) conds.push(k => typeKeyOf(BY_KEY[k]) === o.type);
  if (o.status){
    conds.push(k => {
      if (o.status === 'unseen') return !isDone(k);
      if (o.status === 'wrong'){ const p = progressOf(k); return !!(p && (p.wrongBook || (p.wrong || 0) > 0)); }
      if (o.status === 'mastered'){ const p = progressOf(k); return !!(p && p.done && !p.wrongBook && (p.mastery || 0) >= 60); }
      if (o.status === 'fav') return !!S.fav[k];
      return true;
    });
  }
  return conds;
}
function wsPass(k, conds, andOr){
  return !conds.length || (andOr === 'or' ? conds.some(f => f(k)) : conds.every(f => f(k)));
}
function wsViewKeys(kind, o){
  const base = wsBaseKeys(kind, o);
  const conds = wsNonTagConditions(o);
  if (o.tags && o.tags.length){
    conds.push(k => {
      const qt = (BY_KEY[k] && BY_KEY[k].tags) || [];
      return o.andOr === 'or' ? o.tags.some(t => qt.indexOf(t) >= 0) : o.tags.every(t => qt.indexOf(t) >= 0);
    });
  }
  let keys = base.filter(k => wsPass(k, conds, o.andOr));
  if (o.sort && o.sort !== 'list') keys = sortedKeysBy(keys, o.sort);
  return keys;
}
function wsTagIndex(kind, o){
  const base = wsBaseKeys(kind, o);
  const conds = wsNonTagConditions(o);
  const pool = base.filter(k => wsPass(k, conds, o.andOr));
  const map = {};
  pool.forEach(k => {
    const q = BY_KEY[k]; if (!q) return;
    (q.tags || []).forEach(t => { if (t) map[t] = (map[t] || 0) + 1; });
  });
  return Object.keys(map).sort((a, b) => map[b] - map[a] || String(a).localeCompare(String(b), 'zh-Hans-CN')).map(t => ({ t, n: map[t], meta: wsTagMeta(t) }));
}
function wsTagOptionsHtml(kind, o){
  const idx = wsTagIndex(kind, o);
  const selected = o.tags || [];
  const q = String(o.tagQuery || '').trim().toLowerCase();
  let list = idx;
  if (q) list = list.filter(x => x.t.toLowerCase().indexOf(q) >= 0);
  else if (!o.tagShowAll) list = list.filter(x => !x.meta);
  const limit = q ? 500 : (o.tagShowAll ? 1000 : 18);
  const shown = list.slice(0, limit);
  const rest = list.length - shown.length;
  if (!idx.length) return '<span class="muted tiny">当前范围暂无标签</span>';
  if (!list.length) return '<span class="muted tiny">没有匹配的标签</span>';
  return shown.map(x => `<button type="button" class="tag-chip ws-tag-chip ${selected.indexOf(x.t) >= 0 ? 'on' : ''} ${x.meta ? 'meta' : ''}" data-act="ws-tag-toggle" data-tag="${esc(x.t)}">${esc(x.t)} <small>${x.n}</small>${x.meta ? '<em>内部</em>' : ''}</button>`).join('') + (rest > 0 ? `<span class="tiny ws-tag-more">还有 ${rest} 个，输入标签名搜索</span>` : '');
}
function wsTagFootHtml(kind, o){
  const idx = wsTagIndex(kind, o);
  const q = String(o.tagQuery || '').trim();
  if (q) return `<span class="tiny">在全部 ${fmtInt(idx.length)} 个标签中搜索「${esc(q)}」</span><button type="button" class="btn sm ghost" data-act="ws-tag-query-clear">清除标签搜索</button>`;
  if (o.tagShowAll) return `<span class="tiny">全部 ${fmtInt(idx.length)} 个标签（含内部标签）</span><button type="button" class="btn sm ghost" data-act="ws-tag-all">只看常用标签</button>`;
  return `<span class="tiny">常用 ${Math.min(18, idx.filter(x => !x.meta).length)} 个，共 ${fmtInt(idx.length)} 个</span><button type="button" class="btn sm ghost" data-act="ws-tag-all">全部标签（含内部）</button>`;
}
function wsTagFieldHtml(kind, o){
  const selected = o.tags || [];
  const idx = wsTagIndex(kind, o);
  return `<div class="ws-tag-field">
    <div class="ws-tag-head"><b>标签</b><span class="tiny">${selected.length ? '已选 ' + selected.length : '可搜索全部 ' + fmtInt(idx.length) + ' 个'}</span></div>
    ${selected.length ? `<div class="ws-tag-selected">${selected.map(t => `<button type="button" class="tag-chip ws-tag-chip on" data-act="ws-tag-toggle" data-tag="${esc(t)}" aria-label="移除标签 ${esc(t)}">${esc(t)} ×</button>`).join('')}</div>` : ''}
    <input class="input ws-tag-search" id="wsTagSearch" data-ws-tag-search type="search" value="${esc(o.tagQuery || '')}" placeholder="搜索全部标签（${fmtInt(idx.length)} 个）" autocomplete="off" aria-label="搜索标签">
    <div class="ws-tag-options" id="wsTagOptions">${wsTagOptionsHtml(kind, o)}</div>
    <div class="ws-tag-foot" id="wsTagFoot">${wsTagFootHtml(kind, o)}</div>
  </div>`;
}
function wsRefreshTagField(kind){
  const o = wsObj(kind); if (!o) return;
  const opts = document.getElementById('wsTagOptions'); if (opts) opts.innerHTML = wsTagOptionsHtml(kind, o);
  const foot = document.getElementById('wsTagFoot'); if (foot) foot.innerHTML = wsTagFootHtml(kind, o);
}

function wsRowHtml(kind, key, idx, selected, auto){
  const q = BY_KEY[key]; if (!q) return '';
  const on = !!selected[key];
  const c = courseOf(q), d = dirOf(q);
  return `<label class="ws-row ${on ? 'on' : ''}">
    <input class="ws-check" type="checkbox" data-ws-check="${esc(key)}" ${on ? 'checked' : ''}>
    <span class="ws-row-index">${idx + 1}</span>
    <span class="ws-row-main"><span class="ws-row-stem"><span class="ws-stem-scroll">${rich(String(q.stem || q.id || ''))}</span></span>
      <span class="ws-row-meta">${typeBadgeFor(q)}<span class="chip subtle">${esc(c.short)}</span><span class="chip subtle">${esc(d.short || d.name)}</span>${q.topic ? `<span class="tiny">${esc(q.topic)}</span>` : ''}<button type="button" class="ws-row-view" data-act="open-question" data-key="${esc(key)}" aria-label="查看题目">${icon('eye', 'sm')} 查看</button></span>
    </span>
  </label>`;
}
function wsRowsHtml(kind, keys, selected, start, end, auto){
  let out = '';
  for (let i = start; i < end && i < keys.length; i++) out += wsRowHtml(kind, keys[i], i, selected, auto);
  return out;
}
function wsRowGapOf(o, key){
  const h = o && o._h && o._h[key];
  return h ? h : WS_ROW_EST;
}
function wsBuildPrefix(o, keys){
  const p = [0];
  for (let i = 0; i < keys.length; i++) p.push(p[i] + wsRowGapOf(o, keys[i]));
  o._prefix = p;
  return p;
}
function wsFindStart(prefix, y){
  let lo = 0, hi = prefix.length - 2;
  while (lo < hi){
    const mid = (lo + hi + 1) >> 1;
    if (prefix[mid] <= y) lo = mid; else hi = mid - 1;
  }
  return lo;
}
function wsVirtualHtml(kind, o, keys){
  if (!keys.length){
    o._auto = false;
    o._prefix = [0]; o._winStart = 0; o._winEnd = 0;
    return `<div class="ws-empty"><b>${kind === 'pick' ? '没有符合条件的题目' : '列表还是空的'}</b>${kind === 'pick' ? '换一个筛选条件，或清除筛选。' : '点下方“添加”，从题库里挑选题目。'}</div>`;
  }
  const selected = kind === 'pick' ? (state.picker ? state.picker.selected : {}) : (state.ws ? state.ws.selected : {});
  if (keys.length <= WS_AUTO_MAX){
    o._auto = true;
    o._prefix = null; o._winStart = 0; o._winEnd = keys.length;
    return `<div class="ws-vlist ws-auto" id="wsVList">
      <div class="ws-vrows" id="wsVRows">${wsRowsHtml(kind, keys, selected, 0, keys.length, true)}</div>
    </div>`;
  }
  o._auto = false;
  const prefix = wsBuildPrefix(o, keys);
  const total = prefix[keys.length];
  const end = Math.min(keys.length, WS_WINDOW);
  o._winStart = 0; o._winEnd = end;
  return `<div class="ws-vlist" id="wsVList">
    <div class="ws-vspacer" id="wsVTop" style="height:0px"></div>
    <div class="ws-vrows" id="wsVRows">${wsRowsHtml(kind, keys, selected, 0, end, false)}</div>
    <div class="ws-vspacer" id="wsVBottom" style="height:${Math.max(0, total - prefix[end])}px"></div>
  </div>`;
}
function wsMeasureVirtual(kind, o){
  if (!o || o._auto) return;
  const vl = document.getElementById('wsVList');
  if (!vl) return;
  const rows = Array.from(vl.querySelectorAll('.ws-row'));
  if (!rows.length) return;
  const keys = o._viewKeys || [];
  if (!o._h) o._h = {};
  let changed = false;
  rows.forEach(r => {
    const cb = r.querySelector('[data-ws-check]');
    if (!cb) return;
    const key = cb.getAttribute('data-ws-check');
    const hh = Math.ceil(r.getBoundingClientRect().height) + WS_ROW_GAP;
    if (o._h[key] !== hh){ o._h[key] = hh; changed = true; }
  });
  if (!changed) return;
  const prefix = wsBuildPrefix(o, keys);
  const total = prefix[keys.length] || 0;
  const start = o._winStart || 0;
  const end = Math.min(keys.length, start + rows.length);
  const top = document.getElementById('wsVTop');
  const bottom = document.getElementById('wsVBottom');
  if (top) top.style.height = prefix[start] + 'px';
  if (bottom) bottom.style.height = Math.max(0, total - prefix[end]) + 'px';
}
function wsAfterRender(){
  if (view !== 'editor' && view !== 'builder' && view !== 'search') return;
  const o = view === 'editor' ? state.ws : state.picker;
  if (!o) return;
  if (o._hW !== window.innerWidth){ o._h = {}; o._hW = window.innerWidth; }
  const kind = view === 'editor' ? 'edit' : 'pick';
  const measure = () => wsMeasureVirtual(kind, o);
  measure();
  requestAnimationFrame(measure);
  setTimeout(measure, 120);
}
let wsResizeTimer = null;
let wsResizeW = window.innerWidth;
window.addEventListener('resize', () => {
  // 只处理宽度变化（横竖屏/窗口宽度）；移动端软键盘只改变高度，
  // 若在这里 render，会把正在输入的 #wsPickQuery / #wsQuery 替换掉，导致键盘/输入弹窗自动收起。
  if (window.innerWidth === wsResizeW) return;
  clearTimeout(wsResizeTimer);
  wsResizeTimer = setTimeout(() => {
    if (window.innerWidth === wsResizeW) return;
    if (view !== 'editor' && view !== 'builder' && view !== 'search') return;
    const o = view === 'editor' ? state.ws : state.picker;
    if (!o) return;
    wsResizeW = window.innerWidth;
    o._h = {}; o._hW = window.innerWidth;
    render();
  }, 180);
});

function wsTopHtml(kind, o){
  if (kind === 'pick'){
    return `<div class="list-workspace-top">
      <button type="button" class="btn sm ghost ws-back" data-act="ws-pick-cancel">${icon('chevron-left', 'sm')} 返回</button>
      <div class="ws-title-wrap"><b class="ws-title-text">${o.mode === 'search' ? '题库检索' : '添加题目'}</b><span class="ws-count" id="wsCount">${esc(wsCountText(kind, o))}</span></div>
    </div>`;
  }
  return `<div class="list-workspace-top">
    <button type="button" class="btn sm ghost ws-back" data-act="ws-back">${icon('chevron-left', 'sm')} 返回</button>
    <div class="ws-title-wrap">
      <input class="ws-title-input" id="wsName" type="text" maxlength="40" value="${esc(o.name || '')}" placeholder="列表名称" aria-label="列表名称" autocomplete="off">
      <span class="ws-count" id="wsCount">${esc(wsCountText(kind, o))}</span>
    </div>
    <button type="button" class="btn sm primary ws-save-top" id="wsSave" data-act="ws-save">${o.overview ? '确认保存' : '保存'}</button>
  </div>`;
}
function wsBottomHtml(kind, o){
  const sel = Object.keys(o.selected || {}).filter(validKey).length;
  if (kind === 'pick'){
    if (o.mode === 'search'){
      const cur = currentListScope();
      return `<div class="list-workspace-bottom ws-search-bottom">
        <button type="button" class="btn sm secondary" data-act="ws-select-all">全选</button>
        <button type="button" class="btn sm secondary" data-act="ws-invert">反选</button>
        <span class="ws-sel-count" id="wsSelCount">已选 ${sel}</span>
        <span class="ws-grow"></span>
        ${sel ? `<button type="button" class="btn sm ghost" data-act="ws-search-clear">清空选择</button>` : ''}
        ${cur ? `<button type="button" class="btn sm secondary" id="wsSearchAdd" data-act="ws-search-add-current" ${sel ? '' : 'disabled'}>加入当前列表</button>` : ''}
        <button type="button" class="btn sm primary" id="wsSearchNew" data-act="ws-search-new-list" ${sel ? '' : 'disabled'}>用所选新建列表</button>
        <button type="button" class="btn sm ghost" data-act="ws-pick-cancel">返回</button>
      </div>`;
    }
    return `<div class="list-workspace-bottom">
      <button type="button" class="btn sm secondary" data-act="ws-select-all">全选</button>
      <button type="button" class="btn sm secondary" data-act="ws-invert">反选</button>
      <span class="ws-sel-count" id="wsSelCount">已选 ${sel}</span>
      <span class="ws-grow"></span>
      <button type="button" class="btn sm ghost" data-act="ws-pick-cancel">取消</button>
      <button type="button" class="btn sm primary" id="wsPickConfirm" data-act="ws-pick-confirm" ${sel ? '' : 'disabled'}>确定添加 (${sel})</button>
    </div>`;
  }
  return `<div class="list-workspace-bottom">
    <button type="button" class="btn sm secondary" data-act="ws-select-all">全选</button>
    <button type="button" class="btn sm secondary" data-act="ws-invert">反选</button>
    <button type="button" class="btn sm primary" data-act="ws-add">${icon('plus', 'sm')} 添加</button>
    <button type="button" class="btn sm danger" data-act="ws-remove-selected" ${sel ? '' : 'disabled'}>移除所选</button>
    <span class="ws-sel-count" id="wsSelCount">已选 ${sel}</span>
  </div>`;
}
function tplEditor(){
  const ws = state.ws;
  if (!ws){
    return `<div class="list-workspace" data-view-root="editor"><div class="list-workspace-top"><button type="button" class="btn sm ghost" data-go="lists">${icon('chevron-left', 'sm')} 返回选题</button></div><div class="ws-empty"><b>没有可编辑的列表</b>回到选题页新建或编辑一个列表。</div></div>`;
  }
  if (ws.mode === 'edit' && !listById(ws.listId)){
    return `<div class="list-workspace" data-view-root="editor"><div class="list-workspace-top"><button type="button" class="btn sm ghost" data-go="lists">${icon('chevron-left', 'sm')} 返回选题</button></div><div class="ws-empty"><b>这个列表可能已被删除</b>回到选题页选择其他列表。</div></div>`;
  }
  const keys = wsViewKeys('edit', ws);
  ws._viewKeys = keys;
  return `<div class="list-workspace" data-view-root="editor">
    ${wsTopHtml('edit', ws)}
    <div class="list-workspace-body"><div class="list-workspace-inner">
      ${wsFilterHtml(ws, 'edit')}
      <div class="ws-summary"><span id="wsSummary">${esc(wsCountText('edit', ws))}</span>${ws.overview ? `<span>已清除筛选 · 请确认全部题目后保存</span>` : ''}</div>
      ${wsVirtualHtml('edit', ws, keys)}
    </div></div>
    ${wsBottomHtml('edit', ws)}
  </div>`;
}
function wsSearchHistoryHtml(o){
  if (!o || o.mode !== 'search') return '';
  const hist = (S.set.searchHistory || []).slice(0, 8);
  if (!hist.length) return '';
  return `<div class="ws-search-hist"><span class="tiny">最近搜索</span>${hist.map(q => `<button type="button" class="chip chip-button" data-act="ws-search-history" data-q="${esc(q)}">${esc(q)}</button>`).join('')}<button type="button" class="text-link small" data-act="ws-search-history-clear">清空</button></div>`;
}
function wsPickerHtml(root){
  const pk = state.picker;
  if (!pk){
    return `<div class="list-workspace" data-view-root="${root}"><div class="list-workspace-top"><button type="button" class="btn sm ghost" data-act="ws-pick-cancel">${icon('chevron-left', 'sm')} 返回</button></div><div class="ws-empty"><b>没有可添加的候选题目</b>请从编辑页点击“添加”。</div></div>`;
  }
  const keys = wsViewKeys('pick', pk);
  pk._viewKeys = keys;
  const isSearch = root === 'search';
  return `<div class="list-workspace" data-view-root="${root}">
    ${wsTopHtml('pick', pk)}
    <div class="list-workspace-body"><div class="list-workspace-inner">
      ${wsFilterHtml(pk, 'pick')}
      ${isSearch ? wsSearchHistoryHtml(pk) : ''}
      <div class="ws-summary"><span id="wsSummary">${esc(wsCountText('pick', pk))}</span><span>${isSearch ? '勾选后可用所选新建列表，或加入当前列表' : '来源选用户列表即可并入；勾选后点“确定添加”'}</span></div>
      ${wsVirtualHtml('pick', pk, keys)}
    </div></div>
    ${wsBottomHtml('pick', pk)}
  </div>`;
}
function tplBuilder(){ return wsPickerHtml('builder'); }
function tplSearchWorkspace(){
  if (!state.picker || state.picker.mode !== 'search') state.picker = wsSearchState();
  return wsPickerHtml('search');
}
function openEditor(listId, opts){
  const l = listById(listId) || getCurrentList();
  if (!l){ notify('还没有列表', 'warn'); return; }
  state.ws = wsDefaultState(l);
  state.editor = state.ws;
  state.picker = null;
  go('editor');
}
function openNewList(){
  state.ws = wsDefaultState(null);
  state.editor = state.ws;
  state.picker = null;
  go('editor');
}
function openAddPicker(){
  if (!state.ws){
    const target = getCurrentList();
    if (target){ state.ws = wsDefaultState(target); state.editor = state.ws; }
    else { notify('请先新建或编辑一个列表', 'warn'); return; }
  }
  state.picker = wsPickerState({ mode: 'add' });
  state.editor = state.ws;
  go('builder');
}
function openBuilder(opts){
  opts = opts || {};
  if (opts.mode === 'add'){
    const target = listById(opts.listId) || (state.ws && state.ws.listId ? listById(state.ws.listId) : null) || getCurrentList();
    if (!target){ notify('找不到要添加题目的列表', 'warn'); return; }
    if (!state.ws || state.ws.listId !== target.id){
      state.ws = wsDefaultState(target);
      state.editor = state.ws;
    }
    openAddPicker();
    return;
  }
  openNewList();
}
function wsIsDirty(ws){
  if (!ws) return false;
  if (ws.mode === 'new') return ws.keys.length > 0 || String(ws.name || '').trim() !== '新列表';
  return ws.name !== ws.origName || JSON.stringify(ws.keys) !== JSON.stringify(ws.origKeys);
}
function wsBack(){
  const ws = state.ws;
  if (!ws){ state.editor = null; go('lists'); return; }
  const leave = () => { state.ws = null; state.editor = null; state.picker = null; go('lists'); };
  if (!wsIsDirty(ws)){ leave(); return; }
  confirmDialog({
    title: '放弃未保存的修改？',
    sub: ws.mode === 'new' ? '新建列表尚未保存' : '当前列表的修改尚未保存',
    body: '<div class="confirm-warn">' + icon('alert') + ' 返回后，本次的名称、题目与顺序修改都会丢失；原列表不会被改动。</div>',
    okLabel: '放弃修改',
    danger: true,
    onOk: leave
  });
}
function wsSave(){
  const ws = state.ws;
  if (!ws) return;
  if (!ws.keys.filter(validKey).length){ notify('列表为空，至少添加 1 题后再保存', 'warn', { duration: 2400 }); return; }
  if (wsFilterActive(ws) && !ws.overview){
    wsClearFilters(ws);
    ws.overview = true;
    notify('已清除筛选，请总览全部 ' + fmtInt(ws.keys.filter(validKey).length) + ' 题后再次保存', 'info', { duration: 2800 });
    render();
    return;
  }
  const name = String(ws.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!name){ notify('请填写列表名称', 'warn'); return; }
  if (S.lists.some(l => l.id !== ws.listId && l.name === name)){ notify('已有同名列表「' + name + '」，请换一个名称', 'warn', { duration: 2400 }); return; }
  if (ws.mode === 'new'){
    const finalName = name === '新列表' ? uniqueListName('新列表') : name;
    const list = createListFromKeys(ws.keys, finalName, { source: 'manual', switchTo: true });
    if (!list){ notify('保存失败：没有可用的题目', 'error'); return; }
    state.ws = null; state.editor = null; state.picker = null;
    go('lists', { flash: '已新建列表「' + list.name + '」，共 ' + fmtInt(list.keys.length) + ' 题。' });
    return;
  }
  const l = listById(ws.listId);
  if (!l){ notify('列表不存在，可能已被删除', 'warn'); state.ws = null; state.editor = null; go('lists'); return; }
  l.name = name;
  l.updatedAt = Date.now();
  l.customized = true;
  updateListKeys(l, ws.keys);
  save(true);
  state.ws = null; state.editor = null; state.picker = null;
  go('lists', { flash: '已保存列表「' + name + '」，共 ' + fmtInt(listValidKeys(l).length) + ' 题。' });
}
function wsPickConfirm(){
  const ws = state.ws, pk = state.picker;
  if (!ws || !pk) return;
  const chosen = ALLQ.map(q => q.key).filter(k => pk.selected[k] && validKey(k));
  if (!chosen.length){ notify('请先勾选要添加的题目', 'info'); return; }
  const have = new Set(ws.keys);
  const added = chosen.filter(k => !have.has(k));
  const skipped = chosen.length - added.length;
  ws.keys = ws.keys.concat(added);
  ws.selected = {};
  ws.overview = false;
  state.picker = null;
  go('editor');
  if (added.length) notify('已添加 ' + fmtInt(added.length) + ' 题' + (skipped ? '（跳过 ' + skipped + ' 题已在列表中）' : ''), 'success', { duration: 2000 });
  else notify('所选题目已在列表中', 'info', { duration: 1800 });
}
function openSearchPicker(init){
  if (!state.picker || state.picker.mode !== 'search') state.picker = wsSearchState(init || {});
  else if (init) Object.assign(state.picker, init);
  go('search');
}
function wsRecordSearch(q){
  q = String(q || '').trim();
  if (!q) return;
  const arr = (S.set.searchHistory || []).filter(x => x !== q);
  arr.unshift(q);
  S.set.searchHistory = arr.slice(0, 8);
  save(true);
}
function wsSearchClear(){
  const o = state.picker; if (!o) return;
  o.selected = {};
  render();
}
function wsSearchNewList(){
  const o = state.picker;
  if (!o || o.mode !== 'search') return;
  const keys = wsBaseKeys('pick', o).filter(k => o.selected[k]);
  if (!keys.length){ notify('请先勾选题目', 'info'); return; }
  const name = uniqueListName('检索选题 · ' + fmtDate() + ' · ' + keys.length + ' 题');
  const m = currentMode();
  const list = createListFromKeys(keys, name, { source: 'manual', switchTo: true, mode: m });
  if (!list){ notify('创建失败', 'error'); return; }
  state.picker = null;
  state.mode = m;
  save(true);
  go('practice', { flash: '已用检索到的 ' + keys.length + ' 道题创建列表「' + list.name + '」。' });
  notify('已创建列表「' + list.name + '」', 'success', { duration: 1800 });
}
function wsSearchAddCurrent(){
  const o = state.picker;
  if (!o || o.mode !== 'search') return;
  const list = currentListScope();
  if (!list){ notify('当前是动态范围，请先切到用户列表，或用所选新建列表', 'info'); return; }
  const keys = wsBaseKeys('pick', o).filter(k => o.selected[k]);
  if (!keys.length){ notify('请先勾选题目', 'info'); return; }
  const existing = new Set(list.keys);
  const add = keys.filter(k => !existing.has(k));
  if (!add.length){ notify('所选题目都已经在当前列表里了', 'info'); return; }
  updateListKeys(list, list.keys.concat(add));
  o.selected = {};
  save(true);
  render();
  notify('已把 ' + add.length + ' 题加入当前列表「' + list.name + '」' + (add.length < keys.length ? '（跳过 ' + (keys.length - add.length) + ' 道重复题）' : ''), 'success', { duration: 2200 });
}
function wsPickCancel(){
  const o = state.picker;
  state.picker = null;
  if (o && o.mode === 'search') go('lists'); else go('editor');
}
function wsToggleAll(kind, invert){
  const o = wsObj(kind);
  if (!o) return;
  const keys = o._viewKeys || [];
  keys.forEach(k => { if (invert) { if (o.selected[k]) delete o.selected[k]; else o.selected[k] = 1; } else o.selected[k] = 1; });
  if (o._auto){
    // 短列表不走虚拟 window 重绘，必须同步可见行的 checkbox / 选中样式
    document.querySelectorAll('.ws-row').forEach(row => {
      const cb = row.querySelector('[data-ws-check]');
      if (!cb) return;
      const on = !!o.selected[cb.getAttribute('data-ws-check')];
      cb.checked = on;
      row.classList.toggle('on', on);
    });
  } else {
    wsRenderWindow(kind, o, false);
  }
  wsUpdateCounts(kind);
}
function wsRemoveSelected(){
  const ws = state.ws;
  if (!ws) return;
  const keys = Object.keys(ws.selected || {}).filter(k => ws.keys.indexOf(k) >= 0);
  if (!keys.length){ notify('请先勾选要移除的题目', 'info'); return; }
  confirmDialog({
    title: '从列表移除 ' + keys.length + ' 题？',
    sub: '只从当前列表移除，不删除题库；保存前可返回取消',
    body: '<div class="confirm-warn">' + icon('alert') + ' 仅影响这个列表的题目；作答统计、错题、笔记与日志保留。</div>',
    okLabel: '移除 ' + keys.length + ' 题',
    danger: true,
    onOk: () => {
      const set = new Set(keys);
      ws.keys = ws.keys.filter(k => !set.has(k));
      ws.selected = {};
      ws.overview = false;
      render();
      notify('已移除 ' + keys.length + ' 题（保存后生效）', 'success', { duration: 1800 });
    }
  });
}
function wsUpdateCounts(kind){
  const o = wsObj(kind);
  if (!o) return;
  const keys = o._viewKeys || [];
  const sel = Object.keys(o.selected || {}).filter(validKey).length;
  const c = document.getElementById('wsCount'); if (c) c.textContent = wsCountText(kind, o);
  const s = document.getElementById('wsSummary'); if (s) s.textContent = wsCountText(kind, o);
  const sc = document.getElementById('wsSelCount'); if (sc) sc.textContent = '已选 ' + sel;
  const pc = document.getElementById('wsPickConfirm');
  if (pc){ pc.disabled = !sel; pc.textContent = '确定添加 (' + sel + ')'; }
  const sv = document.getElementById('wsSave');
  if (sv) sv.textContent = o.overview ? '确认保存' : '保存';
  const rm = document.querySelector('[data-act="ws-remove-selected"]');
  if (rm) rm.disabled = !sel;
  const sn = document.getElementById('wsSearchNew'); if (sn) sn.disabled = !sel;
  const sa = document.getElementById('wsSearchAdd'); if (sa) sa.disabled = !sel;
}
function wsRenderWindow(kind, o, reset){
  const vl = document.getElementById('wsVList');
  if (!vl || !o || o._auto) return;
  const keys = o._viewKeys || [];
  const n = keys.length;
  if (!n) return;
  const selected = kind === 'pick' ? (state.picker ? state.picker.selected : {}) : (state.ws ? state.ws.selected : {});
  const prefix = wsBuildPrefix(o, keys);
  const total = prefix[n];
  let start;
  if (reset){
    start = 0; vl.scrollTop = 0;
  } else {
    start = wsFindStart(prefix, vl.scrollTop);
  }
  start = Math.max(0, start - 3);
  let end = Math.min(n, start + WS_WINDOW);
  // 尽量填满视口 + 一屏缓冲（按估算高度；测量后会再校正）
  const need = (vl.clientHeight || 600) + 500;
  while (end < n && prefix[end] - prefix[start] < need && end - start < 36) end++;
  const rows = document.getElementById('wsVRows');
  const top = document.getElementById('wsVTop');
  const bottom = document.getElementById('wsVBottom');
  if (rows) rows.innerHTML = wsRowsHtml(kind, keys, selected, start, end, false);
  if (top) top.style.height = prefix[start] + 'px';
  if (bottom) bottom.style.height = Math.max(0, total - prefix[end]) + 'px';
  o._winStart = start; o._winEnd = end;
  wsMeasureVirtual(kind, o);
}
function wsOnScroll(e){
  if (!e || !e.target || e.target.id !== 'wsVList') return;
  const vl = e.target;
  const kind = wsKind();
  const o = wsObj(kind);
  if (!o || o._auto) return;
  const atBottom = vl.scrollTop + vl.clientHeight >= vl.scrollHeight - 4;
  wsRenderWindow(kind, o, false);
  if (atBottom){
    // 变高行测量后总高会变化：保持“到底”意图，避免一次滚动停在倒数一屏
    vl.scrollTop = vl.scrollHeight;
    wsMeasureVirtual(kind, o);
    vl.scrollTop = vl.scrollHeight;
  }
}

function wsSetFilter(kind, field, value){
  const o = wsObj(kind);
  if (!o) return;
  o[field] = value;
  if (field === 'course'){
    if (o.dir){
      const ok = wsDirOptions(o.course).some(x => x.value === o.dir);
      if (!ok) o.dir = '';
    }
  }
  o.overview = false;
  render();
}
function wsFocusQuery(kind){
  const id = kind === 'pick' ? 'wsPickQuery' : 'wsQuery';
  const el = document.getElementById(id);
  if (el){ try{ el.focus(); el.setSelectionRange(el.value.length, el.value.length); }catch(e){} }
}
function wsAfterQuery(kind, restoreFocus){
  const o = wsObj(kind);
  if (!o) return;
  o.overview = false;
  if (o._qApplied === o.q){ if (restoreFocus) wsFocusQuery(kind); return; }
  o._qApplied = o.q;
  render();
  if (restoreFocus) wsFocusQuery(kind);
}
function wsFindKindFromTarget(t){
  if (!t || !t.closest) return '';
  if (t.closest('.list-workspace[data-view-root="builder"]') || t.closest('.list-workspace[data-view-root="search"]')) return 'pick';
  if (t.closest('.list-workspace[data-view-root="editor"]')) return 'edit';
  return '';
}
document.addEventListener('click', e => {
  const t = e.target;
  if (!t || !t.closest) return;
  const actEl = t.closest('[data-act]');
  if (!actEl) return;
  const act = actEl.getAttribute('data-act');
  if (!act || act.indexOf('ws-') !== 0) return;
  const kind = wsFindKindFromTarget(t) || wsKind();
  if (act === 'ws-back'){ e.preventDefault(); wsBack(); return; }
  if (act === 'ws-save'){ e.preventDefault(); wsSave(); return; }
  if (act === 'ws-pick-cancel'){ e.preventDefault(); wsPickCancel(); return; }
  if (act === 'ws-pick-confirm'){ e.preventDefault(); wsPickConfirm(); return; }
  if (act === 'ws-add'){ e.preventDefault(); openAddPicker(); return; }
  if (act === 'ws-filter-toggle'){ e.preventDefault(); const o = wsObj(kind); if (o){ o.filterOpen = !o.filterOpen; render(); } return; }
  if (act === 'ws-clear-filter'){ e.preventDefault(); const o = wsObj(kind); if (o){ wsClearFilters(o, true); o.filterOpen = true; o.overview = false; render(); } return; }
  if (act === 'ws-filter-collapse'){ e.preventDefault(); const o = wsObj(kind); if (o){ o.filterOpen = false; render(); } return; }
  if (act === 'ws-andor'){ e.preventDefault(); const o = wsObj(kind); if (o){ o.andOr = actEl.getAttribute('data-andor') === 'or' ? 'or' : 'and'; o.overview = false; render(); } return; }
  if (act === 'ws-tag-toggle'){
    e.preventDefault(); const o = wsObj(kind); if (!o) return;
    const tag = actEl.getAttribute('data-tag') || '';
    if (!tag) return;
    const i = (o.tags || []).indexOf(tag);
    if (i >= 0) o.tags.splice(i, 1); else (o.tags = o.tags || []).push(tag);
    o.overview = false;
    const body = document.querySelector('.ws-filter-body'); const sc = body ? body.scrollTop : 0;
    render();
    const body2 = document.querySelector('.ws-filter-body'); if (body2) body2.scrollTop = sc;
    return;
  }
  if (act === 'ws-tag-all'){
    e.preventDefault(); const o = wsObj(kind); if (!o) return;
    o.tagShowAll = !o.tagShowAll; o.tagQuery = '';
    const body = document.querySelector('.ws-filter-body'); const sc = body ? body.scrollTop : 0;
    render();
    const body2 = document.querySelector('.ws-filter-body'); if (body2) body2.scrollTop = sc;
    return;
  }
  if (act === 'ws-tag-query-clear'){ e.preventDefault(); const o = wsObj(kind); if (o){ o.tagQuery = ''; render(); } return; }
  if (act === 'ws-search-clear'){ e.preventDefault(); wsSearchClear(); return; }
  if (act === 'ws-search-new-list'){ e.preventDefault(); wsSearchNewList(); return; }
  if (act === 'ws-search-add-current'){ e.preventDefault(); wsSearchAddCurrent(); return; }
  if (act === 'ws-search-history'){
    e.preventDefault(); const o = wsObj(kind); if (!o) return;
    o.q = actEl.getAttribute('data-q') || ''; o._qApplied = ''; wsRecordSearch(o.q);
    o.filterOpen = false; render();
    return;
  }
  if (act === 'ws-search-history-clear'){ e.preventDefault(); S.set.searchHistory = []; save(true); render(); return; }
  if (act === 'ws-select-all'){ e.preventDefault(); wsToggleAll(kind, false); return; }
  if (act === 'ws-invert'){ e.preventDefault(); wsToggleAll(kind, true); return; }
  if (act === 'ws-remove-selected'){ e.preventDefault(); wsRemoveSelected(); return; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-ws-filter]')){
    const kind = wsFindKindFromTarget(t) || wsKind();
    const field = t.getAttribute('data-ws-filter');
    if (field === 'q'){
      const o = wsObj(kind); if (!o) return;
      o.q = t.value || ''; o.overview = false;
      clearTimeout(wsQueryTimer);
      // 延迟到 click 之后再应用，避免点击“保存/确定”等操作时先重绘把点击目标换掉
      wsQueryTimer = setTimeout(() => wsAfterQuery(kind, false), 0);
      return;
    }
    wsSetFilter(kind, field, t.value || '');
    return;
  }
  if (t.matches('[data-ws-check]')){
    const kind = wsFindKindFromTarget(t) || wsKind();
    const o = wsObj(kind);
    if (!o) return;
    const key = t.getAttribute('data-ws-check');
    if (t.checked) o.selected[key] = 1; else delete o.selected[key];
    const row = t.closest('.ws-row');
    if (row) row.classList.toggle('on', t.checked);
    wsUpdateCounts(kind);
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-ws-tag-search]')){
    const kind = wsFindKindFromTarget(t) || wsKind();
    const o = wsObj(kind); if (!o) return;
    o.tagQuery = t.value || '';
    wsRefreshTagField(kind);
    return;
  }
  if (t.matches('[data-ws-filter="q"]')){
    if (e.isComposing) return;
    const kind = wsFindKindFromTarget(t) || wsKind();
    const o = wsObj(kind);
    if (!o) return;
    o.q = t.value || '';
    o.overview = false;
    clearTimeout(wsQueryTimer);
    wsQueryTimer = setTimeout(() => wsAfterQuery(kind, true), 240);
    return;
  }
  if (t.id === 'wsName' && state.ws){
    state.ws.name = t.value;
    state.ws.overview = false;
  }
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (!t || !t.matches || e.key !== 'Enter') return;
  if (!t.matches('[data-ws-filter="q"]')) return;
  e.preventDefault();
  const kind = wsFindKindFromTarget(t) || wsKind();
  const o = wsObj(kind);
  if (!o) return;
  o.q = t.value || '';
  clearTimeout(wsQueryTimer);
  if (kind === 'pick' && o.mode === 'search') wsRecordSearch(o.q);
  wsAfterQuery(kind, true);
});
document.addEventListener('compositionend', e => {
  const t = e.target;
  if (!t || !t.matches || !t.matches('[data-ws-filter="q"]')) return;
  const kind = wsFindKindFromTarget(t) || wsKind();
  const o = wsObj(kind);
  if (!o) return;
  o.q = t.value || '';
  o.overview = false;
  clearTimeout(wsQueryTimer);
  wsQueryTimer = setTimeout(() => wsAfterQuery(kind, true), 0);
});
document.addEventListener('scroll', wsOnScroll, true);
