# 习概题库编写规范（简版）

课程为《习近平新时代中国特色社会主义思想概论》，按 13 讲组织（`l1`–`l13`），当前 185 题：综合/简答 165（含简答、材料、论述）+ 填空 20。

- 文件：`courses/xigai/questions.json`（数组）。
- 主要 `type`：`short`（`kind: short` 简答 / `material` 材料分析 / `essay` 论述）、`fill`；`points` 为分点要点数组（`{text, weight}`）。
- 题干/答案支持轻量标记：`**加粗**`、`` `行内代码` ``、`$公式$`、三反引号代码块；不要写 HTML 标签；材料换行用 `\n`。
- 每题必须有 `source`（`original` / `exam` / `course` 等）；不得伪造“真题”。
- 填空 `blanks:[{accept:[...], kind:"text"}]`；题干用 `{{1}}`、`{{2}}` 标空位；不要给提示。
- 不提交原始 PDF、课件、笔记、用户数据；引用/改写第三方内容必须标来源并确认许可。

自检：

```bash
python3 tools/validate_course.py courses/xigai/questions.json
# 或全量
python3 tools/validate_course.py --all
```
