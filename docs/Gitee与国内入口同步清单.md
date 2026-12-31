# Gitee 镜像与国内入口同步清单（V2.5.1）

> 状态（2026-12-31）：**Gitee 镜像与发行版附件已上线**；当前 `main`/tags 与发行版为 **v2.5.1**（v2.5.0、v2.4.2 保留历史）；**Gitee Pages 已下线（2024-05 起）不可用**，Gitee 只做 Git 镜像 + 发行版附件。腾讯云/EdgeOne 国内网页入口本轮暂缓，待账号/实名/域名/备案就绪后再评估。
>
> 仓库：<https://gitee.com/junbzg/qmdjb> · 当前发行版：<https://gitee.com/junbzg/qmdjb/releases/tag/v2.5.1> · 历史发行版：<https://gitee.com/junbzg/qmdjb/releases/tag/v2.5.0>、<https://gitee.com/junbzg/qmdjb/releases/tag/v2.4.2>
>
> 作者包资产：**V2.4.2 起统一为 `qimo-dajiba-author-kit-*`**（全课程通用；与 App 资产同前缀）；当前为 **`qimo-dajiba-author-kit-V2.5.1.zip`**。V2.2 的 `math-analysis-author-kit-*` 只适用于当时；V2.4.1 旧名已更正为 `qimo-dajiba-author-kit-V2.4.1.zip`；V2.4.0 历史旧名保留。

## 1. 当前状态（2026-12-31 已验证）

| 项 | 状态 |
|---|---|
| Gitee 仓库 `junbzg/qmdjb` | 公开；默认分支 `main`；`main` 与 tags（含 v2.5.1）已从 GitHub 镜像 |
| 推送方式 | 维护者账户 SSH 公钥（`git@gitee.com:junbzg/qmdjb.git`）；另在本机 `~/.config/dajiba/gitee.env` 保存 Gitee token（不入库、不写进文档） |
| Gitee 发行版 `v2.5.1` | 已创建（标题「期末大绩霸 V2.5.1」），5 个附件已验证 HTTP 200；当前发行版 |
| Gitee 发行版 `v2.5.0` / `v2.4.2` | 保留历史：v2.5.0 为功能基线版（含工作区滚动/宽度问题），v2.4.2 为上一稳定版 |
| Gitee Pages | 不可用；不提供在线网页 |
| 腾讯云 / EdgeOne | 本轮暂缓；需要账号实名、自定义域名与备案，默认项目域名只适合临时预览 |

**注意**：Gitee 发行版的 `latest.json` 下载地址仍指向 GitHub Pages（v2.5.1 / v2.5.0 / v2.4.2 均如此）；Gitee 仅作为**下载备选/镜像**，不改变 App 内更新源。App 内检查更新仍读取 GitHub Pages 的 `latest.json`。

## 2. Gitee 发行版资产（当前 v2.5.1；v2.5.0 / v2.4.2 历史保留）

| 附件 | 大小 | 下载 |
|---|---|---|
| 全量 App | 4,976,963 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.1/qimo-dajibaV2.5.1.html> |
| 核心 App | 4,619,285 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.1/qimo-dajibaV2.5.1-core.html> |
| 作者包 | 约 56 KB（以 Release 实测为准） | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.1/qimo-dajiba-author-kit-V2.5.1.zip> |
| 更新清单 | 926 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.1/latest.json> |
| 课程 Registry | 5,219 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.1/registry.json> |

GitHub v2.5.1 资产与 Gitee 附件同内容（大小逐项一致，2026-12-31 验证 HTTP 200）；SHA-256 见 GitHub Release / 发布校验记录。课程包本体仍在仓库 `packs/`，Gitee 镜像同步后可直接访问。

<details><summary>历史：v2.5.0 附件（功能基线版；工作区滚动/宽度问题已在 v2.5.1 修复）</summary>

| 附件 | 大小 | 下载 |
|---|---|---|
| 全量 App | 4,976,660 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.0/qimo-dajibaV2.5.0.html> |
| 核心 App | 4,618,982 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.0/qimo-dajibaV2.5.0-core.html> |
| 作者包 | 56,072 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.0/qimo-dajiba-author-kit-V2.5.0.zip> |
| 更新清单 | 968 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.0/latest.json> |
| 课程 Registry | 5,219 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.5.0/registry.json> |

</details>

<details><summary>历史：v2.4.2 附件</summary>

| 附件 | 大小 | 下载 |
|---|---|---|
| 全量 App | 4,950,470 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.4.2/qimo-dajibaV2.4.2.html> |
| 核心 App | 4,592,792 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.4.2/qimo-dajibaV2.4.2-core.html> |
| 作者包 | 56,014 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.4.2/qimo-dajiba-author-kit-V2.4.2.zip> |
| 更新清单 | 861 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.4.2/latest.json> |
| 课程 Registry | 5,219 B | <https://gitee.com/junbzg/qmdjb/releases/download/v2.4.2/registry.json> |

</details>

## 3. 后续版本同步流程

前置：本机已配置 Gitee 账户 SSH 公钥；`~/.config/dajiba/gitee.env` 存有 Gitee token（供 API 创建发行版/上传附件；**不要提交到仓库或发到聊天**）。

```bash
# 1) 在干净的 main（已合并并打好 tag）上，先推送 Git 镜像
git push git@gitee.com:junbzg/qmdjb.git main
git push git@gitee.com:junbzg/qmdjb.git --tags

# 2) 用 GitHub Release 的同一批资产创建 Gitee 发行版并上传附件
#    脚本会读取 ~/.config/dajiba/gitee.env 的 token；
#    若发行版已存在则复用，附件已存在则跳过。
bash tools/gitee_sync.sh --version 2.5.1
```

脚本/流程不会自动：上传未经确认的版本、改写已公开历史、推送未合并分支、部署 EdgeOne。Gitee 单文件 50 MB / 附件 100 MB / 仓库 500 MB；当前资产远低于限制。

**同步验证**：

- Gitee `main` 顶端 = GitHub `main` 顶端；tag 指向同一提交；
- Gitee 发行版 `vX.Y.Z` 的 5 个附件可下载，大小与 GitHub Release 一致；
- README / LICENSE / NOTICE / 作者包命名与 GitHub 一致；
- Gitee 仅镜像/附件，不在 README 宣称 Gitee 有在线网页。

## 4. 国内网页入口（腾讯云/EdgeOne，本轮暂缓）

Gitee 无 Pages，国内在线网页入口只能另选静态托管（原计划 EdgeOne Pages）。本轮按用户决定暂缓，原因/前置条件记录如下：

1. 腾讯云账号 + 实名；若用自定义域名，需域名与工信部备案。
2. EdgeOne Pages 在中国大陆/全球含大陆加速区下，项目默认域名只有约 3 小时预览（超时 401）；不含中国大陆的加速区在中国大陆访问 401。要长期国内访问，基本必须绑定**已备案自定义域名**。参考 [EdgeOne Pages 域名管理](https://edgeone.cloud.tencent.com/pages/document/175191784523485184)、[Tencent EdgeOne 域名文档](https://edgeone.ai/document/175201428435140608)。
3. 部署方式：控制台 Git 仓库联动（Gitee/GitHub）或上传 ZIP；或 EdgeOne CLI 登录后部署。需要维护者账号授权/登录。
4. 站点源：`dist/`（index.html 核心版、full.html 全量版、named full/core、manifest、图标、registry.json、latest.json、packs/、.nojekyll）。
5. 若上线：需要单独构建一套 `SITE_BASE=国内域名` 的站点（否则 App 的更新/下载仍走 GitHub Pages），并同步更新 README/发布说明；验证 200、图标/manifest、App 内检查更新、下载直链。

**不在本项目范围**：替维护者注册账号、实名认证、购买域名/备案、代管 token。

## 5. 已完成记录

- 2026-12-31：Gitee 账户 SSH 公钥验证通过（`Hi JunBzG(@junbzg)`）；DeployKey 仅支持只读，已改用账户公钥。
- 2026-12-31：推送 `main` 与 tags（`v1.0.0` … `v2.4.2`）；Gitee `main` 与 GitHub `main` 同步。
- 2026-12-31：创建 Gitee 发行版 `v2.4.2`，上传 5 个附件并验证 HTTP 200 / 大小一致。
- 2026-12-31：V2.5.0 发布；Gitee `main`/tags 推送，创建发行版 `v2.5.0`（id `1551989`），5 个附件验证通过。
- 2026-12-31：V2.5.1 发布；Gitee `main`/tags 推送，创建发行版 `v2.5.1`，上传 5 个附件并验证 HTTP 200 / 大小一致。
- 2026-12-31：修复 `gitee_sync.sh`：Gitee 对不存在的 tag 可能返回 HTTP 200 + `null`，按“未找到”处理后再创建发行版。
- 2026-12-31：腾讯云/EdgeOne 本轮暂缓，待账号/域名/备案后另开任务。
