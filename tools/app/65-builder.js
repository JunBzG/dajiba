/* ==================================================================
   65-builder.js — 新建/添加题目、薄弱点生成、列表合并
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 新建 / 添加题目
   --------------------------------------------------------------- */
function builderNameSuggestion(source){
  const map = { all: '全部题目', wrong: '错题练习', fav: '收藏练习', weak: '薄弱点', unseen: '未刷题', dir: '方向练习', type: '题型练习', mix: '多学科混刷', manual: '自选题' };
  return (map[source] || '新列表') + ' · ' + fmtDate();
}
function builderSourceDefs(){
  return [
    { k: 'all', icon: 'layers', name: '全部题目', desc: '' },
    { k: 'wrong', icon: 'flag', name: '错题', desc: '' },
    { k: 'fav', icon: 'star', name: '收藏', desc: '' },
    { k: 'weak', icon: 'target', name: '薄弱点', desc: '可设长度' },
    { k: 'unseen', icon: 'eye', name: '未刷题', desc: '' },
    { k: 'dir', icon: 'folder', name: '方向', desc: '' },
    { k: 'type', icon: 'filter', name: '题型', desc: '' },
    { k: 'manual', icon: 'check-circle', name: '手动勾选', desc: '搜索勾选' }
  ];
}
function defaultBuilder(opts){
  opts = opts || {};
  const mode = opts.mode === 'add' ? 'add' : 'new';
  const source = opts.source || 'all';
  return {
    mode, listId: opts.listId || null,
    name: opts.name || builderNameSuggestion(source), nameTouched: !!opts.name,
    source,
    dir: '', type: '',
    weakSort: 'balanced', weakLen: 20,
    mixCount: 20,
    manualScope: 'course', manualQuery: '', manualType: '', manualDir: '', manualPage: 1, manualPicked: {}, manualPageSize: 20,
    error: ''
  };
}
function openBuilder(opts){
  opts = opts || {};
  const b = defaultBuilder(opts);
  if (b.mode === 'add'){
    const target = listById(opts.listId || (getCurrentList() || {}).id);
    if (!target){ notify('找不到要添加题目的列表', 'warn'); return; }
    b.listId = target.id;
    b.name = target.name;
  }
  state.builder = b;
  state.flash = null;
  go('builder');
}
function ensureBuilder(){
  if (!state.builder) state.builder = defaultBuilder({});
  const b = state.builder;
  const c = curCourse();
  if (b.source === 'dir' && !b.dir){
    const ds = practiceDirs(c);
    b.dir = ds.length ? ds[0].k : ((c.dirs || []).filter(d => !d.pseudo)[0] || {}).k || '';
  }
  if (b.source === 'type' && !b.type){
    const ts = typeOptions(c);
    b.type = ts.length ? ts[0].k : 'single';
  }
  if (b.source === 'weak'){ b.weakLen = clamp(Number(b.weakLen) || 20, 1, 200); }
  if (b.source === 'mix'){ b.mixCount = clamp(Number(b.mixCount) || 20, 1, 200); }
  if (!b.manualPicked) b.manualPicked = {};
  if (!b.manualPage) b.manualPage = 1;
  return b;
}
function builderTypeOptions(c){
  const qs = c.qs || [];
  try{ return typeOptions(c); }catch(e){
    return TYPE_ORDER.filter(t => qs.some(q => q.type === t)).map(t => ({ k: t, n: qs.filter(q => q.type === t).length, label: TYPE_LABEL[t] }));
  }
}
function builderSourceKeys(b){
  const c = curCourse();
  if (!b) return [];
  if (b.source === 'all') return c.qs.map(q => q.key);
  if (b.source === 'wrong') return weakKeysFor(c.id, { sort: 'balanced' }).filter(k => isWrongBook(k)).filter(validKey);
  if (b.source === 'fav') return favKeys(c.id).sort((x, y) => (S.fav[y] || 0) - (S.fav[x] || 0)).filter(validKey);
  if (b.source === 'weak') return weakKeysFor(c.id, { sort: b.weakSort || 'balanced', limit: clamp(Number(b.weakLen) || 20, 1, 200) }).filter(validKey);
  if (b.source === 'unseen') return practicePool(c).filter(q => !isDone(q.key)).map(q => q.key);
  if (b.source === 'dir') return b.dir ? c.qs.filter(q => q.dir === b.dir).map(q => q.key) : [];
  if (b.source === 'type') return b.type ? c.qs.filter(q => typeKeyOf(q) === b.type).map(q => q.key) : [];
  if (b.source === 'mix') return pickMix(clamp(Number(b.mixCount) || 20, 1, 200)).map(q => q.key);
  if (b.source === 'manual') return Object.keys(b.manualPicked || {}).filter(validKey);
  return [];
}
function builderState(){
  const b = ensureBuilder();
  const keys = builderSourceKeys(b);
  let target = null, existing = new Set(), newKeys = keys, overlap = 0;
  if (b.mode === 'add' && b.listId){
    target = listById(b.listId);
    existing = new Set(target ? target.keys : []);
    newKeys = keys.filter(k => !existing.has(k));
    overlap = keys.length - newKeys.length;
  }
  return { b, keys, target, existing, newKeys, overlap };
}
function builderManualPool(b){
  let qs = (b.manualScope === 'all' ? ALLQ : curCourse().qs).slice();
  if (b.manualType) qs = qs.filter(q => typeKeyOf(q) === b.manualType);
  if (b.manualDir) qs = qs.filter(q => q.dir === b.manualDir);
  const toks = searchTokens(b.manualQuery || '');
  if (toks.length){
    qs = qs.filter(q => {
      const d = dirOf(q);
      const hay = [q.id, q.stem, (q.options || []).join(' '), q.answerText || '', q.explain || '', q.topic || '', (q.tags || []).join(' '), d.name, d.short].join('\n').toLowerCase();
      return toks.every(t => hay.indexOf(t) >= 0);
    });
  }
  return qs;
}
function builderManualDirs(b){
  const pool = b.manualScope === 'all' ? ALLQ : curCourse().qs;
  const seen = {}, out = [];
  pool.forEach(q => { if (!seen[q.dir]){ seen[q.dir] = 1; const d = dirOf(q); if (!d.pseudo) out.push(d); } });
  return out;
}
function builderManualTypes(b){
  const pool = b.manualScope === 'all' ? ALLQ : curCourse().qs;
  const counts = {};
  pool.forEach(q => { const k = typeKeyOf(q); counts[k] = (counts[k] || 0) + 1; });
  return TYPE_ORDER.concat(['material', 'essay']).filter((k, i, a) => counts[k] && a.indexOf(k) === i).map(k => ({ k, n: counts[k], label: k === 'material' ? '材料' : k === 'essay' ? '论述' : TYPE_LABEL[k] || k }));
}

function tplBuilder(){
  const b = ensureBuilder();
  const c = curCourse();
  const st = builderState();
  const { keys, target, existing, newKeys, overlap } = st;
  const modeAdd = b.mode === 'add';
  const srcDefs = builderSourceDefs();
  const countOfSource = k => {
    const copy = Object.assign({}, b, { source: k, dir: b.dir || (practiceDirs(c)[0] || {}).k || '', type: b.type || (typeOptions(c)[0] || {}).k || 'single' });
    return builderSourceKeys(copy).length;
  };
  const sourceCards = srcDefs.map(s => {
    const n = countOfSource(s.k);
    return `<button type="button" class="source-card ${b.source === s.k ? 'on' : ''}" data-builder-source="${s.k}" data-testid="source-${s.k}" aria-pressed="${b.source === s.k}">
      <span class="source-icon">${icon(s.icon)}</span>
      <span class="source-name">${s.name}</span>
      ${s.desc ? `<span class="source-desc">${s.desc}</span>` : ''}
      <span class="source-count">${s.k === 'mix' ? '跨学科' : fmtInt(n) + ' 题'}</span>
    </button>`;
  }).join('');

  // 来源配置
  const sourceTitle = (srcDefs.find(x => x.k === b.source) || {}).name || '来源';
  let config = '';
  const emptySource = (title, desc, actions) => `<div class="empty-state compact"><div class="empty-illus" aria-hidden="true">${icon('inbox', 'lg')}</div><div class="empty-title">${title}</div><div class="empty-desc">${desc}</div><div class="empty-actions">${actions || ''}</div></div>`;
  if (b.source === 'all'){
    config = `<div class="source-note">${icon('info', 'sm')} 当前课程全部 ${fmtInt(c.qs.length)} 道题（含已屏蔽方向与例题）。</div>`;
  }else if (b.source === 'wrong'){
    const n = wrongKeys(c.id).length;
    config = n ? `<div class="source-note">${icon('flag', 'sm')} 共 ${fmtInt(n)} 道错题，按薄弱度排序。</div>`
      : emptySource('错题本还是空的', '答错的题会自动进入错题本。', `<button type="button" class="btn primary sm" data-builder-source="all">改用全部题目</button><button type="button" class="btn secondary sm" data-builder-source="manual">手动勾选</button>`);
  }else if (b.source === 'fav'){
    const n = favKeys(c.id).length;
    config = n ? `<div class="source-note">${icon('star', 'sm')} 共 ${fmtInt(n)} 道收藏题。</div>`
      : emptySource('还没有收藏题目', '刷题时点「收藏」即可积累。', `<button type="button" class="btn primary sm" data-builder-source="all">改用全部题目</button><button type="button" class="btn secondary sm" data-builder-source="manual">手动勾选</button>`);
  }else if (b.source === 'weak'){
    const n = weakCountFor(c.id);
    config = n ? `<div class="config-grid">
        <label class="field-inline"><span>薄弱排序</span><select class="select sm" data-builder-weak-sort aria-label="薄弱点排序">
          ${WEAK_SORTS.map(x => `<option value="${x.k}" ${b.weakSort === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}
        </select></label>
        <label class="field-inline"><span>生成长度</span><div class="inline-number"><input class="input sm" id="builderWeakLen" type="number" min="1" max="200" value="${b.weakLen}" aria-label="薄弱点列表长度"><span>题</span></div></label>
      </div>
      <div class="filter-chips small">${[10, 20, 30, 50, 100].map(n => `<button type="button" class="filter-chip ${Number(b.weakLen) === n ? 'on' : ''}" data-builder-weak-len="${n}">${n} 题</button>`).join('')}</div>
      <div class="source-note">${icon('target', 'sm')} ${fmtInt(n)} 道候选，按「${esc((WEAK_SORTS.find(x => x.k === b.weakSort) || {}).label)}」取前 ${fmtInt(Math.min(n, Number(b.weakLen) || 20))} 道。</div>`
      : emptySource('还没有薄弱点数据', '答错、正确率偏低或到期复习的题会成为薄弱点。', `<button type="button" class="btn primary sm" data-builder-source="all">先用全部题目</button><button type="button" class="btn secondary sm" data-builder-source="manual">手动勾选</button>`);
  }else if (b.source === 'unseen'){
    const n = builderSourceKeys(Object.assign({}, b, { source: 'unseen' })).length;
    config = n ? `<div class="source-note">${icon('eye', 'sm')} ${fmtInt(n)} 道未作答的可练题。</div>`
      : emptySource('可练题目都已经刷过了', '去「全部题目」或「错题」里挑题。', `<button type="button" class="btn primary sm" data-builder-source="all">改用全部题目</button><button type="button" class="btn secondary sm" data-builder-source="wrong">改用错题</button>`);
  }else if (b.source === 'dir'){
    const dirs = (c.dirs || []).filter(d => !d.pseudo);
    const n = b.dir ? c.qs.filter(q => q.dir === b.dir).length : 0;
    config = `<div class="filter-chips">${dirs.map(d => {
      const hidden = isDirHidden(c.id, d.k);
      const dn = c.qs.filter(q => q.dir === d.k).length;
      return `<button type="button" class="filter-chip ${b.dir === d.k ? 'on' : ''}" data-builder-dir="${esc(d.k)}">${esc((d.icon ? d.icon + ' ' : '') + (d.short || d.name))} · ${dn}${hidden ? ' · 已屏蔽' : ''}</button>`;
    }).join('')}</div>
    <div class="source-note">${icon('folder', 'sm')} 共 ${fmtInt(n)} 题，含该方向全部题型。</div>`;
  }else if (b.source === 'type'){
    const ts = builderTypeOptions(c);
    const n = b.type ? c.qs.filter(q => typeKeyOf(q) === b.type).length : 0;
    config = `<div class="filter-chips">${ts.map(t => `<button type="button" class="filter-chip ${b.type === t.k ? 'on' : ''}" data-builder-type="${esc(t.k)}">${esc(t.label || TYPE_LABEL[t.k] || t.k)} · ${t.n}</button>`).join('')}</div>
    <div class="source-note">${icon('filter', 'sm')} 已选题型共 ${fmtInt(n)} 题。</div>`;
  }else if (b.source === 'mix'){
    const plan = mixQuotas(clamp(Number(b.mixCount) || 20, 1, 200));
    const want = {};
    plan.forEach(p => { want[p.course.id] = p.want; });
    const chosen = COURSES.filter(x => mixWeight(x.id) > 0);
    config = `<div class="mix-builder">
      <div class="field-row" style="justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div><b style="font-size:13px">本次混刷题量</b><div class="tiny">按课程权重分配</div></div>
        <div class="segmented" role="group" aria-label="混刷题量">${[10, 20, 30, 50].map(n => `<button type="button" class="seg ${Number(b.mixCount) === n ? 'on' : ''}" data-builder-mix-count="${n}">${n} 题</button>`).join('')}</div>
      </div>
      <div class="mix-list">${COURSES.map(x => {
        const w = mixWeight(x.id), on = w > 0;
        return `<div class="mix-row ${on ? '' : 'off'}">
          <button type="button" class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-builder-mix-toggle="${esc(x.id)}" aria-label="${esc(x.short)} 参与混刷"></button>
          ${courseBadge(x, 'sm')}
          <div class="grow"><b>${esc(x.short)}</b><div class="tiny">可练 ${practiceQuestionPoolCount(x)} · ${on ? '约 ' + (want[x.id] || 0) + ' 题' : '不参与'}</div></div>
          <label class="inline-number"><span>权重</span><input class="input sm" type="number" min="0" max="10" value="${w}" data-builder-mix-weight="${esc(x.id)}" aria-label="${esc(x.short)} 权重"></label>
        </div>`;
      }).join('')}</div>
      <div class="btn-row" style="margin-top:8px"><button type="button" class="btn sm secondary" data-act="builder-mix-preset" data-builder-mix-preset="equal">均衡权重</button><button type="button" class="btn sm secondary" data-act="builder-mix-preset" data-builder-mix-preset="size">按题量</button></div>
      ${chosen.length ? '' : `<div class="banner warn compact" style="margin-top:8px"><span class="banner-icon">${icon('alert', 'sm')}</span><div class="banner-body"><div class="banner-text">至少启用一门课程，才能生成混刷列表。</div></div></div>`}
    </div>`;
  }else if (b.source === 'manual'){
    const pool = builderManualPool(b);
    const pageSize = 20;
    const pages = Math.max(1, Math.ceil(pool.length / pageSize));
    b.manualPage = clamp(Number(b.manualPage) || 1, 1, pages);
    const start = (b.manualPage - 1) * pageSize;
    const pageQs = pool.slice(start, start + pageSize);
    const picked = b.manualPicked || {};
    const pickedCount = Object.keys(picked).filter(validKey).length;
    const allPage = pageQs.length > 0 && pageQs.every(q => picked[q.key]);
    const dirs = builderManualDirs(b), types = builderManualTypes(b);
    config = `<div class="manual-picker">
      <div class="manual-toolbar">
        <div class="search-field">${icon('search', 'sm')}<input class="search-input" id="manualSearch" type="search" value="${esc(b.manualQuery || '')}" placeholder="搜索题干、解析、知识点、题号" autocomplete="off" aria-label="搜索题目"></div>
        <div class="manual-filters">
          <select class="select sm" data-builder-manual-scope aria-label="搜索范围"><option value="course" ${b.manualScope !== 'all' ? 'selected' : ''}>当前课程 · ${esc(c.short)}</option><option value="all" ${b.manualScope === 'all' ? 'selected' : ''}>全部课程 · ${ALLQ.length} 题</option></select>
          <select class="select sm" data-builder-manual-type aria-label="题型"><option value="">全部题型</option>${types.map(t => `<option value="${t.k}" ${b.manualType === t.k ? 'selected' : ''}>${esc(t.label)} · ${t.n}</option>`).join('')}</select>
          <select class="select sm" data-builder-manual-dir aria-label="方向"><option value="">全部方向</option>${dirs.map(d => `<option value="${d.k}" ${b.manualDir === d.k ? 'selected' : ''}>${esc((d.icon ? d.icon + ' ' : '') + (d.short || d.name))}</option>`).join('')}</select>
          ${(b.manualQuery || b.manualType || b.manualDir || b.manualScope === 'all') ? `<button type="button" class="btn sm ghost" data-act="builder-manual-clear">${icon('refresh', 'sm')} 清除</button>` : ''}
        </div>
      </div>
      <div class="manual-summary">
        <span>找到 <b>${fmtInt(pool.length)}</b> 题${pickedCount ? ` · 已选 <b>${pickedCount}</b> 题` : ''}</span>
        <label class="check-inline"><input type="checkbox" data-builder-pick-page="1" ${allPage ? 'checked' : ''} ${pageQs.length ? '' : 'disabled'}> 全选本页（${pageQs.length} 题）</label>
      </div>
      ${pageQs.length ? `<div class="manual-list">${pageQs.map(q => {
        const on = !!picked[q.key];
        return `<label class="manual-row ${on ? 'on' : ''}">
          <input type="checkbox" data-builder-pick="${esc(q.key)}" ${on ? 'checked' : ''}>
          <span class="manual-main"><span class="manual-stem">${esc(String(q.stem || q.id).replace(/\s+/g, ' ').slice(0, 150))}${String(q.stem || '').length > 150 ? '…' : ''}</span>
            <span class="manual-meta">${typeBadgeFor(q)}<span class="chip subtle">${esc(courseOf(q).short)}</span><span class="chip subtle">${esc(dirLabel(q))}</span>${isWrongBook(q.key) ? '<span class="chip bad">错题</span>' : ''}${S.fav[q.key] ? '<span class="chip purple">收藏</span>' : ''}</span>
          </span>
        </label>`;
      }).join('')}</div>` : emptySource('没有找到匹配的题目', '换个关键词，或调整范围与筛选。', `<button type="button" class="btn primary sm" data-act="builder-manual-clear">清除筛选</button>`)}
      ${pagerHtml('manual', b.manualPage, pages, pool.length, start, start + pageQs.length, pageSize)}
    </div>`;
  }

  // 预览
  const previewKeys = keys.slice(0, 6);
  const previewItems = previewKeys.map((k, i) => {
    const q = BY_KEY[k];
    return `<div class="preview-item"><span class="preview-idx">${i + 1}</span><div class="preview-main"><div class="preview-stem">${rich(q.stem || q.id)}</div><div class="preview-meta">${typeBadgeFor(q)}<span class="tiny">${esc(courseOf(q).short)} · ${esc(dirLabel(q))}</span></div></div></div>`;
  }).join('');
  const willCreateCount = modeAdd ? newKeys.length : keys.length;
  const previewCount = modeAdd ? newKeys.length : keys.length;
  const canSubmit = previewCount > 0 && (modeAdd ? !!target : true);
  const previewName = modeAdd ? (target ? target.name : '') : (b.name || '未命名列表');
  const dupNote = modeAdd
    ? (keys.length ? (newKeys.length ? `将新增 ${newKeys.length} 题${overlap ? '（跳过 ' + overlap + ' 题重复）' : ''}` : '所选题目已在列表中') : '还没有选择题目的来源')
    : (keys.length ? '' : '还没有可用的题目');
  const errHtml = b.error ? `<div class="banner error" role="alert"><span class="banner-icon">${icon('alert')}</span><div class="banner-body"><div class="banner-text">${esc(b.error)}</div></div></div>` : '';

  const previewSide = `<aside class="builder-side">
    <section class="card preview-box">
      <div class="preview-head"><div><div class="rail-title">列表预览</div><div class="tiny">${esc((srcDefs.find(x => x.k === b.source) || {}).name || '')} 来源</div></div>${badge(modeAdd ? '添加题目' : '新建列表', 'brand')}</div>
      <div class="preview-name" id="builderPreviewName">${esc(previewName)}</div>
      <div class="preview-count"><b>${fmtInt(previewCount)}</b><span>${modeAdd ? '题将新增' : '题'}</span>${overlap ? `<small>（${overlap} 题重复已跳过）</small>` : ''}</div>
      ${dupNote ? `<div class="preview-desc">${esc(dupNote)}</div>` : ''}
      ${previewItems ? `<div class="preview-list">${previewItems}</div>${keys.length > 6 ? `<div class="tiny" style="margin-top:6px">仅预览前 6 题。</div>` : ''}` : `<div class="preview-empty">${icon('inbox')}<span>选好来源后显示题目预览。</span></div>`}
      ${errHtml}
      <div class="builder-actions">
        <button type="button" class="btn secondary" data-act="builder-cancel">取消</button>
        <button type="button" class="btn primary grow" data-act="builder-create" data-testid="builder-create" ${canSubmit ? '' : 'disabled'}>${icon(modeAdd ? 'plus' : 'check')} ${modeAdd ? (newKeys.length ? '添加 ' + newKeys.length + ' 题' : '没有可添加的题') : '创建列表'}</button>
        ${!modeAdd ? `<button type="button" class="btn secondary block" data-act="builder-create-start" ${canSubmit ? '' : 'disabled'}>${icon('play', 'sm')} 创建并开始刷题</button>` : ''}
      </div>
      ${modeAdd ? `<div class="tiny" style="margin-top:8px">添加后返回编辑页；重复题自动跳过。</div>` : `<div class="tiny" style="margin-top:8px">创建后设为当前列表。</div>`}
    </section>
  </aside>`;

  const backLabel = modeAdd ? '返回编辑' : '返回选题';
  return `<div class="builder-page" data-view-root="builder" data-builder-mode="${b.mode}">
    <div class="editor-topbar"><button type="button" class="text-link" data-act="builder-cancel">${icon('chevron-left', 'sm')} ${backLabel}</button></div>
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">${modeAdd ? '添加到「' + esc(target ? target.name : '列表') + '」' : '新建列表'}</h1>
        <p class="page-sub">从 8 种来源挑题，起个名字保存；可随时回来编辑。</p>
      </div>
    </header>
    <div class="builder-layout">
      <div class="builder-main">
        ${modeAdd && target ? `<section class="card card tight add-target"><div class="row-between"><span class="muted">目标列表</span><b>${esc(target.name)}</b></div><div class="tiny" style="margin-top:4px">${listValidKeys(target).length} 题 · ${esc(listCourseLabel(target))}${target.default ? ' · 默认列表' : ''}</div></section>` : `
        <section class="step-card" data-step="1">
          <div class="step-head"><span class="step-num">1</span><div><div class="step-title">给列表起个名字</div><div class="step-sub">最多 40 个字符；留空自动命名</div></div></div>
          <div class="field"><input class="input" id="builderName" type="text" maxlength="40" value="${esc(b.name || '')}" placeholder="例如：期末错题冲刺" autocomplete="off" aria-label="列表名称"><div class="inline-error" id="builderNameError" hidden></div></div>
        </section>`}
        <section class="step-card" data-step="2">
          <div class="step-head"><span class="step-num">2</span><div><div class="step-title">选择题目的来源</div></div></div>
          <div class="source-grid">${sourceCards}</div>
          <div class="source-config" data-testid="builder-config">
            <div class="source-config-head"><div class="source-config-title">${icon((srcDefs.find(x => x.k === b.source) || {}).icon || 'layers')} 从「${sourceTitle}」选题</div><span class="badge neutral">${b.source === 'mix' ? fmtInt(keys.length) + ' 题' : fmtInt(builderSourceKeys(b).length) + ' 题可用'}</span></div>
            ${config}
          </div>
        </section>
      </div>
      ${previewSide}
    </div>
  </div>`;
}

function builderSetSource(source){
  const b = ensureBuilder();
  if (!builderSourceDefs().some(s => s.k === source)) return;
  b.source = source; b.error = '';
  if (!b.nameTouched) b.name = builderNameSuggestion(source);
  if (source === 'dir' && !b.dir){
    const ds = practiceDirs(curCourse());
    b.dir = ds.length ? ds[0].k : ((curCourse().dirs || [])[0] || {}).k || '';
  }
  if (source === 'type' && !b.type){
    const ts = typeOptions(curCourse());
    b.type = ts.length ? ts[0].k : 'single';
  }
  if (source === 'manual') b.manualPage = 1;
  render();
}
function builderCreate(startNow){
  const b = ensureBuilder();
  const c = curCourse();
  const { keys, target, newKeys, overlap } = builderState();
  const fail = msg => {
    b.error = msg;
    render();
    try{ const el = $('#builderNameError'); if (el){ el.textContent = msg; el.hidden = false; const inp = $('#builderName'); if (inp) inp.focus(); } }catch(e){}
    notify(msg, 'warn', { duration: 2600 });
  };
  if (b.mode === 'add'){
    if (!target) return fail('目标列表不存在，请返回选题页重试。');
    if (!keys.length) return fail('先选择要添加的题目。');
    if (!newKeys.length) return fail('所选题目都已在列表中。');
    updateListKeys(target, target.keys.concat(newKeys));
    target.updatedAt = Date.now();
    save(true);
    const added = newKeys.length;
    closeModal(true);
    state.builder = null;
    go('editor', { editor: { listId: target.id, page: 1, pageSize: 40, query: '', type: '', dir: '', status: '', sort: 'list', selected: {}, modeFilter: '' }, flash: '已向「' + target.name + '」添加 ' + added + ' 题' + (overlap ? '（跳过 ' + overlap + ' 道重复题）' : '') + '。' });
    notify('已添加 ' + added + ' 题', 'success', { duration: 1800 });
    return;
  }
  // 新建
  const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!name){ b.error = '请先给列表起个名字。'; render(); const inp = $('#builderName'); if (inp) inp.focus(); return; }
  if (S.lists.some(l => l.name === name)){ b.error = '已有同名列表「' + name + '」，请换一个名称。'; render(); const inp = $('#builderName'); if (inp) inp.focus(); return; }
  if (!keys.length){ b.error = '当前来源没有可用题目。'; render(); return; }
  const modeNow = currentMode();
  const list = createListFromKeys(keys, name, { source: b.source, switchTo: true, mode: modeNow });
  if (!list) return fail('创建列表失败，请检查所选题目。');
  state.mode = modeNow;
  state.builder = null;
  save(true);
  if (startNow){
    closeModal(true);
    startNewRound(modeNow);
    return;
  }
  go('practice', { flash: '已创建「' + list.name + '」，' + keys.length + ' 题。' });
  notify('已创建列表「' + list.name + '」', 'success', { duration: 1800 });
}
function builderCancel(){
  const b = state.builder;
  state.builder = null;
  if (b && b.mode === 'add' && b.listId && listById(b.listId)) go('editor', { editor: { listId: b.listId, page: 1, pageSize: 40, query: '', type: '', dir: '', status: '', sort: 'list', selected: {}, modeFilter: '' } });
  else go('lists');
}
function builderManualGotoPage(p){
  const b = ensureBuilder();
  const pool = builderManualPool(b);
  const pages = Math.max(1, Math.ceil(pool.length / 20));
  if (p === 'prev') b.manualPage = Math.max(1, (b.manualPage || 1) - 1);
  else if (p === 'next') b.manualPage = Math.min(pages, (b.manualPage || 1) + 1);
  else b.manualPage = clamp(Number(p) || 1, 1, pages);
  render();
  try{ const el = $('.manual-picker'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){}
}
function builderManualClear(){
  const b = ensureBuilder();
  b.manualQuery = ''; b.manualType = ''; b.manualDir = ''; b.manualScope = 'course'; b.manualPage = 1;
  render();
}

/* ---------------------------------------------------------------
   2. 薄弱点一键生成弹窗
   --------------------------------------------------------------- */
function openWeakDialog(opts){
  state.weakDialog = { sort: (opts && opts.sort) || 'balanced', len: (opts && opts.len) || 20 };
  paintWeakDialog();
}
function weakDialogState(){
  if (!state.weakDialog) state.weakDialog = { sort: 'balanced', len: 20 };
  const wd = state.weakDialog;
  wd.len = clamp(Number(wd.len) || 20, 1, 200);
  const total = weakCountFor(S.course);
  const keys = weakKeysFor(S.course, { sort: wd.sort, limit: wd.len });
  return { wd, total, keys };
}
function paintWeakDialog(){
  const { wd, total, keys } = weakDialogState();
  const c = curCourse();
  const sortLabel = (WEAK_SORTS.find(x => x.k === wd.sort) || {}).label || '综合薄弱度';
  let body = '';
  if (!total){
    body = emptyState({
      icon: 'target', title: '还没有薄弱点数据',
      desc: '答错、正确率偏低或到期复习的题会成为薄弱点。',
      actions: `<button type="button" class="btn primary" data-act="weak-go-practice">${icon('practice')} 去刷题</button><button type="button" class="btn secondary" data-act="weak-go-builder">${icon('plus')} 用其他来源新建</button>`
    });
  }else{
    const previewKeys = keys.slice(0, 6);
    body = `<div class="banner info compact"><span class="banner-icon">${icon('target', 'sm')}</span><div class="banner-body"><div class="banner-text">共 <b>${fmtInt(total)}</b> 道候选；按「${esc(sortLabel)}」取前 <b>${fmtInt(Math.min(total, wd.len))}</b> 道。</div></div></div>
      <div class="config-grid" style="margin-top:12px">
        <label class="field-inline"><span>排序依据</span><select class="select sm" data-weak-sort aria-label="薄弱点排序">${WEAK_SORTS.map(x => `<option value="${x.k}" ${wd.sort === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
        <label class="field-inline"><span>列表长度</span><div class="inline-number"><input class="input sm" id="weakLenInput" type="number" min="1" max="200" value="${wd.len}" aria-label="薄弱点列表长度"><span>题</span></div></label>
      </div>
      <div class="filter-chips small" style="margin-top:8px">${[10, 20, 30, 50, 100].map(n => `<button type="button" class="filter-chip ${Number(wd.len) === n ? 'on' : ''}" data-weak-len="${n}">${n} 题</button>`).join('')}</div>
      <div class="preview-box compact" style="margin-top:12px">
        <div class="preview-head"><div><div class="rail-title">将生成的列表</div><div class="tiny">${fmtInt(keys.length)} 题</div></div>${badge(esc(sortLabel), 'brand')}</div>
        <div class="preview-list">${previewKeys.map((k, i) => { const q = BY_KEY[k]; const w = weakInfo(k); return `<div class="preview-item"><span class="preview-idx">${i + 1}</span><div class="preview-main"><div class="preview-stem">${rich(q.stem || q.id)}</div><div class="preview-meta">${typeBadgeFor(q)}<span class="tiny">${esc(dirLabel(q))} · 错 ${w.wrongN} 次 · 掌握度 ${Math.round(w.mastery * 100)}%${w.overdue ? ' · 待复习' : ''}</span></div></div></div>`; }).join('')}</div>
        ${keys.length > 6 ? `<div class="tiny" style="margin-top:6px">仅预览前 6 道。</div>` : ''}
      </div>`;
  }
  if (total){
    openModal({
      title: '生成薄弱点列表',
      sub: '按薄弱度选出最需要加强的题。',
      cls: 'wide weak-modal',
      body,
      foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="weak-generate">${icon('target')} 生成 ${fmtInt(keys.length)} 题列表</button>`
    });
  }else{
    openModal({
      title: '生成薄弱点列表',
      sub: '暂无薄弱点数据。',
      cls: 'wide weak-modal',
      body,
      foot: `<button type="button" class="btn secondary grow" data-close="1">关闭</button>`
    });
  }
}
function weakGenerate(){
  const { wd, keys, total } = weakDialogState();
  if (!keys.length){ notify('当前还没有薄弱点数据', 'info'); return; }
  const sortLabel = (WEAK_SORTS.find(x => x.k === wd.sort) || {}).label || '综合薄弱度';
  const name = uniqueListName('薄弱点 · ' + sortLabel + ' · ' + fmtDate());
  const list = createListFromKeys(keys, name, { source: 'weak', switchTo: true, mode: 'seq' });
  if (!list){ notify('生成失败', 'error'); return; }
  state.mode = 'seq';
  save(true);
  closeModal(true);
  go('practice', { listId: list.id, mode: 'seq', flash: '已生成薄弱点列表「' + list.name + '」（' + keys.length + ' 题 · ' + sortLabel + '）。' });
  notify('已生成薄弱点列表', 'success', { duration: 1800 });
}

/* ---------------------------------------------------------------
   3. 列表合并
   --------------------------------------------------------------- */
function mergeCandidates(){
  const nonDef = S.lists.filter(l => !l.default && listVisibleForHistory(l));
  return { nonDef };
}
function openMergeDialog(opts){
  opts = opts || {};
  const { nonDef } = mergeCandidates();
  const cur = getCurrentList();
  if (!nonDef.length){
    openModal({
      title: '合并列表',
      cls: 'narrow',
      body: `<div class="empty-state compact"><div class="empty-illus" aria-hidden="true">${icon('merge', 'lg')}</div><div class="empty-title">还没有可合并的自建列表</div><div class="empty-desc">先新建一个列表，再回来合并。</div><div class="empty-actions"><button type="button" class="btn primary" data-act="merge-new-list">${icon('plus')} 新建列表</button></div></div>`,
      foot: `<button type="button" class="btn secondary grow" data-close="1">关闭</button>`
    });
    return;
  }
  let targetId = '', sourceIds = {};
  if (Array.isArray(opts.listIds) && opts.listIds.length){
    const ids = opts.listIds.filter(id => listById(id));
    const def = ids.find(id => (listById(id) || {}).default);
    targetId = def || ids[0];
    ids.forEach(id => { const l = listById(id); if (l && !l.default && l.id !== targetId) sourceIds[id] = 1; });
    if (!Object.keys(sourceIds).length){
      const other = nonDef.find(l => l.id !== targetId);
      if (other) sourceIds[other.id] = 1;
    }
  }else if (opts.listId && listById(opts.listId)){
    const l = listById(opts.listId);
    if (l.default){
      targetId = l.id;
      if (nonDef[0]) sourceIds[nonDef[0].id] = 1;
    }else{
      const otherNon = nonDef.find(x => x.id !== l.id);
      if (otherNon){ targetId = l.id; sourceIds[otherNon.id] = 1; }
      else {
        const def = S.lists.find(x => x.default);
        targetId = def ? def.id : l.id;
        sourceIds[l.id] = 1;
      }
    }
  }else{
    const def = S.lists.find(x => x.default);
    if (cur && cur.default){ targetId = cur.id; sourceIds[nonDef[0].id] = 1; }
    else if (cur && !cur.default && nonDef.length >= 2){ targetId = cur.id; sourceIds[nonDef.find(x => x.id !== cur.id).id] = 1; }
    else if (cur && !cur.default && def){ targetId = def.id; sourceIds[cur.id] = 1; }
    else { targetId = (def || S.lists[0]).id; sourceIds[nonDef[0].id] = 1; }
  }
  state.merge = { targetId, sourceIds, newName: uniqueListName('合并列表 · ' + fmtDate()), error: '' };
  paintMergeDialog();
}
function mergeState(){
  const m = state.merge || { targetId: '', sourceIds: {}, newName: '' };
  const { nonDef } = mergeCandidates();
  const target = m.targetId === '__new__' ? null : listById(m.targetId);
  const candidates = nonDef.filter(l => l.id !== m.targetId);
  // 清理已失效/非法的 source
  const srcIds = Object.keys(m.sourceIds || {}).filter(id => listById(id) && !(listById(id) || {}).default && id !== m.targetId);
  const sources = S.lists.filter(l => srcIds.indexOf(l.id) >= 0);
  const isNew = m.targetId === '__new__';
  let mergedKeys = [];
  if (isNew){ sources.forEach(l => { mergedKeys = mergedKeys.concat(l.keys || []); }); }
  else if (target){ mergedKeys = (target.keys || []).slice(); sources.forEach(l => { mergedKeys = mergedKeys.concat(l.keys || []); }); }
  mergedKeys = unique(mergedKeys);
  const before = (isNew ? 0 : (target ? target.keys.length : 0)) + sources.reduce((a, l) => a + (l.keys || []).length, 0);
  const dup = before - mergedKeys.length;
  const name = isNew ? String(m.newName || '').trim() : (target ? target.name : '');
  let error = '';
  if (isNew && !name) error = '请给合并后的新列表起个名字。';
  else if (isNew && S.lists.some(l => l.name === name)) error = '已有同名列表「' + name + '」，请换一个名称。';
  else if (isNew && sources.length < 2) error = '合并为新列表时，请至少选择 2 个来源列表。';
  else if (!isNew && !target) error = '请选择合并目标。';
  else if (!isNew && !sources.length) error = '请至少选择一个要并入的来源列表。';
  return { m, target, candidates, sources, isNew, mergedKeys, dup, name, error, valid: !error };
}
function paintMergeDialog(){
  const st = mergeState();
  const { m, target, candidates, sources, isNew, mergedKeys, dup, name, error, valid } = st;
  const sourceChecks = candidates.length ? candidates.map(l => {
    const on = sources.some(x => x.id === l.id);
    const sm = listSummaryLine(l);
    return `<label class="merge-source-row ${on ? 'on' : ''}">
      <input type="checkbox" data-merge-source="${esc(l.id)}" ${on ? 'checked' : ''}>
      <span class="merge-source-main"><b>${esc(l.name)}</b><span class="tiny">${sm.total} 题 · ${esc(listCourseLabel(l))} · ${esc(listSourceLabel(l))}${l.ephemeral ? ' · 今日临时' : ''}</span></span>
      <span class="badge neutral">${sm.total} 题</span>
    </label>`;
  }).join('') : `<div class="banner info compact"><span class="banner-icon">${icon('info', 'sm')}</span><div class="banner-body"><div class="banner-text">还没有其他自建列表可并入。</div></div></div>`;
  const targetOptions = S.lists.map(l => `<option value="${esc(l.id)}" ${m.targetId === l.id ? 'selected' : ''}>${esc(l.name)}（${listValidKeys(l).length} 题${l.default ? ' · 默认' : ''}）</option>`).join('') + `<option value="__new__" ${isNew ? 'selected' : ''}>＋ 合并为新列表…</option>`;
  const previewHtml = isNew
    ? `<div class="merge-preview"><div class="merge-summary"><b>${esc(name || '未命名新列表')}</b><span>${fmtInt(mergedKeys.length)} 题</span></div><div class="tiny">合并 ${sources.length} 个来源列表${dup ? '（去重 ' + dup + ' 题）' : ''}；原列表删除，新列表进度从零开始。</div></div>`
    : target ? `<div class="merge-preview"><div class="merge-summary"><b>${esc(target.name)}</b><span>${fmtInt(mergedKeys.length)} 题</span></div><div class="tiny">${target.keys.length} 题 + ${sources.length} 个来源列表${dup ? '（去重 ' + dup + ' 题）' : ''}；来源列表删除。目标列表保留题目与进度，新题追加到进度末尾。</div></div>` : '';
  openModal({
    title: '合并列表',
    sub: '把多个列表去重合并；默认列表只作为目标。',
    cls: 'wide merge-modal',
    body: `<div class="merge-form">
      <div class="field"><label class="field-label" for="mergeTarget">1. 合并到哪个列表</label>
        <select class="select" id="mergeTarget" data-merge-target>${targetOptions}</select>
        ${isNew ? `<input class="input" id="mergeName" type="text" maxlength="40" value="${esc(m.newName || '')}" placeholder="新列表名称" style="margin-top:8px" aria-label="新列表名称">` : ''}
        <div class="field-hint">${isNew ? '原列表删除，新列表进度从零开始。' : '目标列表保留并追加新题；来源列表删除。'}</div>
      </div>
      <div class="field"><div class="field-label">2. 选择要并入的来源列表 <span class="tiny">（已选 ${sources.length} 个）</span></div>
        <div class="merge-sources">${sourceChecks}</div>
      </div>
      ${previewHtml}
      ${error ? `<div class="banner warn compact" role="status"><span class="banner-icon">${icon('alert', 'sm')}</span><div class="banner-body"><div class="banner-text">${esc(error)}</div></div></div>` : ''}
    </div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="merge-confirm" ${valid ? '' : 'disabled'}>${icon('merge')} ${isNew ? '创建合并列表' : '合并到「' + esc(target ? target.name : '') + '」'}</button>`,
    onClose: () => { state.merge = null; }
  });
}
function mergeToggleSource(id){
  const m = state.merge; if (!m) return;
  if (m.sourceIds && m.sourceIds[id]) delete m.sourceIds[id]; else { m.sourceIds = m.sourceIds || {}; m.sourceIds[id] = 1; }
  paintMergeDialog();
}
function mergeConfirm(){
  const st = mergeState();
  if (!st.valid){ notify(st.error || '合并条件不满足', 'warn'); return; }
  const { m, target, sources, isNew, mergedKeys, name } = st;
  const sourceIds = sources.map(l => l.id);
  let result = null;
  if (isNew){
    const nm = String(name).trim().slice(0, 40);
    result = createListFromKeys(mergedKeys, nm, { source: 'saved', switchTo: false });
    if (!result) { notify('合并失败：没有题目', 'error'); return; }
    S.lists = S.lists.filter(l => sourceIds.indexOf(l.id) < 0);
    cleanupScopeAfterRemoved(sourceIds);
    setCurrentListAndMode(result.id, currentMode());
    state.mode = currentMode();
  } else if (target){
    const union = mergedKeys.slice();
    S.lists = S.lists.filter(l => sourceIds.indexOf(l.id) < 0);
    updateListKeys(target, union);
    target.updatedAt = Date.now();
    cleanupScopeAfterRemoved(sourceIds);
    setCurrentListAndMode(target.id, currentMode());
    state.mode = currentMode();
    result = target;
  }
  ensureDefaultLists();
  state.lists.selected = {}; state.lists.manage = false;
  state.merge = null;
  save(true);
  closeModal(true);
  go('lists', { flash: '已合并为「' + (result ? result.name : '') + '」，共 ' + fmtInt(mergedKeys.length) + ' 题' + (st.dup ? '（去重 ' + st.dup + ' 题）' : '') + '。' });
  notify('列表合并完成', 'success', { duration: 1800 });
}

/* 供其他模块复用的练习池题量 */
function practiceQuestionPoolCount(c){ return practicePool(c).length; }
