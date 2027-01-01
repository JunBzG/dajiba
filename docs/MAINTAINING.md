# 维护与发布指南

面向维护者。普通用户/贡献者请先读 [README](../README.md) 与 [CONTRIBUTING](../CONTRIBUTING.md)。

> 当前版本：**V2.8.0**（2027-01-02；社区习概客观题转正并入官方预置课程，动态多选 + 动态填空 + 主观题）。发布前请对照 [V2.8.0 发布说明](releases/V2.8.0.md)、[V2.7.1 发布说明](releases/V2.7.1.md)（历史）、[V2.4.2 发布说明](releases/V2.4.2.md)（历史）、[V2.4.1 发布说明](releases/V2.4.1.md)（历史）、[V2.4.0 发布说明](releases/V2.4.0.md)（历史）、[存档兼容性](存档兼容性.md)、[题库包格式](题库包格式.md) 与 [V2.4.0 需求基线](design/V2.4.0需求大对齐与待办清单.md)。

## 1. 当前仓库形态

- **单仓库（monorepo）**：源码、题库源、课程包/Registry 源、测试、文档、构建脚本与 CI 配置在同一仓库；旧 `publish/` 独立发布仓库已退休。
- 线上入口：<https://junbzg.github.io/dajiba/>（Pages 首页=核心版；`/full.html`=全量版）；Release：<https://github.com/JunBzG/dajiba/releases>。
- **V2.8.0 双构建**：`dist/期末大绩霸V2.8.0.html`（全量，4 门/2691 题，约 6.4 MB）与 `dist/期末大绩霸V2.8.0-core.html`（核心，最近 3 门/2322 题，约 5.9 MB；精确字节以 Release 实测为准）；同时生成 `qimo-dajibaV2.8.0*.html`、Pages `index.html`/`full.html`、`site.webmanifest` 与图标、`packs/`、`registry.json`、`latest.json`。
- **不入库**：`dist/`、`tests/artifacts/`、`tests/screenshots/`、`tests/baseline/`、`node_modules/`、原始 PDF/课件/笔记、`docs/handoff/**/*.zip`、`docs/handoff/**/期末大绩霸*.html`、mockups。`packs/`、`registry.json`、`latest.json` 当前已入库（由 build 生成）；`docs/images/v25/`（15 张）、`docs/images/v24/`（12 张，历史）与历史 `v21/`、`v2/` 截图入库。
- 代码 MIT；原创内容 CC BY-NC-SA 4.0；第三方内容按原权利人条款；社区/本地包版权归作者；图标由维护者提供（详见 [NOTICE](../NOTICE.md)）。不要以“全部 OSI 开源”对外宣传。

## 2. 版本发布流程

版本号以 `tools/build.py` 的 `APP_VERSION` / `APP_LABEL` 与 App 源码 `APP_VERSION` 为准；发版时用 `grep -rn "V2\.5\.0"` 反查并同步（历史/格式说明中的 V2.4.x 保留）：

- `tools/build.py`：`APP_VERSION='2.8.0'`、`APP_LABEL='V2.8.0'`、`RELEASED_AT='2027-01-02'`、`CORE_SIZE=3`、`SITE_BASE`、`AUTHOR_KIT_URL`；输出 full/core/Pages/packs/latest。
- `tools/app/*.js`：`APP_VERSION`（`10-model.js` 或构建注入处，以源码为准）；`.github` 与测试里的构建文件名。
- `tools/verify_html.py`、`tools/check_view.mjs`、`tools/check_packs.py`、`tools/check_icons.py`、`tools/smoke2.mjs`、`tools/preflight.mjs`、`tests/browser/*.mjs`：版本、full/core 文件、计数与断言。
- `tools/template.html`：`<title>`、description、favicon、`__MANIFEST_LINK__`、欢迎/关于文案。
- `README.md`、`CHANGELOG.md`、`docs/使用与原理说明.md`、`docs/题库包格式.md`、`docs/存档兼容性.md`、`docs/已知问题.md`、`docs/README.md`、`docs/MAINTAINING.md`、`tools/README.md`、`courses/README.md`、`NOTICE.md`、`LICENSE-CONTENT`。
- 发布说明 `docs/releases/VX.Y.Z.md`；截图目录 `docs/images/vX.Y.Z/`（V2.4 为 `v24`）与 `tests/browser/v24-shots.mjs`；历史截图保留。
- `latest.json`、`packs/`、`registry.json` 由 build 自动生成；`latest.json` 的下载地址必须是 Pages 直链，作者包为 Release 资产 URL。

发布步骤：

```bash
# 1) 全量检查（会构建 full/core + Pages 资产）
node tools/preflight.mjs --python python3 --browser
#    非浏览器 11 步 + 浏览器 4 套（run/compat/v24/dynamic）；当前基线：结构 220/202、视图 87、pack 28、烟测 71、兼容 95、主 27 用例/478 断言、V2.4/V2.5/V2.6 20 用例/346 断言
# 2) 更新版本号/文档/CHANGELOG/发布说明/截图；确认 stores 与许可
# 3) 从最新 main 拉发布分支（如 release/v2.7.1）→ 提交 → PR → CI test 通过 → 合并
# 4) 打 tag 并推送（触发 release.yml）
git tag -a v2.7.1 -m "v2.7.1"
git push origin v2.7.1
```

`release.yml`：tag `v*` 触发 → `node tools/preflight.mjs --python python3 --browser` → 用 tag 版本核对 `dist/qimo-dajibaVX.Y.Z.html` / `-core.html` → 在 `docs/handoff/题库作者包/` 打包 **`qimo-dajiba-author-kit-VX.Y.Z.zip`**（V2.4.2 起新前缀；V2.4.1 旧名已就地更正；V2.4.0 历史旧名保留）→ 上传 full/core/作者包 → 校验三个 Release 资产 HTTP 200。`docs/releases/VX.Y.Z.md` 存在时仅提示（不会自动作为 Release 正文）；发布时请把发布说明要点同步到 GitHub Release 描述。

Pages 工作流：`main` 更新/手动触发 → `node tools/preflight.mjs --python python3`（非浏览器 11 步，会构建 full/core + Pages 资产）→ 校验 `dist/` 含 `index.html`（核心）、`full.html`（全量）、`site.webmanifest`、图标、`latest.json`、`registry.json` → 整个 `dist/` 作为 Pages 产物部署，并跑 `check_icons --pages` + 双 `verify_html`。**不要只挑一个 HTML 部署**，否则 manifest/图标/packs 404。

## 3. 发布后检查

- Pages：`/`（核心，3 门 2322 题）、`/full.html`（4 门 2691 题）、`/qimo-dajibaV2.8.0.html`、`/qimo-dajibaV2.8.0-core.html`、`/site.webmanifest`、`/icon-192.png`、`/icon-512.png`、`/icon-512-maskable.png`、`/apple-touch-icon.png`、`/favicon-32.png`、`/favicon.ico`、`/latest.json`、`/registry.json`、`/packs/official/*.qmb-bank.json`、`/packs/community/*.qmb-bank.json`（当前 `demo-course`）均 200。
- Release：资产含 full、core、作者包 zip（`qimo-dajiba-author-kit-VX.Y.Z.zip`）；`latest.json` 的 `authorKit` URL 与实际资产名一致（V2.4.1 旧名已替换为 `qimo-dajiba-author-kit-V2.4.1.zip`；V2.4.0 历史旧名保留）；`registry.json` 的 sha/size 与包文件一致。
- App 内：检查更新读到 `latest.json`；课程库列出官方/社区；核心版可安装启明杯；完整备份可恢复；图标/manifest 生效（非截断）。
- 历史：`docs/images/v21/`、`docs/images/v2/`、旧发布说明保留；历史截图目录不要删。
- Gitee：**已上线**（2026-12-31，<https://gitee.com/junbzg/qmdjb>；当前 v2.8.0，**V2.8.0 已同步（2027-01-02）**；镜像 + 发行版附件；Gitee Pages 已下线，无在线网页）；后续版本用 `tools/gitee_sync.sh` 同步；腾讯云/EdgeOne 本轮暂缓。详见 [Gitee 与国内入口同步清单](Gitee与国内入口同步清单.md)。

## 4. 源码与构建布局

- **单文件**：`tools/build.py` 把 `courses/`、`tools/app/*.js`（按显式 `module_order` 拼接）、`tools/app/theme.css`、`tools/template.html`、KaTeX、知识卡打包成 full/core 单文件；并生成 Pages 资产、`packs/`、`registry.json`、`latest.json`。
- **当前 `module_order`**：`10-model / 20-store / 22-packs / 30-select / 35-utils / 40-shell / 50-practice / 55-run / 60-lists / 65-builder / 66-workspace / 68-search / 70-exam / 80-me / 85-catalog / 90-events` + `theme.css` / `workspace.css`（以 `tools/build.py` 为准）；V2.7.1 新增 `66-workspace.js` 与 `workspace.css`；新增模块请同步 build 顺序、[tools/README.md](../tools/README.md) 与本文。
- **模板**：`tools/template.html` 是页面骨架（侧边栏/底部导航、顶栏、运行栏、SVG sprite、no-JS 提示、`__CSS__` / `__DATA__` / `__KATEX_CSS__` / `__KATEX_JS__` / `__APP__` / `__MANIFEST_LINK__` 占位符）；单文件内只保留 32 favicon；V2.7.1 桌面侧栏含「题库检索」入口。
- **课程包**：`courses/` 是官方源；`packs/official/`、`packs/registry.json`、`latest.json` 由 build 生成；`packs/community/` 手工审核收录（当前示例）；`examples/示例题库.json` 为 V2 示例；作者包源在 `docs/handoff/题库作者包/`（zip 不入库）。
- **测试**：`tools/smoke2.mjs`（Node 最小 DOM 桩/功能烟测）、`tools/check_view.mjs`（视图静态）、`tools/check_icons.py`（图标/manifest）、`tools/check_packs.py`（课程包/Registry/latest）、`tools/verify_html.py`（结构；220/202，含 2 项回退页回归）、`tests/browser/run.mjs`（真实浏览器端到端）、`tests/browser/compat.mjs`（旧存档兼容）、`tests/browser/v24.mjs`（V2.4/V2.5/V2.6/V2.8 专项；20 用例/345 断言）、`tests/browser/dynamic.mjs`（动态选项池/完整要点/命题卡闪记/自动卡/动态挖空；57 断言）、`tests/browser/v25-shots.mjs`（V2.6 截图）。当前数量见 [V2.8.0 发布说明](releases/V2.8.0.md)；实际以 CI/preflight 为准。

## 5. 常见维护任务

- **更新题库**：改 `courses/<id>/*.json`；若为内容实质更新，更新 `course.json.updatedAt`（并考虑 `version`）；`validate_course.py --all` → `build.py` → `check_packs.py` → 测试 → 更新 `CHANGELOG`/README/课程 README/CREDITS。`updatedAt` 变化可能改变**新用户**初始顺序；已有用户保留。
- **新增课程**：按 [courses/README.md](../courses/README.md)；`course.json` 必填 `id/name/dirs`，建议填 `updatedAt/version/author/license/credits`；进预装/核心需维护者合并与构建（核心=最近 3 门官方；全量=全部官方）。只给用户用可做成课程包（`packs/` 或本地导入），不参与预装/核心。
- **社区包收录/下架**：按 [packs/community/README.md](../packs/community/README.md)；作者明确许可 + 作者/许可/来源；更新 `packs/community/` → `build.py`（生成 Registry）→ `check_packs` → 测试；下架时删除包/条目并重新 build，通知作者；版权/侵权按 NOTICE 处理。
- **旧版兼容**：旧存档/旧课程包/旧 `qmb_banks_v1`/旧 `knowledge.json`/旧 `idAliases` 必须保持可导入；新增字段/迁移要幂等；每次大版本补 `compat.mjs` 与 `v24.mjs` 回归；旧键保留、不自动改写。
- **存档/备份变更**：修改 `S` 结构或完整备份格式时同步 [存档兼容性](存档兼容性.md)、[使用与原理说明](使用与原理说明.md)、预览/合并/覆盖规则、`v24.mjs` 与 `compat.mjs`；确认前零写入。
- **图标/Pages**：只改 `site/` 与 `template.html` 的 32 favicon；运行 `check_icons.py` 离线 + `--pages`；不要把大图内嵌回单文件；不要引入 SW/PWA/外链 CDN；manifest 无外链。图标素材来源/许可写入 NOTICE。
- **截图**：`node tests/browser/v24-shots.mjs` 生成 `tests/screenshots/v24/` + `docs/images/v24/` + README 清单 + manifest；需先构建最新 dist；历史 v21/v2 不删；改 UI 时同步 README/使用说明/发布说明中的清单。
- **文档审计**：发布前 `grep -RIn "V2\.6\.0\|V2\.5\.3\|V2\.4\.2"` 区分当前/历史/合法引用；当前口径应只写 V2.8.0 与对应 `V2.8.0` 资产/路径，V2.5.x/V2.4.x 仅保留在历史发布/设计/格式引入说明；历史发布说明/截图/设计记录中的旧值（如 V2.2.0/4.81 MB/旧断言数）保留。
- **Gitee**：已上线；后续版本按 [Gitee 与国内入口同步清单](Gitee与国内入口同步清单.md) 用 `tools/gitee_sync.sh --version X.Y.Z` 推 main/tags + 发行版附件；Gitee Pages 不可用，不能宣称有 Gitee 在线网页；腾讯云/EdgeOne 待另开任务。
- **依赖**：Dependabot 自动 PR 已关闭；每次发版前按 [依赖升级与发版检查](依赖升级与发版检查.md) 统一检查 Actions 与 `tests/browser` 依赖；升级后跑完整 preflight。

## 6. 安全与边界

- 安全报告按 [SECURITY.md](../SECURITY.md) 私密处理。
- 不做签名、不做 SW/PWA、不做自动更新/自动安装、不做防篡改承诺；SHA 仅完整性/清单/去重；来源按渠道不信任包内自声明；`minAppVersion`/`packFormatVersion` 做兼容拒绝；`sha256` 不一致只警告。
- 题库/课程包校验必须拒恶意/超限/错 schema；不执行任何包内脚本；图片/SVG/HTML/脚本/PDF 一律不支持；导入预览确认前零写入。
- 不要把 token、账号、用户存档、完整备份或 `.env` 提交进仓库；GitHub secret 仅放 Actions 所需（当前工作流不需要额外 secret）。
- 完整备份含第三方/作者内容，文档与 UI 必须提示仅个人迁移、勿公开分享；`NOTICE`/课程许可同步。

## 7. 维护者清单

- [ ] README / 使用说明 / 发布说明 / 存档兼容性 / 题库包格式与当前版本、在线链接、资产一致
- [ ] 版本号在所有默认路径、workflow、tests 中同步（`grep -rn "V2\.4\.0"`）
- [ ] `LICENSE` / `LICENSE-CONTENT` / `NOTICE` / 课程许可随社区/本地/备份/图标变化更新
- [ ] `python3 tools/validate_course.py --all`、`validate_blank_kinds.py`、`node tools/preflight.mjs --python python3 --browser` 通过
- [ ] 结构 220/202、视图 87、pack 26、烟测 71、兼容 95、主 27/478、V2.4/V2.5/V2.6/V2.8 20/345（以 CI 为准）
- [ ] `dist/` 未入库；无原始 PDF/课件/用户数据/个人路径；`tests/artifacts/`、`node_modules/` 未入库；`packs/`/`latest.json` 与 build 一致
- [ ] CI、Pages、Release 均成功；Release 资产名与 tag 一致（full/core/作者包）；Pages 首页=核心、`/full.html`=全量、图标/manifest/packs/latest 200
- [ ] 历史发布说明/截图保留；`docs/images/v24/README.md` 与 12 张图一致
- [ ] Gitee 已上线时文档写“镜像/附件已上线，无 Gitee Pages”；腾讯云/EdgeOne 未就绪写“暂缓/待同步”，不写已上线
- [ ] 第三方版权/署名问题已处理或有明确待办；完整备份/社区包边界已写入文档与 UI
