# 课程与题库目录说明

> 通用编写接口与能力限制见 [docs/design/题库编写接口与能力限制.md](../docs/design/题库编写接口与能力限制.md)；新课程接入先读该文档。

这个目录是刷题 App 的**题库源码**。App 本体是由 `tools/build.py` 把这些 JSON 打包进
`tools/template.html` 后生成的单文件 `dist/期末大绩霸V2.2.0.html`。

## 目录结构

```
courses/
  qmb/                 启明杯 · 科技百科（369 题）
    course.json        课程元数据
    00-exam.json       往年真题
    01-computer.json   计算机
    …
    08-school.json     校史校情
  ai-cs-a/             人工智能与计算科学A（1230 题；日常可练 1006）
    course.json
    c1.json … c9.json  按考试大纲九章（1094 题，其中 88 道仅知识卡；日常可练 1006；原 c10/c11 已逐题并入）
    c12.json            Office 补充（136 题，默认在练习/模考中屏蔽）
    SPEC.md            命题规范
  math-analysis/       工科数学分析（上）· 题库整理中，接入说明见 README.md
  xigai/               习近平新时代中国特色社会主义思想概论（185 题）
    course.json
    questions.json     13 讲；简答/材料/论述 165 + 填空 20
    SPEC.md            简版命题规范
  math-analysis/       工科数学分析（上）· 545 题 + 15 张知识卡；默认首选课程（刘一凡整理，order 0）
    course.json        课程元数据 / 5 方向 / 默认模考蓝图 / knowledge
    cj*.json e19–e26.json t1e–t5x.json pf1/pf2.json  22 个按前缀拆分的题目文件
    README.md / CREDITS.md  接入说明与来源（刘一凡整理）
```

## 新增一门课

1. 建目录 `courses/<课程id>/`，id 用小写字母/数字/连字符（如 `math-a`）。
2. 写 `course.json`：

```json
{
  "id": "math-a",
  "name": "高等数学 A",
  "short": "高数A",
  "icon": "📐",
  "color": "#0f766e",
  "desc": "一学期知识点梳理",
  "order": 3,
  "exam": {
    "minutes": 60,
    "blueprint": [
      { "type": "single", "n": 10, "pts": 4 },
      { "type": "fill", "n": 5, "pts": 4 }
    ]
  },
  "dirs": [
    { "k": "m1", "name": "极限与连续", "short": "极限", "icon": "1️⃣", "color": "#2563eb", "desc": "…" },
    { "k": "m2", "name": "导数与微分", "short": "导数", "icon": "2️⃣", "color": "#7c3aed", "desc": "…" }
  ]
}
```

- `dirs[].k` 是题目 `dir` 字段的取值；`special: true` 的方向不参与“薄弱点/模考”配比，
  `pseudo: true` 的方向只做标签（如启明杯的“真题综合”）。
- `exam.blueprint` 可选：给定后模考按 `type × n × pts` 组卷；不给则用“按方向等量抽取”的旧规则（同样受方向屏蔽约束）。

3. 写题库：一个或多个 `*.json`，每个是题目数组。构建时按文件名排序拼接，
   `build.py` 会自动补 `course` / `key` 字段。每题 schema 见 `ai-cs-a/SPEC.md`。

4. 校验、构建、测试：

```bash
python3 tools/validate_course.py --all
python3 tools/build.py
node tools/smoke2.mjs dist/期末大绩霸V2.2.0.html
```

- 启明杯 `dq 真题综合` 62 题为 `pseudo` 方向：不进入练习池与模考，因此启明杯默认可练 307 题。
- **知识卡**：写在各自 `course.json` 的 `knowledge` 字段（旧 `knowledge.json` 兼容读取，course.json 优先）；构建时按课程 id 注入 `DATA.knowledge[courseId]`，不同课程可用相同方向 key，互不串课；正文支持 `$...$`/`$$...$$` 公式（KaTeX）、粗体、行内代码，不支持 HTML/图片。导入题库包/预览可携带 `course.knowledge`。
- AI 的 88 道睿科章节/阶梯例题标为 `exampleOnly: true`，只在知识卡/「先刷例题」中出现，不进入日常抽题池；3 道 2024–2025 回忆版计算题仍参与日常抽题。
- 因此全站默认可练为 **2043 / 2329**（工数 545 + AI 1006 + 习概 185 + 启明杯 307；恢复 AI Office 后 AI 为 1142 / 1230）。
- AI 的 666 个被删/被并旧题号记录在 `courses/ai-cs-a/course.json` 的 `idAliases`（旧题号 → 保留题号）；App 启动/导入/合并时自动迁移旧统计、错题、收藏、笔记、复习调度、答题历史与历史模考行。去重/压缩方法与审计见 `docs/design/题库去重与旧题号迁移.md`。
- 课程内容版权与来源边界见根目录 `NOTICE.md`；原始 PDF/课件/截图/笔记不入库。

## 题目 schema（六种题型）

公共字段：`id` `dir` `topic` `type` `difficulty`(1–5) `stem` `explain` `source` `tags`。

| type | 说明 | 额外字段 |
|---|---|---|
| `single` | 单选 | `options`(4–5)、`answer`(1 个字母) |
| `multi` | 多选 | `options`、`answer`(≥2 个字母) |
| `judge` | 判断 | `answer`: `["T"]` / `["F"]` |
| `fill` | 填空 | `blanks: [{accept:[...]}]`，题干用 `{{1}}` `{{2}}` 标空位；**不要写提示**，输入框只显示“第 N 空” |
| `calc` | 计算 | `answerText`（完整解答） |
| `short` | 综合/简答 | `answerText`（要点清单） |

题干与解析支持轻量标记：`**加粗**`、`` `行内代码` ``、`$公式$`、三反引号代码块。
不要写 HTML 标签，避免 `<` `>` 字符。

## 设计约定

- **id 全局唯一**（按课程内），格式 `xx-001`，按文件连续编号；App 内部用 `课程id/题号` 作为存档 key。
- 解析第一句用 `**` 包住核心结论，再解释干扰项。
- 选项默认会被乱序显示，解析里的 “A 错 / B 对” 会自动跟着换成显示字母。
- 多选题只有 4 个正确项、1 个干扰项的写法偏“送分”，新题建议 2–3 个正确项。
