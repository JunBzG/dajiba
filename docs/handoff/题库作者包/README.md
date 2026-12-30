# 工科数学分析题库作者包

本包可单独发送，不需要整个仓库。题库负责人只负责**写题 + 校验 + 预览**；正式构建、浏览器测试和版本发布由接收方维护者完成。

## 包含文件

| 文件 | 用途 |
| --- | --- |
| `题库编写接口与能力限制-单文件版.md` | 通用接口/能力限制 + 本课程约定（附录 A）；可单独转发 |
| `validate_bank.py` | 作者侧独立校验器（仅 Python 3 标准库，无仓库依赖） |
| `pack_preview.py` | 把课程目录打成 App 可导入的预览题库包（qmb-bank） |
| `期末大绩霸V2.2.0.html` | 当前正式构建的单文件 App；打开即可预览最终界面 |
| `course.template.json` | 课程元数据/方向模板；复制为 `course.json` 后按需修改（exam 蓝图由作者决定） |
| `question.example.json` | 判断、数值填空、计算、证明四类示例；**仅格式参考，交付前删除** |
| `knowledge.example.json` | 可选知识卡示例：把其中对象内容复制到 `course.json` 的 `knowledge` 字段；支持 LaTeX 公式/粗体/代码，不支持 HTML/图片；是否/如何做由题库负责人决定 |

## 三步开始（作者侧，无需仓库）

```bash
# 1) 建目录并放入 course.json（示例见 course.template.json；知识卡写在 course.json 的 knowledge 字段）
mkdir -p courses/math-analysis
cp course.template.json courses/math-analysis/course.json

# 2) 写题目 JSON（格式见文档与 question.example.json；注意 id 前缀/连续、判断题用 judge）
#    注：question.example.json 的 id 前缀是 maex，正式题请按来源改前缀（如 ma23 / ma25）

# 3) 校验 + 打包预览
python3 validate_bank.py --course courses/math-analysis --strict --stats
python3 pack_preview.py --course courses/math-analysis --out math-analysis-preview.json
```

## 看最终效果

1. 双击打开随包 **`期末大绩霸V2.2.0.html`**（手机/桌面浏览器，离线可用）。
2. 进入 **我的 → 导入自定义题库包**，选择 `math-analysis-preview.json`，确认导入。
3. 切到“工科数学分析（上）”，即可看到与正式内置一致的真实界面：
   - 判断题“正确/错误”按钮、证明题“证明”标签、公式/矩阵/分段渲染；
   - 选项乱序、判断题/数值填空判分、符号题走 `calc/short` 自评；
   - 要点权重与 60% 覆盖率、模考蓝图/交卷报告/材料框等。
4. 改题后重新运行 `pack_preview.py`，在 App 里再次导入同名包即可更新预览（替换同 id 的旧导入包）。
5. 知识卡随 `course.json` 进入预览包和正式构建（新 App 支持导入课程知识卡）；旧版 `knowledge.json` 仍兼容读取。导入课程不包含旧题号别名。

> 如果预览中发现“界面/公式/交互”问题，请随交付报告一起记录；正式构建与浏览器测试由维护方执行。

## 校验器说明

- 检查：必填字段、六种题型、判断题全为 `judge`、数值/符号填空边界、ID 前缀与连续、题干重复、要点/答案、禁用图片字段、`<`/`>` 警告、蓝图题量是否够。
- 不检查：LaTeX 实际渲染、数学答案正确性、题意完整性——这些靠人工校对、App 预览和维护方验收。
- 校验通过不保证最终入库；维护方仍会跑仓库级校验/构建/测试。

## 规则提醒

- 首版**不做图片**：不写 `<img>`、`data:image`、`svg` 字段；必须图的题跳过并报告。
- 判断题必须用 `judge`（`T/F`，无 options）；证明用 `short + kind:"proof"`；符号答案不要塞进 `fill`（用 `calc`/`short` 自评）。
- 资料范围与默认模考蓝图由作者自行确定；`course.template.json` 的 `exam.blueprint` 为空，请按实际资料填写并核对。
- 交付：`course.json`（含 `knowledge` 字段）、题目 JSON、`CREDITS.md`、转换报告（题量/题型/跳过题/待复核）。旧 `knowledge.json` 仅兼容，新题请并入 `course.json`。

## 增量更新 / 兼容旧作者包

- 本版只新增/调整知识卡：题目 JSON 格式、题号、ID、`course.json` 既有字段均无破坏性变化；**之前作者包写好的题目无需重写**。
- 若之前已用旧版作者包：替换随包 App、`validate_bank.py`、`pack_preview.py` 与文档即可；旧 `course.json`（无 `knowledge`）仍通过校验并可预览；旧 `knowledge.json` 会被兼容读取并提示迁移。
- 知识卡不填不影响任何旧题库；填了之后公式渲染/预览/正式构建生效。

## 版本说明（V2.2.0）

- 随包 App 升级 V2.2.0：并入工科数学分析（上）并设为默认首选；知识卡支持公式；导入/预览携带 `course.knowledge`。
- 旧题目 JSON、旧题号、旧 `course.json` 不需要重写；旧 `knowledge.json` 仍兼容。
- 本包作为 Release 资产分发；仓库内只保留脚本/模板/文档源文件。
