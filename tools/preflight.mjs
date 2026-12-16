#!/usr/bin/env node
/**
 * 发布前检查：validate → build → verify → check_view → smoke
 * 用法：node tools/preflight.mjs --python python3 --html dist/期末大绩霸V1.3.1.html [--browser]
 */
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const py = get('--python', process.env.PYTHON || 'python');
const html = get('--html', 'dist/期末大绩霸V1.3.1.html');
const withBrowser = args.includes('--browser');

const steps = [
  ['题库校验', py, ['tools/validate_course.py', '--all']],
  ['构建', py, ['tools/build.py']],
  ['结构检查', py, ['tools/verify_html.py', html]],
  ['视图检查', 'node', ['tools/check_view.mjs', html]],
  ['功能烟测', 'node', ['tools/smoke2.mjs', html]],
];
if (withBrowser) steps.push(['浏览器测试', 'node', ['tests/browser/run.mjs']]);
if (withBrowser) steps.push(['存档兼容性', 'node', ['tests/browser/compat.mjs']]);

for (const [name, cmd, argv] of steps) {
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(cmd, argv, {
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });
  if (r.error) {
    console.error(`\n[preflight] ${name} 无法启动：${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) {
    console.error(`\n[preflight] ${name} 失败，已停止`);
    process.exit(r.status || 1);
  }
}
console.log('\n[preflight] 全部通过');
