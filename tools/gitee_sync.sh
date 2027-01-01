#!/usr/bin/env bash
# Gitee 镜像 / 发行版同步助手（V2.4.2+）
# - 推 main + tags 到 Gitee（默认 git@gitee.com:junbzg/qmdjb.git，使用账户 SSH 公钥）
# - 读取本机 Gitee token（默认 ~/.config/dajiba/gitee.env，或 GITEE_TOKEN 环境变量），
#   通过 API 创建发行版并上传 full/core/作者包/latest/registry 附件（已存在则跳过）。
# - 不会打印 token；不会把 token 写入仓库；不会部署 EdgeOne。
# 用法：
#   bash tools/gitee_sync.sh --version 2.4.2
#   GITEE_REPO=git@gitee.com:junbzg/qmdjb.git GITEE_SLUG=junbzg/qmdjb bash tools/gitee_sync.sh --version 2.4.2
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION=""
while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="${2:-}"; shift 2 ;;
    --version=*) VERSION="${1#*=}"; shift ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "未知参数：$1" >&2; exit 2 ;;
  esac
done
if [ -z "$VERSION" ]; then
  VERSION="$(python3 -c 'import json;print(json.load(open("latest.json"))["app"]["version"])')"
fi
TAG="v${VERSION}"
GITEE_SLUG="${GITEE_SLUG:-junbzg/qmdjb}"
GITEE_REPO="${GITEE_REPO:-git@gitee.com:${GITEE_SLUG}.git}"
TOKEN_FILE="${GITEE_TOKEN_FILE:-$HOME/.config/dajiba/gitee.env}"
TOKEN="${GITEE_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f "$TOKEN_FILE" ]; then
  TOKEN="$(tr -d '\r\n' < "$TOKEN_FILE")"
fi

echo "== 1) 检查版本与发布资产（${TAG}） =="
ASSETS=(
  "dist/qimo-dajibaV${VERSION}.html"
  "dist/qimo-dajibaV${VERSION}-core.html"
  "dist/qimo-dajiba-author-kit-V${VERSION}.zip"
  "latest.json"
  "packs/registry.json"
)
for f in packs/official/*.qmb-bank.json packs/community/*.qmb-bank.json; do
  [ -f "$f" ] && ASSETS+=("$f")
done
if [ ! -f "dist/qimo-dajibaV${VERSION}.html" ] || [ ! -f "dist/qimo-dajibaV${VERSION}-core.html" ]; then
  echo "缺少构建产物；请先运行 python3 tools/build.py 并完成发布构建。" >&2
  exit 1
fi
if [ ! -f "dist/qimo-dajiba-author-kit-V${VERSION}.zip" ]; then
  echo "缺少作者包 zip；从 docs/handoff/题库作者包 生成..."
  (cd docs/handoff/题库作者包 && zip -qr "$ROOT/dist/qimo-dajiba-author-kit-V${VERSION}.zip" .)
fi
for f in "${ASSETS[@]}"; do
  [ -f "$f" ] || { echo "缺少 $f" >&2; exit 1; }
done
echo "资产就绪：${ASSETS[*]}"

echo "== 2) 推送 main 与 tags 到 Gitee =="
if ! git remote get-url gitee >/dev/null 2>&1; then
  git remote add gitee "$GITEE_REPO"
fi
git push gitee main
git push gitee --tags
echo "已推送 main + tags（${TAG}）。"

if [ -z "$TOKEN" ]; then
  echo "未找到 Gitee token（$TOKEN_FILE 或 GITEE_TOKEN）；跳过发行版/附件。"
  echo "可手工在 https://gitee.com/${GITEE_SLUG}/releases 新建 ${TAG} 并上传：${ASSETS[*]}"
  exit 0
fi

echo "== 3) 创建/复用 Gitee 发行版并上传附件 =="
export GITEE_TOKEN="$TOKEN" GITEE_SLUG="$GITEE_SLUG" TAG="$TAG" VERSION="$VERSION"
python3 - <<'PY'
import json, os, urllib.request, urllib.error
token=os.environ['GITEE_TOKEN']; slug=os.environ['GITEE_SLUG']; tag=os.environ['TAG']; version=os.environ['VERSION']
api=f'https://gitee.com/api/v5/repos/{slug}'
def req(method, path, data=None, headers=None):
    h={'Authorization':'token '+token}; h.update(headers or {})
    r=urllib.request.Request(api+path, data=data, headers=h, method=method)
    with urllib.request.urlopen(r, timeout=60) as resp:
        raw=resp.read(); return json.loads(raw) if raw else {}
# 查发行版（Gitee 对不存在的 tag 可能返回 200 + null，需要按空值处理）
try:
    rel=req('GET', f'/releases/tags/{tag}')
    if not rel:
        raise KeyError('release not found')
    print('复用发行版：', rel.get('id'), rel.get('name'))
except (urllib.error.HTTPError, KeyError) as e:
    if isinstance(e, urllib.error.HTTPError) and e.code != 404: raise
    notes_path=f'docs/releases/V{version}.md'
    notes=open(notes_path).read() if os.path.exists(notes_path) else f'期末大绩霸 V{version}'
    note=f'> Gitee 镜像/发行版：<https://gitee.com/{slug}> · <https://gitee.com/{slug}/releases/tag/{tag}>。本页附件与 GitHub Release 同内容；Gitee 仅做 Git 镜像与发行版附件（Gitee Pages 已下线）。\n\n'
    payload=json.dumps({'access_token':token,'tag_name':tag,'name':f'期末大绩霸 V{version}','body':note+notes,'prerelease':False,'target_commitish':'main'}).encode()
    rel=req('POST','/releases',payload,{'Content-Type':'application/json'})
    print('创建发行版：', rel.get('id'), rel.get('name'))
open('/tmp/gitee-release-id','w').write(str(rel.get('id')))
open('/tmp/gitee-release-assets.txt','w').write('\n'.join(a.get('name','') for a in rel.get('assets',[])))
PY
ID="$(cat /tmp/gitee-release-id)"
for f in "${ASSETS[@]}"; do
  base="$(basename "$f")"
  if grep -qxF "$base" /tmp/gitee-release-assets.txt 2>/dev/null; then
    echo "已存在，跳过：$base"
    continue
  fi
  echo "上传：$base"
  curl -fsS --max-time 180 -X POST "https://gitee.com/api/v5/repos/${GITEE_SLUG}/releases/${ID}/attach_files" \
    -F "access_token=${TOKEN}" -F "file=@${f}" \
    | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  ->", d.get("name"), d.get("size"), d.get("browser_download_url"))'
done

echo "== 4) 完成 =="
echo "Gitee 仓库：https://gitee.com/${GITEE_SLUG}"
echo "Gitee 发行版：https://gitee.com/${GITEE_SLUG}/releases/tag/${TAG}"
echo "注意：Gitee 仅镜像/附件；Gitee Pages 已下线，EdgeOne/腾讯云另议。"
