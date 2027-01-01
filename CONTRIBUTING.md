# 贡献指南

感谢你愿意改进「期末大绩霸」！这是一个纯离线、单文件的学习工具；我们重视**题目准确、数据可追溯、离线可用、改动可验证**。参与前请先读 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)、[NOTICE.md](NOTICE.md) 与 [SECURITY.md](SECURITY.md)。

## 我可以贡献什么

- **题目纠错**：答案/解析错误、题干歧义、选项问题、来源标注错误。请附课程 + 题号 + 原文 + 依据。
- **题库补充**：新题、解析改进、材料题拆分等。必须遵守对应 `courses/*/SPEC.md`。
- **代码/界面**：bug 修复、离线体验、无障碍、移动端、性能、测试。
- **文档**：使用说明、题库格式、设计记录、翻译/校对。
- **测试**：补充浏览器测试、兼容性、数据校验样例。
- **课程包/社区课程**：提交课程包、模板/校验器改进、社区示例或文档；需明确作者/许可/来源与授权说明（见 [packs/community/README.md](packs/community/README.md) 与 [作者包](docs/handoff/题库作者包/README.md)）。作者包 Release 资产 V2.6.1 起为 `qimo-dajiba-author-kit-V2.6.1.zip`（全课程通用；V2.2 的 `math-analysis` 前缀只适用当时）。

## 开发环境

- Python 3.10+（构建/校验仅使用标准库）
- Node.js 20+（仅测试/CI 需要；推荐 24）
- 浏览器测试依赖：见 [tests/browser/README.md](tests/browser/README.md)；Linux/WSL 可执行 `tests/browser/setup-browser.sh`

```bash
# 构建（全量 + 核心 + Pages 资产 + packs/registry/latest）
python3 tools/build.py
# -> dist/期末大绩霸V2.6.1.html（全量）/ dist/期末大绩霸V2.6.1-core.html（核心）

# 快速校验
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
node tools/smoke2.mjs dist/期末大绩霸V2.6.1.html
node tools/check_view.mjs dist/期末大绩霸V2.6.1.html
python3 tools/check_packs.py
node tests/browser/run.mjs
node tests/browser/compat.mjs
node tests/browser/v24.mjs
# 或一键：
node tools/preflight.mjs --python python3 --browser
```

## 代码贡献

1. 先开 Issue（或认领已有 Issue），说明问题与方案；小修复可直接提 PR。
2. Fork / 建分支：`fix/<issue>-<short>`、`feat/<short>`、`docs/<short>`。
3. **改源码，不改构建产物**：App 逻辑在 `tools/app/*.js`（`10-model` → `90-events`，含 V2.4 的 `22-packs.js`/`85-catalog.js` 与 V2.5 的 `66-workspace.js`；样式 `theme.css`/`workspace.css`；职责见 [tools/README.md](tools/README.md)）；主题/样式在 `tools/app/theme.css`；页面骨架在 `tools/template.html`；构建在 `tools/build.py`（按显式 `module_order` 拼接模块，生成 full/core + Pages 资产 + `packs/`、`registry.json`、`latest.json`）。`dist/`、`tests/artifacts/` 不入库；`packs/`、`registry.json`、`latest.json` 由 build 生成，不要手改。
4. 保持**单文件离线**：不引入 CDN、远程字体/图片/音频、后端依赖；不得增加联网请求或数据上报。
5. 改 UI 时同时检查：
   - 360px 窄屏、深色/浅色、大字号与桌面宽屏（≥1024px）；
   - 不破坏键盘操作、对比度、触控尺寸、空/加载/错误状态；
   - 不改变现有学习数据的语义与存档兼容（除非有迁移方案与测试；V2.5 默认列表退场迁移见 [存档兼容性](docs/存档兼容性.md) §4.1）；
   - 涉及列表/模式时，确认「列表 × 模式」进度保存/恢复与切换行为；
   - 涉及课程/课程包时，确认来源徽标（预装/官方包/社区/本地/覆盖内置）、卸载保留进度、恢复预装、幽灵/缺课、默认=排序第一与新用户 `updatedAt` 顺序；
   - 涉及备份/重置时，确认完整备份含全部已安装课程包且提示“仅个人迁移/勿公开分享”、仅进度不含正文、QMB4 不含正文、课程菜单不放重置；
   - 涉及图标/manifest 时，跑 `python3 tools/check_icons.py dist/index.html --site dist --pages`；不要把大图内嵌回单文件、不引入 SW/PWA/外链。
6. 安全相关：所有用户内容输出必须正确转义；公式用 `rich()`/KaTeX（`trust:false`）；新增链接遵循现有 URL 校验；导入课程包必须走 `validateBankPackage`（`formatVersion 1/2`、`minAppVersion`/`packFormatVersion` 检查、`sha256` 仅警告）；完整备份恢复的课程包同样逐包校验；不执行任何包内脚本；不信任包内 `origin/official` 自声明；不在 App 钉死哈希、不做签名/防篡改承诺。
7. 测试：
   - 涉及功能/数据/界面 → 更新 `tests/browser/run.mjs` 与 `tools/smoke2.mjs`；
   - 涉及存档格式/迁移/导入导出 → 更新 `tests/browser/compat.mjs`（旧版夹具见 `tests/fixtures/legacy/`）与 `tools/smoke2.mjs` 的预览/合并/校验用例；
   - 涉及课程模型/来源/IndexedDB/完整备份/幽灵/重置/更新/图标、默认列表迁移/工作区/并集交集/Hub/下载/集合安装、检索/标签/移动筛选/卡片 → 更新 `tests/browser/v24.mjs` 与 `run.mjs`；
   - 运行 `python3 tools/validate_course.py --all`、`python3 tools/check_packs.py`、`node tools/smoke2.mjs dist/期末大绩霸V2.6.1.html` 与浏览器测试（`run.mjs`、`compat.mjs`、`v24.mjs`）；截图用 `tests/browser/v25-shots.mjs`。
8. 更新文档：功能/数据/接口变化时同步 `docs/`（使用说明、题库包格式、存档兼容性、已知问题等）；用户可见变化写入 `CHANGELOG.md`；当前版本/测试/截图数字不要写旧值；历史发布/截图保留并标注历史。
9. 提交信息建议采用 Conventional Commits：`fix: ...`、`feat: ...`、`docs: ...`、`test: ...`、`chore: ...`。PR 中写清 `Fixes #N`、测试结果、影响范围与截图（UI 改动）。

## 题库贡献（重点）

- 先读对应课程规范：[AI 课程](courses/ai-cs-a/SPEC.md)、[启明杯](courses/qmb/SPEC.md)、[习概](courses/xigai/SPEC.md)、[工数](courses/math-analysis/README.md)、[题库目录说明](courses/README.md)；通用接口见 [题库编写接口与能力限制](docs/design/题库编写接口与能力限制.md)。
- 内容实质更新时同步 `course.json.updatedAt`（必要时 `version`）；`updatedAt` 会影响**新用户**初始排序与核心版成员，不要为文案/README 小修而改。
- 每题必须有 `source`（`original` / `exam` / `web` / `course` 等）；**没有来源的题不要提交**；不得伪造“真题”。
- 不要复制受版权保护的 PDF、课件、付费文档、题库原文；不要整段搬运他人解析。引用/改写第三方内容必须标来源，并确认许可允许；不确定就不要提交。
- 不得提交原始 PDF、Word、图片、用户笔记、账号/邀请码/个人信息。
- 新增/修改后运行：

```bash
python3 tools/validate_course.py --all
python3 tools/build.py
python3 tools/check_packs.py
node tools/smoke2.mjs dist/期末大绩霸V2.6.1.html
```

- 如果题目可能引发版权/事实争议，请在 PR 中单独说明，便于人工复核。

## 许可与贡献授权

- 目录级规则：`tools/`/`tests/` 脚本/`.github/` 代码按 MIT；`courses/`、`docs/`、`examples/` 与知识卡等原创内容按 CC BY-NC-SA 4.0；第三方内容按原条款（详见 `tools/LICENSE.md`、`courses/LICENSE.md`、`docs/LICENSE.md`、`tests/LICENSE.md`、`examples/LICENSE.md` 与 `NOTICE.md`）。
- **课程包/社区**：官方包由 `courses/` 生成；社区包与本地包版权归作者，提交即表示你有权按声明许可分发并同意项目按该许可收录/展示；维护者可审核/下架；不要提交原始 PDF/扫描件/未授权真题或图片/SVG；完整备份含第三方内容，仅个人迁移、勿公开分享。
- 代码贡献按 MIT 许可；原创内容贡献按 CC BY-NC-SA 4.0 许可。
- 提交 PR 即表示你确认：你有权提交该内容，并同意按上述许可发布；第三方内容不因你的提交而改变原有权利归属。
- 请勿提交你无权许可的内容。若你不确定，先开 Issue 讨论。

## 评审与合并

- 维护者会检查：行为是否符合离线/安全边界、测试是否覆盖、题库来源是否清晰、是否影响存档兼容。
- 大改动请先开 Issue 对齐方案；Review 可能需要多轮，请耐心。
- 合并后由维护者按 [docs/MAINTAINING.md](docs/MAINTAINING.md) 发布；贡献者保留署名。
- 想找入门任务：Issue 中带 `good first issue` / `help wanted` 标签的条目。

## 报告问题/安全

- Bug、题目错误、功能建议：GitHub Issues；请使用模板并附版本、环境、复现步骤。
- 安全漏洞：**不要公开开 Issue**，按 [SECURITY.md](SECURITY.md) 私密报告。
- 版权/侵权：按 [NOTICE.md](NOTICE.md) 联系，注明“版权”。
