# Gitee 镜像与国内入口同步清单（V2.6.0）

> 状态（2027-01-01）：**Gitee 镜像与发行版附件已上线**；当前 `main`/tags 与发行版为 **v2.5.3**（v2.5.2、v2.5.1、v2.5.0、v2.4.2 保留历史）；**V2.6.0 发布后同步**；**Gitee Pages 已下线（2024-05 起）不可用**，Gitee 只做 Git 镜像 + 发行版附件。腾讯云/EdgeOne 国内网页入口本轮暂缓，待账号/实名/域名/备案就绪后再评估。
>
> 仓库：<https://gitee.com/junbzg/qmdjb> · 当前发行版：<https://gitee.com/junbzg/qmdjb/releases/tag/v2.5.3> · 待同步：`v2.6.0` · 历史发行版：`v2.5.2` / `v2.5.1` / `v2.5.0` / `v2.4.2`
>
> 作者包：当前 **`qimo-dajiba-author-kit-V2.5.3.zip`**；V2.6.0 为 **`qimo-dajiba-author-kit-V2.6.0.zip`**（V2.4.2 起统一前缀，全课程通用；发布后同步）。

## 1. 当前状态

| 项 | 状态 |
|---|---|
| Gitee 仓库 `junbzg/qmdjb` | 公开；默认分支 `main`；`main` 与 tags（含 v2.5.3）已从 GitHub 镜像；**V2.6.0 待发布后同步** |
| 推送方式 | 维护者账户 SSH 公钥（`git@gitee.com:junbzg/qmdjb.git`）；另在本机 `~/.config/dajiba/gitee.env` 保存 token（不入库、不写进文档） |
| Gitee 发行版 `v2.5.3` | 当前发行版；5 个附件（全量/核心/作者包/`latest.json`/`registry.json`）已验证 HTTP 200、大小与 GitHub Release 一致 |
| Gitee 发行版 `v2.6.0` | **待同步**：V2.6.0 发布后创建并上传 5 个附件（full/core/作者包/`latest.json`/`registry.json`） |
| Gitee 发行版 `v2.5.2` / `v2.5.1` / `v2.5.0` / `v2.4.2` | 保留历史：v2.5.2 修行重叠；v2.5.1 修滚动/宽度；v2.5.0 功能基线；v2.4.2 上一稳定版 |
| Gitee Pages | 不可用；不提供在线网页 |
| 腾讯云 / EdgeOne | 本轮暂缓；需要账号实名、自定义域名与备案，默认项目域名只适合临时预览 |

**注意**：Gitee 发行版的 `latest.json` 下载地址仍指向 GitHub Pages；Gitee 仅作为**下载备选/镜像**，不改变 App 内更新源。App 内检查更新仍读取 GitHub Pages 的 `latest.json`。

## 2. 当前发行版资产（v2.5.3 已上线；v2.6.0 待同步）

| 附件 | 下载 |
|---|---|
| 全量 App | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.3/qimo-dajibaV2.5.3.html> |
| 核心 App | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.3/qimo-dajibaV2.5.3-core.html> |
| 作者包 | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.3/qimo-dajiba-author-kit-V2.5.3.zip> |
| 更新清单 | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.3/latest.json> |
| 课程 Registry | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.3/registry.json> |

GitHub Release 与 Gitee 附件同内容；精确大小/校验见 GitHub Release 或发布记录；课程包本体仍在仓库 `packs/`。

### 待同步：V2.6.0 附件（发布后）

| 附件 | 说明 |
|---|---|
| `qimo-dajibaV2.6.0.html` | 全量 App |
| `qimo-dajibaV2.6.0-core.html` | 核心 App |
| `qimo-dajiba-author-kit-V2.6.0.zip` | 作者包（全课程通用） |
| `latest.json` | 更新清单（版本 2.6.0；下载地址仍指向 GitHub Pages） |
| `registry.json` | 课程 Registry |

## 3. 后续版本同步流程

前置：本机已配置 Gitee 账户 SSH 公钥；`~/.config/dajiba/gitee.env` 存有 token（**不要提交到仓库或发到聊天**）。

```bash
git push git@gitee.com:junbzg/qmdjb.git main
git push git@gitee.com:junbzg/qmdjb.git --tags
bash tools/gitee_sync.sh --version 2.6.0
```

脚本读取 token，创建/复用发行版并上传 5 个附件；已存在附件跳过。Gitee 对不存在的 tag 可能返回 HTTP 200 + `null`，脚本已按“未找到”处理（V2.5.0 同步时修复）。

**同步验证**：Gitee `main` = GitHub `main`；tag 指向同一提交；发行版 5 个附件可下载、大小一致；README/LICENSE/NOTICE/作者包命名一致；不宣称 Gitee 有在线网页。

## 4. 国内网页入口（腾讯云/EdgeOne，本轮暂缓）

Gitee 无 Pages，国内在线网页入口只能另选静态托管（原计划 EdgeOne Pages）。本轮按用户决定暂缓：

1. 腾讯云账号 + 实名；若用自定义域名，需域名与工信部备案。
2. EdgeOne Pages 默认域名只有约 3 小时预览；不含中国大陆的加速区在大陆访问 401。长期国内访问基本必须绑定**已备案自定义域名**。参考 [EdgeOne Pages 域名管理](https://edgeone.cloud.tencent.com/pages/document/175191784523485184)、[Tencent EdgeOne 域名文档](https://edgeone.ai/document/175201428435140608)。
3. 部署方式：控制台 Git 仓库联动或上传 ZIP；或 EdgeOne CLI；需要维护者账号授权/登录。
4. 站点源：`dist/`（index.html 核心版、full.html 全量版、named full/core、manifest、图标、registry.json、latest.json、packs/、.nojekyll）。
5. 若上线：需单独构建一套 `SITE_BASE=国内域名` 的站点，并更新 README/发布说明；验证 200、图标/manifest、检查更新、下载直链。

**不在本项目范围**：替维护者注册账号、实名认证、购买域名/备案、代管 token。

## 5. 已完成记录

- 2026-12-31：Gitee 账户 SSH 公钥验证通过；DeployKey 只读，已改用账户公钥。
- 2026-12-31：推送 `main` 与 tags（`v1.0.0` … `v2.4.2`）；创建 v2.4.2 发行版并验证 5 附件。
- 2026-12-31：V2.5.0 发布；Gitee 发行版 `v2.5.0`（id `1551989`）5 附件验证。
- 2026-12-31：V2.5.1 发布；Gitee 发行版 `v2.5.1`（id `1553735`）5 附件验证（工作区滚动/宽度修复）。
- 2026-12-31：V2.5.3 发布；Gitee 发行版 `v2.5.3` 5 附件验证（工作区题干/元信息重叠修复）。
- 待办：V2.6.0 发布后同步 `main`/tags 与发行版 `v2.6.0`（5 个附件）；同步后在本节记录验证结果。
- 2026-12-31：腾讯云/EdgeOne 本轮暂缓，待账号/域名/备案后另开任务。
