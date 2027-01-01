# Gitee 镜像与国内入口同步清单（V2.8.0）

> 状态（2027-01-02）：**Gitee 镜像与发行版附件已上线**；当前 `main`/tags 与发行版为 **v2.8.0**（v2.7.0、v2.6.1、v2.6.0、v2.5.3、v2.5.2、v2.5.1、v2.5.0、v2.4.2 保留历史）；**Gitee Pages 已下线，不可用**，Gitee 只做 Git 镜像 + 发行版附件。腾讯云/EdgeOne 本轮暂缓。
>
> 仓库：<https://gitee.com/junbzg/qmdjb> · 当前发行版：<https://gitee.com/junbzg/qmdjb/releases/tag/v2.8.0> · 历史发行版：`v2.7.0` / `v2.6.1` / `v2.6.0` / `v2.5.3` / `v2.5.2` / `v2.5.1` / `v2.5.0` / `v2.4.2`
>
> 作者包：当前 **`qimo-dajiba-author-kit-V2.8.0.zip`**（全课程通用）。

## 1. 当前状态

| 项 | 状态 |
|---|---|
| Gitee 仓库 `junbzg/qmdjb` | 公开；默认分支 `main`；`main` 与 tags（含 v2.8.0）从 GitHub 镜像 |
| 推送方式 | 维护者账户 SSH 公钥（`git@gitee.com:junbzg/qmdjb.git`）；token 仅在本机 `~/.config/dajiba/gitee.env`（不入库、不写进文档） |
| Gitee 发行版 `v2.8.0` | 当前发行版（id `1559352`）；**10 个手动附件**已验证 HTTP 200：全量、核心、作者包、latest、registry + 5 个课程包 |
| 历史发行版 | v2.7.1（11 附件）、v2.7.0（Gitee 主源 + 11 附件）、v2.6.1（公式修复，5 附件）、v2.6.0（共用选择器/标签/筛选/卡片）、v2.5.3、v2.5.2、v2.5.1、v2.5.0、v2.4.2 |
| Gitee Pages | 不可用；不提供在线网页（在线版仍 GitHub Pages） |
| 腾讯云 / EdgeOne | 本轮暂缓；需要账号实名、自定义域名与备案 |

**App 更新/下载链路（V2.7.0 起）**：Gitee Release 为主源，GitHub Pages/Release 为自动兜底。

- 检查更新：Gitee Release `latest.json` → 失败回退 GitHub Pages `latest.json`。
- 全量/核心/作者包：Gitee Release 附件 → 失败回退 GitHub Pages / GitHub Release。
- 课程包/Registry：Gitee Release 附件 + `registry.json` → 失败回退 GitHub Pages。
- **Gitee raw 不进入任何 App 逻辑**：从 GitHub Pages 来源访问 Gitee raw 会 403/CORS 不可用；只用 Release 附件。

## 2. 当前发行版资产（v2.8.0，10 个手动附件）

| 附件 | 下载 |
|---|---|
| 全量 App | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/qimo-dajibaV2.8.0.html> |
| 核心 App | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/qimo-dajibaV2.8.0-core.html> |
| 作者包 | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/qimo-dajiba-author-kit-V2.8.0.zip> |
| 更新清单 latest.json | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/latest.json> |
| 课程 Registry | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/registry.json> |
| 官方包 · 工科数学分析（上） | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/math-analysis.qmb-bank.json> |
| 官方包 · 人工智能与计算科学 A | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/ai-cs-a.qmb-bank.json> |
| 官方包 · 习近平新时代…概论 | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/xigai.qmb-bank.json> |
| 官方包 · 启明杯 · 科技百科 | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/qmb.qmb-bank.json> |
| 社区包 · demo-course | <https://gitee.com/junbzg/qmdjb/releases/download/v2.8.0/demo-course.qmb-bank.json> |
| 社区包 · xigai-obj | <https://gitee.com/junbzg/qmdjb/releases/download/v2.7.1/xigai-obj.qmb-bank.json> |

GitHub Pages / GitHub Release 保留同名资产作兜底；精确字节与 SHA-256 以 Release 页面/校验记录为准。Gitee 附件最终跳转到 `foruda.gitee.com` 临时签名地址，分享请用发行版稳定链接。

## 3. 后续版本同步流程

```bash
git push git@gitee.com:junbzg/qmdjb.git main
git push git@gitee.com:junbzg/qmdjb.git --tags
bash tools/gitee_sync.sh --version 2.8.0
```

脚本读取本机 token，创建/复用发行版并上传 10 个附件；已存在附件跳过。Gitee 对不存在的 tag 可能返回 HTTP 200 + `null`，脚本已按“未找到”处理。

**同步验证**：Gitee `main` = GitHub `main`；tag 指向同一提交；10 个附件可下载、大小与 GitHub 同内容一致；README/LICENSE/NOTICE/作者包命名一致；不宣称 Gitee 有在线网页。

## 4. 国内网页入口（腾讯云/EdgeOne，本轮暂缓）

Gitee 无 Pages，国内在线网页入口只能另选静态托管。本轮暂缓；若以后做，需腾讯云账号+实名、已备案自定义域名，部署 `dist/` 全套站点，并单独构建 `SITE_BASE=国内域名` 的站点；验证 200、图标/manifest、检查更新、下载直链。参考 [EdgeOne Pages 域名管理](https://edgeone.cloud.tencent.com/pages/document/175191784523485184)、[Tencent EdgeOne 域名文档](https://edgeone.ai/document/175201428435140608)。

**不在本项目范围**：替维护者注册账号、实名认证、购买域名/备案、代管 token。

## 5. 已完成记录

- 2026-12-31：Gitee 账户 SSH 公钥验证；推送 `main` 与 tags（`v1.0.0` … `v2.4.2`）；V2.5.0–V2.5.3 发行版与 5 附件。
- 2027-01-01：V2.6.0 / V2.6.1 发布并同步 Gitee（id `1554960` / `1555435`）。
- 2027-01-01：V2.7.0 发布并同步 Gitee（id `1556095`，11 附件；真实 App 检查更新来源=Gitee、demo-course 从 Gitee 安装成功）。
- 2027-01-01：V2.7.1 发布；Gitee `main`/tags 推送，发行版 `v2.7.1`（id `1557498`）上传 11 个附件并验证 HTTP 200 / 大小一致；真实 App 检查更新来源=Gitee、最新 2.7.1。
- 2027-01-01：腾讯云/EdgeOne 本轮暂缓，待账号/域名/备案后另开任务。
- 2027-01-02：V2.8.0 发布；Gitee `main`/tags 推送，发行版 `v2.8.0`（id `1559352`）上传 10 个附件并验证 HTTP 200 / latest 版本 2.8.0；真实 App 检查更新来源=Gitee。
