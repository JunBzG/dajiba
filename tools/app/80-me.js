/* ==================================================================
   80-me.js — 我的、存档导入导出、答题日志、偏好、方向屏蔽、题库包
   ================================================================== */
'use strict';

/* ---------------------------------------------------------------
   1. 我的
   --------------------------------------------------------------- */
function saveMetaInfo(){
  const allKeys = unique([].concat(Object.keys(S.progress || {}), Object.keys(S.fav || {}), Object.keys(S.notes || {})));
  const orphan = allKeys.filter(k => !BY_KEY[k] && COURSE_MAP[String(k).split('/')[0]]).length;
  const uninstalled = allKeys.filter(k => !BY_KEY[k] && !COURSE_MAP[String(k).split('/')[0]]).length;
  return { sizeKB: (JSON.stringify(S).length / 1024).toFixed(1), orphan, uninstalled, updated: S.updated };
}
function tplMe(){
  const c = curCourse();
  const all = allOverall();
  const set = S.set;
  const meta = saveMetaInfo();
  const style = currentThemeStyle();
  const pref = currentThemePref();
  const pkgs = loadBankPackages();
  const persistentLists = S.lists.filter(l => !l.ephemeral);
  const roundN = MODE_KEYS.filter(m => !!getRound(m)).length;
  const wrongN = Object.keys(S.progress || {}).filter(k => BY_KEY[k] && S.progress[k].wrongBook).length;
  const favN = Object.keys(S.fav).filter(k => BY_KEY[k]).length;
  const hCount = (S.history || []).length;
  const exCount = (S.exam || []).length;
  const dirs = (c.dirs || []).filter(d => !d.pseudo);
  const themeCards = THEME_STYLES.map(t => `<button type="button" class="theme-option ${style === t.k ? 'on' : ''}" data-act="theme-style" data-style="${t.k}" aria-pressed="${style === t.k}">
      <span class="theme-swatch swatch-${t.k}" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="theme-option-main"><b>${t.name}</b><small>${t.desc}</small></span>
      <span class="theme-option-check">${style === t.k ? icon('check-circle') : icon('circle')}</span>
    </button>`).join('');
  return `<div class="me-page" data-view-root="me">
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">我的</h1>
        <p class="page-sub">课程、主题与数据管理。</p>
      </div>
      <div class="page-actions"><button type="button" class="btn secondary" data-act="open-import">${icon('upload')} 导入存档</button><button type="button" class="btn primary" data-act="open-export">${icon('download')} 导出存档</button></div>
    </header>

    <section class="card profile-card">
      <div class="profile-head">
        <div class="profile-avatar" aria-hidden="true">绩</div>
        <div class="profile-main">
          <div class="profile-title">期末大绩霸 <span class="badge brand">${APP_VERSION}</span> <span class="badge neutral">单文件离线</span></div>
          <div class="profile-meta">${COURSES.length} 门课程 · ${fmtInt(ALLQ.length)} 题</div>
        </div>
      </div>
      <div class="stat-grid cols-4 profile-stats">
        <div class="stat"><b class="stat-value">${all.seen}<small> / ${all.total}</small></b><span class="stat-label">已练 / 题库</span></div>
        <div class="stat"><b class="stat-value">${all.right + all.wrong ? Math.round(all.acc * 100) + '%' : '—'}</b><span class="stat-label">总正确率</span></div>
        <div class="stat"><b class="stat-value">${fmtClock(all.sec)}</b><span class="stat-label">用时</span></div>
        <div class="stat"><b class="stat-value">${persistentLists.length}</b><span class="stat-label">题目列表</span></div>
        <div class="stat"><b class="stat-value">${wrongN}</b><span class="stat-label">错题</span></div>
        <div class="stat"><b class="stat-value">${favN}</b><span class="stat-label">收藏题目</span></div>
        <div class="stat"><b class="stat-value">${exCount}</b><span class="stat-label">模考记录</span></div>
        <div class="stat"><b class="stat-value">${hCount}</b><span class="stat-label">答题日志</span></div>
      </div>
    </section>

    <div class="me-layout">
      <div class="me-col">
        <section class="section">
          <div class="section-head"><div><div class="section-title">课程</div><div class="section-sub">切换后回到该课程上次的范围</div></div><button type="button" class="btn sm secondary" data-act="courseorder">${icon('sliders', 'sm')} 调整顺序</button></div>
          <div class="card course-list">
            ${COURSES.map(x => {
              const o = overall(x.id);
              const on = x.id === c.id;
              return `<button type="button" class="course-row ${on ? 'on' : ''}" data-act="course-pick" data-course="${esc(x.id)}">
                ${courseBadge(x)}
                <span class="course-info"><span class="course-name">${esc(x.name)}${x.imported ? ' <span class="badge neutral">导入</span>' : ''}</span><span class="course-meta">可练 ${o.pracTotal} · 已练 ${o.seen} · 正确率 ${o.right + o.wrong ? Math.round(o.acc * 100) + '%' : '—'}</span></span>
                ${on ? badge('当前', 'brand') : badge('切换', 'neutral')}
              </button>`;
            }).join('')}
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><div class="section-title">存档与迁移</div></div></div>
          <section class="card save-card" data-testid="save-card">
            <div class="save-actions">
              <button type="button" class="btn primary" data-act="open-export">${icon('download')} 导出存档</button>
              <button type="button" class="btn secondary" data-act="open-import">${icon('upload')} 导入存档</button>
            </div>
            <div class="save-meta-grid">
              <div><span>存档格式</span><b>v${S.v}</b></div>
              <div><span>App 版本</span><b>${esc(S.app || APP_VERSION)}</b></div>
              <div><span>最近保存</span><b>${fmtDateTime(S.updated)}</b></div>
              <div><span>存档大小</span><b>约 ${meta.sizeKB} KB</b></div>
            </div>
            <div class="save-status ${meta.orphan ? 'warn' : 'ok'}">
              ${icon(meta.orphan ? 'alert' : 'check-circle', 'sm')}
              <span>${meta.orphan ? '有 ' + meta.orphan + ' 条记录未匹配当前题库，已保留' : '存档与当前题库匹配'}</span>
            </div>
            ${meta.uninstalled ? `<div class="tiny" style="margin-top:6px">另有 ${meta.uninstalled} 条记录来自已移除的题库包，重新导入同 id 题库后恢复。</div>` : ''}
            <details class="acc"><summary>存档兼容性说明</summary><div class="in">
              <b>旧版存档能导入吗？</b>能。V1.x（v1 / v2 与 QMB1-/QMB2-）和 V2.0.0（v3 与 QMB3-）存档都可导入并映射到 V2.1.0 的进度与轮次；V2.1.0 使用独立新存储键，旧版键只读不动、不会自动带入。<br><br>
              <b>合并与覆盖有什么区别？</b>合并保留本机主题、偏好、当前课程与范围，同题取作答更多者，同 id 列表合并题目并集；本机无该模式轮次且范围一致时继承存档轮次；日志与模考去重。覆盖用存档完整替换本机（含主题、范围与轮次）。<br><br>
              <b>旧版还能打开吗？</b>能。旧版仍读写它自己的旧键；新版改动不会回写旧版，反向不兼容。若旧版里又有新进度，请从旧版重新导出再导入新版。<br><br>
              <b>损坏的存档会怎样？</b>存档码校验和不符、JSON 损坏、版本高于 v4 或缺少数据字段时，解析阶段会直接拒绝并显示原因，不会写入本机。
            </div></details>
            <div class="danger-zone">
              <div><b>清空全部进度</b><div class="tiny">删除作答统计、错题、笔记、列表、模考与日志；题库包保留</div></div>
              <button type="button" class="btn sm danger" data-act="reset-all">${icon('trash', 'sm')} 清空全部进度</button>
            </div>
          </section>
        </section>

        <section class="section">
          <div class="section-head"><div><div class="section-title">记录与工具</div></div></div>
          <div class="card me-links">
            <button type="button" class="me-link-row" data-go="history">${icon('chart')}<span class="me-link-main"><b>答题日志</b><small>${fmtInt(hCount)} 次作答</small></span>${icon('chevron-right', 'sm')}</button>
            <button type="button" class="me-link-row" data-act="practice-search">${icon('search')}<span class="me-link-main"><b>题库检索</b><small>共 ${fmtInt(ALLQ.length)} 题</small></span>${icon('chevron-right', 'sm')}</button>
            <button type="button" class="me-link-row" data-act="open-knowledge" data-dir="">${icon('book')}<span class="me-link-main"><b>章节知识卡</b></span>${icon('chevron-right', 'sm')}</button>
            <button type="button" class="me-link-row" data-act="importbank">${icon('folder')}<span class="me-link-main"><b>导入自定义题库包</b><small>JSON 题库包</small></span>${icon('plus', 'sm')}</button>
            <button type="button" class="me-link-row" data-go="bankdoc">${icon('file')}<span class="me-link-main"><b>题库格式说明</b><small>字段与示例</small></span>${icon('chevron-right', 'sm')}</button>
          </div>
          ${pkgs.length ? `<div class="card bank-list"><div class="rail-title"><span>已导入题库包</span><span class="badge neutral">${pkgs.length} 个</span></div>
            ${pkgs.map(p => { const cc = p.course || {}; return `<div class="bank-row">
              ${courseBadge(cc)}
              <div class="grow"><b>${esc(cc.name || cc.id)}</b><div class="tiny">${(p.questions || []).length} 题 · 导入于 ${fmtDate(p.importedAt || Date.now())}</div></div>
              <button type="button" class="btn sm secondary" data-bank-export="${esc(cc.id)}">${icon('download', 'sm')} 导出</button>
              <button type="button" class="btn sm danger" data-bank-remove="${esc(cc.id)}">${icon('trash', 'sm')} 移除</button>
            </div>`; }).join('')}
            <div class="tiny" style="margin-top:8px">移除后保留课程进度；重新导入同 id 题库包可恢复。</div>
          </div>` : ''}
        </section>
      </div>

      <div class="me-col">
        <section class="section">
          <div class="section-head"><div><div class="section-title">外观与主题</div></div></div>
          <div class="card theme-card">
            <div class="theme-options" role="group" aria-label="主题风格">${themeCards}</div>
            <div class="setting-row"><div class="setting-main"><div class="setting-title">深浅模式</div><div class="setting-sub">${pref === 'auto' ? '当前跟随系统：' + (resolveTheme('auto') === 'dark' ? '深色' : '浅色') : pref === 'dark' ? '当前：深色' : '当前：浅色'}</div></div>
              <div class="setting-control"><div class="segmented" role="group" aria-label="深浅模式">
                ${[['auto', '跟随系统', 'monitor'], ['light', '浅色', 'sun'], ['dark', '深色', 'moon']].map(([k, lb, ic]) => `<button type="button" class="seg ${pref === k ? 'on' : ''}" data-act="theme-mode" data-mode="${k}">${icon(ic, 'sm')} ${lb}</button>`).join('')}
              </div></div></div>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><div class="section-title">学习偏好</div><div class="setting-sub"></div></div></div>
          <div class="card settings-list">
            <div class="setting-row"><div class="setting-main"><div class="setting-title">选项乱序</div><div class="setting-sub">打乱选项顺序，解析同步重映射</div></div><div class="setting-control"><button type="button" class="switch ${set.shuffleOpts ? 'on' : ''}" role="switch" aria-checked="${set.shuffleOpts}" aria-label="选项乱序" data-toggle="shuffleOpts"></button></div></div>
            <div class="setting-row"><div class="setting-main"><div class="setting-title">答对后自动下一题</div></div><div class="setting-control"><button type="button" class="switch ${set.autoNext ? 'on' : ''}" role="switch" aria-checked="${set.autoNext}" aria-label="答对后自动下一题" data-toggle="autoNext"></button></div></div>
            <div class="setting-row"><div class="setting-main"><div class="setting-title">自动跳转延迟</div></div><div class="setting-control"><select class="select sm" data-set="autoDelay" aria-label="自动跳转延迟">${[500, 700, 900, 1400, 2000].map(v => `<option value="${v}" ${set.autoDelay == v ? 'selected' : ''}>${v / 1000} 秒</option>`).join('')}</select></div></div>
            <div class="setting-row"><div class="setting-main"><div class="setting-title">大字号</div></div><div class="setting-control"><button type="button" class="switch ${set.bigFont ? 'on' : ''}" role="switch" aria-checked="${set.bigFont}" aria-label="大字号" data-toggle="bigFont"></button></div></div>
            <div class="setting-row"><div class="setting-main"><div class="setting-title">答对提示音</div></div><div class="setting-control"><button type="button" class="switch ${set.sound ? 'on' : ''}" role="switch" aria-checked="${set.sound}" aria-label="答对提示音" data-toggle="sound"></button></div></div>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><div class="section-title">方向屏蔽</div><div class="section-sub">${esc(c.short)}</div></div></div>
          <div class="card">
            <div class="setting-desc" style="margin-bottom:9px">屏蔽后不进入练习、默认列表与模考；至少保留一个方向。</div>
            <div class="dirshield">
              ${dirs.map(d => {
                const hidden = isDirHidden(c.id, d.k);
                const n = c.qs.filter(q => q.dir === d.k).length;
                return `<div class="dirshield-row"><span class="dir-dot" style="background:${d.color}"></span><div class="grow"><b>${esc(d.name)}</b><div class="tiny">${n} 题</div></div><button type="button" class="switch ${hidden ? '' : 'on'}" role="switch" aria-checked="${!hidden}" aria-label="${hidden ? '恢复' : '屏蔽'} ${esc(d.short || d.name)}" data-toggle-dir="${esc(d.k)}"></button></div>`;
              }).join('')}
            </div>
            <details class="acc"><summary>屏蔽范围说明</summary><div class="in">屏蔽影响：顺序 / 随机 / 闪记 / 速览 / 极速抢答（通过默认列表与可练池）、多学科混刷、模考组卷与「未刷题」来源。手动从「全部题目 / 方向 / 题型 / 手动勾选」建列表时仍可显式选择被屏蔽方向的题。错题本、收藏、检索、答题日志、知识卡不受影响。</div></details>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><div class="section-title">帮助与关于</div><div class="setting-sub"></div></div></div>
          <div class="card about-card">
            <div class="btn-row">
              <button type="button" class="btn secondary grow" data-go="welcome">${icon('help')} 使用帮助</button>
              <button type="button" class="btn secondary grow" data-act="feedback">${icon('external')} 反馈与联系</button>
            </div>
            <div class="about-credits">
              <div><b>题目与资料鸣谢</b>：部分题目与考点整理参考了 <a href="https://ruik.xin/" target="_blank" rel="noopener noreferrer">睿科资料库（ruik.xin）</a> 提供的课程资料与真题回忆版；其中《2024 复习手册》由 <b>lamaper</b> 编著，采用 <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a> 许可。人工智能 A 的参考资料补充题库由 <b>居白多</b> 整理提供（<a href="https://github.com/laodakebi380" target="_blank" rel="noopener noreferrer">GitHub</a>）。习概题库依据课程材料与公开资料整理。<b>工科数学分析（上）题库与知识卡由刘一凡整理</b>（<a href="https://github.com/Liuyifan616161" target="_blank" rel="noopener noreferrer">GitHub</a>），来源与署名见课程 CREDITS/NOTICE。</div>
              <div><b>© 2026 期末大绩霸 / JunBzG and contributors</b>。本项目仅作个人学习交流：代码以 MIT 许可开源；原创题库、知识卡与文档按 CC BY-NC-SA 4.0 提供；第三方内容按原条款（详见仓库 LICENSE、LICENSE-CONTENT、NOTICE）。题目、答案与解析的版权归原出处/原命题人所有；原始 PDF/课件/扫描页不入库，App 不内置图片/SVG。</div>
              <div>作者：<b>${AUTHOR}</b> · <a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">github.com/JunBzG/dajiba</a> · 反馈邮箱：<a href="mailto:${FEEDBACK_EMAIL}">${FEEDBACK_EMAIL}</a></div>
            </div>
            <div class="footer-note">期末大绩霸 ${APP_VERSION} · 单文件离线版<br>题库：工科数学分析（上）· 人工智能与计算科学 A · 习概 · 启明杯 · 仅供学习使用</div>
          </div>
        </section>
      </div>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------
   2. 导出存档
   --------------------------------------------------------------- */
function openExportDialog(){
  const code = exportCode();
  const counts = storeCounts(exportSnapshot());
  const sizeKB = (code.length / 1024).toFixed(1);
  openModal({
    title: '导出存档',
    sub: '两种方式内容一致，任选一种。',
    cls: 'wide export-modal',
    body: `<div class="export-grid">
      <section class="export-block">
        <div class="export-block-head"><span class="icon-tile brand">${icon('copy')}</span><div><b>方式一 · 复制存档码</b><div class="tiny">复制后在新设备粘贴导入</div></div></div>
        <textarea class="code-textarea export-code" id="exportCode" readonly aria-label="存档码">${esc(code)}</textarea>
        <div class="export-meta"><span>${fmtInt(code.length)} 字符 · 约 ${sizeKB} KB</span><span id="copyFeedback" class="copy-feedback" role="status"></span></div>
        <div class="btn-row"><button type="button" class="btn primary grow" data-act="export-copy">${icon('copy')} 复制存档码</button></div>
      </section>
      <section class="export-block">
        <div class="export-block-head"><span class="icon-tile ok">${icon('download')}</span><div><b>方式二 · 下载存档文件</b><div class="tiny">下载后传到新设备导入</div></div></div>
        <div class="export-file-card"><span class="icon-tile">${icon('file')}</span><div><b>期末大绩霸存档-${todayStr()}.json</b><div class="tiny">JSON 存档 · v${STORE_VER} · QMB4 同内容</div></div></div>
        <div class="btn-row"><button type="button" class="btn secondary grow" data-act="export-download">${icon('download')} 下载 .json 存档文件</button></div>
        <div class="export-meta"><span>包含题目记录、列表、当前轮次与设置。</span><span id="downloadFeedback" class="copy-feedback" role="status"></span></div>
      </section>
    </div>
    <div class="export-summary">
      <div class="rail-title"><span>本次导出内容</span>${badge('格式 v' + STORE_VER, 'brand')}</div>
      <div class="export-counts"><span>已练题目 <b>${counts.q}</b></span><span>列表 <b>${counts.lists}</b></span><span>当前轮次 <b>${counts.rounds}</b></span><span>错题 <b>${counts.wrong}</b></span><span>收藏 <b>${counts.fav}</b></span><span>模考 <b>${counts.exam}</b></span><span>日志 <b>${counts.history}</b></span></div>
      <div class="tiny" style="margin-top:6px">题库包不随存档；旧版存档可在导入时映射到新字段。</div>
    </div>
    <div class="source-note">${icon('shield', 'sm')} 仅含学习数据，无账号或联网信息；旧版 V1.x / V2.0.0 存档在导入时映射。</div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">关闭</button>`
  });
}
function exportCopy(){
  const ta = $('#exportCode');
  const fb = $('#copyFeedback');
  if (!ta) return;
  const paint = (ok, msg) => {
    if (fb){ fb.textContent = msg || (ok ? '已复制到剪贴板' : '复制失败，请手动全选复制'); fb.className = 'copy-feedback ' + (ok ? 'ok' : 'err'); }
    if (ok) notify('存档码已复制', 'success', { duration: 1600 });
  };
  const fallback = () => {
    try{ ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length); const ok = document.execCommand('copy'); paint(ok); }
    catch(e){ paint(false); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(ta.value).then(() => paint(true), fallback);
  }else fallback();
}
function exportDownload(){
  try{
    download('期末大绩霸存档-' + todayStr() + '.json', archiveFileText(), 'application/json;charset=utf-8');
    const fb = $('#downloadFeedback');
    if (fb){ fb.textContent = '已开始下载 .json 文件'; fb.className = 'copy-feedback ok'; }
    notify('已开始下载存档文件', 'success', { duration: 1800 });
  }catch(e){
    const fb = $('#downloadFeedback');
    if (fb){ fb.textContent = '下载失败：' + (e && e.message ? e.message : '浏览器不支持'); fb.className = 'copy-feedback err'; }
  }
}

/* ---------------------------------------------------------------
   3. 导入存档：解析 → 预览 → 确认（解析前不写本机）
   --------------------------------------------------------------- */
function freshImportState(token){
  return { step: 'input', mode: 'merge', text: '', fileName: '', parsed: null, incoming: null, meta: null, preview: null, error: '', busy: false, token: token || 1, drag: false };
}
function openImportDialog(){
  const token = ((state.import && state.import.token) || 0) + 1;
  state.import = freshImportState(token);
  paintImportDialog();
}

/* ---- 首启旧版存档引导（手动读取旧键；不自动导入） ---- */
function legacyGuidePreview(res){
  const token = ((state.import && state.import.token) || 0) + 1;
  const st = freshImportState(token);
  st.parsed = res; st.incoming = res.incoming; st.meta = res.meta;
  st.mode = 'merge'; st.fromGuide = true; st.step = 'preview';
  try{ st.preview = computeImportPreview(res.incoming, 'merge'); }
  catch(e){ st.error = '生成导入预览失败：' + (e && e.message ? e.message : '数据结构异常'); st.step = 'input'; }
  state.import = st;
  paintImportDialog();
}
function maybeShowLegacyGuide(){
  if (view !== 'practice') return;
  if (state.legacyGuideShown) return;
  if (!hasLegacySave() || legacyGuideSeen()) return;
  state.legacyGuideShown = true;
  openModal({
    title: '导入旧版存档',
    sub: 'V2.1.3 使用独立新存档（沿用 V2.1.0 的存储键）；旧版进度不会自动带入，旧键也保持原样。',
    cls: 'narrow legacy-guide-modal',
    body: `<div class="legacy-guide">
      <div class="legacy-guide-icon">${icon('archive')}</div>
      <p>检测到本机存在旧版存档。新版与旧版键完全隔离：先打开新版再打开旧版，两边互不影响，也不会互相覆盖。</p>
      <div class="legacy-guide-note">${icon('info', 'sm')} 旧版存档仍保留，可继续用旧版打开；若旧版之后又有新进度，可再从旧版导出并导入新版。</div>
      <div class="legacy-guide-note">${icon('shield', 'sm')} 只有你在这里确认后才会写入新版；可以点「读取本机旧版存档」直接预览，或选择文件 / 粘贴旧版存档码。</div>
    </div>`,
    foot: `<button type="button" class="btn ghost grow" data-act="legacy-guide-dismiss">稍后再说</button><button type="button" class="btn secondary grow" data-act="legacy-guide-import">${icon('upload')} 导入文件 / 存档码</button><button type="button" class="btn primary grow" data-act="legacy-guide-read">${icon('download')} 读取本机旧版存档</button>`,
    onClose: () => { /* 关闭不标记，下次仍可导入 */ }
  });
}
function legacyGuideDismiss(){
  markLegacyGuideSeen();
  closeModal(true);
  state.flash = { msg: '已跳过旧版导入；之后可在「我的 → 导入存档」导入旧版存档。', type: 'info' };
  render();
}
function legacyGuideImport(){
  markLegacyGuideSeen();
  closeModal(true);
  openImportDialog();
}
function legacyGuideRead(){
  const res = parseLegacyLocalSave();
  if (!res || !res.ok){
    markLegacyGuideSeen();
    notify((res && res.error) || '读取旧版存档失败', 'error', { duration: 3200 });
    closeModal(true);
    openImportDialog();
    return;
  }
  markLegacyGuideSeen();
  legacyGuidePreview(res);
}
function resetImportDialog(){
  const token = ((state.import && state.import.token) || 0) + 1;
  state.import = freshImportState(token);
}
function importErrorHtml(msg){
  return `<div class="import-error" role="alert" data-testid="import-error">
    <span class="import-error-icon">${icon('alert')}</span>
    <div><b>解析失败</b><div class="import-error-msg">${esc(msg)}</div><div class="tiny">未写入本机。请检查内容是否完整后重试。</div></div>
  </div>`;
}
function importPreviewHtml(s, p){
  const rows = p.rows.map(r => `<div class="preview-row" data-preview-row="${esc(r.key)}">
      <div class="preview-cell preview-name">${esc(r.name)}</div>
      <div class="preview-cell preview-num">${esc(String(r.local))}</div>
      <div class="preview-cell preview-num">${esc(String(r.archive))}</div>
      <div class="preview-cell preview-num after">${esc(String(r.after))}</div>
    </div>`).join('');
  const chips = (arr, max) => {
    const shown = arr.slice(0, max || 8);
    return shown.map(l => `<span class="preview-list-chip"><b>${esc(l.name)}</b><small>${l.n} 题 · ${esc(l.course || '')}</small></span>`).join('') + (arr.length > shown.length ? `<span class="preview-list-chip more">还有 ${arr.length - shown.length} 个…</span>` : '');
  };
  return `<div class="import-preview" data-testid="import-preview">
    <div class="preview-summary">
      <div class="import-source-card"><span class="icon-tile brand">${icon('file')}</span><div class="grow"><b>${esc(s.meta.label)}</b><div class="tiny">${esc(s.meta.from)} · 格式 ${esc(s.meta.version)}${s.meta.at ? ' · ' + fmtDateTime(s.meta.at) : ''}</div></div><span class="badge ok">${icon('check', 'sm')} 解析通过</span></div>
      <div class="preview-mode-cards">
        <label class="radio-card ${s.mode === 'merge' ? 'on' : ''}"><input type="radio" name="importMode" value="merge" data-import-mode ${s.mode === 'merge' ? 'checked' : ''}><span class="radio-main"><b>合并到本机 <span class="badge brand">推荐</span></b><small>保留本机进度与设置，合并存档内容</small></span></label>
        <label class="radio-card ${s.mode === 'replace' ? 'on' : ''}"><input type="radio" name="importMode" value="replace" data-import-mode ${s.mode === 'replace' ? 'checked' : ''}><span class="radio-main"><b>覆盖本机</b><small>用存档替换本机进度、列表与设置</small></span></label>
      </div>
      <div class="preview-mode-hint" id="importModeHint">${s.mode === 'merge' ? '当前：合并' : '当前：覆盖'}</div>
    </div>
    ${(s.meta.warnings && s.meta.warnings.length) ? `<div class="import-warnings">${s.meta.warnings.map(w => `<div class="banner warn compact"><span class="banner-icon">${icon('alert', 'sm')}</span><div class="banner-body"><div class="banner-text">${esc(w)}</div></div></div>`).join('')}</div>` : ''}
    <div class="preview-table-wrap">
      <div class="preview-table" role="table" aria-label="导入影响预览">
        <div class="preview-row head" role="row"><div class="preview-cell preview-name" role="columnheader">项目</div><div class="preview-cell preview-num" role="columnheader">本机</div><div class="preview-cell preview-num" role="columnheader">存档</div><div class="preview-cell preview-num after" role="columnheader">导入后</div></div>
        ${rows}
      </div>
    </div>
    <div class="preview-lists-grid">
      <div class="preview-lists"><div class="preview-lists-title">存档中的列表 <span>${p.incLists.length}</span></div><div class="preview-list-chips">${chips(p.incLists) || '<span class="tiny">存档里没有持久列表</span>'}</div></div>
      <div class="preview-lists"><div class="preview-lists-title">导入后的列表 <span>${p.nextLists.length}</span></div><div class="preview-list-chips">${chips(p.nextLists) || '<span class="tiny">导入后暂无列表</span>'}</div></div>
    </div>
    <div class="import-notes" data-testid="import-notes">
      <div class="import-notes-title">${s.mode === 'merge' ? '合并说明' : '覆盖说明'}</div>
      <ul>${p.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
    ${p.warnings.length ? `<div class="import-warnings">${p.warnings.map(w => `<div class="banner warn compact"><span class="banner-icon">${icon('alert', 'sm')}</span><div class="banner-body"><div class="banner-text">${esc(w)}</div></div></div>`).join('')}</div>` : ''}
    <div class="banner ${s.mode === 'replace' ? 'warn' : 'info'} compact import-after-banner"><span class="banner-icon">${icon(s.mode === 'replace' ? 'alert' : 'info', 'sm')}</span><div class="banner-body"><div class="banner-text"><b>${s.mode === 'replace' ? '确认后将覆盖本机' : '确认后将合并到本机'}</b>：${esc(p.successText)} ${s.mode === 'replace' ? '本机原有进度与设置将无法恢复。' : '本机当前主题与设置保持不变。'}</div></div></div>
  </div>`;
}
function paintImportDialog(){
  const s = state.import || freshImportState(1);
  const isPreview = s.step === 'preview' && s.preview;
  let body = '', foot = '', sub = '';
  if (!isPreview){
    sub = '先解析预览，确认后写入本机。';
    body = `<div class="import-input">
      ${s.error ? importErrorHtml(s.error) : ''}
      <label class="dropzone ${s.fileName ? 'has-file' : ''}" for="importFile" data-import-dropzone="1">
        <span class="dropzone-icon">${icon(s.fileName ? 'file' : 'upload')}</span>
        <span class="dropzone-main"><b>${s.fileName ? '已选择文件：' + esc(s.fileName) : '选择存档文件'}</b><span class="tiny">点击选择 .json / .txt 存档文件，或把文件拖到这里（上限 8 MB）</span></span>
        <span class="btn sm secondary">${icon('folder', 'sm')} 选择文件</span>
        <input type="file" id="importFile" class="visually-hidden" accept=".json,.txt,application/json,text/plain" aria-label="选择存档文件">
      </label>
      <div class="import-or"><span>或者粘贴内容</span></div>
      <div class="field">
        <label class="field-label" for="importText">粘贴存档码 / JSON 内容</label>
        <textarea class="code-textarea" id="importText" spellcheck="false" placeholder="QMB4-xxxxxxxx-... 或 {&quot;v&quot;:4,&quot;data&quot;:{...}}" aria-label="粘贴存档码或 JSON">${esc(s.text || '')}</textarea>
        <div class="field-hint">支持 QMB4 / QMB3 / QMB2 / QMB1 存档码与 .json 文件。</div>
      </div>
      ${s.busy ? `<div class="import-loading" data-testid="import-loading" role="status"><span class="spinner"></span><div><b>正在解析存档…</b><div class="tiny">校验完整性、迁移旧版本并计算列表与进度；暂未写入本机。</div></div></div>` : ''}
      <div class="source-note">${icon('shield', 'sm')} 解析后先看预览，确认导入才写入本机。</div>
    </div>`;
    foot = `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="import-parse" data-testid="import-parse" ${s.busy ? 'disabled' : ''}>${icon('search')} ${s.busy ? '解析中…' : '解析存档'}</button>`;
  }else{
    sub = '选择合并或覆盖，确认后写入本机。';
    body = `<div class="import-preview-wrap">
      <div class="import-preview-top"><button type="button" class="text-link" data-act="import-back">${icon('chevron-left', 'sm')} 返回修改内容</button><span class="tiny">解析完成 · 尚未写入本机</span></div>
      ${importPreviewHtml(s, s.preview)}
      ${s.error ? importErrorHtml(s.error) : ''}
    </div>`;
    foot = `<button type="button" class="btn secondary grow" data-act="import-back">${icon('chevron-left', 'sm')} 返回修改</button><button type="button" class="btn ${s.mode === 'replace' ? 'danger' : 'primary'} grow" data-act="import-confirm" data-testid="import-confirm">${icon('check')} ${s.mode === 'replace' ? '确认覆盖导入' : '确认合并导入'}</button>`;
  }
  openModal({
    title: '导入存档',
    sub,
    cls: 'wide import-modal',
    body,
    foot,
    onClose: () => { resetImportDialog(); }
  });
}
function importParse(textArg, opts){
  opts = opts || {};
  const s = state.import || (state.import = freshImportState(1));
  if (s.busy && !opts.fromFile) return;
  const txt = textArg != null ? String(textArg) : String((($('#importText') || {}).value) != null ? $('#importText').value : (s.text || ''));
  s.text = txt;
  s.error = '';
  s.preview = null; s.parsed = null; s.incoming = null; s.meta = null; s.step = 'input';
  if (!txt.trim()){
    s.busy = false;
    s.error = '还没有可解析的内容。请粘贴存档码 / JSON，或先选择一个存档文件。';
    paintImportDialog();
    return;
  }
  if (txt.length > 8 * 1024 * 1024){
    s.busy = false;
    s.error = '内容过大（上限 8 MB），无法解析。请确认选择的是存档文件，而不是题库包或其他文件。';
    paintImportDialog();
    return;
  }
  s.busy = true;
  paintImportDialog();
  const token = s.token;
  setTimeout(() => {
    if (!state.import || state.import.token !== token) return;
    const s2 = state.import;
    let res;
    try{ res = parseSavePayload(txt); }
    catch(e){ res = { ok: false, error: '解析时发生异常：' + (e && e.message ? e.message : '未知错误') }; }
    s2.busy = false;
    if (!res.ok){
      s2.error = res.error || '存档解析失败';
      s2.step = 'input'; s2.preview = null;
      paintImportDialog();
      return;
    }
    s2.parsed = res; s2.incoming = res.incoming; s2.meta = res.meta;
    s2.mode = s2.mode === 'replace' ? 'replace' : 'merge';
    try{ s2.preview = computeImportPreview(res.incoming, s2.mode); }
    catch(e){ s2.error = '生成导入预览失败：' + (e && e.message ? e.message : '数据结构异常'); s2.step = 'input'; paintImportDialog(); return; }
    s2.step = 'preview';
    paintImportDialog();
  }, 90);
}
function importHandleFile(file){
  if (!file) return;
  const s = state.import || (state.import = freshImportState(1));
  if (file.size > 8 * 1024 * 1024){
    s.busy = false; s.fileName = file.name;
    s.error = '文件过大（' + (file.size / 1024 / 1024).toFixed(1) + ' MB，上限 8 MB）。请确认选择的是存档文件，而不是题库包或无关文件。';
    s.step = 'input'; paintImportDialog();
    return;
  }
  s.fileName = file.name; s.error = ''; s.busy = true; s.step = 'input'; s.preview = null;
  paintImportDialog();
  const token = s.token;
  const fr = new FileReader();
  fr.onload = () => {
    if (!state.import || state.import.token !== token) return;
    const txt = String(fr.result || '');
    state.import.text = txt;
    state.import.fileName = file.name;
    importParse(txt, { fromFile: true });
  };
  fr.onerror = () => {
    if (!state.import || state.import.token !== token) return;
    state.import.busy = false;
    state.import.error = '读取文件失败：无法读取「' + file.name + '」，请确认文件没有损坏、被占用或编码异常。';
    paintImportDialog();
  };
  try{ fr.readAsText(file, 'utf-8'); }
  catch(e){ state.import.busy = false; state.import.error = '读取文件失败：' + (e && e.message ? e.message : '浏览器不支持'); paintImportDialog(); }
}
function importBack(){
  const s = state.import;
  if (!s) return;
  s.step = 'input'; s.error = ''; s.preview = null; s.busy = false;
  paintImportDialog();
}
function importModeChanged(mode){
  const s = state.import;
  if (!s || s.step !== 'preview' || !s.incoming) return;
  const m = mode === 'replace' ? 'replace' : 'merge';
  if (s.mode === m) return;
  s.mode = m;
  try{ s.preview = computeImportPreview(s.incoming, m); }
  catch(e){ s.error = '计算导入预览失败：' + (e && e.message ? e.message : '数据结构异常'); }
  // 只在原弹层内刷新预览与按钮：不重新 openModal、不重播入场动画、不重置滚动位置
  const wrap = document.querySelector('#modalRoot .import-preview-wrap');
  if (!wrap){ paintImportDialog(); return; }
  const bodyEl = document.querySelector('#modalRoot .modal-body');
  const dialog = document.querySelector('#modalRoot .modal-dialog');
  const sc = bodyEl ? bodyEl.scrollTop : 0;
  const dsc = dialog ? dialog.scrollTop : 0;
  wrap.innerHTML = `<div class="import-preview-top"><button type="button" class="text-link" data-act="import-back">${icon('chevron-left', 'sm')} 返回修改内容</button><span class="tiny">解析完成 · 尚未写入本机</span></div>
      ${importPreviewHtml(s, s.preview)}
      ${s.error ? importErrorHtml(s.error) : ''}`;
  const foot = document.querySelector('#modalRoot .modal-foot');
  if (foot){
    foot.innerHTML = `<button type="button" class="btn secondary grow" data-act="import-back">${icon('chevron-left', 'sm')} 返回修改</button><button type="button" class="btn ${s.mode === 'replace' ? 'danger' : 'primary'} grow" data-act="import-confirm" data-testid="import-confirm">${icon('check')} ${s.mode === 'replace' ? '确认覆盖导入' : '确认合并导入'}</button>`;
  }
  if (bodyEl) bodyEl.scrollTop = sc;
  if (dialog) dialog.scrollTop = dsc;
  const radio = document.querySelector('#modalRoot input[name="importMode"]:checked');
  if (radio){ try{ radio.focus({ preventScroll: true }); }catch(e){} }
}
function importConfirm(){
  const s = state.import;
  if (!s || s.step !== 'preview' || !s.incoming || s.busy) return;
  let preview;
  try{ preview = computeImportPreview(s.incoming, s.mode); }
  catch(e){
    s.error = '导入失败：' + (e && e.message ? e.message : '数据结构异常');
    paintImportDialog();
    return;
  }
  const successText = preview.successText;
  const mode = s.mode;
  let ok = false;
  try{ ok = applyImportResult(preview); }catch(e){ ok = false; s.error = '写入本机失败：' + (e && e.message ? e.message : '存储空间不足或数据异常'); paintImportDialog(); return; }
  if (!ok){ s.error = '写入本机失败，请检查浏览器存储空间后重试。'; paintImportDialog(); return; }
  const fromGuide = !!s.fromGuide;
  if (s.meta && s.meta.legacy) markLegacyGuideSeen();
  state.import = freshImportState((s.token || 0) + 1);
  state.mode = currentMode();
  state.editor = null; state.builder = null; state.summary = null; state.examReport = null;
  state.lists.manage = false; state.lists.selected = {};
  state.overviewOpen = false;
  closeModal(true);
  if (fromGuide) markLegacyGuideSeen();
  go(fromGuide ? 'practice' : 'me', { flash: successText });
  notify(mode === 'replace' ? '覆盖导入完成' : '合并导入完成', 'success', { duration: 2000 });
}

/* ---------------------------------------------------------------
   4. 答题日志
   --------------------------------------------------------------- */
function historyFiltered(){
  const h = state.history || {};
  const query = String(h.query || '').trim().toLowerCase();
  const date = h.date || '', course = h.course || '', result = h.result || '';
  const all = (S.history || []).slice().reverse();
  const rows = all.filter(e => {
    const q = BY_KEY[e.id];
    if (!q) return false;
    if (date && localDay(e.at) !== date) return false;
    if (course && e.course !== course) return false;
    const o = histOutcome(q, e);
    if (result && o.cls !== result) return false;
    if (query){
      const hay = (q.stem + ' ' + answerPreview(e.answer, e.disp) + ' ' + (q.topic || '') + ' ' + q.id).toLowerCase();
      if (!toksMatch(query, hay)) return false;
    }
    return true;
  });
  return { all, rows };
}
function toksMatch(query, hay){ return String(query || '').toLowerCase().split(/\s+/).filter(Boolean).every(t => hay.indexOf(t) >= 0); }
function tplHistory(){
  const h = state.history || {};
  const { all, rows } = historyFiltered();
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  h.page = clamp(Number(h.page) || 1, 1, pages);
  const start = (h.page - 1) * pageSize;
  const shown = rows.slice(start, start + pageSize);
  const hasFilter = !!(h.query || h.date || h.course || h.result);
  return `<div class="history-page" data-view-root="history">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button></div>
    <header class="page-head">
      <div class="page-head-main">
        <h1 class="page-title">答题日志</h1>
        <p class="page-sub">每一次作答都留存；最多保留 2000 条。</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn secondary" data-act="exportlogjson">${icon('download')} 导出 JSON</button>
        <button type="button" class="btn secondary" data-act="exportlogcsv">${icon('download')} 导出 CSV</button>
      </div>
    </header>
    <section class="card history-toolbar">
      <div class="field-row">
        <div class="search-field">${icon('search', 'sm')}<input class="search-input" id="histSearch" type="search" value="${esc(h.query || '')}" placeholder="搜索题干、作答内容、题号或知识点" aria-label="搜索日志"></div>
        <button type="button" class="btn sm primary" data-act="history-search">搜索</button>
        ${hasFilter ? `<button type="button" class="btn sm ghost" data-act="history-clear">${icon('refresh', 'sm')} 清除筛选</button>` : ''}
      </div>
      <div class="filter-grid">
        <label class="field-inline"><span>日期</span><input class="input sm" type="date" value="${esc(h.date || '')}" data-history-date aria-label="按日期筛选"></label>
        <label class="field-inline"><span>课程</span><select class="select sm" id="histcourse" aria-label="按课程筛选"><option value="">全部课程</option>${COURSES.map(c => `<option value="${esc(c.id)}" ${h.course === c.id ? 'selected' : ''}>${esc(c.short)}</option>`).join('')}</select></label>
        <label class="field-inline"><span>结果</span><select class="select sm" id="histresult" aria-label="按结果筛选"><option value="">全部结果</option><option value="ok" ${h.result === 'ok' ? 'selected' : ''}>完全正确</option><option value="warn" ${h.result === 'warn' ? 'selected' : ''}>部分正确</option><option value="bad" ${h.result === 'bad' ? 'selected' : ''}>错误</option></select></label>
      </div>
      <div class="result-summary"><span>${hasFilter ? `共 ${fmtInt(all.length)} 次作答 · 筛选后 <b>${fmtInt(rows.length)}</b> 条` : `共 ${fmtInt(all.length)} 次作答`}</span></div>
    </section>
    ${shown.length ? `<div class="history-list">${shown.map(e => {
      const q = BY_KEY[e.id];
      const c = COURSE_MAP[e.course] || {};
      const o = histOutcome(q, e);
      const modeName = histModeLabel(e.mode);
      return `<button type="button" class="history-item" data-act="open-question" data-key="${esc(e.id)}">
        <span class="history-outcome ${o.cls}">${o.cls === 'ok' ? icon('check', 'sm') : o.cls === 'warn' ? icon('minus', 'sm') : icon('x', 'sm')}</span>
        <span class="history-main">
          <span class="history-title">${rich(q.stem || q.id)}</span>
          <span class="history-meta">${esc(histWhen(e.at))} · ${esc(c.short || e.course || '')} · ${esc(modeName)}${e.sec ? ' · 用时 ' + e.sec + ' 秒' : ''}${e.override ? ' · <span class="manualmark">人工认可</span>' : ''}</span>
          <span class="history-answer">你的作答：${esc(answerPreview(e.answer, e.disp) || '（未记录）')}${e.answer && typeof e.answer.coverage === 'number' ? ' · 覆盖 ' + Math.round(e.answer.coverage * 100) + '%' : ''}</span>
        </span>
        <span class="history-side"><span class="histbadge ${o.cls}">${o.label}</span><span class="badge neutral">看题目 ${icon('chevron-right', 'sm')}</span></span>
      </button>`;
    }).join('')}</div>
    ${pagerHtml('history', h.page, pages, rows.length, start, start + shown.length, pageSize)}` : emptyState({
      icon: 'chart', title: all.length ? '没有符合条件的作答记录' : '还没有答题日志',
      desc: all.length ? '换个关键词、日期或课程筛选。' : '完成刷题或模考后，作答会记录在这里。',
      actions: all.length ? `<button type="button" class="btn primary" data-act="history-clear">${icon('refresh')} 清除筛选</button>` : `<button type="button" class="btn primary" data-go="practice">${icon('practice')} 去刷题</button>`
    })}
    <div class="btn-row" style="margin-top:14px">
      <button type="button" class="btn secondary" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button>
      ${all.length ? `<button type="button" class="btn danger" data-act="clearhistory">${icon('trash', 'sm')} 清空日志</button>` : ''}
    </div>
  </div>`;
}
function historyGoPage(p){
  const h = state.history || (state.history = {});
  const rows = historyFiltered().rows;
  const pages = Math.max(1, Math.ceil(rows.length / 50));
  if (p === 'prev') h.page = Math.max(1, (h.page || 1) - 1);
  else if (p === 'next') h.page = Math.min(pages, (h.page || 1) + 1);
  else h.page = clamp(Number(p) || 1, 1, pages);
  render();
  try{ const el = $('.history-list'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(e){}
}
function historySearch(){
  const h = state.history || (state.history = {});
  const el = $('#histSearch');
  if (el) h.query = el.value.trim();
  h.page = 1;
  render();
}
function historyClear(){
  state.history = { query: '', date: '', course: '', result: '', page: 1 };
  render();
}
function downloadLog(kind){
  const rows = (S.history || []).slice().reverse();
  let text, name, type;
  if (kind === 'csv'){
    const qcsv = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const head = ['时间', '课程', '题号', '题干', '结果', '对错', '模式', '用时秒', '你的作答', '覆盖率'];
    text = [head.map(qcsv).join(',')].concat(rows.map(e => {
      const q = BY_KEY[e.id] || {};
      const o = histOutcome(q, e);
      return [new Date(e.at).toLocaleString('zh-CN'), e.course, e.id, q.stem || '', o.label, e.ok ? '对' : '错', histModeLabel(e.mode), e.sec || 0, answerPreview(e.answer, e.disp), e.answer && typeof e.answer.coverage === 'number' ? Math.round(e.answer.coverage * 100) + '%' : ''].map(qcsv).join(',');
    })).join('\r\n');
    name = '答题日志.csv'; type = 'text/csv;charset=utf-8';
  }else{
    const enriched = rows.map(e => { const q = BY_KEY[e.id] || {}; const o = histOutcome(q, e); return Object.assign({}, e, { status: o.label, statusClass: o.cls }); });
    text = JSON.stringify({ exportedAt: new Date().toISOString(), count: enriched.length, records: enriched }, null, 2);
    name = '答题日志.json'; type = 'application/json;charset=utf-8';
  }
  try{
    const blob = new Blob(['\ufeff' + text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    notify('已开始导出答题日志', 'success', { duration: 1800 });
  }catch(e){ notify('导出失败：' + (e && e.message ? e.message : '浏览器不支持'), 'error'); }
}
function clearHistoryFlow(){
  confirmDialog({
    title: '清空全部答题日志？',
    sub: '共 ' + (S.history || []).length + ' 条记录',
    body: '清空后无法恢复；统计、错题、收藏、笔记、列表与模考报告保留。',
    okLabel: '清空日志',
    danger: true,
    onOk: () => {
      S.history = []; save(true); closeModal(true);
      if (view === 'history') state.history.page = 1;
      render();
      notify('已清空答题日志', 'success', { duration: 1800 });
    }
  });
}

/* ---------------------------------------------------------------
   5. 题库包：校验 / 导入 / 移除 / 示例 / 格式说明
   --------------------------------------------------------------- */
const BANK_FORMAT = 'qmb-bank';
const BANK_FORMAT_VERSION = 1;
const MAX_BANK_BYTES = 3 * 1024 * 1024;
const OPT_LETTERS = 'ABCDEF';

function validateBankPackage(obj){
  const errors = [], warnings = [];
  const add = m => { if (errors.length < 30) errors.push(m); };
  const stats = { count: 0, byType: {}, byDir: {} };
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)){
    return { ok: false, errors: ['顶层必须是一个 JSON 对象（题库包），不能是数组'], warnings, stats };
  }
  if (obj.format !== BANK_FORMAT) add('缺少或错误的 "format"，应为 "' + BANK_FORMAT + '"');
  if (obj.formatVersion !== BANK_FORMAT_VERSION) add('"formatVersion" 必须为 1');
  const c = obj.course;
  if (!c || typeof c !== 'object' || Array.isArray(c)){
    add('缺少 course 对象（课程信息）');
    return { ok: false, errors, warnings, stats };
  }
  const cid = String(c.id || '');
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(cid)) add('course.id 需为 2–24 位小写字母/数字/连字符，且以字母开头');
  if (!c.name) add('course.name 不能为空');
  else if (String(c.name).length > 40) add('course.name 不能超过 40 字');
  if (c.color && !/^#[0-9a-fA-F]{3,8}$/.test(String(c.color))) add('course.color 需为 #RRGGBB 形式');
  const dirs = Array.isArray(c.dirs) ? c.dirs : [];
  if (!dirs.length) add('course.dirs 至少要有 1 个方向');
  if (dirs.length > 40) add('course.dirs 最多 40 个');
  const dirKeys = {};
  dirs.forEach((d, i) => {
    if (!d || typeof d !== 'object'){ add('dirs[' + i + '] 不是对象'); return; }
    const k = String(d.k || '');
    if (!/^[a-z0-9]{1,12}$/.test(k)) add('dirs[' + i + '].k 需为 1–12 位小写字母/数字');
    else if (dirKeys[k]) add('dirs 中 k 重复："' + k + '"');
    dirKeys[k] = 1;
    if (!d.name) add('dirs[' + i + '] 缺 name');
    if (d.color && !/^#[0-9a-fA-F]{3,8}$/.test(String(d.color))) add('dirs[' + i + '].color 需为 #RRGGBB 形式');
  });
  if (c.knowledge != null){
    if (!c.knowledge || typeof c.knowledge !== 'object' || Array.isArray(c.knowledge)) add('course.knowledge 必须是对象（key 为方向，value 为知识卡章节）');
    else Object.keys(c.knowledge).forEach(k => {
      const v = c.knowledge[k];
      if (!v || typeof v !== 'object' || Array.isArray(v)){ add('course.knowledge.' + k + ' 必须是对象'); return; }
      if (!Array.isArray(v.cards)) add('course.knowledge.' + k + '.cards 必须是数组');
    });
  }
  if (c.exam && typeof c.exam === 'object'){
    if (c.exam.minutes != null && !(Number(c.exam.minutes) >= 1 && Number(c.exam.minutes) <= 300)) add('course.exam.minutes 需在 1–300 之间');
    if (c.exam.blueprint){
      if (!Array.isArray(c.exam.blueprint)) add('course.exam.blueprint 必须是数组');
      else c.exam.blueprint.forEach((b, i) => {
        if (!b || !TYPE_LABEL[b.type]) add('exam.blueprint[' + i + '].type 非法');
        if (!(Number(b.n) > 0)) add('exam.blueprint[' + i + '].n 必须为正整数');
        if (!(Number(b.pts) > 0)) add('exam.blueprint[' + i + '].pts 必须为正数');
      });
    }
  }
  const qs = Array.isArray(obj.questions) ? obj.questions : [];
  if (!qs.length) add('questions 不能为空');
  if (qs.length > 3000) add('单个题库包最多 3000 题');
  const seen = {};
  qs.forEach((q, i) => {
    if (!q || typeof q !== 'object'){ add('questions[' + i + '] 不是对象'); return; }
    const id = String(q.id || '');
    const tag = id || ('questions[' + i + ']');
    if (!/^[a-z][a-z0-9]{0,5}-\d{3,4}$/.test(id)) add(tag + ': id 格式应为 xx-001');
    if (seen[id]) add(tag + ': id 重复');
    seen[id] = 1;
    if (!q.dir || !dirKeys[q.dir]) add(tag + ': dir "' + q.dir + '" 没有在 course.dirs 中定义');
    if (!TYPE_LABEL[q.type]) add(tag + ': type 非法（single/multi/judge/fill/calc/short）');
    if (!(Number.isInteger(q.difficulty) && q.difficulty >= 1 && q.difficulty <= 5)) add(tag + ': difficulty 必须是 1–5 的整数');
    if (!q.stem || !String(q.stem).trim()) add(tag + ': 缺 stem（题干）');
    if (!q.explain || !String(q.explain).trim()) add(tag + ': 缺 explain（解析）');
    if (!Array.isArray(q.tags) || !q.tags.length) add(tag + ': tags 至少 1 个');
    const src = q.source || {};
    if (src.url && !/^https?:\/\//i.test(String(src.url))) add(tag + ': source.url 只允许 http/https 链接');
    if (/[<>]/.test(String(q.stem || '') + String(q.explain || '') + String(q.answerText || ''))) warnings.push(tag + ': 文本里有 < 或 >，显示时会被转义');
    const opts = Array.isArray(q.options) ? q.options : [];
    const ans = Array.isArray(q.answer) ? q.answer : [];
    if (q.type === 'single'){
      if (opts.length < 2 || opts.length > 6) add(tag + ': 单选需要 2–6 个选项');
      if (ans.length !== 1) add(tag + ': 单选 answer 必须恰好 1 项');
      if (ans.some(a => !OPT_LETTERS.slice(0, opts.length).includes(a))) add(tag + ': 答案超出选项范围');
    }else if (q.type === 'multi'){
      if (opts.length < 2 || opts.length > 6) add(tag + ': 多选需要 2–6 个选项');
      if (ans.length < 2) add(tag + ': 多选 answer 至少 2 项');
      if (new Set(ans).size !== ans.length) add(tag + ': 多选 answer 有重复');
      if (ans.some(a => !OPT_LETTERS.slice(0, opts.length).includes(a))) add(tag + ': 答案超出选项范围');
    }else if (q.type === 'judge'){
      if (!(ans.length === 1 && (ans[0] === 'T' || ans[0] === 'F'))) add(tag + ': 判断题 answer 必须是 ["T"] 或 ["F"]');
    }else if (q.type === 'fill'){
      const blanks = Array.isArray(q.blanks) ? q.blanks : [];
      if (!blanks.length) add(tag + ': 填空题缺 blanks');
      blanks.forEach((b, bi) => {
        const acc = Array.isArray(b && b.accept) ? b.accept : [];
        if (!acc.length || acc.some(x => typeof x !== 'string' || !x.trim())) add(tag + ': 第 ' + (bi + 1) + ' 空需要非空 accept 数组');
      });
      const ph = (String(q.stem || '').match(/\{\{\d+\}\}/g) || []).length;
      if (ph && ph !== blanks.length) add(tag + ': 题干有 ' + ph + ' 个空位，但 blanks 有 ' + blanks.length + ' 个');
    }else if (q.type === 'calc' || q.type === 'short'){
      if (!String(q.answerText || '').trim()) add(tag + ': ' + q.type + ' 缺 answerText（参考答案）');
    }
    stats.count++;
    stats.byType[q.type] = (stats.byType[q.type] || 0) + 1;
    stats.byDir[q.dir] = (stats.byDir[q.dir] || 0) + 1;
  });
  return { ok: errors.length === 0, errors, warnings, stats, courseId: cid, courseName: c.name || cid };
}
function importBankPackage(obj){
  const v = validateBankPackage(obj);
  if (!v.ok) return v;
  const pkg = { format: BANK_FORMAT, formatVersion: 1, course: obj.course, questions: obj.questions, importedAt: Date.now() };
  const next = loadBankPackages().filter(p => p && p.course && p.course.id !== v.courseId).concat([pkg]);
  const ok = writeBankPackages(next);
  if (!ok) return Object.assign({}, v, { ok: false, errors: ['浏览器本地存储空间不足，题库未导入'] });
  buildCatalog();
  applyCourseOrder();
  ensureDefaultLists();
  v.imported = true;
  v.replacedBuiltin = BUILTIN.some(c => c.id === v.courseId);
  return v;
}
function removeBankPackage(id){
  const next = loadBankPackages().filter(p => p && p.course && p.course.id !== id);
  if (!writeBankPackages(next)) return false;
  buildCatalog();
  applyCourseOrder();
  if (!COURSE_MAP[S.course]){ S.course = COURSES[0].id; clearRoundsOnScopeChange(); }
  ensureDefaultLists();
  save(true);
  return true;
}
function sampleBankPackage(){
  return {
    format: BANK_FORMAT, formatVersion: 1,
    course: {
      id: 'demo-course', name: '示例课程', short: '示例', icon: '', color: '#0891b2',
      desc: '六种题型 + 证明 + 知识卡示例，导入后可随时移除', order: 90,
      dirs: [{ k: 'd1', name: '示例章节', short: '示例', icon: '', color: '#2563eb', desc: '演示用' }],
      knowledge: {
        d1: {
          title: '示例章节', subtitle: '知识卡（支持公式）',
          cards: [{ title: '勾股定理', points: ['直角三角形中 $a^2+b^2=c^2$。'], mistakes: ['注意区分直角边与斜边。'] }]
        }
      }
    },
    questions: [
      { id: 'd1-001', dir: 'd1', topic: '示例单选', type: 'single', difficulty: 1, stem: '示例单选：下列哪个数是偶数？', options: ['3', '5', '8', '9'], answer: ['C'], explain: '**8 是偶数。** 偶数能被 2 整除，3、5、9 都是奇数。', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '单选'] },
      { id: 'd1-002', dir: 'd1', topic: '示例多选', type: 'multi', difficulty: 1, stem: '示例多选：下列哪些是质数？', options: ['2', '3', '4', '5'], answer: ['A', 'B', 'D'], explain: '**2、3、5 是质数。** 4 = 2×2 是合数；质数是只有 1 和自身两个因数的正整数。', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '多选'] },
      { id: 'd1-003', dir: 'd1', topic: '示例判断', type: 'judge', difficulty: 1, stem: '示例判断：0 是偶数。', answer: ['T'], explain: '**正确。** 0 能被 2 整除，所以 0 是偶数。', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '判断'] },
      { id: 'd1-004', dir: 'd1', topic: '示例填空', type: 'fill', difficulty: 1, stem: '1 + 1 = {{1}}，2 的 3 次方 = {{2}}。', blanks: [{ accept: ['2'] }, { accept: ['8'] }], explain: '**第一空 2，第二空 8。** 填空题按空给分，支持多个等价答案；符号答案不要用填空。', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '填空'] },
      { id: 'd1-005', dir: 'd1', topic: '示例计算', type: 'calc', difficulty: 2, stem: '示例计算：求 $1 + 2 + … + 10$ 的和，写出计算过程。', answerText: '**解：** 这是首项 1、末项 10、项数 10 的等差数列。\n\n$S = (1 + 10) × 10 ÷ 2 = 55$\n\n**答案：55。** 常见错误是只算到 9，得 45。', points: [{ text: '识别等差数列并写出求和公式', weight: 1 }, { text: '正确代入并得到 55', weight: 2 }], explain: '**等差数列求和 =（首项 + 末项）× 项数 ÷ 2。** 本题 (1+10)×10÷2 = 55。', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '计算'] },
      { id: 'd1-006', dir: 'd1', topic: '示例综合', type: 'short', difficulty: 2, stem: '示例综合：简述“导入题库”后，为什么移除题库不会立刻丢掉该课程的进度。', answerText: '1. **进度按「课程 id / 题号」记录**，与题库文件分开存放。\n2. **移除题库只是不再显示课程**，记录仍在存档里。\n3. **重新导入同 id 的题库**，题号对得上，进度就恢复了。', points: [{ text: '进度按课程/题号记录', weight: 1 }, { text: '移除只是隐藏，记录仍在', weight: 1 }, { text: '重新导入同 id 即可恢复', weight: 1 }], explain: '**要点：进度与题库分离、按题号寻址、移除只是隐藏、重新导入即恢复。**', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '综合'] },
      { id: 'd1-007', dir: 'd1', topic: '示例证明', type: 'short', kind: 'proof', difficulty: 2, stem: '示例证明：若整数 $n$ 是偶数，则 $n^2$ 是偶数。', answerText: '设 $n=2k$（$k$ 为整数），则 $n^2=4k^2=2(2k^2)$，是 2 的倍数，所以 $n^2$ 是偶数。', points: [{ text: '写出 $n=2k$', weight: 1 }, { text: '推出 $n^2=2(2k^2)$ 并下结论', weight: 2 }], explain: '**用偶数定义设 $n=2k$，再证明 $n^2$ 也是偶数。** 证明题用 `short + kind:"proof"`。', source: { type: 'original', ref: '示例', url: '' }, tags: ['示例', '证明'] }
    ]
  };
}
function bankResultHtml(res){
  const bits = [];
  if (res.errors && res.errors.length) bits.push('<div class="bankerr"><b>发现 ' + res.errors.length + ' 个问题：</b><ul>' + res.errors.map(e => '<li>' + esc(e) + '</li>').join('') + '</ul></div>');
  if (res.warnings && res.warnings.length) bits.push('<div class="bankwarn"><b>' + res.warnings.length + ' 条提醒：</b><ul>' + res.warnings.slice(0, 8).map(e => '<li>' + esc(e) + '</li>').join('') + '</ul></div>');
  if (res.ok && res.stats) bits.push('<div class="bankok"><b>校验通过：</b>' + esc(res.courseName || '') + ' · ' + res.stats.count + ' 题 · ' + Object.keys(res.stats.byType).map(t => (TYPE_LABEL[t] || t) + ' ' + res.stats.byType[t]).join(' / ') + '</div>');
  return bits.join('');
}
function openBankImport(){
  openModal({
    title: '导入题库包',
    sub: '题库包是课程与题目的 JSON；校验通过后才写入。',
    cls: 'wide bank-import-modal',
    body: `<div class="field"><label class="field-label" for="bankCode">粘贴题库包 JSON</label><textarea class="code-textarea" id="bankCode" style="min-height:170px" spellcheck="false" placeholder='{"format":"qmb-bank","formatVersion":1,"course":{...},"questions":[...]}'></textarea></div>
      <div class="btn-row" style="margin-top:10px">
        <button type="button" class="btn secondary" data-act="bankfile">${icon('folder')} 选择 .json 文件</button>
        <button type="button" class="btn secondary" data-act="banksample">${icon('download')} 下载示例题库</button>
        <button type="button" class="btn ghost" data-act="bankdoc">${icon('file')} 格式说明</button>
      </div>
      <div id="bankResult" class="bankresult"></div>
      <div class="source-note" style="margin-top:10px">${icon('info', 'sm')} 示例含六种题型 + 证明 + 知识卡示例；知识卡支持公式。</div>`,
    foot: `<button type="button" class="btn secondary grow" data-close="1">取消</button><button type="button" class="btn primary grow" data-act="dobankimport">${icon('check')} 校验并导入</button>`
  });
}
function doBankImport(){
  const ta = $('#bankCode');
  if (!ta) return;
  const txt = String(ta.value || '').trim();
  const box = $('#bankResult');
  if (!txt){ if (box) box.innerHTML = '<div class="bankerr">请先粘贴题库包内容或选择 .json 文件。</div>'; return; }
  if (txt.length > MAX_BANK_BYTES){ if (box) box.innerHTML = '<div class="bankerr">题库包过大（上限 3 MB），未导入。</div>'; return; }
  let obj;
  try{ obj = JSON.parse(txt); }
  catch(e){ if (box) box.innerHTML = '<div class="bankerr">JSON 解析失败：' + esc(e.message) + '</div>'; return; }
  const res = validateBankPackage(obj);
  if (box) box.innerHTML = bankResultHtml(res);
  if (!res.ok) return;
  const builtin = BUILTIN.some(c => c.id === res.courseId);
  confirmDialog({
    title: '导入「' + res.courseName + '」？',
    sub: res.stats.count + ' 题 · ' + (builtin ? '将覆盖内置课程的同 id 题库' : '新增课程'),
    body: builtin ? '将覆盖内置课程的同 id 题库；已做过的题按题号保留进度，移除后恢复内置题库。' : '导入后课程立即可用；题库包不随存档导出。',
    okLabel: '导入题库',
    onOk: () => {
      const r = importBankPackage(obj);
      const rbox = $('#bankResult');
      if (!r.ok){ if (rbox) rbox.innerHTML = bankResultHtml(r); return; }
      if (!S.scopeByCourse[r.courseId]) S.scopeByCourse[r.courseId] = { kind: 'dynamic', id: 'all' };
      S.course = r.courseId;
      clearRoundsOnScopeChange();
      state.mode = currentMode();
      const cc = COURSE_MAP[r.courseId] || {};
      const ex = ensureExamState();
      ex.minutes = (cc.exam && cc.exam.minutes) || 120;
      ex.count = (cc.exam && cc.exam.count) || 35;
      state.examReport = null;
      save(true);
      closeModal(true);
      go('practice', { flash: '已导入题库「' + r.courseName + '」（' + r.stats.count + ' 题）并切换到该课程。' });
      notify('题库导入成功', 'success', { duration: 2000 });
    }
  });
}
function pickBankFile(){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    if (f.size > MAX_BANK_BYTES){ const box = $('#bankResult'); if (box) box.innerHTML = '<div class="bankerr">文件过大（上限 3 MB）</div>'; return; }
    const fr = new FileReader();
    fr.onload = () => { const ta = $('#bankCode'); if (ta){ ta.value = String(fr.result || ''); doBankImport(); } };
    fr.readAsText(f);
  };
  inp.click();
}

/* ---------------------------------------------------------------
   6. 使用帮助（欢迎页）与题库格式说明
   --------------------------------------------------------------- */
function tplWelcome(){
  return `<div class="welcome-page" data-view-root="welcome">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button></div>
    <section class="welcome-hero">
      <h1 class="page-title">选好范围，再开始这一轮</h1>
      <p class="page-sub">单文件、完全离线的多课程刷题工具。</p>
      <div class="welcome-stats"><span><b>${COURSES.length}</b> 门课程</span><span><b>${fmtInt(ALLQ.length)}</b> 道题</span><span><b>4</b> 个主导航</span><span><b>5</b> 种刷法</span><span><b>3</b> 套主题</span></div>
    </section>
    <div class="welcome-steps">
      <div class="welcome-step"><span class="step-num">1</span><div><b>四个入口：刷题 / 选题 / 模考 / 我的</b><p>默认进入刷题；课程切换、检索与主题在顶栏，「我的」管理存档、偏好与数据。</p></div></div>
      <div class="welcome-step"><span class="step-num">2</span><div><b>首页选范围，选题页管列表</b><p>首页第一行是全部 / 错题 / 收藏 / 薄弱 / 未刷（实时数量）；第二行是最近使用的自建列表与被用过的默认列表。选题页可从 8 种来源新建、编辑、合并和批量管理列表（多学科混刷旧列表保留、不再新建）。</p></div></div>
      <div class="welcome-step"><span class="step-num">3</span><div><b>五种刷法 + 每模式独立轮次</b><p>顺序、乱序、闪记、速览、极速抢答；题量默认 20，可设 10 / 20 / 30 / 50 / 100。每个模式各自保留当前轮，切换模式暂停/恢复，换列表结束所有轮次。</p></div></div>
      <div class="welcome-step"><span class="step-num">4</span><div><b>共享进度与只刷未刷题</b><p>「是否做过 / 熟练度 / 错题本 / 到期复习」跨列表、跨模式共享；只刷未刷题默认开启（对错题、收藏、薄弱与速览不生效）。列表轮次只对当前范围生效。</p></div></div>
      <div class="welcome-step"><span class="step-num">5</span><div><b>模考与隔离存档</b><p>模考独立入口，支持大纲卷型、自定义卷型与模板。V2.1.0 起使用全新存储键，与旧版隔离；可导入 V1.x 与 V2.0.0 存档，导出提供 QMB4 存档码与 .json 文件。</p></div></div>
    </div>
    <div class="card welcome-extras">
      <div class="rail-title"><span>更多细节</span></div>
      <div class="welcome-feature-grid">
        <div>${icon('cards', 'sm')} <span><b>闪记</b>：先回忆再揭示；不会 / 模糊 / 会分别 1 / 3 / 7 天后复习，只影响熟练度与复习到期。</span></div>
        <div>${icon('bolt', 'sm')} <span><b>极速抢答</b>：只取客观题，每题限时，超时判错，连击计入小结。</span></div>
        <div>${icon('flag', 'sm')} <span><b>错题 / 收藏 / 薄弱</b>：首页动态范围实时更新；答错进错题本，连对 3 次移出。</span></div>
        <div>${icon('book', 'sm')} <span><b>知识卡 / 例题</b>：首页大卡片中的入口；例题会生成「例题集中练」自建列表。</span></div>
        <div>${icon('target', 'sm')} <span><b>答题卡与导航</b>：顺序 / 乱序 / 极速按未作答题锁前沿；闪记、速览可自由跳题；键盘 1–5 / A–E、← →、Enter、F、S 可用。</span></div>
        <div>${icon('shield', 'sm')} <span><b>数据与隐私</b>：保存在本机，不联网；方向屏蔽、题库包与日志导出仍可用；旧版键只读。</span></div>
      </div>
    </div>
    <div class="welcome-credits">资料鸣谢：<a href="https://ruik.xin/" target="_blank" rel="noopener noreferrer">睿科资料库（ruik.xin）</a> · 《2024 复习手册》lamaper（CC BY-NC-SA 4.0） · 人工智能 A 参考资料由居白多整理提供（<a href="https://github.com/laodakebi380" target="_blank" rel="noopener noreferrer">GitHub</a>）。工科数学分析（上）题库由 <b>刘一凡</b> 整理（<a href="https://github.com/Liuyifan616161" target="_blank" rel="noopener noreferrer">GitHub</a>）。题目、答案与解析版权归原出处/原命题人所有，本项目仅作个人学习交流。<br>© 2026 期末大绩霸 / JunBzG and contributors · 代码 MIT；原创内容 CC BY-NC-SA 4.0；第三方内容按原条款（详见仓库 NOTICE）。</div>
    <div class="btn-row welcome-actions">
      <button type="button" class="btn primary grow" data-go="practice">${icon('practice')} 去首页</button>
      <button type="button" class="btn secondary grow" data-go="lists">${icon('lists')} 选题管理</button>
      <button type="button" class="btn ghost grow" data-go="me">${icon('me')} 返回我的</button>
    </div>
    <div class="footer-note">期末大绩霸 ${APP_VERSION} · 单文件离线学习台 · 作者 ${AUTHOR}</div>
  </div>`;
}
function tplBankDoc(){
  const sample = JSON.stringify(sampleBankPackage(), null, 2);
  return `<div class="bankdoc-page" data-view-root="bankdoc">
    <div class="editor-topbar"><button type="button" class="text-link" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button></div>
    <header class="page-head"><div class="page-head-main"><h1 class="page-title">格式说明</h1><p class="page-sub">题库包 UTF-8 JSON；导入时逐项校验，错误会指出位置。知识卡写在 course.json 的 knowledge 字段。</p></div></header>
    <div class="stack">
      <section class="card">
        <div class="rail-title"><span>顶层结构</span></div>
        <table class="doc-table"><thead><tr><th>字段</th><th>必填</th><th>说明</th></tr></thead><tbody>
          <tr><td>format</td><td>✓</td><td>固定为 <code class="inl">qmb-bank</code></td></tr>
          <tr><td>formatVersion</td><td>✓</td><td>固定为 <code class="inl">1</code></td></tr>
          <tr><td>course</td><td>✓</td><td>课程信息：id、name、short、icon、color、dirs；可选 desc、order、exam、knowledge</td></tr>
          <tr><td>questions</td><td>✓</td><td>题目数组，1–3000 题；整个文件 ≤ 3 MB</td></tr>
        </tbody></table>
        <div class="tiny" style="margin-top:8px">course.id 为 2–24 位小写字母/数字/连字符（以字母开头）；与内置课程同 id 时会覆盖内置题库（进度按题号保留）。<br>知识卡写在 <code class="inl">course.knowledge</code>（key 为方向，见下）；导入课程与预览均支持。</div>
      </section>
      <section class="card">
        <div class="rail-title"><span>course 字段</span></div>
        <table class="doc-table"><thead><tr><th>字段</th><th>说明</th></tr></thead><tbody>
          <tr><td>name</td><td>必填，≤ 40 字</td></tr>
          <tr><td>short / icon / color / desc / order</td><td>短名、emoji/符号、颜色、说明、排序；建议填写</td></tr>
          <tr><td>dirs</td><td>必填，1–40 个方向：<code class="inl">{"k":"d1","name":"…","short":"…","color":"#…","desc":"…"}</code>；k 为 1–12 位小写字母/数字且不重复</td></tr>
          <tr><td>exam</td><td>可选：<code class="inl">{"minutes":120,"revealMode":"immediate|after","blueprint":[{"type":"single","n":10,"pts":2,"sectionName":"…"}]}</code>；type 为六种题型，kind 可指定 short 子类（proof/material/essay）；n、pts 为正数</td></tr>
          <tr><td>knowledge</td><td>可选：按方向 key 映射 <code class="inl">{"c1":{"title":"…","subtitle":"…","cards":[{"title":"…","points":["…"],"mistakes":["…"]}]}}</code>；支持 <code class="inl">$...$</code>/<code class="inl">$$...$$</code> 公式、粗体、行内代码；不支持 HTML/图片；字面美元符号写全角 <code class="inl">＄</code>。旧版独立 <code class="inl">knowledge.json</code> 仍兼容读取（course.json 优先）。</td></tr>
        </tbody></table>
      </section>
      <section class="card">
        <div class="rail-title"><span>题目字段</span></div>
        <table class="doc-table"><thead><tr><th>字段</th><th>说明</th></tr></thead><tbody>
          <tr><td>id / dir / type / difficulty</td><td>id 形如 <code class="inl">d1-001</code>（示例；同包唯一）；dir 必须在 course.dirs 中；type 为 six 种；difficulty 1–5 整数</td></tr>
          <tr><td>topic / stem / explain / source / tags</td><td>topic 知识点；stem 题干；explain 解析必填（建议第一句加粗结论）；source <code class="inl">{"type":"original|exam|web|course","ref":"","url":""}</code>（url 仅 http/https）；tags 至少 1 个</td></tr>
          <tr><td>single / multi</td><td><code class="inl">options</code> 2–6 项（内置课程校验更严，为 4–5 项）；<code class="inl">answer</code> 为字母数组（single 1 个，multi ≥2 个且不重复）；选项会乱序</td></tr>
          <tr><td>judge</td><td><code class="inl">answer: ["T"]</code> 或 <code class="inl">["F"]</code>；不需要 options；界面为“正确/错误”按钮</td></tr>
          <tr><td>fill</td><td><code class="inl">blanks:[{"accept":["…"],"kind":"auto|number|text","expr":true}]</code>；题干用 <code class="inl">{{1}}</code>…；只支持精确文本/数值/简单数值表达式，不做符号判分；符号答案请改用 calc/short</td></tr>
          <tr><td>calc / short</td><td><code class="inl">answerText</code> 必填；<code class="inl">points:[{"text":"…","weight":1}]</code> 为自评要点（weight 1–4；覆盖率 ≥60% 记为答对）；short 可加 <code class="inl">kind:"proof"</code>（显示“证明”）、<code class="inl">"material"</code>、<code class="inl">"essay"</code></td></tr>
          <tr><td>material / subquestions</td><td>材料题：<code class="inl">material</code> 为材料正文；第一问写 stem，其余写 <code class="inl">subquestions</code>；<strong>非材料题不使用 subquestions</strong>，多小问写进 stem 或拆题</td></tr>
        </tbody></table>
      </section>
      <section class="card">
        <div class="rail-title"><span>能力边界（编写前必读）</span></div>
        <ul class="doc-list">
          <li><b>不做图片</b>：不支持位图/PNG/扫描页、base64、<code class="inl">&lt;img&gt;</code>；首版暂无 SVG 字段；必须图的题跳过并记录。</li>
          <li><b>不做符号填空</b>：fill 只判精确文本/数值/简单表达式，无 CAS；极限/积分/ODE 等符号答案用 calc/short 自评。</li>
          <li><b>证明题</b>：统一 <code class="inl">type:"short", kind:"proof"</code>，没有独立 proof 顶层类型；题头/检索/模考显示“证明”。</li>
          <li><b>无自定义顶层题型/阈值</b>：仅六种题型；60% 阈值全站统一；知识卡不参与计分。</li>
          <li><b>答案与要点必须分开</b>：answerText 写完整解答/参考答案；points 写独立可评要点，不要把多个编号步骤合并成一个 point。</li>
          <li><b>公式</b>：允许完整 LaTeX（<code class="inl">$...$</code>/<code class="inl">$$...$$</code>，KaTeX）；不支持 HTML/外链资源/自定义宏包；正文中 <code class="inl">&lt;</code>/<code class="inl">&gt;</code> 请用 <code class="inl">\lt</code>/<code class="inl">\gt</code> 或文字。知识卡与题干/解析/答案均支持公式与粗体/代码。</li>
          <li><b>知识卡</b>：建议按方向/章节增量补；标题/要点/易错提醒都支持 <code class="inl">$...$</code> 公式；不写 HTML/图片。</li>
          <li><b>版权</b>：导入者需自行确保题库内容来源与授权；本 App 不主张导入内容版权；不得导入扫描页、未授权真题/资料。代码 MIT；内置内容 CC BY-NC-SA 4.0 及第三方原条款，详见仓库 NOTICE。</li>
        </ul>
      </section>
      <section class="card">
        <div class="rail-title"><span>最小示例</span></div>
        <pre style="max-height:360px;overflow:auto">${esc(sample)}</pre>
      </section>
      <section class="card">
        <div class="rail-title"><span>校验会检查什么</span></div>
        <ul class="doc-list">
          <li>format / formatVersion / course / questions 是否存在；course id、name、dirs、方向 k 是否合法且不重复；</li>
          <li>题目 id 格式与唯一性、dir 是否在课程中、题干是否重复；</li>
          <li>题型字段：单选/多选选项与答案（2–6 项）、判断 T/F、填空 blanks 与空位数、计算/综合 answerText；</li>
          <li>difficulty 1–5；tags 非空；source.url 协议；course.exam / knowledge 结构；</li>
          <li>单个题库包 ≤ 3 MB、≤ 3000 题；超限会被拒绝。</li>
          <li>校验通过后你会看到确认弹窗（同 id 覆盖内置/旧题库会特别说明），确认后才写入；校验错误会逐条指出题号/字段。</li>
        </ul>
      </section>
      <div class="btn-row">
        <button type="button" class="btn primary grow" data-act="importbank">${icon('upload')} 去导入题库包</button>
        <button type="button" class="btn secondary grow" data-act="banksample">${icon('download')} 下载示例题库</button>
        <button type="button" class="btn ghost grow" data-go="me">${icon('chevron-left', 'sm')} 返回我的</button>
      </div>
    </div>
  </div>`;
}
