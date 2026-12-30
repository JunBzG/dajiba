/* ==================================================================
   90-events.js — 事件委托、键盘、拖拽、初始化
   ================================================================== */
'use strict';

/* 输入法组合输入状态（检索/重命名等）：组合期间不重绘、不处理 Enter */
let imeComposing = false;

/* ---------------------------------------------------------------
   1. 小工具
   --------------------------------------------------------------- */
function rerenderPreserveScroll(mutator){
  const y = (typeof window !== 'undefined' && window.scrollY) || 0;
  if (mutator) mutator();
  render();
  try{ window.scrollTo(0, y); }catch(e){}
}
function rerenderKeepingFocus(selector, mutator){
  const old = $(selector);
  const pos = old && typeof old.selectionStart === 'number' ? old.selectionStart : null;
  const y = (typeof window !== 'undefined' && window.scrollY) || 0;
  if (mutator) mutator();
  render();
  try{ window.scrollTo(0, y); }catch(e){}
  const el = $(selector);
  if (el){
    try{ el.focus({ preventScroll: true }); if (pos != null && el.setSelectionRange) el.setSelectionRange(pos, pos); }catch(e){}
  }
}
let searchDebounce = null, manualDebounce = null, editorDebounce = null, practiceDraftTimer = null, examDraftTimer = null;
function closeAnyModal(){ if (document.body.classList.contains('modal-open')) closeModal(); }

/* ---------------------------------------------------------------
   2. 导航 / 点击事件
   --------------------------------------------------------------- */
document.addEventListener('click', e => {
  const target = e.target;
  if (!target || !target.closest) return;

  // 弹层遮罩
  const backdrop = target.closest('[data-modal-backdrop]');
  if (backdrop && target === backdrop){ closeModal(); return; }
  // 关闭按钮
  const closeEl = target.closest('[data-close]');
  if (closeEl){ closeModal(); return; }

  // 直接下载链接：fetch → Blob 保存，避免跨源/手机浏览器忽略 download 属性后打开原始 JSON
  const dlAnchor = target.closest('a[download][href]');
  if (dlAnchor && typeof interceptDownloadAnchor === 'function' && interceptDownloadAnchor(dlAnchor, e)) return;

  // 模式下拉：点击外部关闭
  if (state.homeMenuOpen && view === 'practice' && !target.closest('.home-mode-wrap')){
    state.homeMenuOpen = false;
    render();
  }

  // 主导航
  const navEl = target.closest('[data-nav]');
  if (navEl){
    const dest = navEl.getAttribute('data-nav');
    closeAnyModal();
    if (view === 'run') persistRunBeforeLeave();
    stopQuickTimer();
    if (view === 'exam' || view === 'examreport') stopPendingTimer();
    go(dest || 'practice');
    return;
  }

  // 刷题模式卡
  const modeCard = target.closest('.mode-card[data-mode]');
  if (modeCard){ practiceSetMode(modeCard.getAttribute('data-mode')); return; }

  // 题目选项 / 判断（无 data-act）
  const optEl = target.closest('.opt[data-opt]');
  if (optEl){ onOptionClick(optEl.getAttribute('data-opt')); return; }
  const judgeEl = target.closest('.opt[data-judge]');
  if (judgeEl){ onJudgeClick(judgeEl.getAttribute('data-judge')); return; }
  const mathEl = target.closest('[data-math]');
  if (mathEl){ e.preventDefault(); insertMathSymbol(mathEl.getAttribute('data-math')); return; }
  const navRunEl = target.closest('[data-nav-run]');
  if (navRunEl){ nextQ(Number(navRunEl.getAttribute('data-nav-run')) || 0, { slide: true, fromButton: true }); return; }
  const jumpEl = target.closest('[data-jump]');
  if (jumpEl){ closeModal(); gotoQuestion(Number(jumpEl.getAttribute('data-jump')) || 0); return; }

  // data-act 分发
  const actEl = target.closest('[data-act]');
  if (actEl){
    const act = actEl.getAttribute('data-act');
    const listId = actEl.getAttribute('data-list-id');
    const key = actEl.getAttribute('data-key');
    const mode = actEl.getAttribute('data-mode');
    if (act === 'dismiss-flash'){ dismissFlash(); render(); return; }
    if (act === 'snack-action'){
      const fn = state.snackAction && state.snackAction.act;
      hideSnack();
      if (fn === 'undo-remove') editorUndoRemove();
      return;
    }
    if (act === 'confirm-ok'){
      const fn = state.confirmAction;
      state.confirmAction = null;
      closeModal(true);
      if (typeof fn === 'function') fn();
      return;
    }
    if (act === 'toggle-theme'){ toggleTheme(); return; }
    if (act === 'focus-toggle'){ toggleFocus(); return; }
    if (act === 'focus-exit'){ exitFocus(); return; }
    if (act === 'focus-enter'){ enterFocus(); return; }
    if (act === 'toggle-overview'){ homeToggleOverview(); return; }
    if (act === 'home-pick-scope'){ homeSelectScope(actEl.getAttribute('data-scope-key')); return; }
    if (act === 'home-mode-menu'){ state.homeMenuOpen = !state.homeMenuOpen; render(); return; }
    if (act === 'home-mode-pick'){ homePickMode(mode); return; }
    if (act === 'home-start'){ homeStart(); return; }
    if (act === 'home-fix-unseen'){ setOnlyUnseen(false); closeModal(true); render(); return; }
    if (act === 'home-fix-mode'){ if (MODE_KEYS.indexOf(mode) >= 0){ setCurrentMode(mode); state.mode = mode; } closeModal(true); render(); return; }
    if (act === 'home-fix-lists'){ closeModal(true); go('lists'); return; }
    if (act === 'home-fix-all'){ S.scopeByCourse[S.course] = { kind: 'dynamic', id: 'all' }; clearRoundsOnScopeChange(); save(); closeModal(true); render(); return; }
    if (act === 'home-fix-all-unseen'){ setOnlyUnseen(false); S.scopeByCourse[S.course] = { kind: 'dynamic', id: 'all' }; clearRoundsOnScopeChange(); save(); closeModal(true); render(); return; }
    if (act === 'home-edit-list'){ homeEditList(); return; }
    if (act === 'home-toggle-unseen'){ homeToggleUnseen(); return; }
    if (act === 'home-toggle-weakfirst'){ homeToggleWeakFirst(); return; }
    if (act === 'home-set-order'){ homeSetOrder(actEl.getAttribute('data-order')); return; }
    if (act === 'home-set-sec'){ homeSetSec(actEl.getAttribute('data-sec')); return; }
    if (act === 'home-set-size'){ homeSetSize(actEl.getAttribute('data-size')); return; }
    if (act === 'run-back'){ runBack(); return; }
    if (act === 'open-sheet'){ openSheet(); return; }
    if (act === 'open-course'){ openCourseModal(); return; }
    if (act === 'course-pick'){ setCourse(actEl.getAttribute('data-course')); return; }
    if (act === 'courseorder'){ openCourseOrderModal(); return; }
    if (act === 'courseorder-reset'){
      S.set.courseOrder = [];
      COURSES.sort(courseDefaultCompare);
      applyCourseOrder(); save(true); render(); openCourseOrderModal(); return;
    }
    if (act === 'download-retry'){
      const url = actEl.getAttribute('data-url') || '';
      const name = actEl.getAttribute('data-name') || '';
      closeModal(true);
      if (url) downloadRemoteToFile(url, name);
      return;
    }
    if (act === 'download-copy'){
      const url = actEl.getAttribute('data-url') || '';
      if (url) copyDownloadUrl(url);
      return;
    }
    if (act === 'export-full'){ exportFullBackup(); return; }
    if (act === 'go-library'){ closeAnyModal(); go('library'); return; }
    if (act === 'go-updates'){ closeAnyModal(); go('updates'); return; }
    if (act === 'go-data-manage'){
      const cid = actEl.getAttribute('data-course');
      closeAnyModal();
      if (view !== 'me') go('me'); else render();
      setTimeout(() => {
        try{
          const el = document.getElementById('dataManageCard');
          if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (cid){
            const row = document.querySelector('[data-reset-course="' + cid + '"]');
            if (row){ row.classList.add('hot'); setTimeout(() => row.classList.remove('hot'), 2400); }
          }
        }catch(e){}
      }, 60);
      return;
    }
    if (act === 'open-dir-settings'){ openCourseDirSettings(actEl.getAttribute('data-course') || S.course); return; }
    if (act === 'course-menu'){ openCourseMenu(actEl.getAttribute('data-course')); return; }
    if (act === 'course-export'){ exportCoursePack(actEl.getAttribute('data-course') || actEl.getAttribute('data-bank-export')); return; }
    if (act === 'course-uninstall'){ confirmUninstallFlow(actEl.getAttribute('data-course')); return; }
    if (act === 'restore-preinstall'){ restoreBundledFlow(actEl.getAttribute('data-course')); return; }
    if (act === 'restore-all-bundled'){ restoreAllBundledFlow(); return; }
    if (act === 'ghost-guide'){ openGhostGuide(actEl.getAttribute('data-course')); return; }
    if (act === 'reset-course'){ resetCourseDataFlow(actEl.getAttribute('data-course'), actEl.getAttribute('data-ghost') === '1'); return; }
    if (act === 'registry-refresh'){ refreshRegistryManual(); return; }
    if (act === 'registry-install'){
      const cid = actEl.getAttribute('data-course');
      installRegistryPack(cid).then(r => {
        if (r && r.ok){
          const c = COURSE_MAP[cid];
          notify(r.restoredBundled ? '已恢复预装：' + ((c && c.short) || cid) : (r.skipped ? (r.message || '已安装') : '已安装课程包：' + ((c && c.name) || cid)), 'success', { duration: 2200 });
          if (view === 'library') render();
        } else if (r && r.error){ /* fallback modal 已展示；若静默失败仅提示 */ }
      });
      return;
    }
    if (act === 'install-collection'){ openCollectionConfirm(findRegistryCollection(actEl.getAttribute('data-collection'))); return; }
    if (act === 'check-update'){ checkUpdateManual(); return; }
    if (act === 'missing-library'){ closeModal(true); go('library'); return; }
    if (act === 'missing-import'){ closeModal(true); openBankImport(); return; }
    if (act === 'missing-install'){
      const cid = actEl.getAttribute('data-course');
      closeModal(true);
      installRegistryPack(cid).then(r => {
        if (r && r.ok){
          const c = COURSE_MAP[cid];
          notify('已安装：' + ((c && c.name) || cid) + '；存档进度已按题号恢复', 'success', { duration: 2400 });
          render();
          const left = ghostCourses();
          if (left.length) setTimeout(() => openMissingCoursesDialog(left, { afterImport: true }), 240);
        } else if (r && r.error){
          render();
        }
      });
      return;
    }
    if (act === 'fallback-import-local'){
      closeModal(true);
      openBankImport();
      setTimeout(() => { try{ pickBankFile(); }catch(e){} }, 180);
      return;
    }
    if (act === 'feedback'){ openFeedback(); return; }
    if (act === 'open-knowledge'){ openKnowledge(actEl.getAttribute('data-dir') || ''); return; }
    if (act === 'knowledge-dir'){ filterKnowledge(actEl.getAttribute('data-dir') || ''); return; }
    if (act === 'material-toggle'){
      const d = actEl.closest('.materialbox.matacc'); if (!d) return;
      const next = d.getAttribute('data-open') !== '1';
      d.setAttribute('data-open', next ? '1' : '0');
      d.querySelectorAll('[data-act="material-toggle"][aria-expanded]').forEach(b => b.setAttribute('aria-expanded', next ? 'true' : 'false'));
      return;
    }
    if (act === 'knowledge-examples'){ openExamplesList(actEl.getAttribute('data-dir') || ''); return; }
    if (act === 'practice-examples'){ practiceExamples(); return; }
    if (act === 'open-weak'){ openWeakDialog(); return; }
    if (act === 'practice-search'){ go('search'); return; }
    if (act === 'open-question'){ openQuestionDetail(key); return; }
    if (act === 'open-editor'){ openEditor(listId || (getCurrentList() || {}).id); return; }
    if (act === 'new-list'){ openBuilder({ mode: 'new' }); return; }
    if (act === 'quick-wrong'){ openBuilder({ mode: 'new', source: 'wrong' }); return; }
    if (act === 'quick-fav'){ openBuilder({ mode: 'new', source: 'fav' }); return; }
    if (act === 'legacy-guide-dismiss'){ legacyGuideDismiss(); return; }
    if (act === 'legacy-guide-import'){ legacyGuideImport(); return; }
    if (act === 'legacy-guide-read'){ legacyGuideRead(); return; }
    if (act === 'builder-add'){ openBuilder({ mode: 'add', listId: listId || (getCurrentList() || {}).id }); return; }
    if (act === 'summary-open'){ openSummaryFor(mode || state.mode); return; }
    if (act === 'summary-continue'){ summaryContinue(); return; }
    if (act === 'summary-restart'){ summaryRestart(); return; }
    if (act === 'summary-wrong-list'){ summaryWrongList(); return; }
    if (act === 'summary-review'){ summaryReview(); return; }
    if (act === 'session-end'){ requestEndRound(); return; }
    if (act === 'finish-exam'){ requestFinishExam(); return; }
    if (act === 'togglefav'){ toggleFavCurrent(); return; }
    if (act === 'remember-reveal'){ state.reveal = true; persistCurrentSession(); paintRun(); return; }
    if (act === 'submit-essay'){ submitEssay(); return; }
    if (act === 'point-expand'){ togglePointExpand(); return; }
    if (act === 'point-rate'){ ratePoint(Number(actEl.getAttribute('data-point-index')), actEl.getAttribute('data-rate') === '1'); return; }
    if (act === 'remember-rate'){ rememberRate(Number(actEl.getAttribute('data-rate'))); return; }
    if (act === 'submit'){ const q = activeQ(); if (!q) return; const sel = (sess.picked && sess.picked[q.key]) || []; if (!sel.length){ notify('请先勾选至少一个选项', 'info'); return; } doAnswer(sel.slice()); return; }
    if (act === 'submitfill'){ submitFillAnswer(); return; }
    if (act === 'self'){ const q = activeQ(); if (!q) return; const draft = (sess.drafts && sess.drafts[q.key]) || ''; doAnswer({ self: actEl.getAttribute('data-self') === '1', text: draft }); return; }
    if (act === 'selfpoints'){ selfPoints(); return; }
    if (act === 'fillaccept'){ fillAccept(); return; }
    if (act === 'savenote'){ saveNoteAction(); return; }
    if (act === 'gradeself'){ gradeSelf(actEl.getAttribute('data-gradeok')); return; }
    if (act === 'detail-add'){ detailAddCurrent(key); return; }
    if (act === 'detail-newlist'){ detailNewList(key); return; }
    if (act === 'detail-fav'){ detailFav(key); return; }
    // 选题 / 列表
    if (act === 'list-open'){ closeModal(true); listOpen(listId); return; }
    if (act === 'list-select'){ state.lists.selected = state.lists.selected || {}; if (state.lists.selected[listId]) delete state.lists.selected[listId]; else state.lists.selected[listId] = 1; rerenderPreserveScroll(); return; }
    if (act === 'lists-manage'){ toggleManageMode(); return; }
    if (act === 'lists-manage-cancel'){ toggleManageMode(false); return; }
    if (act === 'batch-merge'){ openMergeDialog({ listIds: Object.keys(state.lists.selected || {}) }); return; }
    if (act === 'batch-delete'){ batchDeleteLists(); return; }
    if (act === 'list-rename'){ closeModal(true); openRenameDialog(listId); return; }
    if (act === 'rename-save'){ saveRename(); return; }
    if (act === 'list-menu'){ openListMenu(listId); return; }
    if (act === 'list-merge'){ openMergeDialog({ listId }); return; }
    if (act === 'list-delete'){ deleteListFlow(listId); return; }
    if (act === 'list-reset-default'){ resetDefaultListFlow(listId); return; }
    if (act === 'lists-filter-all'){ state.lists.filter = 'all'; rerenderPreserveScroll(); return; }
    if (act === 'editor-remove'){ editorRemoveSingle(key); return; }
    if (act === 'editor-bulk-remove'){ editorBulkRemove(); return; }
    if (act === 'editor-clear-selection'){ state.editor.selected = {}; rerenderPreserveScroll(); return; }
    if (act === 'editor-apply-sort'){ editorApplySort(); return; }
    if (act === 'editor-clear-filters'){ editorClearFilters(); return; }
    // 新建 / 添加
    if (act === 'builder-cancel'){ closeModal(true); builderCancel(); return; }
    if (act === 'builder-create'){ builderCreate(false); return; }
    if (act === 'builder-create-start'){ builderCreate(true); return; }
    if (act === 'builder-manual-clear'){ builderManualClear(); return; }
    if (act === 'builder-mix-preset'){
      const kind = actEl.getAttribute('data-builder-mix-preset');
      const chosen = COURSES.filter(c => mixWeight(c.id) > 0);
      if (!chosen.length){ notify('请至少保留一门课程，再使用预设', 'warn'); return; }
      if (kind === 'equal') chosen.forEach(c => setMixWeight(c.id, 5));
      else { const maxN = Math.max.apply(null, chosen.map(c => c.qs.length)) || 1; chosen.forEach(c => setMixWeight(c.id, Math.max(1, Math.round(c.qs.length / maxN * 10)))); }
      save(true); rerenderPreserveScroll(); return;
    }
    if (act === 'weak-generate'){ weakGenerate(); return; }
    if (act === 'weak-go-practice'){ closeModal(true); go('practice'); return; }
    if (act === 'weak-go-builder'){ closeModal(true); openBuilder({ mode: 'new' }); return; }
    if (act === 'merge-confirm'){ mergeConfirm(); return; }
    if (act === 'merge-new-list'){ closeModal(true); openBuilder({ mode: 'new' }); return; }
    // 检索
    if (act === 'search-go'){ searchGo(); return; }
    if (act === 'search-focus'){ searchFocus(); return; }
    if (act === 'search-suggest'){ searchQuick(actEl.getAttribute('data-q') || ''); return; }
    if (act === 'search-quick'){ searchQuick(actEl.getAttribute('data-q') || ''); return; }
    if (act === 'search-clear'){ searchClear(); return; }
    if (act === 'search-history-clear'){ searchClearHistory(); return; }
    if (act === 'search-tag'){ searchToggleTag(actEl.getAttribute('data-tag') || ''); return; }
    if (act === 'search-tag-mode'){ searchTagMode(actEl.getAttribute('data-mode') || 'any'); return; }
    if (act === 'search-tag-clear'){ searchClearTags(); return; }
    if (act === 'search-add-one'){ searchAddOne(key); return; }
    if (act === 'search-new-list'){ searchNewList(); return; }
    if (act === 'search-add-current'){ searchAddSelected(); return; }
    if (act === 'search-clear-picked'){ searchClearPicked(); return; }
    // 模考
    if (act === 'start-exam'){
      const c = curCourse();
      const b = ((c.exam && c.exam.blueprint) || []).find(x => x.choose && x.choose.n);
      if (b && !customExamBP(c)) openShortPick(c); else startExamNow(c);
      return;
    }
    if (act === 'startpickedexam'){
      const c = curCourse();
      const b = ((c.exam && c.exam.blueprint) || []).find(x => x.choose && x.choose.n);
      const sel = $$('input[name="shortpick"]:checked').map(el => el.value);
      if (!b || sel.length !== b.choose.n){ notify('请选满 ' + (b ? b.choose.n : 2) + ' 道', 'warn'); return; }
      closeModal(true);
      startExamNow(c, { [b.section]: sel });
      return;
    }
    if (act === 'resumeexam'){ closeModal(true); resumeExam(); return; }
    if (act === 'abandonexam'){ abandonExam(); return; }
    if (act === 'customexam'){ openCustomExam(); return; }
    if (act === 'resetcustomexam'){
      setCustomExamBP(curCourse(), null);
      closeModal(true);
      render();
      notify('已恢复课程默认卷型', 'success', { duration: 1600 });
      return;
    }
    if (act === 'savecustomexam'){ saveCustomExam(); return; }
    if (act === 'preset'){ fillCustomPreset(actEl.getAttribute('data-preset')); return; }
    if (act === 'savetemplate'){ openSaveTemplateModal(); return; }
    if (act === 'savetemplate-save'){ saveTemplateNow(); return; }
    if (act === 'exam-minutes'){
      const d = Number(actEl.getAttribute('data-delta')) || 0;
      const ex = ensureExamState();
      ex.minutes = clamp((Number(ex.minutes) || 120) + d, 10, 180);
      save(true); render(); return;
    }
    if (act === 'exam-reveal'){
      const c = curCourse();
      S.set.examRevealMode = S.set.examRevealMode || {};
      S.set.examRevealMode[c.id] = actEl.getAttribute('data-reveal') === 'after' ? 'after' : 'immediate';
      save(true); render(); return;
    }
    if (act === 'exam-again'){ examAgain(); return; }
    if (act === 'report-wrong-list'){ reportWrongList(); return; }
    if (act === 'exam-wrong-list'){ examWrongList(); return; }
    if (act === 'back-to-practice'){ go('practice'); return; }
    // 我的 / 存档 / 日志
    if (act === 'theme-style'){ setThemeStyle(actEl.getAttribute('data-style')); render(); return; }
    if (act === 'theme-mode'){ setThemePref(actEl.getAttribute('data-mode')); render(); return; }
    if (act === 'open-export'){ openExportDialog(); return; }
    if (act === 'open-import'){ openImportDialog(); return; }
    if (act === 'export-copy'){ exportCopy(); return; }
    if (act === 'export-download'){ exportDownload(); return; }
    if (act === 'import-parse'){ importParse(); return; }
    if (act === 'import-back'){ importBack(); return; }
    if (act === 'import-confirm'){ importConfirm(); return; }
    if (act === 'reset-all'){ resetAllFlow(); return; }
    if (act === 'importbank'){ openBankImport(); return; }
    if (act === 'bankfile'){ pickBankFile(); return; }
    if (act === 'dobankimport'){ doBankImport(); return; }
    if (act === 'banksample'){ download('示例题库.json', JSON.stringify(sampleBankPackage(), null, 2)); notify('已下载示例题库，可修改后导入', 'success', { duration: 1800 }); return; }
    if (act === 'bankdoc'){ closeModal(true); go('bankdoc'); return; }
    if (act === 'history-search'){ historySearch(); return; }
    if (act === 'history-clear'){ historyClear(); return; }
    if (act === 'exportlogjson'){ downloadLog('json'); return; }
    if (act === 'exportlogcsv'){ downloadLog('csv'); return; }
    if (act === 'clearhistory'){ clearHistoryFlow(); return; }
    return;
  }

  // data-go 跳转
  const goEl = target.closest('[data-go]');
  if (goEl){
    const dest = goEl.getAttribute('data-go');
    closeAnyModal();
    if (dest === 'search') state.search = Object.assign({}, state.search || {}, { submitted: false });
    go(dest || 'practice');
    return;
  }

  // 课程顺序上下移
  const upEl = target.closest('[data-course-up]');
  if (upEl){ const id = upEl.getAttribute('data-course-up'); moveCourse(id, -1); refreshCourseMenu(id); return; }
  const downEl = target.closest('[data-course-down]');
  if (downEl){ const id = downEl.getAttribute('data-course-down'); moveCourse(id, 1); refreshCourseMenu(id); return; }

  // 开关 / 设置
  const toggleEl = target.closest('[data-toggle]');
  if (toggleEl){
    const k = toggleEl.getAttribute('data-toggle');
    if (['shuffleOpts', 'autoNext', 'sound', 'bigFont'].indexOf(k) >= 0){
      S.set[k] = !S.set[k];
      save(true);
      if (k === 'bigFont') applyTheme();
      render();
    }
    return;
  }
  const dirToggle = target.closest('[data-toggle-dir]');
  if (dirToggle){
    const dk = dirToggle.getAttribute('data-toggle-dir');
    const cid = dirToggle.getAttribute('data-course') || S.course;
    const inModal = !!dirToggle.closest('#courseDirModal');
    const ok = toggleHiddenDir(cid, dk);
    if (!ok) notify('至少保留一个方向参与练习', 'warn');
    else {
      render();
      notify(isDirHidden(cid, dk) ? '已屏蔽该方向' : '已恢复该方向', 'info', { duration: 1400 });
      if (inModal) openCourseDirSettings(cid);
    }
    return;
  }

  // 快捷筛选 / 分页 / 勾选按钮
  const filterEl = target.closest('[data-lists-filter]');
  if (filterEl){ state.lists.filter = filterEl.getAttribute('data-lists-filter') || 'all'; rerenderPreserveScroll(); return; }
  const listPageEl = target.closest('[data-editor-page]');
  if (listPageEl){ editorGotoPage(listPageEl.getAttribute('data-editor-page')); return; }
  const searchPageEl = target.closest('[data-search-page]');
  if (searchPageEl){ searchGotoPage(searchPageEl.getAttribute('data-search-page')); return; }
  const manualPageEl = target.closest('[data-manual-page]');
  if (manualPageEl){ builderManualGotoPage(manualPageEl.getAttribute('data-manual-page')); return; }
  const historyPageEl = target.closest('[data-history-page]');
  if (historyPageEl){ historyGoPage(historyPageEl.getAttribute('data-history-page')); return; }
  const builderSourceEl = target.closest('[data-builder-source]');
  if (builderSourceEl){ builderSetSource(builderSourceEl.getAttribute('data-builder-source')); return; }
  const builderDirEl = target.closest('[data-builder-dir]');
  if (builderDirEl){ const b = ensureBuilder(); b.dir = builderDirEl.getAttribute('data-builder-dir'); b.error = ''; render(); return; }
  const builderTypeEl = target.closest('[data-builder-type]');
  if (builderTypeEl){ const b = ensureBuilder(); b.type = builderTypeEl.getAttribute('data-builder-type'); b.error = ''; render(); return; }
  const builderWeakLenEl = target.closest('[data-builder-weak-len]');
  if (builderWeakLenEl){ const b = ensureBuilder(); b.weakLen = clamp(Number(builderWeakLenEl.getAttribute('data-builder-weak-len')) || 20, 1, 200); b.error = ''; render(); return; }
  const builderMixCountEl = target.closest('[data-builder-mix-count]');
  if (builderMixCountEl){ const b = ensureBuilder(); b.mixCount = clamp(Number(builderMixCountEl.getAttribute('data-builder-mix-count')) || 20, 1, 200); b.error = ''; render(); return; }
  const builderMixToggleEl = target.closest('[data-builder-mix-toggle]');
  if (builderMixToggleEl){
    const id = builderMixToggleEl.getAttribute('data-builder-mix-toggle');
    setMixWeight(id, mixWeight(id) > 0 ? 0 : 5);
    render(); return;
  }
  const weakLenEl = target.closest('[data-weak-len]');
  if (weakLenEl){ state.weakDialog = state.weakDialog || { sort: 'balanced', len: 20 }; state.weakDialog.len = clamp(Number(weakLenEl.getAttribute('data-weak-len')) || 20, 1, 200); paintWeakDialog(); return; }
  const examRepEl = target.closest('[data-examrep]');
  if (examRepEl){ openExamReport(Number(examRepEl.getAttribute('data-examrep'))); return; }
  const bankExportEl = target.closest('[data-bank-export]');
  if (bankExportEl){ exportBankPkg(bankExportEl.getAttribute('data-bank-export')); return; }
  const bankRemoveEl = target.closest('[data-bank-remove]');
  if (bankRemoveEl){ removeBankFlow(bankRemoveEl.getAttribute('data-bank-remove')); return; }
});

/* 选项 / 判断点击 */
function onOptionClick(L){
  const q = activeQ();
  if (!q || !sess || sess.mode === 'remember' || sess.mode === 'overview') return;
  if (isAfterExamEditable()){
    const cur = (sess.answers[q.key] && Array.isArray(sess.answers[q.key])) ? sess.answers[q.key].slice() : [];
    let next;
    if (q.type === 'multi'){
      const i = cur.indexOf(L);
      if (i >= 0) cur.splice(i, 1); else cur.push(L);
      next = cur;
    }else next = (cur[0] === L ? [] : [L]);
    afterExamMark(q, next);
    state.reveal = false;
    paintRun();
    return;
  }
  if (sess.answers[q.key] != null) return;
  if (q.type === 'multi'){
    sess.picked = sess.picked || {};
    const cur = (sess.picked[q.key] || []).slice();
    const i = cur.indexOf(L);
    if (i >= 0) cur.splice(i, 1); else cur.push(L);
    sess.picked[q.key] = cur;
    persistCurrentSession();
    paintRun();
    return;
  }
  doAnswer([L]);
}
function onJudgeClick(v){
  const q = activeQ();
  if (!q || !sess || sess.mode === 'remember' || sess.mode === 'overview') return;
  if (isAfterExamEditable()){
    const cur = (sess.answers[q.key] && Array.isArray(sess.answers[q.key])) ? sess.answers[q.key][0] : null;
    afterExamMark(q, cur === v ? [] : [v]);
    state.reveal = false;
    paintRun();
    return;
  }
  if (sess.answers[q.key] != null) return;
  doAnswer([v]);
}
function submitFillAnswer(){
  const q = activeQ();
  if (!q || !sess) return;
  captureDraft();
  const vals = $$('.fillin').map(el => el.value);
  if (!isAfterExamEditable() && vals.some(v => !String(v).trim())){ notify('还有空没填，请补全后再提交', 'info'); return; }
  if (isAfterExamEditable()){
    afterExamMark(q, vals);
    paintRun();
    return;
  }
  doAnswer(vals);
}
function runBack(){
  if (view !== 'run') return;
  if (sess && sess.mode === 'exam' && sess.phase === 'grading'){ notify('请先完成交卷后自评', 'info'); return; }
  const wasExam = sess && sess.mode === 'exam';
  persistRunBeforeLeave();
  state.flash = null;
  state.focus = false;
  go(wasExam ? 'exam' : 'practice');
}
function openSummaryFor(mode){
  if (view === 'run' && sess && sess.mode !== 'exam'){
    const info = { mode: sess.mode, scopeKey: sess.scopeKey || scopeKeyOf(currentScope()) };
    persistCurrentSession();
    stopTimers();
    sess = null; opt = null; state.focus = false;
    state.summary = info;
    state.flash = null;
    view = 'summary';
    render();
    try{ window.scrollTo(0, 0); }catch(e){}
    return;
  }
  practiceOpenSummary(mode || currentMode());
}
function openExamplesList(dir){
  const c = curCourse();
  const qs = examplesForPractice(c, dir);
  if (!qs.length){ notify(dir ? '本章暂无例题' : '当前课程暂无例题', 'info'); return; }
  const d = dir ? ((c.dirs || []).find(x => x.k === dir) || null) : null;
  const name = d ? '例题 · ' + (d.short || d.name) : '例题集中练';
  let list = S.lists.find(l => l.source === 'examples' && l.name === name);
  if (!list){
    list = { id: newListId(), name: uniqueListName(name), courseId: c.id, default: false, ephemeral: false, source: 'examples', keys: qs.map(q => q.key), createdAt: Date.now(), updatedAt: Date.now(), customized: true, note: '由例题生成' };
    S.lists.push(list);
  }
  setCurrentListAndMode(list.id, currentMode());
  state.mode = currentMode();
  save(true);
  closeModal(true);
  go('practice', { flash: '已切换到「' + list.name + '」列表（' + qs.length + ' 题）。' });
}

/* ---------------------------------------------------------------
   3. 导入文件 / 拖拽
   --------------------------------------------------------------- */
function resetAllFlow(){
  confirmDialog({
    title: '清空全部进度？',
    sub: '此操作不可撤销，建议先导出完整备份',
    body: '<div class="confirm-warn">' + icon('alert') + ' 删除作答统计、错题、收藏、笔记、列表、模考与日志，并恢复默认列表；保留已安装课程、课程包、课程顺序、主题与方向设置；其他课程不受影响。</div>',
    okLabel: '清空全部进度',
    danger: true,
    onOk: () => {
      resetAll();
      state.editor = null; state.builder = null; state.summary = null; state.examReport = null; state.search = { query: '', scope: 'course', type: '', tags: [], tagMode: 'any', page: 1, picked: {}, forceHidden: false, submitted: false }; state.history = { query: '', date: '', course: '', result: '', page: 1 };
      state.mode = currentMode();
      state.focus = false;
      state.focusFor = null;
      state.overviewOpen = false;
      state.homeMenuOpen = false;
      applyTheme();
      closeModal(true);
      go('practice', { flash: '已清空全部进度并恢复默认列表。', flashType: 'success' });
      notify('已清空全部进度', 'success', { duration: 1800 });
    }
  });
}
function exportBankPkg(id){
  const pkg = bankPackageOf(id);
  if (!pkg){ notify('没有找到这个题库包', 'warn'); return; }
  download((pkg.course.short || pkg.course.id) + '-题库.json', JSON.stringify(pkg, null, 2));
  notify('已导出题库包', 'success', { duration: 1600 });
}
function removeBankFlow(id){
  const pkg = bankPackageOf(id);
  if (!pkg) return;
  confirmDialog({
    title: '移除题库「' + (pkg.course.name || id) + '」？',
    sub: (pkg.questions || []).length + ' 题 · 课程 id：' + id,
    body: '课程进度保留；重新导入同 id 题库后恢复。若为当前课程，会切到其他课程。',
    okLabel: '移除题库',
    danger: true,
    onOk: () => {
      const ok = removeBankPackage(id);
      closeModal(true);
      if (!ok){ notify('移除失败：浏览器存储异常', 'error'); return; }
      if (S.course === id){
        S.course = COURSES[0] ? COURSES[0].id : 'qmb';
        clearRoundsOnScopeChange();
        state.mode = currentMode();
      }
      save(true); render();
      notify('已移除题库包，进度保留', 'success', { duration: 2000 });
    }
  });
}

/* ---------------------------------------------------------------
   4. 模考自定义卷型 / 预设
   --------------------------------------------------------------- */
function saveCustomExam(){
  const c = curCourse();
  const bp = [];
  customTypes(c).forEach(t => {
    const nEl = $(`[name="ce-n-${t.key}"]`), pEl = $(`[name="ce-pts-${t.key}"]`);
    const n = Number(nEl ? nEl.value : 0);
    const pts = Number(pEl ? pEl.value : 1);
    if (n > 0) bp.push({ type: t.type, kind: t.kind, n: Math.floor(n), pts: Math.max(1, Math.floor(pts)), sectionName: t.label });
  });
  const errEl = $('#customExamError');
  const err = msg => { if (errEl){ errEl.textContent = msg; errEl.hidden = false; } notify(msg, 'warn', { duration: 2600 }); };
  if (!bp.length) return err('至少设置一种题型的题量。');
  const fit = examBlueprintFit(c, bp);
  if (!fit.ok) return err('「' + (TYPE_LABEL[fit.type] || fit.type) + '」当前可抽 ' + fit.have + ' 题，少于设置的 ' + fit.need + ' 题。请减少题量、恢复方向屏蔽，或改用其他题型。');
  setCustomExamBP(c, bp);
  closeModal(true);
  render();
  notify('已保存自定义卷型', 'success', { duration: 1600 });
}
function fillCustomPreset(kind){
  const c = curCourse();
  let map = {};
  if (kind === 'real'){
    (c.exam && c.exam.blueprint || []).forEach(b => {
      const key = b.kind || b.type;
      const x = map[key] || (map[key] = { n: 0, pts: b.pts || 1 });
      x.n += b.n; x.pts = b.pts || x.pts;
    });
  }else if (kind === 'objective'){
    map = { single: { n: 20, pts: 1 }, multi: { n: 10, pts: 2 }, judge: { n: 10, pts: 1 }, fill: { n: 0, pts: 1 }, calc: { n: 0, pts: 10 }, short: { n: 0, pts: 5 }, material: { n: 0, pts: 5 }, essay: { n: 0, pts: 10 } };
  }else if (kind === 'calcshort'){
    map = { single: { n: 0, pts: 1 }, multi: { n: 0, pts: 2 }, judge: { n: 0, pts: 1 }, fill: { n: 0, pts: 1 }, calc: { n: 2, pts: 10 }, short: { n: 2, pts: 5 }, material: { n: 0, pts: 5 }, essay: { n: 0, pts: 10 } };
  }
  customTypes(c).forEach(t => {
    const v = map[t.key] || { n: 0, pts: t.pts };
    const nEl = $(`[name="ce-n-${t.key}"]`), pEl = $(`[name="ce-pts-${t.key}"]`);
    if (nEl) nEl.value = v.n;
    if (pEl) pEl.value = v.pts;
  });
  const errEl = $('#customExamError'); if (errEl) errEl.hidden = true;
}

/* ---------------------------------------------------------------
   5. 初始统计/刷新
   --------------------------------------------------------------- */
function refreshCourseExamState(c){
  if (!c) return;
  const ex = ensureExamState();
  ex.minutes = (c.exam && c.exam.minutes) || 120;
  ex.count = (c.exam && c.exam.count) || 35;
}

/* ---------------------------------------------------------------
   6. change 事件
   --------------------------------------------------------------- */
document.addEventListener('change', e => {
  const t = e.target;
  if (!t || !t.matches) return;
  if (t.matches('[data-point-toggle]')){
    pointCheckToggle(Number(t.getAttribute('data-point-index')), !!t.checked);
    return;
  }
  if (t.id === 'importFile'){
    const f = t.files && t.files[0];
    if (f) importHandleFile(f);
    try{ t.value = ''; }catch(_){}
    return;
  }
  if (t.matches('[data-import-mode]')){
    importModeChanged(t.value);
    return;
  }
  if (t.matches('#searchScope')){
    const s = ensureSearchState(); s.scope = t.value === 'all' ? 'all' : 'course'; s.page = 1; s.submitted = true; s.picked = {}; render(); return;
  }
  if (t.matches('#searchType')){
    const s = ensureSearchState(); s.type = t.value || ''; s.page = 1; s.submitted = true; render(); return;
  }
  if (t.matches('#histcourse')){
    state.history.course = t.value || ''; state.history.page = 1; render(); return;
  }
  if (t.matches('#histresult')){
    state.history.result = t.value || ''; state.history.page = 1; render(); return;
  }
  if (t.matches('[data-history-date]')){
    state.history.date = t.value || ''; state.history.page = 1; render(); return;
  }
  if (t.matches('[data-lists-sort]')){
    state.lists.sort = t.value || 'recent'; rerenderPreserveScroll(); return;
  }
  if (t.matches('[data-editor-filter]')){
    const ed = ensureEditor(state.editor.listId);
    const k = t.getAttribute('data-editor-filter');
    ed[k] = t.value || '';
    ed.page = 1;
    if (k === 'sort' && t.value === 'list') ed.sort = 'list';
    render(); return;
  }
  if (t.matches('[data-editor-pick]')){
    const ed = ensureEditor(state.editor.listId);
    const k = t.getAttribute('data-editor-pick');
    if (t.checked) ed.selected[k] = 1; else delete ed.selected[k];
    rerenderPreserveScroll(); return;
  }
  if (t.matches('[data-editor-pick-page]')){
    const ed = ensureEditor(state.editor.listId);
    const list = listById(ed.listId);
    if (list){
      const filtered = editorFilteredKeys(list);
      const start = ((ed.page || 1) - 1) * (ed.pageSize || 40);
      filtered.slice(start, start + (ed.pageSize || 40)).forEach(k => { if (t.checked) ed.selected[k] = 1; else delete ed.selected[k]; });
    }
    rerenderPreserveScroll(); return;
  }
  if (t.matches('[data-search-pick]')){ searchPickOne(t.getAttribute('data-search-pick'), t.checked); return; }
  if (t.matches('[data-search-pick-page]')){ searchPickPage(t.checked); return; }
  if (t.matches('[data-builder-pick]')){
    const b = ensureBuilder();
    const k = t.getAttribute('data-builder-pick');
    if (t.checked) b.manualPicked[k] = 1; else delete b.manualPicked[k];
    b.error = '';
    rerenderPreserveScroll(); return;
  }
  if (t.matches('[data-builder-pick-page]')){
    const b = ensureBuilder();
    const pool = builderManualPool(b);
    const pages = Math.max(1, Math.ceil(pool.length / 20));
    b.manualPage = clamp(Number(b.manualPage) || 1, 1, pages);
    const start = (b.manualPage - 1) * 20;
    pool.slice(start, start + 20).forEach(q => { if (t.checked) b.manualPicked[q.key] = 1; else delete b.manualPicked[q.key]; });
    b.error = '';
    rerenderPreserveScroll(); return;
  }
  if (t.matches('[data-builder-manual-scope]')){ const b = ensureBuilder(); b.manualScope = t.value === 'all' ? 'all' : 'course'; b.manualPage = 1; b.manualDir = ''; b.manualType = ''; render(); return; }
  if (t.matches('[data-builder-manual-type]')){ const b = ensureBuilder(); b.manualType = t.value || ''; b.manualPage = 1; rerenderKeepingFocus('#manualSearch'); return; }
  if (t.matches('[data-builder-manual-dir]')){ const b = ensureBuilder(); b.manualDir = t.value || ''; b.manualPage = 1; rerenderKeepingFocus('#manualSearch'); return; }
  if (t.matches('[data-builder-weak-sort]')){ const b = ensureBuilder(); b.weakSort = t.value || 'balanced'; b.error = ''; render(); return; }
  if (t.matches('#builderWeakLen')){ const b = ensureBuilder(); b.weakLen = clamp(Number(t.value) || 20, 1, 200); b.error = ''; render(); return; }
  if (t.matches('[data-builder-mix-weight]')){
    const id = t.getAttribute('data-builder-mix-weight');
    setMixWeight(id, Number(t.value) || 0);
    rerenderPreserveScroll(); return;
  }
  if (t.matches('[data-weak-sort]')){ state.weakDialog = state.weakDialog || { sort: 'balanced', len: 20 }; state.weakDialog.sort = t.value || 'balanced'; paintWeakDialog(); return; }
  if (t.matches('#weakLenInput')){ state.weakDialog = state.weakDialog || { sort: 'balanced', len: 20 }; state.weakDialog.len = clamp(Number(t.value) || 20, 1, 200); paintWeakDialog(); return; }
  if (t.matches('[data-merge-target]')){
    const m = state.merge; if (!m) return;
    m.targetId = t.value;
    if (m.targetId !== '__new__'){
      if (m.sourceIds && m.sourceIds[m.targetId]) delete m.sourceIds[m.targetId];
      const { nonDef } = mergeCandidates();
      const src = Object.keys(m.sourceIds || {}).filter(id => listById(id) && !listById(id).default && id !== m.targetId);
      if (!src.length){
        const other = nonDef.find(l => l.id !== m.targetId);
        if (other) m.sourceIds[other.id] = 1;
      }
    }
    paintMergeDialog(); return;
  }
  if (t.matches('[data-merge-source]')){
    mergeToggleSource(t.getAttribute('data-merge-source'));
    return;
  }
  if (t.matches('[data-set="examtemplate"]')){
    const c = curCourse();
    const arr = (S.set.examTemplates && S.set.examTemplates[c.id]) || [];
    const tpl = arr[Number(t.value)];
    if (tpl && tpl.blueprint){
      S.set.examBlueprint = S.set.examBlueprint || {};
      S.set.examBlueprint[c.id] = JSON.parse(JSON.stringify(tpl.blueprint));
      S.set.examRevealMode = S.set.examRevealMode || {};
      S.set.examRevealMode[c.id] = tpl.revealMode || 'immediate';
      save(true); render();
      notify('已加载模板「' + tpl.name + '」', 'success', { duration: 1600 });
    }
    return;
  }
  if (t.matches('[data-set="autoDelay"]')){ S.set.autoDelay = Number(t.value) || 900; save(true); return; }
  if (t.matches('input[name="gradepoint"]')){
    if (!sess || sess.mode !== 'exam') return;
    const glist = sess.list.filter(q => q.type === 'calc' || q.type === 'short');
    const q = glist[state.gradeIndex || 0]; if (!q) return;
    const sel = $$('input[name="gradepoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {}; sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const gc = $('#gradecov'); if (gc) gc.textContent = Math.round(cov * 100) + '%';
    const gs = $('#gradestars'); if (gs) gs.textContent = pointStars(cov);
    saveExamSession(); return;
  }
  if (t.matches('input[name="rememberpoint"]')){
    if (!sess || !activeQ()) return;
    const q = activeQ();
    const sel = $$('input[name="rememberpoint"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {}; sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const pc = $('#remembercov'); if (pc) pc.textContent = Math.round(cov * 100) + '%';
    const ps = $('#rememberstars'); if (ps) ps.textContent = pointStars(cov);
    return;
  }
  if (t.matches('input[name="point"]')){
    if (!sess || !activeQ()) return;
    const q = activeQ();
    const sel = $$('input[name="point"]:checked').map(el => Number(el.value)).filter(x => !isNaN(x));
    sess.pointSel = sess.pointSel || {}; sess.pointSel[q.key] = sel;
    const cov = pointCoverage(q, sel);
    const pc = $('#pointcov'); if (pc) pc.textContent = Math.round(cov * 100) + '%';
    const ps = $('#pointstars'); if (ps) ps.textContent = pointStars(cov);
    if (sess.mode === 'exam') saveExamSession(); else persistCurrentSession();
    return;
  }
  if (t.matches('input[name="shortpick"]')){
    const el = $('#shortpickcount'); if (el) el.textContent = $$('input[name="shortpick"]:checked').length;
    return;
  }
});

/* ---------------------------------------------------------------
   6.5 输入法安全（组合期间不搜索/不重绘；结束后再查）
   --------------------------------------------------------------- */
function queueSearchInput(v){
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => searchInputChanged(v), 160);
}
function queueManualSearch(){
  clearTimeout(manualDebounce);
  manualDebounce = setTimeout(() => {
    if (view !== 'builder' || !state.builder) return;
    const el = $('#manualSearch'); if (!el) return;
    const pos = el.selectionStart;
    const b = ensureBuilder();
    b.manualQuery = el.value; b.manualPage = 1; b.error = '';
    rerenderKeepingFocus('#manualSearch');
    const el2 = $('#manualSearch');
    if (el2 && pos != null){ try{ el2.setSelectionRange(pos, pos); }catch(_){} }
  }, 200);
}
function queueEditorSearch(){
  clearTimeout(editorDebounce);
  editorDebounce = setTimeout(() => {
    if (view !== 'editor' || !state.editor) return;
    const el = $('#editorSearch'); if (!el) return;
    state.editor.query = el.value; state.editor.page = 1;
    rerenderKeepingFocus('#editorSearch');
  }, 200);
}
function flushManualSearch(){
  const el = $('#manualSearch'); if (!el) return;
  const b = ensureBuilder();
  b.manualQuery = el.value; b.manualPage = 1; b.error = '';
  clearTimeout(manualDebounce);
  rerenderKeepingFocus('#manualSearch');
}
function flushEditorSearch(){
  const el = $('#editorSearch'); if (!el || view !== 'editor' || !state.editor) return;
  state.editor.query = el.value; state.editor.page = 1;
  clearTimeout(editorDebounce);
  rerenderKeepingFocus('#editorSearch');
}
document.addEventListener('compositionstart', e => {
  const t = e.target;
  imeComposing = true;
  clearTimeout(searchDebounce); clearTimeout(manualDebounce); clearTimeout(editorDebounce);
  if (t && t.id === 'manualSearch'){ state.imeTarget = 'manualSearch'; }
  else if (t && t.id === 'editorSearch'){ state.imeTarget = 'editorSearch'; }
  else if (t && t.id === 'searchInput'){ state.imeTarget = 'searchInput'; }
  else state.imeTarget = null;
}, true);
document.addEventListener('compositionend', e => {
  const t = e.target;
  imeComposing = false;
  if (!t) return;
  if (t.id === 'searchInput') queueSearchInput(t.value);
  else if (t.id === 'manualSearch') queueManualSearch();
  else if (t.id === 'editorSearch') queueEditorSearch();
}, true);

/* ---------------------------------------------------------------
   7. input 事件
   --------------------------------------------------------------- */
document.addEventListener('input', e => {
  const t = e.target;
  if (!t) return;
  if (t.id === 'builderName'){
    const b = ensureBuilder();
    b.name = t.value; b.nameTouched = true; b.error = '';
    const pn = $('#builderPreviewName'); if (pn) pn.textContent = t.value.trim() || '未命名列表';
    const err = $('#builderNameError'); if (err) err.hidden = true;
    return;
  }
  if (t.id === 'mergeName'){
    if (state.merge){ state.merge.newName = t.value; }
    const pv = document.querySelector('.merge-preview .merge-summary b');
    if (pv) pv.textContent = t.value.trim() || '未命名新列表';
    return;
  }
  if (t.id === 'importText'){
    if (state.import) state.import.text = t.value;
    return;
  }
  if (t.id === 'searchInput'){
    if (e.isComposing || imeComposing) return;
    queueSearchInput(t.value);
    return;
  }
  if (t.id === 'manualSearch'){
    if (e.isComposing || imeComposing) return;
    queueManualSearch();
    return;
  }
  if (t.id === 'editorSearch'){
    if (e.isComposing || imeComposing) return;
    queueEditorSearch();
    return;
  }
  if (t.id === 'histSearch'){
    if (state.history) state.history.query = t.value;
    return;
  }
  if (t.classList && t.classList.contains('fillin')){
    if (!sess) return;
    const q = activeQ(); if (!q) return;
    const vals = $$('.fillin').map(el => el.value);
    sess.fillDrafts = sess.fillDrafts || {};
    sess.fillDrafts[q.key] = vals;
    if (sess.mode === 'exam'){
      if (isAfterExamEditable()){ afterExamMark(q, vals); return; }
      clearTimeout(examDraftTimer);
      examDraftTimer = setTimeout(() => { if (sess && sess.mode === 'exam') saveExamSession(); }, 450);
      return;
    }
    clearTimeout(practiceDraftTimer);
    practiceDraftTimer = setTimeout(() => { if (sess && sess.mode !== 'exam') persistCurrentSession(); }, 320);
    return;
  }
  if (t.classList && t.classList.contains('essayin')){
    const wc = t.closest('.essay') && t.closest('.essay').querySelector('.wordcount b');
    if (wc) wc.textContent = essayCount(t.value);
    if (!sess) return;
    const q = activeQ(); if (!q) return;
    sess.drafts = sess.drafts || {};
    sess.drafts[q.key] = t.value;
    if (sess.mode === 'exam'){
      clearTimeout(examDraftTimer); examDraftTimer = setTimeout(() => { if (sess && sess.mode === 'exam') saveExamSession(); }, 450);
    }else{
      clearTimeout(practiceDraftTimer); practiceDraftTimer = setTimeout(() => { if (sess && sess.mode !== 'exam') persistCurrentSession(); }, 320);
    }
    return;
  }
});

/* ---------------------------------------------------------------
   8. 键盘
   --------------------------------------------------------------- */
document.addEventListener('keydown', e => {
  const tag = e.target && e.target.tagName;
  const modalOpen = document.body.classList.contains('modal-open');
  if (imeComposing || e.isComposing || e.keyCode === 229) return;

  if (e.key === 'Escape'){
    if (modalOpen){ closeModal(); e.preventDefault(); return; }
    if (state.homeMenuOpen){ state.homeMenuOpen = false; render(); e.preventDefault(); return; }
    if (view === 'run'){ runBack(); e.preventDefault(); return; }
    return;
  }
  if (modalOpen){
    if (e.key === 'Enter'){
      if (e.target && e.target.id === 'renameInput'){ e.preventDefault(); saveRename(); return; }
      if (e.target && e.target.id === 'tplName'){ e.preventDefault(); saveTemplateNow(); return; }
      if (e.target && e.target.id === 'mergeName'){ e.preventDefault(); mergeConfirm(); return; }
      if (e.target && e.target.matches && e.target.matches('.confirm-modal') === false && document.querySelector('.confirm-modal') && !/TEXTAREA|SELECT/.test(tag || '')){
        const ok = $('.confirm-modal [data-act="confirm-ok"]'); if (ok){ e.preventDefault(); ok.click(); }
      }
    }
    return;
  }
  if (/INPUT|TEXTAREA|SELECT/.test(tag || '') && !(e.target && e.target.classList && e.target.classList.contains('fillin'))){
    if (e.key === 'Enter'){
      if (e.target && e.target.id === 'searchInput'){ e.preventDefault(); queueSearchInput(e.target.value); searchGo(); return; }
      if (e.target && e.target.id === 'manualSearch'){ e.preventDefault(); flushManualSearch(); return; }
      if (e.target && e.target.id === 'editorSearch'){ e.preventDefault(); flushEditorSearch(); return; }
      if (e.target && e.target.id === 'histSearch'){ e.preventDefault(); historySearch(); return; }
    }
    return;
  }
  if (e.target && e.target.classList && e.target.classList.contains('fillin')){
    if (e.key === 'Enter'){ e.preventDefault(); const b = $('[data-act="submitfill"]'); if (b) b.click(); }
    return;
  }
  if (view !== 'run' || !sess) return;
  const q = activeQ();
  if (!q) return;
  const k = String(e.key || '').toUpperCase();

  if (sess.mode === 'remember'){
    if (k === 'ENTER' || k === ' '){
      e.preventDefault();
      if (!state.reveal && sess.answers[q.key] == null){ state.reveal = true; persistCurrentSession(); paintRun(); }
      else nextQ(1);
      return;
    }
    if (k === 'ARROWRIGHT'){ nextQ(1); return; }
    if (k === 'ARROWLEFT'){ nextQ(-1); return; }
    if (k === 'F'){ toggleFavCurrent(); return; }
    if (k === 'S'){ openSheet(); return; }
    return;
  }
  if (sess.mode === 'overview'){
    if (k === 'ENTER' || k === ' ' || k === 'ARROWRIGHT'){ e.preventDefault(); nextQ(1); return; }
    if (k === 'ARROWLEFT'){ nextQ(-1); return; }
    if (k === 'F'){ toggleFavCurrent(); return; }
    if (k === 'S'){ openSheet(); return; }
    return;
  }
  if (sess.phase === 'grading') return;

  if (q.type === 'judge' && (k === '1' || k === '2' || k === 'T' || k === 'F' || k === 'A' || k === 'B')){
    if (sess.answers[q.key] != null && !isAfterExamEditable()) return;
    onJudgeClick((k === '1' || k === 'T' || k === 'A') ? 'T' : 'F');
    return;
  }
  if ((q.type === 'single' || q.type === 'multi') && (/^[1-5]$/.test(k) || /^[A-E]$/.test(k))){
    const pos = /^[1-5]$/.test(k) ? Number(k) - 1 : LET.indexOf(k);
    const orig = opt && opt.order ? opt.order[pos] : null;
    if (orig == null || pos >= q.options.length) return;
    onOptionClick(LET[orig]);
    return;
  }
  if (k === 'ENTER' || k === ' '){
    e.preventDefault();
    if (sess.answers[q.key] == null && q.type === 'multi'){
      const sel = (sess.picked && sess.picked[q.key]) || [];
      if (sel.length) doAnswer(sel.slice()); else notify('请先勾选至少一个选项', 'info');
    }else if (sess.answers[q.key] == null && q.type === 'fill'){
      const b = $('[data-act="submitfill"]'); if (b) b.click();
    }else if (sess.answers[q.key] == null && (q.type === 'calc' || q.type === 'short')){
      const st = subjectiveState(q);
      if (!st.submitted){ const b = $('[data-act="submit-essay"]'); if (b) b.click(); }
      else { const b = $('[data-act="selfpoints"]'); if (b) b.click(); }
    }else nextQ(1);
    return;
  }
  if (k === 'ARROWRIGHT'){ nextQ(1); return; }
  if (k === 'ARROWLEFT'){ if (sess.mode !== 'quick') nextQ(-1); return; }
  if (k === 'F'){ toggleFavCurrent(); return; }
  if (k === 'S'){ if (sess.mode !== 'quick') openSheet(); return; }
});

/* 填空题符号条 */
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t && t.classList && t.classList.contains('fillin') && t.classList.contains('num')){ showMathBar(t); return; }
  if (t && t.closest && t.closest('.mathbar')) return;
  if (t && t.matches && t.matches('input,textarea,select')) hideMathBar();
});
document.addEventListener('pointerdown', e => {
  const b = e.target && e.target.closest && e.target.closest('[data-math]');
  if (b) e.preventDefault();
});

/* ---------------------------------------------------------------
   9. 拖拽：课程排序 + 导入存档文件
   --------------------------------------------------------------- */
let dragCourseId = null;
document.addEventListener('dragstart', e => {
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (!row || !$('#courseOrderList')) return;
  dragCourseId = row.getAttribute('data-order-drag');
  row.classList.add('dragging');
  try{ e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragCourseId); }catch(_){}
});
document.addEventListener('dragover', e => {
  const dz = e.target.closest && e.target.closest('[data-import-dropzone]');
  if (dz){ e.preventDefault(); dz.classList.add('dragover'); return; }
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (!row || !dragCourseId) return;
  e.preventDefault();
  try{ e.dataTransfer.dropEffect = 'move'; }catch(_){}
  $$('#courseOrderList .order-row').forEach(x => x.classList.toggle('drag-over', x === row && x.getAttribute('data-order-drag') !== dragCourseId));
});
document.addEventListener('dragleave', e => {
  const dz = e.target.closest && e.target.closest('[data-import-dropzone]');
  if (dz) dz.classList.remove('dragover');
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (row) row.classList.remove('drag-over');
});
document.addEventListener('drop', e => {
  const dz = e.target.closest && e.target.closest('[data-import-dropzone]');
  if (dz){
    e.preventDefault(); dz.classList.remove('dragover');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) importHandleFile(f);
    return;
  }
  const row = e.target.closest && e.target.closest('[data-order-drag]');
  if (!row || !dragCourseId) return;
  e.preventDefault();
  const toId = row.getAttribute('data-order-drag');
  const from = COURSES.findIndex(c => c.id === dragCourseId), to = COURSES.findIndex(c => c.id === toId);
  dragCourseId = null;
  $$('#courseOrderList .order-row').forEach(x => x.classList.remove('drag-over', 'dragging'));
  if (from < 0 || to < 0 || from === to) return;
  const x = COURSES.splice(from, 1)[0]; COURSES.splice(to, 0, x);
  S.set.courseOrder = COURSES.map(c => c.id);
  save(true); render(); refreshOrderList();
});
document.addEventListener('dragend', () => {
  dragCourseId = null;
  $$('#courseOrderList .order-row').forEach(x => x.classList.remove('drag-over', 'dragging'));
});

/* ---------------------------------------------------------------
   10. 主题 / 自动保存 / 启动
   --------------------------------------------------------------- */
if (window.matchMedia){
  try{ window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S && S.set && S.set.theme === 'auto'){ applyTheme(); if (view === 'me') render(); } }); }catch(e){}
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden){ captureDraft(); if (sess && sess.mode === 'exam') saveExamSession(); else if (sess && view === 'run') persistCurrentSession(); save(true); }
});
window.addEventListener('pagehide', () => { if (sess && sess.mode === 'exam') saveExamSession(); else if (sess && view === 'run') persistCurrentSession(); save(true); });
window.addEventListener('beforeunload', () => { if (sess && sess.mode === 'exam') saveExamSession(); else if (sess && view === 'run') persistCurrentSession(); save(true); });

/* 滚动/尺寸只更新横滑渐隐状态，不重绘、不触碰课程概览状态 */
let overviewResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(overviewResizeTimer);
  overviewResizeTimer = setTimeout(() => { if (view === 'practice' && typeof updateHomeRowFades === 'function') updateHomeRowFades(); }, 80);
});
document.addEventListener('scroll', e => {
  const row = e.target && e.target.classList && (e.target.classList.contains('home-scope-row') || e.target.classList.contains('home-recent-row')) ? e.target : null;
  if (row && typeof updateHomeRowFades === 'function') updateHomeRowFades();
}, true);

/* ---- 启动（先加载 IndexedDB 课程包，再构建课程目录与读存档） ---- */
(async function initApp(){
  try{ await initPackStore(); }catch(e){ console.warn('课程包存储初始化失败', e); }
  buildCatalog();
  loadStore();
  buildCatalog();
  applyCourseOrder();
  if (ensureDefaultLists()) save(true);
  ensureExamState();
  state.mode = currentMode();
  state.focus = false;
  state.focusFor = null;
  state.overviewOpen = false;
  state.homeMenuOpen = false;
  view = 'practice';
  // 核心版未预装启明杯等官方课；若本机有仅存进度/核心版缺课的课程，给出明确提示（不自动安装）
  if (DATA && DATA.edition === 'core' && COURSES.length && typeof ghostCourses === 'function'){
    const gs = ghostCourses();
    if (gs.length){
      state.flash = {
        msg: '当前是核心版：有 ' + gs.length + ' 门课程仅有存档进度（核心版仅预装最近 3 门官方，或课程已卸载）。进度未丢失；可在「更多课程」安装/恢复，或下载全量 App。',
        type: 'warn'
      };
    }
  }
  applyTheme();
  render();
  if (typeof maybeShowLegacyGuide === 'function') setTimeout(() => maybeShowLegacyGuide(), 120);
})();
