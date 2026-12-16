/* 视图层静态一致性检查（浏览器跑不起来时的替代验证）。
   浏览器不可用不代表视图层无法检查——真正导致界面错乱的原因是这几类"对不上"：
     1. JS 模板里用了某个 CSS 类，但样式表里没定义 → 元素没有样式
     2. 页面里有 data-xxx 属性，但事件处理里没处理 → 按钮点了没反应（死按钮）
     3. 事件处理里处理的 data-xxx，页面上从来不产生 → 冗余代码
     4. CSS 里定义了却没人用的类 → 冗余样式（只提示不报错）

   用法: node tools/check_view.mjs dist/期末大绩霸V1.3.0.html                         */
import fs from 'node:fs';

const file = process.argv[2] || 'dist/期末大绩霸V1.3.0.html';
const html = fs.readFileSync(file, 'utf8');

const styleBlock = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const scripts = [...html.matchAll(/<script(?![^>]*id="(?:BANK|DATA)")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const js = scripts.join('\n');

let fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (extra ? '  ' + extra : ''));
  if (!cond) fail++;
};

/* ---------- 1. CSS 类覆盖 ---------- */
console.log('[1] 模板用到的 CSS 类是否都有样式定义');
const cssClasses = new Set();
for (const m of styleBlock.matchAll(/\.([a-zA-Z][\w-]*)/g)) cssClasses.add(m[1]);
// 收集 class="..." 里的类名：先把 ${...} 插值整段挖掉，避免把 JS 表达式当成类名
const used = new Set();
const classAttr = /class="([^"]*)"/g;
const collectClasses = (text) => {
  for (const m of text.matchAll(classAttr)) {
    m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/).forEach(c => {
      if (/^[a-zA-Z][\w-]*$/.test(c)) used.add(c);
    });
  }
  // 三元/拼接产生的类名：class="chip ${cond ? 'a' : 'b'}" 这类，把引号内的短词也收进来
  for (const m of text.matchAll(/class="[^"]*\$\{[^"]*?"([\w- ]+)"[^"]*"/g)) {
    m[1].split(/\s+/).forEach(c => { if (/^[a-zA-Z][\w-]*$/.test(c)) used.add(c); });
  }
};
collectClasses(js);
collectClasses(html);
// 布尔/三元里单独出现的 class=" on" 形式（如 cls += ' ok'）另行收集
for (const m of js.matchAll(/cls \+= ' ([\w-]+)'/g)) used.add(m[1]);
const missing = [...used].filter(c => !cssClasses.has(c));
ok(`用到的 ${used.size} 个类都有样式定义`, missing.length === 0, missing.length ? '缺失: ' + missing.join(', ') : '');
const unused = [...cssClasses].filter(c => !used.has(c));
console.log(`    （样式表共 ${cssClasses.size} 个类；${unused.length} 个由 JS 动态赋值或状态类，未在模板字面量里直接出现：${unused.slice(0, 14).join(', ')}${unused.length > 14 ? ' …' : ''}）`);

/* card2 是纯布局辅助类（只作为背景容器标记），确认它确实没有样式定义即可 */
if (used.has('card2') && !cssClasses.has('card2')) {
  console.log('    说明: card2 是布局辅助类，模板里配合 style 内联样式使用，无需 CSS 定义');
}

/* ---------- 2. data-* 属性：产生方 vs 处理方 ---------- */
console.log('\n[2] 交互属性是否都有事件处理（防"死按钮"）');
const HANDLED = new Set();
// document.addEventListener('click', ...) 里的 closest('[data-go],[data-opt],...') 选择器
for (const m of js.matchAll(/closest\(([^)]*)\)/g)) {
  for (const a of m[1].matchAll(/\[(data-[\w-]+)\]/g)) HANDLED.add(a[1]);
}
// g('data-xxx') / getAttribute('data-xxx') 这种读取方式
for (const m of js.matchAll(/getAttribute\('(data-[\w-]+)'\)/g)) HANDLED.add(m[1]);
// 显式绑定过的 data-nav
if (/data-nav/.test(js)) HANDLED.add('data-nav');

// 产生方：模板字符串或 HTML 里出现的 data-xxx="..."
const PRODUCED = new Set();
for (const m of html.matchAll(/\b(data-[\w-]+)=/g)) PRODUCED.add(m[1]);
// 动态拼接的：data-xxx="' + ... 形式（正则已覆盖），以及 data-set="theme" 这类
const dead = [...PRODUCED].filter(a => !HANDLED.has(a));
ok(`页面产生的 ${PRODUCED.size} 种 data 属性都有处理逻辑`, dead.length === 0, dead.length ? '死按钮: ' + dead.join(', ') : '');
const orphan = [...HANDLED].filter(a => !PRODUCED.has(a));
ok('没有"处理了但页面永不产生"的属性', orphan.length === 0, orphan.length ? '冗余: ' + orphan.join(', ') : '');

/* ---------- 3. 每个点击处理分支都对应页面上的元素 ---------- */
console.log('\n[3] data-act 分支与页面按钮一一对应');
const actsProduced = new Set([...html.matchAll(/data-act="([\w]+)"/g)].map(m => m[1]));
const actsHandled = new Set([...js.matchAll(/act === '([\w]+)'/g)].map(m => m[1]));
const actDead = [...actsProduced].filter(a => !actsHandled.has(a));
const actOrphan = [...actsHandled].filter(a => !actsProduced.has(a));
ok(`${actsProduced.size} 个 data-act 按钮都有分支处理`, actDead.length === 0, actDead.join(', '));
ok('没有多余的 data-act 分支', actOrphan.length === 0, actOrphan.join(', '));
console.log('    按钮清单:', [...actsProduced].sort().join(', '));

/* ---------- 4. 模式 / 方向 / 视图 的枚举一致性 ---------- */
console.log('\n[4] 枚举一致性');
const modeKeys = [...js.matchAll(/\{ k: '(\w+)',\s*icon:/g)].map(m => m[1]);
const expectModes = ['seq', 'rand', 'mix', 'dir', 'type', 'wrong', 'fav', 'weak', 'exam', 'remember', 'overview', 'quick', 'daily'];
ok(`模式表里有 ${expectModes.length} 种模式`, modeKeys.length === expectModes.length, modeKeys.join(','));
for (const m of expectModes) {
  const inFactory = new RegExp(`mode === '${m}'`).test(js);
  if (!inFactory) ok(`makeSession 支持模式 ${m}`, false);
}
ok(`makeSession 覆盖全部 ${expectModes.length} 种模式`, expectModes.every(m => new RegExp(`mode === '${m}'`).test(js)));
// 方向表已从 JS 移到 courses/*/course.json
const courseFiles = fs.readdirSync('courses').filter(d => fs.existsSync(`courses/${d}/course.json`));
ok('课程目录可枚举（>=2 门）', courseFiles.length >= 2, courseFiles.join(','));
const qmbMeta = JSON.parse(fs.readFileSync('courses/qmb/course.json', 'utf8'));
const qmbDirs = qmbMeta.dirs.filter(d => !d.pseudo).map(d => d.k);
ok('启明杯方向表完整（7 专业 + 校史）', qmbDirs.length === 8, qmbDirs.join(','));
ok('七方向齐全', ['js','zd','wa','ai','dz','ic','gd'].every(k => qmbDirs.includes(k)), qmbDirs.join(','));

/* ---------- 5. 移动端与可访问性细节 ---------- */
console.log('\n[5] 移动端 / 可访问性');
ok('viewport 含 viewport-fit=cover（适配刘海屏）', /viewport-fit=cover/.test(html));
ok('按钮最小点击高度 44px（--tap）', /--tap:\s*44px/.test(styleBlock));
for (const c of ['.opt', '.btn', 'nav button']) {
  const re = new RegExp(c.replace('.', '\\.') + '\\{[^}]*min-height');
  ok(`${c} 设置了 min-height`, re.test(styleBlock));
}
ok('深色模式变量完整（--bg/--text/--card 都有 html.dark 覆盖）',
  /html\.dark\{[\s\S]*?--bg:/.test(styleBlock) && /html\.dark\{[\s\S]*?--text:/.test(styleBlock) && /html\.dark\{[\s\S]*?--card:/.test(styleBlock));
ok('安全区适配（safe-area-inset-bottom 用于底部导航）', /padding-bottom:var\(--safe-b\)/.test(styleBlock));
ok('prefers-color-scheme 跟随系统', /@media \(prefers-color-scheme:dark\)/.test(styleBlock));
ok('有 aria-label 的图标按钮', (html.match(/aria-label=/g) || []).length >= 3);
ok('代码块横向可滚动（手机上不撑破布局）', /pre\{[\s\S]*?overflow-x:auto/.test(styleBlock.replace(/\n/g, '')));

console.log('\n' + (fail ? `❌ ${fail} 项未通过` : '✅ 视图层静态检查全部通过'));
process.exit(fail ? 1 : 0);
