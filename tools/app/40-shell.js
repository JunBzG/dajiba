/* ==================================================================
   40-shell.js — 图标、主题、Snackbar、弹层、导航与路由
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 图标 / 小组件
   --------------------------------------------------------------- */
function icon(name, cls){
  return '<svg class="icon ' + (cls || '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>';
}
function badge(text, cls){ return '<span class="badge ' + (cls || '') + '">' + text + '</span>'; }
function typeBadge(type, label){
  const lb = label || TYPE_LABEL[type] || '题目';
  return '<span class="type-badge type-' + esc(type || 'single') + '">' + esc(lb) + '</span>';
}
/** 题目显示用题型标签：short + kind:'proof' 显示“证明”；其余沿用 TYPE_LABEL（材料/论述仍显示综合，不改变既有课程） */
function typeLabelFor(q){
  if (q && q.type === 'short' && q.kind === 'proof') return '证明';
  return TYPE_LABEL[q && q.type] || '题目';
}
function typeBadgeFor(q){ return typeBadge(q && q.type, typeLabelFor(q)); }
function courseBadge(c, cls){
  return '<span class="course-badge ' + (cls || '') + '" style="--cc:' + (c && c.color || '#2a5cf0') + '" aria-hidden="true">' + esc(courseInitial(c)) + '</span>';
}
function emptyState(opts){
  opts = opts || {};
  return `<div class="empty-state">
    <div class="empty-illus" aria-hidden="true">${icon(opts.icon || 'inbox', 'lg')}</div>
    <div class="empty-title">${esc(opts.title || '这里还没有内容')}</div>
    <div class="empty-desc">${opts.desc || '换个条件试试，或按下面的按钮开始。'}</div>
    ${opts.actions ? `<div class="empty-actions">${opts.actions}</div>` : ''}
  </div>`;
}
function bannerHtml(){
  const f = state.flash;
  if (!f) return '';
  const type = ['info', 'success', 'warn', 'error'].indexOf(f.type) >= 0 ? f.type : 'info';
  const ic = type === 'success' ? 'check-circle' : type === 'error' || type === 'warn' ? 'alert' : 'info';
  return `<div class="banner ${type}" role="${type === 'error' ? 'alert' : 'status'}">
    <span class="banner-icon">${icon(ic)}</span>
    <div class="banner-body"><div class="banner-text">${f.html ? f.msg : esc(f.msg)}</div></div>
    <button type="button" class="banner-close icon-btn" data-act="dismiss-flash" aria-label="关闭提示">${icon('close', 'sm')}</button>
  </div>`;
}
function setFlash(msg, type, html){
  state.flash = msg ? { msg, type: type || 'info', html: !!html } : null;
}
function dismissFlash(){ state.flash = null; }

/* ---------------------------------------------------------------
   2. Snackbar（浅色表面，不用黑色 toast）
   --------------------------------------------------------------- */
let snackTimer = null;
function notify(msg, type, opts){
  const el = $('#snackbar');
  if (!el){
    if (typeof console !== 'undefined') console.log('[notify]', msg);
    return;
  }
  opts = opts || {};
  clearTimeout(snackTimer);
  const cls = type === 'error' ? 'error' : type === 'success' ? 'success' : type === 'warn' ? 'warn' : 'info';
  const ic = cls === 'success' ? 'check-circle' : cls === 'error' || cls === 'warn' ? 'alert' : 'info';
  state.snackAction = opts.action || null;
  el.className = 'snackbar show ' + cls;
  el.innerHTML = `<span class="snackbar-icon">${icon(ic)}</span><span class="snackbar-msg">${esc(msg)}</span>${opts.action ? `<button type="button" class="snackbar-action" data-act="snack-action">${esc(opts.action.label)}</button>` : ''}`;
  snackTimer = setTimeout(() => { el.className = 'snackbar ' + cls; state.snackAction = null; }, opts.duration || (cls === 'error' ? 4200 : 2600));
}
function hideSnack(){ clearTimeout(snackTimer); const el = $('#snackbar'); if (el) el.className = 'snackbar'; state.snackAction = null; }
/** 旧代码/测试若调用 toast，走浅色 snackbar；它不再是主要反馈方式 */
function toast(msg, ms){ notify(msg, 'info', { duration: ms || 2400 }); }

/* ---------------------------------------------------------------
   3. 弹层
   --------------------------------------------------------------- */
let modalPrevFocus = null;
function openModal(opts){
  opts = opts || {};
  const root = $('#modalRoot');
  if (!root) return;
  if (root.innerHTML) closeModal(true);
  if (typeof closeSelectMenu === 'function') closeSelectMenu();
  modalPrevFocus = document.activeElement;
  const cls = opts.cls || '';
  root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop="1">
    <div class="modal-dialog ${cls}" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
      <div class="modal-handle" aria-hidden="true"></div>
      <div class="modal-head">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="modalTitle">${opts.title || ''}</h2>
          ${opts.sub ? `<p class="modal-sub">${opts.sub}</p>` : ''}
        </div>
        <button type="button" class="icon-btn modal-close" data-close="1" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="modal-body">${opts.body || ''}</div>
      ${opts.foot ? `<div class="modal-foot">${opts.foot}</div>` : ''}
    </div>
  </div>`;
  document.body.classList.add('modal-open');
  const onClose = opts.onClose || null;
  state.modal = { onClose, cls };
  if (typeof enhanceSelects === 'function') enhanceSelects(root);
  setTimeout(() => {
    const focusEl = root.querySelector('[data-autofocus]') || root.querySelector('input:not([type="hidden"]):not([type="file"]), textarea, select') || root.querySelector('.modal-close');
    if (focusEl){ try{ focusEl.focus({ preventScroll: true }); }catch(e){} }
  }, 40);
}
function modal(title, body, opts){
  openModal(Object.assign({ title, body }, opts || {}));
}
function closeModal(silent){
  if (typeof closeSelectMenu === 'function') closeSelectMenu();
  const root = $('#modalRoot');
  const info = state.modal;
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
  state.modal = null;
  state.confirmAction = null;
  if (!silent && info && typeof info.onClose === 'function'){
    try{ info.onClose(); }catch(e){ console.warn(e); }
  }
  if (!silent && modalPrevFocus && typeof modalPrevFocus.focus === 'function'){
    try{ modalPrevFocus.focus({ preventScroll: true }); }catch(e){}
  }
  modalPrevFocus = null;
}
/* ---------------------------------------------------------------
   3.4 移动端悬浮顶栏/底栏：下滑收起、上滑出现
   --------------------------------------------------------------- */
let barsLastY = 0;
function resetFloatingBars(){
  barsLastY = (typeof window !== 'undefined' && window.scrollY) || 0;
  document.body.classList.remove('bars-tucked');
}
function onShellScroll(){
  if (document.body.dataset.view === 'run' || document.body.classList.contains('focus-mode')){
    document.body.classList.remove('bars-tucked');
    barsLastY = window.scrollY || 0;
    return;
  }
  const y = window.scrollY || 0;
  const dy = y - barsLastY;
  if (y < 24 || dy < -6) document.body.classList.remove('bars-tucked');
  else if (dy > 6 && y > 64) document.body.classList.add('bars-tucked');
  barsLastY = y;
}
window.addEventListener('scroll', onShellScroll, { passive: true });

/* ---------------------------------------------------------------
   3.5 下拉列表统一组件：把原生 <select> 增强为图2同款胶囊触发 + 悬浮菜单
   - 保留原生 select（隐藏）用于表单值/事件，所有现有 change 逻辑不变
   - 菜单复用 .home-mode-menu / .home-mode-item 材质；触发沿用 .home-mode-btn
   --------------------------------------------------------------- */
const ddReady = new WeakSet();
const ddLabelBound = new WeakSet();
let ddOpen = null;
let ddSeq = 0;
function ddIconFor(sel){
  if (sel.matches('[data-lists-sort],[data-editor-filter="sort"],[data-weak-sort],[data-builder-weak-sort]')) return 'sort';
  if (sel.matches('[data-editor-filter="status"],[id="histresult"]')) return 'flag';
  if (sel.matches('[data-editor-filter="type"],[data-builder-manual-type],#searchType')) return 'layers';
  if (sel.matches('[data-editor-filter="dir"],[data-builder-manual-dir]')) return 'folder';
  if (sel.matches('[data-builder-manual-scope],#searchScope,#histcourse')) return 'book';
  if (sel.matches('[data-set="examtemplate"]')) return 'file';
  if (sel.matches('[data-set="autoDelay"]')) return 'clock';
  return 'sliders';
}
function closeSelectMenu(refocus){
  if (!ddOpen) return;
  const { btn, menu } = ddOpen;
  ddOpen = null;
  if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
  if (btn){
    btn.setAttribute('aria-expanded', 'false');
    if (refocus && btn.isConnected){ try{ btn.focus({ preventScroll: true }); }catch(e){} }
  }
}
function ddSelectOptionData(sel){
  const opts = Array.from(sel.options || []).map((o, i) => ({ i, value: o.value, label: String(o.textContent || '').trim(), disabled: !!o.disabled }));
  return opts;
}
function openSelectMenu(sel, btn, sync, baseLabel){
  closeSelectMenu();
  const opts = ddSelectOptionData(sel);
  if (!opts.length) return;
  const menu = document.createElement('div');
  menu.className = 'home-mode-menu dd-menu';
  menu.id = 'dd-menu-' + (++ddSeq);
  menu.setAttribute('role', 'listbox');
  if (baseLabel) menu.setAttribute('aria-label', baseLabel);
  opts.forEach(o => {
    const item = document.createElement('button');
    item.type = 'button'; item.setAttribute('role', 'option');
    const on = o.i === sel.selectedIndex;
    item.className = 'home-mode-item dd-item' + (on ? ' on' : '');
    item.setAttribute('aria-selected', on ? 'true' : 'false');
    if (o.disabled) item.disabled = true;
    const nm = document.createElement('span'); nm.className = 'home-mode-item-name'; nm.textContent = o.label || '—';
    item.appendChild(nm);
    if (on){ const ck = document.createElement('span'); ck.className = 'home-mode-check'; ck.innerHTML = icon('check', 'sm'); item.appendChild(ck); }
    item.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const idx = o.i;
      const changed = sel.selectedIndex !== idx;
      closeSelectMenu();
      if (changed){
        try{ sel.selectedIndex = idx; }catch(e){}
        sync();
        try{ sel.dispatchEvent(new Event('change', { bubbles: true })); }catch(e){}
      } else sync();
      if (btn.isConnected){ try{ btn.focus({ preventScroll: true }); }catch(e){} }
    });
    menu.appendChild(item);
  });
  document.body.appendChild(menu);
  btn.setAttribute('aria-expanded', 'true');
  btn.setAttribute('aria-controls', menu.id);
  const r = btn.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  const vh = window.innerHeight || document.documentElement.clientHeight || 900;
  const pad = 8;
  menu.style.minWidth = Math.min(Math.max(180, Math.round(r.width)), Math.min(300, vw - pad * 2)) + 'px';
  menu.style.maxWidth = Math.min(300, vw - pad * 2) + 'px';
  menu.style.visibility = 'hidden';
  const mr = menu.getBoundingClientRect();
  const mh = Math.min(mr.height, Math.round(vh * 0.46));
  let left = Math.max(pad, Math.min(r.left, vw - mr.width - pad));
  let top = r.bottom + 6;
  if (top + mh > vh - pad && r.top - 6 - mh >= pad) top = r.top - 6 - mh;
  if (top + mh > vh - pad) top = Math.max(pad, vh - pad - mh);
  if (top < pad) top = pad;
  menu.style.left = Math.round(left) + 'px';
  menu.style.top = Math.round(top) + 'px';
  menu.style.visibility = 'visible';
  ddOpen = { sel, btn, menu, sync };
  const chosen = menu.querySelector('.dd-item.on') || menu.querySelector('.dd-item:not([disabled])') || menu.querySelector('.dd-item');
  if (chosen){ try{ chosen.focus({ preventScroll: true }); }catch(e){} }
}
function enhanceSelects(root){
  const scope = root || document;
  if (!scope || !scope.querySelectorAll) return;
  if (ddOpen && (!ddOpen.sel.isConnected || !ddOpen.btn.isConnected)) closeSelectMenu();
  const list = scope.querySelectorAll('select');
  list.forEach(sel => {
    if (ddReady.has(sel) || sel.multiple || !sel.parentNode || sel.closest('.dd-wrap')) return;
    ddReady.add(sel);
    let baseLabel = sel.getAttribute('aria-label') || sel.getAttribute('title') || '';
    if (!baseLabel && sel.id){
      const labels = Array.from(document.querySelectorAll('label[for]')).filter(l => l.getAttribute('for') === sel.id);
      if (labels.length) baseLabel = labels.map(l => String(l.textContent || '').trim()).filter(Boolean).join(' ');
    }
    const wrap = document.createElement('span');
    wrap.className = 'dd-wrap' + (sel.matches('select.select:not(.sm)') ? ' dd-block' : '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'home-mode-btn dd-trigger';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.disabled = !!sel.disabled;
    btn.innerHTML = icon(ddIconFor(sel), 'sm');
    const lab = document.createElement('span'); lab.className = 'dd-label'; btn.appendChild(lab);
    const chev = document.createElement('span'); chev.className = 'dd-chev'; chev.innerHTML = icon('chevron-down', 'sm'); btn.appendChild(chev);
    const sync = () => {
      const opt = sel.options[sel.selectedIndex] || sel.options[0];
      const text = opt ? String(opt.textContent || '').trim() : '';
      lab.textContent = text || '请选择';
      btn.setAttribute('aria-label', (baseLabel ? baseLabel + '：' : '') + (text || '请选择'));
      if (baseLabel) btn.title = baseLabel;
    };
    sync();
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(btn);
    sel.classList.add('dd-native');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    sel.addEventListener('change', sync);
    btn.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      if (btn.disabled) return;
      if (ddOpen && ddOpen.btn === btn){ closeSelectMenu(); return; }
      openSelectMenu(sel, btn, sync, baseLabel);
    });
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); if (!btn.disabled && !(ddOpen && ddOpen.btn === btn)) openSelectMenu(sel, btn, sync, baseLabel); }
    });
    if (sel.id){
      Array.from(document.querySelectorAll('label[for]')).forEach(l => {
        if (l.getAttribute('for') !== sel.id || ddLabelBound.has(l)) return;
        ddLabelBound.add(l);
        l.addEventListener('click', e => { e.preventDefault(); if (!btn.disabled) btn.click(); });
      });
    }
  });
}
document.addEventListener('click', e => {
  if (!ddOpen) return;
  const t = e.target;
  if (t && t.closest && (t.closest('.dd-menu') || t.closest('.dd-trigger'))) return;
  closeSelectMenu();
});
document.addEventListener('keydown', e => {
  if (!ddOpen) return;
  const t = e.target;
  if (e.key === 'Escape'){
    e.preventDefault(); e.stopPropagation();
    closeSelectMenu(true);
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
    const items = Array.from(ddOpen.menu.querySelectorAll('.dd-item:not([disabled])'));
    if (!items.length) return;
    const cur = items.indexOf(document.activeElement);
    let n = cur + (e.key === 'ArrowDown' ? 1 : -1);
    if (n < 0) n = items.length - 1;
    if (n >= items.length) n = 0;
    e.preventDefault(); e.stopPropagation();
    try{ items[n].focus({ preventScroll: true }); }catch(err){}
    const mi = ddOpen.menu, it = items[n];
    const top = it.offsetTop, bottom = top + it.offsetHeight;
    if (top < mi.scrollTop) mi.scrollTop = top;
    else if (bottom > mi.scrollTop + mi.clientHeight) mi.scrollTop = bottom - mi.clientHeight;
    return;
  }
  if (e.key === 'Tab') closeSelectMenu();
}, true);
window.addEventListener('resize', () => closeSelectMenu());
document.addEventListener('scroll', e => {
  if (!ddOpen || !e.target || !e.target.closest) return;
  if (!e.target.closest('.dd-menu')) closeSelectMenu();
}, true);

function confirmDialog(opts){
  opts = opts || {};
  const okCls = opts.danger ? 'btn danger' : 'btn primary';
  openModal({
    title: esc(opts.title || '确认操作'),
    sub: opts.sub || '',
    cls: 'narrow confirm-modal',
    body: `<div class="confirm-body">${opts.body || ''}</div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">${esc(opts.cancelLabel || '取消')}</button><button type="button" class="${okCls} grow" data-act="confirm-ok">${esc(opts.okLabel || '确认')}</button>`,
    onClose: opts.onClose || null
  });
  state.confirmAction = opts.onOk || null;
}
function openFeedback(){
  openModal({
    title: '反馈与关于',
    sub: '题目问题、功能建议或题库补充，欢迎反馈。',
    cls: 'narrow',
    body: `<div class="stack">
      <a class="btn primary block" href="${esc(ISSUE_URL)}" target="_blank" rel="noopener noreferrer">${icon('external')} GitHub Issue（公开反馈）</a>
      <a class="btn secondary block" href="mailto:${esc(FEEDBACK_EMAIL)}">${icon('file')} QQ 邮箱：${esc(FEEDBACK_EMAIL)}</a>
      <div class="banner info"><span class="banner-icon">${icon('info')}</span><div class="banner-body"><div class="banner-text">反馈请附题号、现象、复现步骤与设备信息；涉及版权的内容请注明来源。</div></div></div>
    </div>`,
    foot: `<a class="btn secondary grow" href="${esc(REPO_URL)}" target="_blank" rel="noopener noreferrer">${icon('external')} GitHub 仓库</a><button type="button" class="btn primary grow" data-close="1">关闭</button>`
  });
}
function knowledgeFilterHtml(c, selected){
  const dirs = knowledgeDirs(c);
  return `<div class="kn-filter" role="group" aria-label="按章节筛选知识卡">
    <button type="button" class="kn-chip ${selected ? '' : 'on'}" data-act="knowledge-dir" data-dir="" aria-pressed="${selected ? 'false' : 'true'}">全部</button>
    ${dirs.map(d => `<button type="button" class="kn-chip ${selected === d.k ? 'on' : ''}" data-act="knowledge-dir" data-dir="${esc(d.k)}" aria-pressed="${selected === d.k ? 'true' : 'false'}">${esc((d.icon ? d.icon + ' ' : '') + (d.short || d.name || d.k))}</button>`).join('')}
  </div>`;
}
function filterKnowledge(dir){
  const c = curCourse();
  const dirs = knowledgeDirs(c).map(d => d.k);
  const selected = (dir && dirs.indexOf(dir) >= 0) ? dir : '';
  document.querySelectorAll('#modalRoot .kn-filter .kn-chip').forEach(b => {
    const on = (b.getAttribute('data-dir') || '') === selected;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('#modalRoot .kn-chapter').forEach(el => {
    el.hidden = !!selected && el.getAttribute('data-kn-dir') !== selected;
  });
  const title = document.querySelector('#modalTitle');
  if (title) title.textContent = selected ? '本章知识卡' : '各章知识卡';
  const body = document.querySelector('#modalRoot .modal-body');
  if (body) body.scrollTop = 0;
}
function knowledgeFor(c){ return (KNOWLEDGE && c && KNOWLEDGE[c.id]) || {}; }
function openKnowledge(dir){
  const c = curCourse();
  const dirs = knowledgeDirs(c);
  if (!dirs.length){ notify('当前课程暂无知识卡', 'info'); return; }
  const valid = dirs.some(d => d.k === dir);
  const selected = valid ? dir : '';
  const html = dirs.map(d => {
    const k = d.k;
    const info = knowledgeFor(c)[k] || {};
    const cards = (info.cards || []).map(card => `<div class="kn-card">
      <div class="kn-card-title">${rich(card.title || '')}</div>
      ${(card.points || []).length ? `<ul class="kn-points">${card.points.map(p => `<li>${rich(p)}</li>`).join('')}</ul>` : ''}
      ${(card.mistakes || []).length ? `<div class="kn-mistakes"><b>易错提醒</b>${card.mistakes.map(m => `<div>· ${rich(m)}</div>`).join('')}</div>` : ''}
    </div>`).join('');
    const exs = c.qs.filter(q => q.dir === k && q.example);
    const exHtml = exs.length ? `<div class="kn-ex"><div class="row-between"><b>本章例题（${exs.length}）</b><button class="btn sm" data-act="knowledge-examples" data-dir="${esc(k)}">先刷例题</button></div>
      <div class="tiny" style="margin-top:6px">例题可在「先刷例题」集中练；非真题例题不进入日常默认列表。</div>
      ${exs.slice(0, 6).map(q => `<div class="kn-exrow"><span class="grow">${esc(String(q.stem || '').replace(/\n/g, ' ').slice(0, 80))}${String(q.stem || '').length > 80 ? '…' : ''}</span><button class="btn sm" data-act="open-question" data-key="${esc(q.key)}">看解析</button></div>`).join('')}
      ${exs.length > 6 ? `<div class="tiny">还有 ${exs.length - 6} 道例题，点「先刷例题」可看全部。</div>` : ''}
    </div>` : '';
    return `<div class="kn-chapter" data-kn-dir="${esc(k)}" ${selected && selected !== k ? 'hidden' : ''}><h3>${rich((d.icon ? d.icon + ' ' : '') + (info.title || d.name))}${info.subtitle ? '<span class="tiny"> · ' + rich(info.subtitle) + '</span>' : ''}</h3>${cards}${exHtml}</div>`;
  }).join('');
  modal(selected ? '本章知识卡' : '各章知识卡', `<div class="kn-wrap">${knowledgeFilterHtml(c, selected)}${html}</div><div class="tiny" style="margin-top:10px">依据课程知识点与本地解析整理，用于考前快速回顾。</div>`, {
    foot: `<button type="button" class="btn primary grow" data-close="1">看完了</button>`,
    cls: 'wide knowledge-modal'
  });
}
function knowledgeDirs(c){ const kn = knowledgeFor(c); return (c && c.dirs || []).filter(d => !d.pseudo && kn[d.k]); }
function examplesForPractice(c, dir){
  return ((c && c.qs) || []).filter(q => q.example && (!dir || q.dir === dir) && !((c.dirs || []).find(d => d.k === q.dir) || {}).pseudo);
}

/* ---------------------------------------------------------------
   4. 主题
   --------------------------------------------------------------- */
function currentThemeStyle(){
  const s = S && S.set && S.set.themeStyle;
  return THEME_STYLE_KEYS.indexOf(s) >= 0 ? s : 'fresh';
}
function currentThemePref(){
  const t = S && S.set && S.set.theme;
  return ['auto', 'light', 'dark'].indexOf(t) >= 0 ? t : 'auto';
}
function resolveTheme(pref){
  if (pref === 'light' || pref === 'dark') return pref;
  try{ return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'; }
  catch(e){ return 'light'; }
}
function applyTheme(){
  const style = currentThemeStyle();
  const pref = currentThemePref();
  const mode = resolveTheme(pref);
  const html = document.documentElement;
  html.dataset.themeStyle = style;
  html.dataset.theme = mode;
  html.dataset.themePref = pref;
  html.classList.toggle('dark', mode === 'dark');
  try{ html.style.colorScheme = mode; }catch(e){}
  html.style.setProperty('--fz', S.set.bigFont ? '17.5px' : '16px');
  if (document.body) document.body.style.fontSize = S.set.bigFont ? '17.5px' : '';
  const b = $('#btnTheme');
  if (b){
    b.innerHTML = icon(mode === 'dark' ? 'sun' : 'moon');
    b.setAttribute('aria-label', mode === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    b.setAttribute('title', mode === 'dark' ? '切换到浅色模式' : '切换到深色模式');
  }
}
function toggleTheme(){
  const mode = resolveTheme(currentThemePref());
  S.set.theme = mode === 'dark' ? 'light' : 'dark';
  save(true);
  applyTheme();
  if (view === 'me') render();
  notify('已切换为' + (S.set.theme === 'dark' ? '深色' : '浅色') + '模式', 'info', { duration: 1400 });
}
function setThemeStyle(style){
  if (THEME_STYLE_KEYS.indexOf(style) < 0) return;
  S.set.themeStyle = style;
  save(true);
  applyTheme();
  notify('已切换主题：' + (THEME_STYLES.find(x => x.k === style) || {}).name, 'success', { duration: 1600 });
}
function setThemePref(pref){
  if (['auto', 'light', 'dark'].indexOf(pref) < 0) return;
  S.set.theme = pref;
  save(true);
  applyTheme();
}

/* ---------------------------------------------------------------
   5. 导航状态 / 顶栏 / 运行条
   --------------------------------------------------------------- */
const VIEW_NAV = {
  practice: 'practice', summary: 'practice', run: 'practice',
  lists: 'lists', editor: 'lists', builder: 'lists', search: 'lists',
  exam: 'exam', examreport: 'exam',
  me: 'me', history: 'me', welcome: 'me', bankdoc: 'me',
  library: 'me', updates: 'me', data: 'me', settings: 'me', tools: 'me', about: 'me'
};
const VIEW_TITLE = {
  practice: '刷题', lists: '选题', exam: '模考', me: '我的',
  editor: '编辑列表', builder: '新建列表', search: '题库检索', history: '答题日志',
  summary: '本轮小结', examreport: '模考报告', welcome: '使用帮助', bankdoc: '题库格式',
  library: '更多课程', updates: '检查更新', data: '数据管理', settings: '设置', tools: '记录与工具', about: '帮助与关于', 'no-course': '还没有课程',
  run: '刷题'
};
function navForView(){
  if (view === 'run' && sess && sess.mode === 'exam') return 'exam';
  return VIEW_NAV[view] || 'practice';
}
function runModeName(mode){ return MODE_LABEL[mode] || '刷题'; }
function runNavActive(){ return sess && sess.mode === 'exam' ? 'exam' : 'practice'; }

function chrome(){
  if (!S || !S.set) return;
  const active = navForView();
  $$('.bottom-nav-item, .side-nav-item').forEach(b => {
    const on = b.getAttribute('data-nav') === active;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const c = curCourse();
  const sc = $('#sideCourseMain');
  if (sc) sc.innerHTML = c ? `<span class="course-dot" style="background:${c.color}"></span><strong>${esc((c.icon ? c.icon + ' ' : '') + c.short)}</strong><span class="side-course-meta">${practiceQuestionCount(c)} 题可练</span>` : `<span class="course-dot" style="background:#94a3b8"></span><strong>未选择课程</strong><span class="side-course-meta">去课程库安装</span>`;
  const cp = $('#coursePill');
  if (cp) cp.innerHTML = c ? `<span class="course-dot" style="background:${c.color}"></span><span class="course-pill-name">${esc((c.icon ? c.icon + ' ' : '') + c.short)}</span><span class="course-pill-meta">${practiceQuestionCount(c)}</span>${icon('chevron-down', 'sm')}` : `<span class="course-dot" style="background:#94a3b8"></span><span class="course-pill-name">未选择课程</span>${icon('chevron-down', 'sm')}`;
  const isRun = view === 'run';
  const hasRunSess = !!(isRun && sess && sess.list && sess.list.length);
  let promptNow = false;
  if (hasRunSess){
    if (state.focusFor !== sess){ state.focusFor = sess; promptNow = true; }
  } else { state.focusFor = null; }
  document.body.dataset.view = view;
  document.body.classList.toggle('is-run', isRun);
  const top = $('#topbar'); if (top) top.hidden = isRun;
  const rb = $('#runBar'); if (rb) rb.hidden = !isRun;
  if (isRun && sess){
    const listName = sess.listName || (sess.mode === 'exam' ? '模拟考' : '刷题');
    const cname = sess.course && COURSE_MAP[sess.course] ? COURSE_MAP[sess.course].short : '';
    const eb = $('#runEyebrow'), nm = $('#runName'), rt = $('#runTimer'), bs = $('#btnSheet'), bf = $('#btnFinishExam'), bFocus = $('#btnFocus'), bEnd = $('#btnEndRound');
    const grading = sess.phase === 'grading';
    if (eb) eb.textContent = grading ? ('交卷后自评 · ' + cname) : (sess.mode === 'exam' ? ('模拟考 · ' + cname) : (runModeName(sess.mode) + ' · ' + (listName || '当前列表')));
    if (nm){
      if (grading || sess.mode === 'exam'){
        nm.hidden = false;
        nm.textContent = grading ? ('主观题自评 · ' + (sess.list || []).filter(q => q.type === 'calc' || q.type === 'short').length + ' 题') : ('限时整卷 · ' + sess.list.length + ' 题');
      }else{
        nm.hidden = true;
        nm.textContent = '';
      }
    }
    if (rt){
      if (sess.mode === 'exam' && sess.limit && !grading){
        rt.hidden = false;
        rt.textContent = '--:--';
      }else{ rt.hidden = true; rt.textContent = ''; }
    }
    if (bs) bs.hidden = !sess || sess.mode === 'quick' || grading;
    if (bf) bf.hidden = !(sess && sess.mode === 'exam') || grading;
    if (bEnd) bEnd.hidden = !(sess && sess.mode !== 'exam' && !grading);
    if (bFocus) bFocus.hidden = !sess;
    const len = sess.list.length || 0;
    let idx = 0;
    if (sess.mode === 'exam') idx = clamp(Number(sess.i) || 0, 0, len);
    else { const rst = roundStats(sess); idx = sess.mode === 'overview' ? rst.seen : rst.processed; }
    const prog = len ? Math.max(0, Math.min(100, (Math.min(idx + 1, len) / len) * 100)) : 0;
    const rp = $('#runProgress'); if (rp) rp.style.width = (sess.completed || grading ? 100 : prog) + '%';
  }
  if (promptNow) showFocusPrompt();
  if (!hasRunSess || state.focus) hideFocusPrompt();
  const fh = $('#focusHandle'); if (fh) fh.hidden = !state.focus;
  document.body.classList.toggle('focus-mode', !!state.focus && isRun);
  // 页面标题
  const cshort = c ? c.short : '未选择课程';
  let title = '期末大绩霸';
  if (view === 'run' && sess) title = (sess.mode === 'exam' ? '模拟考' : runModeName(sess.mode)) + ' · ' + (sess.listName || cshort);
  else if (view === 'practice') title = '刷题 · ' + cshort;
  else if (view === 'lists') title = '选题 · ' + cshort;
  else if (view === 'exam') title = '模考 · ' + cshort;
  else if (view === 'me') title = '我的';
  else if (view === 'library') title = '更多课程';
  else if (view === 'updates') title = '检查更新';
  else if (view === 'data') title = '数据管理';
  else if (view === 'settings') title = '设置';
  else if (view === 'tools') title = '记录与工具';
  else if (view === 'about') title = '帮助与关于';
  else if (view === 'editor' && state.editor && listById(state.editor.listId)) title = '编辑 · ' + listById(state.editor.listId).name;
  else if (view === 'builder') title = state.builder && state.builder.mode === 'add' ? '添加题目' : '新建列表';
  else title = (VIEW_TITLE[view] || '刷题');
  document.title = title + ' · 期末大绩霸';
  applyTheme();
}

/* ---------------------------------------------------------------
   6. 路由
   --------------------------------------------------------------- */
function persistRunBeforeLeave(){
  if (view === 'run' && sess){
    stopTimers();
    if (sess.mode === 'exam'){
      try{ saveExamSession(); }catch(e){}
    }else{
      try{ persistCurrentSession(); }catch(e){}
    }
    sess = null;
    opt = null;
    state.focus = false;
  }
}
function go(v, opts){
  opts = opts || {};
  if (view === 'run' && v !== 'run') persistRunBeforeLeave();
  // 离开小结：已完成的本轮在返回时清除（“开始学习”新轮）；提前结束的保留（可继续）
  if (view === 'summary' && v !== 'summary'){
    const sm = state.summary && state.summary.mode;
    if (sm){
      const rd = getRound(sm);
      if (rd && roundStats(rd).completed){ setRound(sm, null, { noSave: true }); save(); }
    }
    state.summary = null;
  }
  if (opts.listId) setCurrentListAndMode(opts.listId, opts.mode);
  view = v;
  if (v === 'search' && (!state.picker || state.picker.mode !== 'search') && typeof wsSearchState === 'function') state.picker = wsSearchState(opts.search || {});
  if (opts.flash) state.flash = { msg: opts.flash, type: opts.flashType || 'success' };
  else state.flash = null;
  state.homeMenuOpen = false;
  if (v === 'practice'){
    if (opts.mode && MODE_KEYS.indexOf(opts.mode) >= 0) S.mode = opts.mode;
    state.mode = currentMode();
    state.overviewOpen = false;
  }
  if (v === 'lists'){ state.lists.manage = false; state.lists.selected = {}; }
  if (v === 'editor' && opts.editor) state.editor = opts.editor;
  if (v === 'builder' && opts.builder) state.builder = opts.builder;
  if (v === 'search' && opts.search) state.search = Object.assign(state.search, opts.search);
  if (v === 'summary' && opts.summary) state.summary = opts.summary;
  if (v === 'examreport') state.examReport = opts.report || state.examReport || null;
  if (v === 'history') state.history.page = 1;
  render();
  try{ window.scrollTo(0, 0); }catch(e){}
}
function refreshChromeOnly(){ chrome(); }

/* ---------------------------------------------------------------
   7. 课程切换
   --------------------------------------------------------------- */
function openCourseModal(){
  if (typeof openCourseSwitcher === 'function'){ openCourseSwitcher(); return; }
}
function setCourse(id, opts){
  opts = opts || {};
  if (!COURSE_MAP[id] || id === S.course) { if (!opts.silent) render(); return; }
  if (view === 'run' && sess && !opts.force){ notify('刷题进行中，先返回再切换课程', 'warn'); return; }
  // 切换课程 = 换范围（每门课记住自己的范围；所有模式当前轮静默结束）
  S.course = id;
  if (!S.scopeByCourse[id]) S.scopeByCourse[id] = { kind: 'dynamic', id: 'all' };
  clearRoundsOnScopeChange();
  state.mode = currentMode();
  state.editor = null;
  state.builder = null;
  state.search.picked = {};
  state.examReport = null;
  state.flash = null;
  state.homeMenuOpen = false;
  if (typeof ensureExamState === 'function'){
    const ex = ensureExamState();
    const cc = COURSE_MAP[id];
    ex.minutes = (cc.exam && cc.exam.minutes) || 120;
    ex.count = (cc.exam && cc.exam.count) || 35;
  }
  save(true);
  applyTheme();
  closeModal(true);
  if (view === 'editor' || view === 'builder' || view === 'summary' || view === 'examreport' || view === 'history' || view === 'welcome' || view === 'bankdoc' || view === 'data' || view === 'settings' || view === 'tools' || view === 'about'){
    go('practice', { flash: '已切换到「' + COURSE_MAP[id].short + '」' });
  }else if (view === 'search'){
    if (state.picker && state.picker.mode === 'search'){
      state.picker.selected = {};
      state.picker.course = id;
      state.picker.dir = '';
      state.picker._qApplied = '';
      state.picker._viewKeys = [];
    }
    render();
  }else{
    render();
    try{ window.scrollTo(0, 0); }catch(e){}
    notify('已切换到「' + COURSE_MAP[id].short + '」', 'success', { duration: 1600 });
  }
}

/* ---------------------------------------------------------------
   8. 课程顺序拖拽/按钮刷新
   --------------------------------------------------------------- */
function refreshOrderList(){
  const list = $('#courseOrderList');
  if (list) list.innerHTML = courseOrderRows();
}

/* ---------------------------------------------------------------
   9. 专注模式（全屏优先 + CSS 回退）
   --------------------------------------------------------------- */
let focusPromptTimer = null;
function showFocusPrompt(){
  const el = $('#focusPrompt'); if (!el) return;
  el.classList.remove('hide');
  clearTimeout(focusPromptTimer);
  focusPromptTimer = setTimeout(() => { el.classList.add('hide'); }, 9000);
}
function hideFocusPrompt(){
  clearTimeout(focusPromptTimer);
  const el = $('#focusPrompt'); if (el) el.classList.add('hide');
}
async function enterFocus(){
  if (!sess || view !== 'run') return;
  state.focusFor = sess;
  state.focus = true;
  hideFocusPrompt();
  document.body.classList.add('focus-mode');
  const fh = $('#focusHandle'); if (fh) fh.hidden = false;
  try{
    if (document.documentElement && document.documentElement.requestFullscreen){
      try{ await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); }
      catch(_){ await document.documentElement.requestFullscreen(); }
    }
  }catch(_){}
  notify('已进入专注模式；按 Esc 退出', 'info', { duration: 2200 });
}
function exitFocus(){
  state.focus = false;
  document.body.classList.remove('focus-mode');
  const fh = $('#focusHandle'); if (fh) fh.hidden = true;
  try{ if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); }catch(_){}
  chrome();
}
function toggleFocus(){ if (state.focus) exitFocus(); else enterFocus(); }
