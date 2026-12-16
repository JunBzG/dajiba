# 构建与校验脚本

所有命令都在**仓库根目录**执行。

| 脚本 | 作用 |
|---|---|
| `build.py` | 把 `courses/` + `tools/app*/` + `tools/template.html` + KaTeX + 知识卡打包成 `dist/期末大绩霸V1.3.0.html`。默认输出到 `dist/`；可传输出路径：`python3 tools/build.py out.html`。 |
| `validate_course.py` | 题库结构与质量校验：字段、id、答案范围、填空空位、题型、跨文件题干查重。`--all` 或指定文件。 |
| `validate_blank_kinds.py` | 校验填空 `kind`（number/text）与 `expr:false` 的标注覆盖；在仓库根目录运行。 |
| `verify_html.py` | 单文件结构体检：离线自洽、标签配对、题库完整嵌入、关键功能存在。 |
| `check_view.mjs` | 静态一致性：模板 CSS 类/事件分支/数据属性/模式枚举；默认 `dist/期末大绩霸V1.3.0.html`。 |
| `smoke2.mjs` | Node 最小 DOM 桩里真跑 App 逻辑，193 项断言；默认 `dist/期末大绩霸V1.3.0.html`。 |
| `preflight.mjs` | 一键检查：validate → build → verify → check_view → smoke；加 `--browser` 再跑浏览器/兼容性测试。 |
| `check_dupes.py` | 题库近似题干查重（可选；`python3 tools/check_dupes.py [阈值]`）。 |
| `app.js` / `app/*.js` | App 源码（`10-model.js`、`20-session.js` 在构建时拼到 `app.js` 前）。 |
| `template.html` | 页面结构、CSS、占位符（`__DATA__`、`__KATEX_CSS__`、`__KATEX_JS__`、`__APP__`）。 |
| `knowledge-cards.json` | 章节知识卡（构建时注入 DATA）。 |
| `katex/` | 内联 KaTeX 的 JS/CSS/woff2 与 LICENSE。 |

## 常用命令

```bash
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
python3 tools/build.py
python3 tools/verify_html.py dist/期末大绩霸V1.3.0.html
node tools/check_view.mjs dist/期末大绩霸V1.3.0.html
node tools/smoke2.mjs dist/期末大绩霸V1.3.0.html
node tools/preflight.mjs --python python3 --browser
```

## 添加/修改题目的最小流程

1. 阅读 `courses/<课程>/SPEC.md`（或 `courses/README.md`）。
2. 修改对应 JSON；每题写清 `source`，不要提交原始资料。
3. `python3 tools/validate_course.py --all` → 0 错误。
4. `python3 tools/build.py` → 至少跑 `node tools/smoke2.mjs dist/期末大绩霸V1.3.0.html`。
5. 涉及前端行为时跑 `node tests/browser/run.mjs`；涉及存档/旧版时跑 `compat.mjs`。

> 不提交 `dist/`、`tests/artifacts/`、`node_modules/`、原始 PDF/课件/笔记。CI 会重新构建并用同一套脚本验证。
