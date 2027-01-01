/* ==================================================================
   85-catalog.js — V2.4.0 课程库、课程菜单、数据管理、幽灵课程、检查更新
      · 课程列表/更多课程/官方与社区课程包/本地导入/全量安装
      · 课程菜单只做课程操作（排序/导入导出/卸载/恢复/方向设置），不重置进度
      · 所有进度重置统一在「我的 → 数据管理」
      · 幽灵课程 = 存档/manifest 有进度但当前无课程包；点击给出安装/导入/恢复引导
      · 只有用户点击才联网；不自动检查更新/下载/安装
   ================================================================== */
'use strict';

const APP_LABEL = 'V' + String(APP_VERSION || '2.7.1').replace(/^V/, '');
const SITE = (DATA && DATA.site && typeof DATA.site === 'object') ? DATA.site : {
  base: 'https://junbzg.github.io/dajiba/',
  repo: 'https://github.com/JunBzG/dajiba',
  release: 'https://gitee.com/junbzg/qmdjb/releases/tag/v2.7.1',
  releaseFallback: 'https://github.com/JunBzG/dajiba/releases/tag/v2.7.1',
  latest: 'https://gitee.com/junbzg/qmdjb/releases/download/v2.7.1/latest.json',
  latestFallback: 'https://junbzg.github.io/dajiba/latest.json',
  registry: 'https://gitee.com/junbzg/qmdjb/releases/download/v2.7.1/registry.json',
  registryFallback: 'https://junbzg.github.io/dajiba/registry.json',
  fullApp: 'https://gitee.com/junbzg/qmdjb/releases/download/v2.7.1/qimo-dajibaV2.7.1.html',
  fullAppFallback: 'https://junbzg.github.io/dajiba/qimo-dajibaV2.7.1.html',
  coreApp: 'https://gitee.com/junbzg/qmdjb/releases/download/v2.7.1/qimo-dajibaV2.7.1-core.html',
  coreAppFallback: 'https://junbzg.github.io/dajiba/qimo-dajibaV2.7.1-core.html',
  authorKit: 'https://gitee.com/junbzg/qmdjb/releases/download/v2.7.1/qimo-dajiba-author-kit-V2.7.1.zip',
  authorKitFallback: 'https://github.com/JunBzG/dajiba/releases/download/v2.7.1/qimo-dajiba-author-kit-V2.7.1.zip',
  gitee: 'https://gitee.com/junbzg/qmdjb'
};
let REGISTRY_LIVE = null;
let REGISTRY_FETCHED_AT = 0;
let REGISTRY_ERROR = '';
let LATEST_CACHE = null;

if (!state.library) state.library = { busy: '', collectionBusy: '', error: '', registrySource: '内置' };
if (!state.update) state.update = { status: 'idle', latest: null, error: '', checkedAt: 0 };

function siteBase(){ return String(SITE.base || 'https://junbzg.github.io/dajiba/').replace(/\/?$/, '/'); }
function resolveSiteUrl(rel){
  if (!rel) return '';
  if (/^https?:\/\//i.test(String(rel))) return String(rel);
  return siteBase() + String(rel).replace(/^\/+/, '');
}
function isGiteeReleaseUrl(url){ return /^https:\/\/gitee\.com\/junbzg\/qmdjb\/releases\/download\//i.test(String(url || '')); }
function appDownloadUrl(kind){ return kind === 'core' ? (SITE.coreApp || resolveSiteUrl('qimo-dajiba' + APP_LABEL + '-core.html')) : (SITE.fullApp || resolveSiteUrl('qimo-dajiba' + APP_LABEL + '.html')); }
function appDownloadFallback(kind){ return kind === 'core' ? (SITE.coreAppFallback || '') : (SITE.fullAppFallback || ''); }
function fallbackDownloadFor(url){
  url = String(url || '');
  if (!url) return '';
  if (SITE.fullApp && url === SITE.fullApp) return SITE.fullAppFallback || '';
  if (SITE.coreApp && url === SITE.coreApp) return SITE.coreAppFallback || '';
  if (SITE.authorKit && url === SITE.authorKit) return SITE.authorKitFallback || '';
  if (isGiteeReleaseUrl(url)){
    const name = url.split('/').pop();
    // 未来版本的 App / 作者包：Gitee Release 文件按同名回退 GitHub Pages / GitHub Release
    if (/^qimo-dajibaV.*\.html$/i.test(name)) return SITE.base + name;
    if (/^qimo-dajiba-author-kit-.*\.zip$/i.test(name)) return SITE.authorKitFallback || '';
    try{
      const hit = registryPacks().find(e => e && (e.download === url || (e.download && e.download.split('/').pop() === name)));
      if (hit && hit.downloadFallback) return hit.downloadFallback;
    }catch(e){}
  }
  return '';
}
async function fetchJsonCandidates(urls, opts){
  let lastErr = null;
  const seen = {};
  for (const u of (urls || [])){
    if (!u || seen[u]) continue;
    seen[u] = 1;
    try{ return { data: await fetchJson(u, opts), url: u }; }
    catch(e){ lastErr = e; }
  }
  throw lastErr || new Error('网络不可用');
}
function registryData(){ return REGISTRY_LIVE || (DATA && DATA.registry) || { packs: [], collections: [] }; }
function registryPacks(){ return (registryData().packs || []).slice(); }
function registryCollections(){ return (registryData().collections || []).slice(); }
function findRegistryEntry(id){ return registryPacks().find(p => p && p.id === id) || null; }
function findRegistryCollection(id){ return registryCollections().find(c => c && c.id === id) || null; }
function registryEntryForCollection(col){
  if (!col) return [];
  const out = [];
  (col.packs || []).forEach(ref => {
    const id = String(ref).split('@')[0];
    const e = findRegistryEntry(id);
    if (e) out.push(e);
  });
  return out;
}
function registryPackUrl(entry){ return entry ? (entry.download || resolveSiteUrl('packs/' + (entry.status === 'community' ? 'community' : 'official') + '/' + entry.id + '.qmb-bank.json')) : ''; }
function registryPackFallbackUrl(entry){ return entry ? (entry.downloadFallback || resolveSiteUrl('packs/' + (entry.status === 'community' ? 'community' : 'official') + '/' + entry.id + '.qmb-bank.json')) : ''; }
function registryDownloadFor(id){
  const e = findRegistryEntry(id);
  return e ? registryPackUrl(e) : '';
}

/* ---------------- 课程/存档数据统计（installed 与 ghost 共用） ---------------- */
function courseDataStatsInStore(st, cid){
  st = st || S;
  cid = String(cid || '');
  if (!cid) return { done: 0, wrong: 0, fav: 0, notes: 0, lists: 0, exam: 0, history: 0, rounds: 0, total: 0 };
  const prefix = cid + '/';
  const pref = k => typeof k === 'string' && k.indexOf(prefix) === 0;
  let done = 0, wrong = 0, fav = 0, notes = 0, lists = 0, exam = 0, history = 0;
  Object.keys(st.progress || {}).forEach(k => {
    const p = st.progress[k];
    if (!p || !pref(k)) return;
    if (p.done) done++;
    if (p.wrongBook) wrong++;
  });
  Object.keys(st.fav || {}).forEach(k => { if (pref(k)) fav++; });
  Object.keys(st.notes || {}).forEach(k => { if (pref(k) && String(st.notes[k] || '').trim()) notes++; });
  (st.lists || []).forEach(l => {
    if (!l || l.ephemeral) return;
    // 默认列表已退场；所有自建/例题/检索/合并列表都算用户列表进度。
    if (l.courseId === cid || (l.keys || []).some(pref)) lists++;
  });
  [].concat(st.exam || [], st.examDynamic || []).forEach(e => {
    if (!e) return;
    if (e.course === cid || (e.rows || []).some(r => r && pref(r.id))) exam++;
  });
  [].concat(st.history || [], st.historyDynamic || []).forEach(e => { if (e && (e.course === cid || pref(e.id))) history++; });
  const rounds = (st.course === cid) ? MODE_KEYS.filter(m => st.rounds && st.rounds[m]).length : 0;
  return { done, wrong, fav, notes, lists, exam, history, rounds, total: done + wrong + fav + notes + lists + exam + history };
}
function courseDataStats(cid){ return courseDataStatsInStore(S, cid); }
function courseDataIdsInStore(st){
  st = st || S;
  const ids = new Set();
  ['progress', 'fav', 'notes'].forEach(k => Object.keys(st[k] || {}).forEach(key => { if (typeof key === 'string' && key.indexOf('/') > 0) ids.add(key.split('/')[0]); }));
  (st.lists || []).forEach(l => {
    if (!l) return;
    if (l.courseId && l.courseId !== '__mix__') ids.add(l.courseId);
    (l.keys || []).forEach(k => { if (typeof k === 'string' && k.indexOf('/') > 0) ids.add(k.split('/')[0]); });
  });
  [].concat(st.exam || [], st.examDynamic || []).forEach(e => {
    if (!e) return;
    if (e.course) ids.add(e.course);
    (e.rows || []).forEach(r => { if (r && typeof r.id === 'string' && r.id.indexOf('/') > 0) ids.add(r.id.split('/')[0]); });
  });
  [].concat(st.history || [], st.historyDynamic || []).forEach(e => { if (e && e.course) ids.add(e.course); if (e && typeof e.id === 'string' && e.id.indexOf('/') > 0) ids.add(e.id.split('/')[0]); });
  (st.packs || []).forEach(p => { if (p && p.id) ids.add(p.id); });
  return Array.from(ids);
}
/** 某份存档中“有进度但无课程包”的课程（用于导入预览/导入后弹窗/星光课程） */
function missingCoursesForStore(st, installedSet){
  const installed = installedSet || new Set(Object.keys(COURSE_MAP));
  const metaById = {};
  (st.packs || []).forEach(p => { if (p && p.id) metaById[p.id] = p; });
  return courseDataIdsInStore(st).filter(id => !installed.has(id)).map(id => {
    const counts = courseDataStatsInStore(st, id);
    if (!counts.total) return null;
    const m = metaById[id] || null;
    let title = (m && m.title) || '';
    let origin = (m && m.origin) || 'unknown';
    let version = (m && m.version) || '';
    if (!title){
      const e = findRegistryEntry(id);
      if (e){ title = e.title; version = version || e.version; origin = e.status === 'official' ? 'official-pack' : 'community'; }
    }
    if (!title){
      const b = BUILTIN.find(x => x.id === id);
      if (b){ title = b.name; version = b.version || ''; origin = 'bundled'; }
    }
    return {
      id, title: title || id, version, origin,
      meta: m, counts, total: counts.total,
      bundledAvailable: BUILTIN.some(b => b.id === id),
      registryEntry: findRegistryEntry(id),
    };
  }).filter(Boolean).sort((a, b) => b.total - a.total || String(a.title).localeCompare(String(b.title), 'zh-CN'));
}
function ghostCourses(){ return missingCoursesForStore(S); }
function ghostCount(){ return ghostCourses().length; }
function ghostMetaFor(id){
  const g = ghostCourses().find(x => x.id === id);
  if (g) return g;
  const m = (S.packs || []).find(p => p && p.id === id) || null;
  return { id, title: (m && m.title) || id, meta: m, counts: courseDataStats(id), total: 0, bundledAvailable: BUILTIN.some(b => b.id === id), registryEntry: findRegistryEntry(id) };
}

/* ---------------- 存档 manifest ---------------- */
function buildArchiveManifest(){
  const out = [];
  const seen = {};
  COURSES.forEach(c => {
    const m = manifestForCourse(c);
    if (!m) return;
    if (!m.download) m.download = registryDownloadFor(c.id) || '';
    out.push(m);
    seen[c.id] = 1;
  });
  ghostCourses().forEach(g => {
    if (seen[g.id]) return;
    const m = g.meta || {};
    out.push({
      id: g.id,
      title: g.title,
      version: g.version || m.version || '',
      origin: g.origin || m.origin || 'unknown',
      sha256: m.sha256 || '',
      updatedAt: m.updatedAt || '',
      author: m.author || '',
      authorUrl: m.authorUrl || '',
      license: m.license || '',
      download: m.download || registryDownloadFor(g.id) || '',
    });
    seen[g.id] = 1;
  });
  return out;
}

/* ---------------- 课程徽章 / 行 ---------------- */
function courseOriginText(c){
  if (!c) return '';
  const lb = originLabelForCourse(c);
  if (c.bundled && c.overridden) return '覆盖内置（安装渠道：' + (c.origin === 'official-pack' ? '官方包' : (c.origin === 'community' ? '社区' : '本地')) + '）';
  return lb;
}
function courseMetaLine(c){
  const rec = packRecordOf(c.id);
  const ver = (rec && rec.packVersion) || c.version || '1.0.0';
  const up = (rec && rec.updatedAt) || c.updatedAt || '';
  const auth = (rec && rec.author) || c.author || '';
  const lic = (rec && rec.license) || c.license || '';
  return 'v' + esc(ver) + (up ? ' · 更新 ' + esc(up) : '') + (auth ? ' · ' + esc(auth) : '') + (lic ? ' · ' + esc(lic) : '');
}
function courseRowHtml(c, opts){
  opts = opts || {};
  const o = overall(c.id);
  const active = c.id === S.course;
  const isDefault = COURSES[0] && COURSES[0].id === c.id;
  return `<div class="course-row-wrap ${active ? 'on' : ''}" data-course-row="${esc(c.id)}">
    <button type="button" class="course-row-main ${active ? 'on' : ''}" data-act="course-pick" data-course="${esc(c.id)}" aria-label="切换到 ${esc(c.name)}">
      ${courseBadge(c)}
      <span class="course-info"><span class="course-name">${esc(c.name)}</span>
        <span class="course-meta">${c.qs.length} 题 · 可练 ${o.pracTotal} · 已练 ${o.seen} · 正确率 ${o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—'}</span>
        <span class="course-meta">${courseMetaLine(c)}</span>
      </span>
      <span class="course-row-badges">${originBadgeForCourse(c)}${isDefault ? badge('默认', 'brand') : ''}${active ? badge('当前', 'ok') : ''}</span>
    </button>
    <button type="button" class="btn sm icon-only course-menu-btn" data-act="course-menu" data-course="${esc(c.id)}" aria-label="${esc(c.short)} 课程设置" title="课程设置">${icon('more', 'sm')}</button>
  </div>`;
}
function ghostRowHtml(g, opts){
  opts = opts || {};
  const cts = g.counts || {};
  return `<button type="button" class="course-row ghost-row" data-act="ghost-guide" data-course="${esc(g.id)}">
    <span class="course-badge ghost-badge" aria-hidden="true">${icon('archive', 'sm')}</span>
    <span class="course-info"><span class="course-name">${esc(g.title || g.id)} ${badge('未安装', 'warn')}</span>
      <span class="course-meta">仅有存档进度 · 已练 ${cts.done || 0} · 错题 ${cts.wrong || 0} · 收藏 ${cts.fav || 0} · 列表 ${cts.lists || 0} · 模考 ${cts.exam || 0} · 日志 ${cts.history || 0}</span>
      <span class="course-meta">${g.origin === 'bundled' ? '预装课程（已卸载，可从 bundle 恢复）' : (g.origin === 'local' ? '本地课程包（未安装，来源线索仅来自存档）' : (g.origin === 'official-pack' ? '官方课程包（未安装）' : (g.origin === 'community' ? '社区课程包（未安装）' : '未知来源（仅存档）')))}</span>
    </span>
    <span class="badge warn">点此安装/处理</span>
  </button>`;
}
function courseSwitcherRows(){
  const rows = COURSES.map(c => courseRowHtml(c)).join('');
  const ghosts = ghostCourses().map(g => ghostRowHtml(g)).join('');
  if (!rows && !ghosts) return `<div class="empty-state compact"><div class="empty-illus" aria-hidden="true">${icon('inbox', 'lg')}</div><div class="empty-title">还没有课程</div><div class="empty-desc">去课程库安装，或恢复预装/导入本地课程包。</div></div>`;
  return rows + (ghosts ? `<div class="ghost-sep"><span>未安装但有存档进度</span><span class="badge neutral">${ghostCourses().length} 门</span></div>${ghosts}` : '');
}

/* ---------------- 课程切换弹层 ---------------- */
function openCourseSwitcher(){
  const cur = curCourse();
  const ghosts = ghostCourses().length;
  const coreMissing = DATA.edition === 'core' ? registryPacks().filter(p => p.status === 'official' && !COURSE_MAP[p.id]) : [];
  modal('课程与课程库', `<div class="course-list" data-testid="course-switcher">${courseSwitcherRows()}</div>
    ${coreMissing.length ? `<div class="banner info compact" style="margin-top:10px"><span class="banner-icon">${icon('info', 'sm')}</span><div class="banner-body"><div class="banner-text">当前是<b>核心版</b>，仅预装最近更新的 3 门官方课程；还有 ${coreMissing.length} 门官方课程（${coreMissing.map(p => esc(p.title || p.id)).join('、')}）未预装，可在「更多课程」安装或下载全量 App。</div></div></div>` : ''}
    <div class="source-note" style="margin-top:10px">${icon('info', 'sm')} 课程可切换、排序、卸载、恢复预装；来源由安装渠道/Registry 判定，离线手工导入为本地/未验证。进度按课程 id/题号保留，卸载后可在数据管理重置或清除。</div>`,
    { cls: 'wide course-modal', sub: cur ? ('当前：' + esc(cur.name) + (ghosts ? ' · 另有 ' + ghosts + ' 门未安装课程' : '')) : '还没有已安装课程', foot: `<button type="button" class="btn sm secondary" data-act="courseorder">${icon('sliders', 'sm')} 调整顺序</button><button type="button" class="btn sm secondary" data-act="importbank">${icon('upload', 'sm')} 导入课程包</button><button type="button" class="btn sm primary grow" data-act="go-library">${icon('more', 'sm')} 更多课程</button>` });
}

/* ---------------- 课程设置/菜单 ---------------- */
function openCourseMenu(id){
  const c = COURSE_MAP[id];
  if (!c) return;
  const idx = COURSES.findIndex(x => x.id === id);
  const rec = packRecordOf(id);
  const bundled = BUILTIN.some(b => b.id === id);
  const dirs = c.dirs || [];
  const hidden = hiddenDirList(id);
  const knN = Object.keys(knowledgeFor(c) || {}).length;
  const cur = c.id === S.course;
  const over = !!(c.bundled && c.overridden);
  const p = packObjectForCourse(c);
  const packSha = p ? p.sha256 : '';
  openModal({
    title: '课程设置 · ' + esc(c.short || c.name),
    sub: '',
    cls: 'wide course-menu-modal',
    body: `<div id="courseMenu" data-course-id="${esc(id)}">
      <div class="course-menu-head">
        ${courseBadge(c)}
        <div class="grow"><b>${esc(c.name)}</b><div class="tiny">${esc(c.id)} · ${c.qs.length} 题 · ${c.dirs.filter(d => !d.pseudo).length} 个方向 · ${knN} 章知识卡</div></div>
        <div class="course-row-badges">${originBadgeForCourse(c)}${c.id === (COURSES[0] || {}).id ? badge('默认', 'brand') : ''}${cur ? badge('当前', 'ok') : ''}</div>
      </div>
      <div class="course-detail-grid">
        <div><span>来源</span><b>${esc(courseOriginText(c))}</b></div>
        <div><span>版本 / 更新</span><b>${esc((rec && rec.packVersion) || c.version || '1.0.0')}${((rec && rec.updatedAt) || c.updatedAt) ? ' · ' + esc((rec && rec.updatedAt) || c.updatedAt) : ''}</b></div>
        <div><span>作者</span><b>${c.authorUrl ? `<a href="${esc(c.authorUrl)}" target="_blank" rel="noopener noreferrer">${esc(c.author || '未标注')}</a>` : esc(c.author || '未标注')}</b></div>
        <div><span>许可</span><b>${esc(c.license || '未标注')}</b></div>
        <div><span>包 SHA-256</span><b class="mono tiny">${esc(packSha ? packSha.slice(0, 16) + '…' : '—')}</b></div>
        <div><span>存储</span><b>${rec ? '已安装用户包（IndexedDB）' : (bundled ? '预装 bundle' : '—')}</b></div>
      </div>
      ${c.credits ? `<div class="source-note" style="margin-top:8px">${icon('info', 'sm')} ${esc(c.credits)}</div>` : ''}
      ${over ? `<div class="banner info compact" style="margin-top:8px"><span class="banner-icon">${icon('info', 'sm')}</span><div class="banner-body"><div class="banner-text">当前使用安装包覆盖内置课程；内置原始副本仍保留，可“移除覆盖并恢复预装”。</div></div></div>` : ''}
      ${hidden.length ? `<div class="source-note" style="margin-top:6px">${icon('shield', 'sm')} 已屏蔽方向：${hidden.map(k => { const d = dirs.find(x => x.k === k); return d ? (d.icon ? d.icon + ' ' : '') + (d.short || d.name) : k; }).join('、')}（不影响手动列表/错题/收藏/搜索）。</div>` : ''}
      <div class="course-menu-actions">
        ${!cur ? `<button type="button" class="btn primary" data-act="course-pick" data-course="${esc(id)}">${icon('play', 'sm')} 切换到本课程</button>` : ''}
        <button type="button" class="btn secondary" data-act="course-export" data-bank-export="${esc(id)}">${icon('download', 'sm')} 导出课程包</button>
        <button type="button" class="btn secondary" data-act="open-dir-settings" data-course="${esc(id)}">${icon('sliders', 'sm')} 方向设置</button>
      </div>
      <div class="course-menu-row">
        <span class="tiny">排序第 ${idx + 1} 位</span>
        <div class="row" style="gap:6px">
          <button type="button" class="btn sm secondary" data-course-up="${esc(id)}" ${idx === 0 ? 'disabled' : ''}>${icon('chevron-up', 'sm')} 上移</button>
          <button type="button" class="btn sm secondary" data-course-down="${esc(id)}" ${idx === COURSES.length - 1 ? 'disabled' : ''}>${icon('chevron-down', 'sm')} 下移</button>
        </div>
      </div>
      <div class="course-menu-row">
        <span class="tiny">重置/清除学习数据请到「我的 → 数据管理」；卸载课程不会删除进度、列表与日志。</span>
        <button type="button" class="btn sm ghost" data-act="go-data-manage" data-course="${esc(id)}">${icon('archive', 'sm')} 去数据管理</button>
      </div>
      <div class="course-danger-row">
        ${over ? `<button type="button" class="btn sm secondary" data-act="restore-preinstall" data-course="${esc(id)}">${icon('refresh', 'sm')} 移除覆盖并恢复预装</button>` : ''}
        <button type="button" class="btn sm danger" data-act="course-uninstall" data-course="${esc(id)}" data-bank-remove="${esc(id)}">${icon('trash', 'sm')} 卸载课程（保留进度）</button>
      </div>
    </div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">关闭</button>${!cur ? `<button type="button" class="btn primary grow" data-act="course-pick" data-course="${esc(id)}">${icon('play', 'sm')} 切换</button>` : ''}`
  });
}
function refreshCourseMenu(id){
  if ($('#courseMenu')) openCourseMenu(id);
  else if ($('#courseOrderList')){ refreshOrderList(); }
}

/* ---------------- 方向设置（从「我的」迁入课程菜单；行为与旧 hiddenDirs 一致） ---------------- */
function courseDirRowsHtml(cid){
  const c = COURSE_MAP[cid];
  if (!c) return '';
  return (c.dirs || []).filter(d => !d.pseudo).map(d => {
    const hidden = isDirHidden(cid, d.k);
    const n = c.qs.filter(q => q.dir === d.k).length;
    return `<div class="dirshield-row"><span class="dir-dot" style="background:${esc(d.color || '#64748b')}"></span><div class="grow"><b>${esc((d.icon ? d.icon + ' ' : '') + d.name)}</b><div class="tiny">${n} 题 · ${esc(d.short || d.name)}</div></div><button type="button" class="switch ${hidden ? '' : 'on'}" role="switch" aria-checked="${!hidden}" aria-label="${hidden ? '恢复' : '屏蔽'} ${esc(d.short || d.name)}" data-toggle-dir="${esc(d.k)}" data-course="${esc(cid)}"></button></div>`;
  }).join('');
}
function openCourseDirSettings(cid){
  cid = cid || S.course;
  const c = COURSE_MAP[cid];
  if (!c){ notify('当前没有可用课程', 'warn'); return; }
  const hidden = hiddenDirList(cid);
  modal('方向设置 · ' + esc(c.short || c.name), `<div id="courseDirModal" data-course-id="${esc(cid)}">
    <div class="setting-desc" style="margin-bottom:9px">屏蔽后不进入练习、默认列表、可练池、多学科混刷与模考组卷；至少保留一个可见方向。必须先有可见方向才能开始练习。</div>
    <div class="dirshield">${courseDirRowsHtml(cid)}</div>
    <details class="acc"><summary>屏蔽范围说明</summary><div class="in">屏蔽影响：顺序 / 随机 / 闪记 / 速览 / 极速抢答（通过默认列表与可练池）、多学科混刷、模考组卷与「未刷题」来源。手动从「全部题目 / 方向 / 题型 / 手动勾选」建列表时仍可显式选择被屏蔽方向的题。错题本、收藏、检索、答题日志、知识卡不受影响。此开关仍沿用旧版 <code class="inl">hiddenDirs</code> 状态。</div></details>
    ${hidden.length ? `<div class="source-note" style="margin-top:8px">${icon('shield', 'sm')} 当前已屏蔽：${hidden.map(k => { const d = c.dirs.find(x => x.k === k); return d ? (d.icon ? d.icon + ' ' : '') + (d.short || d.name) : k; }).join('、')}</div>` : ''}
  </div>`, { cls: 'wide', foot: `<button type="button" class="btn secondary grow" data-go="me">${icon('archive', 'sm')} 数据管理</button><button type="button" class="btn primary grow" data-close="1">完成</button>` });
}

/* ---------------- 卸载 / 恢复 / 导出课程包 ---------------- */
function confirmUninstallFlow(id){
  const c = COURSE_MAP[id];
  if (!c) return;
  const bundled = BUILTIN.some(b => b.id === id);
  const wasCurrent = S.course === id;
  const remaining = COURSES.length - 1;
  confirmDialog({
    title: '卸载「' + c.name + '」？',
    sub: '卸载课程包，不删除学习数据',
    body: '<div class="confirm-warn">' + icon('alert') + ' 卸载后该课程从列表隐藏；进度、错题、收藏、笔记、列表、模考记录与日志全部保留，重新安装或恢复预装后按题号恢复。</div>' +
      (wasCurrent ? `<div class="source-note" style="margin-top:6px">${icon('info', 'sm')} 当前课程将被移除，会自动切换到${remaining > 0 ? '排序第一的下一门课程' : '无课程空状态'}。</div>` : '') +
      (bundled ? `<div class="source-note" style="margin-top:6px">${icon('info', 'sm')} 这是预装课程：bundle 内原始副本保留，可随时“恢复预装”。</div>` : ''),
    okLabel: '卸载（保留进度）',
    danger: true,
    onOk: () => {
      const ok = uninstallCourse(id);
      closeModal(true);
      if (!ok){ notify('卸载失败：未找到课程或存储异常', 'error'); return; }
      applyTheme();
      if (wasCurrent) go('practice', { flash: '已卸载「' + c.short + '」；进度保留，可在课程库重新安装或恢复预装。', flashType: 'warn' });
      else render();
      notify('已卸载课程，进度与列表保留', 'success', { duration: 2200 });
    }
  });
}
function restoreBundledFlow(id){
  const b = BUILTIN.find(x => x.id === id);
  if (!b){ notify('bundle 中没有这门预装课程', 'warn'); return; }
  const over = !!(COURSE_MAP[id] && COURSE_MAP[id].overridden);
  confirmDialog({
    title: (over ? '移除覆盖包并恢复预装？' : '恢复预装课程？'),
    sub: '恢复 ' + b.name,
    body: (over ? '将移除当前同 id 的安装包，改用 bundle 内置原始课程。' : '将重新启用预装课程；进度、列表与日志按题号保留。') + ' 若已有该课程进度，会直接恢复。',
    okLabel: over ? '移除覆盖并恢复' : '恢复预装',
    onOk: () => {
      const ok = restoreBundledCourse(id);
      closeModal(true);
      if (!ok){ notify('恢复失败：bundle 中没有该课程', 'error'); return; }
      go('practice', { flash: '已恢复预装课程「' + (b.short || b.name) + '」。', flashType: 'success' });
      notify('已恢复预装', 'success', { duration: 2000 });
    }
  });
}
function restoreAllBundledCourses(){
  BUILTIN.forEach(b => {
    if (packRecordOf(b.id)){
      setPackRecords(PACK_RECORDS.filter(r => r.id !== b.id));
      persistPackRecord({ id: b.id }, true);
    }
  });
  S.set.removedBundled = [];
  const ids = BUILTIN.slice().sort(courseDefaultCompare).map(b => b.id);
  COURSES.forEach(c => { if (ids.indexOf(c.id) < 0) ids.push(c.id); });
  S.set.courseOrder = ids;
  buildCatalog();
  applyCourseOrder();
  syncCurrentCourse();
  ensureDefaultLists();
  save(true);
  return ids.length;
}
function restoreAllBundledFlow(){
  confirmDialog({
    title: '恢复预装课程？',
    sub: '从当前 App bundle 恢复全部预装课程',
    body: '预装课程会按 bundle 重新启用；同 id 的用户覆盖包会被移除（可再导入）；进度、错题、收藏、笔记、列表、模考与日志全部保留并按题号恢复。',
    okLabel: '恢复预装',
    onOk: () => {
      const n = restoreAllBundledCourses();
      closeModal(true);
      go('practice', { flash: '已恢复 ' + n + ' 门预装课程。', flashType: 'success' });
      notify('已恢复预装', 'success', { duration: 2000 });
    }
  });
}
function exportCoursePack(id){
  const c = COURSE_MAP[id];
  if (!c){ notify('没有找到这个课程', 'warn'); return; }
  const pack = packObjectForCourse(c);
  if (!pack){ notify('无法生成课程包', 'error'); return; }
  try{
    download((c.short || c.id) + '-课程包-V' + (pack.packVersion || '1.0.0') + '.qmb-bank.json', JSON.stringify(pack, null, 2), 'application/json;charset=utf-8');
    notify('已开始下载课程包（含作者/许可与 SHA-256 记录；仅个人迁移，请勿公开分享第三方内容）', 'success', { duration: 3000 });
  }catch(e){ notify('导出失败：' + (e && e.message ? e.message : '浏览器不支持'), 'error'); }
}

/* ---------------- 直接下载链接：fetch → Blob → 保存，不跳转到原始文件 ----------------
   HTML download 属性在跨源（file:// 打开离线 App → GitHub Pages）或部分手机/内嵌浏览器
   会被忽略，浏览器直接导航到 .json/.html，用户会看到原始 JSON。这里改为先 fetch
   （Pages 提供 CORS），再生成 Blob 触发保存；失败时明确提示且不自动打开原始文件。
   已带 Content-Disposition: attachment 的 Release 资产（zip）保持直接链接。 */
const DOWNLOAD_INFLIGHT = new Set();
function isAttachmentDownloadUrl(url){
  // GitHub Release zip 直链；Gitee 附件改走 fetch→Blob 以便失败时自动回退 GitHub
  return /^https?:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(url) || (/\.zip(?:[?#]|$)/i.test(url) && !isGiteeReleaseUrl(url));
}
function filenameFromDownloadUrl(url){
  try{
    const u = new URL(url, location.href);
    const base = decodeURIComponent(String(u.pathname || '').split('/').pop() || '');
    return base || 'download.bin';
  }catch(e){ return 'download.bin'; }
}
function copyDownloadUrl(text){
  const ok = () => notify('已复制下载链接', 'success', { duration: 1700 });
  const fail = () => notify('复制失败：请手动选择链接文本复制', 'warn', { duration: 2600 });
  const fallback = () => {
    try{
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      const done = document.execCommand('copy'); ta.remove();
      if (done) ok(); else fail();
    }catch(e){ fail(); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(ok, fallback);
  } else fallback();
}
function openDownloadErrorDialog(url, filename, reason, fallbackUrl){
  openModal({
    title: '下载未开始',
    sub: '未自动打开原始文件；可重试或复制链接',
    cls: 'narrow download-error-modal',
    body: `<div class="import-error" data-testid="download-error" role="alert"><span class="import-error-icon">${icon('alert')}</span><div><b>${esc(filename)} 未能直接保存</b><div class="import-error-msg">${esc(reason || '网络不可用或浏览器不允许下载')}</div><div class="tiny">没有写入任何文件，也没有跳转到原始 JSON / 网页。常见原因：当前离线、网络被拦截、跨域限制或浏览器不允许脚本保存文件。</div></div></div>
      <div class="stack" style="margin-top:10px">
        <button type="button" class="btn primary block" data-act="download-retry" data-url="${esc(url)}" data-fallback="${esc(fallbackUrl || '')}" data-name="${esc(filename)}">${icon('download')} 重试下载（自动尝试备用源）</button>
        <button type="button" class="btn secondary block" data-act="download-copy" data-url="${esc(url)}">${icon('copy')} 复制下载链接</button>
      </div>
      <div class="source-note" style="margin-top:8px">${icon('info', 'sm')} <span>已自动尝试 Gitee 主源与 GitHub 备用源。复制链接后可在联网时打开；若浏览器仍直接显示文件内容，请使用浏览器菜单「另存为」。课程包也可在课程库重新安装/下载。</span></div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">关闭</button>`
  });
}
async function downloadRemoteToFile(url, filename, fallbackUrl){
  filename = filename || filenameFromDownloadUrl(url);
  if (DOWNLOAD_INFLIGHT.has(url)){ notify('正在准备下载，请稍候…', 'info', { duration: 1500 }); return false; }
  DOWNLOAD_INFLIGHT.add(url);
  notify('正在获取 ' + filename + ' …', 'info', { duration: 1600 });
  const fallback = fallbackUrl || fallbackDownloadFor(url);
  const candidates = [url, fallback].filter((u, i, arr) => u && arr.indexOf(u) === i);
  let lastReason = '网络不可用';
  for (const u of candidates){
    let timer = null, ctrl = null;
    try{
      if (typeof fetch !== 'function') throw new Error('当前浏览器不支持联网下载');
      try{ ctrl = new AbortController(); }catch(e){}
      if (ctrl) timer = setTimeout(() => { try{ ctrl.abort(); }catch(e){} }, 90000);
      const res = await fetch(u, { method: 'GET', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (!res || res.ok === false) throw new Error('HTTP ' + (res && res.status || '错误'));
      const blob = await res.blob();
      if (!blob || !blob.size) throw new Error('文件为空');
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl; a.download = filename; a.style.display = 'none'; a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try{ URL.revokeObjectURL(objUrl); }catch(e){} }, 60000);
      notify('已开始下载：' + filename + (u === url && /gitee\.com/i.test(u) ? '（Gitee 主源）' : (fallback ? '（已回退 GitHub 备用源）' : '')) + (navigator.userAgent && /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '（若浏览器打开预览，请用分享/存储到文件）' : ''), 'success', { duration: 2600 });
      DOWNLOAD_INFLIGHT.delete(url);
      return true;
    }catch(e){
      lastReason = e && e.name === 'AbortError' ? '请求超时（90 秒）' : (e && e.message ? e.message : '网络不可用');
    }finally{
      if (timer) clearTimeout(timer);
    }
  }
  openDownloadErrorDialog(url, filename, lastReason, fallback);
  DOWNLOAD_INFLIGHT.delete(url);
  return false;
}
function interceptDownloadAnchor(a, ev){
  if (!a) return false;
  const href = a.getAttribute('href') || '';
  if (!/^https?:\/\//i.test(href)) return false;          // blob/data/本地锚点交给浏览器默认行为
  if (isAttachmentDownloadUrl(href)) return false;        // Release zip 自带 attachment；直接链接即可
  if (ev && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0)) return false;
  ev.preventDefault();
  downloadRemoteToFile(href, a.getAttribute('download') || filenameFromDownloadUrl(href), a.getAttribute('data-fallback') || fallbackDownloadFor(href));
  return true;
}

/* ---------------- 重置学习数据 / 清除幽灵课程（全部在数据管理） ---------------- */
function resetCourseData(cid, opts){
  opts = opts || {};
  const clearLists = !!opts.clearLists;
  const c = COURSE_MAP[cid];
  const ghost = !c;
  const prefix = cid + '/';
  const isPref = k => typeof k === 'string' && k.indexOf(prefix) === 0;
  let removed = 0;
  ['progress', 'fav', 'notes'].forEach(field => {
    const obj = S[field] || {};
    Object.keys(obj).forEach(k => { if (isPref(k)){ delete obj[k]; removed++; } });
  });
  ['exam', 'examDynamic'].forEach(field => {
    S[field] = (S[field] || []).filter(e => {
      if (!e) return false;
      const hit = e.course === cid || (e.rows || []).some(r => r && isPref(r && r.id));
      if (hit) removed++;
      return !hit;
    });
  });
  ['history', 'historyDynamic'].forEach(field => {
    S[field] = (S[field] || []).filter(e => {
      if (!e) return false;
      const hit = e.course === cid || isPref(e.id);
      if (hit) removed++;
      return !hit;
    });
  });
  if (S.course === cid){
    S.rounds = {};
    if (typeof clearExamSession === 'function') clearExamSession();
    if (state){ state.summary = null; if (state.examReport && state.examReport.course === cid) state.examReport = null; }
  } else {
    // 当前不是该课程：只清理该课程的当前轮（若有独立保存）
    Object.keys(S.rounds || {}).forEach(m => {
      const rd = S.rounds[m];
      if (rd && Array.isArray(rd.keys) && rd.keys.some(isPref)){ delete S.rounds[m]; removed++; }
    });
    const pending = (typeof readExamSession === 'function') ? readExamSession() : null;
    if (pending && pending.course === cid && typeof clearExamSession === 'function') clearExamSession();
  }
  if (clearLists){
    // 幽灵课程“清除存档进度”：同时移除仅属于该课程的列表与混合列表中的该课程题号，清除后灰色项消失
    const before = (S.lists || []).length;
    S.lists = (S.lists || []).map(l => {
      if (!l) return null;
      if (l.courseId === cid) return null;
      const keys = (l.keys || []).filter(k => !isPref(k));
      if (keys.length !== (l.keys || []).length){
        if (!keys.length) return null;
        l.keys = keys;
        l.updatedAt = Date.now();
      }
      return l;
    }).filter(Boolean);
    if ((S.lists || []).length !== before) removed++;
    S.recentListIds = (S.recentListIds || []).filter(id => !!listById(id));
    if (S.scopeByCourse && S.scopeByCourse[cid]) delete S.scopeByCourse[cid];
    Object.keys(S.scopeByCourse || {}).forEach(k => {
      const sc = S.scopeByCourse[k];
      if (sc && sc.kind === 'list' && !listById(sc.id)) S.scopeByCourse[k] = { kind: 'dynamic', id: 'all' };
    });
  }
  if (ghost){
    const left = courseDataStatsInStore({ progress: S.progress, fav: S.fav, notes: S.notes, lists: S.lists, exam: S.exam, examDynamic: S.examDynamic, history: S.history, historyDynamic: S.historyDynamic, course: S.course, rounds: {} }, cid);
    if (!left.total) removeGhostManifest(cid);
  }
  S = normalizeStore(S);
  if (ghost) S = normalizeStore(S);
  ensureDefaultLists();
  syncCurrentCourse();
  save(true);
  return { ok: true, removed, ghost };
}
function resetCourseDataFlow(cid, ghost){
  const c = COURSE_MAP[cid];
  const stats = courseDataStatsInStore(S, cid);
  const isGhost = ghost == null ? !c : !!ghost;
  const name = c ? c.name : (ghostMetaFor(cid).title || cid);
  const rows = `<div class="reset-scope-grid">
    <div><span>作答/进度</span><b>${stats.done} 题</b></div>
    <div><span>错题本</span><b>${stats.wrong} 题</b></div>
    <div><span>收藏</span><b>${stats.fav} 题</b></div>
    <div><span>笔记</span><b>${stats.notes} 题</b></div>
    <div><span>相关列表</span><b>${stats.lists} 个</b></div>
    <div><span>模考/日志</span><b>${stats.exam} / ${stats.history}</b></div>
  </div>`;
  confirmDialog({
    title: isGhost ? ('清除「' + name + '」的存档进度？') : ('重置「' + name + '」的学习数据？'),
    sub: isGhost ? '该课程当前未安装，仅有存档进度' : '只影响本课程；课程包与其他课程保留',
    body: (isGhost
      ? '<div class="confirm-warn">' + icon('alert') + ' 不可撤销。将清除该课程作答、错题本、收藏、笔记、相关列表、当前轮、模考报告与答题日志；清除后该课程不再以灰色项出现。</div>'
      : '<div class="confirm-warn">' + icon('alert') + ' 不可撤销。将清除该课程的作答、错题本、收藏、笔记、各模式当前轮、模考报告与答题日志。</div>' + '<div class="source-note" style="margin-top:6px">' + icon('shield', 'sm') + ' 保留：课程包与安装状态、所有列表（题目与顺序不变，进度归零）、偏好/主题/排序、当前课程、其他课程。建议先导出完整备份。</div>') + rows +
      '<div class="source-note" style="margin-top:6px">' + icon('info', 'sm') + ' 重置后默认列表仍可用，题目数量不变，进度为 0；不会自动生成新列表。</div>',
    okLabel: isGhost ? '清除存档进度' : '重置学习数据',
    danger: true,
    onOk: () => {
      const r = resetCourseData(cid, { clearLists: isGhost });
      closeModal(true);
      if (view === 'run'){ go('practice'); return; }
      if (view === 'me' || view === 'data'){ render(); } else { go('me'); }
      notify(isGhost ? '已清除该课程的存档进度' : '已重置该课程的学习数据', 'success', { duration: 2000 });
    }
  });
}

/* ---------------- 课程库 / 更多课程 ---------------- */
function fetchJson(url, opts){
  opts = opts || {};
  const ms = opts.timeout || 15000;
  return new Promise((resolve, reject) => {
    let timer = null;
    let ctrl = null;
    try{ if (typeof AbortController !== 'undefined') ctrl = new AbortController(); }catch(e){}
    if (ctrl) timer = setTimeout(() => { try{ ctrl.abort(); }catch(e){} }, ms);
    if (typeof fetch !== 'function'){ if (timer) clearTimeout(timer); reject(new Error('当前浏览器不支持联网获取')); return; }
    fetch(url, { method: 'GET', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(res => {
        if (!res.ok) throw new Error('HTTP ' + res.status + (res.status === 404 ? '（文件不存在）' : ''));
        return res.text();
      })
      .then(text => {
        if (timer) clearTimeout(timer);
        let obj;
        try{ obj = JSON.parse(text); }catch(e){ reject(new Error('返回内容不是合法 JSON：' + e.message)); return; }
        resolve(obj);
      })
      .catch(err => {
        if (timer) clearTimeout(timer);
        if (err && err.name === 'AbortError') reject(new Error('请求超时（' + Math.round(ms / 1000) + ' 秒）'));
        else reject(err || new Error('网络请求失败'));
      });
  });
}
function registryState(entry){
  const c = COURSE_MAP[entry.id];
  const want = String(entry.sha256 || '');
  if (c){
    const cur = packObjectForCourse(c);
    const curSha = cur ? cur.sha256 : '';
    if (c.origin === 'bundled' && !c.overridden && curSha === want) return { key: 'bundled', label: '已预装', installed: true, same: true, canInstall: false };
    if (curSha === want){
      if (c.origin === 'official-pack' && entry.status === 'official') return { key: 'installed', label: '已安装', installed: true, same: true, canInstall: false };
      if (c.origin === 'community' && entry.status === 'community') return { key: 'installed', label: '已安装', installed: true, same: true, canInstall: false };
      if (c.origin === 'bundled') return { key: 'bundled', label: '已预装', installed: true, same: true, canInstall: false };
      return { key: 'installed-local', label: '已安装（本地）', installed: true, same: true, canInstall: entry.status === 'official' || entry.status === 'community' };
    }
    return { key: 'update', label: '可更新', installed: true, same: false, canInstall: true };
  }
  const b = BUILTIN.find(x => x.id === entry.id);
  if (b){
    const bp = bundledPackFor(entry.id);
    if (bp && bp.sha256 === want) return { key: 'restore-bundled', label: '可恢复预装', installed: false, same: true, canInstall: true, restoreBundled: true };
  }
  return { key: 'not-installed', label: '未安装', installed: false, same: false, canInstall: true };
}
function entryStatusBadge(entry, st){
  const bits = [];
  if (entry.status === 'official') bits.push(badge('官方', 'brand'));
  else bits.push(badge('社区 · 未验证', 'purple'));
  bits.push(badge(st.label, st.installed ? 'ok' : (st.key === 'update' ? 'warn' : 'neutral')));
  return bits.join(' ');
}
function registryPackRowHtml(entry){
  const st = registryState(entry);
  const url = registryPackUrl(entry);
  const kb = entry.size ? Math.max(1, Math.round(entry.size / 1024)) : 0;
  const rec = packRecordOf(entry.id);
  const installLabel = st.key === 'restore-bundled' ? '恢复预装' : (st.key === 'update' ? ('更新到 v' + (entry.version || '?')) : (st.key === 'installed-local' ? '从' + (entry.status === 'official' ? '官方' : '社区') + '渠道安装' : '安装到 App'));
  return `<article class="pack-card ${st.installed ? 'installed' : ''}" data-pack-id="${esc(entry.id)}" data-pack-status="${esc(entry.status)}">
    <div class="pack-card-head">
      ${courseBadge({ id: entry.id, name: entry.title, short: entry.short, icon: entry.icon || '📚', color: entry.color || '#0f766e' })}
      <div class="grow"><div class="pack-title">${esc(entry.title || entry.id)} ${entryStatusBadge(entry, st)}</div>
        <div class="tiny">${esc(entry.id)} · v${esc(entry.version || '1.0.0')}${entry.updatedAt ? ' · 更新 ' + esc(entry.updatedAt) : ''}${kb ? ' · 约 ' + kb + ' KB' : ''}</div>
        <div class="tiny">作者：${entry.authorUrl ? `<a href="${esc(entry.authorUrl)}" target="_blank" rel="noopener noreferrer">${esc(entry.author || '未标注')}</a>` : esc(entry.author || '未标注')} · 许可：${esc(entry.license || '未标注')}</div>
      </div>
    </div>
    ${entry.summary ? `<div class="pack-summary">${esc(entry.summary)}</div>` : ''}
    <div class="pack-actions">
      ${st.canInstall ? `<button type="button" class="btn sm primary" data-act="registry-install" data-course="${esc(entry.id)}" ${state.library.busy === entry.id ? 'disabled' : ''}>${icon(state.library.busy === entry.id ? 'clock' : 'download', 'sm')} ${esc(state.library.busy === entry.id ? '安装中…' : installLabel)}</button>` : `<span class="badge ok">${icon('check', 'sm')} ${esc(st.label)}</span>`}
      <a class="btn sm secondary" href="${esc(url)}" download="${esc(entry.id + '.qmb-bank.json')}" rel="noopener noreferrer">${icon('download', 'sm')} 直接下载课程包</a>
      ${st.installed ? `<button type="button" class="btn sm ghost" data-act="course-menu" data-course="${esc(entry.id)}">${icon('settings', 'sm')} 课程设置</button>` : ''}
    </div>
    ${rec ? `<div class="pack-note tiny">已装 v${esc(rec.packVersion || '1.0.0')} · 来源 ${esc(originLabelForCourse(COURSE_MAP[entry.id] || {}))}</div>` : ''}
    ${st.key === 'installed-local' ? `<div class="pack-note tiny">内容相同但来源不同；从官方渠道安装会按渠道标记来源。</div>` : ''}
  </article>`;
}
function collectionCardHtml(col){
  const entries = registryEntryForCollection(col);
  const total = entries.reduce((a, e) => a + (Number(e.size) || 0), 0);
  const status = col.status === 'official' ? badge('官方', 'brand') : badge('社区 · 未验证', 'purple');
  const title = col.id === 'all-official' ? '安装全部官方课程包（不替换 App）' : '安装社区课程集合';
  return `<article class="collection-card" data-collection-id="${esc(col.id)}">
    <div class="pack-card-head"><span class="icon-tile ${col.status === 'official' ? 'brand' : 'purple'}">${icon(col.status === 'official' ? 'layers' : 'sparkles')}</span><div class="grow"><div class="pack-title">${esc(col.title || title)} ${status}</div><div class="tiny">${esc(col.description || '')}</div><div class="tiny">${entries.length} 门课程 · 约 ${Math.max(1, Math.round(total / 1024))} KB · 作者：${esc(col.author || '见课程')} · 许可：${esc(col.license || '见各课程')}</div></div></div>
    <div class="btn-row" style="margin-top:8px">
      <button type="button" class="btn sm primary" data-act="install-collection" data-collection="${esc(col.id)}" ${state.library.collectionBusy === col.id ? 'disabled' : ''}>${icon('download', 'sm')} ${esc(state.library.collectionBusy === col.id ? '安装中…' : (col.id === 'all-official' ? '安装全部官方课程包' : '安装社区合集'))}</button>
      ${col.id === 'all-official' ? `<a class="btn sm secondary" href="${esc(appDownloadUrl('full'))}" download="qimo-dajiba${esc(APP_LABEL)}.html" rel="noopener noreferrer">${icon('download', 'sm')} 下载全量 App</a>` : ''}
    </div>
    <div class="pack-note tiny">${col.id === 'all-official' ? '仅安装缺少/可更新的官方课程包；失败可下载或本地导入。' : '社区内容按作者许可收录，未验证；不进入预装/核心/默认。'}</div>
  </article>`;
}
function tplLibrary(){
  const packs = registryPacks();
  const official = packs.filter(p => p.status === 'official');
  const community = packs.filter(p => p.status === 'community');
  const cols = registryCollections();
  const installedCount = COURSES.length;
  const userPacks = PACK_RECORDS.slice();
  const srcLabel = state.library.registrySource || (REGISTRY_LIVE ? '已刷新（在线）' : '内置（离线可用）');
  return `<div class="library-page" data-view-root="library">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button></div>
    <header class="page-head">
      <div class="page-head-main"><h1 class="page-title">更多课程</h1></div>
      <div class="page-actions"><button type="button" class="btn secondary" data-act="registry-refresh" ${state.library.busy ? 'disabled' : ''}>${icon('refresh')} 刷新官方课程列表</button><button type="button" class="btn secondary" data-act="go-updates">${icon('download')} 检查更新</button><button type="button" class="btn primary" data-act="importbank">${icon('upload')} 导入本地课程包</button></div>
    </header>
    ${state.library.error ? `<div class="banner warn" role="alert"><span class="banner-icon">${icon('alert')}</span><div class="banner-body"><div class="banner-text">${esc(state.library.error)} 可继续使用内置课程库，或从 <a href="${esc(SITE.release || SITE.repo)}" target="_blank" rel="noopener noreferrer">Release</a> 手工下载。</div></div></div>` : ''}
    <section class="card library-summary">
      <div class="rail-title"><span>当前安装</span><span class="badge brand">${installedCount} 门课程</span></div>
      <div class="tiny" style="line-height:1.7">当前 App：${esc(DATA.edition === 'core' ? '核心版' : '全量版')} · 预装 ${BUILTIN.length} 门 · 用户课程包 ${PACK_RECORDS.length} 个${ghostCount() ? ' · ' + ghostCount() + ' 门仅存档进度' : ''}</div>
      <div class="btn-row" style="margin-top:8px">
        <a class="btn sm primary" href="${esc(SITE.fullApp || resolveSiteUrl('qimo-dajiba' + APP_LABEL + '.html'))}" download="qimo-dajiba${esc(APP_LABEL)}.html" rel="noopener noreferrer">${icon('download', 'sm')} 下载全量 App（单文件）</a>
        <button type="button" class="btn sm secondary" data-act="go-updates">${icon('refresh', 'sm')} 检查更新</button>
        <button type="button" class="btn sm ghost" data-act="open-import">${icon('archive', 'sm')} 导入完整备份/进度</button>
      </div>
      <div class="source-note" style="margin-top:8px">${icon('shield', 'sm')} 下载新版前建议先导出完整备份。</div>
    </section>
    <section class="section">
      <div class="section-head"><div><div class="section-title">官方课程库 <span class="count-pill">${official.length}</span></div><div class="section-sub">${esc(srcLabel)}</div></div></div>
      <div class="pack-grid">${official.map(registryPackRowHtml).join('') || emptyState({ icon: 'inbox', title: '暂无官方课程', desc: '可先刷新课程列表或导入本地包。' })}</div>
      <div class="collection-grid">${cols.filter(c => c.id === 'all-official').map(collectionCardHtml).join('')}</div>
    </section>
    <section class="section">
      <div class="section-head"><div><div class="section-title">社区课程集合 <span class="count-pill">${community.length}</span></div><div class="section-sub">社区 / 未验证</div></div></div>
      ${community.length ? `<div class="pack-grid">${community.map(registryPackRowHtml).join('')}</div>` : emptyState({ icon: 'sparkles', title: '暂无社区课程包', desc: '社区包由作者明确许可并审核后加入仓库 packs/community/；当前只展示官方课程库与集合壳。' })}
      <div class="collection-grid">${cols.filter(c => c.id === 'community').map(collectionCardHtml).join('')}</div>
      <div class="source-note">${icon('info', 'sm')} 社区内容由作者提供并声明许可，未验证；问题请到 <a href="${esc(SITE.repo)}/issues" target="_blank" rel="noopener noreferrer">GitHub Issues</a> 反馈。</div>
    </section>
    <section class="section">
      <div class="section-head"><div><div class="section-title">本地导入与已装用户包</div><div class="section-sub">本地 / 未验证</div></div></div>
      <div class="card">
        <div class="btn-row"><button type="button" class="btn secondary" data-act="importbank">${icon('upload', 'sm')} 导入本地课程包（JSON）</button><button type="button" class="btn ghost" data-act="bankdoc">${icon('file', 'sm')} 课程包格式说明</button></div>
        ${userPacks.length ? `<div class="bank-list" style="margin-top:8px">${userPacks.map(rec => { const c = COURSE_MAP[rec.id] || {}; return `<div class="bank-row" data-testid="user-pack-row">
          ${courseBadge({ id: rec.id, name: c.name || rec.id, short: c.short || rec.id, icon: c.icon || '📦', color: c.color || '#0f766e', dirs: [] })}
          <div class="grow"><b>${esc(c.name || rec.id)}</b><div class="tiny">v${esc(rec.packVersion || '1.0.0')} · 来源 ${esc(originLabelForCourse(c))} · ${(rec.size ? Math.max(1, Math.round(rec.size / 1024)) + ' KB' : '大小未知')}${rec.updatedAt ? ' · 更新 ' + esc(rec.updatedAt) : ''}</div></div>
          <button type="button" class="btn sm secondary" data-act="course-export" data-bank-export="${esc(rec.id)}">${icon('download', 'sm')} 导出</button>
          <button type="button" class="btn sm ghost" data-act="course-menu" data-course="${esc(rec.id)}">${icon('settings', 'sm')} 设置</button>
        </div>`; }).join('')}</div>` : `<div class="tiny" style="margin-top:8px">还没有用户课程包。官方/社区包安装后会出现在这里（预装课程来自 App bundle，不占用户包存储）。</div>`}
        <div class="source-note" style="margin-top:8px">${icon('info', 'sm')} 课程包保存在本机；移除课程包不删进度，重新安装同 id 后按题号恢复。</div>
      </div>
    </section>
    <div class="btn-row"><button type="button" class="btn secondary" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button><button type="button" class="btn primary" data-go="practice">${icon('practice', 'sm')} 去刷题</button></div>
  </div>`;
}
async function refreshRegistryManual(){
  if (state.library.busy) return;
  state.library.busy = '__registry__';
  state.library.error = '';
  if (view === 'library') render();
  try{
    const r = await fetchJsonCandidates([SITE.registry, SITE.registryFallback]);
    const data = r.data;
    if (!data || data.schema !== 1 || !Array.isArray(data.packs)) throw new Error('registry.json 格式不符合预期');
    REGISTRY_LIVE = data;
    REGISTRY_FETCHED_AT = Date.now();
    const src = /gitee\.com/i.test(r.url) ? 'Gitee' : 'GitHub';
    state.library.registrySource = '在线刷新 · ' + src + '（' + fmtDateTime(REGISTRY_FETCHED_AT) + '）';
    notify('已刷新官方/社区课程列表（' + src + '）', 'success', { duration: 1800 });
  }catch(e){
    state.library.error = '刷新课程列表失败：' + (e && e.message ? e.message : '网络不可用') + '。';
    notify('刷新失败，仍使用内置离线课程库', 'warn', { duration: 2800 });
  }finally{
    state.library.busy = '';
    if (view === 'library') render();
  }
}
function openInstallFallback(entry, err){
  const url = registryPackUrl(entry);
  modal('安装失败 · 未写入本机', `<div class="import-error" role="alert"><span class="import-error-icon">${icon('alert')}</span><div><b>无法在 App 内获取课程包</b><div class="import-error-msg">${esc(err && err.message ? err.message : '网络不可用或文件不存在')}</div><div class="tiny">没有自动安装任何内容。可以改为直接下载课程包文件，再在「更多课程 → 导入本地课程包」手工导入；离线手工导入会标为本地/未验证。</div></div></div>
    <div class="stack" style="margin-top:10px">
      <a class="btn primary block" href="${esc(url)}" download="${esc(entry.id + '.qmb-bank.json')}" rel="noopener noreferrer">${icon('download')} 直接下载课程包（${Math.max(1, Math.round((entry.size || 0) / 1024))} KB）</a>
      <button type="button" class="btn secondary block" data-act="fallback-import-local" data-course="${esc(entry.id)}">${icon('upload')} 选择刚下载的文件导入</button>
      <a class="btn ghost block" href="${esc(SITE.release || SITE.repo)}" target="_blank" rel="noopener noreferrer">${icon('external')} 打开 Release / 下载全量 App</a>
    </div>`,
    { cls: 'narrow', sub: esc(entry.title || entry.id) + ' · ' + (entry.status === 'official' ? '官方课程包' : '社区课程包'), foot: `<button type="button" class="btn secondary grow" data-close="1">稍后</button>` });
}
async function installRegistryPack(id, opts){
  opts = opts || {};
  const entry = findRegistryEntry(id);
  if (!entry) return { ok: false, error: 'Registry 中没有这门课程' };
  // 集合安装内部会逐个调用本函数；此时 collectionBusy 已置位，必须放行，
  // 否则每一门都会立刻返回“已有安装任务进行中”，集合安装必然失败。
  const inCollection = !!(opts && opts.inCollection);
  if (state.library.busy || (state.library.collectionBusy && !inCollection)) return { ok: false, error: '已有安装任务进行中' };
  const st = registryState(entry);
  if (st.key === 'bundled' || st.key === 'installed') { return { ok: true, skipped: true, message: st.label }; }
  if (st.key === 'restore-bundled'){ restoreBundledCourse(id); return { ok: true, restoredBundled: true }; }
  state.library.busy = id;
  if (view === 'library') render();
  try{
    const candidates = [registryPackUrl(entry), registryPackFallbackUrl(entry)].filter(Boolean);
    let url = '', obj = null, lastErr = null;
    for (const u of candidates){
      try{
        const o = await fetchJson(u);
        if (!o || o.format !== 'qmb-bank') throw new Error('下载内容不是课程包（缺少 format:qmb-bank）');
        if (!o.course || o.course.id !== id) throw new Error('课程包 id 与 Registry 不一致');
        if (entry.sha256){
          const actual = packSha256(o);
          if (actual !== String(entry.sha256).toLowerCase()) throw new Error('课程包 SHA-256 完整性校验失败（文件可能不完整或被修改）');
        }
        obj = o; url = u; break;
      }catch(e){ lastErr = e; }
    }
    if (!obj) throw lastErr || new Error('网络不可用或课程包文件不存在');
    const r = installPackObject(obj, { origin: entry.status === 'official' ? 'official-pack' : 'community', sourceUrl: url, registryId: id, expectedSha: entry.sha256 || '', verifySha: true, size: entry.size || 0 });
    if (!r || !r.ok) throw new Error(((r && r.errors) || ['安装失败']).join('；'));
    return { ok: true, result: r, entry };
  }catch(e){
    if (!opts.silent) openInstallFallback(entry, e);
    return { ok: false, error: e && e.message ? e.message : '安装失败' };
  }finally{
    state.library.busy = '';
    if (view === 'library') render();
  }
}
function collectionInstallPlan(col){
  const entries = registryEntryForCollection(col);
  const todo = entries.filter(e => {
    const st = registryState(e);
    return st.key !== 'bundled' && st.key !== 'installed' && st.key !== 'installed-local' || st.key === 'update' || st.key === 'restore-bundled';
  });
  return { entries, todo };
}
function openCollectionConfirm(col){
  const plan = collectionInstallPlan(col);
  if (!plan.todo.length){
    notify('该集合课程已全部安装/已是最新' + (col.id === 'community' ? '（社区合集）' : '（官方课程）'), 'info', { duration: 2200 });
    return;
  }
  const total = plan.todo.reduce((a, e) => a + (Number(e.size) || 0), 0);
  confirmDialog({
    title: col.id === 'all-official' ? '安装全部官方课程包？' : '安装社区课程集合？',
    sub: plan.todo.length + ' 门将安装/更新 · 约 ' + Math.max(1, Math.round(total / 1024)) + ' KB',
    body: (col.id === 'community' ? '<div class="confirm-warn">' + icon('alert') + ' 社区课程由作者提供并按声明许可收录，<b>未验证</b>；不会进入预装、核心或默认课程。</div>' : '<div class="banner info compact"><span class="banner-icon">' + icon('info', 'sm') + '</span><div class="banner-body"><div class="banner-text">只安装缺少或可更新的官方课程包；不替换当前 App，不改变当前课程；课程包来源按官方渠道标记。</div></div></div>') +
      '<div class="preview-list-chips" style="margin-top:8px">' + plan.todo.map(e => `<span class="preview-list-chip"><b>${esc(e.title)}</b><small>${esc(e.id)} · v${esc(e.version)}${e.size ? ' · ' + Math.max(1, Math.round(e.size / 1024)) + ' KB' : ''}</small></span>`).join('') + '</div>' +
      '<div class="source-note" style="margin-top:8px">' + icon('shield', 'sm') + ' 需联网获取；失败会回退为直接下载课程包/本地导入。安装前不自动联网、不自动安装。</div>',
    okLabel: '联网安装 ' + plan.todo.length + ' 门',
    onOk: () => { runCollectionInstall(col, plan); }
  });
}
async function runCollectionInstall(col, plan){
  if (state.library.collectionBusy) return;
  state.library.collectionBusy = col.id;
  if (view === 'library') render();
  const failed = [];
  let done = 0;
  for (const e of plan.todo){
    const r = await installRegistryPack(e.id, { silent: true, inCollection: true });
    if (r && r.ok) done++;
    else failed.push({ entry: e, error: r && r.error ? r.error : '安装失败' });
  }
  state.library.collectionBusy = '';
  if (view === 'library') render();
  if (failed.length){
    modal('部分课程安装失败', `<div class="banner warn"><span class="banner-icon">${icon('alert')}</span><div class="banner-body"><div class="banner-text">已安装/更新 ${done} 门；${failed.length} 门未获取到文件，未写入任何内容。可逐个直接下载课程包或从 Release/本地导入。</div></div></div>
      <div class="stack" style="margin-top:8px">${failed.map(f => `<div class="pack-fallback-row"><div class="grow"><b>${esc(f.entry.title || f.entry.id)}</b><div class="tiny">${esc(f.error)}</div></div><a class="btn sm secondary" href="${esc(registryPackUrl(f.entry))}" download="${esc(f.entry.id + '.qmb-bank.json')}" rel="noopener noreferrer">${icon('download', 'sm')} 下载</a></div>`).join('')}</div>`,
      { cls: 'narrow', foot: `<button type="button" class="btn secondary grow" data-close="1">稍后</button><button type="button" class="btn primary grow" data-act="importbank">${icon('upload')} 导入本地包</button>` });
  }else{
    notify((col.id === 'community' ? '社区课程集合' : '官方全部课程包') + '安装/更新完成：' + done + ' 门', 'success', { duration: 2600 });
  }
}

/* ---------------- 检查更新（手动读取 latest.json） ---------------- */
async function checkUpdateManual(){
  if (state.update.status === 'checking') return;
  state.update.status = 'checking'; state.update.error = '';
  if (view === 'updates') render();
  try{
    const r = await fetchJsonCandidates([SITE.latest, SITE.latestFallback]);
    const data = r.data;
    if (!data || !data.app || !data.app.version) throw new Error('latest.json 缺少 app.version');
    if (!data.app.downloads || !data.app.downloads.full || !data.app.downloads.core) throw new Error('latest.json 缺少 downloads');
    LATEST_CACHE = data;
    state.update.latest = data;
    state.update.source = /gitee\.com/i.test(r.url) ? 'Gitee' : 'GitHub';
    state.update.status = 'done';
    state.update.checkedAt = Date.now();
    notify('已读取最新版本信息：V' + data.app.version + '（' + state.update.source + '）', 'success', { duration: 2000 });
  }catch(e){
    state.update.status = 'error';
    state.update.error = e && e.message ? e.message : '网络不可用';
    notify('检查更新失败：' + state.update.error, 'warn', { duration: 2800 });
  }finally{
    if (view === 'updates') render();
  }
}
function updateCompare(app){
  const cmp = compareVersionStr(app && app.version, APP_VERSION);
  return { cmp, newer: cmp > 0, same: cmp === 0 };
}
function tplUpdates(){
  const u = state.update || {};
  const latest = u.latest || null;
  const cmp = latest ? updateCompare(latest.app) : null;
  const app = latest && latest.app;
  return `<div class="updates-page" data-view-root="updates">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button></div>
    <header class="page-head">
      <div class="page-head-main"><h1 class="page-title">检查更新</h1></div>
      <div class="page-actions"><button type="button" class="btn secondary" data-act="go-library">${icon('more')} 更多课程</button><button type="button" class="btn primary" data-act="check-update" ${u.status === 'checking' ? 'disabled' : ''}>${icon('refresh')} ${u.status === 'checking' ? '检查中…' : '检查更新'}</button></div>
    </header>
    <div class="banner warn update-backup-warn"><span class="banner-icon">${icon('alert')}</span><div class="banner-body"><div class="banner-text"><b>更新前请先导出完整备份</b>：换文件后本地存储可能不共享。<button type="button" class="btn sm primary" data-act="export-full" style="margin-left:6px">${icon('download', 'sm')} 导出完整备份</button></div></div></div>
    <section class="card update-current">
      <div class="rail-title"><span>当前版本</span><span class="badge brand">${esc(APP_LABEL)}</span></div>
      <div class="tiny" style="line-height:1.7">当前：${esc(DATA.edition === 'core' ? '核心版' : '全量版')} · ${COURSES.length} 门 · ${fmtInt(ALLQ.length)} 题</div>
      <div class="source-note" style="margin-top:6px">${icon('info', 'sm')} 检查失败时可到 <a href="${esc(SITE.release || SITE.repo)}" target="_blank" rel="noopener noreferrer">Release</a> 手工下载。</div>
    </section>
    ${u.status === 'error' ? `<div class="banner warn" role="alert"><span class="banner-icon">${icon('alert')}</span><div class="banner-body"><div class="banner-text"><b>检查更新失败：</b>${esc(u.error)}。可稍后重试，或直接到 <a href="${esc(SITE.release || SITE.repo)}" target="_blank" rel="noopener noreferrer">Release</a> 下载新版；离线无法自动知道最新版。</div></div></div>` : ''}
    ${u.status === 'idle' ? `<section class="card update-idle"><div class="empty-state compact"><div class="empty-illus" aria-hidden="true">${icon('download', 'lg')}</div><div class="empty-title">尚未检查更新</div><div class="empty-desc">点击「检查更新」；不会自动检查、下载或安装。</div><div class="empty-actions"><button type="button" class="btn primary" data-act="check-update">${icon('refresh')} 检查更新</button></div></div></section>` : ''}
    ${latest && u.status === 'done' ? `<section class="card update-result" data-testid="update-result">
      <div class="rail-title"><span>检查结果</span>${cmp.newer ? badge('发现新版本', 'warn') : badge('已是最新', 'ok')}</div>
      <div class="update-version-grid">
        <div><span>当前</span><b>${esc(APP_LABEL)}</b></div>
        <div><span>最新</span><b>V${esc(app.version)}${app.releasedAt ? ' · ' + esc(app.releasedAt) : ''}</b></div>
        <div><span>最低 App</span><b>${esc(app.minApp || '—')}</b></div>
        <div><span>读取时间</span><b>${esc(fmtDateTime(u.checkedAt || Date.now()))}</b></div>
      </div>
      ${app.release ? `<div class="tiny" style="margin-top:6px">发布页：<a href="${esc(app.release)}" target="_blank" rel="noopener noreferrer">${esc(app.release)}</a></div>` : ''}
      ${latest.notes ? `<div class="update-notes"><b>更新说明</b><div>${esc(latest.notes)}</div></div>` : ''}
      <div class="update-links">
        <div class="rail-title" style="margin-top:8px"><span>直接下载（需联网；不自动安装）</span></div>
        <div class="btn-row" style="margin-top:6px">
          <a class="btn primary" href="${esc(app.downloads.full)}" download="qimo-dajibaV${esc(app.version)}.html" rel="noopener noreferrer">${icon('download')} 下载全量 App</a>
          <a class="btn secondary" href="${esc(app.downloads.core)}" download="qimo-dajibaV${esc(app.version)}-core.html" rel="noopener noreferrer">${icon('download')} 下载核心 App</a>
        </div>
        <div class="btn-row" style="margin-top:6px">
          ${latest.authorKit ? `<a class="btn sm secondary" href="${esc(latest.authorKit)}" download="qimo-dajiba-author-kit-${esc(APP_LABEL)}.zip" rel="noopener noreferrer">${icon('download', 'sm')} 作者包（Release 资产）</a>` : ''}
          ${latest.courses ? `<a class="btn sm secondary" href="${esc(latest.courses)}" target="_blank" rel="noopener noreferrer">${icon('external', 'sm')} 课程 Registry</a>` : ''}
          <a class="btn sm ghost" href="${esc(app.release || SITE.release || SITE.repo)}" target="_blank" rel="noopener noreferrer">${icon('external', 'sm')} Release 页面</a>
        </div>
      </div>
      <div class="source-note" style="margin-top:8px">${icon('shield', 'sm')} 不会自动下载或安装；新 App 不会自动替换当前文件；课程包请在「更多课程」安装/更新。</div>
    </section>` : ''}
    <section class="card">
      <div class="rail-title"><span>版本与存储提示</span></div>
      <div class="tiny" style="line-height:1.8">单文件 App 不能自更新；升级保留课程/进度/偏好；核心版/全量版只是预装组合。</div>
    </section>
    <div class="btn-row"><button type="button" class="btn secondary" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button><button type="button" class="btn secondary" data-act="go-library">${icon('more', 'sm')} 更多课程</button><button type="button" class="btn primary" data-act="check-update" ${u.status === 'checking' ? 'disabled' : ''}>${icon('refresh')} 检查更新</button></div>
  </div>`;
}

/* ---------------- 无课程空状态 ---------------- */
function tplNoCourse(){
  const ghosts = ghostCourses();
  const hasBundled = BUILTIN.some(b => !COURSE_MAP[b.id]);
  return `<div class="no-course-page" data-view-root="no-course">
    <header class="page-head"><div class="page-head-main"><h1 class="page-title">还没有已安装课程</h1></div></header>
    <section class="card no-course-card">
      <div class="empty-state">
        <div class="empty-illus" aria-hidden="true">${icon('inbox', 'lg')}</div>
        <div class="empty-title">先装一门课程，再开始刷题</div>
        <div class="empty-desc">可以恢复预装、从课程库安装，或导入本地课程包；已有进度按课程 id/题号恢复。</div>
        <div class="empty-actions">
          ${hasBundled ? `<button type="button" class="btn primary" data-act="restore-all-bundled">${icon('refresh')} 恢复预装课程</button>` : ''}
          <button type="button" class="btn primary" data-act="go-library">${icon('more')} 更多课程 / 课程库</button>
          <button type="button" class="btn secondary" data-act="importbank">${icon('upload')} 导入本地课程包</button>
          <a class="btn secondary" href="${esc(SITE.fullApp || resolveSiteUrl('qimo-dajiba' + APP_LABEL + '.html'))}" download="qimo-dajiba${esc(APP_LABEL)}.html" rel="noopener noreferrer">${icon('download')} 下载全量 App</a>
        </div>
        <div class="source-note" style="margin-top:10px">${icon('info', 'sm')} 不会自动联网或安装；恢复预装使用当前 bundle。</div>
      </div>
    </section>
    ${ghosts.length ? `<section class="section"><div class="section-head"><div><div class="section-title">仅有存档进度的课程 <span class="count-pill">${ghosts.length}</span></div></div></div><div class="card"><div class="course-list">${ghosts.map(g => ghostRowHtml(g)).join('')}</div><div class="source-note" style="margin-top:8px">${icon('info', 'sm')} 进度已保留；点击灰色课程查看安装/恢复/导入引导。</div></div></section>` : ''}
    <div class="btn-row"><button type="button" class="btn ghost" data-act="go-data-manage">${icon('archive', 'sm')} 数据管理</button><button type="button" class="btn secondary" data-go="me">${icon('me', 'sm')} 返回我的</button></div>
  </div>`;
}

/* ---------------- 幽灵课程 / 缺课提示弹窗 ---------------- */
function missingItemHtml(g, opts){
  opts = opts || {};
  const cts = g.counts || {};
  const st = g.registryEntry ? registryState(g.registryEntry) : null;
  return `<div class="missing-row" data-missing-course="${esc(g.id)}">
    <div class="missing-head"><span class="course-badge ghost-badge" aria-hidden="true">${icon('archive', 'sm')}</span><div class="grow"><b>${esc(g.title || g.id)}</b><div class="tiny">${esc(g.id)}${g.version ? ' · v' + esc(g.version) : ''}${g.origin && g.origin !== 'unknown' ? ' · 存档线索：' + esc(g.origin) : ''}</div></div>${g.installed ? '' : badge('未安装', 'warn')}</div>
    <div class="missing-counts"><span>已练 <b>${cts.done || 0}</b></span><span>错题 <b>${cts.wrong || 0}</b></span><span>收藏 <b>${cts.fav || 0}</b></span><span>笔记 <b>${cts.notes || 0}</b></span><span>列表 <b>${cts.lists || 0}</b></span><span>模考 <b>${cts.exam || 0}</b></span><span>日志 <b>${cts.history || 0}</b></span></div>
    <div class="btn-row" style="margin-top:6px">
      ${st && st.canInstall && !(g.bundledAvailable && st.key === 'restore-bundled') ? `<button type="button" class="btn sm primary" data-act="missing-install" data-course="${esc(g.id)}">${icon('download', 'sm')} ${st.key === 'update' ? '更新/重装' : '从' + (g.registryEntry.status === 'official' ? '官方' : '社区') + '渠道安装'}</button>` : ''}
      ${g.bundledAvailable ? `<button type="button" class="btn sm ${st && st.key === 'restore-bundled' ? 'primary' : 'secondary'}" data-act="restore-preinstall" data-course="${esc(g.id)}">${icon('refresh', 'sm')} 恢复预装</button>` : ''}
      ${g.registryEntry ? `<a class="btn sm secondary" href="${esc(registryPackUrl(g.registryEntry))}" download="${esc(g.id + '.qmb-bank.json')}" rel="noopener noreferrer">${icon('download', 'sm')} 直接下载包</a>` : ''}
      ${opts.showData ? `<button type="button" class="btn sm ghost" data-act="go-data-manage" data-course="${esc(g.id)}">${icon('archive', 'sm')} 数据管理</button>` : ''}
    </div>
  </div>`;
}
function openMissingCoursesDialog(list, opts){
  opts = opts || {};
  list = Array.isArray(list) ? list : [];
  if (!list.length) return;
  const totalDone = list.reduce((a, g) => a + ((g.counts && g.counts.done) || 0), 0);
  const totalLists = list.reduce((a, g) => a + ((g.counts && g.counts.lists) || 0), 0);
  const official = list.filter(g => g.registryEntry);
  modal(list.length + ' 门课程只有存档进度', `<div class="missing-wrap" data-testid="missing-courses">
    <div class="banner warn compact"><span class="banner-icon">${icon('alert', 'sm')}</span><div class="banner-body"><div class="banner-text">已保留 <b>${totalDone}</b> 条已练记录、<b>${totalLists}</b> 个相关列表及错题/收藏/笔记/模考/日志；安装同 id 课程包后按题号恢复。</div></div></div>
    <div class="missing-list">${list.map(g => missingItemHtml(g, opts)).join('')}</div>
    <div class="source-note" style="margin-top:8px">${icon('info', 'sm')} 官方/社区包可在课程库安装；本地包请找回原文件导入，或到数据管理清除进度。${official.length ? '' : ' 当前 Registry 没有对应官方/社区包。'}</div>
    <div class="btn-row" style="margin-top:8px">
      <button type="button" class="btn secondary" data-act="missing-library">${icon('more', 'sm')} 去课程库找课程</button>
      <button type="button" class="btn secondary" data-act="missing-import">${icon('upload', 'sm')} 导入课程包</button>
      <a class="btn secondary" href="${esc(SITE.fullApp || resolveSiteUrl('qimo-dajiba' + APP_LABEL + '.html'))}" download="qimo-dajiba${esc(APP_LABEL)}.html" rel="noopener noreferrer">${icon('download', 'sm')} 下载全量 App</a>
    </div>
  </div>`, { cls: 'wide missing-modal', sub: (opts.afterImport ? '导入已完成；' : '') + '进度未丢失，安装后自动恢复', foot: `<button type="button" class="btn secondary grow" data-close="1">稍后处理</button><button type="button" class="btn primary grow" data-act="go-library">${icon('more', 'sm')} 去课程库</button>`, onClose: opts.onClose || null });
}
function openGhostGuide(id){
  const g = ghostMetaFor(id);
  if (!g.counts || !g.total){
    // 无实际数据时仍可提示；但避免展示空计数
  }
  openMissingCoursesDialog([g], { showData: true });
}

/* ---------------- 数据管理重置列表（我的 → 数据管理） ---------------- */
function resetRowsHtml(){
  const installed = COURSES.map(c => {
    const st = courseDataStatsInStore(S, c.id);
    return `<div class="reset-row" data-reset-course="${esc(c.id)}">
      ${courseBadge(c)}
      <div class="grow"><b>${esc(c.name)} ${originBadgeForCourse(c)}</b><div class="tiny">已练 ${st.done} · 错题 ${st.wrong} · 收藏 ${st.fav} · 笔记 ${st.notes} · 列表 ${st.lists} · 模考 ${st.exam} · 日志 ${st.history}</div></div>
      <button type="button" class="btn sm secondary" data-act="reset-course" data-course="${esc(c.id)}" data-ghost="0">${icon('refresh', 'sm')} 重置学习数据</button>
    </div>`;
  }).join('');
  const ghosts = ghostCourses().map(g => `<div class="reset-row ghost" data-reset-course="${esc(g.id)}">
      <span class="course-badge ghost-badge" aria-hidden="true">${icon('archive', 'sm')}</span>
      <div class="grow"><b>${esc(g.title || g.id)} ${badge('未安装 · 仅有存档进度', 'warn')}</b><div class="tiny">已练 ${g.counts.done} · 错题 ${g.counts.wrong} · 收藏 ${g.counts.fav} · 笔记 ${g.counts.notes} · 列表 ${g.counts.lists} · 模考 ${g.counts.exam} · 日志 ${g.counts.history}</div></div>
      <button type="button" class="btn sm danger" data-act="reset-course" data-course="${esc(g.id)}" data-ghost="1">${icon('trash', 'sm')} 清除存档进度</button>
    </div>`).join('');
  if (!installed && !ghosts) return `<div class="tiny">还没有可用于重置的课程或存档进度。</div>`;
  return `<div class="reset-list" data-testid="reset-list">${installed}${ghosts}</div>`;
}
