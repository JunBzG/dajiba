# 期末大绩霸

> 一个**单文件、完全离线**的多课程刷题工具：把题库、解析、公式渲染、模考与学习记录装进一个 HTML 里，双击就能用。

[![CI](https://github.com/JunBzG/dajiba/actions/workflows/ci.yml/badge.svg)](https://github.com/JunBzG/dajiba/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/JunBzG/dajiba?include_prereleases&label=release)](https://github.com/JunBzG/dajiba/releases)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Content: CC BY-NC-SA 4.0](https://img.shields.io/badge/content-CC%20BY--NC--SA%204.0-lightgrey.svg)](LICENSE-CONTENT)

- **在线版**：<https://junbzg.github.io/dajiba/>（若页面版本滞后，以 Releases / 源码为准）
- **离线下载**：<https://github.com/JunBzG/dajiba/releases>（当前版本附件 `qimo-dajibaV2.2.0.html`）
- **本仓库**：源码 + 题库源文件 + 测试 + 文档的单仓库（V1.3.0 起）

> **许可先说清楚**：代码是 MIT 开源；题库与文档内容按 CC BY-NC-SA 4.0 提供；其中来自睿科资料库、lamaper、居白多等第三方的内容**不在本项目再许可范围内**，请先读 [NOTICE.md](NOTICE.md)。本项目不是“全部内容均为 OSI 开源许可”的仓库。

![V2.2.0 首页（桌面 · 清爽蓝白，默认主题）](docs/images/v21/v21-home-desktop-fresh-light.png)

<p align="center">
  <img src="docs/images/v21/v21-home-mobile-390.png" width="300" alt="V2.2.0 首页（手机 390 · 清爽蓝白，课程色点/悬浮顶底栏）">
</p>

> **V2.2.0（2026-12-29 / 12-30 补入工数）**：并入 **工科数学分析（上）545 题 + 15 张知识卡**（刘一凡整理，默认首选课程）、默认模考蓝图与知识卡公式；知识卡并入 `course.json` 的 `knowledge` 字段并支持 LaTeX 公式；导入包/预览可携带知识卡；作者包提供完整版与增量更新；全 App 格式说明、版权声明与当前文档审计。V2.1.3 的题库修订/材料框/动画/证明 kind/选项区滑动均保留。详见 [V2.2.0 发布说明](docs/releases/V2.2.0.md)。
>
> **V2.1.2（2026-12-29）**：知识卡补回「全部 + 各章」筛选；最近列表与动态范围用**课程色点**统一区分（当前课程置首、其他课程默认列表以色点区分、历史今日练习/旧混刷不进最近行）；选题页列表加课程色点；**下架多学科混刷新建入口**（旧列表保留、不进最近）；答题界面加入**左右滑切题**（跟手拖动 + Q弹滑出/进入，按钮点击同款动画，锁定与末题规则同坞）；此前 V2.1.1 的要点未评态/点击反馈、固定自评坞、悬浮顶底栏、标题与字号、点击不位移均保留。详见 [V2.1.2 发布说明](docs/releases/V2.1.2.md)。
>
> **V2.1.1（2026-12-29，含要点反馈热修复）**：首次看到要点不预选（未评态），点「答到/未答到」先选中停留 300ms 再跳下一条；自评要点卡并入**固定底部自评坞**（向上展开、答案滚动对照）；收起按 2B 规则续评下一条未答到；答题坞侧钮改圆形、置灰对比加强；首页模式选择器缩进卡片底部、标题/编辑同排、删除「本轮设置」标题；移动端顶栏/底栏改**悬浮圆角条**并随下滑收起/上滑出现；全部 eyebrow 删除、各页补齐副标题、新增「刷题」大标题；判断题改用 SVG 勾/叉；运行页标题与说明字号统一；修复按下按钮/坞重绘位移。上一轮 1A/2B/3A/5A/6B、2A 要点卡、导入原位、IME、下拉统一均包含在内。详见 [CHANGELOG](CHANGELOG.md) 顶部与 [V2.1.1 发布说明](docs/releases/V2.1.1.md)。
>
> 全部 26 张 V2.2.0 截图的视口/主题/尺寸清单见 **[docs/images/v21/README.md](docs/images/v21/README.md)**；V2.0.0 的 30 张历史图集保留在 [docs/images/v2/README.md](docs/images/v2/README.md)。V2.0.0 详细能力与旧入口对照见 [V2.0.0 发布说明](docs/releases/V2.0.0.md)（历史）。

## 这是什么

- **完全离线**：单个 HTML 文件，无网络请求、无账号、无后端、无统计上报；数据只在本机浏览器。
- **多课程**：工科数学分析（上）（545 题，默认首选，刘一凡整理）、人工智能与计算科学 A（1230 题）、习近平新时代中国特色社会主义思想概论（185 题）、启明杯 · 科技百科（369 题），共 **2329 题**。
- **四个一级入口**：**刷题 / 选题 / 模考 / 我的**，默认进入刷题。
- **首页（原刷题页）**：课程概览（本课程进度，**默认折叠、仅手动展开/收起，无自动折叠与滚动重判**）；第一行动态范围 `全部 / 错题 / 收藏 / 薄弱 / 未刷`（实时数量）；第二行最近列表（自建 + 被使用的默认列表，默认列表置首位并选中）；大卡片聚合列表信息、模式下拉、知识卡/例题入口；下方为本轮设置；**开始/继续学习为底部悬浮胶囊**（卡片内不再重复）——桌面居中、手机靠右；无可练题目时置灰但可点击，滚动/高亮对应位置并弹短引导。列表范围右上角有编辑入口。
- **进度模型（V2.1.0）**：`progress[key] = { done, mastery, right, wrong, attempts, wrongBook, streak, due, lastAt, lastResult, sec }`，跨列表/跨模式共享；`mastery = clamp(净答对×5, 0, 100)`；闪记只写 done/mastery/due/历史，不进正确率/错题本/连对；速览只读不写；错→次日、对→清除、闪记→1/3/7 天。
- **V2.2.0 新增**：并入工科数学分析（上）545 题 + 15 张知识卡（刘一凡整理，默认首选）；知识卡并入 `course.json` 并支持公式；导入/预览携带知识卡；作者包作为 Release 资产；格式说明/版权/当前文档审计。
- **V2.1.3 新增**：全库题型/要点修订（判断→填空修正、6 道合并要点拆分）；材料框可滑动预览/单控件/淡紫主题/高对比标签；滑动回弹动画性能优化；选项区也可左右滑；`short+kind:proof` 证明题标签/模考接口。
- **V2.1.2 新增**：知识卡章节筛选；课程色点（动态行+最近行+选题页）；跨课程最近列表当前课程置首、历史今日/旧混刷剔除；多学科混刷新建入口下架；左右滑切题（跟手/Q弹/锁定/末题不交卷）。
- **自评坞/悬浮操作**：主观题提交后要点卡并入固定底部坞，向上展开、页面可滚动对照作答；展开勾选后收起按 2B 跳到下一条未答到，无改动收起停留当前。侧钮圆形图标（`完成本轮/交卷`仍文字）；置灰按钮透明度明显降低。
- **V2.1.1 外壳**：移动端顶栏与底部导航改悬浮圆角条（左右/上下留边、柔阴影、统一材质），下滑收起、上滑出现；桌面侧栏与运行页 runbar 不变；各页统一「大标题 + 副标题」，删全部 eyebrow；刷题页新增标题；运行页上下文标题 13px、说明 12.5px、设置副说明 12px；移除按钮/坞的按压位移与 hover 抬升，并预留滚动条槽位。
- **下拉列表统一**：全部原生 `<select>`（列表排序、编辑器筛选、新建来源/手动勾选、薄弱点、合并目标、检索范围/题型、模考模板、自动跳转延迟、日志筛选）统一为与首页模式下拉相同的胶囊触发 + 圆角悬浮菜单（选中高亮/勾选、键盘导航、弹窗内层级更高）；原生 select 保留隐藏，数值与既有事件不变。
- **答题坞与主观自评**：运行页底部三槽悬浮坞 `上一题 / 主操作或收藏 / 下一题`（主操作后收藏替换中槽、下一题点亮）；顺序/乱序/闪记/速览/极速/模考统一。主观/计算题：`提交` 后隐藏参考答案，出现默认折叠的要点卡（一次一条，答到/未答到，自动下一条；可展开为全部要点复选框），再 `提交自评`；待自评阶段不显示收藏。无要点主观题改用两选自评。模考保留自由跳题。
- **每模式独立轮次**：顺序/乱序/闪记/速览/极速抢答各自保留当前轮；题量 10/20/30/50/100（默认 20）；切模式暂停/恢复，换列表/换课程静默结束全部轮次；只刷未刷题全局默认开（错题/收藏/薄弱/未刷/速览不参与）；一轮完成或提前结束才显示小结，首页无小结/重新开始入口。
- **选题 / 列表库**：去掉「当前范围」卡，默认列表与自建列表统一在列表库；可从 8 种来源（全部/错题/收藏/薄弱/未刷/方向/题型/手动勾选）新建；旧多学科混刷列表保留、不再新建；改名、删除、增删题目、合并、排序/筛选、批量移除、薄弱点生成保留；编辑器 40 行/页分页。
- **今日练习**：入口隐藏（今日卡、偏好开关、每日一练来源均不可见）；旧已存今日列表按普通列表保留在选题页，旧临时今日列表丢弃。
- **模考**：独立一级入口；按课程卷型、自定义卷型、模板、待自评会话与报告；限时、续考、立即显示/交卷后统一、主观自评与习概分选保留。
- **我的**：课程与范围、总进度、答题日志、题库包、方向屏蔽、外观/主题/学习偏好、课程顺序、帮助/欢迎/题库格式、导入导出。
- **存档隔离（V2.1.0）**：新键 `qmb_v21_bank` / `qmb_v21_backup` / `qmb_v21_exam_session` / `qmb_v21_guide_seen`；旧键只读不写、不自动导入；首启显示旧版导入引导（可读取本机旧存档、选文件/粘贴码、稍后再说）；旧版仍可打开旧存档，反向不兼容。导出 `QMB4-` 码与 `.json`；导入支持 `QMB4 / QMB3 / QMB2 / QMB1` 与旧 JSON；预览 10 行、合并/覆盖规则见说明。
- **专注引导**：每次进入答题界面（练习/模考）显示「进入全屏专注」底部引导；9s 自动隐藏，可点进入或暂不；进入专注后隐藏。
- **视觉系统**：三套主题（暖纸编辑 / 清爽蓝白 / 杂志手帐）× 浅/深/跟随系统；**新用户/空存档默认清爽蓝白**，已有用户保留已选主题，旧存档首次导入继承其原主题；品牌蓝 `#2a5cf0`；桌面 >=1024 侧栏，移动 <1024 顶栏 + 四键底栏；360–390 窄屏重点优化。
- **为备考保留的细节**：章节知识卡 / 易错提醒、例题集中练、错题连对 3 次移出、填空类型与算术符号条、人工认可、答题日志、笔记、全屏专注、KaTeX、方向屏蔽、题库包、选项乱序（内容/字母/解析区间重映射）。
- **题库与迁移事实**：与 V2.0.0 相同（AI 1230 题 / 可练 1006；启明杯 369 / 可练 307；习概 185；旧题号 `idAliases` 迁移；旧存档导入时映射到新字段）。
- **可扩展**：支持导入自制 JSON 题库包（格式见 [docs/题库包格式.md](docs/题库包格式.md)）；题库包存 `qmb_banks_v1`，不随存档走。

新题库编写接口与能力限制见 [题库编写接口与能力限制（通用）](docs/design/题库编写接口与能力限制.md)；可直接转发的独立版见 [题库编写接口与能力限制（单文件交付版）](docs/handoff/题库编写接口与能力限制-单文件版.md)；含校验器/预览打包器/App 的完整作者包见 [math-analysis-author-kit-V2.2.0.zip](https://github.com/JunBzG/dajiba/releases/download/v2.2.0/math-analysis-author-kit-V2.2.0.zip)（Release 资产；源码在 `docs/handoff/题库作者包/`）。工科数学分析接入口径见 [courses/math-analysis/README.md](courses/math-analysis/README.md)。

题库与功能清单详见 [docs/使用与原理说明.md](docs/使用与原理说明.md) 与 [CHANGELOG.md](CHANGELOG.md)；V2.2.0 改动见 [V2.2.0 发布说明](docs/releases/V2.2.0.md)；V2.1.3 历史见 [V2.1.3 发布说明](docs/releases/V2.1.3.md)；V2.1.2 历史见 [V2.1.2 发布说明](docs/releases/V2.1.2.md)；V2.1.1 历史见 [V2.1.1 发布说明](docs/releases/V2.1.1.md)；V2.1.0 历史见 [V2.1.0 发布说明](docs/releases/V2.1.0.md)。

## 四个入口怎么用

| 入口 | 做什么 |
|---|---|
| **刷题（首页）** | 课程概览（默认折叠，手动切换）→ 动态范围（全部/错题/收藏/薄弱/未刷，实时数量）→ 最近列表 → 大卡片（模式下拉、列表信息、本轮 a/N、知识卡/例题入口、编辑入口）→ 本轮设置；底部悬浮开始/继续学习胶囊（桌面居中/手机靠右） |
| **选题** | 纯列表库：默认列表 + 自建列表；新建（8 种来源，旧混刷列表保留）、改名、删除、增删题目、合并、排序/筛选、批量操作；编辑 40 行/页分页；生成薄弱点列表；点列表回首页选中 |
| **模考** | 按课程卷型或自定义卷型开考；保存/加载模板；续考与待自评；查看成绩报告 |
| **我的** | 课程与范围、总进度、答题日志、题库包、方向屏蔽、外观与主题 / 学习偏好（三套主题 + 明暗/大字号/选项乱序）、课程顺序、关于/帮助/欢迎/题库格式、导出存档/导入存档；今日练习开关已隐藏 |

> V2.2.0 的能力变化见 [V2.2.0 发布说明](docs/releases/V2.2.0.md) 与 [CHANGELOG](CHANGELOG.md) 顶部；V2.0.0 的信息架构与旧入口对照见 [V2.0.0 发布说明](docs/releases/V2.0.0.md)（历史）。

## 快速开始

### 用现成文件（推荐给使用者）

1. 从 [Releases](https://github.com/JunBzG/dajiba/releases) 下载 `qimo-dajibaV2.2.0.html`（或最新附件）。
2. 用系统浏览器打开；手机可“添加到主屏幕”。
3. 微信“文件预览”不执行本地 HTML 脚本；请用系统浏览器打开。见 [微信打开提示](docs/images/wechat-preview.png) 与 [使用说明](docs/使用与原理说明.md)。

### 从源码构建

环境：Python 3.10+（仅用标准库）；运行 App 不需要 Node。仓库根目录执行：

```bash
python3 tools/build.py
# -> dist/期末大绩霸V2.2.0.html
```

打开 `dist/期末大绩霸V2.2.0.html` 即可。`dist/` 是构建产物，**不入库**；Release 附件由 CI 生成。

## 仓库结构

```text
.
├── tools/                 # 构建、校验、烟测与前端源码
│   ├── app/               # 前端源码（build.py 按显式顺序拼接）：
│   │                      #   10-model / 20-store / 30-select / 35-utils / 40-shell / 50-practice / 55-run / 60-lists / 65-builder / 68-search / 70-exam / 80-me / 90-events + theme.css
│   ├── template.html      # 页面骨架（侧边栏/底栏、顶栏、运行栏、SVG sprite、占位符）
│   ├── build.py           # 按显式顺序拼接模块、内联 CSS/数据/KaTeX → 单文件
│   ├── katex/             # 内联 KaTeX 0.16.47（MIT，含 LICENSE）
├── courses/               # 题库源文件（JSON）与命题规范
│   ├── ai-cs-a/           # 人工智能与计算科学 A（1230 题；knowledge 在 course.json；默认屏蔽 c12 Office；日常 1006）
│   ├── qmb/               # 启明杯 · 科技百科（369 题；dq 62 题为伪方向）
│   └── xigai/             # 习近平新时代中国特色社会主义思想概论（185 题）
├── examples/              # 示例题库包
├── tests/
│   ├── browser/           # Playwright 端到端测试（26 个用例 / 451 条断言）与兼容性测试（95 条断言）
│   ├── screenshots/       # 本地截图产物：before/（V1.3.1 基线）、final/（V2.0.0 52 张）、v21/（V2.2.0 26 张）；发布用 26 张在 docs/images/v21/
│   └── fixtures/legacy/   # 旧版构建快照，仅用于兼容性回归
├── docs/                  # 使用手册、题库格式、设计记录、发布说明、来源调研
│   ├── design/            # 设计记录（V2.1.0 首页与进度重构、V2.1.0 修订、V2.0.0 信息架构重构）
│   ├── releases/          # 版本发布说明（V2.2.0、V2.1.2、V2.1.1、V2.1.0、V2.0.0）
│   ├── images/v21/        # V2.2.0 真实构建截图（26 张）+ README.md 清单
│   └── images/v2/         # V2.0.0 历史截图（30 张 + compare-before-after.png）+ README.md 清单
├── .github/               # CI、Pages、Release 工作流与 Issue/PR 模板
├── CHANGELOG.md
├── LICENSE                # 代码：MIT
├── LICENSE-CONTENT        # 内容：CC BY-NC-SA 4.0
└── NOTICE.md              # 第三方来源、权利与使用边界
```

`tools/app/` 下的模块职责与构建顺序见 [tools/README.md](tools/README.md)。App 源码按 `build.py` 中显式的 `module_order` 拼接（从 `10-model.js` 到 `90-events.js`）；旧的 `tools/app.js` 单体与 `tools/app/20-session.js` 已移除（内容拆入各模块）。

## 开发与测试

### 基础检查（不需要浏览器）

```bash
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
python3 tools/build.py
python3 tools/verify_html.py dist/期末大绩霸V2.2.0.html
node tools/check_view.mjs dist/期末大绩霸V2.2.0.html
node tools/smoke2.mjs dist/期末大绩霸V2.2.0.html
```

### 浏览器测试

需要 Node 20+ 与 Chromium（通过 Playwright 的无头运行时）。首次准备：

```bash
cd tests/browser
./setup-browser.sh          # Linux / WSL；Windows 见 tests/browser/README.md
cd ../..
```

运行：

```bash
node tests/browser/run.mjs      # 26 个用例 / 451 条断言：首页/悬浮栏、固定自评坞、2A/2B、闪记/速览/极速、模考、隔离存档、下拉统一、知识卡筛选、课程色点/混刷下架、左右滑切题、题库修订/材料框
node tests/browser/compat.mjs   # 95 条断言：旧版存档兼容（v1/v2/v3、QMB1/QMB2/QMB3 → V2.1.x 映射、QMB4 往返与旧键隔离）
```

### 一键发布前检查

```bash
node tools/preflight.mjs --python python3 --browser
```

非浏览器 6 步：题库校验 → 填空类型校验 → 构建 → 结构体检 → 视图检查 → 浏览器烟测；加 `--browser` 再跑浏览器端到端与兼容性测试（共 8 步）；默认读取 `dist/期末大绩霸V2.2.0.html`，支持 `--html` / `--no-build`。CI 也运行同一套检查。测试数量与最终结果见 [V2.2.0 发布说明](docs/releases/V2.2.0.md)。

更多：本仓库自带 [CONTRIBUTING.md](CONTRIBUTING.md)（开发/题库贡献流程）、[SECURITY.md](SECURITY.md)（安全问题报告）、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)（社区行为准则）、[docs/MAINTAINING.md](docs/MAINTAINING.md)（发布与维护）。

## 数据与来源

- **工科数学分析（上）**：545 题 + 15 张知识卡，由 **刘一凡** 整理提供（GitHub：<https://github.com/Liuyifan616161>）；来源见 `courses/math-analysis/CREDITS.md`。该课程为默认首选课程（`order: 0`）；已有进度/当前课程不会被强制重置。

- 题库共 **2329 题**；默认屏蔽 AI 的 Office、排除 88 道非真题例题后，日常可练 **2043 题**（工数 545 + AI 1006 + 习概 185 + 启明杯 307；恢复 Office 后 AI 为 1142）。工科数学分析（上）为默认首选课程（`order:0`，刘一凡整理）；已有进度/当前课程不会被强制重置。启明杯 `dq 真题综合`（62 题）是伪方向，不进入练习与模考。AI 的 666 个旧题号通过 `course.json` 的 `idAliases` 映射到保留题，旧记录自动迁移。
- **所有题库源 JSON 均在仓库中公开**：`courses/<课程>/*.json`（含 `course.json` 与全部章节题）；格式、命题规范与来源字段见 [courses/README.md](courses/README.md)、[courses/ai-cs-a/SPEC.md](courses/ai-cs-a/SPEC.md)、[courses/qmb/SPEC.md](courses/qmb/SPEC.md)、[courses/xigai/SPEC.md](courses/xigai/SPEC.md)、[docs/题库包格式.md](docs/题库包格式.md)。
- **目录级许可说明**：[tools/LICENSE.md](tools/LICENSE.md)（代码 MIT，知识卡/KaTeX 例外）、[courses/LICENSE.md](courses/LICENSE.md)（题库内容 CC BY-NC-SA + 第三方原条款）、[tests/LICENSE.md](tests/LICENSE.md)、[docs/LICENSE.md](docs/LICENSE.md)、[examples/LICENSE.md](examples/LICENSE.md)。
- **原始 PDF/课件/用户笔记/账号资料不入库**；仓库只保留题目 JSON、公开可披露的来源说明与必要的旧版测试快照。
- 来源与权利边界见 [NOTICE.md](NOTICE.md)；公开资源调研见 [docs/question-bank-sources.md](docs/question-bank-sources.md)。

> 本项目的题目、答案与解析仅供个人学习交流，不代表学校/课程/考试机构的官方答案；题目可能有误，请以课程资料为准。发现错误请提 Issue，注明题号与依据。

## 许可与第三方内容

> **© 2026 期末大绩霸 / JunBzG and contributors**。代码 MIT；原创题库、知识卡、文档与作者包模板按 CC BY-NC-SA 4.0；第三方内容按原条款（详见 [NOTICE.md](NOTICE.md)）。

| 范围 | 许可 | 说明 |
|---|---|---|
| 源码、模板代码、构建/测试脚本、CI 配置 | [MIT](LICENSE) | 可自由使用、修改、分发；保留版权与许可声明；目录级说明见 [tools/LICENSE.md](tools/LICENSE.md)、[tests/LICENSE.md](tests/LICENSE.md) |
| 项目作者原创/整理的内容（原创题、解析、知识卡、文档、编排、题库 JSON 中的原创部分） | [CC BY-NC-SA 4.0](LICENSE-CONTENT) | 署名、非商业、相同方式共享；仅限作者拥有权利的部分；见 [courses/LICENSE.md](courses/LICENSE.md)、[docs/LICENSE.md](docs/LICENSE.md) |
| 睿科资料库、lamaper、居白多、真题回忆版、课件等第三方内容 | **原权利人条款** | 本项目不再授权；仅用于个人学习交流；详见 [NOTICE.md](NOTICE.md) 与 [courses/LICENSE.md](courses/LICENSE.md) |
| KaTeX | MIT | 见 `tools/katex/LICENSE` |
| 项目图标 | 维护者提供；见 [NOTICE.md](NOTICE.md) | 不在 MIT 代码许可内 |

**本项目不是纯 OSI 开源项目**：代码是 MIT，内容是非商业共享许可，且部分第三方内容权利不属于项目。若你需要商业使用、再分发题库或用于产品，请先自行核实并取得相应授权；CC BY-NC-SA 部分禁止商业使用。

如果你认为某道题/某段内容侵犯了你的权利，请按 [NOTICE.md](NOTICE.md) 的联系方式告知，我们会核实并删除或替换。

## 参与贡献

欢迎 Issue / PR，尤其是：题目纠错与补充、解析改进、无障碍与移动端体验、测试覆盖、文档完善。

- 贡献前请先读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
- 不要直接改 `dist/` 里的构建产物；改源码/题库后重新构建。
- 不要提交受版权保护的 PDF、课件原文、整段复制内容或他人隐私数据；新题请写明来源。
- 安全问题请走私密渠道，见 [SECURITY.md](SECURITY.md)，不要公开开 Issue。

## 致谢

- **睿科资料库**（<https://ruik.xin/>）：课程资料、复习手册与真题回忆版；
- **lamaper**：《2024 复习手册》（CC BY-NC-SA 4.0）；
- **居白多**（<https://github.com/laodakebi380>）：人工智能 A 参考资料；
- **KaTeX**（Khan Academy 与贡献者，MIT）；
- 以及所有反馈题目错误、补充题库与参与测试的同学。

完整署名与权利说明见 [NOTICE.md](NOTICE.md)。

## 作者

**JunBzG** · 仓库：<https://github.com/JunBzG/dajiba> · 反馈：GitHub Issue 或 `1141079898@qq.com`

本项目仅作个人学习交流；请勿用于商业培训、付费题库或其他商业用途。
