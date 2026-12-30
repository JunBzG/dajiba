# 浏览器端到端、兼容性与截图（V2.4.2）

用真实无头浏览器（Playwright Core + Chromium）验证构建产物：

- `dist/期末大绩霸V2.4.2.html`：全量版（4 门官方）；
- `dist/期末大绩霸V2.4.2-core.html`：核心版（最近更新 3 门官方）；
- `dist/index.html`（核心 + manifest 链接）/ `dist/full.html`（全量 + manifest 链接）：GitHub Pages 入口。

测试使用 `file://` 打开离线单文件；旧版键/旧存档只在测试中按只读/迁移路径准备。V2.2.0 及更早的浏览器用例与 `docs/images/v21` 历史截图保留；当前基线以本文件与 CI/preflight 为准。

## 前提

- Node.js 20+（CI 用 Node 24）、Python 3。
- Linux/WSL 首次执行 `tests/browser/setup-browser.sh` 安装固定无头 Chromium；Windows 可用系统 Edge（`EDGE_PATH`）。
- 构建：`python3 tools/build.py`（双构建 + Pages 资产 + packs/registry/latest）。
- 建议检查：`python3 tools/check_icons.py dist/期末大绩霸V2.4.2.html` 与 `python3 tools/check_packs.py`。

## 运行

```bash
node tests/browser/run.mjs          # 27 用例 / 465 断言：既有刷题/列表/模考/存档/交互/视觉回归
node tests/browser/compat.mjs       # 95 断言：v1/v2/v3、QMB1–QMB4、旧键隔离、旧引导、损坏拒绝、合并/覆盖
node tests/browser/v24.mjs          # 9 用例 / 191 断言：V2.4/V2.4.1/V2.4.2 新功能专项（见下）
node tests/browser/v24-shots.mjs    # 生成 12 张 V2.4.2 截图 → tests/screenshots/v24/ + docs/images/v24/
node tools/smoke2.mjs               # 71 断言：真实浏览器烟测
```

`tests/browser/screenshots.mjs` 是 `v24-shots.mjs` 的别名；`v21-shots.mjs` 仍保留为 V2.2.0 历史截图生成器（需对应旧构建，不建议对 V2.4 系列运行）。`tests/repro/` 历史复现脚本保留，不属于当前基线。

## 当前数量（V2.4.2 最终 preflight）

| 套件 | 用例 / 断言 | 说明 |
|---|---|---|
| `run.mjs` | **27 / 465** | 每用例独立 context，监听 pageerror/console error，失败保存 `FAIL-*.png` |
| `compat.mjs` | **95** | 旧版到 v4 映射、QMB4、旧键隔离、引导、损坏、合并/覆盖、旧主题保留 |
| `v24.mjs` | **9 / 191** | V2.4/V2.4.1/V2.4.2 专项（核心/全量、来源/覆盖/信任、IDB 迁移、幽灵/缺课、完整备份、数据管理、空状态、更新/课程库） |
| `v24-shots.mjs` | 12 张截图 | 首页、课程/幽灵、课程设置、课程库、检查更新、完整备份预览、幽灵引导、数据管理、空状态、方向设置、重置确认、缺课提示 |
| `smoke2.mjs` | **71** | 真实浏览器快速烟测 |
| `verify_html.py` | **220（全量）/ 202（核心）** | 单文件自洽、数据/元数据、来源/存储/备份/课程库、图标口径；V2.4.1 新增 2 项微信回退页品牌/材质对齐 fresh 回归 |
| `check_view.mjs` | **86** | 视图静态检查（class/action/toggle/sprite/data 属性闭环、V2.4 新入口） |
| `check_packs.py` | **26** | 课程包/Registry/latest/dist 一致性与完整 |
| `check_icons.py` | 离线/Pages 均 PASS | favicon 解码、无 line truncated、图标尺寸/总大小、manifest、链接闭合 |
| `preflight.mjs --browser` | **14/14** | validate×2 + build + verify×2 + check_view×2 + check_icons×2 + check_packs + smoke2 + run + compat + v24 |

> 断言数字取自 2026-12-30 V2.4.2 最终本地 preflight；V2.4.2 仅作者包资产更名与 1 处测试抗误报调整（导入滚动基准），不改 App 行为；主测试 27/465；V2.4.1 新增的 `verify_html` 2 项回退页检查保留，其余套件与 V2.4.0 相同（run 27/465、compat 95、v24 9/191、smoke 71、check_view 86、check_packs 26、check_icons PASS、preflight 14/14）。实际以 `tests/artifacts/<time>/report.json`、`compat-report.json` 和 preflight 日志为准。

## V2.4 / V2.4.1 / V2.4.2 专项（`v24.mjs`）覆盖

1. **默认/排序/已有用户**：新用户默认工数、初始顺序 updatedAt 降序；上移 AI 后默认跟随排序、当前课程不强制变；重载保留；已有用户自定义顺序/当前/进度/主题/旧方向屏蔽保留。
2. **core/full 与核心缺课**：full 4 门/2329 题 + Registry（4 官方 + 1 社区示例）；core 3 门/1960 题不含 qmb；课程弹层/课程库显示核心缺课提示；安装官方 qmb 走 Registry fetch → IndexedDB，追加末尾不抢当前，来源 `official-pack`；重载持久化。
3. **来源与信任**：本地示例导入 = local；社区渠道 = community；覆盖内置 = official-pack + `bundled/overridden`，课程设置可“移除覆盖并恢复预装”；包内自称 official/origin 无效，仍按本地渠道；声明 sha 不一致只警告；minAppVersion 高于当前 App（如 9.9.9）拒绝；路径/课程/方向 icon。
4. **旧包迁移**：`qmb_banks_v1` → IndexedDB `qmb_packs_v1`，旧键保留 + `qmb_banks_v1_backup`；重载后仍在；追加末尾、不改当前。
5. **幽灵课程与进度存档**：卸载保留进度/收藏/列表/日志；幽灵计数；灰色行 + 点击引导；恢复预装自动恢复进度；QMB4 无题库正文、含 manifest；导入到缺课环境弹缺课提示，保留幽灵进度，恢复预装后自动恢复。
6. **完整备份（Q17B）**：默认导出含全部已安装课程包 + manifest + 学习数据，data 不重复题库正文；预览列课程包并说明本地/未验证；覆盖恢复课程包、进度、列表与备份时的当前课程；与预装完全一致按预装恢复。
7. **数据管理与重置**：我的 → 数据管理统一入口；课程菜单无重置；单课程重置清作答/错题/收藏/笔记/当前轮/模考/日志，保留所有列表（默认列表仍按方向屏蔽更新）/偏好/课程包/其他课程；幽灵“清除存档进度”清相关列表并消失；清空全部保留课程/包/排序/主题/方向设置；方向设置迁入课程菜单，至少保留 1 个可见方向；旧 `hiddenDirs` 保留。
8. **删空/恢复**：删当前课程切下一门；全部删空显示空状态；恢复预装按默认顺序恢复 4 门、当前=第一门；保留列表。
9. **手动更新/课程库/联网/图标**：启动不 fetch；检查更新页不自动请求，点击才读 `latest.json`；成功显示版本/说明/直链下载；离线失败给 Release 引导；课程库默认内置列表，手动刷新 `registry.json`，离线失败回退内置；下载按钮直链；manifest 仅 Pages 入口、离线单文件只 32 favicon；课程/方向 icon 展示；`site/` 图标 + manifest 合规。

## 主 E2E（`run.mjs`）覆盖摘要

首页结构/概览折叠/移动端、5 模式与每模式独立轮次、只刷未刷/薄弱优先、三槽答题坞、2A/2B 自评、闪记/速览/极速、共享 progress、列表新建/编辑/删除/合并、检索、模考短选/自定义/报告、我的/导出 QMB4/导入合并覆盖、旧存档与隔离、下拉统一、悬浮顶底栏/字号、点击不位移、知识卡筛选/课程色点/混刷下架、左右滑切题、材料框预览、证明题 kind。细节以 `run.mjs` 输出为准。

## 兼容性（`compat.mjs`）覆盖

V1/V2/V3 与 QMB1/QMB2/QMB3 → v4 映射；QMB4 往返；旧键只读/隔离；首启旧版引导；损坏存档拒绝且不写盘；合并/覆盖规则；旧主题/隐藏方向/列表范围保留；v1 课程归属 qmb；旧包/旧存档与当前课程包模型不冲突。完整备份/首页在当前实现另有 `v24.mjs` 覆盖。V2.4.1 的回退页视觉由 `verify_html` 2 项检查与 `docs/images/wechat-preview.png` 覆盖。

## 截图

`node tests/browser/v24-shots.mjs` 输出：

- `tests/screenshots/v24/*.png`（12 张）+ `manifest.json`
- `docs/images/v24/*.png` + `README.md` 清单

截图使用全量 App、真实页面与本机状态（纯 DOM）；检查更新/课程库只在需要展示时用本地 mock 静态 JSON，不联网。V2.2.0 历史截图见 `docs/images/v21/`；V2.0.0 历史见 `docs/images/v2/`。不要覆盖历史目录。

## 注意

- 自动测试仅 Chromium；iOS Safari/微信/国产浏览器、`file://` 下 IndexedDB 行为、移动端大文件导入不保证（见 README 已知限制）。
- 测试中的 `window.fetch` mock 只用于离线验证“点击才联网/失败回退”，不表示 App 会自动联网。
- 新增测试请同步 preflight / README / 文档计数；不要把旧 V2.2.0 数字当当前基线。
