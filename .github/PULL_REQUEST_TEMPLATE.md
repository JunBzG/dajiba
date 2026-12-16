## 这个 PR 做了什么

<!-- 用 1–3 句话说明改动；关联 Issue 请写 Fixes #N -->

## 类型

- [ ] Bug 修复
- [ ] 新功能 / 体验改进
- [ ] 题库/解析修改
- [ ] 文档
- [ ] 测试 / CI / 构建

## 测试与验证

<!-- 列出实际执行的命令与结果；UI 改动请附截图（360px / 深色如适用） -->

```bash
python3 tools/validate_course.py --all
node tools/smoke2.mjs dist/期末大绩霸V1.3.0.html
node tests/browser/run.mjs
node tests/browser/compat.mjs
```

- [ ] 已在本地构建并验证
- [ ] 已补充/更新相关测试（或说明为什么不需要）
- [ ] 已更新相关文档 / CHANGELOG（如适用）

## 边界检查

- [ ] 不引入联网、账号、远程资源、数据上报
- [ ] 未修改构建产物 `dist/`，未提交原始 PDF/课件/用户数据
- [ ] 未破坏存档兼容；如改存档格式，已加迁移与兼容测试
- [ ] 新题已写 `source`，未提交无权使用的内容
- [ ] 未包含个人路径、token、私人存档或他人隐私

## 截图（UI 改动）

<!-- 前 / 后；360px 与深色模式如适用 -->
