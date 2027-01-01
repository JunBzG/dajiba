# 题库作者包（V2.7.1；全课程通用）

本包可单独发送，不需要整个仓库。题库负责人只负责**写题 + 校验 + 预览**；正式构建、浏览器测试和版本发布由接收方维护者完成。

> 版本：**V2.7.1** · 日期：2026-12-31。作者包格式/工具/示例与 V2.4.0–V2.4.2 相同（V2.5.x/V2.7.1 未改格式）；**V2.7.1 当前 Release 资产名为 `qimo-dajiba-author-kit-V2.7.1.zip`**（全课程通用；与 App 资产 `qimo-dajibaV2.7.1*.html` 同前缀）。
> 命名沿革：`math-analysis-author-kit-*` 是 V2.2“只服务工科数学分析”的历史遗留，只适用当时；V2.4.1 旧名已就地更正为 `qimo-dajiba-author-kit-V2.4.1.zip`；V2.4.0 历史旧名保留；V2.4.2 起统一 `qimo-dajiba-author-kit-*`，V2.7.1 沿用；作者包为**全课程通用**。
> 仓库只保留脚本/模板/文档源；**完整作者包 zip 和 App 由维护方在发布时构建**，本目录不放 App 副本，也不创建 zip。Release 同时单独提供 V2.7.1 App（全量/核心版）；作者包 zip `qimo-dajiba-author-kit-V2.7.1.zip` 只含本目录源文件，不含 App。

## 包含文件

| 文件 | 用途 |
| --- | --- |
| `题库编写接口与能力限制-单文件版.md` | 通用接口/能力限制 + 本课程约定（附录 A）；可单独转发 |
| `pack_meta.md` | V2.4.0 课程包元数据字段、来源/信任边界、sha256 口径、兼容与导入速查 |
| `validate_bank.py` | 作者侧独立校验器（仅 Python 3 标准库，无仓库依赖）；支持完整包与课程目录 |
| `pack_preview.py` | 把课程目录打成 V2 预览包，或检查/刷新已有包；展示元数据、大小、题量、知识卡、sha 状态 |
| `course.template.json` | **完整 V2 课程包模板**（`formatVersion:2`；含包级/课程级元数据、完整 `dirs`/`knowledge` 示例、2 道占位题；不含 `sha256`） |
| `course.meta.template.json` | **仅课程元数据模板**；课程目录方式时复制为 `courses/<id>/course.json` |
| `sample-bank.json` | 完整示例包（六种题型 + 证明 + 材料 + 知识卡 + 蓝图 + 已写好的 `sha256`；可直接校验/预览/导入，约 11 KB） |
| `question.example.json` | 判断、数值填空、计算、证明四类示例（含证明题）；**仅格式参考，交付前删除** |
| `knowledge.example.json` | 可选知识卡示例：把其中对象内容复制到 `course.json` 的 `knowledge` 字段；支持 LaTeX 公式/粗体/代码，不支持 HTML/图片；是否/如何做由题库负责人决定 |
| V2.7.1 App（不在本目录） | 由 Release 单独提供（全量/核心版，资产名以实际发布为准），用来看最终界面；**不要**把 App 副本放进仓库/作者包目录/zip |

## V2.4.0 口径速览

- **格式**：顶层仍为 `format:"qmb-bank"`；`formatVersion` 接受 `1`（旧）与 `2`（新，**默认导出用 2**）。
- **新元数据（均可缺省，兼容旧包）**：
  - 包级：`packVersion`、`updatedAt`、`author`、`authorUrl`、`license`、`homepage`、`credits`、`changelog`、`minAppVersion`、`packFormatVersion`、`sha256`。
  - 课程级：`course.updatedAt`、`version`、`author`、`authorUrl`、`license`、`homepage`、`credits`；`course.idAliases`（旧题号→新题号，可选，不要求存在）。
  - 题目字段与旧包完全一致（六种题型 + `short.kind`、`points`、`material/subquestions` 等）；**题型/要点/填空等既有规则不变**（课程目录模式仍按 3 位编号/同文件连续；完整包与 App 导入一致，接受 3–4 位编号、1–6 位前缀，包内唯一即可）。
  - 版本字段（`packVersion`/`course.version`/`minAppVersion`）接受 `X.Y` 或 `X.Y.Z`（可带 `-pre`/`+build`），如 `1.0.0`；非法格式报错。`packFormatVersion` 接受 `1`/`2`（当前 2），大于 2 报错。`author`/`license`/`credits`/`changelog` 每项 ≤2000 字（与 App 一致）。
- **来源/信任**：来源由安装渠道/Registry 判定（预装/官方包/社区/本地/覆盖内置）；**不信任包内自声明的 `official`/`origin`**；离线手工导入=**本地/未验证**；`sha256` 只做完整性/版本记录/去重，**不是官方认证、不做签名**；App 不应因哈希不匹配而拒绝，也不在 App 内钉死哈希。
- **内容边界**：只收 JSON/文本/LaTeX；无 HTML、脚本、图片、SVG、原始 PDF/扫描件；单包 **≤3 MB、≤3000 题**。
- **知识卡**：写在 `course.knowledge`；旧 `knowledge.json` 仅内置兼容，作者包不走该文件（`pack_preview.py` 会提示且不会把它打进包）。
- **sha256**：去掉顶层 `sha256` 后，对 JSON 做 `sort_keys=True, ensure_ascii=False, separators=(',', ':')` 的紧凑序列化并取 UTF-8 字节哈希。详见下文与 `pack_meta.md`。

## 三步开始

### 方式 A：单文件课程包（V2.4.0 推荐）

```bash
# 1) 复制模板为你的包；模板含 2 道占位题，务必替换/删除
cp course.template.json my-bank.json

# 2) 修改 course 与 questions（id/name/dirs/knowledge/author/license/...）
#    可对照 sample-bank.json 的完整示例与 question.example.json / knowledge.example.json
#    注意：模板课程 id 为 my-course；请改成你的课程 id（如 math-analysis），避免误用占位 id

# 3) 校验（--strict：警告也判失败；--stats 输出题型/方向统计）
python3 validate_bank.py my-bank.json --strict --stats

# 4) 计算并写入/刷新顶层 sha256（可选但推荐；修改内容后需重算）
python3 validate_bank.py my-bank.json --write-sha --strict

# 5) 查看元数据/大小/题量/知识卡/sha 状态（只读，不写文件）
python3 pack_preview.py my-bank.json
```

- 只计算不写入：`python3 validate_bank.py my-bank.json --sha256`。
- 如果只是改完想看效果：`python3 pack_preview.py my-bank.json --out my-bank-preview.json` 会重新输出并自动写入当前 `sha256`（V2 默认；`--no-sha` 可关闭）。
- 若包内已有旧 `sha256` 而内容已改，校验器只**警告**、不拒绝；`--strict` 会因该警告失败，重算后即可。详见“如何计算 sha256”。
- 模板本身未写 `sha256`：直接跑 `validate_bank.py course.template.json --strict` 也能通过；交付前建议按上面第 4 步写入。

### 方式 B：课程目录（沿用旧作者包 / 交维护方入库）

```bash
# 1) 建目录并放 course.json（仅课程元数据模板；知识卡写在 course.json 的 knowledge）
mkdir -p courses/my-course
cp course.meta.template.json courses/my-course/course.json

# 2) 写题目 JSON（同文件内 id 前缀一致、编号 001..N 连续；判断题用 judge）
#    课程 id、name、dirs 等按实际修改；knowledge 并入 course.json

# 3) 校验 + 生成预览包（pack_preview 自动写入 V2 元数据与 sha256）
python3 validate_bank.py --course courses/my-course --strict --stats
python3 pack_preview.py --course courses/my-course --out my-course-preview.json

# 4) 校验生成的包（可选）
python3 validate_bank.py my-course-preview.json --strict --stats
```

- `pack_preview.py --course` 会从 `course.json` 的 `version`/`updatedAt`/`author`/`authorUrl`/`license`/`homepage`/`credits`（以及可选的 `changelog`/`minAppVersion`/`packFormatVersion`）推导包级元数据；也可用 `--meta FILE` 或 `--pack-version` / `--updated-at` / `--min-app-version` / `--changelog` 覆盖（默认 `minAppVersion=2.4.0`、`packFormatVersion=2`）。
- 需要旧格式/旧 App 兼容时可加 `--format-version 1`（不写 V2 包级元数据与 `sha256`）。
- 维护方仍会在仓库内跑构建/测试；作者交付 `course.json`、题目 JSON、`CREDITS.md` 与转换报告即可。

## 模板与示例

- `course.template.json`：完整 V2 包模板，可直接 `validate_bank.py` / `pack_preview.py` / 导入；用于从零开始写新包。**占位内容必须替换/删除**，不要把它当作真实题库发布。
- `sample-bank.json`：最小完整示例（7 题，覆盖 `single`/`multi`/`judge`/`fill`/`calc`/`short`+`proof`/`short`+`material`，含 3 张知识卡、100 分蓝图和正确的 `sha256`）。可直接：
  ```bash
  python3 validate_bank.py sample-bank.json --strict --stats
  python3 pack_preview.py sample-bank.json
  ```
- `course.meta.template.json`：仅课程元数据（不含 `format`/`questions`）；用于课程目录方式，可用
  `python3 validate_bank.py course.meta.template.json --meta-only` 单独校验。
- `question.example.json`（含证明题示例）保持原样；`knowledge.example.json` 保持原样。
- 示例 id 前缀 `tpl-` / `smp-` / `maex-` 仅用于演示；正式题按来源改前缀（如 `ma23`/`ma25`）。课程目录模式要求同文件前缀一致、编号连续（3 位编号）；完整包模式（一个包可能由多来源文件合并）按 App 导入口径允许 3–4 位编号、1–6 位前缀，只要求包内 id 唯一。
- 蓝图（`exam.blueprint`）由作者按实际资料填写；模板/示例中的蓝图仅作演示，交付前核对题量、题型与总分。

## 导出包说明

- **作者侧导出**：`pack_preview.py` 生成/刷新 `qmb-bank` 课程包，默认 `formatVersion:2`（`--format-version 1` 仅用于兼容旧 App）。导出包包含 `course`（目录/知识卡/蓝图/元数据）、`questions` 与可选 `sha256`。
- **维护方/App 侧导出**：课程包导出按 V2.4.0 约定默认用 `formatVersion:2`；旧包/旧导出的 `formatVersion:1` 仍兼容。官方包生成/发布由维护方脚本与 Release 流程完成（不做签名，见信任边界）。
- **课程包 ≠ 完整备份**：课程包只有课程内容；V2.4.0 默认“导出=完整备份”包含学习数据 + 已安装课程包，仅用于个人迁移/备份、**不要公开分享**；“仅导出进度”不含题库；QMB4 存档码只含学习数据。
- 导出/再分发不得包含原始 PDF、扫描件、未授权真题/资料或图片/SVG；不要把作者包或本地导入包标成官方渠道；App 内导出包也按安装记录/导出行为判定来源。

## 看最终效果 / 导入 App（V2.7.1）

1. 打开 V2.7.1 App（Release 的**全量版或核心版**，与作者包 zip 分开下载）。单文件可离线使用。
2. 进入 **课程列表/切换弹层 → 底部「更多课程」→「课程库」**，选择**「本地导入」/「导入课程包」**，选中 `sample-bank.json` 或你的包。
   - 旧版 App（V2.2.0 等）的入口是「我的 → 导入自定义题库包」；旧版只认 `formatVersion:1`，不认 V2 包。
   - V2.7.1 的入口文案/位置以实际界面为准（我的为 Hub + 子页、选题为列表工作区、检索与添加共用题目选择器、移动端筛选默认收起；课程包导入位置：我的 → 课程管理/更多课程 → 本地导入）；离线本地导入不联网。
3. 确认来源、大小与许可后导入；离线手工导入在 App 中应显示为 **本地/未验证**（即使课程 id 与官方课程相同），不要误认为官方。
4. 导入后切到该课程，即可看到题型/证明标签、公式渲染、选项乱序、填空/判断、材料框、要点自评、知识卡、模考蓝图/报告等；知识卡随 `course.knowledge` 进入包。
5. 改题后重新校验/重新生成，在 App 里再次导入同 id 包即可更新（同 id 会覆盖/更新并提示；若覆盖内置课程，可移除导入包恢复预装）。**改动前建议先导出存档/备份**：V2.4.0 默认导出=完整备份（学习数据+已安装课程包），另有“仅导出进度”次选项；QMB4 存档码仍只含学习数据。
6. 若存档/备份里出现当前未安装课程的进度，App 会保留数据并提示缺课；可去“更多课程/课程库”安装或本地导入，安装后按 `课程id/题号` 恢复；不会自动联网安装/下载。

> 如果预览中发现“界面/公式/交互”问题，请随交付报告一起记录；正式构建与浏览器测试由维护方执行。

## 动态题（V2.8 草案）

动态选项池在静态题基础上增加可选字段（**必须同时保留 `options`/`answer` 或 fill 的 `stem`/`blanks` 作为旧版回退**）：

- `points`：完整正确要点；每项建议 `text`、`full`、`why`；
- `optionPool`：`wrong` / `confusing` / `irrelevant`，每项 `text` + `why`；
- `draw`：`correct`、`wrong`、`confusing`、`irrelevant`、`total` 的 `[min,max]`；
- `propositionId`：引用 `course.propositions` 中的命题卡，共享完整要点；
- `course.propositions`：可选的命题卡映射，每张卡有 `title`、`points`、`explain`；
- 动态填空：`sentence` + `blankPool`（`text` / `accept` / `why`）+ `draw.blanks`，必须保留 `stem`/`blanks` 静态回退。

当前仓库内 `validate_bank.py` 已支持 4–10 选项、动态多选 ≥1 正确项，并检查动态字段、命题卡引用、`why` 与池子唯一性。旧版 App 会忽略这些字段并使用静态回退；旧作者包如果仍只校验 4–5 选项/多选 ≥2，请使用仓库中的新版校验器或升级作者包，不要据此判定动态题不合法。

## 校验器说明（`validate_bank.py`）

```bash
python3 validate_bank.py sample-bank.json --strict --stats        # 完整包（推荐写法）
python3 validate_bank.py course.template.json --meta-only          # 只校验元数据/知识卡
python3 validate_bank.py --course courses/math-analysis --strict --stats
python3 validate_bank.py --course courses/math-analysis --files a.json b.json
python3 validate_bank.py --course courses/math-analysis --json report.json
python3 validate_bank.py my-bank.json --sha256                     # 只打印规范 sha256
python3 validate_bank.py my-bank.json --write-sha                  # 写入/刷新 sha256 后再校验
```

- **完整包模式**（位置参数传 `.json` 包文件）：
  - 检查 `format`、`formatVersion`（1/2）、`course`/`questions`、包级与课程级新元数据（类型/日期/URL/版本/sha 格式）、知识卡、全部题目、蓝图容量、包大小/题量上限；
  - `course.idAliases` 可选；若填写，检查类型、自指/链式与目标题号（目标缺失/旧题号仍存在给警告）；
  - 包内 `id` 唯一；**不要求**跨来源文件的编号连续（兼容旧 `pack_preview` 合并多文件生成的包）；
  - `sha256` 格式错误报错；**与内容不一致只警告、不拒绝**；未提供 `sha256` 只提示（可选）；
  - 包内 `origin`/`official` 等自声明只警告“不被采信”。
- **课程目录模式**（`--course <dir>`）：沿用原有规则——同文件 id 前缀一致、001..N 连续、`course.json` 与 `knowledge.json`（旧文件兼容并提示迁移）等；课程的新元数据同样校验。
- **课程元数据文件**（如 `course.meta.template.json`，无 `format/questions`）：自动按 `--meta-only` 校验课程元数据与知识卡，并给出提示。
- `--meta-only`：只校验元数据/知识卡，不校验题目（模板、元数据文件或先看元数据时用）。
- `--strict`：警告也判失败（推荐交付前使用）；`--stats` 输出题型/方向/kind/无 points 统计；`--json FILE` 同时写机器可读报告。
- 不检查：LaTeX 实际渲染、数学答案正确性、题意完整性——这些靠人工校对、App 预览和维护方验收。
- 校验通过不保证最终入库；维护方仍会跑仓库级校验/构建/测试。完整包校验与 App 导入口径对齐（3–4 位编号、1–6 位前缀、包内唯一；sha 不匹配仅警告）；课程目录模式仍按作者约定（3 位编号、同文件前缀一致、编号连续）检查。旧作者包产出的包可继续通过。

## `pack_preview.py` 说明

```bash
# 课程目录 -> 预览包（V2，自动 sha）
python3 pack_preview.py --course courses/math-analysis --out math-analysis-preview.json

# 已有包：只展示元数据/大小/题量/知识卡/sha（不写文件）
python3 pack_preview.py sample-bank.json

# 已有包：重新输出（V2 自动补/刷新 sha；--no-sha 则移除；可与输入同路径）
python3 pack_preview.py my-bank.json --out my-bank-refreshed.json

# 其他参数（仅课程目录方式）
python3 pack_preview.py --course courses/math-analysis --out x.json \
  --meta pack-meta.json --pack-version 1.2.0 --updated-at 2026-12-30 \
  --min-app-version 2.4.0 --changelog "本次更新：..."
```

- 展示：格式/`formatVersion`、包版本/内容更新/作者/许可/最低 App/`packFormatVersion`、作者链接/主页/致谢/更新摘要、大小（含 3 MB 提示）、题量（含 3000 提示）、知识卡张数、旧题号别名条数、`sha256` 当前值与是否一致，以及**来源声明注意**（不信任自声明、离线导入=本地/未验证、sha 不是官方认证/不做签名）。
- `pack_preview.py` 不做完整题目校验；请先跑 `validate_bank.py`。超过 3 MB 或 3000 题时不会写出包。
- 课程目录方式：从 `course.json` 推导包级元数据；`--meta` 提供包级字段（如 `changelog`）；命令行可覆盖。旧 `knowledge.json` 只提示、不写入包。
- 已有包方式：兼容 `formatVersion:1` 与 `2`；只检查/重新输出，不自动把 v1 升级为 v2（需要 V2 元数据时请用课程目录方式生成，或直接编辑包）。`--format-version`/`--meta` 等仅课程目录方式可用。
- 生成后建议再跑 `validate_bank.py <out> --strict` 并实际导入 App 预览。

## 如何计算 / 校验 sha256

口径（`validate_bank.py` 与 `pack_preview.py` 相同）：

1. 读取包 JSON；
2. 去掉**顶层** `sha256` 字段（其余字段保持不变）；
3. `json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(',', ':'))` 得到紧凑字符串；
4. 按 UTF-8 编码后做 SHA-256，输出 64 位小写十六进制。

```python
import hashlib, json
pkg = json.load(open('my-bank.json', encoding='utf-8'))
pkg.pop('sha256', None)
raw = json.dumps(pkg, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
print(hashlib.sha256(raw).hexdigest())
```

- `python3 validate_bank.py my-bank.json --sha256`：打印规范值（不写文件）。
- `python3 validate_bank.py my-bank.json --write-sha`：把规范值写回顶层 `sha256`，再继续校验；适合修改后重算。
- `python3 pack_preview.py my-bank.json --out out.json`：V2 默认自动写入/刷新 `sha256`；`--no-sha` 可省略/移除。
- 校验时：格式必须是 64 位十六进制（建议小写）；**不匹配只警告，不拒绝**；`--strict` 下警告导致失败，重算即可。
- `sha256` 只覆盖“去掉 sha 后的规范 JSON”，不是文件字节/排版；改内容/元数据后旧值会失效。
- **跨 Python/JS 注意**：整数值请写整数（如 `weight: 1`，不要写 `1.0`）。Python 与 JS 对 `1.0` 的序列化不同（`1.0` vs `1`），可能导致 App 重算的哈希与作者脚本不一致；这只会产生警告，不阻止导入。ASCII 键与整数在两边一致；普通短小数（如 `2.5`）通常一致，指数/整数值浮点数可能不同（`sample-bank.json` 已在 Python/JS 实测一致）。
- **sha256 不是官方认证**：不签名、不在 App 钉死哈希；离线导入不能因为哈希匹配就标官方。

## 来源 / 信任边界（务必理解）

| 场景 | App 中的来源/状态 | 判定依据 |
| --- | --- | --- |
| 核心/全量 App 预装课程 | 预装（`bundled`） | 来自 App bundle |
| 从官方 Registry/官方渠道在线安装 | 官方包（`official-pack`） | 安装渠道/Registry，不靠包内声明 |
| 社区 Registry/合集中的包 | 社区（`community`） | Registry/合集与审核；需明确许可 |
| 离线手工导入任意包（包括自称官方） | **本地/未验证**（`local`） | 本地导入行为；即使包内写 `origin:"official"` 也不算官方 |
| 同 id 覆盖预装/内置 | 覆盖内置（可移除恢复预装） | App 安装记录 |

- 包内 `origin`/`official`/`verified`/`signature` 等自声明：**不采信**；校验器会警告；App 应以安装渠道/Registry 为准。
- `sha256` 用途仅限完整性/版本记录/去重/缺包提示；**不做签名**、不防本地篡改、不在 App 内钉死。
- 官方渠道安装的包也请核对作者/许可/主页/致谢；社区/本地内容尤其需要自行判断可信度与授权。
- 不要对外宣称“sha256 匹配=官方”“包内写着 official=官方”；官方身份只来自官方发布渠道/Registry。

## 许可与版权

- App 代码 MIT；原创题库、知识卡、文档与作者包模板/示例按 CC BY-NC-SA 4.0（以仓库 `LICENSE`/`LICENSE-CONTENT`/`NOTICE.md` 及 `docs/LICENSE.md` 为准）；`validate_bank.py`/`pack_preview.py` 为 MIT；第三方内容按原条款。
- 作者须确保内容来源合法、有授权，并在 `course`/包元数据中如实填写 `author`、`authorUrl`、`license`、`homepage`、`credits`；交付物附 `CREDITS.md`、转换报告（题量/题型/跳过题/待复核）与授权说明。
- **不要上传/打包原始 PDF、扫描件、未授权真题或资料**；只交 JSON/文本/LaTeX 与必要出处说明。必须靠图的题跳过并在报告单列。
- 社区/本地包作者保留其内容权利；维护方可审核、下架或要求补充许可；导入者应遵守原作者许可，不得把他人内容重新标为官方/原创。

## 不要做的事（硬限制）

- 不写 HTML/脚本/图片/SVG/base64/原始 PDF；不写 `<img>`、`data:image`、`<script>`、`<svg>` 等。
- 不放 App 副本、zip、原始 PDF/扫描件进仓库或作者包源目录；zip 由维护方发布时构建。
- 不在包内用 `origin`/`official` 自封官方；不宣称 SHA=官方；不添加签名逻辑。
- 不修改 `tools/`、`courses/`、根 `README`、构建脚本等非作者职责文件（作者只交课程包/题目/文档与报告）。
- 不超 3 MB / 3000 题；不重复使用题号；旧题换新 id 时才考虑 `idAliases`（可选，不要求）。
- 课程目录模式仍须遵守同文件前缀一致、编号连续；不要依赖 App 的宽松下限。

## 增量更新 / 兼容旧作者包

- 题目 JSON 格式、题号、`course.json` 既有字段、`knowledge` 均无破坏性变化；**之前写好的题目无需重写**。
- 旧 `course.json`（无 `updatedAt`/`version`/作者/许可等）仍通过校验；新字段均可选。
- 旧 **formatVersion 1** 包继续可校验/导入；新 App 也支持；旧 App 只认 v1。`formatVersion 2` 需要 V2.4.0+ App。
- 旧 `knowledge.json` 仅内置课程兼容读取；作者包请写 `course.knowledge`；预览器不会把旧文件打包。
- 旧 `pack_preview.py` 生成的包（可能合并多个来源文件、混合 id 前缀、无新元数据）仍可校验/检查；`--strict` 只对真实警告/错误失败（旧包若无 sha 不产生警告）。
- 旧作者包只需替换本目录的脚本/模板/文档；若继续用课程目录方式，可从 `course.meta.template.json` 取新字段示例。
- `course.idAliases` 可选；不需要迁移旧题号就不要写。

## 交付前检查清单

- [ ] 课程 id/name/短名/方向/dirs 与题目 `dir` 一致；`id` 未误用内置课程 id（除非有意覆盖）。
- [ ] 元数据：`updatedAt`（YYYY-MM-DD）、`packVersion`/`course.version`、`author`/`authorUrl`、`license`、`homepage`、`credits`、`changelog`、`minAppVersion`、`packFormatVersion` 已按实际填写；占位文字已替换。
- [ ] `validate_bank.py <包> --strict --stats` 通过；最后编辑后已重算 `sha256`。
- [ ] `pack_preview.py` 展示的题量/知识卡/大小/sha 正常；无旧 `knowledge.json` 警示。
- [ ] 包可导入 V2.7.1 App（本地/未验证），知识卡与证明/材料显示正常。
- [ ] 无 HTML/脚本/图片/SVG/原始 PDF；无 zip；无占位题/占位说明；交付含 `CREDITS.md` 与转换报告。
- [ ] 阅读了“来源/信任边界”与“许可与版权”；没有“SHA=官方”或“包内 official=官方”的表述。

## 版本说明（V2.4.0）

- 本包从 V2.2.0 作者包升级：`validate_bank.py` 支持完整 `qmb-bank` 包、`formatVersion 1/2`、V2 元数据/知识卡校验、`--meta-only`、`--sha256`/`--write-sha`；`pack_preview.py` 支持 V2 元数据/自动 sha/已有包检查、旧包兼容与信任声明；模板/示例/文档同步。
- 题目字段与校验规则保持；旧题目、旧 `course.json`、旧 v1 包兼容；旧 `knowledge.json` 仅内置兼容。
- **sha256 与来源规则按 V2.4.0 最终口径**：SHA 仅完整性、不认证、不签名；来源由渠道/Registry 判定；离线手工导入=本地/未验证。
- 作者包作为 Release 资产由维护方打包发布（V2.7.1 资产名 `qimo-dajiba-author-kit-V2.7.1.zip`）；仓库内只保留脚本/模板/文档源。
