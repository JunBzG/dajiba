# 期末大绩霸

> 一个**单文件、完全离线**的多课程刷题工具：把题库、解析、公式渲染、模考与学习记录装进一个 HTML 里，双击就能用。

[![CI](https://github.com/JunBzG/dajiba/actions/workflows/ci.yml/badge.svg)](https://github.com/JunBzG/dajiba/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/JunBzG/dajiba?include_prereleases&label=release)](https://github.com/JunBzG/dajiba/releases)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Content: CC BY-NC-SA 4.0](https://img.shields.io/badge/content-CC%20BY--NC--SA%204.0-lightgrey.svg)](LICENSE-CONTENT)

- **在线版**：<https://junbzg.github.io/dajiba/>（若页面版本滞后，以 Releases / 源码为准）
- **离线下载**：<https://github.com/JunBzG/dajiba/releases>
- **本仓库**：源码 + 题库源文件 + 测试 + 文档的单仓库（V1.3.0 起）

> **许可先说清楚**：代码是 MIT 开源；题库与文档内容按 CC BY-NC-SA 4.0 提供；其中来自睿科资料库、lamaper、居白多等第三方的内容**不在本项目再许可范围内**，请先读 [NOTICE.md](NOTICE.md)。本项目不是“全部内容均为 OSI 开源许可”的仓库。

![首页截图（桌面）](docs/images/home-desktop.png)

<p align="center">
  <img src="docs/images/home-mobile.png" width="300" alt="首页截图（手机）">
</p>

## 这是什么

- **完全离线**：单个 HTML 文件，无网络请求、无账号、无后端、无统计上报；数据只在本机浏览器。
- **多课程**：启明杯 · 科技百科（369 题）、人工智能与计算科学 A（1230 题）、习近平新时代中国特色社会主义思想概论（185 题），共 **1784 题**。
- **13 种模式**：顺序、随机、多学科混刷、分方向、分题型、错题本、收藏夹、薄弱点专练、模拟考、闪记、速览、极速抢答、每日一练。
- **六种题型**：单选、多选、判断、填空、计算、综合（含材料/论述）。
- **为备考做的细节**：章节知识卡与易错提醒、错题连对 3 次移出、填空类型识别与算术符号条、人工认可误判、答题日志/本题记录、全屏专注、KaTeX 公式渲染、方向屏蔽、存档导出/合并/兼容旧版。
- **顺序刷题不劝退**：88 道睿科非真题例题已移出日常抽题池（仍可在知识卡/「先刷例题」集中练），3 道回忆版例题保留；其余题目按客观题（选择/判断/填空）为主、计算/综合均匀穿插；旧顺序进度自动迁移。
- **题库瘦身**：AI 题量 1896 → **1230**，日常可练 1672 → **1006**（约减 40%）；多 agent 人工去重 + 独立审计，合并同考点、差异化相似题、删除低价值旧题；91 道例题与 Office 136 题保留。
- **旧记录迁移**：被删/被并的 666 个旧题号全部有 `idAliases` 映射；旧统计、错题、收藏、笔记、复习调度、答题历史与历史模考行自动迁到保留题，不丢旧进度。
- **只刷未刷题**：顺序刷题新增默认关闭的「只刷未刷题」开关（V1.3.1 起位于「刷题范围」标题行右侧，与范围 chips 区分）；只从未作答题里按章节与题型混排出题，答完自动从下一轮移除，未刷为空时提示。
- **导航规则统一**：练习模式以“第一道还没做过的题”为前沿，下一题按钮、`→`/`Enter` 与答题卡都只能走到前沿；即使退回前面已答题，前沿之后仍锁住。模考（含交卷后统一评分）按钮、键盘、答题卡都允许自由跳题；答题卡会提示“先完成第 N 题”。
- **知识卡与例题入口**：刷题选择页主卡片下方并排两个紧凑入口，选方向后自动收窄为本章；「先刷各章例题」可集中练全部 91 道例题，不占日常顺序进度。
- **交卷后模考可改答案**：交卷后统一评分的模考，交卷前单选/多选/判断/填空都能反复修改；不提前写历史/统计，交卷时按最终答案一次记入；立即显示模式仍答后锁定。
- **可扩展**：支持导入自制 JSON 题库包；格式见 [docs/题库包格式.md](docs/题库包格式.md)。

题库与功能清单详见 [docs/使用与原理说明.md](docs/使用与原理说明.md) 与 [CHANGELOG.md](CHANGELOG.md)。

## 快速开始

### 用现成文件（推荐给使用者）

1. 从 [Releases](https://github.com/JunBzG/dajiba/releases) 下载 `qimo-dajibaV1.3.1.html`（或最新附件）。
2. 用系统浏览器打开；手机可“添加到主屏幕”。
3. 微信“文件预览”不执行本地 HTML 脚本；请用系统浏览器打开。见 [微信打开提示](docs/images/wechat-preview.png) 与 [使用说明](docs/使用与原理说明.md)。

### 从源码构建

环境：Python 3.10+（仅用标准库）；运行 App 不需要 Node。仓库根目录执行：

```bash
python3 tools/build.py
# -> dist/期末大绩霸V1.3.1.html
```

打开 `dist/期末大绩霸V1.3.1.html` 即可。`dist/` 是构建产物，**不入库**；Release 附件由 CI 生成。

## 仓库结构

```text
.
├── tools/                 # 构建、校验、烟测与前端源码
│   ├── app.js             # App 主体逻辑（改功能从这里开始）
│   ├── app/               # 模型与会话持久化子模块
│   ├── template.html      # 页面结构与 CSS
│   ├── build.py           # 打包成单文件
│   ├── katex/             # 内联 KaTeX 0.16.47（MIT，含 LICENSE）
│   └── knowledge-cards.json
├── courses/               # 题库源文件（JSON）与命题规范
│   ├── ai-cs-a/           # 人工智能与计算科学 A（1230 题；默认屏蔽 c12 Office；日常 1006）
│   ├── qmb/               # 启明杯 · 科技百科（369 题；dq 62 题为伪方向）
│   └── xigai/             # 习近平新时代中国特色社会主义思想概论（185 题）
├── examples/              # 示例题库包
├── tests/
│   ├── browser/           # Playwright 端到端测试（53 项）与兼容性测试（21 项）
│   └── fixtures/legacy/   # 旧版构建快照，仅用于兼容性回归
├── docs/                  # 用户手册、题库格式、设计记录、来源调研
├── .github/               # CI、Pages、Release 工作流与 Issue/PR 模板
├── CHANGELOG.md
├── LICENSE                # 代码：MIT
├── LICENSE-CONTENT        # 内容：CC BY-NC-SA 4.0
└── NOTICE.md              # 第三方来源、权利与使用边界
```

## 开发与测试

### 基础检查（不需要浏览器）

```bash
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
python3 tools/build.py
python3 tools/verify_html.py dist/期末大绩霸V1.3.1.html
node tools/check_view.mjs dist/期末大绩霸V1.3.1.html
node tools/smoke2.mjs dist/期末大绩霸V1.3.1.html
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
node tests/browser/run.mjs      # 53 项：真实渲染、点击、存档、模式、导航、别名迁移与方向屏蔽
node tests/browser/compat.mjs   # 21 项：旧版存档兼容
```

### 一键发布前检查

```bash
node tools/preflight.mjs --python python3 --browser
```

会依次执行题库校验、构建、结构体检、视图检查、smoke、浏览器测试与兼容性测试；默认读取 `dist/期末大绩霸V1.3.1.html`。CI 也运行同一套检查。

更多：本仓库自带 [CONTRIBUTING.md](CONTRIBUTING.md)（开发/题库贡献流程）、[SECURITY.md](SECURITY.md)（安全问题报告）、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)（社区行为准则）、[docs/MAINTAINING.md](docs/MAINTAINING.md)（发布与维护）。

## 数据与来源

- 题库共 **1784 题**；默认屏蔽 AI 的 Office、排除 88 道非真题例题后，日常可练 **1498 题**（AI 1006 + 习概 185 + 启明杯 307；恢复 Office 后 AI 为 1142）。启明杯 `dq 真题综合`（62 题）是伪方向，不进入练习与模考。AI 的 666 个旧题号通过 `course.json` 的 `idAliases` 映射到保留题，旧记录自动迁移。
- **所有题库源 JSON 均在仓库中公开**：`courses/<课程>/*.json`（含 `course.json` 与全部章节题）；格式、命题规范与来源字段见 [courses/README.md](courses/README.md)、[courses/ai-cs-a/SPEC.md](courses/ai-cs-a/SPEC.md)、[courses/qmb/SPEC.md](courses/qmb/SPEC.md)、[courses/xigai/SPEC.md](courses/xigai/SPEC.md)、[docs/题库包格式.md](docs/题库包格式.md)。
- **目录级许可说明**：[tools/LICENSE.md](tools/LICENSE.md)（代码 MIT，知识卡/KaTeX 例外）、[courses/LICENSE.md](courses/LICENSE.md)（题库内容 CC BY-NC-SA + 第三方原条款）、[tests/LICENSE.md](tests/LICENSE.md)、[docs/LICENSE.md](docs/LICENSE.md)、[examples/LICENSE.md](examples/LICENSE.md)。
- **原始 PDF/课件/用户笔记/账号资料不入库**；仓库只保留题目 JSON、公开可披露的来源说明与必要的旧版测试快照。
- 来源与权利边界见 [NOTICE.md](NOTICE.md)；公开资源调研见 [docs/question-bank-sources.md](docs/question-bank-sources.md)。

> 本项目的题目、答案与解析仅供个人学习交流，不代表学校/课程/考试机构的官方答案；题目可能有误，请以课程资料为准。发现错误请提 Issue，注明题号与依据。

## 许可与第三方内容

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
