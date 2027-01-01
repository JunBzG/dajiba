# 构建与校验脚本（V2.7.0）

所有命令都在**仓库根目录**执行。当前版本 **V2.7.0**（检索/添加统一、全量标签检索、移动端筛选、选题卡片精简）；`python3 tools/build.py` 一次生成全量/核心双产物与 Pages 资产。

## 脚本

| 脚本 | 作用 |
|---|---|
| `build.py` | 从 `courses/` 生成 `dist/期末大绩霸V2.7.0.html`（全量）与 `-core.html`（核心 3 门）、`qimo-dajibaV2.7.0*.html` 直链、Pages 入口 `index.html`/`full.html`；生成 `packs/official/*.qmb-bank.json`、`packs/registry.json`、`latest.json`（`authorKit` 指向 `qimo-dajiba-author-kit-V2.7.0.zip`）；复制 `site/` 图标与 `site.webmanifest`；支持 `--no-site`。 |
| `check_packs.py` | 校验 4 官方 + 社区示例包、`packs/registry.json`、`latest.json`、dist 下载/图标/Pages 产物的一致性；当前 26 项。 |
| `check_icons.py` | 校验 favicon（base64 可解码/尺寸/完整闭合）、无 `line truncated`、`site/` 图标与 manifest、Pages 入口；离线/Pages 两种模式。 |
| `check_view.mjs` | 静态一致性：模板/样式类、事件分支、数据属性、枚举、V2.4 入口/幽灵/重置/备份/课程库、V2.5 默认列表退场/工作区/Hub、V2.6 共用选择器/标签/移动筛选/卡片；当前 87 项。 |
| `verify_html.py` | 单文件结构体检：离线自洽、双构建数据（full 220 项 / core 202 项，含 2 项微信回退页品牌/材质对齐 fresh 回归）、关键逻辑、V2.4/V2.5 来源/存储/完整备份/课程库/工作区/Hub；接受 full 或 core 产物。 |
| `validate_course.py` | 题库结构与质量校验：字段、id、答案范围、填空空位、题型、跨文件题干查重。`--all` 或指定文件。 |
| `validate_blank_kinds.py` | 校验填空 `kind`（number/text）与 `expr:false` 的标注覆盖。 |
| `smoke2.mjs` | 真实 Chromium 烟测，71 项断言；默认 `dist/期末大绩霸V2.7.0.html`。 |
| `preflight.mjs` | 一键检查：validate×2 → build（full+core+Pages）→ verify full/core → check_view full/core → check_icons 离线/Pages → check_packs → smoke2；`--browser` 再跑 run/compat/v24（共 14 项）。 |
| `check_dupes.py` | 题库近似题干查重（可选）。 |
| `gitee_sync.sh` | Gitee 镜像 + 发行版附件同步（默认 `junbzg/qmdjb`）；推 main/tags 后读取本机 token 创建发行版并上传 11 个附件（5 个基础 + 1 个 registry + 6 个课程包）；Gitee 已上线（当前 v2.7.0，2026-12-31 同步）；Gitee Pages 不可用。 |
| `katex/` | 内联 KaTeX 的 JS/CSS/woff2 与 LICENSE。 |

## 前端源码布局（`tools/app/`）

V2.4 系列起 App 仍按显式 `module_order` 拼接（无 `tools/app.js` 单体）；V2.7.0 新增 `66-workspace.js` 与 `workspace.css`：

```python
module_order = ['10-model.js', '20-store.js', '22-packs.js', '30-select.js', '35-utils.js',
                '40-shell.js', '50-practice.js', '55-run.js', '60-lists.js', '65-builder.js',
                '66-workspace.js', '68-search.js', '70-exam.js', '80-me.js', '85-catalog.js',
                '90-events.js']
```

| 顺序 | 模块 | 职责 |
|---|---|---|
| 1 | `10-model.js` | 题型、`kind`、得分点、模式/常量等基础模型 |
| 2 | `20-store.js` | 课程目录与统一安装模型（默认排序/卸载/恢复）、存档 v4、旧存档迁移、列表/范围/轮次、完整备份与 QMB4 数据层 |
| 3 | `22-packs.js` | 课程包记录、IndexedDB（`qmb_packs_v1`）、旧 `qmb_banks_v1` 迁移、SHA-256、来源判定、安装/卸载/恢复/覆盖 |
| 4 | `30-select.js` | 判分、顺序/混排、薄弱/每日抽题、列表会话构建、模考组卷、检索辅助 |
| 5 | `35-utils.js` | 富文本/题目展示组件、填空符号条、答题记录/笔记组件 |
| 6 | `40-shell.js` | 图标、弹窗/确认/snackbar、页面外壳、导航、主题、课程切换、专注模式 |
| 7 | `50-practice.js` | 刷题页与本轮小结 |
| 8 | `55-run.js` | 运行界面（5 种刷法 + 模考答题）、作答、答题卡、题目详情、导航锁 |
| 9 | `60-lists.js` | 选题页（仅自建列表）、精简卡片（主按钮+齿轮）、齿轮菜单（编辑/重命名/删除/切换）、批量并集/交集/删除、空状态、旧编辑器兼容 |
| 10 | `65-builder.js` | 旧新建/添加、薄弱弹窗、列表合并等兼容辅助（V2.5 主流程在 `66-workspace.js`） |
| 11 | `66-workspace.js` | 统一列表工作区（编辑/新建）、共用题目选择器（检索/添加）、全量标签字段、移动端筛选浮层、连续虚拟列表、筛选/排序/总览/显式保存/未保存确认 |
| 12 | `68-search.js` | 旧检索辅助/兼容（V2.6 检索主流程在 `66-workspace.js` 共用选择器） |
| 13 | `70-exam.js` | 模考组卷、会话、交卷、自评、报告 |
| 14 | `80-me.js` | 我的 Hub + 数据/设置/工具/关于子页、完整备份/仅导出进度、导入预览/确认、QMB4、日志、偏好/主题、题库包校验/导入/格式说明、欢迎/题库格式 |
| 15 | `85-catalog.js` | 课程库/更多课程、课程设置、方向设置、幽灵课程、缺课弹窗、检查更新、下载（fetch→Blob）/失败重试、课程库刷新/集合安装/回退、数据管理重置逻辑 |
| 16 | `90-events.js` | 事件委托、键盘、拖拽、直接下载拦截、启动（先加载 IndexedDB 包再建目录/读存档） |
| — | `theme.css` / `workspace.css` | 3 主题 × 明暗、组件、响应式、V2.4 课程库/幽灵/备份/更新；V2.5 工作区/Hub/子页；V2.6 移动筛选浮层/卡片/标签样式 |

> 模块布局/顺序改后须同步本表、`docs/MAINTAINING.md` 与 `build.py`。

## 模板

`tools/template.html`：侧边栏（V2.5 含「题库检索」入口）、顶部栏、运行栏、底部导航、SVG sprite、`noJsFallback`（fresh 回退页），占位符：

- `__CSS__`：`tools/app/theme.css`
- `__DATA__`：课程/题库/Registry/站点信息 JSON
- `__KATEX_CSS__` / `__KATEX_JS__`：内联 KaTeX
- `__APP__`：拼接后的 App 脚本
- `__MANIFEST_LINK__`：Pages 入口注入 `<link rel="manifest" href="site.webmanifest">`；离线单文件留空
- 单文件只内嵌 32×32 favicon（约 3.6 KB base64）；192/512/maskable/apple-touch 为 `site/` 静态文件（合计约 97 KB）

## 常用命令

```bash
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
python3 tools/build.py
python3 tools/verify_html.py dist/期末大绩霸V2.7.0.html
python3 tools/verify_html.py dist/期末大绩霸V2.7.0-core.html
node tools/check_view.mjs dist/期末大绩霸V2.7.0.html
node tools/smoke2.mjs dist/期末大绩霸V2.7.0.html
python3 tools/check_packs.py
python3 tools/check_icons.py dist/期末大绩霸V2.7.0.html --site dist
python3 tools/check_icons.py dist/index.html --site dist --pages
node tools/preflight.mjs --python python3 --browser
```

## 添加/修改题目的最小流程

1. 阅读对应 `courses/<课程>/SPEC.md` / `README.md`。
2. 修改 JSON；每题写清 `source`，不提交原始 PDF/扫描件。
3. `python3 tools/validate_course.py --all` → 0 错误。
4. `python3 tools/build.py` → 跑 `node tools/smoke2.mjs` 与 `python3 tools/check_packs.py`。
5. 涉及前端行为：`node tests/browser/run.mjs`；存档/旧版：`compat.mjs`；V2.4/V2.5/V2.6 新功能：`v24.mjs`。
6. 改了课程内容/知识卡/元数据后：屏幕截图用 `node tests/browser/v25-shots.mjs`（V2.5 当前；`v24-shots.mjs` 仅用于 V2.4 历史图，不要覆盖 `docs/images/v24`/`v21`）。

## 作者包与 Release 资产

- 作者包源码在 `docs/handoff/题库作者包/`；完整 zip 由 Release 工作流打包、不入库。**V2.4.2 起统一 `qimo-dajiba-author-kit-*`**（全课程通用；与 App 资产同前缀）；当前 V2.7.0 为 `qimo-dajiba-author-kit-V2.7.0.zip`。
- 命名兼容：`math-analysis-author-kit-*` 是 V2.2“只服务工数”的历史旧名，只适用当时；V2.4.1 Release 旧名已就地更正为 `qimo-dajiba-author-kit-V2.4.1.zip`（同内容）；V2.4.0 历史旧名保留。`latest.json` 的 `authorKit`、App 检查更新、`tools/build.py`、`gitee_sync.sh` 已同步新名。

## 浏览器测试

`run.mjs`（27 用例 / 478 断言）、`compat.mjs`（95 断言）、`v24.mjs`（19 用例 / 332 断言）、`smoke2.mjs`（71 断言）；`v25-shots.mjs` 生成 15 张 V2.7.0 截图（`v24-shots.mjs` 仅 V2.4 历史）。准备与覆盖范围见 [tests/browser/README.md](../tests/browser/README.md)。
