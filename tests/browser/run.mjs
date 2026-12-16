import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const HTML = fileURLToPath(new URL('../../dist/期末大绩霸V1.3.1.html', import.meta.url));
const HTML_V10 = fileURLToPath(new URL('../fixtures/legacy/v1.0.html', import.meta.url));
const SAMPLE_BANK = fileURLToPath(new URL('../../examples/示例题库.json', import.meta.url));
const RUN = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = fileURLToPath(new URL(`../artifacts/${RUN}/`, import.meta.url));
mkdirSync(OUT, { recursive: true });

const html = readFileSync(HTML, 'utf8');
const data = JSON.parse(html.match(/<script id="DATA" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const QMB_IDS = data.courses.find(c => c.id === 'qmb').questions.map(q => q.key);
const QMB_PRACTICE_IDS = data.courses.find(c => c.id === 'qmb').questions.filter(q => q.dir !== 'dq').map(q => q.key);
const AI_COURSE = data.courses.find(c => c.id === 'ai-cs-a');
const AI_IDS = AI_COURSE.questions.map(q => q.key);
const AI_TOTAL = AI_COURSE.questions.length;
const AI_EXAMPLE_ONLY = AI_COURSE.questions.filter(q => q.exampleOnly).length;
const AI_DAILY = AI_COURSE.questions.filter(q => !q.exampleOnly && q.dir !== 'c12').length;
const AI_DAILY_WITH_OFFICE = AI_COURSE.questions.filter(q => !q.exampleOnly).length;
const AI_SEQ_OBJ = AI_COURSE.questions.filter(q => !q.exampleOnly && q.dir !== 'c12' && !['calc','short'].includes(q.type)).length;
const AI_SEQ_SUBJ = AI_DAILY - AI_SEQ_OBJ;
const C2_DAILY = AI_COURSE.questions.filter(q => !q.exampleOnly && q.dir === 'c2').length;
const TOTAL_Q = data.courses.reduce((n, c) => n + c.questions.length, 0);

const results = [];
let current = null;

function check(cond, msg) {
  if (!cond) throw new Error(msg);
  console.log('  ✓ ' + msg);
}

function baseStore(over = {}) {
  return {
    v: 2, app: 'V1.1.2', bank: '多学科',
    created: Date.now(), updated: Date.now(), course: 'qmb',
    q: {}, wrong: {}, fav: {}, pos: {}, exam: [], daily: {}, st: {},
    set: {
      theme: 'light', shuffleOpts: false, autoNext: false, autoDelay: 0,
      sound: false, bigFont: false, welcomed: true, mixWeights: {}
    },
    ...over
  };
}

function rec(offset = 0) {
  return { a: 1, r: 1, w: 0, s: 1, t: Date.now() - offset, last: 'ok' };
}

function qMap(ids, n, offset = 0) {
  const q = {};
  ids.slice(0, n).forEach((key, i) => { q[key] = rec(offset + i); });
  return q;
}

async function open({ seed, backup, viewport = { width: 1440, height: 900 }, mobile = false } = {}) {
  const context = await browser.newContext({ viewport, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  if (seed || backup) {
    await context.addInitScript(({ seed, backup }) => {
      // 只在首次导航时注入；后续 V1.0/V1.1.2 来回切换不能被重置
      if (seed && !localStorage.getItem('qmb_bank_v2')) {
        localStorage.setItem('qmb_bank_v2', JSON.stringify(seed));
      }
      if (backup && !localStorage.getItem('qmb_backup_v1')) {
        localStorage.setItem('qmb_backup_v1', JSON.stringify(backup));
      }
    }, { seed, backup });
  }
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', r => {
    const f = r.failure();
    if (f && f.errorText !== 'net::ERR_ABORTED') errors.push('requestfailed: ' + r.url() + ' ' + f.errorText);
  });
  return { context, page, errors };
}

async function goto(page, url, wait = 350) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(wait);
}

async function shot(page, name, fullPage = false) {
  const p = join(OUT, name + '.png');
  await page.screenshot({ path: p, fullPage });
  return p;
}

async function goMy(page) {
  await page.locator('button').filter({ hasText: '我的' }).last().click();
  await page.waitForTimeout(300);
}

async function clickSelf(page){
  const selfBtn = page.locator('[data-self="1"]');
  if (await selfBtn.count()) await selfBtn.click();
  else await page.locator('[data-act="selfpoints"]').click();
}

async function test(name, fn) {
  console.log('\n## ' + name);
  current = { name, ok: false, shots: [], errors: [] };
  try {
    await fn();
    current.ok = true;
    console.log('  PASS');
  } catch (e) {
    current.error = e.message;
    console.log('  FAIL: ' + e.message);
    if (current.page) {
      try { await shot(current.page, 'FAIL-' + name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')); } catch {}
    }
  } finally {
    if (current.context) await current.context.close().catch(() => {});
    results.push(current);
  }
}

function store(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('qmb_bank_v2') || '{}'));
}

const browser = await launchBrowser();

/* 1. 首次打开 + 欢迎页 + 开始 */
await test('欢迎页与首页', async () => {
  const { context, page, errors } = await open();
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  check((await page.title()).includes('V1.3.1'), '标题是 V1.3.1');
  const body = await page.locator('body').innerText();
  check(body.includes('三分钟上手'), '欢迎页出现');
  check(body.includes(String(TOTAL_Q) + ' 题'), '欢迎页总题量');
  check(body.includes('居白多') && body.includes('人工智能 A 参考资料'), '欢迎页有居白多鸣谢');
  check(body.includes('闪记') && body.includes('速览'), '欢迎页模式文案已更新');
  current.shots.push(await shot(page, '01-welcome-desktop'));
  await page.getByText('开始刷题', { exact: true }).click();
  await page.waitForTimeout(300);
  const home = await page.locator('body').innerText();
  check(home.includes('刷题模式') && home.includes('每日一练'), '进入首页');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(300);
  check(!(await page.locator('body').innerText()).includes('三分钟上手'), '开始后刷新不再显示欢迎页');
  check((await page.locator('body').innerText()).includes('刷题模式'), '刷新后回到首页');
  current.shots.push(await shot(page, '02-home-desktop'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 2. 课程切换 */
await test('切换课程', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(300);
  const body = await page.locator('body').innerText();
  check(body.includes('人工智能与计算科学A'), '课程名切换');
  check(body.includes(String(AI_TOTAL)), 'AI 课总题量');
  current.shots.push(await shot(page, '03-home-ai'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 3. 顺序刷题：单选作答 */
await test('顺序刷题-单选作答', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="qmb"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="seq"]').click();
  await page.waitForTimeout(250);
  const start = page.locator('[data-start="seq"]');
  check(await start.count() === 1, '顺序模式开始按钮存在');
  await start.click();
  await page.waitForTimeout(350);
  const qtext = await page.locator('body').innerText();
  check(/1 \/ 20/.test(qtext), '题号 1/20');
  check(qtext.includes('单选'), '当前是单选');
  check(await page.locator('[data-opt]').count() >= 2, '选项存在');
  current.shots.push(await shot(page, '04-question-single'));
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(350);
  const answered = await page.locator('body').innerText();
  check(answered.includes('解析') || answered.includes('正确答案'), '作答后出现解析');
  check(Object.keys((await store(page)).q || {}).length === 1, '存档记录 1 条');
  current.shots.push(await shot(page, '05-question-answered'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 3a. 顺序刷题：客观题为主 + 主观题均匀穿插 + 旧进度迁移 */
await test('顺序刷题以客观题为主并穿插主观题', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="seq"]').click();
  await page.waitForTimeout(250);
  const picker = await page.locator('body').innerText();
  check(picker.includes('客观题（选择/判断/填空）为主'), '顺序选择页说明客观题为主');
  await page.locator('[data-start="seq"]').click();
  await page.waitForTimeout(350);
  const first = await page.evaluate(() => ({
    ids: sess.list.map(q => q.id),
    types: sess.list.map(q => q.type),
    key: sess.seqKey,
    posKeys: Object.keys(S.pos || {})
  }));
  const subj = t => !['single', 'multi', 'judge', 'fill'].includes(t);
  check(first.ids.length === 20, '首轮 20 题');
  check(!subj(first.types[0]), '首题是客观题');
  check(first.types.slice(0, 5).every(t => !subj(t)), '前 5 题全为客观题');
  check(first.types.every(t => !subj(t)), '首轮 20 题全部为客观题');
  check(!first.ids.includes('c1-039'), '非真题例题不再进入首轮');
  check(first.key.endsWith('/mix2'), '顺序进度使用新版键');
  current.shots.push(await shot(page, '04b-seq-objective-mix'));

  const whole = await page.evaluate(() => {
    const list = seqListFor(curCourse(), null);
    const isSubj = t => !['single', 'multi', 'judge', 'fill'].includes(t);
    return {
      n: list.length,
      ids: list.map(q => q.id),
      types: list.map(q => q.type),
      obj: list.filter(q => !isSubj(q.type)).length,
      subj: list.filter(q => isSubj(q.type)).length,
      exampleOnly: list.filter(q => q.exampleOnly).length
    };
  });
  check(whole.n === AI_DAILY, 'AI 日常可练 ' + AI_DAILY + '（已排除例题与 Office）');
  check(whole.exampleOnly === 0, '日常顺序池不含 exampleOnly 例题');
  check(whole.obj === AI_SEQ_OBJ && whole.subj === AI_SEQ_SUBJ, '客观 ' + AI_SEQ_OBJ + ' / 主观 ' + AI_SEQ_SUBJ + '（含 3 道回忆版例题）');
  check(['c3-182', 'c5-174', 'c6-136'].every(id => whole.ids.includes(id)), '3 道回忆版例题仍在日常抽题池');
  check(!whole.types.some((t, i) => i > 0 && subj(t) && subj(whole.types[i - 1])), '全程无连续主观题');

  // 旧版进度（旧键）迁移：从新顺序中第一道还没做过的题继续，避免跳过新插入的客观题
  const migrated = await page.evaluate(() => {
    S.pos = { 'ai-cs-a/ALL': 5 };
    S.q = {};
    save(true);
    const s = makeSession('seq', {});
    return {
      first: s.list[0] && s.list[0].id,
      key: s.seqKey,
      newPos: S.pos[s.seqKey],
      oldPos: S.pos['ai-cs-a/ALL']
    };
  });
  check(migrated.key.endsWith('/mix2'), '迁移后使用新版键');
  check(migrated.first === 'c1-001' && migrated.newPos === 0, '旧进度迁移到第一道未做题');
  check(migrated.oldPos === 5, '保留旧键，便于回退旧版');
  const legacyMix = await page.evaluate(() => {
    S.pos = { 'ai-cs-a/ALL/mix1': 500 };
    S.q = {};
    save(true);
    const s = makeSession('seq', {});
    return { first: s.list[0] && s.list[0].id, key: s.seqKey, newPos: S.pos[s.seqKey], oldPos: S.pos['ai-cs-a/ALL/mix1'] };
  });
  check(legacyMix.key.endsWith('/mix2'), '去重后使用新顺序键');
  check(legacyMix.first === 'c1-001' && legacyMix.newPos === 0, '去重前 mix1 位置不再直接复用，改为第一道未做题');
  check(legacyMix.oldPos === 500, '旧 mix1 键保留');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 3a2. 顺序刷题：只刷未刷开关（默认关；排除已作答题；刷完提示） */
await test('顺序刷题只刷未刷开关', async () => {
  {
    const seeded = [QMB_PRACTICE_IDS[0], QMB_PRACTICE_IDS[2]];
    const { context, page, errors } = await open({ seed: baseStore({ course: 'qmb', q: qMap(seeded, 2) }) });
    current.context = context; current.page = page;
    await goto(page, pathToFileURL(HTML).href);
    await page.locator('[data-course="qmb"]').first().click();
    await page.waitForTimeout(250);
    await page.locator('button.mode[data-mode="seq"]').click();
    await page.waitForTimeout(250);
    check(await page.evaluate(() => !S.set.seqUnseen), '只刷未刷默认关闭');
    check(await page.locator('[data-start="seq"]').count() === 1, '默认显示正常顺序入口');
    check(await page.locator('.field [data-sequnseen]').count() === 1, '只刷未刷题开关放在刷题范围标题行');
    check((await page.locator('[data-sequnseen]').getAttribute('class')).includes('switch'), '使用开关样式而非范围 chip');
    check((await page.locator('[data-sequnseen]').getAttribute('role')) === 'switch', '开关有无障碍角色');
    await page.locator('[data-sequnseen]').click();
    await page.waitForTimeout(250);
    check(await page.evaluate(() => S.set.seqUnseen === true), '只刷未刷可开启并记忆');
    check((await page.locator('body').innerText()).includes('题待刷'), '显示待刷未刷题数');
    check(await page.locator('[data-start="seq-unseen"]').count() === 1, '开启后显示未刷入口');
    await page.locator('[data-start="seq-unseen"]').click();
    await page.waitForTimeout(300);
    const first = await page.evaluate(() => ({
      key: sess.seqKey, unseen: !!sess.seqUnseen, total: sess.seqTotal,
      ids: sess.list.map(q => q.key), i: sess.i,
      expectedTotal: seqUnseenListFor(curCourse(), null).length
    }));
    check(first.unseen && first.key.endsWith('/unseen'), '未刷会话使用独立进度键');
    check(first.i === 0 && first.ids.length === 20, '未刷会话从第 1 题开始');
    check(first.ids.every(k => !seeded.includes(k)), '已作答题不出现在未刷会话中');
    check(first.total === first.expectedTotal && first.total === QMB_PRACTICE_IDS.length - 2, '未刷总数排除已作答题');
    const firstKey = first.ids[0];
    await page.locator('[data-opt]').first().click();
    await page.waitForTimeout(300);
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    await page.locator('.modal [data-act="sessionend"]').click();
    await page.waitForTimeout(350);
    await page.locator('nav button[data-nav="practice"]').click();
    await page.waitForTimeout(300);
    await page.locator('button.mode[data-mode="seq"]').click();
    await page.waitForTimeout(250);
    check(await page.evaluate(() => S.set.seqUnseen === true), '结束本轮后开关保持开启');
    await page.locator('[data-start="seq-unseen"]').click();
    await page.waitForTimeout(300);
    const second = await page.evaluate(() => ({
      ids: sess.list.map(q => q.key), total: sess.seqTotal, unseen: !!sess.seqUnseen
    }));
    check(second.unseen && !second.ids.includes(firstKey), '作答过的题从下一轮未刷中移除');
    check(second.total === QMB_PRACTICE_IDS.length - 3, '下一轮未刷总数再减 1');
    check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
    await context.close();
  }
  {
    const { context, page, errors } = await open({ seed: baseStore({ course: 'qmb', q: qMap(QMB_PRACTICE_IDS, QMB_PRACTICE_IDS.length) }) });
    current.context = context; current.page = page;
    await goto(page, pathToFileURL(HTML).href);
    await page.locator('[data-course="qmb"]').first().click();
    await page.waitForTimeout(250);
    await page.locator('button.mode[data-mode="seq"]').click();
    await page.waitForTimeout(250);
    await page.locator('[data-sequnseen]').click();
    await page.waitForTimeout(300);
    const txt = await page.locator('body').innerText();
    check(txt.includes('已全部刷过') && txt.includes('当前范围已没有未刷题'), '全部刷完时显示空状态提示');
    check(await page.locator('[data-start="seq-unseen"]').count() === 0, '全部刷完时不再显示未刷入口');
    check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
    await context.close();
  }
});

/* 3b. 刷题会话意外退出恢复 */
await test('刷题会话刷新恢复', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="single"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(300);
  await page.locator('[data-nav-run="1"]').click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('2 / 20'), '已到第 2 题');
  await page.locator('nav button[data-nav="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('nav button[data-nav="practice"]').click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('2 / 20'), '切到模考再回来继续第 2 题');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(700);
  const resumed = await page.locator('body').innerText();
  check(resumed.includes('2 / 20'), '刷新后继续第 2 题');
  check(await page.evaluate(() => !!localStorage.getItem('qmb_practice_session_v1')), '练习会话已保存');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 3c. 旧题号别名迁移：合并后的旧题进度/错题/收藏/历史/笔记/复习/报告映射到保留题 */
await test('旧题号别名迁移', async () => {
  const ai = data.courses.find(c => c.id === 'ai-cs-a');
  const entries = Object.entries(ai.idAliases || {});
  check(AI_DAILY >= 950 && AI_DAILY <= 1100, 'AI 日常可练已压缩到目标区间（' + AI_DAILY + '）');
  check(entries.length > 0, 'AI 课程存在旧题号→保留题映射');
  const [oldId, newId] = entries[0];
  const oldKey = 'ai-cs-a/' + oldId, newKey = 'ai-cs-a/' + newId;
  const oldRec = { a: 2, r: 1, w: 1, s: 0, t: Date.now() - 5000, last: 'bad' };
  const newRec = { a: 1, r: 1, w: 0, s: 1, t: Date.now() - 1000, last: 'ok' };
  const seed = baseStore({
    course: 'ai-cs-a',
    q: { [oldKey]: oldRec, [newKey]: newRec },
    wrong: { [oldKey]: { n: 2, s: 0 } },
    fav: { [oldKey]: 111 },
    notes: { [oldKey]: '旧题笔记' },
    spacing: { [oldKey]: { last: 1000, due: 2000, n: 2 } },
    recite: { [oldKey]: { due: 3000, n: 2, mastery: 1 } },
    history: [{ at: Date.now() - 4000, id: oldKey, course: 'ai-cs-a', ok: false, sec: 5, mode: 'seq', answer: { picked: ['A'] } }],
    exam: [{ at: Date.now() - 30000, course: 'ai-cs-a', count: 1, score: 0, full: 1, rows: [{ id: oldKey, ok: false }] }]
  });
  const { context, page, errors } = await open({ seed });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.waitForTimeout(350);
  const m = await page.evaluate(([ok, nk]) => ({
    qOld: S.q[ok], qNew: S.q[nk], wrongOld: S.wrong[ok], wrongNew: S.wrong[nk],
    favOld: S.fav[ok], favNew: S.fav[nk], noteOld: S.notes[ok], noteNew: S.notes[nk],
    spacingOld: S.spacing[ok], spacingNew: S.spacing[nk], reciteOld: S.recite[ok], reciteNew: S.recite[nk],
    histId: S.history[0] && S.history[0].id, examRowId: S.exam[0] && S.exam[0].rows && S.exam[0].rows[0].id,
    histLen: S.history.length
  }), [oldKey, newKey]);
  check(m.qOld === undefined && m.qNew && m.qNew.a === 3 && m.qNew.r === 2 && m.qNew.w === 1, '统计合并：旧题记录并入保留题且不重复');
  check(m.wrongOld === undefined && !!(m.wrongNew && m.wrongNew.n >= 2), '错题迁移到保留题');
  check(m.favOld === undefined && m.favNew === 111, '收藏迁移到保留题');
  check(m.noteOld === undefined && m.noteNew === '旧题笔记', '笔记迁移到保留题');
  check(m.spacingOld === undefined && !!(m.spacingNew && m.spacingNew.n === 2), '间隔复习迁移到保留题');
  check(m.reciteOld === undefined && !!(m.reciteNew && m.reciteNew.n === 2), '闪记调度迁移到保留题');
  check(m.histId === newKey && m.histLen === 1, '答题历史指向保留题');
  check(m.examRowId === newKey, '历史模考报告行指向保留题');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(350);
  const afterReload = await page.evaluate(([ok, nk]) => ({ qOld: S.q[ok], qNew: S.q[nk], histLen: (S.history || []).length }), [oldKey, newKey]);
  check(afterReload.qOld === undefined && afterReload.qNew && afterReload.qNew.a === 3 && afterReload.histLen === 1, '刷新后不重复累加/恢复旧号');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
  await context.close();
});

/* 4. 混刷：开关、权重、预设、开始 */
await test('混刷配置与开始', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button.mode[data-mode="mix"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('[data-mixtoggle]').count() === 3, '三门课各有开关');
  current.shots.push(await shot(page, '06-mix-config'));
  await page.locator('[data-mixtoggle="qmb"]').click();
  await page.waitForTimeout(250);
  const off = await page.locator('[data-mixtoggle="qmb"]').getAttribute('class');
  check(!off.includes('on'), '关闭课程开关');
  check((await store(page)).set.mixWeights.qmb === 0, '权重写为 0');
  await page.locator('[data-mixpreset="equal"]').click();
  await page.waitForTimeout(250);
  const on = await page.locator('[data-mixtoggle="qmb"]').getAttribute('class');
  check(!on.includes('on'), '均衡预设不重新开启已关闭课程');
  check((await store(page)).set.mixWeights.qmb === 0, '已关闭课程权重保持 0');
  await page.locator('[data-mixpreset="size"]').click();
  await page.waitForTimeout(200);
  check((await store(page)).set.mixWeights.qmb === 0, '按题量预设也不重新开启已关闭课程');
  const start = page.locator('[data-start="mix"]');
  check(await start.isEnabled(), '开始混刷可用');
  await start.click();
  await page.waitForTimeout(350);
  const qtext = await page.locator('body').innerText();
  check(/1 \/ 20/.test(qtext), '混刷 20 题');
  current.shots.push(await shot(page, '07-mix-question'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 5. 导入题库：合法 + 非法 */
await test('导入题库与校验', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await goMy(page);
  await page.locator('[data-act="importbank"]').first().click();
  await page.waitForTimeout(200);
  check(await page.locator('#bankCode').count() === 1, '导入弹窗出现');
  await page.locator('#bankCode').fill(readFileSync(SAMPLE_BANK, 'utf8'));
  await page.locator('[data-act="dobankimport"]').click();
  await page.waitForTimeout(700);
  check((await page.locator('body').innerText()).includes('示例'), '合法题库导入并进入示例课程');
  const packs = await page.evaluate(() => JSON.parse(localStorage.getItem('qmb_banks_v1') || '{}'));
  check(JSON.stringify(packs).includes('demo-course'), '题库包已写入 qmb_banks_v1');
  current.shots.push(await shot(page, '08-bank-import-ok'));

  await goMy(page);
  await page.locator('[data-act="importbank"]').first().click();
  await page.waitForTimeout(200);
  await page.locator('#bankCode').fill('{"format":"bad"}');
  await page.locator('[data-act="dobankimport"]').click();
  await page.waitForTimeout(300);
  const badText = await page.locator('#bankResult').innerText();
  check(badText.includes('问题') || badText.includes('错误'), '非法题库被拒绝');
  current.shots.push(await shot(page, '09-bank-import-bad'));
  await page.locator('[data-close="1"]').first().click();
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 6. V1.0 降级后备份恢复 */
await test('V1.0 打开后 V1.1.2 恢复 20 条', async () => {
  // 前 18 道 V1.0 也认识；后 2 道是 V1.1 新增，V1.0 会当孤儿删掉
  const oldIds = AI_IDS.slice(0, 18);
  const newIds = AI_IDS.slice(188, 190);
  const fullQ = qMap(oldIds.concat(newIds), 20);
  const prunedQ = qMap(oldIds, 18);
  const { context, page, errors } = await open({
    seed: baseStore({ course: 'ai-cs-a', q: prunedQ }),
    backup: baseStore({ course: 'ai-cs-a', q: fullQ })
  });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  check(Object.keys((await store(page)).q || {}).length === 20, 'V1.1.2 启动从备份补回 20');
  check((await page.locator('body').innerText()).includes('20/' + AI_DAILY), '首页显示 20/可练');
  current.shots.push(await shot(page, '10-backup-restored'));

  await page.goto(pathToFileURL(HTML_V10).href, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const v10body = await page.locator('body').innerText();
  check(v10body.trim().length > 0, '旧版 V1.0 仍可独立打开（新版默认选课改变，不再强制旧计数）');
  current.shots.push(await shot(page, '11-after-v10'));

  await page.goto(pathToFileURL(HTML).href, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  check(Object.keys((await store(page)).q || {}).length === 20, '回 V1.1.2 再次恢复到 20');
  check((await page.locator('body').innerText()).includes('20/' + AI_DAILY), '首页恢复 20/可练');
  current.shots.push(await shot(page, '12-restored-again'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 7. 六种题型都能进入并作答 */
await test('分题型-六种题型作答', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(300);

  async function startType(type) {
    await page.locator('button').filter({ hasText: '首页' }).last().click();
    await page.waitForTimeout(200);
    await page.locator('button.mode[data-mode="type"]').click();
    await page.waitForTimeout(200);
    await page.locator(`[data-picktype="${type}"]`).click();
    await page.waitForTimeout(150);
    await page.locator('[data-start="type"]').click();
    await page.waitForTimeout(300);
  }

  await startType('single');
  check((await page.locator('[data-opt]').count()) >= 2, '单选有选项');
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(250);
  const singleText = await page.locator('body').innerText();
  check(singleText.includes('回答正确') || singleText.includes('回答错误') || singleText.includes('正确答案'), '单选作答出现判定');

  await startType('multi');
  check((await page.locator('[data-opt]').count()) >= 2, '多选有选项');
  await page.locator('[data-opt]').nth(0).click();
  await page.locator('[data-opt]').nth(1).click();
  await page.locator('[data-act="submit"]').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('本题得分'), '多选显示得分');

  await startType('judge');
  check((await page.locator('[data-judge]').count()) === 2, '判断有正确/错误');
  await page.locator('[data-judge="T"]').click();
  await page.waitForTimeout(250);
  const judgeText = await page.locator('body').innerText();
  check(judgeText.includes('回答正确') || judgeText.includes('回答错误') || judgeText.includes('正确答案'), '判断作答出现判定');

  await startType('fill');
  const fills = page.locator('.fillin');
  check(await fills.count() >= 1, '填空有输入框');
  for (let i = 0; i < await fills.count(); i++) await fills.nth(i).fill('x');
  await page.locator('[data-act="submitfill"]').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('本题得分'), '填空显示得分');
  current.shots.push(await shot(page, '16-fill-answered'));

  await startType('calc');
  check(await page.locator('[data-act="reveal"]').count() === 1, '计算有看答案');
  await page.locator('[data-act="reveal"]').click();
  await page.waitForTimeout(200);
  await clickSelf(page);
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('自评'), '计算自评生效');

  await startType('short');
  check(await page.locator('[data-act="reveal"]').count() === 1, '综合有看答案');
  await page.locator('[data-act="reveal"]').click();
  await page.waitForTimeout(200);
  await clickSelf(page);
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('自评'), '综合自评生效');
  current.shots.push(await shot(page, '17-short-answered'));

  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 8. 计算题自评显示用户作答（#4） */
await test('计算题自评显示用户作答', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="calc"]').click();
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(300);
  const draft = '我的计算过程：先算 W^T x，再套 ReLU，最后乘 w。';
  check(await page.locator('.essayin').count() === 1, '计算题有输入框');
  await page.locator('.essayin').fill(draft);
  await page.locator('[data-act="reveal"]').click();
  await page.waitForTimeout(250);
  const revealed = await page.locator('body').innerText();
  check(revealed.includes(draft), '看答案时显示用户填写内容');
  check(revealed.includes('你的作答'), '显示“你的作答”分区');
  current.shots.push(await shot(page, '18-calc-draft'));
  await clickSelf(page);
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes(draft), '自评后仍显示用户填写内容');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 9. 多选漏选正确项显示黄色（#6） */
await test('多选漏选正确项显示黄色', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="multi"]').click();
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(300);
  const opts = page.locator('[data-opt]');
  check(await opts.count() >= 2, '多选有选项');
  await opts.first().click();
  await page.locator('[data-act="submit"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('.opt.miss').count() >= 1, '存在漏选的正确项（黄色）');
  const missMark = await page.locator('.opt.miss .mk').first().innerText();
  check(missMark.includes('✓'), '漏选正确项仍打对勾');
  const okCount = await page.locator('.opt.ok').count();
  const badCount = await page.locator('.opt.bad').count();
  check(okCount + badCount + (await page.locator('.opt.miss').count()) >= 2, '选项状态已标记');
  current.shots.push(await shot(page, '19-multi-miss'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 10. AI 模考卷型（#1） */
await test('AI 模考包含计算与综合题', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-start="exam"]').click();
  await page.waitForTimeout(350);
  const types = await page.evaluate(() => (typeof sess !== 'undefined' && sess) ? sess.list.map(q => q.type) : null);
  check(Array.isArray(types), '能读取模考会话');
  check(types.includes('calc'), '模考包含计算题');
  check(types.includes('short'), '模考包含综合题');
  check(types.length === 44, '模考共 44 题（' + types.length + '）');
  check(await page.evaluate(() => sess.list.every(q => q.dir !== 'c12')), 'AI 模考默认不抽被屏蔽的 Office');
  const body = await page.locator('body').innerText();
  check(/1 \/ 44/.test(body), '页面显示 1/44');
  current.shots.push(await shot(page, '20-exam-ai'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 11. 启明杯模考卷型 */
await test('启明杯模考 150 题 / 180 分', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="qmb"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  const pick = await page.locator('body').innerText();
  check(pick.includes('180 分'), '设置页显示 180 分');
  await page.locator('[data-start="exam"]').click();
  await page.waitForTimeout(350);
  const info = await page.evaluate(() => (typeof sess !== 'undefined' && sess) ? ({
    types: sess.list.map(q => q.type),
    sections: sess.sections.map(s => ({ name: s.name, cap: s.cap, n: s.n, pts: s.pts }))
  }) : null);
  check(!!info, '能读取模考会话');
  check(info.types.length === 150, '共 150 题（' + info.types.length + '）');
  check(info.types.filter(t => t === 'single').length === 90, '90 道单选');
  check(info.types.filter(t => t === 'multi').length === 60, '60 道不定项');
  check(info.sections.length === 3, '三部分');
  check(info.sections[1].cap === 90, '第二部分上限 90');
  check((await page.locator('body').innerText()).includes('1 / 150'), '页面显示 1/150');
  current.shots.push(await shot(page, '21-exam-qmb'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 12. 上一题按钮（#3） */
await test('上一题按钮', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="qmb"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode=seq]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-start=seq]').click();
  await page.waitForTimeout(300);
  const topPrev = page.locator('button[data-nav-run="-1"]').first();
  check(await topPrev.count() === 1, '第 1 题有上一题入口');
  check(await topPrev.isDisabled(), '第 1 题上一题禁用');
  check(await page.locator('button[data-nav-run="1"]').first().isDisabled(), '答题前下一题禁用');
  current.shots.push(await shot(page, '22-prev-before'));
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(250);
  const cCls = await page.locator('[data-opt="C"]').getAttribute('class');
  check(cCls.includes('ok') && !cCls.includes('miss'), '单选正确项保持绿色，不显示漏选黄色');
  await page.locator('button[data-nav-run="1"]').last().click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('2 / 20'), '进入第 2 题');
  check(await page.locator('button[data-nav-run="-1"]').first().isEnabled(), '第 2 题上一题可用');
  await page.locator('button[data-nav-run="-1"]').first().click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('1 / 20'), '上一题回到第 1 题');
  current.shots.push(await shot(page, '22-prev-button'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 12b. 导航一致性：练习按按钮逻辑锁题；模考按键盘/答题卡逻辑自由跳题 */
await test('导航一致性：练习锁题、模考自由跳题', async () => {
  // 练习：以“第一道未作答题”为前沿；退回已答题不会解锁前沿之后的跳题
  {
    const { context, page, errors } = await open({ seed: baseStore() });
    current.context = context; current.page = page;
    await goto(page, pathToFileURL(HTML).href);
    await page.locator('[data-course="qmb"]').first().click();
    await page.waitForTimeout(250);
    await page.locator('button.mode[data-mode="seq"]').click();
    await page.waitForTimeout(200);
    await page.locator('[data-start="seq"]').click();
    await page.waitForTimeout(300);
    check(await page.locator('button[data-nav-run="1"]').first().isDisabled(), '练习：作答前下一题按钮禁用');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => sess.i) === 0, '练习：作答前 → 键不能跳题');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => sess.i) === 0, '练习：作答前 Enter 不能跳题');
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    check(await page.locator('.modal [data-jump="1"]').isDisabled(), '练习：答题卡后面的题置灰');
    check(await page.locator('.modal [data-jump="0"]').isEnabled(), '练习：答题卡当前题可点');
    check((await page.locator('.modal').innerText()).includes('先完成第 1 题'), '答题卡提示先完成第 1 题');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    await page.locator('[data-opt]').first().click();
    await page.waitForTimeout(300);
    check(await page.locator('button[data-nav-run="1"]').first().isEnabled(), '练习：作答后下一题按钮恢复');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 1, '练习：作答后 → 键可进入下一题');
    check((await page.locator('body').innerText()).includes('2 / 20'), '练习：键盘切到第 2 题');

    // 当前在第 2 题（未答）：下一题禁用；答题卡只开放到第 2 题，第 3 题起置灰
    check(await page.locator('button[data-nav-run="1"]').first().isDisabled(), '第 2 题未答时下一题禁用');
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    check(await page.locator('.modal [data-jump="1"]').isEnabled(), '第 2 题（前沿）可点');
    check(await page.locator('.modal [data-jump="2"]').isDisabled(), '第 3 题置灰');
    check((await page.locator('.modal').innerText()).includes('先完成第 2 题'), '答题卡提示先完成第 2 题');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 退回第 1 题：下一题按钮可用（会走到第 2 题），但答题卡仍不能跨过第 2 题
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 0, '退回第 1 题');
    check(await page.locator('button[data-nav-run="1"]').first().isEnabled(), '第 1 题已答时下一题可用');
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    check(await page.locator('.modal [data-jump="1"]').isEnabled(), '退回已答题后：第 2 题（前沿）仍可点');
    check(await page.locator('.modal [data-jump="2"]').isDisabled(), '退回已答题后：第 3 题仍置灰');
    check(await page.locator('.modal [data-jump="9"]').isDisabled(), '退回已答题后：第 10 题仍置灰');
    check((await page.locator('.modal').innerText()).includes('先完成第 2 题'), '退回后提示仍是先完成第 2 题');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 1, '退回后 → 键只能回到第 2 题，不能跳第 10 题');

    // 答完第 2 题后前沿前移到第 3 题，答题卡才开放第 3 题；仍不能跳第 4 题
    await page.locator('[data-opt]').first().click();
    await page.waitForTimeout(300);
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    check(await page.locator('.modal [data-jump="2"]').isEnabled(), '答完第 2 题后：第 3 题（新前沿）开放');
    check(await page.locator('.modal [data-jump="3"]').isDisabled(), '答完第 2 题后：第 4 题仍置灰');
    await page.locator('.modal [data-jump="2"]').click();
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 2, '答题卡跳到第 3 题');
    check(await page.locator('button[data-nav-run="1"]').first().isDisabled(), '第 3 题未答时下一题禁用');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => sess.i) === 2, '第 3 题未答时 → 键不能继续');
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    check(await page.locator('.modal [data-jump="3"]').isDisabled(), '答题卡：第 4 题仍置灰');
    check(await page.locator('.modal [data-jump="0"]').isEnabled(), '答题卡：前面的题仍可回看');
    await page.keyboard.press('Escape');
    current.shots.push(await shot(page, '22b-nav-practice-lock'));
    check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
    await context.close();
    check(errors.length === 0, '练习导航无页面错误');
  }

  // 模考（含即时反馈与交卷后统一评分）：未作答时下一题按钮、→ 键、答题卡都允许自由跳题
  {
    const { context, page, errors } = await open({ seed: baseStore() });
    current.context = context; current.page = page;
    await goto(page, pathToFileURL(HTML).href);
    await page.locator('button.mode[data-mode="exam"]').click();
    await page.waitForTimeout(250);
    await page.locator('[data-start="exam"]').click();
    await page.waitForTimeout(350);
    check(await page.locator('button[data-nav-run="1"]').first().isEnabled(), '模考：未作答时下一题按钮可用');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 1, '模考：未作答时 → 键可跳题');
    await page.keyboard.press('s');
    await page.waitForTimeout(250);
    const jumpDisabled = await page.locator('.modal [data-jump]').evaluateAll(els => els.filter(el => el.disabled).length);
    check(jumpDisabled === 0, '模考：答题卡所有题都可跳');
    await page.locator('.modal [data-jump="4"]').click();
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 4, '模考：答题卡可跳到任意题');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => sess.i) === 5, '模考：跳题后 → 键继续可用');
    current.shots.push(await shot(page, '22c-nav-exam-free'));
    check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
    await context.close();
  }
});

/* 13. 自定义卷型（#2） */
await test('自定义模考卷型', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button.mode[data-mode=exam]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-act=customexam]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-act=preset][data-preset=objective]').click();
  check(await page.locator('[name=ce-n-single]').inputValue() === '20', '客观题预设生效');
  const types = ['single','multi','judge','fill','calc','short'];
  for (const t of types) {
    await page.locator(`[name=ce-n-${t}]`).fill(t === 'single' ? '2' : '0');
    await page.locator(`[name=ce-pts-${t}]`).fill('1');
  }
  await page.locator('[data-act=savecustomexam]').click();
  await page.waitForTimeout(350);
  const body = await page.locator('body').innerText();
  check(body.includes('自定义'), '保存后显示自定义');
  check(body.includes('2 分'), '显示自定义总分');
  current.shots.push(await shot(page, '23-custom-exam'));
  await page.locator('[data-start=exam]').click();
  await page.waitForTimeout(350);
  const info = await page.evaluate(() => (typeof sess !== 'undefined' && sess) ? ({ n: sess.list.length, types: sess.list.map(q => q.type) }) : null);
  check(info && info.n === 2 && info.types.every(t => t === 'single'), '按自定义配置抽 2 道单选');
  await page.locator('[data-start=exam]').count(); // no-op
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 14. 模考刷新恢复（绝对时间） */
await test('模考刷新后继续', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-start="exam"]').click();
  await page.waitForTimeout(300);
  const start = await page.evaluate(() => ({ t0all: sess.t0all, limit: sess.limit }));
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(250);
  const before = await page.evaluate(() => ({ i: sess.i, key: sess.list[sess.i].key, picked: sess.answers[sess.list[sess.i].key] }));
  await page.waitForTimeout(1100);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('有一场未完成的模拟考'), '刷新后显示未完成提示');
  const t1 = await page.locator('#pendingtimer').innerText();
  let t2 = t1;
  for (let i = 0; i < 8 && t2 === t1; i++){ await page.waitForTimeout(400); t2 = await page.locator('#pendingtimer').innerText(); }
  check(t1 !== t2, '未完成卡计时实时走动');
  await page.locator('[data-act="resumeexam"]').click();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ t0all: sess.t0all, limit: sess.limit, i: sess.i, key: sess.list[sess.i].key, picked: sess.answers[sess.list[sess.i].key] }));
  check(after.t0all === start.t0all, '恢复后保留原开始时间');
  check(after.i === before.i && after.key === before.key, '恢复到原题号');
  check(JSON.stringify(after.picked) === JSON.stringify(before.picked), '恢复已作答内容');
  check(after.limit - (Date.now() - after.t0all) / 1000 < start.limit - 1, '中断时间计入用时');
  current.shots.push(await shot(page, '24-exam-resume'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 15. 交卷后统一显示 */
await test('模考交卷后统一显示', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="qmb"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-set="examreveal"]').selectOption('after');
  await page.waitForTimeout(150);
  await page.locator('[data-start="exam"]').click();
  await page.waitForTimeout(300);
  const q = await page.evaluate(() => ({ answer: sess.list[0].answer.slice(), type: sess.list[0].type }));
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(250);
  const body = await page.locator('body').innerText();
  check(!body.includes('正确答案') && !body.includes('回答错误'), '答题后不显示答案/解析');
  const cls = await page.locator(`[data-opt="${q.answer[0]}"]`).getAttribute('class');
  check(!cls.includes('ok') && !cls.includes('miss'), '答题后不显示正确项颜色');
  await page.evaluate(() => finishExam(true));
  await page.waitForTimeout(350);
  check((await page.locator('body').innerText()).includes('试卷结构'), '交卷后显示报告');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 15b. 交卷后统一显示模式：客观题可反复修改，按最终答案计分 */
await test('交卷后模式客观题可反复修改', async () => {
  {
    const { context, page, errors } = await open({ seed: baseStore() });
    current.context = context; current.page = page;
    await goto(page, pathToFileURL(HTML).href);
    await page.locator('[data-course="ai-cs-a"]').first().click();
    await page.waitForTimeout(250);
    await page.locator('button.mode[data-mode="exam"]').click();
    await page.waitForTimeout(250);
    await page.locator('[data-set="examreveal"]').selectOption('after');
    await page.waitForTimeout(150);
    await page.locator('[data-act="customexam"]').click();
    await page.waitForTimeout(200);
    for (const t of ['single', 'multi', 'judge', 'fill', 'calc', 'short']) {
      await page.locator(`[name=ce-n-${t}]`).fill(['single', 'multi', 'judge', 'fill'].includes(t) ? '1' : '0');
      await page.locator(`[name=ce-pts-${t}]`).fill('1');
    }
    await page.locator('[data-act="savecustomexam"]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-start="exam"]').click();
    await page.waitForTimeout(350);
    const info = await page.evaluate(() => ({ types: sess.list.map(q => q.type), n: sess.list.length }));
    check(info.n === 4 && ['single', 'multi', 'judge', 'fill'].every(t => info.types.includes(t)), '自定义模考含四种客观题');
    const idx = {}; info.types.forEach((t, i) => { idx[t] = i; });
    const jump = async (t) => { await page.evaluate(i => gotoQuestion(i), idx[t]); await page.waitForTimeout(250); };

    // 单选：键盘选中错误项后，可再按正确项改回
    await jump('single');
    const sq = await page.evaluate(i => { const q = sess.list[i]; return { key: q.key, ans: q.answer.slice(), optN: q.options.length }; }, idx.single);
    const wrongS = ['A', 'B', 'C', 'D', 'E'].find(L => !sq.ans.includes(L) && 'ABCDE'.indexOf(L) < sq.optN);
    check(!!wrongS, '存在单选干扰项');
    await page.keyboard.press(wrongS);
    await page.waitForTimeout(250);
    check(await page.locator(`[data-opt="${sq.ans[0]}"]`).isEnabled(), '单选选后选项仍可点');
    await page.keyboard.press(sq.ans[0]);
    await page.waitForTimeout(250);
    check(JSON.stringify(await page.evaluate(k => sess.answers[k], sq.key)) === JSON.stringify([sq.ans[0]]), '单选可改回正确答案');

    // 判断：点错后可改选正确
    await jump('judge');
    const jq = await page.evaluate(i => { const q = sess.list[i]; return { key: q.key, ans: q.answer[0] }; }, idx.judge);
    const wrongJ = jq.ans === 'T' ? 'F' : 'T';
    await page.locator(`[data-judge="${wrongJ}"]`).click();
    await page.waitForTimeout(250);
    check(await page.locator(`[data-judge="${jq.ans}"]`).isEnabled(), '判断选后仍可改选');
    await page.locator(`[data-judge="${jq.ans}"]`).click();
    await page.waitForTimeout(250);
    check(JSON.stringify(await page.evaluate(k => sess.answers[k], jq.key)) === JSON.stringify([jq.ans]), '判断可改回正确答案');

    // 多选：点击即保存；可取消、重选、反复修改
    await jump('multi');
    const mq = await page.evaluate(i => { const q = sess.list[i]; return { key: q.key, ans: q.answer.slice(), optN: q.options.length }; }, idx.multi);
    const wrongM = ['A', 'B', 'C', 'D', 'E'].find(L => !mq.ans.includes(L) && 'ABCDE'.indexOf(L) < mq.optN);
    check(!!wrongM, '存在多选干扰项');
    await page.locator(`[data-opt="${wrongM}"]`).click();
    await page.waitForTimeout(200);
    check(await page.evaluate(([k, L]) => (sess.answers[k] || []).includes(L), [mq.key, wrongM]), '多选选中即记入答案');
    check(await page.locator(`[data-opt="${wrongM}"]`).isEnabled(), '多选选中后仍可点');
    await page.locator(`[data-opt="${wrongM}"]`).click();
    await page.waitForTimeout(200);
    check(await page.evaluate(k => sess.answers[k] == null, mq.key), '多选全部取消后记为未答');
    for (const L of mq.ans) { await page.locator(`[data-opt="${L}"]`).click(); await page.waitForTimeout(100); }
    const mAns = await page.evaluate(k => (sess.answers[k] || []).slice().sort(), mq.key);
    check(JSON.stringify(mAns) === JSON.stringify(mq.ans.slice().sort()), '多选改选后与正确答案一致');
    check(await page.locator(`[data-opt="${mq.ans[0]}"]`).isEnabled(), '多选最终选中后仍可继续修改');

    // 填空：先提交错误答案，仍保留输入框；改成正确后实时保存，再点更新仍可改
    await jump('fill');
    const fq = await page.evaluate(i => { const q = sess.list[i]; return { key: q.key, blanks: q.blanks.map(b => ({ accept: String(b.accept[0]), kind: b.kind || 'auto' })) }; }, idx.fill);
    const wrongVals = fq.blanks.map(b => b.kind === 'number' ? '999999' : '错误答案');
    for (let i = 0; i < fq.blanks.length; i++) await page.locator('.fillin').nth(i).fill(wrongVals[i]);
    await page.waitForTimeout(250);
    check(await page.locator('[data-act="submitfill"]').count() === 1, '交卷后模式填空有提交/更新按钮');
    await page.locator('[data-act="submitfill"]').click();
    await page.waitForTimeout(250);
    check(await page.locator('.fillin').count() === fq.blanks.length, '填空提交后仍保留输入框');
    for (let i = 0; i < fq.blanks.length; i++) await page.locator('.fillin').nth(i).fill(fq.blanks[i].accept);
    await page.waitForTimeout(250);
    const fAns = await page.evaluate(k => sess.answers[k], fq.key);
    check(JSON.stringify(fAns) === JSON.stringify(fq.blanks.map(b => b.accept)), '填空修改后答案实时保存');
    await page.locator('[data-act="submitfill"]').click();
    await page.waitForTimeout(250);
    check(await page.locator('.fillin').count() === fq.blanks.length, '填空更新答案后仍可修改');

    // 交卷前：最终答案已保存，但不写历史/统计；交卷后按最终答案记一次
    const pre = await page.evaluate(() => ({
      pending: (sess.pending || []).length,
      hist: (S.history || []).filter(h => h.mode === 'exam').length,
      ans: Object.keys(sess.answers || {}).length
    }));
    check(pre.ans === 4, '交卷前保留 4 道最终答案');
    check(pre.pending === 0 && pre.hist === 0, '交卷后模式：交卷前不写历史/统计');
    current.shots.push(await shot(page, '25b-after-edit-before-submit'));
    await page.evaluate(() => finishExam(true));
    await page.waitForTimeout(450);
    const rep = await page.evaluate(() => {
      const r = S.exam[0];
      return {
        score: r.score, full: r.full, rows: r.rows.length, allOk: r.rows.every(x => x.ok),
        hist: (S.history || []).filter(h => h.mode === 'exam').length,
        counts: Object.values(S.q || {}).map(x => x.a),
        wrong: Object.keys(S.wrong || {}).length
      };
    });
    check(rep.rows === 4 && rep.allOk, '报告按最后一次修改的答案判分');
    check(rep.score === 4 && rep.full === 4, '报告总分 4/4');
    check(rep.hist === 4, '交卷后每题只写一条历史');
    check(rep.counts.length === 4 && rep.counts.every(n => n === 1), '交卷后每题统计只累加一次');
    check(rep.wrong === 0, '交卷前改错的答案不污染错题本');
    check((await page.locator('body').innerText()).includes('试卷结构'), '交卷后生成报告');
    check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
    await context.close();
  }

  // 立即显示模式仍保持“答后锁定”，不受本次修改影响
  {
    const { context, page, errors } = await open({ seed: baseStore() });
    current.context = context; current.page = page;
    await goto(page, pathToFileURL(HTML).href);
    await page.locator('button.mode[data-mode="exam"]').click();
    await page.waitForTimeout(250);
    await page.locator('[data-start="exam"]').click();
    await page.waitForTimeout(350);
    await page.evaluate(() => { const i = sess.list.findIndex(q => q.type === 'single'); if (i >= 0) gotoQuestion(i); });
    await page.waitForTimeout(300);
    const iq = await page.evaluate(() => ({ key: sess.list[sess.i].key, ans: sess.list[sess.i].answer.slice(), type: sess.list[sess.i].type }));
    check(iq.type === 'single', '立即显示模式定位到单选题');
    await page.locator(`[data-opt="${iq.ans[0]}"]`).click();
    await page.waitForTimeout(300);
    const allDisabled = await page.locator('.opt').evaluateAll(els => els.length > 0 && els.every(e => e.disabled));
    check(allDisabled, '立即显示模式：答后选项锁定');
    check(JSON.stringify(await page.evaluate(k => sess.answers[k], iq.key)) === JSON.stringify(iq.ans), '立即显示模式：答案保持');
    check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
    await context.close();
  }
});

/* 16. 答题日志 */
await test('答题日志', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="single"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-opt]').first().click();
  await page.waitForTimeout(250);
  await page.evaluate(() => go('me'));
  await page.waitForTimeout(250);
  await page.locator('[data-go="history"]').click();
  await page.waitForTimeout(250);
  const body = await page.locator('body').innerText();
  check(body.includes('答题日志'), '能打开答题日志');
  check(body.includes('对') || body.includes('错'), '历史里有作答结果');
  await page.locator('[data-hist]').first().click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('你的作答：'), '时间线显示当时的作答');
  current.shots.push(await shot(page, '25-history'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17. 闪记模式 */
await test('闪记模式', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="qmb"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="remember"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-start="remember"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('.opt').count() > 0, '闪记正面显示选项');
  check(await page.locator('.answerbox').count() === 0, '闪记正面不显示答案');
  await page.locator('[data-act="rememberreveal"]').click();
  await page.waitForTimeout(250);
  check(await page.locator('[data-memory]').count() === 3, '闪记揭示后有不会/模糊/会');
  await page.locator('[data-memory="2"]').click();
  await page.waitForTimeout(400);
  check(await page.evaluate(() => Object.keys(S.recite || {}).length > 0), '闪记自评写入调度');
  current.shots.push(await shot(page, '28-remember'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17b. 速览模式 */
await test('速览模式', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="qmb"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="overview"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-start="overview"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('.answerbox').count() > 0, '速览直接显示答案');
  check(await page.locator('.opt.ok').count() > 0, '速览标出正确选项');
  check(await page.locator('[data-memory]').count() === 0, '速览没有自评按钮');
  const hist = await page.evaluate(() => (S.history || []).length);
  check(hist === 0, '速览不写答题历史');
  current.shots.push(await shot(page, '29-overview'));
  for (let i = 0; i < 400; i++){
    if ((await page.locator('body').innerText()).includes('本轮已完成')) break;
    await page.locator('[data-nav-run="1"]').click();
    await page.waitForTimeout(20);
  }
  check((await page.locator('body').innerText()).includes('本轮已完成'), '速览结束页不显示评分');
  check(!(await page.locator('body').innerText()).includes('全部答对'), '速览结束页不误报全部答对');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17b. 速览续看：保留随机列表和位置 */
await test('速览续看', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="overview"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-pickdir="c2"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="overview"]').click();
  await page.waitForTimeout(250);
  for (let i = 0; i < 10; i++){ await page.locator('[data-nav-run="1"]').click(); await page.waitForTimeout(30); }
  const before = await page.locator('.qcard').first().innerText();
  await page.locator('nav button[data-nav="home"]').click();
  await page.waitForTimeout(200);
  await page.locator('nav button[data-nav="practice"]').click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="overview"]').click();
  await page.waitForTimeout(200);
  check((await page.locator('body').innerText()).includes('继续上次速览'), '出现继续上次速览入口');
  check((await page.locator('body').innerText()).includes('第 11 / ' + C2_DAILY + ' 题'), '显示上次位置');
  await page.locator('[data-start="overview-resume"]').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('本轮 11/' + C2_DAILY), '续看回到第 11 题');
  check((await page.locator('.qcard').first().innerText()) === before, '续看保留随机列表');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17d. 题库检索：当前课程、详情、勾选练习 */
await test('题库检索', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('#btnSearch').click();
  await page.waitForTimeout(200);
  await page.locator('#searchInput').fill('KNN');
  await page.waitForTimeout(450);
  const txt = await page.locator('#searchResults').innerText();
  check(txt.includes('找到'), '检索显示命中数');
  check(txt.includes('K 近邻') || txt.includes('KNN'), '检索命中 KNN 题');
  await page.locator('[data-act="searchdetail"]').first().click();
  await page.waitForTimeout(200);
  check(/正确答案|参考答案/.test(await page.locator('.sheetmodal').innerText()), '详情显示答案');
  check((await page.locator('.sheetmodal').innerText()).includes('解析'), '详情显示解析');
  await page.locator('[data-close]').last().click();
  await page.waitForTimeout(100);
  await page.locator('[data-search-pick]').first().check();
  await page.waitForTimeout(100);
  check((await page.locator('#searchPracticeSel').innerText()).includes('1'), '勾选后练所选计数');
  await page.locator('#searchPracticeSel').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('顺序刷题'), '练所选进入练习');
  check((await page.locator('body').innerText()).includes('1 / 1'), '练所选只练勾选题目');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17e. 反馈与署名 */
await test('反馈与署名', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('#feedbackFab').click();
  await page.waitForTimeout(150);
  const m = await page.locator('.sheetmodal').innerText();
  check(m.includes('GitHub Issue'), '反馈含 Issue');
  check(m.includes('1141079898@qq.com'), '反馈含 QQ 邮箱');
  await page.locator('[data-close]').last().click();
  await page.waitForTimeout(100);
  await page.locator('nav button[data-nav="me"]').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('JunBzG'), '关于页署名 JunBzG');
  check((await page.locator('body').innerText()).includes('github.com/JunBzG/dajiba'), '关于页含仓库地址');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17f. 课程排序：默认顺序与持久化 */
await test('课程排序', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const names = async () => await page.locator('.coursebar .crs .nm').allInnerTexts();
  check(JSON.stringify(await names()) === JSON.stringify(['人工智能A', '习概', '启明杯']), '默认顺序为人工智能A、习概、启明杯');
  await page.locator('#btnCourse').click();
  await page.waitForTimeout(150);
  await page.locator('[data-act="courseorder"]').click();
  await page.waitForTimeout(150);
  check((await page.locator('.sheetmodal').innerText()).includes('课程顺序'), '打开课程排序');
  await page.locator('[data-course-down="ai-cs-a"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-close]').last().click();
  await page.waitForTimeout(200);
  check(JSON.stringify(await names()) === JSON.stringify(['习概', '人工智能A', '启明杯']), '下移人工智能A后顺序更新');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(300);
  check(JSON.stringify(await names()) === JSON.stringify(['习概', '人工智能A', '启明杯']), '刷新后顺序保留');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 17c. 极速抢答：禁用上一题和答题卡 */
await test('极速抢答限制', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button.mode[data-mode="quick"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="quick"]').click();
  await page.waitForTimeout(250);
  await page.locator('.opt').first().click();
  await page.waitForTimeout(250);
  check(await page.locator('[data-nav-run="-1"]').first().isDisabled(), '极速抢答上一题禁用');
  check(await page.locator('#btnSheet').isHidden(), '极速抢答隐藏答题卡');
  await page.keyboard.press('s');
  check(await page.locator('.modal').count() === 0, '极速抢答快捷键 S 不打开答题卡');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 18. 交卷后统一自评 */
await test('习概交卷后自评', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="xigai"]').click();
  await page.waitForTimeout(300);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-set="examreveal"]').selectOption('after');
  await page.waitForTimeout(150);
  await page.locator('[data-start="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('input[name="shortpick"]').nth(0).check();
  await page.locator('input[name="shortpick"]').nth(1).check();
  await page.locator('[data-act="startpickedexam"]').click();
  await page.waitForTimeout(350);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('qmb_exam_session_v1')).v === 2), '模考会话 schema 为 v2');
  const refBtn = page.getByRole('button', { name: '看参考答案', exact: true });
  check(await refBtn.count() === 1 && await refBtn.isDisabled(), '交卷后模式下看参考答案置灰');
  check(await page.locator('button[data-nav-run="1"]').first().isEnabled(), '交卷后统一评分：未作答也允许下一题');
  const firstSubKey = await page.evaluate(() => sess.list[0].key);
  for (let i = 0; i < 4; i++) {
    if (i > 0) check(await page.locator('.essayin').inputValue() === '', '下一题不继承上一题作答');
    await page.locator('.essayin').fill(i === 0 ? '测试作答 1 初稿' : '测试作答 ' + (i + 1));
    if (i === 0){
      await page.locator('.essayin').fill('测试作答 1 修改稿');
      check(await page.locator('.essayin').isEditable(), '交卷后模式主观题草稿可二次修改');
    }
    await page.locator('button[data-nav-run="1"]').click();
    await page.waitForTimeout(300);
  }
  check((await page.locator('body').innerText()).includes('交卷后自评'), '交卷后进入主观题自评');
  check(await page.evaluate(k => (sess && sess.answers && sess.answers[k] && sess.answers[k].text || '').includes('修改稿'), firstSubKey), '主观题按最后一次修改稿进入自评');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(300);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-act="resumeexam"]').click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('交卷后自评'), '自评阶段刷新后可恢复');
  for (let i = 0; i < 4; i++) {
    const pts = await page.locator('input[name="gradepoint"]').count();
    if (pts){
      for (let j = 0; j < pts; j++) await page.locator('input[name="gradepoint"]').nth(j).check();
      check((await page.locator('#gradecov').innerText()) !== '0%', '自评覆盖率实时更新');
      if (pts > 1){
        await page.locator('input[name="gradepoint"]').nth(pts - 1).uncheck();
        check((await page.locator('#gradecov').innerText()) !== '100%', '取消勾选后覆盖率下降');
        await page.locator('input[name="gradepoint"]').nth(pts - 1).check();
      }
    }
    await page.locator('[data-act="gradeself"]').click();
    await page.waitForTimeout(300);
  }
  check((await page.locator('body').innerText()).includes('试卷结构'), '自评后生成最终报告');
  current.shots.push(await shot(page, '29-exam-deferred-grade'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 19. 习概题库与模考 */
await test('习概题库与模考', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="xigai"]').click();
  await page.waitForTimeout(300);
  const home = await page.locator('body').innerText();
  check(home.includes('习近平新时代'), '能切换到习概课程');
  check(home.includes('185 题'), '习概显示 185 题');
  await page.locator('button.mode[data-mode="seq"]').click();
  await page.waitForTimeout(250);
  check((await page.locator('body').innerText()).includes('第一讲 新的飞跃'), '章节标题含讲次和主题');
  current.shots.push(await shot(page, '31-xigai-seq'));
  await page.locator('nav button[data-nav="home"]').click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(250);
  const typeBody = await page.locator('body').innerText();
  check(!typeBody.includes('· 0'), '不显示数量为 0 的题型');
  check(typeBody.includes('真题 · 10'), '显示习概往年真题');
  check(typeBody.includes('材料 ·'), '材料题可单独选择');
  check(typeBody.includes('论述 ·'), '论述题可单独选择');
  current.shots.push(await shot(page, '30-xigai-type'));
  await page.locator('[data-picktype="material"]').click();
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(300);
  check(await page.evaluate(() => sess.list.every(q => q.kind === 'material')), '材料题专项只抽材料题');
  check(await page.evaluate(() => sess.list.every(q => (q.material.match(/来源：/g) || []).length >= 3 && !q.material.includes('某') && q.subquestions.length >= 1)), '材料题含三段/逐段出处/第二小问');
  await page.locator('.matacc summary').first().click();
  await page.waitForTimeout(150);
  const materialBody = await page.locator('body').innerText();
  check(materialBody.includes('材料三') && materialBody.includes('来源：') && materialBody.includes('结合材料回答'), '材料题格式在界面可见（展开后）');
  current.shots.push(await shot(page, '32-material-q1q2'));
  check(await page.evaluate(() => getComputedStyle(document.querySelector('.mat-body')).whiteSpace === 'pre-wrap'), '材料换行生效');
  await page.locator('[data-act="reveal"]').click();
  await page.waitForTimeout(250);
  const answerBody = await page.locator('body').innerText();
  check(answerBody.includes('第1问：') && answerBody.includes('第2问：'), '参考答案按两问分开');
  current.shots.push(await shot(page, '33-material-answers'));
  await page.locator('nav button[data-nav="home"]').click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="exam"]').click();
  await page.waitForTimeout(250);
  const pick = await page.locator('body').innerText();
  check(pick.includes('60 分'), '习概模考显示 60 分');
  await page.locator('[data-act="customexam"]').click();
  await page.waitForTimeout(200);
  check(await page.locator('[name="ce-n-material"]').count() === 1, '自定义卷型可单独设置材料题');
  check(await page.locator('[name="ce-n-essay"]').count() === 1, '自定义卷型可单独设置论述题');
  await page.locator('[data-close="1"]').last().click();
  await page.waitForTimeout(200);
  await page.locator('[data-start="exam"]').click();
  await page.waitForTimeout(250);
  check(await page.locator('input[name="shortpick"]').count() === 4, '先展示 4 道简答');
  await page.locator('input[name="shortpick"]').nth(0).check();
  await page.locator('input[name="shortpick"]').nth(1).check();
  await page.locator('[data-act="startpickedexam"]').click();
  await page.waitForTimeout(350);
  const info = await page.evaluate(() => ({
    n: sess.list.length,
    types: [...new Set(sess.list.map(q => q.type))],
    sections: sess.sections.map(s => ({ n: s.n, pts: s.pts, cap: s.cap })),
    hasTextarea: !!document.querySelector('.essayin')
  }));
  check(info.n === 4, '习概模考 4 题');
  check(info.types.length === 1 && info.types[0] === 'short', '全部为简答/材料/论述');
  check(info.sections.length === 3, '三部分');
  check(info.hasTextarea, '有作答输入框');
  current.shots.push(await shot(page, '26-xigai-exam'));
  await page.locator('[data-act="reveal"]').click();
  await page.waitForTimeout(300);
  const points = await page.locator('input[name="point"]').count();
  check(points > 0, '有分点勾选');
  for (let i = 0; i < points; i++) await page.locator('input[name="point"]').nth(i).check();
  const covText = await page.locator('#pointcov').innerText();
  check(/%$/.test(covText), '覆盖率实时显示');
  await page.locator('[data-act="selfpoints"]').click();
  await page.waitForTimeout(300);
  const self = await page.evaluate(() => {
    const q = sess.list[0];
    return sess.answers[q.key] || null;
  });
  check(!!self && typeof self.coverage === 'number' && Array.isArray(self.points), '分点自评写入作答');
  current.shots.push(await shot(page, '27-xigai-points'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 18. 移动端布局 */
await test('移动端 390x844', async () => {
  const { context, page, errors } = await open({
    seed: baseStore({ q: qMap(QMB_IDS, 3) }),
    viewport: { width: 390, height: 844 }, mobile: true
  });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 1, '无横向溢出（' + overflow + 'px）');
  current.shots.push(await shot(page, '13-mobile-home'));
  await page.locator('button').filter({ hasText: '刷题' }).last().click();
  await page.waitForTimeout(300);
  const body = await page.locator('body').innerText();
  check(body.includes('刷题') || body.includes('选择模式'), '移动端进入刷题');
  current.shots.push(await shot(page, '14-mobile-practice'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 8. 导出存档码 */
await test('导出存档码', async () => {
  const { context, page, errors } = await open({ seed: baseStore({ q: qMap(QMB_IDS, 2) }) });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('button').filter({ hasText: '我的' }).last().click();
  await page.waitForTimeout(300);
  await page.locator('[data-act="export"]').click();
  await page.waitForTimeout(250);
  const code = await page.locator('#expCode').inputValue();
  check(code.startsWith('QMB2-'), '存档码以 QMB2- 开头');
  check(code.length > 100, '存档码非空');
  current.shots.push(await shot(page, '15-export-code'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 18. 微信本地文件等禁用 localStorage 的场景：页面必须仍能打开 */
await test('禁用本地存储时仍可打开', async () => {
  const context = await browser.newContext({ viewport: { width: 900, height: 800 } });
  await context.addInitScript(() => {
    const fail = () => { throw new DOMException('denied', 'SecurityError'); };
    for (const k of ['getItem', 'setItem', 'removeItem', 'clear', 'key']) Storage.prototype[k] = fail;
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  current.context = context; current.page = page;
  await page.goto(pathToFileURL(HTML).href, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  check((await page.locator('#app').innerText()).length > 50, '禁用存储时仍有页面内容');
  check((await page.locator('#app').innerText()).includes('当前环境禁止本地存储'), '禁用存储时给出提示');
  await page.locator('[data-act="startnow"]').click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('刷题模式'), '禁用存储时仍能进入首页');
  check((await page.locator('body').innerText()).includes('AI') || (await page.locator('body').innerText()).includes('人工智能'), '禁用存储时课程正常');
  check(errors.length === 0, '禁用存储时无 JS 错误: ' + errors.join(' | '));
});


/* 19. 知识卡：全章卡片 + 例题入口 */
await test('知识卡与例题入口', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('nav button[data-nav="practice"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('[data-act="knowledge"]').count() > 0, '刷题前有知识卡入口');
  check(await page.locator('.kn-tools .kn-tool').count() === 2, '知识卡与例题两个入口并排');
  const toolsText = await page.locator('.kn-tools').innerText();
  check(toolsText.includes('先看各章知识卡') && toolsText.includes('先刷各章例题'), '各章入口文案正确');
  check(toolsText.includes('91 道'), '各章例题入口显示 91 道');
  check(await page.evaluate(() => {
    const tools = document.querySelector('.kn-tools');
    const card = document.querySelector('#app .card');
    return !!(tools && card && (card.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING));
  }), '两个入口位于刷题卡下方');
  await page.locator('[data-pickdir="c1"]').click();
  await page.waitForTimeout(250);
  const c1Tools = await page.locator('.kn-tools').innerText();
  check(c1Tools.includes('先看本章知识卡') && c1Tools.includes('先刷本章例题'), '选方向后入口收窄为本章');
  check(c1Tools.includes('5 道'), '本章例题入口显示 5 道');
  await page.locator('[data-pickdir=""]').click();
  await page.waitForTimeout(250);

  await page.locator('.kn-tools [data-act="knowledge"]').click();
  await page.waitForTimeout(300);
  const modal = page.locator('.sheetmodal');
  const txt = await modal.innerText();
  check(txt.includes('易错提醒'), '知识卡含易错提醒');
  check(await page.locator('.kn-card').count() >= 20, '知识卡有足够卡片');
  check(txt.includes('本章例题'), '知识卡收录例题入口');
  await page.locator('.sheetmodal [data-close="1"]').last().click();
  await page.waitForTimeout(200);

  await page.locator('.kn-tools [data-act="knowledge-examples"]').click();
  await page.waitForTimeout(450);
  check(await page.evaluate(() => !!(sess && sess.list.length === 91 && sess.list.every(q => q.example))), '各章例题入口集中练 91 道例题');
  check(await page.evaluate(() => sess.seqKey === ''), '例题集中练不写日常顺序进度');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 20. 答题记录：颜色、倒序、折叠与历史答案 */
await test('答题记录颜色与默认折叠', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="single"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(400);
  const ans = await page.evaluate(() => sess.list[0].answer[0]);
  await page.locator(`[data-opt="${ans}"]`).click();
  await page.waitForTimeout(350);
  check(await page.locator('.histbox').count() === 1, '笔记下方出现答题记录');
  check(await page.locator('.histitem.ok').count() === 1, '答对显示绿色条目');
  check(await page.locator('.histitem.ok[open]').count() === 0, '绿色条目默认折叠');
  const firstText = await page.locator('.histbox').innerText();
  check(firstText.includes('今天') || firstText.includes('昨天'), '显示相对日期');
  await page.locator('[data-nav-run="1"]').click();
  await page.waitForTimeout(300);
  const wrongAns = await page.evaluate(() => { const q = sess.list[sess.i]; return 'ABCD'.split('').find(x => x !== q.answer[0]); });
  await page.locator(`[data-opt="${wrongAns}"]`).click();
  await page.waitForTimeout(350);
  check(await page.locator('.histitem.bad').count() === 1, '答错显示红色条目');
  check(await page.locator('.histitem.bad[open]').count() === 1, '红色条目默认展开');
  check((await page.locator('.histitem.bad').innerText()).includes('你的答案'), '展开显示历史答案');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 21. 专注模式 + 顶栏文字/偏好 */
await test('专注模式与顶栏文字', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="single"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(400);
  check((await page.locator('.tb-txt').allTextContents()).includes('专注'), '刷题顶栏有“专注”文字');
  check(await page.locator('#btnFocus').isVisible(), '专注按钮可见');
  check(await page.locator('#focusPrompt').isVisible(), '进入答题出现可点击专注引导');
  await page.locator('[data-act="focus-enter"]').click();
  await page.waitForTimeout(500);
  check(await page.evaluate(() => document.body.classList.contains('focus-mode')), '点击引导进入专注模式');
  check(await page.evaluate(() => getComputedStyle(document.querySelector('header')).display === 'none'), '专注时隐藏顶栏');
  check(await page.locator('#focusHandle').isVisible(), '专注时保留右上角显示导航按钮');
  check(await page.evaluate(() => { const h = document.querySelector('#focusHandle'), a = document.querySelector('#app .qhead'); return h.getBoundingClientRect().bottom <= a.getBoundingClientRect().top + 1; }), '显示导航避让题目标签');
  await page.evaluate(() => openKnowledge('c1'));
  await page.waitForTimeout(300);
  check(await page.locator('.sheetmodal').count() === 1, '专注中可打开知识卡');
  check(await page.evaluate(() => {
    const h = document.querySelector('#focusHandle'), md = document.querySelector('.modal'), r = h.getBoundingClientRect();
    return Number(getComputedStyle(h).zIndex) < Number(getComputedStyle(md).zIndex) && md.contains(document.elementFromPoint(r.x + 8, r.y + 8));
  }), '知识卡打开时显示导航被遮罩层覆盖（虚化）');
  await page.locator('.sheetmodal [data-close="1"]').last().click();
  await page.waitForTimeout(200);
  await page.locator('#focusHandle').click();
  await page.waitForTimeout(350);
  check(await page.evaluate(() => getComputedStyle(document.querySelector('header')).display !== 'none'), '点把手恢复顶栏');
  // 再次进入答题，专注引导应重新出现
  await page.evaluate(() => { savePracticeSession(); sess = null; go('home'); state.pickMode = 'type'; go('practice'); });
  await page.waitForTimeout(450);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(450);
  check(await page.locator('#focusPrompt').isVisible(), '每次重新进入答题都会再次出现专注引导');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 22. 标签筛选 + 跨课程检索 */
await test('标签筛选与跨课程检索', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('#btnSearch').click();
  await page.waitForTimeout(300);
  const tags = page.locator('[data-act="searchtag"]');
  check(await tags.count() > 0, '显示标签筛选');
  await tags.filter({ hasText: '例题' }).first().click();
  await page.waitForTimeout(350);
  const res = await page.locator('#searchResults').innerText();
  check(res.includes('找到'), '标签筛选产生结果');
  await page.locator('#searchScope').selectOption('all');
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('全部课程'), '可切换全部课程');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 23. 习概默认闪记 + 材料折叠 */
await test('习概默认闪记与材料折叠', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="xigai"]').first().click();
  await page.waitForTimeout(300);
  await page.locator('nav button[data-nav="practice"]').click();
  await page.waitForTimeout(300);
  check((await page.locator('#app').innerText()).includes('闪记模式'), '习概默认进入闪记模式');
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="material"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(500);
  check(await page.locator('.matacc').count() > 0, '材料默认折叠');
  check(await page.locator('.mat-body').isVisible() === false, '折叠时材料正文隐藏');
  await page.locator('.matacc summary').first().click();
  await page.waitForTimeout(200);
  check(await page.locator('.mat-body').isVisible() === true, '展开后可见材料');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 24. 启动默认第一课程 + 课程顺序恢复默认 */
await test('启动默认第一课程与恢复默认顺序', async () => {
  const { context, page, errors } = await open({ seed: baseStore({ course: 'qmb' }) });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.waitForTimeout(400);
  check(await page.evaluate(() => S.course) === 'ai-cs-a', '没有进行中会话时自动选第一顺位课程');
  await page.locator('nav button[data-nav="me"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-act="courseorder"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-act="courseorder-reset"]').click();
  await page.waitForTimeout(300);
  check(await page.evaluate(() => COURSES[0].id) === 'ai-cs-a', '恢复默认顺序后第一位是人工智能 A');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 25. KaTeX 公式渲染：详情、例题答题后解析 */
await test('公式渲染：检索详情与例题解析', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('#btnSearch').click();
  await page.waitForTimeout(250);
  await page.locator('#searchInput').fill('xrightarrow');
  await page.waitForTimeout(500);
  await page.locator('[data-act="searchdetail"]').first().click();
  await page.waitForTimeout(600);
  const modalText = await page.locator('.sheetmodal').innerText();
  check(await page.locator('.sheetmodal .katex').count() > 0, '详情公式由 KaTeX 渲染');
  check(!modalText.includes('\\xrightarrow') && !modalText.includes('\\text{'), '详情无原始 LaTeX 命令');
  current.shots.push(await shot(page, '34-katex-detail'));
  await page.locator('.sheetmodal [data-close="1"]').last().click();
  await page.waitForTimeout(250);
  await page.locator('nav button[data-nav="practice"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-act="knowledge"]').click();
  await page.waitForTimeout(400);
  await page.locator('[data-act="knowledge-examples"][data-dir="c1"]').click();
  await page.waitForTimeout(500);
  check(await page.evaluate(() => !!(sess && sess.list.length && sess.list.every(q => q.example))), '先刷例题进入例题列表');
  check(await page.evaluate(() => !!(sess && sess.list[0] && sess.list[0].exampleOnly)), '已移出日常池的例题仍可从知识卡集中练');
  await page.locator('[data-act="reveal"]').click();
  await page.waitForTimeout(700);
  const ansText = await page.locator('#app').innerText();
  check(await page.locator('#app .katex').count() > 0, '例题答题后解析公式由 KaTeX 渲染');
  check(!ansText.includes('\\rightarrow') && !ansText.includes('\\text{'), '例题解析无原始 LaTeX 命令');
  current.shots.push(await shot(page, '35-katex-example'));
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 26. 检索页：最近搜索替代硬编码热搜；标签匹配为分段控件 */
await test('检索历史与标签逻辑控件', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('#btnSearch').click();
  await page.waitForTimeout(300);
  check(await page.locator('.searchhint').count() === 0, '不再显示硬编码热搜');
  check(await page.locator('.hist-chip').count() === 0, '没有历史时不显示最近搜索');
  check(await page.locator('.segmented .seg').count() === 2, '标签匹配方式为分段控件');
  check(await page.locator('.segmented .seg.on').innerText() === '任一标签', '默认任一标签');
  await page.locator('#searchInput').fill('KNN');
  await page.locator('[data-act="searchgo"]').click();
  await page.waitForTimeout(450);
  check((await page.locator('.hist-chip').allTextContents()).includes('KNN'), '搜索后写入最近搜索');
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.locator('#btnSearch').click();
  await page.waitForTimeout(300);
  check((await page.locator('.hist-chip').allTextContents()).includes('KNN'), '最近搜索跨刷新保留');
  await page.locator('[data-act="searchhistoryclear"]').click();
  await page.waitForTimeout(250);
  check(await page.locator('.hist-chip').count() === 0, '可清空最近搜索');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 27. 顶栏文字开关：视觉状态 + toast 居中不漂移 */
await test('顶栏文字开关与提示居中', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('nav button[data-nav="me"]').click();
  await page.waitForTimeout(350);
  const sw = page.locator('[data-toggle="tbLabels"]');
  await sw.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  check((await sw.getAttribute('class')).includes('on'), '默认顶栏文字为开');
  await sw.click();
  await page.waitForTimeout(80);
  check(!(await sw.getAttribute('class')).includes('on'), '关闭后开关视觉变为关');
  check(await page.evaluate(() => document.body.classList.contains('tb-no-labels')), '关闭后顶栏文字隐藏');
  const t1 = await page.evaluate(() => { const t = document.querySelector('.toast'); const r = t.getBoundingClientRect(); return { text: t.innerText, cx: r.left + r.width / 2, vw: innerWidth }; });
  check(t1.text === '顶栏文字已关闭', '提示文字正确');
  check(Math.abs(t1.cx - t1.vw / 2) < 2, '提示初始位置居中，不漂移');
  await sw.click();
  await page.waitForTimeout(250);
  check((await sw.getAttribute('class')).includes('on'), '再次打开开关视觉恢复为开');
  check(!(await page.evaluate(() => document.body.classList.contains('tb-no-labels'))), '顶栏文字恢复显示');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 28. 答题日志：三态筛选 + 单题视图统一 */
await test('答题日志三态与单题视图统一', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const keys = await page.evaluate(() => {
    const q = ALLQ.find(x => x.type === 'multi' && x.course === 'ai-cs-a');
    S.history = [
      { at: Date.now() - 1000 * 60 * 60 * 24 * 5, id: q.key, course: q.course, ok: false, sec: 20, mode: 'seq', answer: { picked: [q.answer[0]] } },
      { at: Date.now() - 1000 * 60 * 60 * 24 * 2, id: q.key, course: q.course, ok: true, sec: 15, mode: 'seq', answer: { picked: q.answer.slice() } }
    ];
    save(true);
    go('history');
    return q.key;
  });
  await page.waitForTimeout(400);
  const rows = await page.locator('[data-hist]').allInnerTexts();
  check(rows.some(x => x.includes('部分正确')), '部分正确在日志中显示为三态');
  const oldDate = rows.find(x => x.includes('部分正确')) || '';
  check(oldDate.includes('11月') || oldDate.includes('12月') || /\d+月\d+日/.test(oldDate), '日志使用统一相对/日期格式');
  await page.locator('#histresult').selectOption('warn');
  await page.waitForTimeout(300);
  check(await page.locator('[data-hist]').count() === 1, '可按部分正确筛选');
  await page.locator('[data-hist]').first().click();
  await page.waitForTimeout(300);
  const mtxt = await page.locator('.sheetmodal').innerText();
  check(mtxt.includes('本题作答记录'), '日志点击打开统一的本题作答记录');
  check(!mtxt.includes('题目作答时间线'), '不再出现旧的时间线视图');
  check(await page.locator('.sheetmodal .histbox').count() === 1, '单题视图与笔记下方同源');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 29. 存档合并继承答题历史 */
await test('存档合并继承答题历史', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const r = await page.evaluate(() => {
    const q = ALLQ.find(x => x.type === 'single' && x.course === 'ai-cs-a');
    S.history = [{ at: 1700000000000, id: q.key, course: q.course, ok: true, sec: 5, mode: 'seq', answer: { picked: [q.answer[0]] } }];
    const incoming = {
      history: [
        { at: 1700000000000, id: q.key, course: q.course, ok: true, sec: 5, mode: 'seq', answer: { picked: [q.answer[0]] } },
        { at: 1700000001000, id: q.key, course: q.course, ok: false, sec: 8, mode: 'seq', answer: { picked: [q.answer[0] === 'A' ? 'B' : 'A'] } }
      ]
    };
    const rep = mergeStore(incoming);
    return { n: S.history.length, added: rep.historyNew, sorted: S.history[0].at <= S.history[S.history.length - 1].at };
  });
  check(r.n === 2, '合并导入并入新历史且去重');
  check(r.added === 1, '报告新增历史条数');
  check(r.sorted, '历史按时间排序');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 30. 刷错题：再答对几次移出错题本提示 */
await test('错题本再答对移出提示', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.evaluate(() => {
    const q = ALLQ.find(x => x.type === 'single' && x.course === 'ai-cs-a');
    S.wrong[q.key] = { n: 1, s: 1 };
    save(true);
    S.course = 'ai-cs-a';
    sess = makeSession('wrong', { count: 5 });
    view = 'run';
    renderRun(); chrome();
  });
  await page.waitForTimeout(400);
  let body = await page.locator('body').innerText();
  check(body.includes('错题本连对 1/3') && body.includes('再答对 2 次移出'), '刷错题时提示再答对次数');
  const ans = await page.evaluate(() => sess.list[0].answer[0]);
  await page.locator(`[data-opt="${ans}"]`).click();
  await page.waitForTimeout(400);
  body = await page.locator('body').innerText();
  check(body.includes('已连对 2/3') && body.includes('再答对 1 次移出'), '答对后提示更新为还剩 1 次');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 31. 填空：将本次填写记为正确 + 历史比对 */
await test('填空人工认可与历史比对', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('button.mode[data-mode="type"]').click();
  await page.waitForTimeout(200);
  await page.locator('[data-picktype="fill"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-start="type"]').click();
  await page.waitForTimeout(450);
  await page.evaluate(() => { const q = ALLQ.find(x => x.id === 'c6-047'); sess.list = [q]; sess.i = 0; renderRun(); chrome(); });
  await page.waitForTimeout(250);
  const n = await page.locator('.fillin').count();
  for (let i = 0; i < n; i++) await page.locator('.fillin').nth(i).fill('人工认可测试答案');
  await page.locator('[data-act="submitfill"]').click();
  await page.waitForTimeout(450);
  check(await page.locator('[data-act="fillaccept"]').count() === 1, '错判的填空出现“记为正确”按钮');
  await page.locator('[data-act="fillaccept"]').click();
  await page.waitForTimeout(500);
  check(await page.locator('[data-act="fillaccept"]').count() === 0, '标记后按钮消失');
  const st = await page.evaluate(() => {
    const q = sess.list[0], resp = sess.answers[q.key];
    return { key: q.key, correct: sess.correct[q.key], hist: (S.history || []).filter(e => e.id === q.key && e.override).length, wrong: !!S.wrong[q.key], again: gradeFill(q, resp).ok, manual: gradeFill(q, resp).manual };
  });
  check(st.key && st.hist === 1, '答题日志写入人工认可标记');
  check(st.correct && !st.wrong, '当前作答纠正为正确并移出错题本');
  check(st.again && st.manual, '后续相同填写按历史记录自动判对');
  check(await page.locator('#app .blank.manual').count() > 0, '人工认可的空显示为黄色');
  check(await page.locator('#app .blank.bad').count() === 0, '人工认可后题干不再保留红色误判空');
  check((await page.locator('.histbox').innerText()).includes('人工认可'), '本题作答记录标注人工认可');
  const multi = await page.evaluate(() => {
    const q = sess.list[0], base = sess.answers[q.key];
    const v1 = base.map(v => String(v) + '甲');
    const v2 = base.map(v => String(v) + '乙');
    S.history.push({ at: Date.now() + 10, id: q.key, course: q.course, ok: true, override: true, mode: 'seq', answer: { values: v1 } });
    S.history.push({ at: Date.now() + 20, id: q.key, course: q.course, ok: true, override: true, mode: 'seq', answer: { values: v2 } });
    return { one: gradeFill(q, v1).ok, two: gradeFill(q, v2).ok, bad: gradeFill(q, base.map(v => String(v) + '丙')).ok, accepted: (S.history || []).filter(e => e.id === q.key && e.override).length };
  });
  check(multi.one && multi.two, '同一题允许多个不同的人工认可写法');
  check(!multi.bad, '未标记的第三种写法仍然判错');
  check(multi.accepted >= 3, '多次人工标注都保留在答题历史');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 32. 存档合并继承笔记 / 背诵调度 / 间隔复习 */
await test('存档合并继承笔记与复习调度', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const r = await page.evaluate(() => {
    const q = ALLQ.find(x => x.type === 'single' && x.course === 'ai-cs-a');
    S.notes[q.key] = '本机已有笔记';
    S.recite[q.key] = { n: 1, due: 100, mastery: 1 };
    S.spacing[q.key] = { n: 1, last: 100, due: 200 };
    const incoming = {
      notes: { [q.key]: '旧设备不同笔记', importedOnlyNote: '新设备笔记' },
      recite: { [q.key]: { n: 3, due: 300, mastery: 2 } },
      spacing: { [q.key]: { n: 4, last: 400, due: 500 } }
    };
    const rep = mergeStore(incoming);
    return {
      localNote: S.notes[q.key], importedNote: S.notes.importedOnlyNote,
      reciteN: S.recite[q.key].n, spacingN: S.spacing[q.key].n,
      notesNew: rep.notesNew, conflicts: rep.notesConflict
    };
  });
  check(r.localNote === '本机已有笔记', '同题笔记冲突时保留本机');
  check(r.importedNote === '新设备笔记', '本机没有的笔记会继承');
  check(r.reciteN === 3, '背诵调度取复习次数更多的记录');
  check(r.spacingN === 4, '间隔复习取复习次数更多的记录');
  check(r.notesNew === 1 && r.conflicts === 1, '笔记继承/冲突计数正确');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 33. 数字空格：样式、符号条、安全表达式 */
await test('数字空格符号条与表达式求值', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const evalOk = await page.evaluate(() => ({
    mul: blankOk('3×3', ['9'], 'number'),
    root: blankOk('√25', ['5'], 'number'),
    mixed: blankOk('2²', ['4'], 'number'),
    textReject: !blankOk('9.0', ['9'], 'text'),
    exactNumber: blankOk('9.0', ['9'], 'number'),
    dimensionExact: blankOk('24×24', ['24×24'], 'number', false),
    dimensionReject: !blankOk('576', ['24×24'], 'number', false)
  }));
  check(Object.values(evalOk).every(Boolean), '安全表达式/类型判定覆盖乘号、根号、平方、精确匹配');
  await page.evaluate(() => {
    const q = BY_KEY['ai-cs-a/c5-189'];
    S.course = 'ai-cs-a';
    sess = { mode: 'type', course: 'ai-cs-a', list: [q], i: 0, answers: {}, picked: {}, correct: {}, score: {}, drafts: {}, fillDrafts: {}, pointSel: {}, started: Date.now(), t0: Date.now() };
    view = 'run'; render(); chrome();
  });
  await page.waitForTimeout(350);
  check(await page.locator('.fillin.num').count() === 1, '数值空格有专属样式');
  await page.locator('.fillin.num').fill('2');
  await page.locator('.fillin.num').focus();
  await page.waitForTimeout(250);
  check(await page.locator('#mathBar').isVisible(), '聚焦数值空格显示符号条');
  await page.locator('[data-math="²"]').click();
  await page.waitForTimeout(200);
  check((await page.locator('.fillin.num').inputValue()) === '2²', '符号插入到数值空格');
  await page.locator('[data-act="submitfill"]').click();
  await page.waitForTimeout(450);
  check(await page.evaluate(() => sess.correct[sess.list[0].key] === true), '2² 按表达式判定为 4');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});


/* 34. 方向屏蔽：默认 Office、范围置灰、可练题量 */
await test('方向屏蔽 Office 与设置恢复', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('可练 ' + AI_DAILY + ' / 共 ' + AI_TOTAL), '首页显示可练/共');
  await page.locator('nav button[data-nav="practice"]').click();
  await page.waitForTimeout(300);
  const officeChip = page.locator('[data-pickdir="c12"]');
  check(await officeChip.count() === 1, 'Office 方向仍显示');
  check((await officeChip.getAttribute('class')).includes('dir-hidden'), 'Office 方向置灰');
  check((await page.locator('body').innerText()).includes(String(AI_DAILY)), '范围总题量排除 Office');
  await page.locator('[data-start="seq"]').click();
  await page.waitForTimeout(400);
  check(await page.evaluate(() => sess.list.every(q => q.dir !== 'c12')), '顺序刷题不抽 Office');
  await page.evaluate(() => go('me'));
  await page.waitForTimeout(300);
  const sw = page.locator('[data-toggle-dir="c12"]');
  await sw.scrollIntoViewIfNeeded();
  check(!(await sw.getAttribute('class')).includes('on'), 'Office 默认关闭“参与练习”');
  await sw.click();
  await page.waitForTimeout(350);
  check((await sw.getAttribute('class')).includes('on'), '恢复 Office 后开关变开');
  await page.evaluate(() => go('home'));
  await page.waitForTimeout(300);
  check((await page.locator('body').innerText()).includes('可练 ' + AI_DAILY_WITH_OFFICE + ' / 共 ' + AI_TOTAL), '恢复后首页可练题量恢复（仍排除 88 道非真题例题）');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 35. 错题/收藏界面提示 + 抽题排除 */
await test('错题收藏屏蔽提示', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.evaluate(() => {
    S.course = 'ai-cs-a';
    const q1 = ALLQ.find(q => q.course === 'ai-cs-a' && q.dir === 'c12');
    const q2 = ALLQ.find(q => q.course === 'ai-cs-a' && q.dir !== 'c12');
    S.wrong[q1.key] = { n: 1, s: 0 }; S.wrong[q2.key] = { n: 1, s: 0 };
    save(true);
    go('wrong');
  });
  await page.waitForTimeout(350);
  const body = await page.locator('body').innerText();
  check(body.includes('属于被屏蔽方向'), '错题本显示屏蔽提示');
  check(body.includes('已屏蔽方向'), '错题清单标注屏蔽方向');
  const sessDirs = await page.evaluate(() => { sess = makeSession('wrong', { count: 20 }); return sess.list.map(q => q.dir); });
  check(!sessDirs.includes('c12'), '错题模式抽题排除 Office');
  await page.evaluate(() => { go('practice'); state.pickMode = 'wrong'; render(); });
  await page.waitForTimeout(300);
  check((await page.locator('#app').innerText()).includes('已排除 1 道被屏蔽方向的错题'), '错题选择页提示排除数量');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 36. 检索全选：第一次屏蔽，第二次强制全选 */
await test('检索全选屏蔽与强制全选', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  await page.locator('[data-course="ai-cs-a"]').first().click();
  await page.waitForTimeout(250);
  await page.locator('#btnSearch').click();
  await page.waitForTimeout(250);
  await page.locator('#searchInput').fill('Office');
  await page.waitForTimeout(500);
  const total = await page.evaluate(() => searchAll().length);
  check(total > 0, '检索到 Office 结果');
  await page.locator('[data-act="searchpracticeall"]').click();
  await page.waitForTimeout(350);
  check(await page.evaluate(() => view === 'search'), '第一次全选不直接开始练习');
  check((await page.locator('[data-act="searchpracticeall"]').innerText()).includes('强制全选'), '第一次后按钮提示强制全选');
  await page.locator('[data-act="searchpracticeall"]').click();
  await page.waitForTimeout(400);
  check(await page.evaluate(() => view === 'run' && sess.list.length > 0), '第二次强制全选可开始练习');
  check(await page.evaluate(() => sess.list.some(q => q.dir === 'c12')), '第二次包含被屏蔽方向');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

/* 37. 模考抽题遵守方向屏蔽与伪方向排除 */
await test('模考抽题排除屏蔽方向与伪方向', async () => {
  const { context, page, errors } = await open({ seed: baseStore() });
  current.context = context; current.page = page;
  await goto(page, pathToFileURL(HTML).href);
  const res = await page.evaluate(() => {
    S.course = 'ai-cs-a'; save(true);
    const hidden = buildExam({ blueprint: [{ type: 'single', n: 5, dirs: ['c12'] }] });
    const normal = buildExam({ blueprint: [{ type: 'single', n: 5 }] });
    S.course = 'qmb';
    const dq = buildExam({ blueprint: [{ type: 'single', n: 5, dirs: ['dq'] }] });
    return {
      hiddenN: hidden.list.length,
      normalDirs: normal.list.map(q => q.dir),
      dqN: dq.list.length
    };
  });
  check(res.hiddenN === 0, '自定义卷型指定被屏蔽方向时抽不到题');
  check(!res.normalDirs.includes('c12'), '自定义卷型普通抽题不含 Office');
  check(res.dqN === 0, '模考不抽伪方向 dq');
  // 屏蔽其他方向后，模考同样不再抽到该方向
  const res2 = await page.evaluate(() => {
    S.course = 'ai-cs-a';
    S.set.hiddenDirs = { 'ai-cs-a': ['c12', 'c1'] };
    save(true);
    const r = buildExam({ blueprint: [{ type: 'single', n: 8 }] });
    return r.list.map(q => q.dir);
  });
  check(!res2.includes('c12') && !res2.includes('c1'), '屏蔽其他方向后模考同步排除');
  const weakRes = await page.evaluate(() => {
    S.course = 'ai-cs-a';
    S.set.hiddenDirs = { 'ai-cs-a': ['c12'] };
    const c = curCourse();
    const q = ALLQ.find(x => x.course === 'ai-cs-a' && x.dir === 'c12');
    S.q[q.key] = { a: 5, r: 0, w: 5, s: 0, t: Date.now(), last: 'bad' };
    S.wrong[q.key] = { n: 5, s: 0 };
    save(true);
    const s = makeSession('weak', { count: 20 });
    return { n: s.list.length, hasC12: s.list.some(x => x.dir === 'c12') };
  });
  check(weakRes.n > 0 && !weakRes.hasC12, '薄弱点忽略被屏蔽方向的低正确率，仍可抽可练题');
  const shortRes = await page.evaluate(() => {
    S.course = 'xigai';
    S.set.hiddenDirs = { xigai: ['l1'] };
    save(true);
    const c = curCourse();
    const pool = examPool(c, { type: 'short', kind: 'short' });
    const bp = buildExam({ blueprint: [{ type: 'short', kind: 'short', n: 4 }] });
    return { poolHas: pool.some(q => q.dir === 'l1'), examHas: bp.list.some(q => q.dir === 'l1') };
  });
  check(!shortRes.poolHas && !shortRes.examHas, '习概 4 选 2 简答池与模考均排除被屏蔽讲次');
  check(errors.length === 0, '无 console/pageerror: ' + errors.join(' | '));
});

await browser.close();

const report = {
  run: RUN,
  html: HTML,
  browser: process.env.EDGE_PATH || 'playwright-chromium',
  passed: results.filter(r => r.ok).length,
  failed: results.filter(r => !r.ok).length,
  results,
  artifacts: OUT
};
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log('\n====================');
console.log(`结果: ${report.passed} 通过 / ${report.failed} 失败`);
console.log('产物: ' + OUT);
for (const r of results) if (!r.ok) console.log('  FAIL ' + r.name + ': ' + r.error);
process.exit(report.failed ? 1 : 0);
