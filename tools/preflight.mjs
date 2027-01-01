#!/usr/bin/env node
/**
 * 发布前检查（V2.0.0）：validate_course → validate_blank_kinds → build → verify_html → check_view → smoke2
 * 可选：--browser 追加真实浏览器端到端测试（run.mjs）、存档兼容性测试（compat.mjs）、V2.4 专项（v24.mjs）与动态选项池专项（dynamic.mjs）。
 *
 * 用法：
 *   node tools/preflight.mjs                              # 默认检查 dist/期末大绩霸V2.8.0.html（全量）+ core（核心）
 *   node tools/preflight.mjs --html dist/xxx.html         # 指定构建产物路径（build.py 输出到该路径）
 *   node tools/preflight.mjs --python python3             # 指定 Python（默认 python3，可用环境变量 PYTHON）
 *   node tools/preflight.mjs --browser                    # 追加 Playwright 浏览器测试（需已安装浏览器）
 *   node tools/preflight.mjs --no-build                   # 跳过构建（直接检查现有 dist）
 *
 * 说明：
 *   · 所有步骤从仓库根目录执行；任一步骤失败时仍会尽量跑完后续独立步骤，最后以非 0 退出码结束。
 *   · 构建失败时跳过依赖构建产物的步骤；--browser 测试需先完成构建。
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d;
};
const has = k => args.includes(k);
const py = get('--python', process.env.PYTHON || 'python3');
const htmlArg = get('--html', path.join('dist', '期末大绩霸V2.8.0.html'));
const coreArg = get('--core', path.join('dist', '期末大绩霸V2.8.0-core.html'));
const html = path.isAbsolute(htmlArg) ? htmlArg : path.resolve(ROOT, htmlArg);
const withBrowser = has('--browser');
const noBuild = has('--no-build');
const relHtml = html.startsWith(ROOT + path.sep) ? path.relative(ROOT, html) : html;
const core = path.isAbsolute(coreArg) ? coreArg : path.resolve(ROOT, coreArg);
const relCore = core.startsWith(ROOT + path.sep) ? path.relative(ROOT, core) : core;

if (has('--help') || has('-h')) {
  console.log('用法: node tools/preflight.mjs [--python <python3>] [--browser] [--no-build]（V2.4 同时检查 full + core + Pages 图标/结构）');
  process.exit(0);
}

const steps = [
  { id: 'validate_course', label: '题库校验', cmd: py, argv: ['tools/validate_course.py', '--all'], needsBuild: false },
  { id: 'validate_blank_kinds', label: '填空类型校验', cmd: py, argv: ['tools/validate_blank_kinds.py'], needsBuild: false },
  ...(noBuild ? [] : [{ id: 'build', label: '构建全量 + 核心 + Pages 资产', cmd: py, argv: ['tools/build.py'], needsBuild: false }]),
  { id: 'verify_full', label: '结构检查 · 全量', cmd: py, argv: ['tools/verify_html.py', html], needsBuild: true },
  { id: 'verify_core', label: '结构检查 · 核心', cmd: py, argv: ['tools/verify_html.py', core], needsBuild: true },
  { id: 'check_view_full', label: '视图静态检查 · 全量', cmd: 'node', argv: ['tools/check_view.mjs', html], needsBuild: true },
  { id: 'check_view_core', label: '视图静态检查 · 核心', cmd: 'node', argv: ['tools/check_view.mjs', core], needsBuild: true },
  { id: 'check_icons_offline', label: '图标/manifest 检查 · 离线单文件', cmd: py, argv: ['tools/check_icons.py', html, '--site', path.dirname(html)], needsBuild: true },
  { id: 'check_icons_pages', label: '图标/manifest 检查 · Pages 入口', cmd: py, argv: ['tools/check_icons.py', path.join(path.dirname(html), 'index.html'), '--site', path.dirname(html), '--pages'], needsBuild: true },
  { id: 'check_packs', label: '课程包 / Registry / latest 一致性', cmd: py, argv: ['tools/check_packs.py'], needsBuild: true },
  { id: 'smoke2', label: '功能烟测', cmd: 'node', argv: ['tools/smoke2.mjs', html], needsBuild: true },
];
if (withBrowser) {
  steps.push({ id: 'browser_run', label: '浏览器端到端测试', cmd: 'node', argv: ['tests/browser/run.mjs'], needsBuild: true });
  steps.push({ id: 'browser_compat', label: '存档兼容性测试', cmd: 'node', argv: ['tests/browser/compat.mjs'], needsBuild: true });
  steps.push({ id: 'browser_v24', label: 'V2.4 专项浏览器测试', cmd: 'node', argv: ['tests/browser/v24.mjs'], needsBuild: true });
  steps.push({ id: 'browser_dynamic', label: '动态选项池/闪记卡专项浏览器测试', cmd: 'node', argv: ['tests/browser/dynamic.mjs'], needsBuild: true });
}

console.log(`[preflight] 目标产物：${relHtml}（全量） + ${relCore}（核心）`);
console.log(`[preflight] Python：${py} · 浏览器测试：${withBrowser ? '开启' : '关闭'} · 构建：${noBuild ? '跳过' : '执行'}`);
if (!noBuild && !withBrowser) console.log('[preflight] 提示：加 --browser 可追加 Playwright 端到端与存档兼容性测试');

if (noBuild && (!fs.existsSync(html) || !fs.existsSync(core))) {
  console.error(`[preflight] ❌ 指定了 --no-build，但构建产物不存在：${relHtml} / ${relCore}`);
  process.exit(1);
}

const results = [];
let buildFailed = false;
let spawnFailed = false;
const t0 = Date.now();

for (let i = 0; i < steps.length; i++) {
  const step = steps[i];
  const no = `[${i + 1}/${steps.length}]`;
  if (step.needsBuild && buildFailed) {
    console.log(`\n${no} ${step.label} —— 跳过（构建失败）`);
    results.push({ ...step, status: 'skipped', ms: 0 });
    continue;
  }
  const needed = step.id === 'verify_core' || step.id === 'check_view_core' ? core : html;
  if (step.needsBuild && !fs.existsSync(needed)) {
    console.log(`\n${no} ${step.label} —— 跳过（未找到构建产物 ${needed.startsWith(ROOT) ? path.relative(ROOT, needed) : needed}）`);
    results.push({ ...step, status: 'skipped', ms: 0 });
    if (step.id === 'verify_full' || step.id === 'verify_core') buildFailed = true;
    continue;
  }
  console.log(`\n${no} ${step.label} —— ${step.cmd} ${step.argv.join(' ')}`);
  const started = Date.now();
  const r = spawnSync(step.cmd, step.argv, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });
  const ms = Date.now() - started;
  if (r.error) {
    console.error(`\n[preflight] ✗ ${step.label} 无法启动：${r.error.message}`);
    if (r.error.code === 'ENOENT') console.error(`[preflight] 请确认已安装 ${step.cmd}（可用 --python 指定 Python 解释器）`);
    results.push({ ...step, status: 'error', ms });
    spawnFailed = true;
    if (step.id === 'build') buildFailed = true;
    continue;
  }
  const ok = r.status === 0;
  if (ok) {
    console.log(`[preflight] ✓ ${step.label} 通过（${(ms / 1000).toFixed(1)}s）`);
    results.push({ ...step, status: 'pass', ms });
  } else {
    console.error(`\n[preflight] ✗ ${step.label} 失败（退出码 ${r.status ?? 'signal ' + r.signal}，${(ms / 1000).toFixed(1)}s）`);
    results.push({ ...step, status: 'fail', ms, code: r.status ?? 1 });
    if (step.id === 'build') buildFailed = true;
  }
}

// ------------------------------------------------------------------
const failed = results.filter(r => r.status === 'fail' || r.status === 'error');
const passed = results.filter(r => r.status === 'pass');
const skipped = results.filter(r => r.status === 'skipped');
const total = ((Date.now() - t0) / 1000).toFixed(1);

console.log('\n================ 预检汇总 ================');
for (const r of results) {
  const mark = r.status === 'pass' ? '✓' : r.status === 'skipped' ? '－' : '✗';
  const detail = r.status === 'pass' || r.status === 'fail' ? `  ${(r.ms / 1000).toFixed(1)}s` : '';
  console.log(`  ${mark} ${r.label}${detail}${r.status === 'skipped' ? '（已跳过）' : ''}`);
}
console.log(`  通过 ${passed.length} / 执行 ${passed.length + failed.length} / 跳过 ${skipped.length} · 总耗时 ${total}s`);

if (spawnFailed) {
  console.error('\n[preflight] ❌ 有步骤因缺少可执行程序而未能启动，请先修复环境');
  process.exit(1);
}
if (failed.length) {
  console.error(`\n[preflight] ❌ 预检未通过：${failed.map(r => r.label).join('、')}`);
  process.exit(failed[0].code || 1);
}
console.log(`\n[preflight] ✅ 全部通过（${passed.length} 项）· 目标：${relHtml}`);
process.exit(0);
