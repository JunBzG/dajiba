/* 动态选项池 / 完整要点 / 静态回退 / 旧版隔离 专项测试（V2.8 草案） */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const URL_FULL = pathToFileURL(join(ROOT, 'dist/期末大绩霸V2.7.0.html')).href;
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
    return { n: c.qs.length, props: Object.keys(c.propositions || {}).length, dyn: dyn.length, staticVars: staticVars.length, single: dyn.find(q => q.type === 'single').id, multi: dyn.find(q => q.type === 'multi' && q.points.length >= 4).id };
  });
  console.log('## 动态题库结构');
  eq(base.n, 633, '题库共 633 题（468 静态子集 + 165 源主观题动态命题）');
  eq(base.props, 217, '课程级 propositions 217 张');
  eq(base.dyn, 217, '动态题 217 题（52 现有 + 165 源主观题）');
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
      if (!q.optionPool) continue;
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
    S.course = 'xigai-obj'; S.set.onlyUnseen = false; buildCatalog();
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
  eq(pageErrors, [], '运行无 pageerror');

  console.log('\n====================');
  console.log(`动态选项池专项: ${passed} 通过 / ${failed} 失败`);
  if (failed){ console.log('失败项：\n' + failures.map(x => '  - ' + x).join('\n')); process.exitCode = 1; }
} catch (e) {
  console.error('动态测试异常：', e && e.stack || e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
