# dsh-deadlines

在 DSH 左侧边栏加一行「作业截止」，点开是一个按截止时间排序的整页时间线，覆盖学习通、雨课堂、智慧树（AI 课程）、头歌。

- 页面：今天 / 明天 / 本周 / 更晚 / 已截止 / 截止时间未知 分组，倒计时、提交状态、点标题直达提交页；四张平台卡片显示登录与抓取状态，超过 30 天的已截止默认收起。
- 筛选：时间线上方「全部 / 未完成 / 已完成」三个筛选，带条数；选择会记在本机。状态未知的作业只出现在「全部」，筛选时页面会提示还有多少条未知。
- 手动任务：页面右上角「添加任务」或「手动添加」卡片可以补一条平台里没有的作业；平台固定显示「手动添加」，科目不填存成「未知」，截止时间可空（空则归到「截止时间未知」）。本地任务可以删除，刷新平台数据不会把它冲掉。
- 雨课堂提交状态：从学习进度接口 `schedule` 的 `leaf_schedules[leafId].status` 读取；`3/4/5` 为已提交（待批改 / 部分批改 / 已批改），`1/2` 为未提交（未开始 / 进行中）。`done == total` 只代表题答完了，不代表已交。
- 登录：扫码、手机号密码、手机号短信码三种方式按平台能力出现（对话框内 tab 切换）；会话只存本机（`~/.dsh/storages/dsh-deadlines/sessions.json`，0600），密码不落盘。
- 滴答清单（可选，只推不拉）：页面底部的「滴答清单」条粘贴网页版 **API 口令**，点「同步未交作业」把未交、未截止的作业（含手动任务）写成滴答任务（自动建清单「作业截止」）；按作业 ID 去重，改期只更新截止时间，标题相同且平台一致的旧任务会被认领，不重复建；不删除、不自动完成，也不回读滴答的完成状态。
- 主题：只用 DSH 的 `--dsw-alias-*` token 与 `--dsw-radius-*`，浅色/深色自动跟随。
- 时区：平台返回的日期统一按北京时间（UTC+8）解析，不跟随运行机器的时区。
- 刷新：Host 每 30 分钟后台抓一次（可配），页面打开时读快照、每 60 秒刷一次视图。
- 失败：单平台失败不影响其他平台，保留上次数据并标红；抓取不完整不清空。

## 安装

要求 DSH 0.2.x、Node.js 20+。

图形界面：DSH → **插件** → **添加插件**，选择本目录，或填 GitHub 仓库地址。

命令行（`dsh web`）：

```bash
dsh plugin --profile web add github:Jackrainman/dsh-deadlines
```

本地开发目录：

```bash
dsh plugin --profile web add /path/to/dsh-deadlines
```

桌面端的 profile 由桌面应用管理，CLI 不能直接操作，请用图形界面安装。

## 目录

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host 入口：注册 `/dsh-deadlines/api/*` 与定时刷新，路由体按 mtime 动态导入 |
| `lib/host.js` | Host 实现：路由、登录编排、快照、会话与手动任务存储（改动不用重启） |
| `lib/adapters/*.js` | 四个平台的登录方式与抓取 |
| `lib/ticktick.js` | 滴答清单单向同步：口令存储、Open API 客户端、去重与推送 |
| `lib/qr.js` | 雨课堂二维码内容需要本地渲染，这里是一个零依赖 QR 编码器（已用 jsQR 反向验证） |
| `lib/http.js` `lib/crypto.js` | 请求与 Cookie 累积、智慧树 AES 信封 |
| `client.js` | 浏览器端页面（侧栏入口 + `main` 整页 + 登录对话框 + 滴答清单对话框） |
| `tests/adapters.test.mjs` | 30 项解析测试，全部离线（按真实响应结构构造的合成 fixture） |
| `tests/ticktick.test.mjs` | 16 项滴答同步测试，全部离线（假 fetch + 临时配置） |
| `tools/test-host.mjs` | 路由/守卫/登录方式自检，`--live` 会真的建一次扫码会话 |
| `tools/verify-live.mjs` | 用已保存的会话直接跑四个适配器，核对真实数据（不打印 Cookie） |

## 自检

```bash
npm test                             # 下面三组一起跑
node tests/adapters.test.mjs
node tests/ticktick.test.mjs
node tools/test-host.mjs
node tools/verify-live.mjs           # 需要先登录过
```

## 安全

插件会处理平台 Cookie 和可选的滴答口令，详见 [SECURITY.md](SECURITY.md)。这些数据只存在本机 `~/.dsh/storages/dsh-deadlines/`，不属于仓库。

## 贡献

开发、测试和脱敏约定见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 已知限制

见 [docs/DETAIL.md](docs/DETAIL.md)。
