# 文档索引

> 当前版本 **V2.5.1**（2026-12-31；默认列表退场、统一列表工作区、我的 Hub + 子页、下载/集合安装修复）。历史发布说明、旧设计记录与旧截图保留作历史，不删除；阅读时请看标题/文首的版本标注。当前行为以 [使用与原理说明](使用与原理说明.md)、[题库包格式](题库包格式.md)、[存档兼容性](存档兼容性.md) 与代码为准。
>
> Gitee 镜像/发行版已上线（`junbzg/qmdjb`，当前 v2.5.1；v2.4.2 保留历史）；V2.5.1 于 2026-12-31 同步并验证。Gitee Pages 不可用；腾讯云/EdgeOne 本轮暂缓，在线版仍以 GitHub Pages 为准。

## 当前文档

| 文档 | 内容 |
|---|---|
| [使用与原理说明.md](使用与原理说明.md) | V2.5.1 使用方法：四入口、默认列表退场、选题页与列表工作区、列表×模式、我的 Hub/子页、课程库/检查更新、完整备份、幽灵/缺课、数据管理与单课程重置、方向设置、存储、题库、JS 入门与构建 |
| [题库包格式.md](题库包格式.md) | `qmb-bank` V2.4：`formatVersion 1/2`、新元数据、`sha256` 计算、Registry/collection、来源/信任边界、兼容、本地/官方/社区、备份口径、示例 |
| [存档兼容性.md](存档兼容性.md) | 存储键（`qmb_v21_*` + IndexedDB `qmb_packs_v1`）、v4 结构、v1–v3 迁移、旧 `qmb_banks_v1` 迁移、**默认列表退场/旧备份与轮次迁移**、QMB1–QMB4、完整备份与合并/覆盖语义 |
| [已知问题.md](已知问题.md) | 当前已知限制（V2.5.1）、IndexedDB/浏览器边界、SW/PWA 未做、Gitee 已上线/腾讯云暂缓、已修复问题（含 V2.5.1 默认列表迁移/集合安装/下载、V2.4.2 作者包命名、V2.4.1 回退页视觉、V2.4.0 图标截断与 dead icon） |
| [design/题库编写接口与能力限制.md](design/题库编写接口与能力限制.md) | 通用题库编写接口、能力边界（证明/符号填空/图片/知识卡/模考/导入/课程包元数据）与验收；课程编写者先读 |
| [handoff/题库作者包/README.md](handoff/题库作者包/README.md) | 作者包 V2.5.1：模板/校验器/预览器/示例/`pack_meta.md`/许可与信任边界；模板与示例源 |
| [handoff/题库编写接口与能力限制-单文件版.md](handoff/题库编写接口与能力限制-单文件版.md) | 可直接转发的接口文档（含工科数学分析附录）；与作者包配套，由 author-kit 维护 |
| [Gitee与国内入口同步清单.md](Gitee与国内入口同步清单.md) | Gitee 镜像/发行版附件（**已上线**）与腾讯云/EdgeOne 国内入口（**本轮暂缓**）；Gitee Pages 已下线 |
| [MAINTAINING.md](MAINTAINING.md) | 维护、版本发布、Pages/Release 流程、模块布局、测试与截图约定 |
| [依赖升级与发版检查.md](依赖升级与发版检查.md) | Dependabot 关闭后的发版前依赖升级清单、Actions/测试依赖基线与升级原则 |
| [question-bank-sources.md](question-bank-sources.md) | 建库早期公开题库资源调研、许可探测与来源记录（历史调研，复用前核对原站条款） |
| [../README.md](../README.md) | 项目主页：版本/下载/功能/数据/许可/贡献 |
| [../CHANGELOG.md](../CHANGELOG.md) | 版本更新日志（V2.5.1 顶部） |
| [../NOTICE.md](../NOTICE.md) | 第三方来源、社区/本地包、完整备份与图标权利/使用边界 |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) / [../SECURITY.md](../SECURITY.md) / [../CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | 贡献流程 / 安全问题报告与威胁模型 / 社区行为准则 |
| [../LICENSE](../LICENSE) / [../LICENSE-CONTENT](../LICENSE-CONTENT) | 代码（MIT）与内容（CC BY-NC-SA 4.0）许可 |

## 发布说明（releases/）

**当前：**

- [V2.5.1](releases/V2.5.1.md) — 修复列表工作区无限滚动/宽度抽搐/移动端横向溢出（当前补丁版；数据格式不变）
- [V2.5.0](releases/V2.5.0.md) — 默认列表退场（默认练习=动态全部；旧默认列表/备份迁移）、选题页重构、统一列表工作区（虚拟列表/筛选/显式保存）、我的 Hub + 子页、文案精简；修复集合安装自锁与直接下载（fetch→Blob）；资产 V2.5.1；Gitee 已上线（V2.5.1 已同步）；可直接作 Release 正文

**历史（保留，不删除）：**

- [V2.4.2](releases/V2.4.2.md) — 作者包资产更名：V2.2 的 `math-analysis-author-kit-*` 为历史遗留，V2.4.2 起统一 `qimo-dajiba-author-kit-V2.4.2.zip`（全课程通用、与 App 同前缀）；App 功能/格式/存档/数据同 V2.4.1
- [V2.4.1](releases/V2.4.1.md) — 只修微信文件预览回退页视觉（对齐默认 fresh 清爽蓝白 + 品牌标志/文案/深色）；其余功能同 V2.4.0；作者包旧名已就地更正为 `qimo-dajiba-author-kit-V2.4.1.zip`
- [V2.4.0](releases/V2.4.0.md) — 课程库与去中心化课程模型、核心/全量双构建、IndexedDB、完整备份、幽灵/单课程重置、方向迁移、图标修复、来源/信任、作者包与社区（V2.4 系列首个大版本）
- [V2.2.0](releases/V2.2.0.md) — 工科数学分析（上）并入、默认首选、知识卡公式、作者包、审计；截图 [images/v21](images/v21/README.md)
- [V2.1.4](releases/V2.1.4.md) — 工数并入 / 知识卡公式 / 作者包增量 / 格式与版权审计
- [V2.1.3](releases/V2.1.3.md) — 题库修订、材料框、动画、证明 kind
- [V2.1.2](releases/V2.1.2.md) — 知识卡筛选、课程色点、左右滑切题
- [V2.1.1](releases/V2.1.1.md) — 自评坞固定化、悬浮外壳、标题字号统一
- [V2.1.0](releases/V2.1.0.md) — 首页与进度重构、默认清爽蓝白、隔离存档
- [V2.0.0](releases/V2.0.0.md) — 四入口与列表 × 模式、存档 v3、导入预览、视觉系统；截图 [images/v2](images/v2/README.md)

## 设计记录（design/）

这些文档记录“为什么这样设计”，不是使用说明；实现可能已随版本变化，以代码/CHANGELOG/当前发布说明为准。

**V2.4/V2.5 系列（V2.4.0 为历史设计基线；当前 V2.5.1 默认列表退场/列表工作区/Hub；实现见 [V2.5.1 发布说明](releases/V2.5.1.md)）：**

- [V2.4.0 需求大对齐与待办清单](design/V2.4.0需求大对齐与待办清单.md) — 开发前唯一需求基线（M1–M5、8A/Q17B/E2A 等最终口径）；**已实现**，保留作历史设计记录；实际实现以 [V2.4.0 发布说明](releases/V2.4.0.md) 为准
- [V2.4.0 发布说明](releases/V2.4.0.md) — V2.4.0 最终实现/验收/资产/限制（历史；V2.4.1/V2.4.2 见对应发布说明，当前见 [V2.5.1](releases/V2.5.1.md)）

**V2.1.x / V2.0.0（历史）：**

- [V2.1.0 首页与进度重构](design/V2.1.0首页与进度重构.md) — 四入口、列表 × 模式、progress、隔离存档
- [V2.1.0 修订-悬浮操作与主观自评](design/V2.1.0修订-悬浮操作与主观自评.md) — 固定自评坞、2A/2B、三槽坞
- [V2.0.0 信息架构重构](design/V2.0.0信息架构重构.md) — 4 入口、列表 × 模式、导入导出预览、存档 v3、视觉系统与取舍
- [工科数学分析题库适配评估](design/工科数学分析题库适配评估.md) — 新课程适配度与建设方案（V2.1.3 时期）
- [题库修订报告-V2.1.3](design/题库修订报告-V2.1.3.md) — 判断/填空修订与要点拆分审计

**V1.x（按当时版本记录；V2.x 部分实现与入口已调整，阅读时请对照 V2 设计记录；历史）：**

- [方向屏蔽评估](design/方向屏蔽评估.md) — 默认屏蔽 Office、可练/模考抽题、检索与主动练习边界（V2.4 起入口迁入课程设置）
- [顺序刷题题型混排评估](design/顺序刷题题型混排评估.md) — 例题置顶导致连续主观题的原因、客观题优先算法与进度迁移
- [导航一致性](design/导航一致性.md) — 练习锁题与模考自由跳题的按钮/键盘/答题卡统一规则
- [交卷后模式客观题可修改](design/交卷后模式客观题可修改.md) — 交卷后统一评分模式下客观题反复修改、延迟记录与最终答案计分
- [题库去重与旧题号迁移](design/题库去重与旧题号迁移.md) — AI 题库 1896→1230、日常 1672→1006 的多 agent 去重、审计、跨章收敛与 666 条别名迁移
- [顺序刷题只刷未刷](design/顺序刷题只刷未刷.md) — V1.3.x 顺序刷题“只刷未刷题”开关、独立会话与边界（V2.0.0 起为模式设置里的临时筛选）
- [填空算术符号输入评估](design/填空算术符号输入评估.md) — 填空类型、符号条与安全表达式求值
- [沉浸模式全屏方案评估](design/沉浸模式全屏方案评估.md) — 全屏优先 + CSS 回退、提示与把手
- [答题记录功能评估](design/答题记录功能评估.md) — 三态记录、日志与单题视图统一
- [存档继承范围](design/存档继承范围.md) — V1.3.1 时期合并/覆盖/导出时各字段的继承矩阵（当前见 [存档兼容性](存档兼容性.md)）
- [娱乐模式设计稿模板](design/娱乐模式设计稿模板.md) — 尚未实现的娱乐/游戏化功能的设计模板与接口说明（基于 V1.3.0，V2 尚未实现）

## 截图（images/）

| 目录 | 版本 | 说明 |
|---|---|---|
| [images/v25/](images/v25/README.md) | **V2.5.1（当前）** | 13 张真实构建截图：首页、我的 Hub（桌面/移动）、数据管理、设置、记录与工具、关于、选题、列表工作区、新增选择器、批量管理、课程库、检查更新；由 `tests/browser/v25-shots.mjs` 生成 |
| [images/v24/](images/v24/README.md) | V2.4.2（历史） | 12 张：首页、课程与幽灵、课程设置、课程库、检查更新、完整备份预览、幽灵引导、数据管理、空状态、方向设置、重置确认、缺课提示；保留作历史对照 |
| [images/v21/](images/v21/README.md) | V2.2.0（历史） | 26 张；保留作历史对照 |
| [images/v2/](images/v2/README.md) | V2.0.0（历史） | 30 张 + `compare-before-after.png`；保留作历史对照 |
| [images/wechat-preview.png](images/wechat-preview.png) | **V2.5.1（当前）** | 微信文件预览回退页：材质/品牌标志/文案已对齐默认 fresh 清爽蓝白（1280×900）；深色模式已人工验证；V2.4.1 起生效、V2.5.1 沿用；由维护者更新 |
| `images/home-desktop.png` / `home-mobile.png` | V1.x（历史） | 旧首页截图；仅归档 |

> 截图均由真实 Chromium 从当前/对应版本构建渲染；桌面 1280×900（`v25-me-mobile` 为 390×844）；V2.5.1（v25）截图为全量版；`wechat-preview.png` 为 V2.4.1 起回退页示意（V2.5.1 沿用，由维护者提供）。旧版本截图不删除。

## 作者包 / 课程包

- 源码与说明：[handoff/题库作者包/README.md](handoff/题库作者包/README.md)、[pack_meta.md](handoff/题库作者包/pack_meta.md)；模板 `course.template.json` / `course.meta.template.json`；示例 `sample-bank.json`；校验器 `validate_bank.py`、预览器 `pack_preview.py`。
- 完整 zip 作为 Release 资产 **`qimo-dajiba-author-kit-V2.5.1.zip`**（全课程通用；与 App 资产同前缀），**不入库**；仓库只保留脚本/模板/文档源；作者包格式/元数据口径同 V2.4.0（`formatVersion 2`、`minAppVersion 2.4.0` 保留）。**命名说明**：`math-analysis-author-kit-*` 为 V2.2“只服务工数”时期旧名（只适用当时）；V2.4.1 旧名已更正为 `qimo-dajiba-author-kit-V2.4.1.zip`；V2.4.0 历史旧名保留；V2.4.2 起统一 `qimo-dajiba-author-kit-*`，V2.5.1 沿用。
- 官方课程包与 Registry 在仓库根 `packs/`（`packs/official/`、`packs/community/`、`packs/registry.json`）；由 `tools/build.py` 生成；`latest.json` 供检查更新。社区投稿/下架规则见 [packs/community/README.md](../packs/community/README.md) 与 [NOTICE.md](../NOTICE.md)。

> 原始问卷、课件、用户笔记、内部排查记录、发布草稿与审核清单不随仓库公开；需要时请向维护者说明用途。题库来源与许可边界见 [NOTICE.md](../NOTICE.md)。
>
> 文档与作者包按 CC BY-NC-SA 4.0；代码/脚本按 MIT；App 及第三方组件按各自许可。© 2026 期末大绩霸 / JunBzG and contributors。
