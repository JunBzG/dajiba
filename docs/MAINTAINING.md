# 维护与发布指南

面向维护者。普通用户/贡献者请先读 [README](../README.md) 与 [CONTRIBUTING](../CONTRIBUTING.md)。

> 当前版本：**V2.0.0**（2026-12-20）。V2.0.0 是一次信息架构与视觉重构，改动范围大；发布前请把本文与 [V2.0.0 发布说明](releases/V2.0.0.md)、[存档兼容性](存档兼容性.md)、[V2.0.0 设计记录](design/V2.0.0信息架构重构.md) 一起核对。

## 1. 当前仓库形态

- 本仓库为**单仓库（monorepo）**：源码、题库源、测试、文档、构建脚本与 CI 配置在同一仓库。
- 旧方案中的 `publish/` 独立发布仓库已退休；线上 Pages 与 Release 由本仓库的 GitHub Actions 产出。
- `dist/`、`tests/artifacts/`、`node_modules/`、`tests/screenshots/`（含 `before/` 与 `final/`）、原始 PDF/课件/笔记不入库；**`docs/images/v2/`**（30 张发布截图 + `compare-before-after.png` + `README.md` 清单）随仓库提交。
- 代码 MIT；原创内容 CC BY-NC-SA 4.0；第三方内容按原权利人条款（见 [NOTICE](../NOTICE.md)）。不要以“全部 OSI 开源”对外宣传。

## 2. 首次上线检查（迁移自旧发布仓库时）

1. 备份现有 `JunBzG/dajiba` 发布仓库/标签/Release；确认要保留的 Issue 与历史。
2. 决定远端方案：
   - 继续使用 `https://github.com/JunBzG/dajiba`：先 clone 旧仓库，再叠加本仓库内容（避免直接 force push 丢失旧 tag/Release 历史）；或将本仓库作为新的 `main` 并按 GitHub 文档迁移标签/Release。
   - 新建仓库：更新本仓库中 README、源码里的 `REPO_URL`/`ISSUE_URL`（`tools/app/*.js`）、`.github` 徽章、NOTICE 的联系信息与测试中的仓库假设。
3. 本仓库初始化时**没有添加 remote**（避免误推）；确认方案后再执行 `git remote add origin ...`。
4. 在仓库 Settings → Pages 将 Source 设为 **GitHub Actions**（不是旧的分支/`publish` 目录）。
5. 开启分支保护：`main` 要求 PR、至少 1 个 review、CI 必须通过；禁止直接 push（管理员可按需豁免）。
6. 按需创建标签：`bug`、`enhancement`、`question`、`good first issue`、`help wanted`、`area: ...`。Issue 模板会用到这些标签。
7. 启用 GitHub Security Advisories（私密漏洞报告），核对 `SECURITY.md` 的联系方式与支持版本表。
8. 首次推送后，检查 Actions 中 CI、Pages、Release 是否正常；Pages 部署后核对在线版链接与文件哈希。
9. 旧 `publish/` 仓库保留只读一段时间，确认线上稳定后再归档/停用。

## 3. 版本发布流程

版本号以 `APP_VERSION` 为准；发版时同步以下位置（用 `grep -rn "V2\.0\.0"` 反查最稳妥）：

- `tools/app/*.js`：`APP_VERSION`（当前 `V2.0.0`；实际所在模块以源码为准）
- `tools/build.py`：默认输出 `dist/期末大绩霸V2.0.0.html`
- `tools/smoke2.mjs` / `tools/verify_html.py` / `tools/check_view.mjs` / `tools/preflight.mjs` / `tests/browser/run.mjs` / `tests/browser/compat.mjs`：默认构建文件名与标题断言（若升级版本）
- `.github/workflows/pages.yml`：`Build and sanity-check` 中显式校验的构建文件名（当前 `dist/期末大绩霸V2.0.0.html`）
- `tools/template.html`：`<title>`、`meta description`、侧边栏版本号与欢迎/帮助文案里的版本引用
- `README.md`、`docs/使用与原理说明.md`、`CHANGELOG.md`、`docs/MAINTAINING.md`、`tools/README.md`、`tests/browser/README.md`、`docs/依赖升级与发版检查.md`
- 发布说明：`docs/releases/VX.Y.Z.md`（当前 [V2.0.0](releases/V2.0.0.md)）
- 发布说明/设计记录中引用的构建体积、测试数量、截图路径（见 `docs/images/v2/`）
- `docs/design/方向屏蔽评估.md` 等历史设计记录中的文件哈希/测试数（历史值可保留，但不要再新增旧版本引用）

发布步骤：

```bash
# 0) 依赖升级：按 [依赖升级与发版检查](依赖升级与发版检查.md) 统一检查 Actions 与 tests/browser 依赖；
#    升级与本次发版放在同一个 PR，不单独开依赖 PR。

# 1) 本地全量检查（会构建 dist/，默认校验 dist/期末大绩霸V2.0.0.html）
node tools/preflight.mjs --python python3 --browser

# 2) 确认 CHANGELOG、README、使用说明、存档兼容性、发布说明与许可/NOTICE 是否需要更新
# 3) 从最新 main 拉发布分支（如 release/v2.0.0）→ 提交 → PR → CI test 通过 → 合并
# 4) 打标签并推送（触发 release.yml）
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
```

Release 工作流会重新构建并测试，核对 tag 版本与构建文件名（`dist/期末大绩霸VX.Y.Z.html`）一致，生成 `qimo-dajibaVX.Y.Z.html` 附件，并使用 GitHub 自动生成的 Release Notes；`Check curated release notes` 步骤会检查 `docs/releases/VX.Y.Z.md` 是否存在（缺失只告警，不阻塞发布）。若 tag 与构建文件名版本不匹配，工作流会失败——这是有意防止错发版本。

> **人工发布说明**：`docs/releases/VX.Y.Z.md` 是随仓库维护的发布说明正文（离线下载、亮点、破坏性变化、数据兼容、验证摘要）。当前 `release.yml` 使用 `generate_release_notes` 自动生成 Release 正文；发布时请把 `docs/releases/VX.Y.Z.md` 的要点同步到 GitHub Release 描述（或后续在 workflow 中接入人工正文），并在 PR/Release 中附上验证计数。

> **V2.0.0 发布路径**：建议从 `release/v2.0.0` 分支 → PR → CI `test` → 合并 → tag `v2.0.0` → Release/Pages。`main` 已启用严格保护（PR + CI `test` + 禁止强推/删除，enforce_admins）；后续改动请遵循该流程。

## 4. Pages

- `.github/workflows/pages.yml` 在 `main` 更新/手动触发时构建并部署：
  - `index.html`：最新构建；
  - `qimo-dajibaV<版本>.html`：同版本下载副本；
  - `.nojekyll`。
- 构建与 sanity-check 阶段显式校验当前版本文件 `dist/期末大绩霸V2.0.0.html`（升版本时同步修改）；发布阶段动态取 `dist/期末大绩霸V*.html`，若 `dist/` 中存在多个版本文件会直接失败，避免把旧产物发上线。
- 线上地址：`https://junbzg.github.io/dajiba/`（若仓库改名需同步设置）。
- 不在仓库里手改 `index.html`；不要提交 `dist/`。
- V2.0.0 起页面视觉与信息架构变化较大；部署后建议人工检查首页（刷题）、选题、模考、我的在手机与桌面上的渲染。

## 5. 题库/内容改动

- 改动前读 [courses/README.md](../courses/README.md) 与对应 `SPEC.md`。
- 所有题必须写 `source`；不要提交原始 PDF/课件/付费资料；第三方内容需核对许可并更新 [NOTICE](../NOTICE.md)。
- 至少运行 `python3 tools/validate_course.py --all`、浏览器测试与 smoke；新增数据相关逻辑需补测试。
- 如果改动涉及版权/署名/授权状态，PR 里单独说明，发布前让维护者确认；不确定就不要合并。
- 用户可见的数据变化需要写 `CHANGELOG.md`，并在必要时提示存档影响。

## 6. 源码与构建布局

- **单文件成品**：`tools/build.py` 把 `courses/`、`tools/app/*.js`（按显式顺序拼接）、`tools/app/theme.css`、`tools/template.html`、KaTeX 与知识卡打包成 `dist/期末大绩霸V<版本>.html`；不再有 `tools/app.js` 单体文件。
- **模块化前端**：`tools/app/*.js` 在 `build.py` 中按显式顺序拼接成 `__APP__`；`tools/app/theme.css` 注入模板 `__CSS__`。当前 `module_order`：`10-model / 20-store / 30-select / 35-utils / 40-shell / 50-practice / 55-run / 60-lists / 65-builder / 68-search / 70-exam / 80-me / 90-events`（以 `tools/build.py` 为准）；旧 `tools/app.js` 与 `tools/app/20-session.js` 已移除。新增模块请同步 `build.py` 顺序并在 `tools/README.md` 登记职责。
- **模板**：`tools/template.html` 是页面骨架（侧边栏/底部导航、顶栏、运行栏、SVG sprite、`__CSS__` / `__DATA__` / `__KATEX_CSS__` / `__KATEX_JS__` / `__APP__` 占位符）。
- **测试**：`tools/smoke2.mjs`（Node 最小 DOM 桩）、`tools/check_view.mjs`（模板/样式/事件静态一致性）、`tools/verify_html.py`（单文件结构体检）、`tests/browser/run.mjs`（真实浏览器端到端）、`tests/browser/compat.mjs`（旧存档兼容）。
- V2.0.0 源码模块与职责详见 [tools/README.md](../tools/README.md)。

## 7. 安全与依赖

- 安全报告按 [SECURITY.md](../SECURITY.md) 私密处理；不要公开可复现细节。
- 依赖仅用于浏览器测试（不进入成品单文件）；**Dependabot 自动版本更新 PR 已关闭**，依赖升级统一在发版前按 [依赖升级与发版检查](依赖升级与发版检查.md) 执行；未启用自动安全修复 PR。
- 每次升级测试依赖后跑完整浏览器测试；不要引入会联网/上报的运行时依赖。
- 不要把 token、账号、用户存档或 `.env` 提交进仓库；GitHub secret 只放 Actions 所需内容（当前工作流不需要额外 secret）。
- 存档导入/预览必须“确认前零写入”；新增导入字段时同步更新预览表、合并/覆盖规则与 `compat.mjs`。

## 8. 常见维护任务

- **更新题库**：改 `courses/<id>/*.json` → 校验 → `python3 tools/build.py` → 测试 → 更新 CHANGELOG。
- **新增课程**：按 [courses/README.md](../courses/README.md)；需要 `course.json` 与合法 `dirs`，否则 `build.py` 报错。
- **旧版兼容**：如需增加一个新的历史版本夹具，放到 `tests/fixtures/legacy/`，更新 `tests/browser/compat.mjs`/`run.mjs` 与 [tests/browser/README.md](../tests/browser/README.md) 并在 README 说明；夹具内容仍受第三方权利约束。每次大版本升级都要补：v(N-1) 存档迁移、旧归档码、损坏存档拒绝。
- **移除旧版夹具**：先确认兼容性测试不再引用，再清理；不要把 `dist/` 产物直接当夹具提交。
- **存档 v3 变更**：修改 `S` 结构时同步 [存档兼容性](存档兼容性.md) 的字段表、v3 结构说明、预览项目与合并/覆盖规则；若需要新迁移，优先在加载时幂等迁移，保留旧键并更新 `compat.mjs`。
- **更新发布截图**：最终截图由真实 `dist/期末大绩霸V2.0.0.html` 渲染，放到 `docs/images/v2/` 并更新 `docs/images/v2/README.md` 清单（视口/主题/像素/大小）；当前共 30 张 + `compare-before-after.png`：约定 13 张为 `after-desktop-practice`、`after-mobile-practice`、`after-mobile-360-practice`、`after-desktop-lists`、`after-desktop-list-editor`、`after-import-preview`、`after-import-error`、`after-empty-state`、`after-desktop-exam`、`after-desktop-me`、`after-dark-practice`、`after-dark-lists`、`compare-before-after`；补充图覆盖三套主题（`after-fresh-*` / `after-zine-*` / `after-dark-me`）、移动端（`after-mobile-lists|me|exam|import-preview|empty-state|dark-practice|360-lists`）与桌面流程（`after-desktop-list-editor-pagination|empty-lists|search|builder|run|export`）。完整 52 张本地截图在 `tests/screenshots/final/`（不入库），V1.3.1 基线在 `tests/screenshots/before/`（本地）；对外对比见 `docs/images/v2/compare-before-after.png`。截图涉及 UI 改动时同步更新 README / 发布说明 / 设计记录 / 使用说明中的路径与清单。
- **历史设计记录**：`docs/design/` 中 V1.x 的记录保留作历史；若行为已被 V2.0.0 取代，在文首加“历史/已被 V2 取代”提示并链接到 [V2.0.0 信息架构重构](design/V2.0.0信息架构重构.md)，不要删除原文。

## 9. 维护者清单

- [ ] README / 使用说明 / 发布说明 / 存档兼容性与实际版本、在线链接一致
- [ ] 版本号在所有默认路径与 workflow 显式检查处同步（`grep -rn "V2\.0\.0"`）
- [ ] LICENSE / LICENSE-CONTENT / NOTICE 已随内容变化更新
- [ ] `python3 tools/validate_course.py --all`、`python3 tools/validate_blank_kinds.py`、`node tools/preflight.mjs --python python3 --browser` 通过
- [ ] 存档兼容性测试覆盖 v1/v2 → v3、QMB1/QMB2/QMB3、损坏存档与预览（`compat.mjs`）
- [ ] `dist/` 未入库，没有原始 PDF/课件/用户数据/个人路径；`tests/artifacts/`、`node_modules/` 未入库
- [ ] CI、Pages、Release 均成功；Release 附件名与 tag 一致（`qimo-dajibaVX.Y.Z.html`）
- [ ] 第三方版权/署名问题已处理或有明确待办
