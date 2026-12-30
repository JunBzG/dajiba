/* V2.2.0 界面截图：首页 4 主题、移动端、运行/专注引导、小结、列表、编辑、新建、检索、模考、我的、导入预览、旧版引导
   输出：tests/screenshots/v21/ + docs/images/v21/ + README 清单 + manifest.json */
import { launchBrowser } from './runtime.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HTML = pathToFileURL(ROOT + 'dist/期末大绩霸V2.2.0.html').href;
const OUT = ROOT + 'tests/screenshots/v21/'; const DOCS = ROOT + 'docs/images/v21/';
mkdirSync(OUT, { recursive: true }); mkdirSync(DOCS, { recursive: true });
const browser = await launchBrowser();
const shots = [];
async function pageFor(vp = { width: 1280, height: 900 }, { themeStyle = 'fresh', theme = 'light', oldGuide = false } = {}){
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
  if (oldGuide) await ctx.addInitScript(() => { localStorage.setItem('qmb_bank_v3', JSON.stringify({ v: 3, app: 'V2.0.0', bank: '多学科', course: 'ai-cs-a', q: { 'ai-cs-a/c1-001': { a: 2, r: 2, w: 0, s: 2, t: Date.now()-1000, last: 'ok' } }, wrong: {}, fav: {}, notes: {}, lists: [{ id: 'default:ai-cs-a', name: '默认练习', courseId: 'ai-cs-a', default: true, keys: ['ai-cs-a/c1-001'], createdAt: 1, updatedAt: 1 }], currentListId: 'default:ai-cs-a', currentListByCourse: { 'ai-cs-a': 'default:ai-cs-a' }, listProgress: {}, set: { theme: 'light', welcomed: true } })); });
  const p = await ctx.newPage(); await p.goto(HTML, { waitUntil: 'load' }); await p.waitForTimeout(650);
  // 截图夹具按 AI 课程取题（默认课程改为工数后需显式切回；另见默认课程测试）
  await p.evaluate(() => { if (typeof COURSE_MAP !== 'undefined' && COURSE_MAP['ai-cs-a'] && S.course !== 'ai-cs-a'){ S.course = 'ai-cs-a'; if (typeof clearRoundsOnScopeChange === 'function') clearRoundsOnScopeChange(); save(true); render(); } });
  await p.waitForTimeout(250);
  if (themeStyle !== 'fresh' || theme !== 'light') await p.evaluate(({ themeStyle, theme }) => { S.set.themeStyle = themeStyle; S.set.theme = theme; save(true); applyTheme(); render(); }, { themeStyle, theme });
  await p.waitForTimeout(300);
  return { ctx, p };
}
async function demoHome(p){
  await p.evaluate(() => {
    const c = curCourse(); const keys = defaultKeysForCourse(c).filter(k => BY_KEY[k].type === 'single').slice(0, 14);
    keys.forEach((k, i) => { const q = BY_KEY[k]; recordAnswer(q, i % 4 !== 2, 5 + (i % 3), 'seq', [q.answer[0]], false); });
    S.fav[keys[1]] = Date.now(); S.fav[keys[5]] = Date.now();
    createListFromKeys(defaultKeysForCourse(c).filter(k => BY_KEY[k].type === 'single').slice(24, 36), '考前速刷', { source: 'manual', switchTo: true, mode: 'seq' });
    setRoundSize('seq', 20); S.mode = 'seq'; S.onlyUnseen = true;
    S.scopeByCourse[S.course] = { kind: 'dynamic', id: 'all' };
    save(true); render(); startNewRound('seq');
  });
  await p.waitForTimeout(650);
  await p.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); S.set.autoNext = false; save(true); }); await p.waitForTimeout(160);
  for (let i = 0; i < 3; i++){
    const q = await p.evaluate(() => { const q = activeQ(); return q && { type: q.type, answer: q.answer, blanks: (q.blanks || []).map(b => b.accept[0]), points: (q.points || []).length }; });
    if (!q) break;
    if (q.type === 'single') await p.locator(`.opt[data-opt="${q.answer[0]}"]`).click();
    else if (q.type === 'judge') await p.locator(`.opt[data-judge="${q.answer[0]}"]`).click();
    else if (q.type === 'multi'){ for (const L of q.answer) await p.locator(`.opt[data-opt="${L}"]`).click(); await p.locator('[data-act="submit"]').click(); }
    else if (q.type === 'fill'){ const ins = p.locator('.fillin'); for (let j = 0; j < await ins.count(); j++) await ins.nth(j).fill(q.blanks[j] || ''); await p.locator('[data-act="submitfill"]').click(); }
    else { await p.locator('[data-act="submit-essay"]').click(); await p.waitForTimeout(250); if (q.points){ await p.locator('[data-act="point-expand"]').click().catch(() => {}); await p.waitForTimeout(180); const boxes = p.locator('[data-point-toggle]'); for (let j = 0; j < await boxes.count(); j++) await boxes.nth(j).check().catch(() => {}); await p.locator('[data-act="selfpoints"]').click(); } else await p.locator('[data-act="self"][data-self="1"]').first().click(); }
    await p.waitForTimeout(400);
    if (i < 2){ await p.locator('[data-nav-run="1"]').click(); await p.waitForTimeout(300); }
  }
  await p.locator('[data-act="run-back"]').click(); await p.waitForTimeout(550);
}
async function snap(p, name, vp = { width: 1280, height: 900 }){
  const path = join(OUT, name + '.png'); await p.screenshot({ path });
  copyFileSync(path, join(DOCS, name + '.png'));
  const data = readFileSync(path); const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
  shots.push({ name: name + '.png', w, h, kb: Math.round(data.length / 1024) });
}

// 4 主题首页（桌面）
for (const [style, theme, name] of [['fresh', 'light', 'v21-home-desktop-fresh-light'], ['fresh', 'dark', 'v21-home-desktop-fresh-dark'], ['editorial', 'light', 'v21-home-desktop-editorial-light'], ['editorial', 'dark', 'v21-home-desktop-editorial-dark'], ['zine', 'light', 'v21-home-desktop-zine-light']]){
  const { ctx, p } = await pageFor({ width: 1280, height: 900 }, { themeStyle: style, theme });
  await demoHome(p); await snap(p, name); await ctx.close();
}
// 移动端
for (const [vp, name] of [[{ width: 390, height: 844 }, 'v21-home-mobile-390'], [{ width: 360, height: 800 }, 'v21-home-mobile-360']]){
  const { ctx, p } = await pageFor(vp); await demoHome(p); await snap(p, name, vp); await ctx.close();
}
// 运行页（专注引导）
{
  const { ctx, p } = await pageFor(); await demoHome(p);
  await p.locator('[data-testid="home-start"]').click(); await p.waitForTimeout(700); await snap(p, 'v21-run-focus-prompt'); await ctx.close();
}
// 小结
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { const keys = curCourse().qs.filter(q => q.type === 'single').slice(60, 68).map(q => q.key); createListFromKeys(keys, '随堂八题', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); });
  await p.waitForTimeout(300); await p.locator('[data-testid="home-start"]').click(); await p.waitForTimeout(500);
  await p.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); }); await p.waitForTimeout(150);
  for (let i = 0; i < 8; i++){
    const q = await p.evaluate(() => { const q = activeQ(); return q && { type: q.type, answer: q.answer }; });
    if (!q) break;
    await p.locator(q.type === 'judge' ? `.opt[data-judge="${q.answer[0]}"]` : `.opt[data-opt="${q.answer[0]}"]`).click(); await p.waitForTimeout(260);
    if (i < 7){ await p.locator('[data-nav-run="1"]').click(); await p.waitForTimeout(260); }
  }
  await p.locator('[data-nav-run="1"]').click(); await p.waitForTimeout(650);
  await snap(p, 'v21-summary'); await ctx.close();
}
// 选题 / 编辑 / 新建 / 检索
{
  const { ctx, p } = await pageFor(); await demoHome(p);
  await p.locator('.side-nav [data-nav="lists"]').click(); await p.waitForTimeout(500); await snap(p, 'v21-lists');
  await p.locator('.dd-trigger').first().click(); await p.waitForTimeout(400); await snap(p, 'v21-dropdown-lists'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.locator('[data-testid="list-card"][data-list-name="考前速刷"] [data-act="open-editor"]').click(); await p.waitForTimeout(500); await snap(p, 'v21-editor');
  await p.locator('[data-go="lists"]').first().click(); await p.waitForTimeout(350);
  await p.locator('[data-act="new-list"]').first().click(); await p.waitForTimeout(500); await snap(p, 'v21-builder');
  await p.locator('[data-act="builder-cancel"]').first().click().catch(() => {}); await p.waitForTimeout(300);
  await p.locator('.side-nav [data-nav="lists"]').click(); await p.waitForTimeout(300);
  await p.locator('[data-act="practice-search"]').first().click(); await p.waitForTimeout(400);
  await p.locator('#searchInput').fill('神经网络'); await p.locator('[data-act="search-go"]').click(); await p.waitForTimeout(650); await snap(p, 'v21-search');
  await p.locator('.dd-trigger').first().click(); await p.waitForTimeout(400); await snap(p, 'v21-dropdown-search'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await ctx.close();
}
// 模考 / 我的 / 导入预览
{
  const { ctx, p } = await pageFor(); await demoHome(p);
  await p.locator('.side-nav [data-nav="exam"]').click(); await p.waitForTimeout(500); await snap(p, 'v21-exam');
  await p.locator('.side-nav [data-nav="me"]').click(); await p.waitForTimeout(500); await snap(p, 'v21-me');
  await p.locator('[data-act="open-export"]').first().click(); await p.waitForTimeout(450);
  const code = await p.locator('#exportCode').inputValue();
  await p.locator('#modalRoot [data-close]').first().click(); await p.waitForTimeout(250);
  await p.locator('[data-act="open-import"]').first().click(); await p.waitForTimeout(350);
  await p.locator('#importText').fill(code); await p.locator('[data-testid="import-parse"]').click(); await p.waitForTimeout(800); await snap(p, 'v21-import-preview');
  await ctx.close();
}
// 主观 2A 要点卡
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { createListFromKeys(['ai-cs-a/c1-085', 'ai-cs-a/c3-069'], '主观自评演示', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); });
  await p.waitForTimeout(300); await p.locator('[data-testid="home-start"]').click(); await p.waitForTimeout(500);
  await p.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); }); await p.waitForTimeout(150);
  await p.locator('.essayin').fill('我的思路：先建立图模型，再分别比较路程与用时。');
  await p.locator('[data-act="submit-essay"]').click(); await p.waitForTimeout(500); await snap(p, 'v21-subjective-card');
  await p.locator('[data-act="point-expand"]').click(); await p.waitForTimeout(400); await snap(p, 'v21-subjective-expanded');
  await ctx.close();
}
// 4B 禁用开始 → 引导
{
  const { ctx, p } = await pageFor({ width: 390, height: 844 });
  await p.locator('[data-act="home-pick-scope"][data-scope-key="dyn:wrong"]').click(); await p.waitForTimeout(400);
  await p.locator('[data-testid="home-start"]').click(); await p.waitForTimeout(500); await snap(p, 'v21-blocked-guide', { width: 390, height: 844 }); await ctx.close();
}
// 材料框：默认预览（可滑动）+ 展开
{
  const { ctx, p } = await pageFor({ width: 390, height: 844 });
  await p.evaluate(() => { const q = ALLQ.find(x => x.material && x.course === 'xigai'); createListFromKeys([q.key], '材料演示', { source: 'manual', switchTo: true, mode: 'seq' }); setRoundSize('seq', 10); S.mode = 'seq'; S.set.autoNext = false; save(true); render(); });
  await p.waitForTimeout(350); await p.locator('[data-testid="home-start"]').click(); await p.waitForTimeout(700);
  await p.evaluate(() => { if (typeof hideFocusPrompt === 'function') hideFocusPrompt(); }); await p.waitForTimeout(200);
  await snap(p, 'v21-material-preview', { width: 390, height: 844 });
  await p.locator('.mat-head').click(); await p.waitForTimeout(350);
  await snap(p, 'v21-material-expanded', { width: 390, height: 844 }); await ctx.close();
}
// 知识卡章节筛选（全部 / 各章）
// 知识卡章节筛选（全部 / 各章）
{
  const { ctx, p } = await pageFor();
  await p.locator('[data-act="open-knowledge"]').first().click(); await p.waitForTimeout(450);
  await p.locator('.kn-chip').nth(1).click(); await p.waitForTimeout(300);
  await snap(p, 'v21-knowledge-filter'); await ctx.close();
}
// 弹窗内下拉（薄弱点弹层）
// 弹窗内下拉（薄弱点弹层）
{
  const { ctx, p } = await pageFor();
  await p.evaluate(() => { recordAnswer(curCourse().qs.find(q => q.type === 'single'), false, 4, 'seq', ['A'], false); save(true); render(); });
  await p.locator('.side-nav [data-nav="lists"]').click(); await p.waitForTimeout(400);
  await p.locator('[data-act="open-weak"]').first().click(); await p.waitForTimeout(450);
  await p.locator('#modalRoot .dd-trigger').first().click(); await p.waitForTimeout(400); await snap(p, 'v21-dropdown-modal'); await ctx.close();
}
// 旧版引导
{
  const { ctx, p } = await pageFor({ width: 1280, height: 900 }, { oldGuide: true }); await p.waitForTimeout(400); await snap(p, 'v21-legacy-guide'); await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ version: 'V2.2.0', generated: new Date().toISOString(), shots }, null, 2));
const lines = [
  '# 期末大绩霸 V2.2.0 截图清单',
  '',
  '> 由 `node tests/repro/v21-shots.mjs` 生成；当前构建 `dist/期末大绩霸V2.2.0.html`。V2.0.0 旧版截图保留在 [images/v2](../v2/README.md) 作为历史对照。',
  '',
  '| 文件 | 画面 | 尺寸 |',
  '| --- | --- | --- |',
  ...shots.map(s => `| [${s.name}](${s.name}) | ${s.name.replace(/^v21-/, '').replace(/\.png$/, '').replace(/-/g, ' ')} | ${s.w}×${s.h} |`),
  '',
  `共 ${shots.length} 张；截图输出在 tests/screenshots/v21/，发布副本在 docs/images/v21/。`,
];
writeFileSync(join(DOCS, 'README.md'), lines.join('\n') + '\n');
console.log('shots:', shots.length);
for (const s of shots) console.log('  ' + s.name, s.w + 'x' + s.h, s.kb + 'KB');
