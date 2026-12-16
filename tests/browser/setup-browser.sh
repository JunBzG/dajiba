#!/usr/bin/env bash
# Linux/WSL 浏览器测试运行时：直接走 npm registry，避免 Playwright CDN 下载 200MB 浏览器。
# 依赖安装到 tests/browser/node_modules，不修改系统包。
set -euo pipefail
cd "$(dirname "$0")"

install_tar() {
  local name="$1" version="$2"
  local base="${name##*/}"
  local url="https://registry.npmjs.org/${name}/-/${base}-${version}.tgz"
  local tmp tgz current
  current="$(node -p "require('./node_modules/${name}/package.json').version" 2>/dev/null || true)"
  if [ "$current" = "$version" ]; then
    echo "==> ${name}@${version} 已安装，跳过"
    return
  fi
  tmp="$(mktemp -d)"
  tgz="$tmp/pkg.tgz"
  echo "==> ${name}@${version}"
  curl -fL --retry 3 --retry-delay 2 -o "$tgz" "$url"
  tar -xzf "$tgz" -C "$tmp"
  rm -rf "node_modules/${name}"
  mkdir -p "node_modules/${name}"
  cp -a "$tmp/package/." "node_modules/${name}/"
  rm -rf "$tmp"
}

mkdir -p node_modules
install_tar playwright-core 1.65.2
install_tar @sparticuz/chromium 158.0.1
install_tar modern-tar 0.8.7

echo "==> 验证 Chromium"
node - <<'NODE'
(async () => {
  const { launchBrowser } = await import('./runtime.mjs');
  const browser = await launchBrowser();
  const page = await browser.newPage();
  await page.goto('data:text/html,<title>ok</title><h1>ok</h1>');
  const text = await page.textContent('h1');
  await browser.close();
  if (text !== 'ok') throw new Error('browser smoke failed');
  console.log('Chromium OK');
})();
NODE
