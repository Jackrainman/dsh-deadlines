# Security

这个插件会代替使用者登录学校平台，并把平台会话 Cookie 和可选的滴答清单 API 口令保存在本机：

- `~/.dsh/storages/dsh-deadlines/sessions.json`（0600）
- `~/.dsh/storages/dsh-deadlines/ticktick.json`（0600）
- `~/.dsh/storages/dsh-deadlines/manual.json`（0600）

这些文件不属于仓库，也不应该被提交、截图或贴到 issue 里。

## 报告问题

请通过 GitHub 仓库的 **Security → Report a vulnerability** 私下报告，不要在公开 issue 里放 Cookie、口令、学号或课程 ID。报告时只需要说明版本、平台、复现步骤和脱敏后的错误信息。

## 使用边界

- 插件只做登录、读取作业和可选的滴答单向同步；不会提交作业、交卷或调用平台提交接口。
- 平台自动化可能触发风控，使用者需要自行判断是否符合学校/平台条款。
- 本仓库不提供任何账号、Cookie 或 API 口令。
