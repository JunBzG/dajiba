#!/usr/bin/env bash
# V2.4.1 Gitee 镜像 / 发行版附件同步助手
# 说明：Gitee Pages 已下线；这里只做 Git 镜像与发行版附件。无凭证时不会执行任何远程操作。
# 用法：
#   GITEE_REPO=git@gitee.com:JunBzG/dajiba.git bash tools/gitee_sync.sh
# 前置：本机已有 GitHub main/tag v2.4.1；Gitee 仓库已创建且可推送（SSH key 或 token）。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
VERSION="2.4.1"
TAG="v${VERSION}"
ASSETS=(
  "dist/qimo-dajibaV${VERSION}.html"
  "dist/qimo-dajibaV${VERSION}-core.html"
  "dist/math-analysis-author-kit-V${VERSION}.zip"
  "latest.json"
  "packs/registry.json"
  "registry.json"
  "dist/site.webmanifest"
)
if [ -z "${GITEE_REPO:-}" ]; then
  echo "未设置 GITEE_REPO。示例：GITEE_REPO=git@gitee.com:JunBzG/dajiba.git bash tools/gitee_sync.sh" >&2
  echo "Gitee 账号/仓库/token/SSH 尚未提供；先完成 GitHub 发布，凭证就绪后再运行。" >&2
  exit 2
fi
echo "== 1) 检查工作树与发布资产 =="
git status --short
for f in "${ASSETS[@]}"; do
  if [ ! -f "$f" ]; then
    if [ "$f" = "dist/math-analysis-author-kit-V${VERSION}.zip" ]; then
      echo "缺少作者包 zip（发布资产）。请先执行："
      echo "  (cd docs/handoff/题库作者包 && zip -qr \"$ROOT/$f\" .)"
    elif [ "$f" = "dist/qimo-dajibaV${VERSION}.html" ] || [ "$f" = "dist/qimo-dajibaV${VERSION}-core.html" ]; then
      echo "缺少 $f，请先运行 python3 tools/build.py"
    fi
    exit 1
  fi
done
echo "== 2) 推送 main 与 tags 到 Gitee（不改写历史） =="
if ! git remote get-url gitee >/dev/null 2>&1; then
  git remote add gitee "$GITEE_REPO"
else
  echo "已有 gitee remote：$(git remote get-url gitee)"
fi
git push gitee main
git push gitee --tags
echo "== 3) 核对 Gitee 上的 tag 与主分支 =="
echo "已推送 main + ${TAG}。请在 Gitee 仓库确认 tag 与 main 同步。"
echo "== 4) Gitee 发行版/附件（网页端手工上传；API 需 token 与仓库写权限） =="
echo "发行版：${TAG}（标题：期末大绩霸 V${VERSION}）"
printf '  - %s\n' "${ASSETS[@]}"
echo "说明：Gitee 单文件 50 MB / 附件 100 MB / 仓库 500 MB；当前资产均远低于限制。"
echo "EdgeOne Pages / 自定义域名：需用户提供账号、实名、域名（可能备案）；本脚本不处理。"
echo "上传完成后，把 README 的 Gitee 下载/镜像链接补上并回归验证。"
