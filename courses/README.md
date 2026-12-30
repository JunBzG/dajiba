# 课程与题库目录说明

> 通用编写接口与能力限制见 [docs/design/题库编写接口与能力限制.md](../docs/design/题库编写接口与能力限制.md)；新课程接入先读该文档。作者侧工具/模板见 [docs/handoff/题库作者包/README.md](../docs/handoff/题库作者包/README.md)。
>
> 当前版本 **V2.4.0**。这个目录是刷题 App 的**官方题库源码**：`tools/build.py` 把这些 JSON 打包进 `tools/template.html`，同时生成全量版 `dist/期末大绩霸V2.4.0.html`（4 门）、核心版 `dist/期末大绩霸V2.4.0-core.html`（最近 3 门），以及 `packs/official/*.qmb-bank.json`、`packs/registry.json`、`latest.json`。

## 课程元数据（V2.4.0）

`course.json` 中与课程包/排序/来源相关的字段：

| 字段 | 说明 |
|---|---|
| `updatedAt` | 内容实质更新日（题库/知识卡/考纲/模考变更才改；README/SPEC/文案不改）。新用户初始排序按 `updatedAt` 降序，同日按 `order`；`updatedAt` 用于展示/清单/核心版成员计算 |
| `version` | 课程版本（如 `1.0.0`）；课程包 `course.version`，与包级 `packVersion` 可分别维护 |
| `author` / `authorUrl` / `license` / `homepage` / `credits` | 作者、作者链接、许可、主页、署名/致谢；V2.4.0 起进入课程元数据与课程包 |
| `minAppVersion` / `packFormatVersion` / `changelog` | 官方包生成时写入；当前 `minAppVersion:2.4.0`、`packFormatVersion:2` |
| `order` | 仅兜底/展示；**默认课程 = 当前排序第一**，不是 `order` 最小 |
| `icon` / `color` | 课程徽标（`icon` 最多 4 字符，如 ∫/🤖/📕/🏛️）；`color` 为 `#RRGGBB` |
| `idAliases` | 旧题号 → 保留题号（AI 666 条）；旧号不能再存在、目标必须存在、不能链式/自指；新课程不需要 |
| `knowledge` | 知识卡：按方向 key 映射 `{title, subtitle, cards}`；支持 `$...$`/`$$...$$` 公式、粗体、行内代码，不支持 HTML/图片；旧 `knowledge.json` 仅兼容回退 |
| `exam` | 默认模考蓝图：`minutes`、`revealMode`、`blueprint` |

当前 4 门官方课程（**4 门 / 2329 题**；**核心 3 门 / 1960 题**）：

| 课程 | id | 题量 | 知识卡 | updatedAt | version | 作者（author） | 许可 | 核心/全量 |
|---|---|---|---|---|---|---|---|---|
| 工科数学分析（上） | `math-analysis` | 545 | 15 张（5 章） | 2026-12-30 | 1.0.0 | 刘一凡（<https://github.com/Liuyifan616161>） | CC BY-NC-SA 4.0 | 核心 + 全量；默认排序第一 |
| 人工智能与计算科学A | `ai-cs-a` | 1230 | 10 章 | 2026-12-29 | 1.0.0 | JunBzG、居白多 | CC BY-NC-SA 4.0 | 核心 + 全量 |
| 习近平新时代中国特色社会主义思想概论 | `xigai` | 185 | — | 2026-12-29 | 1.0.0 | JunBzG | CC BY-NC-SA 4.0 | 核心 + 全量 |
| 启明杯 · 科技百科 | `qmb` | 369 | — | 2026-12-16 | 1.0.0 | JunBzG | CC BY-NC-SA 4.0 | 仅全量；核心版可在课程库安装 |

- **核心版成员** = 最近更新的 3 门**官方**课程（当前为工数、AI、习概）；**全量版** = 全部官方课程。核心/全量只是预装组合，不是身份；用户安装的官方包/社区/本地不参与核心/默认判定。
- 默认/排序：新用户初始按 `updatedAt` 降序、同日按 `order`；已有用户保留自己的 `courseOrder`；新安装课程追加末尾、不抢当前；`order` 仅兜底/展示。
- 来源由安装渠道判定（bundle=预装；官方 Registry 在线安装=官方包；社区=community；离线导入/完整备份=本地/未验证）；**不信任包内自声明**；SHA-256 仅完整性/清单/去重，不做签名/官方认证。
- `packs/official/` 与 `packs/registry.json` 由 `tools/build.py` 生成，不手工编辑；`packs/community/` 另见 [packs/community/README.md](../packs/community/README.md)。

## 目录结构

```
courses/
  qmb/                 启明杯 · 科技百科（369 题；updatedAt 2026-12-16）
    course.json        课程元数据 / 模考蓝图
    00-exam.json       往年真题（62 题，dq 伪方向）
    01-computer.json … 08-school.json
    SPEC.md
  ai-cs-a/             人工智能与计算科学A（1230 题；日常可练 1006；updatedAt 2026-12-29）
    course.json        课程元数据 / 10 章 / knowledge / idAliases
    c1.json … c9.json  按考试大纲九章（1094 题；含 88 道 exampleOnly）
    c12.json           Office 补充（136 题，默认在练习/模考中屏蔽）
    SPEC.md / CREDITS.md
  math-analysis/       工科数学分析（上）· 545 题 + 15 张知识卡；默认排序第一（updatedAt 2026-12-30）
    course.json        课程元数据 / 5 方向 / 默认模考蓝图 / knowledge
    cj*.json e19–e26.json t1e–t5x.json pf1/pf2.json  22 个按前缀拆分的题目文件
    README.md / CREDITS.md  接入说明与来源（刘一凡整理）
  xigai/               习近平新时代中国特色社会主义思想概论（185 题；updatedAt 2026-12-29）
    course.json
    questions.json     13 讲；简答/材料/论述 165 + 填空 20
    SPEC.md
```

## 新增一门课（进入官方预装/核心需维护者合并）

1. 建目录 `courses/<课程id>/`，id 用小写字母/数字/连字符（如 `math-a`）。
2. 写 `course.json`（`updatedAt`/`version`/`author`/`license`/`credits` 请一并填写）：

```json
{
  "id": "math-a",
  "name": "高等数学 A",
  "short": "高数A",
  "icon": "📐",
  "color": "#0f766e",
  "desc": "一学期知识点梳理",
  "order": 4,
  "updatedAt": "2026-12-30",
  "version": "1.0.0",
  "author": "作者名",
  "authorUrl": "https://example.com/author",
  "license": "CC BY-NC-SA 4.0",
  "homepage": "https://github.com/JunBzG/dajiba",
  "credits": "来源与授权说明",
  "changelog": "首次发布：……",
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

- `dirs[].k` 是题目 `dir` 字段的取值；`special: true` 的方向不参与“薄弱点/模考”配比，`pseudo: true` 的方向只做标签（如启明杯的“真题综合”）。
- `exam.blueprint` 可选：给定后模考按 `type × n × pts` 组卷；不给则用“按方向等量抽取”的旧规则（同样受方向屏蔽约束）。
- `updatedAt` 必须是内容实质更新日（`YYYY-MM-DD`）；同日按 `order` 兜底；新用户初始顺序会按它排，**已发布后不要为文案/README 小修改改 `updatedAt`**。
- 新课程要参与核心/全量/默认，需维护者合并进仓库并构建；仅自己使用可在 App 内导入课程包（见下）。

3. 写题库：一个或多个 `*.json`，每个是题目数组。构建时按文件名排序拼接，`build.py` 会自动补 `course` / `key` 字段。每题 schema 见 `ai-cs-a/SPEC.md`。

4. 校验、构建、测试：

```bash
python3 tools/validate_course.py --all
python3 tools/build.py
python3 tools/check_packs.py
node tools/smoke2.mjs dist/期末大绩霸V2.4.0.html
```

- 启明杯 `dq 真题综合` 62 题为 `pseudo` 方向：不进入练习池与模考，因此启明杯默认可练 307 题。
- **知识卡**：写在各自 `course.json` 的 `knowledge` 字段（旧 `knowledge.json` 兼容读取，course.json 优先）；构建时按课程 id 注入 `DATA.knowledge[courseId]`，不同课程可用相同方向 key，互不串课；正文支持 `$...$`/`$$...$$` 公式（KaTeX）、粗体、行内代码，不支持 HTML/图片。导入题库包/预览可携带 `course.knowledge`。
- AI 的 88 道睿科章节/阶梯例题标为 `exampleOnly: true`，只在知识卡/「先刷例题」中出现，不进入日常抽题池；3 道 2024–2025 回忆版计算题仍参与日常抽题。
- 因此全站默认可练为 **2043 / 2329**（工数 545 + AI 1006 + 习概 185 + 启明杯 307；恢复 AI Office 后 AI 为 1142 / 1230）。
- AI 的 666 个被删/被并旧题号记录在 `courses/ai-cs-a/course.json` 的 `idAliases`（旧题号 → 保留题号）；App 启动/导入/合并时自动迁移旧统计、错题、收藏、笔记、复习调度、答题历史与历史模考行。去重/压缩方法与审计见 `docs/design/题库去重与旧题号迁移.md`。
- 课程内容版权与来源边界见根目录 [NOTICE.md](../NOTICE.md)、[courses/LICENSE.md](LICENSE.md)；原始 PDF/课件/截图/笔记不入库。

## 官方课程包与作者包

- 构建同时把每门官方课程打成 `packs/official/<id>.qmb-bank.json`（`formatVersion:2`，含 `packVersion/updatedAt/author/license/credits/minAppVersion/packFormatVersion` 与 `sha256`），并汇总 `packs/registry.json`（4 官方 + 社区集合）。
- 作者包（模板/校验器/预览器/示例/文档）源码在 [docs/handoff/题库作者包/](../docs/handoff/题库作者包/README.md)；完整 zip 作为 Release 资产，不入库；`formatVersion 1` 旧包继续可导入。
- 社区/本地课程包：`packs/community/` 与用户导入包版权归作者；**不进入预装/核心/默认**；社区“全量”= 社区集合装进同一 App；作者须明确许可，维护者可审核/下架（见 [packs/community/README.md](../packs/community/README.md)）。
- 完整备份含所有已安装课程包（含预装/官方/社区/本地及第三方内容），**仅个人迁移/备份，请勿公开分享**；分享学习进度请用「仅导出进度」（不含题库正文，QMB4 同）。

## 题目 schema（六种题型）

公共字段：`id` `dir` `topic` `type` `difficulty`(1–5) `stem` `explain` `source` `tags`。

| type | 说明 | 额外字段 |
|---|---|---|
| `single` | 单选 | `options`(4–5)、`answer`(1 个字母) |
| `multi` | 多选 | `options`、`answer`(≥2 个字母) |
| `judge` | 判断 | `answer`: `["T"]` / `["F"]` |
| `fill` | 填空 | `blanks: [{accept:[...]}]`，题干用 `{{1}}` `{{2}}` 标空位；**不要写提示**，输入框只显示“第 N 空” |
| `calc` | 计算 | `answerText`（完整解答） |
| `short` | 综合/简答 | `answerText`（要点清单；`kind: proof/material/essay`） |

题干与解析支持轻量标记：`**加粗**`、`` `行内代码` ``、`$公式$`、三反引号代码块。不要写 HTML 标签，避免 `<` `>` 字符。

## 设计约定

- **id 全局唯一**（按课程内），格式 `xx-001`，按文件连续编号；App 内部用 `课程id/题号` 作为存档 key。
- 解析第一句用 `**` 包住核心结论，再解释干扰项。
- 选项默认会被乱序显示，解析里的 “A 错 / B 对” 会自动跟着换成显示字母。
- 多选题只有 4 个正确项、1 个干扰项的写法偏“送分”，新题建议 2–3 个正确项。
- `course.json` 的 `knowledge`/`exam`/`dirs`/`idAliases` 结构变化时同步跑 `validate_course.py --all`、`build.py` 与 `v24.mjs`；题号/含义变化请按 `idAliases` 规则并回归存档。
