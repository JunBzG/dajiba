# 浏览器端到端测试

用真实无头浏览器（Playwright Core + Chromium）执行页面渲染、点击交互、存档与兼容性测试。

## 前提

- Node.js 20+（仓库 CI 使用 Node 24）
- Python 3（构建用）
- Linux / WSL：首次执行 `./setup-browser.sh` 安装固定版本的无头 Chromium 与依赖（不修改系统包）。
- Windows：`npm install` 后使用系统 Edge；若路径不同，设置 `EDGE_PATH`。
- macOS：可 `npm install` 后设置 `EDGE_PATH` 指向本机 Chrome/Chromium；或自行安装 Playwright Chromium。

> 测试运行时需要先构建：`python3 tools/build.py` 生成 `dist/期末大绩霸V1.3.1.html`（仓库根目录执行）。

## 准备依赖

```bash
# Linux / WSL
cd tests/browser
./setup-browser.sh
cd ../..

# Windows（PowerShell，继续使用系统 Edge）
cd tests/browser
npm install
cd ../..
```

## 运行

在仓库根目录：

```bash
node tests/browser/run.mjs      # 53 项主流程
node tests/browser/compat.mjs   # 21 项旧存档兼容
```

或（Linux / WSL，已安装依赖时）：

```bash
cd tests/browser && npm test && npm run test:compat
```

指定其他 Chromium：

```bash
EDGE_PATH=/path/to/chrome node tests/browser/run.mjs
```

## 覆盖范围

`run.mjs` 当前 **53 项**，覆盖：

- 欢迎页、首页题量、课程切换、课程排序（题量按当前题库动态断言）
- 顺序刷题（88 道非真题例题移出日常池、3 道回忆版保留、客观题为主、全程无连续主观、旧进度迁移；只刷未刷开关、独立会话、连续轮次与空状态）/随机/分方向/分题型/混刷/错题/收藏/薄弱点/每日/极速/闪记/速览/模考
- 六种题型作答、自评分、多选漏选标记、填空符号条与表达式
- 模考卷型、刷新续考、交卷后统一显示（客观题可反复修改、按最终答案计分）、习概 4 选 2 与材料/论述
- 存档写入、刷新恢复、导出、合并/导入、V1.0 降级备份恢复；旧题号 alias 迁移（统计合并、错题/收藏/笔记/复习/历史/模考行、刷新不重复）
- 知识卡与例题（主卡下方并排两个紧凑入口、按方向收窄为本章、91 道例题集中练；已移出日常池的例题仍可从「先刷例题」进入）、答题记录/日志/人工认可、专注模式、顶栏文字、检索与标签
- 导航一致性（练习按第一道未作答题锁前沿：按钮/键盘/答题卡；退回已答题不解锁；模考自由跳题；极短答题卡隐藏）
- 方向屏蔽（练习、错题/收藏、检索强制全选、模考、薄弱点）
- 浏览器控制台错误与页面错误检查

`compat.mjs` 当前 **21 项断言**，用 `tests/fixtures/legacy/` 里的 V1.0 / V1.1.2 旧构建验证当前版本与旧存档互通。

## 产物

每次运行输出到 `tests/artifacts/<时间戳>/`（已 `.gitignore`）：

- `report.json` / `compat-report.json`
- 各用例截图；失败时额外保存 `FAIL-*.png`

## 隔离与边界

- 每个用例使用独立 browser context，并用 `addInitScript` 注入测试存档，不读写真实浏览器数据；
- `file://` 下本地文件共享 localStorage，所以每个用例都从干净 context 开始；
- 不修改 `dist/` 或旧版夹具；
- 截图只用于人工检查，不做像素级 baseline；字体/系统差异会影响截图；
- 浏览器测试不覆盖所有旧版/极端设备；真机微信、iOS 全屏等仍需人工确认；
- 首次准备需联网下载测试依赖；App 成品本身完全离线。

## 调试建议

- 用 `node tests/browser/run.mjs` 时观察 `## 用例名` 与 `✓/FAIL`；
- 失败截图和 `report.json` 在 `tests/artifacts/`；
- 需要临时脚本时请放 `tests/repro/`（已忽略），不要提交一次性脚本；
- 修改旧版夹具路径时同时更新 `run.mjs`、`compat.mjs` 与本文档。
