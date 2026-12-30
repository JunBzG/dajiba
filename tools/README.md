# 构建与校验脚本

所有命令都在**仓库根目录**执行。当前版本 **V2.2.0**；默认构建产物 `dist/期末大绩霸V2.2.0.html`。

## 脚本

| 脚本 | 作用 |
|---|---|
| `build.py` | 把 `courses/` + `tools/app/*.js`（按显式顺序拼接）+ `tools/app/theme.css` + `tools/template.html` + KaTeX + 知识卡打包成 `dist/期末大绩霸V2.2.0.html`。默认输出到 `dist/`；可传输出路径：`python3 tools/build.py out.html`。 |
| `validate_course.py` | 题库结构与质量校验：字段、id、答案范围、填空空位、题型、跨文件题干查重。`--all` 或指定文件。 |
| `validate_blank_kinds.py` | 校验填空 `kind`（number/text）与 `expr:false` 的标注覆盖；在仓库根目录运行。 |
| `verify_html.py` | 单文件结构体检：离线自洽（无外部请求）、标签配对、题库完整嵌入、关键功能/占位符存在；当前 199 项通过。 |
| `check_view.mjs` | 静态一致性：模板/样式类、事件分支、数据属性、模式枚举、V2 页面与状态覆盖；当前 79 项通过；默认 `dist/期末大绩霸V2.2.0.html`。 |
| `smoke2.mjs` | 真实 Chromium 快速烟测，71 项断言通过（默认折叠首页/悬浮开始、三槽坞、2A 要点卡、闪记、导入原位刷新、IME、禁用引导）；默认 `dist/期末大绩霸V2.2.0.html`。 |
| `preflight.mjs` | 一键检查（非浏览器 6 步）：validate_course → validate_blank_kinds → build → verify_html → check_view → smoke2；加 `--browser` 再跑浏览器/兼容性测试（共 8 步）；默认 `--html dist/期末大绩霸V2.1.0.html`，支持 `--no-build`。 |
| `check_dupes.py` | 题库近似题干查重（可选；`python3 tools/check_dupes.py [阈值]`）。 |
| `katex/` | 内联 KaTeX 的 JS/CSS/woff2 与 LICENSE。 |

## 前端源码布局（`tools/app/`）

V2.0.0 起 App 由 `tools/app/*.js` 模块组成，**不再有 `tools/app.js` 单体文件**（旧 `tools/app.js` 与 `20-session.js` 已移除）；`build.py` 按显式 `module_order` 拼接，`theme.css` 注入模板 `__CSS__`：

```python
module_order = ['10-model.js', '20-store.js', '30-select.js', '35-utils.js', '40-shell.js',
                '50-practice.js', '55-run.js', '60-lists.js', '65-builder.js', '68-search.js',
                '70-exam.js', '80-me.js', '90-events.js']
```

| 顺序 | 模块 | 职责 |
|---|---|---|
| 1 | `10-model.js` | 题型、`kind`、得分点、模式/常量等基础模型 |
| 2 | `20-store.js` | 课程目录与题库索引、存档 v3、v1/v2 迁移、题目列表模型、统计、导入/导出数据层 |
| 3 | `30-select.js` | 判分、顺序/混排、薄弱/每日抽题、列表会话构建、模考组卷、检索辅助 |
| 4 | `35-utils.js` | 富文本/题目展示组件、填空符号条、答题记录/笔记组件 |
| 5 | `40-shell.js` | 图标、弹窗/确认/snackbar、页面外壳、导航、主题、课程切换、专注模式 |
| 6 | `50-practice.js` | 刷题页（当前列表/模式设置/今日练习/学习工具）与本轮小结 |
| 7 | `55-run.js` | 运行界面（5 种刷法 + 模考答题）、作答、答题卡、题目详情、导航锁 |
| 8 | `60-lists.js` | 选题页、列表管理、列表编辑（40 行/页分页）、批量/合并入口 |
| 9 | `65-builder.js` | 新建/添加题目（10 种来源）、薄弱点生成、列表合并 |
| 10 | `68-search.js` | 题库检索（跨课程、标签、勾选建列表/加入列表） |
| 11 | `70-exam.js` | 模考设置、考试会话、待自评、交卷、报告 |
| 12 | `80-me.js` | 我的、导出/导入存档、答题日志、偏好/主题、方向屏蔽、题库包、欢迎/题库格式 |
| 13 | `90-events.js` | 事件委托、键盘、拖拽、自动保存、启动 |
| — | `theme.css` | 三套主题风格（`editorial`/`fresh`/`zine`）× 明暗、组件、响应式、状态样式 |

> 模块顺序必须与 `build.py` 的 `module_order` 一致；改代码后请同步本表与 [docs/MAINTAINING.md](../docs/MAINTAINING.md)。

## 模板

`tools/template.html` 是页面骨架：侧边栏 + 顶部栏 + 运行栏 + 底部导航、SVG 图标 sprite、`noJsFallback`（微信文件预览提示），以及占位符：

- `__CSS__`：`tools/app/theme.css`
- `__DATA__`：课程与题库 JSON
- `__KATEX_CSS__` / `__KATEX_JS__`：内联 KaTeX
- `__APP__`：拼接后的 App 脚本

## 常用命令

```bash
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
python3 tools/build.py
python3 tools/verify_html.py dist/期末大绩霸V2.1.0.html
node tools/check_view.mjs dist/期末大绩霸V2.1.0.html
node tools/smoke2.mjs dist/期末大绩霸V2.1.0.html
node tools/preflight.mjs --python python3 --browser
```

## 添加/修改题目的最小流程

1. 阅读 `courses/<课程>/SPEC.md`（或 `courses/README.md`）。
2. 修改对应 JSON；每题写清 `source`，不要提交原始资料。
3. `python3 tools/validate_course.py --all` → 0 错误。
4. `python3 tools/build.py` → 至少跑 `node tools/smoke2.mjs dist/期末大绩霸V2.1.0.html`。
5. 涉及前端行为时跑 `node tests/browser/run.mjs`；涉及存档/旧版时跑 `compat.mjs`。

## 浏览器测试

`node tests/browser/run.mjs`（27 个用例 / 462 条断言）与 `node tests/browser/compat.mjs`（95 条断言）需要先构建；准备与覆盖范围见 [tests/browser/README.md](../tests/browser/README.md)。

> 不提交 `dist/`、`tests/artifacts/`、`node_modules/`、原始 PDF/课件/笔记。CI 会重新构建并用同一套脚本验证。
