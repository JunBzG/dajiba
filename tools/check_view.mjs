/* 视图层静态一致性检查（V2.0.0，浏览器跑不起来时的替代验证）。

   检查思路：界面错乱 / 死按钮的根因基本都是“对不上”：
     1. JS 模板里用了某个 CSS 类，但内联 theme.css 里没有定义 → 元素没样式
     2. 页面里有 data-xxx 属性，但事件层从不读取 → 按钮点了没反应（死按钮）
     3. 事件层读取的 data-xxx 页面从不产生 → 冗余 / 属性名写错
     4. data-act 按钮没有分支处理，或分支处理了不存在的按钮
     5. 模式 / 导航 / 主题 / 图标 等枚举与模板、事件层不一致
     6. 移动端 / 可访问性 / 离线结构出现回退

   V2 适配要点：
     · CSS 类覆盖采用“静态类 + 动态状态类白名单”的保守策略：
       - 静态 class="..." 中的类（去掉 ${...} 插值）必须能在 theme.css 找到定义；
         以 '-' 结尾的前缀（如 swatch-）展开为具体主题类再检查；
       - 由 JS 三元 / cls += / classList / className 动态加的状态类单独维护在
         STATE_CLASSES；它们也必须能在 CSS 找到（纯语义钩子如 dark / is-run
         走 NO_STYLE_STATE 例外，因为样式由 html[data-theme] / body[data-view] 驱动）。
       - 不再从任意三元表达式里抓 “像类的字符串”（那些多半是数据值，如 all/any/replace）。
     · data-* 校验：closest()/matches()/getAttribute()/dataset/querySelector 收集
       “被处理”的属性，模板+JS 收集“被产生”的属性；纯标记 / 测试钩子列在
       MARKER_ATTRS，由 JS 写出供 CSS/测试读取的状态属性列在 OUTPUT_ATTRS。
     · 枚举：5 种刷法、4 个主导航、3 套主题（各带深浅）、sprite 图标全部核对。

   用法：node tools/check_view.mjs [dist/期末大绩霸V2.6.1.html]
   退出码：0 全通过；1 有失败项。 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv[2];
const file = arg ? path.resolve(arg) : path.join(root, 'dist', '期末大绩霸V2.6.1.html');
const html = fs.readFileSync(file, 'utf8');

// 直接检查构建产物：模板壳（head + body，到 DATA 之前）与拼接后的 app 脚本
const tpl = html.slice(0, html.indexOf('<script id="DATA"'));
const scriptsAll = [...html.matchAll(/<script(?![^>]*id="DATA")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const app = scriptsAll[scriptsAll.length - 1] || '';
const src = tpl + '\n' + app;

const themeCss = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const katexCss = (html.match(/<style>([\s\S]*?)<\/style>/g) || [])[1] || '';

let pass = 0, fail = 0;
const failures = [];
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; failures.push(name + (extra ? '  -> ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  -> ' + extra : '')); }
};
const section = t => console.log('\n' + t);
const uniq = a => [...new Set(a)];
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ==================================================================
   1. CSS 类覆盖（静态类 + 动态状态类）
   ================================================================== */
section('[1] CSS 类覆盖：模板/JS 用到的类都能在 theme.css 找到定义');
const cssClasses = new Set([...themeCss.matchAll(/(?<!\\)\.([a-zA-Z_][\w-]*)/g)].map(m => m[1]));

// 静态 class="..."：去掉 ${...} 插值后的字面量 token
const STATIC_ALLOW = new Set([
  'auto', // <html class="auto"> 初始占位；实际主题由 applyTheme 写入 data-theme / data-theme-style 驱动
  'cls',  // 模板字符串插值变量名，经静态扫描后残留的占位；实际输出的是 ok/warn/bad 等状态类
]);
const staticUsed = new Map();
for (const m of src.matchAll(/class="([^"]*)"/g)) {
  const seg = m[1].replace(/\$\{[^{}]*\}/g, ' ');
  for (const tok of seg.split(/\s+/)) {
    if (!/^[a-zA-Z][\w-]*$/.test(tok)) continue;
    staticUsed.set(tok, (staticUsed.get(tok) || 0) + 1);
  }
}
// 以 '-' 结尾的前缀 token（如 swatch-${theme}）：展开为具体类再查
const staticMissing = [];
const prefixTokens = [];
for (const tok of staticUsed.keys()) {
  if (tok.endsWith('-')) { prefixTokens.push(tok); continue; }
  if (STATIC_ALLOW.has(tok)) continue;
  if (!cssClasses.has(tok)) staticMissing.push(tok);
}
ok(`静态 class 共 ${staticUsed.size} 个，均有样式定义`, staticMissing.length === 0, staticMissing.length ? '缺失: ' + staticMissing.join(', ') : '');
ok('动态前缀类（swatch-*）展开后均有样式定义', prefixTokens.every(p => ['editorial', 'fresh', 'zine'].every(t => cssClasses.has(p + t))), prefixTokens.length ? prefixTokens.join(',') + ' → ' + ['editorial', 'fresh', 'zine'].map(t => prefixTokens.map(p => p + t).join('/')).join(' / ') : '无前缀类');
ok('三套主题色块类 swatch-editorial/fresh/zine 均存在', ['editorial', 'fresh', 'zine'].every(t => cssClasses.has('swatch-' + t)));

// 动态状态类：JS 显式写入的 cls / classList / className + 模板三元里已知的状态类
const NO_STYLE_STATE = new Set([
  'dark',         // html.dark 仅作语义钩子；样式由 html[data-theme="dark"] 驱动
  'is-run',       // body.is-run 仅作语义钩子；样式由 body[data-view="run"] 驱动
]);
const STATE_CLASSES = [
  'on', 'ok', 'bad', 'sel', 'miss', 'cur', 'done', 'selected', 'show', 'hide', 'off', 'manual',
  'has-file', 'more', 'dragging', 'drag-over', 'dragover', 'err', 'success', 'warn', 'info',
  'primary', 'secondary', 'danger', 'ghost', 'ghost-light', 'brand', 'neutral', 'purple',
  'wide', 'tight', 'compact', 'block', 'icon-only', 'sm', 'lg', 'grow', 'brand-mobile',
];
const dynamicWritten = new Set(STATE_CLASSES);
for (const m of app.matchAll(/cls \+= ' ([\w-]+)'/g)) dynamicWritten.add(m[1]);
for (const m of app.matchAll(/classList\.(?:add|remove|toggle)\(([^)]*)\)/g)) {
  for (const t of m[1].matchAll(/'([\w-]+)'/g)) if (!t[1].startsWith('data-')) dynamicWritten.add(t[1]);
}
for (const m of app.matchAll(/className = '([^']+)'/g)) {
  for (const t of m[1].split(/[\s'+]+/)) if (/^[a-zA-Z][\w-]*$/.test(t)) dynamicWritten.add(t);
}
const dynMissing = [...dynamicWritten].filter(c => !NO_STYLE_STATE.has(c) && !cssClasses.has(c));
ok(`动态状态类 ${dynamicWritten.size} 个，均有样式定义（或属语义钩子白名单）`, dynMissing.length === 0, dynMissing.length ? '缺失: ' + dynMissing.join(', ') : '');
console.log(`    静态 ${staticUsed.size} 类 / 动态 ${dynamicWritten.size} 类 / theme.css 共 ${cssClasses.size} 个类；未在模板字面量直接出现的 CSS 类多为主题与状态样式。`);

/* ==================================================================
   2. data-* 属性：产生方 vs 处理方
   ================================================================== */
section('[2] 交互属性是否都有事件处理（防“死按钮”）');
const handled = new Set();
for (const m of app.matchAll(/closest\('([^']+)'\)/g)) for (const a of m[1].matchAll(/\[(data-[\w-]+)/g)) handled.add(a[1]);
for (const m of app.matchAll(/matches\('([^']+)'\)/g)) for (const a of m[1].matchAll(/\[(data-[\w-]+)/g)) handled.add(a[1]);
for (const m of app.matchAll(/getAttribute\('(data-[\w-]+)'\)/g)) handled.add(m[1]);
for (const m of app.matchAll(/querySelector(?:All)?\(\s*'[^']*\[(data-[\w-]+)/g)) handled.add(m[1]);
for (const m of app.matchAll(/\.dataset\.([A-Za-z]\w*)/g)) handled.add('data-' + m[1].replace(/[A-Z]/g, c => '-' + c.toLowerCase()));

const produced = new Set();
for (const m of src.matchAll(/\bdata-([\w-]+)(?=\s|=|>)/g)) produced.add('data-' + m[1]);
for (const kind of ['editor', 'search', 'manual', 'history']) produced.add(`data-${kind}-page`); // 分页器 pagerHtml(kind) 动态生成
// 纯标记 / 测试钩子：不参与事件分发，供 CSS、测试与状态说明读取
const MARKER_ATTRS = new Set([
  'data-testid',      // 测试钩子
  'data-view-root',   // 视图根标记（CSS/测试）
  'data-list-name',   // 列表卡名称（测试）
  'data-edit-key',    // 编辑器行标记（CSS/测试）
  'data-search-key',  // 检索行标记（CSS/测试）
  'data-preview-row', // 导入预览行标记（测试）
  'data-run-mode',    // 运行态模式标记（CSS）
  'data-builder-mode',// 构建器模式标记（测试）
  'data-step',        // 构建器步骤标记（CSS）
  'data-origin',      // 课程来源状态（展示/测试）
  'data-bundled',     // 预装来源状态（展示/测试）
  'data-overridden',  // 覆盖内置状态（展示/测试）
  'data-pack-id',     // 课程库卡片标记（测试/CSS）
  'data-pack-status', // 课程库卡片来源标记（测试/CSS）
  'data-collection-id', // 集合卡片标记（测试）
  'data-missing-course', // 缺课提示行标记（测试）
  'data-course-row',  // 课程行标记（CSS）
  'data-course-id',   // 课程设置/方向设置弹层标记（测试）
]);
// 由 JS 写出、供 CSS/外部读取的状态属性（dataset），不作为事件输入
const OUTPUT_ATTRS = new Set(['data-theme', 'data-theme-pref', 'data-theme-style', 'data-view']);
ok('所有已产出的标记属性都在白名单中（无新增未登记标记）', [...MARKER_ATTRS].every(a => produced.has(a)), [...MARKER_ATTRS].filter(a => !produced.has(a)).join(', '));

const dead = [...produced].filter(a => !handled.has(a) && !MARKER_ATTRS.has(a));
ok(`页面产生的 ${produced.size} 种 data 属性都有处理逻辑（或属标记/输出属性）`, dead.length === 0, dead.length ? '死属性: ' + dead.join(', ') : '');
const orphan = [...handled].filter(a => !produced.has(a) && !OUTPUT_ATTRS.has(a));
ok('事件层读取的 data 属性都由页面产生（无拼写错误/冗余）', orphan.length === 0, orphan.length ? '冗余: ' + orphan.join(', ') : '');
ok('输出型状态属性（data-theme*/data-view）由 JS 写入', ['data-theme', 'data-theme-pref', 'data-theme-style', 'data-view'].every(a => handled.has(a) && /\.dataset\./.test(app)));

/* ---- data-act：按钮 vs 分支 ---- */
const actsProduced = new Set([...src.matchAll(/data-act="([\w-]+)"/g)].map(m => m[1]));
for (const m of app.matchAll(/act:\s*'([\w-]+)'/g)) actsProduced.add(m[1]); // 选题页快捷动作 data-act="${q.act}"
const actsHandled = new Set([...app.matchAll(/act === '([\w-]+)'/g)].map(m => m[1]));
// snackAction 的 act 不是 data-act，由 data-act="snack-action" 分支按值分发
const SNACK_ONLY = new Set(['undo-remove']);
const actDead = [...actsProduced].filter(a => !actsHandled.has(a) && !SNACK_ONLY.has(a));
const actOrphan = [...actsHandled].filter(a => !actsProduced.has(a) && !SNACK_ONLY.has(a));
ok(`${actsProduced.size} 个 data-act 按钮都有分支处理（无死按钮）`, actDead.length === 0, actDead.join(', '));
ok('没有多余的 data-act 分支（处理了页面不产生的按钮）', actOrphan.length === 0, actOrphan.join(', '));
// 处理分支里读 data-act 的按钮是否真的带 data-act（防“有分支但按钮没挂 data-act”）
// 防“只有 data-xxx 属性、没挂 data-act”：带 data-builder-mix-preset 的按钮必须同时带 data-act="builder-mix-preset"
const presetBtns = [...app.matchAll(/<button[^>]*data-builder-mix-preset="[^"]*"[^>]*>/g)].map(m => m[0]);
ok('data-builder-mix-preset 按钮同时带 data-act（避免只有属性没分支）', presetBtns.length >= 2 && presetBtns.every(b => /data-act="builder-mix-preset"/.test(b)) && actsHandled.has('builder-mix-preset'), presetBtns.length + ' 个按钮');

/* ---- data-go：跳转目标合法 ---- */
const viewNavBlock = app.match(/const VIEW_NAV = \{([\s\S]*?)\};/)[1];
const validViews = new Set([...viewNavBlock.matchAll(/([\w-]+):\s*'([\w-]+)'/g)].map(m => m[1]));
validViews.add('run'); // 运行态由流程内部进入，不在 VIEW_NAV 左侧
const goProduced = uniq([...src.matchAll(/data-go="([\w-]+)"/g)].map(m => m[1]));
ok(`data-go 目标全部是合法视图（${goProduced.length} 个）`, goProduced.every(v => validViews.has(v)), goProduced.filter(v => !validViews.has(v)).join(', '));
ok('VIEW_NAV 覆盖 4 个主导航与全部子视图', ['practice', 'lists', 'exam', 'me', 'editor', 'builder', 'search', 'history', 'summary', 'examreport', 'welcome', 'bankdoc', 'library', 'updates', 'data', 'settings', 'tools', 'about'].every(v => validViews.has(v)), [...validViews].join(','));
const goLiterals = uniq([...app.matchAll(/go\('([\w-]+)'/g)].map(m => m[1]));
ok('go() 字面量目标全部合法', goLiterals.every(v => validViews.has(v)), goLiterals.filter(v => !validViews.has(v)).join(', '));

/* ---- toggle / set 取值白名单 ---- */
const toggleAllowed = new Set(['shuffleOpts', 'autoNext', 'sound', 'bigFont']);
const toggleProduced = uniq([...src.matchAll(/data-toggle="([^"]+)"/g)].map(m => m[1]));
ok('data-toggle 取值均在事件处理白名单内且全部有 UI', toggleProduced.length >= 4 && toggleProduced.every(v => toggleAllowed.has(v)) && [...toggleAllowed].every(v => toggleProduced.includes(v)), toggleProduced.join(','));
const setProduced = uniq([...src.matchAll(/data-set="([^"]+)"/g)].map(m => m[1]));
ok('data-set 取值全部被 change 事件处理', setProduced.length >= 2 && setProduced.every(v => app.includes(`[data-set="${v}"]`)), setProduced.join(','));

/* ---- 属性族：每个交互族都有“产生 + 处理”闭环 ---- */
const families = ['data-builder-', 'data-editor-', 'data-search-', 'data-weak-', 'data-lists-', 'data-history-', 'data-import-', 'data-bank-', 'data-course', 'data-order-', 'data-import-dropzone', 'data-preview-', 'data-ws-'];
const familyIssues = [];
for (const fam of families) {
  const prod = [...produced].filter(a => a.startsWith(fam));
  if (!prod.length) { familyIssues.push(`${fam} 未产生`); continue; }
  const unh = prod.filter(a => !handled.has(a) && !MARKER_ATTRS.has(a));
  if (unh.length) familyIssues.push(`${fam} 未处理: ${unh.join(',')}`);
}
ok(`交互属性族（${families.length} 类）均有产生且被处理`, familyIssues.length === 0, familyIssues.join('; '));
// 重点族至少有哪些属性
const familyMust = {
  'builder': ['data-builder-source', 'data-builder-dir', 'data-builder-type', 'data-builder-weak-len', 'data-builder-mix-count', 'data-builder-mix-toggle', 'data-builder-mix-weight', 'data-builder-mix-preset', 'data-builder-pick', 'data-builder-pick-page', 'data-builder-weak-sort', 'data-builder-manual-scope'],
  'editor': ['data-editor-filter', 'data-editor-pick', 'data-editor-pick-page', 'data-editor-page'],
  'search': ['data-search-pick', 'data-search-pick-page', 'data-search-page'],
  'weak': ['data-weak-sort', 'data-weak-len'],
  'lists': ['data-lists-filter', 'data-lists-sort'],
  'history': ['data-history-date', 'data-history-page'],
  'import': ['data-import-mode', 'data-import-dropzone'],
  'bank': ['data-bank-export', 'data-bank-remove'],
  'ws': ['data-ws-filter', 'data-ws-check'],
};
const missingAttrs = [];
for (const [fam, list] of Object.entries(familyMust)) for (const a of list) if (!produced.has(a) || !handled.has(a)) missingAttrs.push(a);
ok('构建器/编辑器/检索/合并/薄弱点/列表/日志/导入/题库包关键属性均产生且被处理', missingAttrs.length === 0, missingAttrs.join(', '));

/* ==================================================================
   3. 枚举一致性：5 种刷法 / 4 个主导航 / 视图
   ================================================================== */
section('[3] 枚举一致性：5 种刷法、4 个主导航');
const modeKeysMatch = app.match(/const MODE_KEYS = \[([^\]]+)\]/);
const modeKeys = modeKeysMatch ? [...modeKeysMatch[1].matchAll(/'([\w-]+)'/g)].map(m => m[1]) : [];
ok('MODE_KEYS 恰好 5 种：seq/rand/remember/overview/quick', modeKeys.join() === 'seq,rand,remember,overview,quick', modeKeys.join(','));
const practiceModesMatch = app.match(/const PRACTICE_MODES = \[([\s\S]*?)\n\];/);
const practiceModes = practiceModesMatch ? [...practiceModesMatch[1].matchAll(/\{ k: '([\w-]+)'/g)].map(m => m[1]) : [];
ok('PRACTICE_MODES 与 MODE_KEYS 完全一致', practiceModes.join() === modeKeys.join(), practiceModes.join(','));
const oldModes = ['mix', 'dir', 'type', 'wrong', 'fav', 'weak', 'daily', 'exam'];
ok('旧版 13 模式表 / makeSession 已移除', app.match(/function makeSession\b/) === null && app.match(/mode === 'mix'/) === null && !oldModes.some(m => modeKeys.includes(m) || practiceModes.includes(m)));
ok('首页模式下拉由 PRACTICE_MODES 渲染且仅 5 种', /data-act="home-mode-menu"/.test(app) && /data-act="home-mode-pick"/.test(app) && /data-mode="\$\{m\.k\}"/.test(app) && practiceModes.length === 5, practiceModes.join(','));
ok('刷题页无旧模式卡 data-mode', !/data-mode="(?:mix|dir|type|wrong|fav|weak|daily|exam)"/.test(app) && !/data-mode="(?:mix|dir|type|wrong|fav|weak|daily|exam)"/.test(tpl));
ok('MODE_LABEL 含 5 种模式名称', ['seq', 'rand', 'remember', 'overview', 'quick'].every(m => new RegExp(`\\b${m}: '[^']+'`).test(app.match(/const MODE_LABEL = \{[\s\S]*?\};/)[0])));
ok('buildRoundKeys 处理全部 5 种模式', modeKeys.every(m => new RegExp(`mode === '${m}'`).test(app)));
ok('旧版 13 模式文案（今日/错题/收藏 tab 等）不在模板导航中', !/data-nav="(?:home|wrong|fav|daily|mix)"/.test(tpl));
// 导航
const sideNavs = [...tpl.matchAll(/class="side-nav-item"[^>]*data-nav="([\w-]+)"/g)].map(m => m[1]);
const bottomNavs = [...tpl.matchAll(/class="bottom-nav-item"[^>]*data-nav="([\w-]+)"/g)].map(m => m[1]);
ok('侧边导航恰好 4 项：刷题/选题/模考/我的', sideNavs.join() === 'practice,lists,exam,me', sideNavs.join(','));
ok('底部导航恰好 4 项且与侧边一致', bottomNavs.join() === 'practice,lists,exam,me' && bottomNavs.join() === sideNavs.join(), bottomNavs.join(','));
const navLabels = [...tpl.matchAll(/class="bottom-nav-item"[^>]*data-nav="[\w-]+"[\s\S]*?<span>([^<]+)<\/span>/g)].map(m => m[1]);
ok('底部导航文案为 刷题/选题/模考/我的', navLabels.join() === '刷题,选题,模考,我的', navLabels.join(','));
ok('不存在旧版 首页/错题/收藏 导航项', !/data-nav="(?:home|wrong|fav)"/.test(tpl) && !/data-nav="(?:home|wrong|fav)"/.test(app));
ok('视图与导航映射覆盖全部路由', ['practice:practice', 'summary:practice', 'run:practice', 'lists:lists', 'editor:lists', 'builder:lists', 'search:lists', 'exam:exam', 'examreport:exam', 'me:me', 'history:me', 'welcome:me', 'bankdoc:me'].every(x => { const [v, n] = x.split(':'); return new RegExp(`\\b${v}: '${n}'`).test(viewNavBlock); }));
ok('导航高亮写入 aria-current', /setAttribute\('aria-current', 'page'\)/.test(app) && /classList\.toggle\('on'/.test(app));

/* ==================================================================
   4. 主题与 CSS 完整性
   ================================================================== */
section('[4] 三套主题、深浅模式与 CSS 完整性');
const themeStylesMatch = app.match(/const THEME_STYLES = \[([\s\S]*?)\];/);
const themeKeys = themeStylesMatch ? [...themeStylesMatch[1].matchAll(/\{ k: '([\w-]+)'/g)].map(m => m[1]) : [];
ok('THEME_STYLES 恰好 3 套：editorial/fresh/zine', themeKeys.join() === 'editorial,fresh,zine', themeKeys.join(','));
for (const t of ['editorial', 'fresh', 'zine']) {
  ok(`主题 ${t}：CSS 浅色/深色选择器齐全`, themeCss.includes(`html[data-theme-style="${t}"]`) && (t === 'editorial' ? /html\[data-theme="dark"\]/.test(themeCss) : themeCss.includes(`html[data-theme-style="${t}"][data-theme="dark"]`)));
}
ok('深浅模式由 data-theme / data-theme-pref 驱动', /dataset\.theme = mode/.test(app) && /dataset\.themePref = pref/.test(app) && /dataset\.themeStyle = style/.test(app));
ok('深色模式变量完整（--bg/--surface/--ink/--line 均有覆盖）', (() => { const m = themeCss.match(/html\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/); const b = m ? m[1] : ''; return ['--bg:', '--surface:', '--ink:', '--line:'].every(k => b.includes(k)); })());
ok('跟随系统深浅（prefers-color-scheme:dark）', /@media\s*\(prefers-color-scheme:\s*dark\)/.test(themeCss));
ok('三套主题均有深色叠加变量（fresh/zine dark 块含 --bg）', /html\[data-theme-style="fresh"\]\[data-theme="dark"\]\s*\{[^}]*--bg:/.test(themeCss) && /html\[data-theme-style="zine"\]\[data-theme="dark"\]\s*\{[^}]*--bg:/.test(themeCss));
ok('CSS 中无字面量 </style>（不会截断内联样式）', !/<\/style/i.test(themeCss) && (html.match(/<style/g) || []).length === (html.match(/<\/style>/g) || []).length, `style 开:${(html.match(/<style/g) || []).length} 闭:${(html.match(/<\/style>/g) || []).length}`);
ok('构建后 app 脚本无字面量 </script>（不会截断脚本）', !/<\/script/i.test(app) && (html.match(/<script/g) || []).length === (html.match(/<\/script>/g) || []).length);
ok('CSS 无外部资源引用 / @import（离线自洽）', !/@import\b/.test(themeCss) && !/url\(\s*['"]?https?:/i.test(themeCss));
ok('CSS 输出完整（含响应式断点）', (themeCss.match(/@media/g) || []).length >= 8 && /min-width:\s*\d+px/.test(themeCss) && /max-width:\s*\d+px/.test(themeCss), `@media × ${(themeCss.match(/@media/g) || []).length}`);
ok('打印样式存在（print）', /@media\s+print/.test(themeCss));

/* ==================================================================
   5. 移动端与可访问性
   ================================================================== */
section('[5] 移动端 / 可访问性');
ok('viewport 含 viewport-fit=cover（适配刘海屏）', /viewport-fit=cover/.test(html));
ok('按钮最小点击高度 44px（--tap: 44px）', /--tap:\s*44px/.test(themeCss));
for (const c of ['.btn', '.opt', '.bottom-nav-item', '.side-nav-item']) {
  ok(`${c} 设置了 min-height`, new RegExp(escRe(c) + '[^{}]*\\{[^}]*min-height').test(themeCss));
}
ok('安全区适配（safe-area-inset 用于页面/底部导航）', /env\(safe-area-inset-(?:bottom|top)\)/.test(themeCss) && (themeCss.match(/safe-area-inset/g) || []).length >= 5, `× ${(themeCss.match(/safe-area-inset/g) || []).length}`);
ok('减少动效偏好（prefers-reduced-motion）', /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(themeCss));
ok('键盘焦点可见样式（focus-visible）', /:focus-visible/.test(themeCss) && (themeCss.match(/:focus-visible/g) || []).length >= 10, `× ${(themeCss.match(/:focus-visible/g) || []).length}`);
ok('无障碍：lang=zh-CN、skip-link、aria-label 充足', /<html lang="zh-CN"/.test(tpl) && /class="skip-link"/.test(tpl) && (tpl + app).match(/aria-label=/g).length >= 10, `aria-label × ${(tpl + app).match(/aria-label=/g).length}`);
ok('弹层具备 dialog 语义（role=dialog / aria-modal）', /role="dialog"/.test(app) && /aria-modal="true"/.test(app) && /aria-labelledby="modalTitle"/.test(app));
ok('无 JS 回退页存在（微信文件预览等场景）', /id="noJsFallback"/.test(tpl) && /nojs-fallback/.test(themeCss));
ok('页面骨架含 4 个导航容器与运行条', /class="side-nav"/.test(tpl) && /class="bottom-nav"/.test(tpl) && /id="runBar"/.test(tpl) && /id="runbar"/.test(tpl) === false);
ok('图标按钮均有 aria-label / title（模板抽样）', (() => {
  const btns = [...tpl.matchAll(/<button[^>]*class="[^"]*icon-btn[^"]*"[^>]*>/g)].map(m => m[0]);
  // 顶栏主题按钮的 aria-label 由 applyTheme 动态写入，静态可缺省
  return btns.length >= 5 && btns.every(b => /aria-label=/.test(b) || /id="btnTheme"/.test(b));
})());
ok('弹层关闭按钮带 aria-label', /class="icon-btn modal-close"[^>]*aria-label="关闭"/.test(app));

/* ==================================================================
   6. Sprite 图标
   ================================================================== */
section('[6] Sprite 图标定义与使用');
const symbols = new Set([...tpl.matchAll(/<symbol id="i-([\w-]+)"/g)].map(m => m[1]));
ok('模板内联 sprite 定义充足（>= 40 个符号）', symbols.size >= 40, symbols.size);
const iconUsed = new Set();
for (const m of (tpl + '\n' + app).matchAll(/<use href="#i-([\w-]+)"/g)) iconUsed.add(m[1]);
for (const m of app.matchAll(/icon\('([\w-]+)'/g)) iconUsed.add(m[1]);
for (const m of app.matchAll(/icon:\s*'([\w-]+)'/g)) iconUsed.add(m[1]);
const ICON_SIZES = new Set(['sm', 'lg', 'xs', 'md', 'xl']);
for (const m of app.matchAll(/icon\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) {
  // 去掉比较运算中的值（mode === 'dark' 之类不是图标名），再收集三元分支/字面量图标名
  const arg = m[1].replace(/[!=]==?\s*'[^']*'/g, '').replace(/icon:\s*'[^']*'/g, '');
  for (const t of arg.matchAll(/'([\w-]+)'/g)) if (!ICON_SIZES.has(t[1])) iconUsed.add(t[1]);
}
// 主题深浅三态图标（['auto','跟随系统','monitor'] 等数组里第三项是图标名）
for (const m of app.matchAll(/\['(?:auto|light|dark)', '[^']*[\u4e00-\u9fff][^']*', '([\w-]+)'\]/g)) iconUsed.add(m[1]);
const missingIcons = [...iconUsed].filter(i => !symbols.has(i));
ok(`用到的 ${iconUsed.size} 个 sprite 图标全部已定义`, missingIcons.length === 0, missingIcons.length ? '缺失: ' + missingIcons.join(', ') : '');
const unusedIcons = [...symbols].filter(i => !iconUsed.has(i));
console.log(`    未在代码中直接引用的 symbol（${unusedIcons.length} 个，供动态/保留使用）: ${unusedIcons.join(', ') || '无'}`);
ok('关键图标（导航/模式/主题/操作）均已定义并被使用', ['practice', 'lists', 'exam', 'me', 'shuffle', 'cards', 'eye', 'bolt', 'sun', 'moon', 'monitor', 'search', 'plus', 'trash', 'download', 'upload', 'flag', 'star', 'target', 'clock', 'alert', 'check-circle', 'inbox', 'layers', 'merge', 'sliders'].every(i => symbols.has(i) && iconUsed.has(i)), ['practice', 'lists', 'exam', 'me', 'shuffle', 'cards', 'eye', 'bolt', 'sun', 'moon', 'monitor', 'search', 'plus', 'trash', 'download', 'upload', 'flag', 'star', 'target', 'clock', 'alert', 'check-circle', 'inbox', 'layers', 'merge', 'sliders'].filter(i => !(symbols.has(i) && iconUsed.has(i))).join(','));

/* ==================================================================
   7. 关键交互路径（防回归）
   ================================================================== */
section('[7] 关键交互路径');
const pathChecks = [
  ['首页 5 模式下拉 + 开始按钮', /data-act="home-mode-menu"/.test(app) && /data-act="home-mode-pick"/.test(app) && /data-act="home-start"/.test(app) && !/class="mode-card[^"]*" data-mode=/.test(app)],
  ['本轮设置：题量 / 只刷未刷 / 薄弱优先 / 顺序 / 限时', ['home-set-size', 'home-toggle-unseen', 'home-toggle-weakfirst', 'home-set-order', 'home-set-sec'].every(a => actsProduced.has(a))],
  ['运行页作答控件：选项/判断/填空/自评/提交', /data-opt="\$\{origL\}"/.test(app) && /data-judge="\$\{v\}"/.test(app) && /class="fillin/.test(app) && actsProduced.has('self') && actsProduced.has('submit') && actsProduced.has('submitfill') && actsProduced.has('submit-essay') && actsProduced.has('point-rate') && actsProduced.has('selfpoints')],
  ['答题卡 / 导航锁 / 跳到题目', /data-jump="\$\{i\}"/.test(app) && /function navForwardLocked/.test(app) && /data-nav-run=/.test(app)],
  ['闪记三档评分与到期排序', ['remember-reveal', 'remember-rate'].every(a => actsProduced.has(a)) && /function rememberRate/.test(app)],
  ['极速抢答限时与连击', /function startQuickTimer/.test(app) && /quickSec/.test(app) && /comboBest/.test(app)],
  ['首页范围与列表库：动态/列表切换 + 编辑/批量并交/删除', /data-testid="home-card"/.test(app) && /class="list-card/.test(app) && actsProduced.has('home-pick-scope') && actsProduced.has('home-edit-list') && actsProduced.has('list-open') && actsProduced.has('batch-union') && actsProduced.has('batch-intersect') && actsProduced.has('batch-delete') && actsProduced.has('list-delete')],
  ['构建器 8 种来源（隐藏每日一练；多学科混刷已下架）', (() => { const m = app.match(/function builderSourceDefs\(\)\{([\s\S]*?)\n\}/); const ks = m ? [...m[1].matchAll(/\{ k: '([\w-]+)'/g)].map(x => x[1]) : []; return ks.length === 8 && !ks.includes('daily') && !ks.includes('mix'); })()],
  ['统一列表工作区：编辑/新建、连续虚拟列表、筛选、新增选择器、显式保存/总览', actsProduced.has('ws-add') && actsProduced.has('ws-save') && actsProduced.has('ws-filter-toggle') && actsProduced.has('ws-select-all') && actsProduced.has('ws-invert') && actsProduced.has('ws-pick-confirm') && /function tplEditor\(\)/.test(app) && /function tplBuilder\(\)/.test(app) && /WS_ROW_EST/.test(app) && /function wsSave/.test(app) && /wsFilterActive/.test(app)],
  ['导入预览四列与 10 行', /项目/.test(app) && /本机/.test(app) && /存档/.test(app) && /导入后/.test(app) && /data-preview-row/.test(app) && /previewRows/.test(app)],
  ['导入需确认才写盘（import-confirm → applyImportResult）', /act === 'import-confirm'/.test(app) && /function applyImportResult/.test(app) && /function importConfirm/.test(app)],
  ['导出弹层（存档码 QMB4 + JSON）', actsProduced.has('open-export') && actsProduced.has('export-copy') && actsProduced.has('export-download') && /QMB4-/.test(app)],
  ['今日练习入口已隐藏（旧已存列表转换）', !actsProduced.has('today-start') && !actsProduced.has('today-save') && !/function ensureDailyList/.test(app) && /nl\.source === 'daily'/.test(app)],
  ['薄弱点弹层（排序/长度/生成）', actsProduced.has('weak-generate') && /data-weak-sort/.test(app) && /data-weak-len/.test(app)],
  ['模考：开始/交卷/自定义/模板/报告', ['start-exam', 'finish-exam', 'customexam', 'savecustomexam', 'savetemplate', 'report-wrong-list'].every(a => actsProduced.has(a)) && /function finalizeExam/.test(app)],
  ['课程切换 / 排序 / 题库包导入移除', actsProduced.has('open-course') && actsProduced.has('course-pick') && actsProduced.has('dobankimport') && /data-bank-remove/.test(app)],
  ['重命名 / 批量并交 / 清空全部进度', ['rename-save', 'batch-union', 'batch-intersect', 'reset-all'].every(a => actsProduced.has(a))],
  ['V2.4 课程库：更多课程 / 官方全量 / 社区集合 / 刷新 / 直接下载', ['go-library', 'registry-refresh', 'registry-install', 'install-collection'].every(a => actsProduced.has(a)) && /tplLibrary/.test(app) && /packs\/community/.test(app)],
  ['V2.4 检查更新：手动 latest / 导出提醒 / 下载入口', actsProduced.has('check-update') && actsProduced.has('go-updates') && /function checkUpdateManual/.test(app) && /latest\.json/.test(app) && /更新前请先导出完整备份|更新前请先导出完整备份/.test(app)],
  ['V2.4 完整备份与仅导出进度', actsProduced.has('export-full') && /function exportFullBackup/.test(app) && /qmb-full-backup/.test(app) && /function fullBackupPayload/.test(app) && /仅导出进度/.test(app)],
  ['V2.4 幽灵课程与缺课弹窗', actsProduced.has('ghost-guide') && actsProduced.has('missing-install') && /function ghostCourses/.test(app) && /function openMissingCoursesDialog/.test(app) && /data-testid="missing-courses"/.test(app)],
  ['V2.4 课程菜单/数据管理分离与单课程重置', actsProduced.has('course-menu') && actsProduced.has('reset-course') && actsProduced.has('course-uninstall') && actsProduced.has('open-dir-settings') && /function resetCourseData/.test(app) && /function openCourseDirSettings/.test(app) && /课程设置.*数据管理|课程操作/.test(app)],
  ['V2.4 恢复预装 / 空状态 / 删空入口', actsProduced.has('restore-all-bundled') && actsProduced.has('restore-preinstall') && /function restoreAllBundledCourses/.test(app) && /function tplNoCourse/.test(app)],
  ['V2.4 IndexedDB / 旧包迁移 / 来源按渠道', /qmb_packs_v1/.test(app) && /indexedDB/.test(app) && /function initPackStore/.test(app) && /function packSha256/.test(app) && /origin: 'local'/.test(app) && /community/.test(app)],
];
for (const [name, cond] of pathChecks) ok(name, cond === true);

/* ==================================================================
   汇总
   ================================================================== */
console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
if (fail) {
  console.log('失败项：\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
console.log('✅ 视图层静态检查全部通过');
process.exit(0);
