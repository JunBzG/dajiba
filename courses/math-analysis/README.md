# 工科数学分析（上）· 已入库说明

> **V2.4.0 课程元数据**：`id: math-analysis` · `version: 1.0.0` · `updatedAt: 2026-12-30` · `author: 刘一凡`（<https://github.com/Liuyifan616161>）· `license: CC BY-NC-SA 4.0` · `homepage: https://github.com/JunBzG/dajiba` · `minAppVersion: 2.4.0` · `packFormatVersion: 2`。
> 归属：**核心版 + 全量版**（核心版预装最近更新的 3 门官方）；默认排序第一（`updatedAt` 最新）；`order: 0` 仅兜底/展示。来源/许可/完整备份再分发边界见 [NOTICE.md](../../NOTICE.md)：完整备份含本课程包时仅个人迁移、请勿公开分享。

- 状态：**已入库**（默认排序第一，`order: 0` 兜底）；545 题 + 15 张知识卡；2026-12-30 由 **刘一凡** 整理提供（GitHub：<https://github.com/Liuyifan616161>）。
- 课程元数据与 `knowledge` 见 `course.json`；题目按题号前缀拆分为 22 个 JSON（`cj*.json`、`e19`–`e26`、`t1e`–`t5x`、`pf1/pf2`）；来源与整理说明见 [CREDITS.md](CREDITS.md)。
- 默认模考：判断 5×2 + 填空 3×4 + 计算 6×8 + 证明 3×10 = 100 分，120 分钟，交卷前可见解析。
- 通用接口与能力限制见 [docs/design/题库编写接口与能力限制.md](../../docs/design/题库编写接口与能力限制.md)；旧版 `knowledge.json` 仅作兼容回退，新内容写入 `course.json.knowledge`。
- 作者包见 Release 资产 **`qimo-dajiba-author-kit-V2.5.3.zip`**（V2.4.2 起统一全课程通用前缀，V2.5.3 沿用；与 App 资产同前缀；源码在 `docs/handoff/题库作者包/`；完整 zip 不入库）。`math-analysis-author-kit-*` 是 V2.2“只服务工数”的历史旧名，只适用当时；V2.4.1 旧名已更正、V2.4.0 历史旧名保留。本课程后续纠错/补充请保持题号稳定；改题义/题号时按 `idAliases` 规则并回归旧存档。
- 课程包：构建生成 `packs/official/math-analysis.qmb-bank.json`（`formatVersion:2` + `sha256`），可在课程库/完整备份中使用；离线手工导入同 id 包会标本地/未验证并覆盖内置（可恢复预装）。
