/* V2.4.2 界面截图：首页、课程与幽灵、课程设置、课程库、检查更新、完整备份预览、
   幽灵引导、数据管理、空状态、方向设置、重置确认、缺课提示。
   输出：tests/screenshots/v24/ + docs/images/v24/ + README 清单 + manifest.json
   用法：node tests/browser/v24-shots.mjs */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HTML = pathToFileURL(join(ROOT, 'dist/期末大绩霸V2.4.2.html')).href;
const OUT = join(ROOT, 'tests/screenshots/v24/');
const DOCS = join(ROOT, 'docs/images/v24/');
mkdirSync(OUT, { recursive: true }); mkdirSync(DOCS, { recursive: true });
const LATEST = readFileSync(join(ROOT, 'latest.json'), 'utf8');
const browser = await launchBrowser();
const shots = [];
const wait = ms => new Promise(r => setTimeout(r, ms));

async function pageFor(vp = { width: 1280, height: 900 }, opts = {}){
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript((latestText) => {
    const orig = window.fetch;
    window.fetch = async (url, init) => {
      const u = String(url);
      if (u.endsWith('/latest.json')) return { ok: true, status: 200, text: async () => latestText };
      if (u.endsWith('/registry.json')) return { ok: true, status: 200, text: async () => JSON.stringify(DATA.registry) };
      if (u.endsWith('/packs/official/qmb.qmb-bank.json')) return { ok: true, status: 200, text: async () => '' };
      return orig ? orig(u, init) : Promise.reject(new Error('no fetch'));
    };
  }, LATEST);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto(HTML, { waitUntil: 'load' });
  await p.waitForFunction(() => typeof COURSES !== 'undefined' && typeof S !== 'undefined' && !!document.querySelector('#app') && document.querySelector('#app').children.length > 0, null, { timeout: 20000 });
  await p.waitForTimeout(700);
  if (opts.seed) await p.evaluate((s) => { Object.keys(s).forEach(k => { window[k] = s[k]; }); }, opts.seed);
  return { ctx, p };
}
async function snap(p, name, vp = { width: 1280, height: 900 }){
  const path = join(OUT, name + '.png'); await p.screenshot({ path });
  copyFileSync(path, join(DOCS, name + '.png'));
  const data = readFileSync(path); const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
  shots.push({ name: name + '.png', w, h, kb: Math.round(data.length / 1024) });
}
async function prepQmbProgress(p){
  await p.evaluate(() => {
    const qs = COURSE_MAP.qmb.qs.filter(q => q.type === 'single').slice(0, 5);
    qs.forEach((q, i) => recordAnswer(q, i !== 1, 5 + i, 'seq', [q.answer[0]], false));
    S.fav[qs[0].key] = Date.now(); S.notes[qs[1].key] = '启明杯复习笔记：注意区分七大方向。';
    createListFromKeys(qs.slice(0, 3).map(q => q.key), '启明杯冲刺 3 题', { source: 'manual', switchTo: false });
    createListFromKeys(qs.slice(2, 5).map(q => q.key), '科技百科速刷', { source: 'manual', switchTo: false });
    save(true); render();
  });
  await wait(300);
}

// 1. 首页（工数为默认课程；带少量进度与自建列表）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => {
    const c = COURSE_MAP['math-analysis'];
    const qs = c.qs.filter(q => q.type === 'judge').slice(0, 6);
    qs.forEach((q, i) => recordAnswer(q, i !== 2, 6, 'seq', [q.answer[0]], false));
    createListFromKeys(c.qs.filter(q => q.type === 'fill').slice(0, 6).map(q => q.key), '期末填空冲刺', { source: 'manual', switchTo: false });
    S.fav[qs[0].key] = Date.now();
    save(true); render();
  });
  await wait(600);
  await p.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); });
  await snap(p, 'v24-home-desktop');
  await ctx.close();
}

// 2. 课程与更多课程弹层：预装 + 本地课程 + 幽灵课程
{
  const { ctx, p } = await pageFor();
  await prepQmbProgress(p);
  await p.evaluate(() => { importBankPackage(sampleBankPackage()); save(true); uninstallCourse('qmb'); save(true); render(); });
  await wait(400);
  await p.locator('#sideCourse').click(); await wait(450);
  await snap(p, 'v24-courses');
  await ctx.close();
}

// 3. 课程设置（社区渠道包；来源/许可/SHA/导出/方向/卸载/无重置）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { installPackObject(sampleBankPackage(), { origin: 'community' }); save(true); openCourseMenu('demo-course'); });
  await wait(550);
  await snap(p, 'v24-course-menu');
  await ctx.close();
}

// 4. 课程库（官方课程 + 官方全量 + 社区示例）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { go('library'); });
  await wait(550);
  await snap(p, 'v24-library');
  await ctx.close();
}

// 5. 检查更新（手动读取 latest.json 后的结果）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { go('updates'); });
  await wait(450);
  await p.locator('[data-act="check-update"]').first().click();
  await p.waitForFunction(() => state.update && state.update.status === 'done', null, { timeout: 10000 });
  await wait(450);
  await snap(p, 'v24-updates');
  await ctx.close();
}

// 6. 完整备份导入预览（含课程包 + 缺课/合并说明）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { const qs = COURSE_MAP.qmb.qs.filter(q => q.type === 'single').slice(0, 2); qs.forEach(q => recordAnswer(q, true, 4, 'seq', [q.answer[0]], false)); save(true); });
  await wait(200);
  const backup = await p.evaluate(() => JSON.stringify(fullBackupPayload()));
  await p.evaluate((txt) => { openImportDialog(); state.import.text = txt; importParse(txt); }, backup);
  await p.waitForFunction(() => state.import && state.import.step === 'preview', null, { timeout: 40000 });
  await wait(450);
  await p.evaluate(() => {
    const b = document.querySelector('#modalRoot .modal-body');
    const pk = document.querySelector('[data-testid="preview-packs"]');
    if (b && pk){
      const br = b.getBoundingClientRect(), pr = pk.getBoundingClientRect();
      b.scrollTop += Math.max(0, pr.top - br.top - 110);
    }
  });
  await wait(300);
  await snap(p, 'v24-import-backup');
  await ctx.close();
}

// 7. 幽灵课程引导（卸载但有进度）
{
  const { ctx, p } = await pageFor();
  await prepQmbProgress(p);
  await p.evaluate(() => { uninstallCourse('qmb'); save(true); render(); });
  await wait(400);
  await p.evaluate(() => openGhostGuide('qmb'));
  await wait(500);
  await snap(p, 'v24-ghost-guide');
  await ctx.close();
}

// 8. 数据管理（我的 → 数据管理：完整备份/按课程重置/幽灵/清空全部）
{
  const { ctx, p } = await pageFor();
  await prepQmbProgress(p);
  await p.evaluate(() => { uninstallCourse('qmb'); save(true); render(); });
  await wait(350);
  await p.evaluate(() => { go('me'); });
  await wait(450);
  await p.evaluate(() => { const el = document.getElementById('dataManageCard'); if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); window.scrollBy(0, -95); });
  await wait(450);
  await snap(p, 'v24-data-manage');
  await ctx.close();
}

// 9. 删空课程后的空状态
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { for (const c of COURSES.slice()) uninstallCourse(c.id); save(true); render(); });
  await wait(500);
  await snap(p, 'v24-empty');
  await ctx.close();
}

// 10. 方向设置（从课程菜单迁入；显示方向 icon 与屏蔽状态）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { S.course = 'ai-cs-a'; clearRoundsOnScopeChange(); save(true); render(); openCourseDirSettings('ai-cs-a'); });
  await wait(500);
  await p.locator('#courseDirModal [data-toggle-dir]').nth(0).click();
  await wait(400);
  await snap(p, 'v24-direction');
  await ctx.close();
}

// 11. 单课程重置确认（数据管理入口）
{
  const { ctx, p } = await pageFor();
  await prepQmbProgress(p);
  await p.evaluate(() => { go('me'); });
  await wait(450);
  await p.evaluate(() => { const el = document.getElementById('dataManageCard'); if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' }); });
  await wait(300);
  await p.locator('[data-act="reset-course"][data-course="qmb"]').click();
  await wait(450);
  await snap(p, 'v24-reset-confirm');
  await ctx.close();
}

// 12. 导入进度存档后的缺课提示（数据保留，安装/恢复/导入引导）
{
  const { ctx, p } = await pageFor();
  await prepQmbProgress(p);
  const code = await p.evaluate(() => { uninstallCourse('qmb'); save(true); return exportCode(); });
  await p.evaluate(() => { resetCourseData('qmb', { clearLists: true }); save(true); render(); });
  await wait(300);
  await p.evaluate((txt) => { openImportDialog(); state.import.text = txt; importParse(txt); }, code);
  await p.waitForFunction(() => state.import && state.import.step === 'preview', null, { timeout: 20000 });
  await wait(300);
  await p.locator('[data-act="import-confirm"]').click();
  await p.waitForFunction(() => !!document.querySelector('#modalRoot .missing-modal'), null, { timeout: 15000 });
  await wait(500);
  await snap(p, 'v24-missing');
  await ctx.close();
}

await browser.close();
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ version: 'V2.4.2', generated: new Date().toISOString(), shots }, null, 2));
const labels = {
  'v24-home-desktop': '首页（工数为默认课程，带进度与自建列表）',
  'v24-courses': '课程与更多课程弹层（预装/本地/幽灵课程）',
  'v24-course-menu': '课程设置（社区包来源、许可、SHA、导出、方向设置、卸载）',
  'v24-library': '课程库（官方课程、官方全量、社区示例、下载全量 App）',
  'v24-updates': '检查更新（手动读取 latest.json；先导出备份提示）',
  'v24-import-backup': '完整备份导入预览（课程包 + 进度 + 缺课/覆盖说明）',
  'v24-ghost-guide': '幽灵课程引导（卸载保留进度；恢复预装/直接下载/数据管理）',
  'v24-data-manage': '数据管理（完整备份、按课程重置/清除、清空全部、课程/幽灵列表）',
  'v24-empty': '删空全部课程后的空状态（恢复预装/课程库/导入/下载全量）',
  'v24-direction': '方向设置（从课程菜单迁入；方向 icon 与至少保留一个可见方向）',
  'v24-reset-confirm': '单课程重置确认（保留列表/偏好/课程包，明确范围）',
  'v24-missing': '进度存档缺课提示（进度保留，恢复预装/直接下载/课程库/导入）',
};
const lines = [
  '# 期末大绩霸 V2.4.2 截图清单', '',
  '> 由 `node tests/browser/v24-shots.mjs` 生成；当前构建 `dist/期末大绩霸V2.4.2.html`（全量版，含全部官方课程）。V2.2.0 旧版截图保留在 [images/v21](../v21/README.md) 作为历史对照。', '',
  '| 文件 | 画面 | 尺寸 |', '| --- | --- | --- |',
  ...shots.map(s => { const base = s.name.replace(/\.png$/, ''); return `| [${s.name}](${s.name}) | ${labels[base] || base} | ${s.w}×${s.h} |`; }),
  '', `共 ${shots.length} 张；截图输出在 tests/screenshots/v24/，发布副本在 docs/images/v24/。`, '',
];
writeFileSync(join(DOCS, 'README.md'), lines.join('\n'));
console.log('shots:', shots.length);
for (const s of shots) console.log('  ' + s.name, s.w + 'x' + s.h, s.kb + 'KB');
