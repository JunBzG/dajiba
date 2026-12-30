# Gitee 镜像与国内入口同步清单（V2.4.2）

> 状态：**待用户提供凭证/账号/域名（12B / M6）**；GitHub Pages、Release、CI 已先行可用。  
> 重要：**Gitee Pages 已下线（2024-05 起）**，不可再使用；Gitee 只做 Git 镜像 + 发行版附件。国内网页入口选 EdgeOne Pages / 自建静态托管（需账号/实名/域名，可能备案）。
>
> 作者包资产：**V2.4.2 起统一为 `qimo-dajiba-author-kit-V2.4.2.zip`**（全课程通用；与 App 资产同前缀）。V2.2 的 `math-analysis-author-kit-*` 只适用于当时；V2.4.1 旧名已更正为 `qimo-dajiba-author-kit-V2.4.1.zip`；V2.4.0 历史旧名保留。

## 1. 需要用户提供

| 项 | 说明 | 是否阻塞 GitHub 发布 |
|---|---|---|
| Gitee 仓库 | 公开仓库（建议 `JunBzG/dajiba`），已实名；Gitee 免费仓库 500 MB、单文件 50 MB、附件 100 MB | 否 |
| 推送方式 | SSH 公钥（推荐）或 HTTPS 私人令牌 | 否 |
| Gitee 发行版 | v2.4.2 发行版 + 附件上传权限 | 否 |
| EdgeOne / 静态托管 | 账号、实名、域名（可能备案）、部署方式（Pages/CLI/控制台） | 否；不做也可只镜像+附件 |
| 镜像策略 | 仅镜像 `main` + tag，还是也镜像 PR/分支 | 否 |

把上述信息提供给维护者后，再执行本清单；不要将 token/SSH 私钥写入仓库、Issue 或聊天记录。

## 2. Git 镜像（main + tag）

```bash
# 在干净的 main（已合并 V2.4.2 并打好 tag v2.4.2）上：
GITEE_REPO=git@gitee.com:JunBzG/dajiba.git bash tools/gitee_sync.sh
```

脚本会：检查构建/作者包资产是否存在 → 添加 `gitee` remote → 推送 `main` 与 `--tags` → 打印发行版附件清单。  
不会自动做：上传 Gitee 发行版、EdgeOne 部署、改写已公开历史、推送未合并分支。

**同步验证**：Gitee 仓库 `main` 顶端 = GitHub `main` 顶端；tag `v2.4.2` 存在且指向同一提交；仓库文件可公开访问；README/许可证/署名完整。

## 3. Gitee 发行版与附件

在 Gitee 仓库「发行版」新建 `v2.4.2`，标题 `期末大绩霸 V2.4.2`，正文可直接用 `docs/releases/V2.4.2.md`；附件清单（均为可直接下载的静态文件）：

| 附件 | 路径 | 用途 |
|---|---|---|
| 全量 App | `dist/qimo-dajibaV2.4.2.html` | 全部官方预装（单文件离线） |
| 核心 App | `dist/qimo-dajibaV2.4.2-core.html` | 核心版（最近 3 门官方预装） |
| 作者包 | `dist/qimo-dajiba-author-kit-V2.4.2.zip` | 完整作者包（模板/校验器/预览器/示例/文档） |
| 课程 Registry | `packs/registry.json` | 官方 + 社区课程索引（sha/size/download） |
| 静态更新清单 | `latest.json` | 检查更新（读取官方下载地址） |
| 图标/manifest | `dist/site.webmanifest` + `icon-*.png`/`apple-touch-icon.png`/`favicon.ico` | 可选；Pages 用 |
| 官方/社区课程包 | `packs/official/*.qmb-bank.json`、`packs/community/demo-course.qmb-bank.json` | 可选；独立下载/镜像 |

作者包 zip 由 Release 工作流或本地命令生成（不入库）：

```bash
(cd docs/handoff/题库作者包 && zip -qr "../../dist/qimo-dajiba-author-kit-V2.4.2.zip" .)
```

**注意**：`latest.json` 的下载地址默认指向 GitHub Pages；Gitee 镜像上线后，如需国内优先，可在 Gitee 版 `latest.json` 中改用 Gitee 附件地址（保持字段与版本一致），并让 README 同时列出 GitHub/Gitee 入口。课程包的 `sha256` 只做完整性，不随镜像改变。

## 4. 国内网页入口（EdgeOne Pages / 其他静态托管）

目的：让国内用户无需访问 GitHub Pages 也能打开 / 下载。Gitee 无 Pages，选 EdgeOne Pages 或其它静态站。

需要准备：

1. EdgeOne Pages 账号 + 实名；若用自定义域名，准备域名（可能备案）。
2. 站点源：GitHub 构建产物 `dist/`（或 Gitee 镜像里同样的 `dist/`）。应包含：
   - `index.html`（核心版，带 manifest 链接）、`full.html`（全量版）
   - `qimo-dajibaV2.4.2.html`、`qimo-dajibaV2.4.2-core.html`
   - `site.webmanifest`、`favicon-32.png`、`favicon.ico`、`icon-192.png`、`icon-512.png`、`icon-512-maskable.png`、`apple-touch-icon.png`
   - `registry.json`、`latest.json`、`packs/`、`.nojekyll`
3. 部署后验证：
   - 首屏 `index.html` 200；`full.html` 200；`latest.json`/`registry.json` 200；manifest 与 6 个图标 200；
   - `python3 tools/check_icons.py <site>/index.html --site <site> --pages` 通过；
   - App 内 `检查更新` 指向国内 `latest.json` 时能读到；下载按钮可直链下载；
   - `file://`/移动端浏览器限制按 README 说明，不承诺原生/PWA/自动更新。

**不在本项目范围**：替用户注册账号、实名认证、购买域名/备案、代管 token。EdgeOne 未就绪时，GitHub Pages + Release 已可用；Gitee 镜像与附件作为国内下载备选。

## 5. 完成后更新

- README：增加 Gitee 仓库、Gitee Release 资产、EdgeOne/国内入口链接（如已上线）。
- `latest.json`：如需国内优先，增加 `mirrors` 或改用 Gitee 资产 URL；同步更新 `docs/releases/V2.4.2.md`。
- 检查所有链接 HTTP 200；Gitee 与 GitHub 版本/许可/署名一致。
- 记录凭证提供日期与验证结果；**未完成前不得在 README 宣称 Gitee/EdgeOne 已上线**。
