# 期末大绩霸

> 一个**单文件、完全离线**的多课程刷题工具：把题库、解析、公式渲染、模考与学习记录装进一个 HTML 里，双击就能用；V2.4 系列起可以在 App 内从课程库安装官方/社区课程包并把全部已安装课程打包进「完整备份」，V2.5.0 起默认列表退场、编辑/新建统一为列表工作区、我的改为 Hub + 子页；V2.7.1 起题库检索与添加题目共用全屏“题目选择器”，支持全量标签检索与移动端筛选浮层；V2.8.0 起官方习概合并动态多选、动态填空与主观题，社区 `xigai-obj` 转正并入。

[![CI](https://github.com/JunBzG/dajiba/actions/workflows/ci.yml/badge.svg)](https://github.com/JunBzG/dajiba/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/JunBzG/dajiba?include_prereleases&label=release)](https://github.com/JunBzG/dajiba/releases)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Content: CC BY-NC-SA 4.0](https://img.shields.io/badge/content-CC%20BY--NC--SA%204.0-lightgrey.svg)](LICENSE-CONTENT)

- **在线版（GitHub Pages）**：<https://junbzg.github.io/dajiba/> —— 首页 `/` 是**核心版**（预装最近更新的 3 门官方课程）；`/full.html` 是**全量版**（4 门官方课程）；`/qimo-dajibaV2.8.0.html`、`/qimo-dajibaV2.8.0-core.html` 可直链下载；`/latest.json`（更新清单）、`/registry.json`（课程 Registry）、`/packs/official/*.qmb-bank.json` 与 `/packs/community/*.qmb-bank.json`（当前 `demo-course`）随 Pages 提供。
- **离线下载（GitHub Release）**：<https://github.com/JunBzG/dajiba/releases/tag/v2.8.0> —— 资产含 `qimo-dajibaV2.8.0.html`（全量）、`qimo-dajibaV2.8.0-core.html`（核心）、`qimo-dajiba-author-kit-V2.8.0.zip`（作者包，全课程通用）。
- **本仓库**：源码 + 题库源文件 + 测试 + 文档 + 课程包/Registry 源的单仓库（V1.3.0 起）。
- **Gitee 镜像 / 发行版**：<https://gitee.com/junbzg/qmdjb> —— **已上线**；当前已镜像 `main` + tags（含 v2.8.0）与 Gitee 发行版 `v2.8.0`（10 个附件：全量/核心/作者包/latest/registry + 5 个课程包）（v2.5.3/v2.4.2 保留历史，均可作国内下载备选）；V2.8.0 已同步并验证。**Gitee Pages 已下线**，Gitee 只做 Git 镜像 + 发行版附件；腾讯云/EdgeOne 国内网页入口**本轮暂缓**，在线版仍以 GitHub Pages 为准。清单见 [docs/Gitee与国内入口同步清单.md](docs/Gitee与国内入口同步清单.md)，同步脚本为 `tools/gitee_sync.sh`。

> **许可先说清楚**：代码是 MIT 开源；题库与文档内容按 CC BY-NC-SA 4.0 提供；其中来自睿科资料库、lamaper、居白多等第三方的内容**不在本项目再许可范围内**，请先读 [NOTICE.md](NOTICE.md)。本项目不是“全部内容均为 OSI 开源许可”的仓库。**完整备份文件含全部已安装课程包（可能含第三方/作者内容），仅用于个人迁移/备份，请勿公开分享。**

![V2.7.1 首页（桌面 · 工数为默认课程，带进度与自建列表）](docs/images/v25/v25-home-desktop.png)

<p align="center">
  <img src="docs/images/v25/v25-me-hub.png" width="600" alt="V2.7.1 我的 Hub：8 项概览统计、数据与备份快捷、课程/工具/设置/关于入口">
</p>

> **V2.8.0（2027-01-02）**：**社区习概客观题转正**——官方预置课程 `xigai` 合并为“动态多选 + 动态填空 + 主观题”：217 道动态多选（含 16 道单点源题转为 1 个正确项的多选）、165 道动态填空（每个 165 源主观题锚点一道）、165 道主观题（共 547 题）；**原纯主观模考模板不变**；静态单选/多选/判断/静态变式退场；社区包 `xigai-obj` 下架（已安装旧包与旧进度保留，不迁移）。官方构建保留课程级命题卡。详见 [V2.8.0 发布说明](docs/releases/V2.8.0.md) 与 [CHANGELOG](CHANGELOG.md) 顶部。
>
> **V2.7.1（2027-01-01）**：**题库检索与添加统一**——共用全屏“题目选择器”、筛选面板、列表行与底部栏；检索保留最近搜索/查看/用所选新建列表/加入当前列表，添加保留确定添加；取消旧 40 题分页；检索默认当前课程全部题目（可切全部）。**全量标签检索**——不再 top 28，新增标签字段：全量索引/搜索全部标签（AI 697、数学 330）、常用 18 个、全部标签（含内部并标注“内部”）、已选 chips、多选与全局 AND/OR；关键词覆盖全部标签/topic/题干/选项/解析/题号；标签切换保持滚动、标签搜索不整页重绘。**移动端筛选**——默认收起；桌面默认展开；收起态「筛选题目」醒目入口；移动端展开为独立浮层、列表保留原高度、面板独立滚动、固定底部「查看筛选结果（N 题）」、无上滑手势、清除筛选保持展开；保存总览仍收起。**选题卡片**缩小（约 98px），只留主按钮（继续刷题/切换）+ 齿轮，编辑/重命名/删除进齿轮菜单，无独立编辑/铅笔/“当前”徽标，当前用圆点+主按钮文案；批量管理保留。保留 V2.5.1/2/3 修复；数据/存档/默认列表迁移不变。详见 [V2.7.1 发布说明](docs/releases/V2.7.1.md) 与 [CHANGELOG](CHANGELOG.md) 顶部。
>
> **V2.5.3（2026-12-31，历史）**：删除重复的“并入”（来源选用户列表即可并入）；“新增”改“添加”，添加页筛选默认展开、默认当前课程；修复**全选/反选后勾选状态不同步**；修复**关键词回车/点击空白/IME 不触发**。详见 [V2.5.3 发布说明](docs/releases/V2.5.3.md)。
>
> **V2.5.2（2026-12-31，历史）**：修复工作区**题干/元信息文字重叠**（短列表 ≤100 题自适应行高、公式完整；长列表虚拟行内约束，元信息不再越界），并含 V2.5.1 的**无限滚动/宽度抽搐/移动端横向溢出**修复（`width:100%`、`overflow-anchor:none`、横向裁剪、滚动条槽稳定）；新增双视口行不重叠/滚动/宽度回归测试。其余功能、数据、存档与 V2.5.0 相同；详见 [V2.5.3 发布说明](docs/releases/V2.5.3.md)。
>
> **V2.5.1（2026-12-31，历史）**：修复列表工作区无限滚动/回弹、宽度与筛选菜单抽搐、移动端横向溢出；详见 [V2.5.1 发布说明](docs/releases/V2.5.1.md)。
>
> **V2.5.0（2026-12-31，历史）**：**默认列表退场**——默认练习 = 动态“全部题目”，未改动的旧默认列表自动丢弃、改过的转普通列表（保留内容/id/当前范围），旧备份/QMB4 同样迁移；**选题页重构**（只列自建列表、卡片紧凑、铅笔改名、`管理列表` 并集/交集/删除，原列表保留）；**统一列表工作区**（编辑/新建全屏、可折叠筛选、连续虚拟列表无分页、显式保存、保存前清筛选总览、未保存确认、新增选择器）；**我的 Hub + 子页**（概览 8 统计、数据与备份卡、课程管理/记录与工具/设置/帮助与关于；方向设置只在课程菜单；许可折叠进关于）；文案精简；修复**集合安装自锁**与**直接下载**（fetch→Blob，90 秒超时，失败弹窗可重试/复制，不打开原始 JSON；修正全量 App 链接/文件名重复 V）。数据格式不变（`STORE_VER=4` / QMB4 / 课程包 `formatVersion 2` / `minAppVersion 2.4.0`）。详见 [V2.5.0 发布说明](docs/releases/V2.5.0.md) 与 [CHANGELOG](CHANGELOG.md)。
>
> **V2.4.2（2026-12-30，历史）**：作者包 Release 资产更名——V2.2 的 `math-analysis-author-kit-*` 只服务工数，是历史遗留；V2.4 作者包已全课程通用，V2.4.2 起统一 **`qimo-dajiba-author-kit-V2.4.2.zip`**（与 App 资产同前缀；`latest.json`/App 检查更新/构建/发布/Gitee 清单同步）。v2.4.1 旧名已就地更正为 `qimo-dajiba-author-kit-V2.4.1.zip`；v2.4.0 历史旧名保留。App 功能/格式/存档/数据与 V2.4.1 相同。详见 [V2.4.2 发布说明](docs/releases/V2.4.2.md) 与 [CHANGELOG](CHANGELOG.md) 顶部。
>
> **V2.4.1（2026-12-30，历史）**：只修“微信文件预览回退页”视觉——材质、品牌标志、文案层级对齐默认**清爽蓝白（fresh）**主题与深色模式；`docs/images/wechat-preview.png` 同步换为新版 fresh 浅色回退页。其余功能、数据、存档、课程包、完整备份、作者包格式与 V2.4.0 完全一致。详见 [V2.4.1 发布说明](docs/releases/V2.4.1.md)。
>
> **V2.4.0（2026-12-30，历史）**：课程模型去中心化——预装/官方包/社区/本地地位等同，可安装、卸载、排序、恢复，允许删空；**核心版**（工数/AI/习概，1960 题）与**全量版**（4 门官方，2329 题）双构建；**课程库/更多课程**、手动**检查更新**（`latest.json`）、**IndexedDB** 课程包与旧 `qmb_banks_v1` 迁移、官方全量/社区集合安装；默认导出改为**完整备份**（学习数据 + manifest + 全部已安装课程包），「仅导出进度」为次选项；**幽灵课程**、**单课程重置**（统一在「我的 → 数据管理」）、方向设置迁入课程菜单；修复 V2.2.0 图标截断并补齐 Pages 图标/manifest（**不做 SW/PWA**）；作者包 `formatVersion 2`。详见 [V2.4.0 发布说明](docs/releases/V2.4.0.md)。
>
> **更早历史**：V2.2.0（工科数学分析 545 题 + 15 张知识卡、知识卡公式）、V2.1.x（首页/进度重构、固定自评坞、悬浮栏、知识卡筛选、左右滑切题、材料框、证明 kind）、V2.0.0（四入口与列表 × 模式）均已归档；发布说明见 [docs/releases/](docs/releases/)。

V2.7.1 的 15 张真实构建截图（1280×900；`v25-me-mobile` 为 390×844；全量版）见 **[docs/images/v25/README.md](docs/images/v25/README.md)**：

| 截图 | 画面 | 截图 | 画面 |
|---|---|---|---|
| [v25-home-desktop.png](docs/images/v25/v25-home-desktop.png) | 首页（工数为默认，带进度与自建列表） | [v25-about.png](docs/images/v25/v25-about.png) | 帮助与关于（许可/致谢折叠） |
| [v25-me-hub.png](docs/images/v25/v25-me-hub.png) | 我的 Hub（8 统计 + 数据/备份 + 更多） | [v25-lists.png](docs/images/v25/v25-lists.png) | 选题页（仅自建列表；卡片仅主按钮+齿轮） |
| [v25-me-mobile.png](docs/images/v25/v25-me-mobile.png) | 我的 Hub（移动 390px） | [v25-workspace.png](docs/images/v25/v25-workspace.png) | 统一列表工作区（虚拟列表 + 筛选 + 保存） |
| [v25-data.png](docs/images/v25/v25-data.png) | 数据管理子页（重置/清空/兼容说明） | [v25-picker.png](docs/images/v25/v25-picker.png) | 添加题目选择器（筛选 + 标签 + 全选/反选） |
| [v25-settings.png](docs/images/v25/v25-settings.png) | 设置子页（主题/深浅/学习偏好） | [v25-batch.png](docs/images/v25/v25-batch.png) | 批量管理（并集/交集/删除） |
| [v25-tools.png](docs/images/v25/v25-tools.png) | 记录与工具子页 | [v25-library.png](docs/images/v25/v25-library.png) | 更多课程（精简文案） |
| [v25-updates.png](docs/images/v25/v25-updates.png) | 检查更新（手动读取 latest） | [v25-search.png](docs/images/v25/v25-search.png) | 题库检索（共用选择器 + 全量标签） |
| [v25-mobile-filter.png](docs/images/v25/v25-mobile-filter.png) | 移动端题库检索筛选浮层（V2.7.1 起检索默认展开；固定“查看筛选结果”） | — | — |

历史截图保留在 [docs/images/v24/](docs/images/v24/README.md)（V2.4 系列，12 张）、[docs/images/v21/](docs/images/v21/README.md)（V2.2.0，26 张）与 [docs/images/v2/](docs/images/v2/README.md)（V2.0.0，30 张），仅作历史对照。

> **微信“文件预览”回退页**：V2.4.1 起已把材质、品牌标志与文案对齐默认清爽蓝白（fresh），并处理深色模式（深色已人工验证；V2.7.1 沿用）；V2.4.1 起的新版回退页示意见 ![微信文件预览回退页（1280×900，fresh）](docs/images/wechat-preview.png)。微信内仍不执行本地脚本，按回退页提示用系统浏览器打开或访问网页版。

## 这是什么

- **完全离线**：单个 HTML 文件，无网络请求、无账号、无后端、无统计上报；数据只在本机浏览器。联网只发生在你主动点击「刷新官方课程列表 / 检查更新 / 安装课程包 / 下载」时。
- **多课程**：4 门官方课程共 **2691 题**——工科数学分析（上）545 题 + 15 张知识卡、人工智能与计算科学 A（1230 题）、习近平新时代中国特色社会主义思想概论（547 题：217 动态多选 + 165 动态填空 + 165 主观）、启明杯 · 科技百科（369 题）。默认课程 = 当前排序第一；新用户初始按内容更新日 `updatedAt` 降序（工数 2026-12-30 → AI 2026-12-29 → 习概 2026-12-29 → 启明杯 2026-12-16），同日用 `order` 兜底；`order` 仅作兜底/展示。
- **核心版 vs 全量版**：两者只是**预装组合**，不是身份。核心版预装最近更新的 3 门官方课程（工数 + AI + 习概，**2322 题**）；全量版预装全部 4 门官方课程（**2691 题**）。Pages 首页 `/` 为核心版、`/full.html` 为全量版；Release 同时提供两份；核心版缺的启明杯可在课程库一键安装或下载全量 App。
- **课程模型（V2.4.0 引入，V2.7.1 沿用）**：预装（`bundled`）、官方包（`official-pack`）、社区（`community`）、本地（`local`）**地位等同**——都可安装/卸载/排序/恢复、都可导出；允许把课程删空，删空后显示空状态（恢复预装 / 课程库 / 导入 / 下载全量）。卸载只移除课程包，**保留**进度、错题、收藏、笔记、列表、模考与日志；重新安装同 id 后按 `课程id/题号` 自动恢复。默认 = 排序第一；新安装课程追加末尾、不抢当前；删除当前课程自动切到下一门；已有用户升级保留当前课程、顺序、进度、列表与偏好。
- **来源与信任**：来源按**安装渠道**判定——App bundle（预装）、官方 Registry 在线安装（官方包）、社区集合（社区）、离线手工导入/本地文件/完整备份恢复（本地/未验证）；与预装完全一致的包按预装恢复。**不信任包内 `origin`/`official` 自声明**；SHA-256 只做完整性/清单/去重/缺包提示，**不做签名、不钉死哈希、不用于官方认证**；不做防篡改承诺。`minAppVersion` 不满足、`packFormatVersion > 2` 会被拒绝；`formatVersion 1/2` 兼容。
- **存储**：用户课程包（官方/社区/本地/覆盖包）存入 **IndexedDB `qmb_packs_v1`**；旧 `qmb_banks_v1` 首次启动迁移并保留旧键 + 备份键 `qmb_banks_v1_backup`；IndexedDB 不可用/写入失败时回退 localStorage 并提示；预装课程来自 bundle，不占用户包存储。学习数据仍在 `qmb_v21_*` 存档键（V2.1.0 起）；V2.1/V2.2 的 v4 数据、v1/v2/v3 旧存档与 QMB1–QMB4 继续兼容。
- **完整备份（默认导出）**：`我的 → 导出完整备份` 一键下载学习数据 + manifest + **所有已安装课程包**（含预装/官方/社区/本地，含知识卡）；文件含第三方/作者内容，**仅个人迁移/备份，请勿公开分享**。「仅导出进度」是次选项（学习数据 + manifest，不含题库正文）；QMB4 存档码仍只含学习数据 + 清单。恢复完整备份可同时恢复课程包 + 进度 +（覆盖模式下）备份时的当前课程；同 id 冲突在预览中确认；包按本地/未验证恢复，与预装一致的按预装恢复；未知本地包不伪造来源。
- **默认列表退场（V2.5.0 起，V2.7.1 沿用）**：题目列表数据模型中**不再有默认列表**；每门课默认练习直接是首页动态范围 `全部题目`。未改动的旧默认列表自动丢弃；改过名/加过题/重置过题目的默认列表转普通自建列表（保留内容/id/当前范围）；旧备份/QMB4 同样迁移。选题页只列自建列表；清空全部进度后 `lists=0`（不再重建默认列表）。当前范围若指向被丢弃的默认列表则归一到动态 `全部`；旧轮次映射 `dyn:all`。
- **选题页与列表工作区（V2.7.1）**：选题页只有大标题与「新建列表」，卡片约 98px 高，只保留主按钮（当前=继续刷题/非当前=切换）+ 齿轮；编辑题目/重命名/删除/切换在齿轮菜单，无独立编辑按钮/铅笔/“当前”文字徽标（当前用圆点+主按钮文案）；`管理列表` 支持 **合并（并集）** / **取共同题（交集）** / 删除，原列表保留并生成 `合并列表 · 日期` / `共同题列表 · 日期`。编辑/新建统一为**全屏列表工作区**：筛选（关键词/来源包含于/课程/方向/题型/状态/标签/排序；满足全部/任一）、连续列表（≤100 题自适应行高，>100 题虚拟滚动，无分页）、底部全选/反选/添加/移除所选；`添加` 打开共用题目选择器（默认当前课程、桌面默认展开筛选、移动默认收起；全选/反选/确定添加）；来源选用户列表即可并入当前草稿（重复跳过、原列表不动；V2.5.3 起只有「添加」，无独立「并入」）；新建从空列表开始、空列表不可保存；有筛选/排序时首次保存先清筛选并展示全量总览，再点「确认保存」；编辑也显式保存；返回/取消有未保存确认；全选/反选同步可见行勾选状态；关键词支持回车/点击空白/IME 结束触发。
- **题库检索与全量标签（V2.7.1）**：顶栏/桌面侧栏「题库检索」与工作区「添加」共用全屏选择器（同一筛选面板/列表行/底部栏）；检索保留最近搜索（最多 8 条）、查看、`用所选新建列表`、`加入当前列表`，添加保留 `确定添加`；检索默认当前课程全部题目（可切全部课程），不再有 40 题/页分页。标签字段提供全量索引：常用 18 个（排除内部元数据）、全部标签（含内部并标注「内部」）、按标签名搜索全部标签（AI 697 / 数学 330）；已选 chips、多选、全局 AND/OR；关键词子串匹配覆盖全部标签、`topic`、题干、选项、解析、题号与方向名（**不是语义搜索**）。标签切换保持面板滚动；标签搜索只刷新标签区、不整页重绘；内部标签默认不占常用位但可搜索可选。
- **移动端筛选（V2.7.1）**：**题库检索默认展开**（全屏浮层，点“查看筛选结果”收起）；**添加/编辑移动端添加/编辑默认收起、题库检索默认展开**；桌面端均默认展开；收起态为品牌描边/淡底的「筛选题目」入口（50px、粗体、带条件摘要）；移动端展开为独立浮层（顶栏下、底部操作栏上），**不挤压列表高度**，面板独立滚动，底部固定「查看筛选结果（N 题）」；**无上滑手势**；清除筛选保持展开；编辑保存前总览仍收起；桌面为内联面板，不显示移动端固定按钮。
- **我的 Hub + 子页（V2.5.0 起，V2.7.1 沿用）**：`我的` 首页是 Hub——8 项概览统计 + 数据与备份卡（导出完整备份/仅导出进度/导入存档 + 数据管理入口）+ 更多卡（课程管理、记录与工具、设置、帮助与关于）；子页为 `数据管理`、`设置`、`记录与工具`、`帮助与关于`。方向设置只在课程菜单/课程设置；许可/致谢/作者折叠在关于页；Welcome 精简。
- **课程库 / 更多课程 / 检查更新**：课程切换弹层与「我的 → 课程管理」进入课程库；课程库展示官方包（4 门）、社区集合（当前仅含示例 `demo-course`）、下载全量 App、App 内安装全部官方课程包/社区集合、本地导入；卡片展示大小/来源/许可，社区集合安装前再次确认；安装失败回退直接下载或本地导入。手动「检查更新」读取静态 `latest.json`，只展示版本与下载直链；**不自动检查、不自动下载、不自动安装**，单文件 App 不能自更新。
- **下载修复（V2.5.0 起，V2.7.1 沿用）**：直接下载 HTML/JSON 改为 **fetch → Blob → 保存**（90 秒超时），避免跨源/移动端浏览器忽略 `download` 属性后打开原始 JSON；失败弹「下载未开始」弹窗，可重试/复制链接，不自动打开原文件；Release zip 仍走原生直链。修正合集卡/课程库下载链接与文件名重复 `V`（`qimo-dajibaVV...` → `qimo-dajibaV2.7.1.html`）；集合安装内部不再被 `collectionBusy` 自锁（社区合集/官方全部可正常安装）。
- **数据管理与重置（8A）**：所有进度重置统一在「我的 → 数据管理」——单课程重置/清除、清空全部进度、完整备份/仅进度/导入。已安装课程的单课程重置只清该课程作答/错题/收藏/笔记/当前轮/模考/日志，**保留课程包、全部列表（题目与顺序不变）、偏好、排序、当前课程与其他课程**；未安装的幽灵课程「清除存档进度」会同时清掉相关列表并让灰色项消失。清空全部清学习数据与列表，保留已安装课程、课程包、排序、主题与方向设置。课程菜单（设置）只做课程操作：切换/排序/导出包/卸载/恢复/方向设置，**不放重置**。
- **方向设置**：从「我的 → 学习偏好」迁入**课程菜单/课程设置**（仍沿用旧 `hiddenDirs` 状态）；至少保留一个可见方向；影响可练池/动态 `全部`/未刷/模考；手动建列表/工作区仍可显式选择被屏蔽方向的题；设置页不再放方向开关。
- **幽灵课程**：存档里有进度/相关自建列表但课程包已卸载时，在课程列表灰色显示；点击给出恢复预装 / 从官方或社区渠道安装 / 下载课程包 / 导入本地包 / 去数据管理引导；安装后自动按题号恢复；**不自动联网/安装**。核心版启动时若存在仅存档进度的课程（如未预装的启明杯），会提示可在「更多课程」安装/恢复或下载全量，不自动安装。
- **课程/方向 icon**：课程徽标优先用 `course.icon`（∫ / 🤖 / 📕 / 🏛️，最多 4 字符）否则首字；方向 icon 在知识卡方向芯片/章节、列表构建器/工作区方向筛选、方向设置/已屏蔽提示显示；旧 SVG UI sprite 保留。
- **图标与 manifest**：单文件内只保留 32×32 favicon（约 2.6 KB PNG）；192/512/maskable/apple-touch/favicon.ico 作为 Pages 静态文件 + `site.webmanifest`（`display: standalone`）。**不做 Service Worker / 完整 PWA**；「添加到主屏幕/桌面快捷方式」以浏览器能力为准，不承诺与原生 App 相同体验。V2.2.0 的图标截断问题在 V2.4.0 修复（未热修 V2.2.0）。
- **作者包 V2.8.0（全课程通用）**：`formatVersion 2`（V2.4.0 引入，旧 v1 继续可导入）；可选新元数据 `packVersion/updatedAt/author/authorUrl/license/homepage/credits/changelog/minAppVersion/packFormatVersion/sha256`；`course` 可含 `updatedAt/version/.../idAliases`；校验器/预览器/模板/示例/README 源码在 [docs/handoff/题库作者包/](docs/handoff/题库作者包/README.md)；完整 zip 是 Release 资产 [qimo-dajiba-author-kit-V2.8.0.zip](https://github.com/JunBzG/dajiba/releases/download/v2.8.0/qimo-dajiba-author-kit-V2.8.0.zip)、不入库；格式/元数据口径不变（`formatVersion 2`、`minAppVersion 2.4.0` 保留）。命名：V2.2 的 `math-analysis-author-kit-*` 只适用当时；V2.4.1 旧名已更正；V2.4.2 起统一 `qimo-dajiba-author-kit-*`。单包 ≤3 MB / ≤3000 题；只收 JSON/文本/LaTeX，禁 HTML/脚本/图片/SVG/PDF。
- **官方习概合并（V2.8.0）**：社区 `xigai-obj` 转正并入官方预置 `xigai`；217 动态多选 + 165 动态填空 + 165 主观题（547）；原纯主观模考模板不变；静态单选/多选/判断/静态变式退场；社区包 `xigai-obj` 下架，已安装旧包保留。
- **社区**：同一仓库不同目录——`packs/official/`（由 `courses/` 生成，带 SHA-256）与 `packs/community/`（当前含示例 `demo-course`：原创 7 题 + 知识卡，作者 JunBzG；均 CC BY-NC-SA 4.0，**未验证**，不进预装/核心/默认）；`packs/registry.json` 由构建生成（4 官方 + 1 社区，集合 `all-official` / `community`）。社区“全量”= 社区集合安装进同一 App，**不做社区 App**；举报/下架走 Issues；作者必须明确许可。
- **为备考保留的细节**：章节知识卡 / 易错提醒、例题集中练、错题连对 3 次移出、填空类型与算术符号条、人工认可、答题日志、笔记、全屏专注、KaTeX、方向屏蔽、选项乱序（内容/字母/解析区间重映射）、材料框、左右滑切题、证明题 `short+kind:"proof"`。
- **进度模型（V2.1.0 起）**：`progress[key] = { done, mastery, right, wrong, attempts, wrongBook, streak, due, lastAt, lastResult, sec }`，跨列表/跨模式共享；`mastery = clamp(净答对×5, 0, 100)`；闪记只写 done/mastery/due/历史，不进正确率/错题本/连对；速览只读不写；错→次日、对→清除、闪记→1/3/7 天。
- **四个一级入口**：**刷题 / 选题 / 模考 / 我的**，默认进入刷题；课程切换在顶栏/侧栏课程胶囊与「我的 → 课程管理」。首页（原刷题页）：课程概览（默认折叠、仅手动展开/收起）、动态范围 `全部 / 错题 / 收藏 / 薄弱 / 未刷`、最近自建列表、大卡片（模式下拉、范围信息、知识卡/例题入口、编辑入口）、本轮设置；开始/继续学习为底部悬浮胶囊。V2.7.1 保留 V2.1–V2.5 的刷题、模考与自评细节。

## 四个入口怎么用

| 入口 | 做什么 |
|---|---|
| **刷题（首页）** | 课程概览（默认折叠，手动切换）→ 动态范围（全部/错题/收藏/薄弱/未刷，实时数量；默认练习=全部）→ 最近自建列表 → 大卡片（模式下拉、列表信息、本轮 a/N、知识卡/例题入口、编辑入口）→ 本轮设置；底部悬浮开始/继续学习胶囊（桌面居中/手机靠右）。课程胶囊可打开课程与课程库弹层。 |
| **选题** | 纯列表库（仅自建列表）：新建列表（进入列表工作区）、卡片仅主按钮（继续刷题/切换）+ 齿轮（编辑/重命名/删除/切换）、`管理列表` 批量并集/交集/删除；筛选（全部/本课程/多学科）与排序（最近使用/最近创建/题量/名称）；空列表提示新建；点主按钮回首页选中。 |
| **模考** | 按课程卷型或自定义卷型开考；保存/加载模板；续考与待自评；查看成绩报告；方向屏蔽对模考抽题生效。 |
| **我的** | Hub：概览 8 统计；数据与备份（导出完整备份/仅导出进度/导入存档/数据管理）；更多（课程管理/记录与工具/设置/帮助与关于）。子页：数据管理（按课程重置/清除、清空全部、存档状态与兼容说明）、设置（三套主题、深浅、学习偏好）、记录与工具（日志/知识卡/检查更新/格式说明）、帮助与关于（使用帮助/反馈/许可与致谢）。 |

> 课程列表/切换弹层：课程行可切换，右侧「⋯」打开**课程设置**（切换、导出课程包、方向设置、上移/下移、卸载、恢复预装/移除覆盖）；底部「更多课程」进入课程库。**重置学习数据不在课程菜单**，统一去「我的 → 数据管理」；卸载课程不会删除进度、列表与日志。

## 快速开始

### 用现成文件（推荐给使用者）

1. 打开在线版 <https://junbzg.github.io/dajiba/>（核心版）或 <https://junbzg.github.io/dajiba/full.html>（全量版）；也可从 [Releases](https://github.com/JunBzG/dajiba/releases/tag/v2.8.0) 下载 `qimo-dajibaV2.7.1.html`（全量）或 `qimo-dajibaV2.7.1-core.html`（核心）；国内可用 Gitee 镜像/发行版（当前 v2.7.1）。
2. 用系统浏览器打开；手机可“添加到主屏幕/桌面快捷方式”（以浏览器能力为准，不做 PWA/SW，不承诺原生体验）。
3. 微信“文件预览”不执行本地 HTML 脚本；请用系统浏览器打开。V2.4.1 起回退页已对齐默认清爽蓝白（fresh）与深色模式（V2.7.1 沿用），见 [微信打开提示](docs/images/wechat-preview.png) 与 [使用说明](docs/使用与原理说明.md)。
4. 升级 App 前请先「导出完整备份」：单文件换文件后 `file://` 可能不共享浏览器存储；同源 Pages 通常保留。课程包可在「更多课程」单独安装/更新，不需要换 App。

### 从源码构建

环境：Python 3.10+（仅用标准库）；运行 App 不需要 Node。仓库根目录执行：

```bash
python3 tools/build.py
# -> dist/期末大绩霸V2.8.0.html      全量版（4 门官方，2691 题）
# -> dist/期末大绩霸V2.8.0-core.html 核心版（最近 3 门官方，2322 题）
# 同时生成 qimo-dajibaV2.8.0*.html、Pages 入口 index.html/full.html、图标/manifest、
# packs/、registry.json、latest.json
```

打开 `dist/期末大绩霸V2.8.0.html` 即可（当前构建约 6.4 MB / 核心约 5.9 MB；精确字节以最终构建/Release 实测为准）。`dist/` 与 `packs/` 由构建生成（`packs/` 与 `latest.json` 当前已入库；`dist/` 不入库）；Release 附件由 CI 生成。只想要单文件时，记住 `full` 与 `core` 是同一份源码的两个预装组合；`/full.html` 不是另一套代码。

## 仓库结构

```text
.
├── tools/                 # 构建、校验、烟测与前端源码
│   ├── app/               # 前端源码（build.py 按显式顺序拼接）：
│   │                      #   10-model / 20-store / 22-packs / 30-select / 35-utils / 40-shell /
│   │                      #   50-practice / 55-run / 60-lists / 65-builder / 66-workspace / 68-search /
│   │                      #   70-exam / 80-me / 85-catalog / 90-events + theme.css + workspace.css
│   ├── template.html      # 页面骨架（侧边栏/底栏、顶栏、运行栏、SVG sprite、占位符）
│   ├── build.py           # 拼接模块、内联 CSS/数据/KaTeX，生成 full/core + Pages 资产 + packs/latest
│   ├── check_icons.py     # 图标/manifest/单文件 favicon 检查（防截断/闭合/字节预算）
│   ├── check_packs.py     # 课程包 / Registry / latest 一致性检查（28 项）
│   ├── gitee_sync.sh      # Gitee 镜像推送 + 发行版附件同步脚本（见 Gitee 清单）
│   └── katex/             # 内联 KaTeX 0.16.47（MIT，含 LICENSE）
├── courses/               # 官方课程源文件（JSON）与命题规范
│   ├── math-analysis/     # 工科数学分析（上）：545 题 + 15 知识卡；updatedAt 2026-12-30
│   ├── ai-cs-a/           # 人工智能与计算科学 A：1230 题（10 章，含 Office 补充）；2026-12-29
│   ├── xigai/             # 习近平新时代中国特色社会主义思想概论：547 题；2026-12-29
│   └── qmb/               # 启明杯 · 科技百科：369 题；2026-12-16
├── packs/                 # 课程包与 Registry（由 build.py 生成/更新）
│   ├── official/          # 4 门官方课程包（.qmb-bank.json，带 sha256）
│   ├── community/         # 社区包（demo-course）+ 托管说明 README
│   └── registry.json      # 官方 + 社区 Registry；collections: all-official / community
├── site/                  # Pages 静态图标与 manifest（192/512/maskable/apple-touch/favicon/ico）
├── latest.json            # 静态更新清单（版本/下载/作者包/Registry）
├── examples/              # 示例题库包（V2，7 题 + 知识卡）
├── tests/
│   ├── browser/           # Playwright 端到端、兼容性、V2.4/V2.5/V2.6 专项与截图脚本
│   ├── screenshots/       # 本地截图产物（v24/、v25/ 等；不入库）
│   └── fixtures/legacy/   # 旧版构建快照，仅用于兼容性回归
├── docs/                  # 使用手册、题库格式、设计记录、发布说明、来源调研
│   ├── design/            # 设计记录（V2.4.0 需求大对齐、V2.1.0、V2.0.0 等）
│   ├── releases/          # 版本发布说明（V2.8.0、V2.7.1、V2.5.3、V2.5.2、V2.5.1、V2.5.0、V2.4.2、V2.4.1、V2.4.0、V2.2.0、V2.1.x、V2.0.0）
│   ├── images/v25/        # V2.7.1 真实构建截图（15 张）+ README.md 清单
│   ├── images/v24/        # V2.4 系列历史截图（12 张）
│   ├── images/v21/        # V2.2.0 历史截图（26 张）
│   └── images/v2/         # V2.0.0 历史截图（30 张 + compare-before-after.png）
├── .github/               # CI、Pages、Release 工作流与 Issue/PR 模板
├── CHANGELOG.md
├── LICENSE                # 代码：MIT
├── LICENSE-CONTENT        # 内容：CC BY-NC-SA 4.0
└── NOTICE.md              # 第三方来源、权利与使用边界
```

`tools/app/` 下的模块职责与构建顺序见 [tools/README.md](tools/README.md)。App 源码按 `build.py` 中显式的 `module_order` 拼接（`10-model.js` → `90-events.js`，V2.5.0 新增 `66-workspace.js` 与 `workspace.css`；V2.7.1 在同一模块统一检索/添加选择器与标签/移动端筛选）。

## 开发与测试

### 基础检查（不需要浏览器）

```bash
python3 tools/validate_course.py --all
python3 tools/validate_blank_kinds.py
python3 tools/build.py
python3 tools/verify_html.py dist/期末大绩霸V2.8.0.html          # 结构：全量
python3 tools/verify_html.py dist/期末大绩霸V2.8.0-core.html     # 结构：核心
node tools/check_view.mjs dist/期末大绩霸V2.8.0.html              # 视图静态
python3 tools/check_icons.py dist/index.html --site dist --pages  # 图标/manifest
python3 tools/check_packs.py                                     # 课程包/Registry/latest 一致性
node tools/smoke2.mjs dist/期末大绩霸V2.8.0.html                  # 功能烟测
```

当前静态基线：结构 **220**（全量）/ **202**（核心）；视图 **87**；课程包/Registry/latest 一致性 **26**；烟测 **71**；图标检查通过（5 张 PNG + favicon.ico，合计约 97.4 KiB；单文件 favicon base64 3,576 字符）。实际数字以 CI / `preflight` 为准。

### 浏览器测试

需要 Node 20+ 与 Chromium（通过 Playwright 的无头运行时）。首次准备：

```bash
cd tests/browser
./setup-browser.sh          # Linux / WSL；Windows 见 tests/browser/README.md
cd ../..
```

运行：

```bash
node tests/browser/run.mjs      # 27 个用例 / 478 条断言：首页、列表与工作区、检索/标签、并集/交集、模考、导入导出、Hub、默认列表迁移等
node tests/browser/compat.mjs   # 95 条断言：旧存档兼容（v1/v2/v3、QMB1–QMB4、旧默认列表迁移、旧键隔离）
node tests/browser/v24.mjs      # 20 个用例 / 346 条断言：V2.4/V2.5/V2.6 专项（核心全量、来源、IDB、幽灵、完整备份、Hub、下载、集合安装、默认列表迁移、检索/标签、移动端筛选、卡片）
node tests/browser/dynamic.mjs  # 57 条断言：动态选项池、命题卡闪记/答后自动卡、动态挖空、混合列表、静态回退
```

> 本轮验证：主测试 **27 个用例 / 478 条断言**、`compat.mjs` **95 条**、`v24.mjs` **20 个用例 / 346 条断言**、`dynamic.mjs` **57 条**均通过；完整 `preflight --browser` **15/15 通过**（442.6s；含构建/双结构/图标/包校验/烟测/四套浏览器测试）；最终以 CI / `preflight` 日志及 `tests/artifacts/` 为准。

### 一键发布前检查

```bash
node tools/preflight.mjs --python python3 --browser
```

非浏览器 11 步：题库校验 → 填空类型校验 → 构建（全量 + 核心 + Pages 资产）→ 结构检查（全量）→ 结构检查（核心）→ 视图检查（全量）→ 视图检查（核心）→ 图标/manifest（离线单文件）→ 图标/manifest（Pages 入口）→ 课程包/Registry/latest 一致性 → 功能烟测；加 `--browser` 再跑 `run.mjs`、`compat.mjs`、`v24.mjs`（共 14 步）。默认读取 `dist/期末大绩霸V2.8.0.html` 与 `dist/期末大绩霸V2.8.0-core.html`，支持 `--no-build` / `--html` / `--core`。CI 运行同一套检查（`.github/workflows/ci.yml` 使用 `--browser`）。测试数量与最终结果见 [V2.7.1 发布说明](docs/releases/V2.7.1.md) 与 CI。

更多：本仓库自带 [CONTRIBUTING.md](CONTRIBUTING.md)（开发/题库贡献流程）、[SECURITY.md](SECURITY.md)（安全问题报告）、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)（社区行为准则）、[docs/MAINTAINING.md](docs/MAINTAINING.md)（发布与维护）、[docs/Gitee与国内入口同步清单.md](docs/Gitee与国内入口同步清单.md)（Gitee/腾讯云待办）。

## 数据与来源

| 课程 | 题量 | 知识卡 | updatedAt | 作者 / 许可 | 核心 / 全量 |
|---|---|---|---|---|---|
| 工科数学分析（上） `math-analysis` | 545 | 15 张（5 章） | 2026-12-30 | 刘一凡整理（<https://github.com/Liuyifan616161>）/ CC BY-NC-SA 4.0 | 核心 + 全量 |
| 人工智能与计算科学 A `ai-cs-a` | 1230 | 10 章 | 2026-12-29 | JunBzG、居白多 / CC BY-NC-SA 4.0 | 核心 + 全量 |
| 习近平新时代中国特色社会主义思想概论 `xigai` | 547 | — | 2026-12-29 | JunBzG、BzGJun / CC BY-NC-SA 4.0 | 核心 + 全量 |
| 启明杯 · 科技百科 `qmb` | 369 | — | 2026-12-16 | JunBzG / CC BY-NC-SA 4.0 | 仅全量；核心版可在课程库安装 |

- 4 门官方 / **2691 题**；核心 3 门 / **2322 题**（工数 545 + AI 1230 + 习概 547）。日均可练 **2405 题**（工数 545 + AI 1006 + 习概 547 + 启明杯 307；恢复 AI Office 后 AI 为 1142 → **2541 题**）；启明杯 `dq 真题综合`（62 题）是伪方向，不进入练习与模考。
- 工数：545 题 + 15 张知识卡（5 方向），默认模考 5 判断 + 3 填空 + 6 计算 + 3 证明 = 100 分 / 120 分钟；默认课程（排序第一，`updatedAt` 最新）。AI 的 88 道 `exampleOnly` 例题只进知识卡/「先刷例题」；666 个旧题号通过 `idAliases` 映射。启明杯 `dq` 62 题为伪方向。
- **所有题库源 JSON 均在仓库中公开**：`courses/<课程>/*.json`（含 `course.json` 与全部章节题）；格式、命题规范与来源字段见 [courses/README.md](courses/README.md)、[courses/math-analysis/README.md](courses/math-analysis/README.md)、[courses/ai-cs-a/SPEC.md](courses/ai-cs-a/SPEC.md)、[courses/qmb/SPEC.md](courses/qmb/SPEC.md)、[courses/xigai/SPEC.md](courses/xigai/SPEC.md)、[docs/题库包格式.md](docs/题库包格式.md)。
- **课程包与 Registry**：`packs/official/*.qmb-bank.json` 由 `courses/` 生成并写入 SHA-256；`packs/community/` 收录经作者明确许可、维护者基本审核的社区包；`packs/registry.json` 由 `tools/build.py` 统一生成，不手工维护重复条目。托管/许可/下架规则见 [packs/community/README.md](packs/community/README.md) 与 [NOTICE.md](NOTICE.md)。
- **目录级许可说明**：[tools/LICENSE.md](tools/LICENSE.md)（代码 MIT，知识卡/KaTeX 例外）、[courses/LICENSE.md](courses/LICENSE.md)（题库内容 CC BY-NC-SA + 第三方原条款）、[tests/LICENSE.md](tests/LICENSE.md)、[docs/LICENSE.md](docs/LICENSE.md)、[examples/LICENSE.md](examples/LICENSE.md)、[packs/community/README.md](packs/community/README.md)（社区包版权归作者）。
- **原始 PDF/课件/用户笔记/账号资料不入库**；仓库只保留题目 JSON、公开可披露的来源说明与必要的旧版测试快照。
- **完整备份再分发边界**：完整备份含所有已安装课程包（含预装/官方/社区/本地及第三方内容），仅用于个人迁移/备份，**不要公开分享**；分享学习进度请用「仅导出进度」（不含题库正文，QMB4 同）。社区/本地包作者保留其内容权利；导入/再分发前请遵守原作者许可，不得把他人内容重新标为官方或原创。
- 来源与权利边界见 [NOTICE.md](NOTICE.md)；公开资源调研见 [docs/question-bank-sources.md](docs/question-bank-sources.md)（早期调研，复用前请核对原站条款）。

> 本项目的题目、答案与解析仅供个人学习交流，不代表学校/课程/考试机构的官方答案；题目可能有误，请以课程资料为准。发现错误请提 Issue，注明题号与依据。

## 许可与第三方内容

> **© 2026 期末大绩霸 / JunBzG and contributors**。代码 MIT；原创题库、知识卡、文档与作者包模板按 CC BY-NC-SA 4.0；第三方内容按原条款（详见 [NOTICE.md](NOTICE.md)）。

| 范围 | 许可 | 说明 |
|---|---|---|
| 源码、模板代码、构建/测试脚本、CI 配置 | [MIT](LICENSE) | 可自由使用、修改、分发；保留版权与许可声明；目录级说明见 [tools/LICENSE.md](tools/LICENSE.md)、[tests/LICENSE.md](tests/LICENSE.md) |
| 项目作者原创/整理的内容（原创题、解析、知识卡、文档、编排、题库 JSON 中的原创部分、作者包模板/示例） | [CC BY-NC-SA 4.0](LICENSE-CONTENT) | 署名、非商业、相同方式共享；仅限作者拥有权利的部分；见 [courses/LICENSE.md](courses/LICENSE.md)、[docs/LICENSE.md](docs/LICENSE.md)、[examples/LICENSE.md](examples/LICENSE.md) |
| 睿科资料库、lamaper、居白多、真题回忆版、课件等第三方内容 | **原权利人条款** | 本项目不再授权；仅用于个人学习交流；详见 [NOTICE.md](NOTICE.md) 与 [courses/LICENSE.md](courses/LICENSE.md) |
| 社区包 / 本地包 / 完整备份中的第三方题目 | **原作者/原权利人条款** | 版权归各作者或原出处；维护者仅按作者声明许可收录，可依举报下架；完整备份仅个人迁移、勿公开分享 |
| KaTeX | MIT | 见 `tools/katex/LICENSE` |
| 项目图标（单文件 favicon、Pages 图标与 manifest） | 维护者提供；见 [NOTICE.md](NOTICE.md) | 由维护者从历史图标与品牌素材生成；不在 MIT 代码许可内；manifest 无外链 |

**本项目不是纯 OSI 开源项目**：代码是 MIT，内容是非商业共享许可，且部分第三方内容权利不属于项目。若你需要商业使用、再分发题库或用于产品，请先自行核实并取得相应授权；CC BY-NC-SA 部分禁止商业使用。

如果你认为某道题/某段内容侵犯了你的权利，请按 [NOTICE.md](NOTICE.md) 的联系方式告知，我们会核实并删除或替换。

## 参与贡献

欢迎 Issue / PR，尤其是：题目纠错与补充、解析改进、无障碍与移动端体验、测试覆盖、文档完善、社区课程包（需明确许可与作者信息）。

- 贡献前请先读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
- 不要直接改 `dist/` 里的构建产物；改源码/题库后重新构建。`packs/`、`registry.json`、`latest.json` 由 `tools/build.py` 生成，不要手工维护重复条目。
- 不要提交受版权保护的 PDF、课件原文、整段复制内容或他人隐私数据；新题请写明来源。社区包须作者明确许可并附 `author`/`license`/来源说明，维护者可审核/下架。
- 安全问题请走私密渠道，见 [SECURITY.md](SECURITY.md)，不要公开开 Issue。

## 致谢

- **睿科资料库**（<https://ruik.xin/>）：课程资料、复习手册与真题回忆版；
- **lamaper**：《2024 复习手册》（CC BY-NC-SA 4.0）；
- **居白多**（<https://github.com/laodakebi380>）：人工智能 A 参考资料；
- **刘一凡**（<https://github.com/Liuyifan616161>）：工科数学分析（上）题库与知识卡整理；
- **KaTeX**（Khan Academy 与贡献者，MIT）；
- 以及所有反馈题目错误、补充题库、参与测试与社区示例课程的同学。

完整署名与权利说明见 [NOTICE.md](NOTICE.md)。

## 作者

**JunBzG** · 仓库：<https://github.com/JunBzG/dajiba> · Gitee：<https://gitee.com/junbzg/qmdjb> · 反馈：GitHub Issue 或 `1141079898@qq.com`

本项目仅作个人学习交流；请勿用于商业培训、付费题库或其他商业用途。
