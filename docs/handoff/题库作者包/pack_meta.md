# V2.4.0 课程包元数据、信任与 sha256 速查

本文件是 `README.md` 的补充，记录 `qmb-bank` 课程包在 V2.4.0 的**新增元数据、来源/信任边界、sha256 口径、兼容策略与导入行为**。题目字段、六种题型与校验规则不变；详见 `题库编写接口与能力限制-单文件版.md` 与 `README.md`。所有新增字段均为**可选**，旧包缺省仍可用。

## 1. 顶层字段

| 字段 | 类型 | 必填 | 约定 / 校验 |
| --- | --- | --- | --- |
| `format` | string | ✓ | 固定 `"qmb-bank"` |
| `formatVersion` | integer | ✓ | `1`（旧）或 `2`（V2.4.0 新包，**默认导出用 2**）；其他值报错 |
| `course` | object | ✓ | 课程信息，见 §2 |
| `questions` | array | ✓ | 题目数组（V2.4.0 默认导出时 1–3000 题）；字段与旧包一致 |
| `packVersion` | string | | 包版本，如 `"1.0.0"`；接受 `X.Y`/`X.Y.Z`（可带 `-pre`/`+build`），非法格式报错 |
| `updatedAt` | string | | 内容实质更新日，`YYYY-MM-DD`（有效日期；非此格式报错） |
| `author` | string | | 作者/整理者；建议非空；≤2000 字 |
| `authorUrl` | string | | 作者链接；必须 `http://` 或 `https://` |
| `license` | string | | 许可，如 `"CC BY-NC-SA 4.0"` 或 `"MIT"`；≤2000 字 |
| `homepage` | string | | 课程/来源主页；必须 `http(s)://` |
| `credits` | string | | 来源、致谢、校对与授权说明（建议写清原始资料与授权）；≤2000 字 |
| `changelog` | string 或 object | | 更新摘要；**建议字符串**，也接受对象；≤2000 字（对象按序列化后计） |
| `minAppVersion` | string | | 最低 App 版本，如 `"2.4.0"`；接受 `X.Y`/`X.Y.Z`（可带后缀）；高于当前 V2.4.0 时当前 App 会拒绝 |
| `packFormatVersion` | integer | | 包格式版本；当前约定 `2`；`1`/`2` 可识别（1 给警告），**大于 2 报错**（请升级 App） |
| `sha256` | string | | 64 位十六进制（建议小写）；仅完整性记录，**不是官方认证**；可选 |

补充：

- `formatVersion` 与 `packFormatVersion` 是两件事：前者是 `qmb-bank` 顶层 schema 版本（1/2）；后者是 V2.4.0 新增的包格式/兼容标记（当前 2），供 App 判断兼容性。
- 新 App 应依据 `packFormatVersion`/`minAppVersion` 做兼容判断；**不因 `sha256` 不匹配拒绝**，也不在 App 内钉死某个哈希。
- 未知的额外顶层/课程字段：校验器不报错；App 解析时应容忍并尽量保留（不执行、不解释为代码/资源）。
- 包内 `origin`/`official`/`verified`/`trusted`/`signature` 等自声明字段：**不采信**；校验器给警告，App 不得据此标官方。详见 §3。

## 2. `course` 字段

`course` 既有字段保持不变：`id`、`name`、`short`、`icon`、`color`、`desc`、`order`、`exam`、`dirs`、`knowledge` 等。V2.4.0 新增可选字段：

| 字段 | 类型 | 约定 / 校验 |
| --- | --- | --- |
| `updatedAt` | string | 课程内容实质更新日，`YYYY-MM-DD`（有效日期）；用于排序/默认课/展示 |
| `version` | string | 课程版本，如 `"1.0.0"`；接受 `X.Y`/`X.Y.Z`（可带 `-pre`/`+build`），非法格式报错 |
| `author` | string | 作者/整理者 |
| `authorUrl` | string | 作者链接，`http(s)://` |
| `license` | string | 课程内容许可 |
| `homepage` | string | 课程主页，`http(s)://` |
| `credits` | string | 来源、致谢、校对与授权说明 |
| `idAliases` | object | 旧题号→新题号（如 `{"old-001":"new-001"}`）；**可选，不要求存在**；旧题号不应再出现、目标应存在、不能自指/链式 |

说明：

- 同一课程 id 的 `course.version` 与包级 `packVersion` 可分别表示“课程版本”和“包版本”；一般可保持一致，也可分别维护。
- 长度上限：`author`/`license`/`credits`/`changelog` 每项 ≤2000 字（与 App 校验一致）。
- `course.idAliases`：不迁移旧题号就不要写；`{}` 等价于没有。校验器会检查类型/自指/链式（错误）与目标缺失/旧题号仍存在（警告）。新课程不需要。
- `course.knowledge`：知识卡写在课程内（`{ "<dir>": { "title","subtitle","cards":[{ "title","points":[],"mistakes":[] }] } }`），支持 `$...$`/`$$...$$`、粗体、行内代码；不支持 HTML/图片。旧 `knowledge.json` **仅内置课程兼容读取**；作者包不携带该文件，`pack_preview.py` 只提示、不会打包。
- 旧 `knowledge.json` 兼容回退只在课程目录 `--course` 校验/维护方构建时生效；`course.knowledge` 优先。

## 3. 来源与信任边界

### 3.1 来源由渠道判定

| 场景 | 来源/状态 | 判定 |
| --- | --- | --- |
| 核心/全量 App 预装课程 | 预装（`bundled`） | App bundle |
| 从官方 Registry/官方渠道在线安装 | 官方包（`official-pack`） | 安装渠道/Registry |
| 社区 Registry/合集安装 | 社区（`community`） | 社区 Registry/合集与审核 |
| 离线手工导入（含本地文件、聊天转发、U 盘等） | **本地/未验证**（`local`） | 导入行为；不论包内写了什么 |
| 同 id 覆盖预装/内置 | 覆盖内置（可移除恢复预装） | App 安装记录 |

- **不信任包内自声明**：`origin:"official"`、`official:true`、`verified:true` 等不给任何官方身份；离线手工导入官方同款包也仍是本地/未验证。
- 作者包校验器可识别并警告此类自声明，但最终以 App 安装渠道/Registry 为准。
- 官方身份只来自官方发布渠道/Registry；不要写“SHA 匹配=官方”。

### 3.2 `sha256` 的用途与边界

- 用途：完整性记录、版本/清单展示、去重、缺包提示；可选字段。
- **不是**：官方认证、签名、防篡改、可信来源证明；不承诺防本地修改；不做数字签名。
- 不匹配：校验器**只警告、不拒绝**；App 也不应仅因哈希不匹配拒绝导入（可提示“内容与记录不一致”，由用户决定）。
- 格式：若提供，必须 64 位十六进制（建议小写）；格式错误校验器报错。
- 不在 App 内钉死某个哈希；新版本兼容走 `packFormatVersion`/`minAppVersion`，不是哈希。
- 离线导入即使哈希与官方包一致，也不能据此标“官方”。

## 4. `sha256` 计算口径

对**去掉顶层 `sha256` 字段后**的 JSON 对象：

```python
import hashlib, json
payload = json.load(open('my-bank.json', encoding='utf-8'))
payload.pop('sha256', None)
canonical = json.dumps(
    payload, sort_keys=True, ensure_ascii=False, separators=(',', ':')
).encode('utf-8')
sha256 = hashlib.sha256(canonical).hexdigest()
```

- 是“规范 JSON 的 UTF-8 字节哈希”，不是文件字节、不是 pretty-print 结果；改变缩进/键顺序不影响。
- 只去除**顶层** `sha256`；修改其他任何内容/元数据都要重算。
- 无 `sha256` 时哈希仍按去掉（本来就没有）计算；`sha256` 本身不参与哈希。
- 跨 Python/JS：整数值请写整数（`weight: 1`，不要 `1.0`）；Python 与 JS 对 `1.0` 等整数值浮点数的序列化不同（`1.0` vs `1`），可能导致 App 重算哈希与作者脚本不一致（只警告，不拒绝）。ASCII 键与整数两边一致；普通短小数（如 `2.5`）通常一致，指数/整数值浮点数可能不同；`sample-bank.json` 已用 Python 与 App 的 `packSha256` 实测一致。
- 作者工具：
  - `python3 validate_bank.py my-bank.json --sha256`：只打印当前规范值；
  - `python3 validate_bank.py my-bank.json --write-sha`：写入/刷新顶层 `sha256` 后继续校验；
  - `python3 pack_preview.py my-bank.json --out out.json`：V2 默认自动写入/刷新（`--no-sha` 可关闭/移除）；
  - `python3 pack_preview.py --course <dir> --out <file>`：生成时自动写入。
- 修改内容后旧 `sha256` 会失效：校验器只警告；`--strict` 会因该警告失败，重算即可。

## 5. 兼容与导入行为

| 包 | 旧 App（如 V2.2.0） | V2.4.0+ App |
| --- | --- | --- |
| `formatVersion:1`，无新字段 | 可导入 | 可导入 |
| `formatVersion:1`，带 V2 可选元数据/`sha256` | 旧 App 应忽略未知字段（不要依赖其读取新字段） | 可导入；读取可识别的新字段；`sha256` 仅提示 |
| `formatVersion:2` | 不识别（应拒绝并提示升级 App） | 若 `minAppVersion` 满足且 `packFormatVersion` 支持则导入 |
| `formatVersion:2` 且 `minAppVersion > 当前 App` | — | 拒绝/提示升级 App，不尝试半读 |
| `packFormatVersion > App 支持` | — | 拒绝并提示更新 App；不要静默按旧格式读 |

- **默认导出 = `formatVersion:2`**（作者包/App 导出）；旧 `formatVersion:1` 继续可导入。
- `minAppVersion` 是“最低 App 版本”，不是“推荐版本”；旧 App 低于它时应拒绝并提示。V2 格式建议 `minAppVersion >= "2.4.0"`。
- `packFormatVersion` 当前为 `2`；App 应显式识别支持值，不支持则明确拒绝/提示，不执行包内任何脚本（本来也没有）。
- 同 id 导入：覆盖/更新旧导入或内置课程前提示确认；覆盖内置后可移除恢复预装；学习进度按 `课程id/题号` 保留。
- 离线手工导入：标本地/未验证，不自动联网；不自动安装/下载；缺课进度保留并提示。
- 旧 `formatVersion:1` 包可能由旧 `pack_preview.py` 合并多来源文件生成（混合 id 前缀、无新元数据）；校验器按“包内 id 唯一”处理，不要求跨文件前缀/连续，兼容通过。
- 旧 `knowledge.json`（文件）只在内置课程目录兼容；`qmb-bank` 包不携带它，作者包请用 `course.knowledge`。
- 当前目标 App 为 V2.4.0：`minAppVersion` 高于 `2.4.0` 时当前 App 会拒绝安装（作者校验器给警告）；低于 `2.4.0` 的 `formatVersion:2` 包也会被提示，建议 V2 包写 `"2.4.0"`。
- App 在顶层缺失时也接受 `course` 级回退（`version`/`updatedAt`/`author`/`authorUrl`/`license`/`homepage`/`credits`/`changelog`/`minAppVersion`/`packFormatVersion`）；作者包约定把包级元数据写顶层，`pack_preview.py --course` 会自动把 `course` 中对应值推导到顶层。

## 6. 边界与限制

- 单包 ≤ **3 MB**（`3 × 1024 × 1024` 字节，与 App 导入上限一致）且 ≤ **3000 题**；超限校验报错，`pack_preview` 不写出，App 拒绝。
- 只收 JSON/文本/LaTeX；**禁止** HTML、`<script>`、`<img>`、`<svg>`、`<iframe>`、`data:image`、base64 图片、原始 PDF/扫描页、外链脚本；`<`/`>` 请用 `\lt`/`\gt` 或文字。
- 不执行任何包内脚本；不做图片/SVG/PDF 渲染管线；题图需求请跳过并报告。
- 不改变既有题目规则：六种 `type`、`short.kind`、`points`、`fill` 边界、题干去重等沿用原规则；题号规则见下条（课程目录保持旧规，完整包对齐 App 导入）。
- 完整包模式按 App 导入口径允许 3–4 位题号、1–6 位前缀，只要求包内 id 唯一（兼容旧 `pack_preview` 合并多来源文件的包）；课程目录模式仍按作者约定：1–4 位前缀 + 3 位编号、同文件前缀一致、001..N 连续。

## 7. 校验器与预览器行为摘要

`validate_bank.py`：

- 位置参数传完整包 JSON：校验 `format`/`formatVersion`、包级与课程级元数据、sha 格式/一致性、知识卡、全部题目、蓝图容量、大小/题量。
- `--course <dir>`：课程目录模式（旧用法）；题目按同文件前缀/连续检查；`course.json` 的 `knowledge` 优先，旧 `knowledge.json` 兼容并警告；新元数据同样校验。
- 只传课程元数据 JSON（如 `course.meta.template.json`）：自动按 `--meta-only` 处理并提示；`course.template.json` 是完整包，可正常全量校验。
- `--meta-only`：不校验题目；`--strict`：警告也失败；`--stats`：统计；`--json FILE`：机器可读报告。
- `--sha256`：打印规范值；`--write-sha`：写回包顶层 `sha256` 再校验（仅完整包文件）。
- 错误 vs 警告：`formatVersion` 非 1/2、元数据类型/日期/URL/版本/`sha256` 格式、长度 >2000、`packFormatVersion > 2`、`minAppVersion` 非法、超限、题目规则等为错误；`sha256` 不一致、自声明字段、旧 `knowledge.json`、`packFormatVersion=1`、`minAppVersion` 低于/高于当前 2.4.0 的兼容提示等为警告。

`pack_preview.py`：

- 课程目录 → V2 预览包（默认 `formatVersion:2`、自动 `sha256`、从 `course` 推导包级元数据，可用 `--meta`/`--pack-version`/`--updated-at`/`--min-app-version`/`--changelog`）；`--format-version 1` 输出旧格式；`--no-sha` 省略/移除 sha。
- 已有包 → 只读检查（不带 `--out`）或重新输出（带 `--out`，V2 自动刷新 sha；不自动把 v1 升为 v2）。
- 展示元数据、大小、题量、知识卡、别名条数、sha 状态与来源/信任声明；超过 3 MB / 3000 题不写出。
- 不替代题目校验；请先跑 `validate_bank.py`。

## 8. 最小骨架

```json
{
  "format": "qmb-bank",
  "formatVersion": 2,
  "packVersion": "1.0.0",
  "updatedAt": "2026-12-30",
  "author": "作者名",
  "authorUrl": "https://example.com/author",
  "license": "CC BY-NC-SA 4.0",
  "homepage": "https://example.com/course",
  "credits": "资料来源、整理/校对者与授权说明",
  "changelog": "首次发布：……",
  "minAppVersion": "2.4.0",
  "packFormatVersion": 2,
  "course": {
    "id": "my-course",
    "name": "课程名",
    "short": "短名",
    "icon": "📘",
    "color": "#6d4ce0",
    "desc": "一句话说明",
    "order": 50,
    "updatedAt": "2026-12-30",
    "version": "1.0.0",
    "author": "作者名",
    "authorUrl": "https://example.com/author",
    "license": "CC BY-NC-SA 4.0",
    "homepage": "https://example.com/course",
    "credits": "资料来源、整理/校对者与授权说明",
    "idAliases": {},
    "exam": { "minutes": 120, "revealMode": "immediate", "blueprint": [] },
    "dirs": [ { "k": "d1", "name": "方向一", "short": "方向一" } ],
    "knowledge": {}
  },
  "questions": [],
  "sha256": "<64 位小写十六进制；去掉本字段后按 §4 计算；位置不影响哈希>"
}
```

> 上例为字段位置示意，`questions` 实际至少 1 题（不能为空），`sha256` 需替换为真实值或省略。可直接参考 `course.template.json` 与 `sample-bank.json` 的合法完整结构。

## 9. 交付前核对

- [ ] `formatVersion` 为 2（或明确需要旧格式时为 1）；`minAppVersion`/`packFormatVersion` 与目标 App 对齐。
- [ ] 作者/许可/主页/致谢/更新日期/版本已填；占位文字已替换；`idAliases` 若填写，目标存在且无自指/链式。
- [ ] `sha256` 已按 §4 重算（或省略）；整数字段写整数（避免 `1.0` 导致跨 Python/JS 哈希差异）；`validate_bank.py <包> --strict` 通过。
- [ ] 包内无 `origin`/`official` 自声明；无 HTML/脚本/图片/SVG/原始 PDF；≤3 MB、≤3000 题。
- [ ] 导入 V2.4.0 App 时显示为本地/未验证（除非从官方渠道在线安装）；没有把 SHA 当官方认证。
