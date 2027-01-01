/* V2.7.0 界面截图：我的 Hub、数据/设置/工具/关于、选题、列表工作区、新增选择器、
   批量并/交、课程库、检查更新、首页、移动端我的。
   输出：tests/screenshots/v25/ + docs/images/v25/ + README 清单 + manifest.json
   用法：node tests/browser/v25-shots.mjs */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HTML = pathToFileURL(join(ROOT, 'dist/期末大绩霸V2.7.0.html')).href;
const OUT = join(ROOT, 'tests/screenshots/v25/');
const DOCS = join(ROOT, 'docs/images/v25/');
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
      return orig ? orig(u, init) : Promise.reject(new Error('no fetch'));
    };
  }, LATEST);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto(HTML, { waitUntil: 'load' });
  await p.waitForFunction(() => typeof COURSES !== 'undefined' && typeof S !== 'undefined' && !!document.querySelector('#app') && document.querySelector('#app').children.length > 0, null, { timeout: 20000 });
  await p.waitForTimeout(650);
  if (opts.course) await p.evaluate(c => { S.course = c; clearRoundsOnScopeChange(); save(true); render(); }, opts.course);
  return { ctx, p };
}
async function snap(p, name, fullPage = false){
  const path = join(OUT, name + '.png');
  await p.screenshot({ path, fullPage });
  copyFileSync(path, join(DOCS, name + '.png'));
  const data = readFileSync(path); const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
  shots.push({ name: name + '.png', w, h, kb: Math.round(data.length / 1024) });
}
async function prep(p){
  await p.evaluate(() => {
    const c = COURSE_MAP['math-analysis'];
    const qs = c.qs.filter(q => q.type === 'judge').slice(0, 6);
    qs.forEach((q, i) => recordAnswer(q, i !== 2, 6, 'seq', [q.answer[0]], false));
    S.fav[qs[0].key] = Date.now(); S.notes[qs[1].key] = '期末复习笔记：注意极限定义。';
    createListFromKeys(c.qs.slice(0, 8).map(q => q.key), '期末填空冲刺', { source: 'manual', switchTo: false });
    const ai = COURSE_MAP['ai-cs-a'];
    createListFromKeys(ai.qs.slice(0, 6).map(q => q.key), 'AI 错题冲刺', { source: 'manual', switchTo: false });
    createListFromKeys([...c.qs.slice(0, 3), ...ai.qs.slice(0, 3)].map(q => q.key), '多学科混刷', { source: 'manual', switchTo: false });
    save(true); render();
  });
  await wait(450);
}

// 1. 首页
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); });
  await wait(300); await snap(p, 'v25-home-desktop');
  await ctx.close();
}
// 2. 我的 Hub（桌面）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('me')); await wait(500);
  await snap(p, 'v25-me-hub');
  await ctx.close();
}
// 3. 我的 Hub（移动端）
{
  const { ctx, p } = await pageFor({ width: 390, height: 844 });
  await prep(p);
  await p.evaluate(() => go('me')); await wait(500);
  await snap(p, 'v25-me-mobile');
  await ctx.close();
}
// 4. 数据管理子页
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('data')); await wait(450);
  await snap(p, 'v25-data');
  await ctx.close();
}
// 5. 设置子页
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('settings')); await wait(450);
  await snap(p, 'v25-settings');
  await ctx.close();
}
// 6. 记录与工具子页
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('tools')); await wait(450);
  await snap(p, 'v25-tools');
  await ctx.close();
}
// 7. 帮助与关于子页
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('about')); await wait(450);
  await snap(p, 'v25-about');
  await ctx.close();
}
// 8. 选题页（自建列表，无默认列表）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('lists')); await wait(500);
  await snap(p, 'v25-lists');
  await ctx.close();
}
// 9. 列表工作区（编辑；筛选展开）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => { openEditor(S.lists[0].id); }); await wait(500);
  await p.locator('[data-ws-check]').nth(0).check(); await wait(250);
  await snap(p, 'v25-workspace');
  await ctx.close();
}
// 10. 新增题目选择器（连续虚拟列表 + 筛选）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => { openEditor(S.lists[0].id); }); await wait(450);
  await p.locator('[data-act="ws-add"]').click(); await wait(600);
  await p.locator('[data-ws-check]').nth(0).check(); await p.locator('[data-ws-check]').nth(1).check(); await wait(250);
  await snap(p, 'v25-picker');
  await ctx.close();
}
// 10b. 检索（共用选择器 + 全量标签）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('search')); await wait(650);
  await p.locator('[data-act="ws-tag-all"]').click(); await wait(450);
  await p.locator('#wsTagSearch').fill('IEEE754'); await wait(400);
  await p.locator('#wsTagSearch').fill(''); await wait(300);
  await snap(p, 'v25-search');
  await ctx.close();
}
// 10c. 移动端筛选浮层（默认收起 → 展开；固定查看筛选结果）
{
  const { ctx, p } = await pageFor({ width: 390, height: 844 });
  await prep(p);
  await p.evaluate(() => go('search')); await wait(650);
  await p.locator('[data-act="ws-filter-toggle"]').click(); await wait(500);
  await snap(p, 'v25-mobile-filter');
  await ctx.close();
}
// 11. 批量管理（并集/交集/删除）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('lists')); await wait(450);
  await p.locator('[data-act="lists-manage"]').click(); await wait(300);
  await p.locator('.list-select').nth(0).click(); await p.locator('.list-select').nth(1).click(); await wait(300);
  await snap(p, 'v25-batch');
  await ctx.close();
}
// 12. 课程库
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('library')); await wait(550);
  await snap(p, 'v25-library');
  await ctx.close();
}
// 13. 检查更新（读取 latest 后）
{
  const { ctx, p } = await pageFor();
  await prep(p);
  await p.evaluate(() => go('updates')); await wait(450);
  await p.locator('[data-act="check-update"]').first().click();
  await p.waitForFunction(() => state.update && state.update.status === 'done', null, { timeout: 10000 });
  await wait(400); await snap(p, 'v25-updates');
  await ctx.close();
}

const meta = { version: 'V2.7.0', generated: new Date().toISOString(), shots };
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(meta, null, 2));
writeFileSync(join(DOCS, 'manifest.json'), JSON.stringify(meta, null, 2));
const readme = [
  '# 期末大绩霸 V2.7.0 截图清单', '',
  '> 由 `node tests/browser/v25-shots.mjs` 生成；当前构建 `dist/期末大绩霸V2.7.0.html`（全量版，含全部官方课程）。旧版截图保留在 `docs/images/v24`、`docs/images/v21`、`docs/images/v2` 作为历史对照。', '',
  '| 截图 | 画面 | 尺寸 |', '|---|---|---|',
  ...shots.map(s => `| [${s.name}](${s.name}) | ${({
    'v25-home-desktop.png': '首页（工数默认课程，带进度与自建列表）',
    'v25-me-hub.png': '我的 Hub（桌面：概览 8 统计、数据与备份快捷、课程/工具/设置/关于入口）',
    'v25-me-mobile.png': '我的 Hub（移动端 390px）',
    'v25-data.png': '数据管理子页（按课程重置/清空、存档状态、兼容性说明）',
    'v25-settings.png': '设置子页（主题、深浅模式、学习偏好）',
    'v25-tools.png': '记录与工具子页（日志、知识卡、检查更新、格式说明）',
    'v25-about.png': '帮助与关于子页（帮助、反馈、折叠许可/鸣谢）',
    'v25-lists.png': '选题页（仅自建列表；卡片紧凑、铅笔改名、无快捷动作区）',
    'v25-workspace.png': '统一列表工作区（编辑；连续虚拟列表、可折叠筛选、底部操作）',
    'v25-picker.png': '添加题目选择器（筛选 + 标签搜索 + 全选/反选/确定添加）',
    'v25-search.png': '题库检索（与添加共用选择器；全量标签含内部标签）',
    'v25-mobile-filter.png': '移动端筛选浮层（默认收起；固定“查看筛选结果”）',
    'v25-batch.png': '批量管理（合并（并集）/取共同题（交集）/删除）',
    'v25-library.png': '更多课程（精简文案）',
    'v25-updates.png': '检查更新（手动读取 latest；精简提示）',
  }[s.name] || '')} | ${s.w}×${s.h} |`),
  '', '> 说明：默认列表已退场（默认练习 = 动态“全部题目”范围）；截图由真实 Chromium 渲染。'
].join('\n') + '\n';
writeFileSync(join(OUT, 'README.md'), readme);
writeFileSync(join(DOCS, 'README.md'), readme);
console.log('shots:', shots.length);
for (const s of shots) console.log(' ', s.name, s.w + 'x' + s.h, s.kb + 'KB');
await browser.close();
