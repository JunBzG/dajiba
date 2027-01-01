# 浏览器端到端、兼容性与截图（V2.8.0）

用真实无头浏览器（Playwright Core + Chromium）验证构建产物：

- `dist/期末大绩霸V2.8.0.html`：全量版（4 门官方）；
- `dist/期末大绩霸V2.8.0-core.html`：核心版（最近更新 3 门官方）；
- `dist/index.html`（核心 + manifest 链接）/ `dist/full.html`（全量 + manifest 链接）：GitHub Pages 入口。

测试使用 `file://` 打开离线单文件；旧版键/旧存档只在测试中按只读/迁移路径准备。V2.8.0 起官方习概合并动态多选/动态填空/主观题；测试覆盖官方习概动态结构与考试纯主观模板（并保留 V2.5.x 默认列表迁移/工作区/Hub/下载/集合安装用例）；V2.2.0 及更早的浏览器用例与历史截图保留；当前基线以本文件与 CI/preflight 为准。

## 前提

- Node.js 20+（CI 用 Node 24）、Python 3。
- Linux/WSL 首次执行 `tests/browser/setup-browser.sh` 安装固定无头 Chromium；Windows 可用系统 Edge（`EDGE_PATH`）。
- 构建：`python3 tools/build.py`（双构建 + Pages 资产 + packs/registry/latest）。
- 建议检查：`python3 tools/check_icons.py dist/期末大绩霸V2.8.0.html` 与 `python3 tools/check_packs.py`。

## 运行

```bash
node tests/browser/run.mjs          # 27 用例 / 478 断言：刷题/列表与工作区/检索/标签/模考/存档/交互/视觉回归
node tests/browser/compat.mjs       # 95 断言：v1/v2/v3、QMB1–QMB4、旧键隔离、旧引导、损坏拒绝、合并/覆盖、默认列表迁移
node tests/browser/v24.mjs          # 20 用例 / 346 断言：V2.4/V2.5/V2.6 新功能专项（见下）
node tests/browser/dynamic.mjs      # 57 断言：动态选项池/命题卡闪记/答后自动卡/动态挖空/混合列表/静态回退
node tests/browser/v25-shots.mjs    # 生成 15 张 V2.8.0 截图 → tests/screenshots/v25/ + docs/images/v25/
node tests/browser/v24-shots.mjs    # 仅 V2.4 系列历史截图（12 张）；用于对应旧构建
node tools/smoke2.mjs               # 71 断言：真实浏览器烟测
```

`tests/browser/screenshots.mjs` 现指向 `v25-shots.mjs`；`v24-shots.mjs` 保留为 V2.4 系列历史截图脚本，`v21-shots.mjs` 为 V2.2.0 历史截图脚本（需对应旧构建，不要对 V2.5 构建运行）。`tests/repro/` 历史复现脚本保留，不属于当前基线；`v25-shots.mjs` 为当前截图脚本，`screenshots.mjs` 已指向它。

## 当前数量（V2.8.0）

| 套件 | 用例 / 断言 | 说明 |
|---|---|---|
| `run.mjs` | **27 / 478** | 每用例独立 context，监听 pageerror/console error，失败保存 `FAIL-*.png` |
| `compat.mjs` | **95** | 旧版到 v4 映射、QMB4、旧键隔离、引导、损坏、合并/覆盖、旧主题保留 |
| `v24.mjs` | **19 / 332** | V2.4/V2.5/V2.6 专项（核心/全量、来源/覆盖/信任、IDB 迁移、幽灵/缺课、完整备份、数据管理、空状态、更新/课程库、直接下载、集合安装、默认列表退场、移动端筛选、检索/标签共用、选题卡片、全选反选、行不重叠、滚动/宽度） |
| `v25-shots.mjs` | 15 张截图 | 首页、我的 Hub（桌面/移动）、数据、设置、工具、关于、选题、工作区、添加选择器、题库检索（全量标签）、移动端筛选、批量管理、课程库、检查更新 |
| `v24-shots.mjs` | 12 张截图（历史） | V2.4 系列：首页、课程/幽灵、课程设置、课程库、检查更新、完整备份预览、幽灵引导、数据管理、空状态、方向设置、重置确认、缺课提示 |
| `smoke2.mjs` | **71** | 真实浏览器快速烟测 |
| `verify_html.py` | **220（全量）/ 202（核心）** | 单文件自洽、数据/元数据、来源/存储/备份/课程库、图标口径；V2.4.1 新增 2 项微信回退页品牌/材质对齐 fresh 回归 |
| `check_view.mjs` | **87** | 视图静态检查（class/action/toggle/sprite/data 属性闭环、V2.4 入口、V2.5 工作区/Hub/默认列表退场、V2.6 共用选择器/标签/移动筛选/卡片） |
| `check_packs.py` | **26** | 课程包/Registry/latest/dist 一致性与完整 |
| `dynamic.mjs` | **23** | 动态选项池：5–10 选项、≥1 正确项、逐项 why、完整要点、实例快照、历史/模考独立字段、静态回退 |
| `check_icons.py` | 离线/Pages 均 PASS | favicon 解码、无 line truncated、图标尺寸/总大小、manifest、链接闭合 |
| `preflight.mjs --browser` | **15/15（442.6s）** | validate×2 + build + verify×2 + check_view×2 + check_icons×2 + check_packs + smoke2 + run + compat + v24 + dynamic |

> 断言数字：v24 **20/345**、dynamic **57**、run **27/478**、compat 95、smoke 71、verify 220/202、check_view 87、check_packs 26；V2.8.0 新增 Gitee 主源下载与失败回退；V2.6.1 公式完整性；V2.6.0 移动端筛选/检索标签/卡片；`verify_html` 2 项回退页检查保留。preflight 15/15（441.5s）。实际以 `tests/artifacts/<time>/report.json`、`compat-report.json` 和 preflight 日志为准。

## V2.4 / V2.5 / V2.6 专项（`v24.mjs`）覆盖

1. **默认/排序/已有用户**：新用户默认工数、初始顺序 updatedAt 降序；上移 AI 后默认跟随排序、当前课程不强制变；重载保留；已有用户自定义顺序/当前/进度/主题/旧方向屏蔽保留。
2. **core/full 与核心缺课**：full 4 门/2691 题 + Registry（4 官方 + 1 社区）；core 3 门/2322 题不含 qmb；课程弹层/课程库显示核心缺课提示；安装官方 qmb 走 Registry fetch → IndexedDB，追加末尾不抢当前，来源 `official-pack`；重载持久化。
3. **来源与信任**：本地示例导入 = local；社区渠道 = community；覆盖内置 = official-pack + `bundled/overridden`，课程设置可“移除覆盖并恢复预装”；包内自称 official/origin 无效，仍按本地渠道；声明 sha 不一致只警告；minAppVersion 高于当前 App（如 9.9.9）拒绝；路径/课程/方向 icon。
4. **旧包迁移**：`qmb_banks_v1` → IndexedDB `qmb_packs_v1`，旧键保留 + `qmb_banks_v1_backup`；重载后仍在；追加末尾、不改当前。
5. **幽灵课程与进度存档**：卸载保留进度/收藏/列表/日志；幽灵计数；灰色行 + 点击引导；恢复预装自动恢复进度；QMB4 无题库正文、含 manifest；导入到缺课环境弹缺课提示，保留幽灵进度，恢复预装后自动恢复。
6. **完整备份（Q17B）**：默认导出含全部已安装课程包 + manifest + 学习数据，data 不重复题库正文；预览列课程包并说明本地/未验证；覆盖恢复课程包、进度、列表与备份时的当前课程；与预装完全一致按预装恢复。
7. **数据管理与重置**：我的 Hub → 数据管理子页；课程菜单无重置；单课程重置清作答/错题/收藏/笔记/当前轮/模考/日志，保留所有自建列表/偏好/课程包/其他课程；幽灵“清除存档进度”清相关列表并消失；清空全部保留课程/包/排序/主题/方向设置且列表=0；方向设置只在课程菜单，至少保留 1 个可见方向；旧 `hiddenDirs` 保留。
8. **删空/恢复**：删当前课程切下一门；全部删空显示空状态；恢复预装按默认顺序恢复 4 门、当前=第一门；保留列表。
9. **手动更新/课程库/联网/图标**：启动不 fetch；检查更新页不自动请求，点击才读 `latest.json`；成功显示版本/说明/下载；离线失败给 Release 引导；课程库默认内置列表，手动刷新 `registry.json`，离线失败回退内置；manifest 仅 Pages 入口、离线单文件只 32 favicon；课程/方向 icon 展示；`site/` 图标 + manifest 合规。
10. **直接下载（V2.5）**：带 download 的 HTML/JSON 走 fetch→Blob；成功保存；失败弹「下载未开始」、不跳转原始 JSON、可重试/复制链接；Release zip 仍走直链。
11. **集合安装（V2.5）**：社区合集/官方全部安装不再被内部 `collectionBusy` 拦截；无部分课程安装失败弹窗；外部仍互斥。
12. **默认列表退场（V2.5）**：旧默认列表未改动丢弃、改过转普通列表并保留内容/id/当前 scope；旧 scope 归一动态全部、轮次映射 `dyn:all`；`清空全部` lists=0；新初始 seed 无默认列表。
13. **移动端筛选（V2.6）**：移动默认收起/浮层/固定“查看筛选结果”/清除保持展开；桌面默认展开内联；无上滑手势；列表高度保持。
14. **检索/添加共用选择器 + 全量标签（V2.6）**：检索默认当前课程、共用底部操作/最近搜索；标签常用 18/全部含内部/搜索全部标签（AI 697、数学 330）；标签选中保持展开；关键词命中隐藏标签。
15. **选题卡片（V2.6）**：仅继续/切换+齿轮；编辑/重命名/删除进齿轮菜单；卡片高度 ≤116px；工具条与卡片间距 ≥12px；无“当前”文字徽标；当前圆点+继续刷题。
16. **全选/反选状态同步与关键词触发（V2.6）**：短列表/长列表可见行同步；回车/点击空白/IME 触发。
17. **工作区行不重叠（V2.6）**：短/长列表题干与元信息不溢出行框（桌面+移动）。
18. **工作区滚动/宽度稳定（V2.6）**：无无限滚动/宽度抽搐/移动端横向溢出。

## 主 E2E（`run.mjs`）覆盖摘要

首页结构与概览折叠/移动端、5 模式与每模式独立轮次、只刷未刷/薄弱优先、三槽答题坞、2A/2B 自评、闪记/速览/极速、共享 progress、列表工作区（空列表/添加选择器/虚拟列表/筛选/标签/总览保存/未保存确认/移除）、批量并集/交集/删除、默认列表迁移、我的 Hub/子页、共用检索/全量标签、移动端筛选、卡片齿轮、模考、导出 QMB4/导入合并覆盖、旧存档与隔离、下拉统一、悬浮顶底栏/字号、点击不位移、知识卡筛选/课程色点/混刷下架、左右滑切题、材料框预览、证明题 kind。细节以 `run.mjs` 输出为准。

## 兼容性（`compat.mjs`）覆盖

V1/V2/V3 与 QMB1/QMB2/QMB3 → v4 映射；QMB4 往返；旧键只读/隔离；首启旧版引导；损坏存档拒绝且不写盘；合并/覆盖规则；旧主题/隐藏方向/列表范围/旧默认列表迁移保留；v1 课程归属 qmb；旧包/旧存档与当前课程包模型不冲突。完整备份/首页/工作区/Hub 在当前实现另有 `v24.mjs` 覆盖。V2.4.1 的回退页视觉由 `verify_html` 2 项检查与 `docs/images/wechat-preview.png` 覆盖。

## 截图

`node tests/browser/v25-shots.mjs` 输出：

- `tests/screenshots/v25/*.png`（15 张）+ `manifest.json`
- `docs/images/v25/*.png` + `README.md` 清单

截图使用全量 App、真实页面与本机状态（纯 DOM）；检查更新/课程库只在需要展示时用本地 mock 静态 JSON，不联网。V2.4 系列历史截图在 `docs/images/v24/`（`v24-shots.mjs`）；V2.2.0 在 `docs/images/v21/`；V2.0.0 在 `docs/images/v2/`。不要覆盖历史目录。

## 注意

- 自动测试仅 Chromium；iOS Safari/微信/国产浏览器、`file://` 下 IndexedDB 行为、移动端大文件导入不保证（见 README 已知限制）。
- 测试中的 `window.fetch` mock 只用于离线验证“点击才联网/失败回退”，不表示 App 会自动联网。
- 新增测试请同步 preflight / README / 文档计数；不要把旧 V2.2.0 数字当当前基线。
