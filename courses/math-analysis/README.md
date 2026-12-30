# 工科数学分析（上）· 已入库说明

- 状态：**已入库**（默认首选课程，`order: 0`）；545 题 + 15 张知识卡；2026-12-30 由 **刘一凡** 整理提供（GitHub：<https://github.com/Liuyifan616161>）。
- 课程元数据与 `knowledge` 见 `course.json`；题目按题号前缀拆分为 22 个 JSON（`cj*.json`、`e19`–`e26`、`t1e`–`t5x`、`pf1/pf2`）；来源与整理说明见 [CREDITS.md](CREDITS.md)。
- 默认模考：判断 5×2 + 填空 3×4 + 计算 6×8 + 证明 3×10 = 100 分，120 分钟，交卷前可见解析。
- 通用接口与能力限制见 [docs/design/题库编写接口与能力限制.md](../../docs/design/题库编写接口与能力限制.md)；旧版 `knowledge.json` 仅作兼容回退，新内容写入 `course.json.knowledge`。
- 作者包见 Release 资产 `math-analysis-author-kit-V2.2.0.zip`（源码在 `docs/handoff/题库作者包/`）；本课程后续纠错/补充请保持题号稳定。
