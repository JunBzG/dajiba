/* 动态选项池 / 完整要点 / 静态回退 / 旧版隔离 专项测试（V2.8 草案） */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const URL_FULL = pathToFileURL(join(ROOT, 'dist/期末大绩霸V2.7.1.html')).href;
const PACK = readFileSync(join(ROOT, 'packs/community/xigai-obj.qmb-bank.json'), 'utf8');
let passed = 0, failed = 0;
const failures = [];
function check(cond, msg, detail){
  if (cond){ passed++; console.log('  ✓ ' + msg); return true; }
  failed++; failures.push(msg); console.log('  ✗ ' + msg + (detail === undefined ? '' : ' — ' + JSON.stringify(detail))); return false;
}
function eq(a, b, msg){ return check(JSON.stringify(a) === JSON.stringify(b), msg, { actual: a, expected: b }); }

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));
try {
  await page.goto(URL_FULL, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof COURSES !== 'undefined' && document.querySelector('#app') && document.querySelector('#app').children.length > 0, null, { timeout: 20000 });
  await page.evaluate((text) => { importBankPackage(JSON.parse(text)); try { closeModal(true); } catch (e) {} }, PACK);
  await page.waitForTimeout(600);
  const base = await page.evaluate(() => {
    const c = COURSE_MAP['xigai-obj'];
    const dyn = c.qs.filter(q => q.optionPool);
    const staticVars = c.qs.filter(q => (q.tags || []).includes('变式'));
    const dynFill = c.qs.filter(q => q.blankPool);
    return { n: c.qs.length, props: Object.keys(c.propositions || {}).length, dyn: dyn.length, dynFill: dynFill.length, staticVars: staticVars.length, single: dyn.find(q => q.type === 'single').id, multi: dyn.find(q => q.type === 'multi' && q.points.length >= 4).id, fill: 'xgo-016', ordinary: 'xgo-001' };
  });
  console.log('## 动态题库结构');
  eq(base.n, 633, '题库共 633 题（468 静态子集 + 165 源主观题动态命题）');
  eq(base.props, 217, '课程级 propositions 217 张');
  eq(base.dyn, 217, '命题卡动态题 217 题（52 现有 + 165 源主观题）');
  eq(base.dynFill, 39, '动态填空题 39 题');
  eq(base.dyn + base.dynFill, 256, '动态题共 256 题');
  eq(base.staticVars, 234, '静态变式 234 题');

  const draw = await page.evaluate(({ singleId, multiId }) => {
    const bad = [];
    for (const id of [multiId, singleId]) {
      const qv = dynamicView(BY_KEY['xigai-obj/' + id]);
      for (let i = 0; i < 40; i++) {
        const inst = makeDynamicInstance(qv);
        const ans = inst.answer.length;
        const total = inst.options.length;
        const minCorrect = qv.type === 'multi' ? 1 : 1;
        if (total < 5 || total > 10 || ans < minCorrect || ans > 4 || new Set(inst.options).size !== total || inst.optionMeta.length !== total || inst.points.length !== qv.points.length) bad.push({ id, i, total, ans });
      }
    }
    const qv = dynamicView(BY_KEY['xigai-obj/' + multiId]);
    assert: {
      // 旧版回退：每题必须有合法的静态 options/answer 或 stem/blanks
    }
    const missingFallback = [];
    for (const q of Object.values(BY_KEY)) {
      if (!q.optionPool && !q.blankPool) continue;
      const fallback = q.type === 'fill' ? (q.stem && Array.isArray(q.blanks) && q.blanks.length) : (Array.isArray(q.options) && q.options.length >= 4 && q.options.length <= 10 && Array.isArray(q.answer) && q.answer.length >= 1);
      if (!fallback) missingFallback.push(q.id);
    }
    const packNow = typeof courseToPack === 'function' ? courseToPack(COURSE_MAP['xigai-obj']) : null;
    return { bad, missingFallback, packProps: !!(packNow && packNow.course && packNow.course.propositions), multiPoints: qv.points.length };
  }, { singleId: base.single, multiId: base.multi });
  console.log('## 动态抽取与回退');
  eq(draw.bad, [], '动态实例满足 5–10 选项、≥1 正确、无重复、元信息/要点齐全');
  eq(draw.missingFallback, [], '所有动态题都有合法静态回退');
  check(draw.packProps, '课程包导出保留 course.propositions');
  check(draw.multiPoints >= 4, '动态题保留完整要点列表');

  const runtime = await page.evaluate(({ multiId }) => {
    S.course = 'xigai-obj'; S.onlyUnseen = false; buildCatalog();
    const base = BY_KEY['xigai-obj/' + multiId];
    createListFromKeys([base.key], '动态专项验证', { switchTo: true, mode: 'seq' });
    save(true); state.mode = 'seq'; startNewRound('seq');
    const q1 = activeQ(), q2 = activeQ();
    const inst = q1._instance;
    const before = { h: (S.history || []).length, hd: (S.historyDynamic || []).length };
    doAnswer(q1.answer.slice());
    const after = { h: (S.history || []).length, hd: (S.historyDynamic || []).length };
    const entry = (S.historyDynamic || []).slice(-1)[0];
    const box = historyBox(q1) || '';
    const analysis = optionAnalysisHtml(q1, opt) || '';
    const full = fullPointsHtml(q1) || '';
    return {
      stable: q1._instance === q2._instance,
      instCount: Object.keys(sess.instances || {}).length,
      before, after,
      hasInstance: !!(entry && entry.instance),
      allHistoryHas: allHistory().some(e => e && e.id === q1.key),
      box, analysis, full,
      answered: sess.answers[q1.key] != null
    };
  }, { multiId: base.multi });
  console.log('## 实例快照与解析');
  check(runtime.stable, '同一次作答内实例保持稳定');
  eq(runtime.after.h, 0, '旧版 history 不写入动态实例');
  eq(runtime.after.hd, 1, '动态历史写入 historyDynamic');
  check(runtime.hasInstance, '历史条目保存本次实例快照');
  check(runtime.allHistoryHas, 'allHistory 合并静态与动态历史');
  check(runtime.box.includes('本题作答记录'), '历史回放可显示');
  check(runtime.analysis.includes('本题选项解析') && runtime.analysis.includes('本题选项解析'.slice(0, 0) + '本题选项解析'), '逐项解析渲染');
  check(runtime.full.includes('本命题完整要点'), '完整要点渲染');

  const exam = await page.evaluate(({ multiId }) => {
    const base = BY_KEY['xigai-obj/' + multiId];
    const inst = makeDynamicInstance(dynamicView(base));
    const s = { mode: 'exam', course: 'xigai-obj', list: [base], answers: { [base.key]: inst.answer.slice() }, pts: { [base.key]: 2 }, secOf: {}, sections: [{ key: 'all', name: '全卷', cap: null }], blueprint: [], examCfg: null, correct: {}, picked: {}, disp: {}, pending: [], instances: { [base.key]: inst }, t0all: Date.now() - 1000, revealMode: 'immediate' };
    const before = { e: (S.exam || []).length, ed: (S.examDynamic || []).length };
    finalizeExam(s);
    const rep = allExamReports()[0];
    const row = rep && rep.rows && rep.rows[0];
    return { before, e: (S.exam || []).length, ed: (S.examDynamic || []).length, dyn: !!(rep && rep.dynamic), rowInst: !!(row && row.instance), rowAns: row && row.dAns, text: (document.querySelector('#app')?.innerText || '') };
  }, { multiId: base.multi });
  console.log('## 模考实例');
  eq(exam.e, 0, '动态模考报告不写入旧版 exam');
  eq(exam.ed, 1, '动态模考报告写入 examDynamic');
  check(exam.dyn, '报告标记 dynamic');
  check(exam.rowInst, '报告行保存实例快照');
  check(!!exam.rowAns, '报告包含当次答案');
  check(exam.text.includes('模拟考'), '模考报告可渲染');
  const flash = await page.evaluate(async ({ cardId, fillId, ordinaryId }) => {
    closeModal(true);
    S.onlyUnseen = false; S.set.autoNext = true;
    const card = BY_KEY['xigai-obj/' + cardId];
    const fill = BY_KEY['xigai-obj/' + fillId];
    const ordinary = BY_KEY['xigai-obj/' + ordinaryId];
    const out = {};
    // 设置行只出现在含命题卡的范围
    createListFromKeys([card.key], '闪光卡设置', { switchTo: true, mode: 'seq' });
    save(true); state.mode = 'seq'; go('practice'); render();
    out.rowCard = !!document.querySelector('[data-act="home-toggle-autocard"]');
    out.autoDefault = getModeOpts('seq').autoCard;
    createListFromKeys([card.key, fill.key, ordinary.key], '混合设置', { switchTo: true, mode: 'seq' });
    save(true); go('practice'); render();
    out.rowMixed = !!document.querySelector('[data-act="home-toggle-autocard"]');
    createListFromKeys([fill.key], '填空设置', { switchTo: true, mode: 'seq' });
    save(true); go('practice'); render();
    out.rowFill = !!document.querySelector('[data-act="home-toggle-autocard"]');
    createListFromKeys([ordinary.key], '普通设置', { switchTo: true, mode: 'seq' });
    save(true); go('practice'); render();
    out.rowOrdinary = !!document.querySelector('[data-act="home-toggle-autocard"]');
    // 开关关闭后不自动弹卡，再打开恢复
    createListFromKeys([card.key], '关闭自动卡', { switchTo: true, mode: 'seq' });
    save(true); state.mode = 'seq'; homeToggleAutoCard(); out.autoOffSetting = getModeOpts('seq').autoCard;
    startNewRound('seq'); doAnswer([]); out.autoOffModal = !!document.querySelector('#modalRoot .flashcard-modal'); closeModal(true);
    homeToggleAutoCard(); out.autoOnSetting = getModeOpts('seq').autoCard;

    // 答错也弹卡；只显示全部正确要点；why 折叠
    createListFromKeys([card.key], '自动闪记卡', { switchTo: true, mode: 'seq' });
    save(true); state.mode = 'seq'; startNewRound('seq');
    doAnswer([]);
    out.autoModal = !!document.querySelector('#modalRoot .flashcard-modal');
    out.autoPoints = document.querySelectorAll('#modalRoot .flashcard-point').length;
    out.autoExpected = propositionForQ(card).points.length;
    const wrong = (card.optionPool.wrong[0] || card.optionPool.confusing[0] || {}).text || '';
    out.autoHasWrong = !!wrong && (document.querySelector('#modalRoot')?.innerText || '').includes(wrong);
    out.autoWhy = document.querySelectorAll('#modalRoot .flashcard-why').length;
    out.autoWhyOpen = Array.from(document.querySelectorAll('#modalRoot .flashcard-why')).some(d => d.open);
    closeModal(true);
    out.reopenBtn = !!document.querySelector('[data-act="show-card"]');

    // 自动下一题在闪记卡关闭前暂停，关闭后继续
    createListFromKeys([card.key, ordinary.key], '自动下一题', { switchTo: true, mode: 'seq' });
    save(true); state.mode = 'seq'; startNewRound('seq'); S.set.autoNext = true;
    const q1 = activeQ(); doAnswer(q1.answer.slice());
    out.nextBefore = sess.i; out.nextModal = !!document.querySelector('#modalRoot .flashcard-modal');
    closeModal(); await new Promise(r => setTimeout(r, 350));
    out.nextAfter = sess && sess.i;

    // 闪记：先遮住，揭示后全部正确要点；没有干扰选项
    createListFromKeys([card.key], '闪记卡页', { switchTo: true, mode: 'remember' });
    save(true); state.mode = 'remember'; startNewRound('remember');
    out.remFront = !!document.querySelector('.flashcard-front');
    out.remBefore = document.querySelectorAll('.flashcard-point').length;
    state.reveal = true; paintRun();
    out.remAfter = document.querySelectorAll('.flashcard-point').length;
    out.remExpected = propositionForQ(card).points.length;
    out.remOptions = document.querySelectorAll('.qcard .opt-row, .qcard .options').length;

    // 速览：直接全部正确要点
    createListFromKeys([card.key], '速览卡页', { switchTo: true, mode: 'overview' });
    save(true); state.mode = 'overview'; startNewRound('overview');
    out.ovPoints = document.querySelectorAll('.flashcard-point').length;

    // 动态填空：普通抽 1–2 空；闪记/速览全部空；速览完整句
    createListFromKeys([fill.key], '填空普通', { switchTo: true, mode: 'seq' });
    save(true); state.mode = 'seq'; startNewRound('seq');
    let fq = activeQ();
    out.fillSeq = (fq.stem.match(/\{\{\d+\}\}/g) || []).length;
    out.fillPool = fq.blankPool.length; out.fillSentence = !!fq.sentence;
    createListFromKeys([fill.key], '填空闪记', { switchTo: true, mode: 'remember' });
    save(true); state.mode = 'remember'; startNewRound('remember');
    fq = activeQ(); out.fillRem = fq.blanks.length; out.fillRemAll = fq.blankPool.length;
    createListFromKeys([fill.key], '填空速览', { switchTo: true, mode: 'overview' });
    save(true); state.mode = 'overview'; startNewRound('overview');
    fq = activeQ(); out.fillOv = fq.blanks.length; out.fillOvAll = fq.blankPool.length; out.fillFull = !!document.querySelector('.fillsentence');

    // 混合列表按题型判断：只有命题卡题触发
    const oldSess = sess;
    sess = { mode: 'seq', opt: { autoCard: true }, list: [card, fill, ordinary], answers: {} };
    out.seqCard = shouldAutoCard(card); out.seqFill = shouldAutoCard(fill); out.seqOrdinary = shouldAutoCard(ordinary);
    // 考试设置行：即刻显示时可见，交卷后统一时隐藏
    createListFromKeys([card.key], '考试设置', { switchTo: true, mode: 'seq' });
    save(true); S.set.examRevealMode['xigai-obj'] = 'immediate'; go('exam'); render();
    out.examRow = !!document.querySelector('[data-act="exam-toggle-autocard"]');
    S.set.examRevealMode['xigai-obj'] = 'after'; render();
    out.examRowAfter = !!document.querySelector('[data-act="exam-toggle-autocard"]');
    S.set.examRevealMode['xigai-obj'] = 'immediate'; render();
    sess = oldSess;
    // 考试：仅即刻显示答案时弹卡；普通题/填空不弹
    const oldSess2 = sess;
    sess = { mode: 'exam', revealMode: 'immediate', phase: null, list: [card], answers: {} };
    out.examImmediate = shouldAutoCard(card);
    sess.revealMode = 'after'; out.examAfter = shouldAutoCard(card);
    sess.revealMode = 'immediate'; out.examModal = maybeAutoCard(card);
    out.examModalOpen = !!document.querySelector('#modalRoot .flashcard-modal');
    closeModal(true);
    out.examOrdinary = shouldAutoCard(ordinary); out.examFill = shouldAutoCard(fill);
    sess = oldSess2; closeModal(true);
    return out;
  }, { cardId: base.multi, fillId: base.fill, ordinaryId: base.ordinary });
  console.log('## 闪记卡、混合列表与动态填空');
  check(flash.rowCard, '含命题卡范围显示“答题后展示闪记卡”设置');
  check(!flash.rowFill, '纯动态填空范围不显示该设置');
  check(!flash.rowOrdinary, '纯普通题范围不显示该设置');
  check(flash.rowMixed, '混合范围含命题卡时显示该设置');
  eq(flash.autoDefault, true, '自动闪记卡按模式默认开启');
  eq(flash.autoOffSetting, false, '关闭开关后设置变为关闭');
  check(!flash.autoOffModal, '关闭开关后不自动弹闪记卡');
  eq(flash.autoOnSetting, true, '再次打开恢复默认开启状态');
  check(flash.autoModal, '答错后仍自动弹出闪记卡');
  eq(flash.autoPoints, flash.autoExpected, '闪记卡展示全部正确要点');
  check(!flash.autoHasWrong, '闪记卡不展示 wrong/confusing 干扰项');
  check(flash.autoWhy > 0 && !flash.autoWhyOpen, 'why 以折叠形式展示');
  check(flash.reopenBtn, '解析区保留“看闪记卡”入口');
  eq(flash.nextBefore, 0, '闪记卡未关闭前暂停自动下一题');
  check(flash.nextModal, '自动下一题场景也弹出闪记卡');
  eq(flash.nextAfter, 1, '关闭闪记卡后自动下一题恢复');
  check(flash.remFront, '闪记模式先显示命题卡正面');
  eq(flash.remBefore, 0, '闪记揭示前不显示要点');
  eq(flash.remAfter, flash.remExpected, '闪记揭示后显示全部正确要点');
  eq(flash.remOptions, 0, '闪记命题卡题不显示选项');
  eq(flash.ovPoints, flash.remExpected, '速览直接显示全部正确要点');
  check(flash.fillSeq >= 1 && flash.fillSeq <= 2 && flash.fillPool >= 2, '普通模式动态填空抽 1–2 空');
  check(flash.fillSentence, '动态填空保留完整句子');
  eq(flash.fillRem, flash.fillRemAll, '闪记动态填空全部挖空');
  eq(flash.fillOv, flash.fillOvAll, '速览动态填空显示全部空');
  check(flash.fillFull, '速览显示完整句子');
  check(flash.examImmediate, '即刻显示答案的考试会触发闪记卡');
  check(!flash.examAfter, '交卷后统一显示的考试不触发闪记卡');
  check(flash.examModal && flash.examModalOpen, '考试即刻模式可弹出闪记卡');
  check(flash.seqCard && !flash.seqFill && !flash.seqOrdinary, '混合列表只让命题卡题触发自动卡');
  check(flash.examRow && !flash.examRowAfter, '考试设置行只在即刻显示答案时出现');
  check(!flash.examOrdinary && !flash.examFill, '普通题与填空不触发闪记卡');
  eq(pageErrors, [], '运行无 pageerror');


  console.log('\n====================');
  console.log(`动态选项池/闪记卡专项: ${passed} 通过 / ${failed} 失败`);
  if (failed){ console.log('失败项：\n' + failures.map(x => '  - ' + x).join('\n')); process.exitCode = 1; }
} catch (e) {
  console.error('动态测试异常：', e && e.stack || e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
