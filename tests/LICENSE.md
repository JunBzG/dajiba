# `tests/` 许可说明

- 测试脚本（`browser/run.mjs`、`browser/compat.mjs`、`browser/runtime.mjs`、`browser/setup-browser.sh` 等）与配置：**MIT**（见 [LICENSE](../LICENSE)）。
- `tests/fixtures/legacy/`：历史构建快照，仅用于兼容性回归；其中的**代码**按 MIT，**题目/解析/内容**按 `LICENSE-CONTENT` 与 `NOTICE.md` 的第三方权利说明处理。它们不是当前版本，也不应被当作独立可商用素材。
- `tests/artifacts/`、`tests/baseline/`、`tests/screenshots/`、`node_modules/`、测试依赖：不入库（`.gitignore`）；测试依赖（Playwright Core、@sparticuz/chromium、modern-tar 等）按各自包内许可。
- 不要在测试用例/夹具中提交真实用户数据、账号、token 或未授权的第三方材料。
