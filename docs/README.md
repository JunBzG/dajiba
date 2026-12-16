# 文档索引

| 文档 | 内容 |
|---|---|
| [使用与原理说明.md](使用与原理说明.md) | 使用方法、功能、存档原理、题库说明、JS 入门与构建 |
| [题库包格式.md](题库包格式.md) | 导入自制题库的字段、约束与示例 |
| [存档兼容性.md](存档兼容性.md) | 旧存档兼容测试范围与当前结果 |
| [已知问题.md](已知问题.md) | 已知限制与已修复问题 |
| [question-bank-sources.md](question-bank-sources.md) | 建库早期公开题库资源调研、许可探测与来源记录 |
| [MAINTAINING.md](MAINTAINING.md) | 维护、版本发布、Pages/Release 流程与仓库迁移 |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | 开发/题库贡献流程 |
| [../SECURITY.md](../SECURITY.md) | 安全问题报告与威胁模型 |
| [../NOTICE.md](../NOTICE.md) | 第三方来源、权利与使用边界 |
| [../LICENSE](../LICENSE) / [../LICENSE-CONTENT](../LICENSE-CONTENT) | 代码与内容许可 |

## 设计记录

这些文档记录“为什么这样设计”，不是使用说明；实现可能已随版本变化，以代码/CHANGELOG 为准。

- [design/方向屏蔽评估.md](design/方向屏蔽评估.md) — 默认屏蔽 Office、可练/模考抽题、检索与主动练习边界
- [design/顺序刷题题型混排评估.md](design/顺序刷题题型混排评估.md) — 例题置顶导致连续主观题的原因、客观题优先算法与进度迁移
- [design/导航一致性.md](design/导航一致性.md) — 练习锁题与模考自由跳题的按钮/键盘/答题卡统一规则
- [design/交卷后模式客观题可修改.md](design/交卷后模式客观题可修改.md) — 交卷后统一评分模式下客观题反复修改、延迟记录与最终答案计分
- [design/填空算术符号输入评估.md](design/填空算术符号输入评估.md) — 填空类型、符号条与安全表达式求值
- [design/沉浸模式全屏方案评估.md](design/沉浸模式全屏方案评估.md) — 全屏优先 + CSS 回退、提示与把手
- [design/答题记录功能评估.md](design/答题记录功能评估.md) — 三态记录、日志与单题视图统一
- [design/存档继承范围.md](design/存档继承范围.md) — 合并/覆盖/导出时各字段的继承矩阵
- [design/娱乐模式设计稿模板.md](design/娱乐模式设计稿模板.md) — 尚未实现的娱乐/游戏化功能的设计模板与接口说明

> 原始问卷、课件、用户笔记、内部排查记录、发布草稿与审核清单不随仓库公开；需要时请向维护者说明用途。题库来源与许可边界见 [NOTICE.md](../NOTICE.md)。
