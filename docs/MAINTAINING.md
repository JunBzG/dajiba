# 维护与发布指南

面向维护者。普通用户/贡献者请先读 [README](../README.md) 与 [CONTRIBUTING](../CONTRIBUTING.md)。

## 1. 当前仓库形态

- 本仓库为**单仓库（monorepo）**：源码、题库源、测试、文档、构建脚本与 CI 配置在同一仓库。
- 旧方案中的 `publish/` 独立发布仓库将退休；线上 Pages 与 Release 改由本仓库的 GitHub Actions 产出。
- `dist/`、`tests/artifacts/`、`node_modules/`、原始 PDF/课件/笔记不入库。
- 代码 MIT；原创内容 CC BY-NC-SA 4.0；第三方内容按原权利人条款（见 [NOTICE](../NOTICE.md)）。不要以“全部 OSI 开源”对外宣传。

## 2. 首次上线检查（迁移自旧发布仓库时）

1. 备份现有 `JunBzG/dajiba` 发布仓库/标签/Release；确认要保留的 Issue 与历史。
2. 决定远端方案：
   - 继续使用 `https://github.com/JunBzG/dajiba`：先 clone 旧仓库，再叠加本仓库内容（避免直接 force push 丢失旧 tag/Release 历史）；或将本仓库作为新的 `main` 并按 GitHub 文档迁移标签/Release。
   - 新建仓库：更新本仓库中 README、`tools/app.js` 的 `REPO_URL`/`ISSUE_URL`、`.github` 徽章、NOTICE 的联系信息与测试中的仓库假设。
3. 本仓库初始化时**没有添加 remote**（避免误推）；确认方案后再执行 `git remote add origin ...`。
4. 在仓库 Settings → Pages 将 Source 设为 **GitHub Actions**（不是旧的分支/`publish` 目录）。
5. 开启分支保护：`main` 要求 PR、至少 1 个 review、CI 必须通过；禁止直接 push（管理员可按需豁免）。
6. 按需创建标签：`bug`、`enhancement`、`question`、`good first issue`、`help wanted`、`area: ...`。Issue 模板会用到这些标签。
7. 启用 GitHub Security Advisories（私密漏洞报告），核对 `SECURITY.md` 的联系方式。
8. 首次推送后，检查 Actions 中 CI、Pages、Release 是否正常；Pages 部署后核对在线版链接与文件哈希。
9. 旧 `publish/` 仓库保留只读一段时间，确认线上稳定后再归档/停用。

## 3. 版本发布流程

版本号仍以 `APP_VERSION` 为准；同时要同步的位置：

- `tools/app.js`：`APP_VERSION`（当前 `V1.3.1`）
- `tools/build.py`：默认输出 `dist/期末大绩霸V1.3.1.html`
- `tools/smoke2.mjs` / `tools/verify_html.py` / `tools/check_view.mjs` / `tools/preflight.mjs` / `tests/browser/run.mjs` / `tests/browser/compat.mjs`：默认构建文件名（若升级版本）
- `README.md`、`docs/使用与原理说明.md`、`CHANGELOG.md`（以及发布说明/Release Notes，如另行准备）
- `tools/template.html` 的 `<title>`/meta/欢迎页版本引用（必要时）
- `docs/design/方向屏蔽评估.md` 等设计记录中的文件哈希/测试数（若继续记录）

发布步骤：

```bash
# 0) 依赖升级：按 [依赖升级与发版检查](依赖升级与发版检查.md) 统一检查 Actions 与 tests/browser 依赖；
#    升级与本次发版放在同一个 PR，不单独开依赖 PR。

# 1) 本地全量检查（会构建 dist/）
node tools/preflight.mjs --python python3 --browser

# 2) 确认 CHANGELOG、README、许可/NOTICE 是否需要更新
# 3) 提交并推送到受保护分支/PR
# 4) 打标签并推送（触发 release.yml）
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
```

Release 工作流会重新构建并测试，生成 `qimo-dajibaVX.Y.Z.html` 附件，并自动生成 Release Notes。若 tag 与构建文件名版本不匹配，工作流会失败——这是有意防止错发版本。

> V1.3.1 补丁版发布说明：从 `fix/v1.3.1-unseen-toggle` 分支走 PR → CI → 合并 → tag `v1.3.1` → Release/Pages。`main` 已启用严格保护（PR + CI test + 禁止强推/删除，enforce_admins）；后续改动请遵循该流程。

## 4. Pages

- `.github/workflows/pages.yml` 在 `main` 更新/手动触发时构建并部署：
  - `index.html`：最新构建；
  - `qimo-dajibaV<版本>.html`：同版本下载副本；
  - `.nojekyll`。
- 线上地址：`https://junbzg.github.io/dajiba/`（若仓库改名需同步设置）。
- 迁移期间旧 Pages 仍可能是 V1.2.4；以 Actions 成功部署后的实际页面为准。
- 不在仓库里手改 `index.html`；不要提交 `dist/`。

## 5. 题库/内容改动

- 改动前读 [courses/README.md](../courses/README.md) 与对应 `SPEC.md`。
- 所有题必须写 `source`；不要提交原始 PDF/课件/付费资料；第三方内容需核对许可并更新 [NOTICE](../NOTICE.md)。
- 至少运行 `python3 tools/validate_course.py --all`、浏览器测试与 smoke；新增数据相关逻辑需补测试。
- 如果改动涉及版权/署名/授权状态，PR 里单独说明，发布前让维护者确认；不确定就不要合并。
- 用户可见的数据变化需要写 `CHANGELOG.md`，并在必要时提示存档影响。

## 6. 安全与依赖

- 安全报告按 [SECURITY.md](../SECURITY.md) 私密处理；不要公开可复现细节。
- 依赖仅用于浏览器测试（不进入成品单文件）；**Dependabot 自动版本更新 PR 已关闭**，依赖升级统一在发版前按 [依赖升级与发版检查](依赖升级与发版检查.md) 执行；未启用自动安全修复 PR。
- 每次升级测试依赖后跑完整浏览器测试；不要引入会联网/上报的运行时依赖。
- 不要把 token、账号、用户存档或 `.env` 提交进仓库；GitHub secret 只放 Actions 所需内容（当前工作流不需要额外 secret）。

## 7. 常见维护任务

- **更新题库**：改 `courses/<id>/*.json` → 校验 → `python3 tools/build.py` → 测试 → 更新 CHANGELOG。
- **新增课程**：按 [courses/README.md](../courses/README.md)；需要 `course.json` 与合法 `dirs`，否则 `build.py` 报错。
- **旧版兼容**：如需增加一个新的历史版本夹具，放到 `tests/fixtures/legacy/`，更新 `tests/browser/compat.mjs`/`run.mjs` 并在 README 说明；夹具内容仍受第三方权利约束。
- **移除旧版夹具**：先确认兼容性测试不再引用，再清理；不要把 `dist/` 产物直接当夹具提交。

## 8. 维护者清单

- [ ] README / 使用说明与实际版本、在线链接一致
- [ ] LICENSE / LICENSE-CONTENT / NOTICE 已随内容变化更新
- [ ] `python3 tools/validate_course.py --all`、`node tools/preflight.mjs --python python3 --browser` 通过
- [ ] `dist/` 未入库，没有原始 PDF/课件/用户数据/个人路径
- [ ] CI、Pages、Release 均成功；Release 附件名与 tag 一致
- [ ] 第三方版权/署名问题已处理或有明确待办
