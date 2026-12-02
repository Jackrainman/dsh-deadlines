# Contributing

## 开发

- Node.js 20+，DSH 0.2.x。
- 不引入运行时依赖；插件通过 DSH 的 Host/Client API 工作。
- 运行全部离线测试：

```bash
npm test
```

也可以单独跑：

```bash
node tests/adapters.test.mjs
node tests/ticktick.test.mjs
node tools/test-host.mjs
```

## 不要提交

- `~/.dsh/storages/dsh-deadlines/` 下的会话、快照、手动任务、滴答口令。
- `research/` 下的平台登录调研记录（已在 `.gitignore` 中）。
- 任何 Cookie、API 口令、学号、真实课程 ID、手机号或带个人信息的截图。

提交前可以自查：

```bash
git status --short
git grep -n -I -E 'sessionid=|csrftoken=|Authorization: Bearer|password\\s*='
```

## 适配器约定

- 只读取作业与截止时间；不调用平台的提交、交卷、确认接口。
- 新增平台时，把登录方式、抓取字段、失败文案和 fixture 一起补上。
- 测试 fixture 使用合成课程名/ID，不要复制真实账号数据。
