/**
 * dsh-deadlines — browser half.
 *
 * One left-sidebar entry and one full-page timeline. All data comes from this
 * package's Host routes; the browser never sees a platform cookie.
 */
window.__ModuleLoader__.load({
  id: 'dsh-deadlines',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const PANEL_ID = 'deadlines'
    const API = '/dsh-deadlines/api'
    const NS = 'deadlines'
    const FILTER_KEY = 'dsh-deadlines.filter'

    const DICT = {
      zh: {
        nav: '作业截止',
        title: '作业截止',
        subtitle: '学习通、雨课堂、智慧树、头歌的作业与截止时间',
        refresh: '刷新',
        refreshing: '刷新中',
        updated: '更新于',
        never: '还没有数据',
        unsubmitted: '未交',
        submitted: '已交',
        unknown: '未知',
        today: '今天',
        tomorrow: '明天',
        thisWeek: '本周',
        later: '更晚',
        overdue: '已截止',
        noDeadline: '截止时间未知',
        empty: '还没有作业数据',
        emptyHint: '先在上面登录平台，再点刷新。',
        login: '登录',
        signOut: '退出',
        close: '关闭',
        signInTitle: '登录',
        tabQr: '扫码',
        tabPassword: '账号密码',
        tabSms: '手机验证码',
        scanHint: '请用对应手机 App 扫码',
        waiting: '等待扫码…',
        scanned: '已扫码，请在手机上确认',
        expired: '二维码已过期',
        starting: '正在获取二维码…',
        account: '账号',
        accountHint: '手机号或学号',
        password: '密码',
        phone: '手机号',
        code: '验证码',
        sendCode: '获取验证码',
        sending: '发送中',
        resend: '重新获取',
        verifying: '登录中…',
        submit: '登录',
        localOnly: '登录凭据只保存在本机，不会上传。',
        unsupported: '该平台暂不支持这种登录方式',
        smsManualHint: '验证码需要你在平台 App 里获取后填进来。',
        disconnected: '未登录',
        needsLogin: '登录已失效',
        error: '抓取失败',
        idle: '未刷新',
        ok: '已登录',
        count: '条',
        remainingPrefix: '剩',
        overduePrefix: '已截止',
        days: '天',
        hours: '小时',
        minutes: '分钟',
        justNow: '刚刚',
        showOld: '显示更早的已截止',
        hideOld: '收起更早的已截止',
        olderCount: '还有 {n} 条更早的已截止',
        noAssignments: '没有作业',
        inDays: '剩 {n} 天',
        ttName: '滴答清单',
        ttConnected: '已连接',
        ttDisconnected: '未连接',
        ttHint: '把未交作业写成滴答任务，借它提醒',
        ttConnect: '连接',
        ttDisconnect: '断开',
        ttSync: '同步未交作业',
        ttSyncing: '同步中',
        ttDialogTitle: '连接滴答清单',
        ttIntro: '在滴答清单网页版「设置 → 账户与安全 → API 口令」创建口令，粘贴到这里。',
        ttOpenSite: '打开滴答清单',
        ttRegion: '区域',
        ttRegionCn: '国内版',
        ttRegionIntl: '国际版',
        ttToken: 'API 口令',
        ttTokenPh: '粘贴口令',
        ttSave: '连接',
        ttSaving: '验证中…',
        ttLocalOnly: '口令只保存在本机，接口只回后四位。',
        ttSynced: '已同步 {n} 条',
        ttNever: '还没同步过',
        ttProject: '清单',
        ttSyncOk: '新建 {a} · 更新 {b} · 已有 {c}',
        ttSyncPast: ' · 已截止 {n} 条未写入',
        ttSyncFail: '同步失败',
        ttLastSync: '上次同步',
        ttCancel: '取消',
        addManual: '添加任务',
        manualName: '手动添加',
        manualState: '本地',
        manualHint: '补一条平台里没有的作业',
        manualDialogTitle: '添加任务',
        manualTitle: '任务标题',
        manualTitlePh: '例如：实验报告 3',
        manualCourse: '科目',
        manualCoursePh: '不填默认「未知」',
        manualDeadline: '截止时间',
        manualDeadlineHint: '不填则归到「截止时间未知」',
        manualSave: '添加',
        manualSaving: '添加中…',
        manualCancel: '取消',
        manualTitleRequired: '请填写任务标题',
        manualDeadlineInvalid: '截止时间格式不正确',
        manualDelete: '删除',
        manualDeleteConfirm: '删除这条手动任务？',
        manualLocalNote: '只保存在本机。',
        filterLabel: '筛选',
        filterAll: '全部',
        filterOpen: '未完成',
        filterDone: '已完成',
        filterEmpty: '没有符合条件的作业',
        filterEmptyHint: '切换上面的筛选，或点刷新。',
        filterUnknownHint: '另有 {n} 条状态未知，切到「全部」查看。',
      },
      en: {
        nav: 'Deadlines',
        title: 'Deadlines',
        subtitle: 'Assignments and due dates across Chaoxing, Yuketang, Zhihuishu and Educoder',
        refresh: 'Refresh',
        refreshing: 'Refreshing',
        updated: 'Updated',
        never: 'No data yet',
        unsubmitted: 'Open',
        submitted: 'Done',
        unknown: 'Unknown',
        today: 'Today',
        tomorrow: 'Tomorrow',
        thisWeek: 'This week',
        later: 'Later',
        overdue: 'Overdue',
        noDeadline: 'No due date',
        empty: 'No assignments yet',
        emptyHint: 'Sign in to a platform above, then refresh.',
        login: 'Sign in',
        signOut: 'Sign out',
        close: 'Close',
        signInTitle: 'Sign in',
        tabQr: 'QR code',
        tabPassword: 'Password',
        tabSms: 'SMS code',
        scanHint: 'Scan with the matching mobile app',
        waiting: 'Waiting for scan…',
        scanned: 'Scanned, confirm on your phone',
        expired: 'QR code expired',
        starting: 'Getting the QR code…',
        account: 'Account',
        accountHint: 'Phone or student ID',
        password: 'Password',
        phone: 'Phone',
        code: 'Code',
        sendCode: 'Send code',
        sending: 'Sending',
        resend: 'Resend',
        verifying: 'Signing in…',
        submit: 'Sign in',
        localOnly: 'Credentials stay on this machine.',
        unsupported: 'This platform does not support that method',
        smsManualHint: 'Get the code in the platform app, then paste it here.',
        disconnected: 'Not signed in',
        needsLogin: 'Sign in again',
        error: 'Fetch failed',
        idle: 'Not refreshed',
        ok: 'Signed in',
        count: '',
        remainingPrefix: 'in ',
        overduePrefix: 'overdue ',
        days: 'd',
        hours: 'h',
        minutes: 'm',
        justNow: 'just now',
        showOld: 'Show older',
        hideOld: 'Hide older',
        olderCount: '{n} older assignments',
        noAssignments: 'No assignments',
        inDays: 'in {n} days',
        ttName: 'TickTick',
        ttConnected: 'Connected',
        ttDisconnected: 'Not connected',
        ttHint: 'Push open assignments as TickTick tasks for reminders',
        ttConnect: 'Connect',
        ttDisconnect: 'Disconnect',
        ttSync: 'Sync open work',
        ttSyncing: 'Syncing',
        ttDialogTitle: 'Connect TickTick',
        ttIntro: 'Create an API token in the TickTick web app (Settings → Account & Security → API Token), then paste it here.',
        ttOpenSite: 'Open TickTick',
        ttRegion: 'Region',
        ttRegionCn: 'Dida365 (CN)',
        ttRegionIntl: 'TickTick (intl)',
        ttToken: 'API token',
        ttTokenPh: 'Paste token',
        ttSave: 'Connect',
        ttSaving: 'Checking…',
        ttLocalOnly: 'The token stays on this machine; the API only returns its last four characters.',
        ttSynced: '{n} synced',
        ttNever: 'Never synced',
        ttProject: 'List',
        ttSyncOk: 'Created {a} · Updated {b} · Existing {c}',
        ttSyncPast: ' · {n} overdue skipped',
        ttSyncFail: 'Sync failed',
        ttLastSync: 'Last sync',
        ttCancel: 'Cancel',
        addManual: 'Add task',
        manualName: 'Manual',
        manualState: 'Local',
        manualHint: 'Add an assignment the platforms missed',
        manualDialogTitle: 'Add task',
        manualTitle: 'Title',
        manualTitlePh: 'e.g. Lab report 3',
        manualCourse: 'Subject',
        manualCoursePh: 'Defaults to “Unknown”',
        manualDeadline: 'Due',
        manualDeadlineHint: 'Leave empty to keep it under “No due date”',
        manualSave: 'Add',
        manualSaving: 'Adding…',
        manualCancel: 'Cancel',
        manualTitleRequired: 'Enter a title',
        manualDeadlineInvalid: 'Invalid due date',
        manualDelete: 'Delete',
        manualDeleteConfirm: 'Delete this manual task?',
        manualLocalNote: 'Stored on this machine only.',
        filterLabel: 'Filter',
        filterAll: 'All',
        filterOpen: 'Open',
        filterDone: 'Done',
        filterEmpty: 'No matching assignments',
        filterEmptyHint: 'Switch the filter above, or refresh.',
        filterUnknownHint: '{n} more have unknown status; switch to All.',
      },
    }

    const PLATFORM_COLORS = {
      chaoxing: 'var(--dsw-static-blue-500)',
      yuketang: 'var(--dsw-static-amber-500)',
      zhihuishu: 'var(--dsw-static-green-500)',
      educoder: 'var(--dsw-static-violet-600)',
      manual: 'var(--dsw-alias-label-tertiary)',
    }

    const CSS = `
.dl-page{display:flex;flex-direction:column;height:100%;box-sizing:border-box;padding:0 clamp(20px,4vw,48px);
  color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);font-size:13px;line-height:20px}
.dl-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:16px;
  width:100%;max-width:960px;margin:0 auto;padding:28px 0 16px;box-sizing:border-box}
.dl-head-copy{min-width:0}
.dl-title{margin:0;font-size:20px;line-height:28px;font-weight:500}
.dl-sub{margin:4px 0 0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dl-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;min-height:32px}
.dl-updated{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dl-body{flex:1;min-height:0;overflow-y:auto;padding-bottom:48px;box-sizing:border-box}
.dl-stack{display:flex;flex-direction:column;gap:24px;width:100%;max-width:960px;margin:0 auto}

.dl-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(212px,1fr));gap:8px}
.dl-card{display:flex;flex-direction:column;gap:6px;box-sizing:border-box;padding:12px 14px;
  border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dl-card-row{display:flex;align-items:center;gap:8px;min-width:0;min-height:20px}
.dl-grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dl-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-caption)}
.dl-card-name{font-size:13px;line-height:20px;font-weight:500}
.dl-card-state{flex:none;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dl-card-meta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dl-card-note{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary);overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}

.dl-group + .dl-group{margin-top:24px}
.dl-group-head{display:flex;align-items:baseline;gap:8px;padding:0 2px 6px;
  font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dl-group-count{font-size:12px;line-height:18px;font-weight:400;color:var(--dsw-alias-label-tertiary)}
.dl-row{display:grid;grid-template-columns:80px minmax(0,1fr) auto 52px;align-items:center;column-gap:14px;
  padding:8px 8px;border-radius:var(--dsw-radius-sm)}
@media (hover:hover){.dl-row:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dl-plat{display:flex;align-items:center;gap:6px;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dl-plat span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dl-main{min-width:0}
.dl-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);
  text-decoration:none;font-size:13.5px;line-height:20px}
.dl-name:hover{text-decoration:underline;text-underline-offset:2px}
.dl-course{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.dl-due{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.dl-due b{display:block;font-weight:400;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}
.dl-due span{display:block;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.dl-due[data-over="1"] b,.dl-due[data-over="1"] span{color:var(--dsw-alias-state-error-primary)}
.dl-due[data-soon="1"] span{color:var(--dsw-alias-state-warn-primary)}
.dl-status{text-align:right;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dl-status[data-s="unsubmitted"]{color:var(--dsw-alias-state-warn-primary)}
.dl-status[data-s="submitted"]{color:var(--dsw-alias-state-success-primary)}
.dl-delete{display:block;margin-left:auto;margin-top:1px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-caption)}
@media (hover:hover){.dl-delete:hover{color:var(--dsw-alias-state-error-primary)}}

.dl-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;
  min-height:200px;padding:32px 24px;border:0.5px dashed var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl);
  color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:20px;text-align:center}
.dl-empty b{font-weight:500;color:var(--dsw-alias-label-secondary)}

.dl-btn{box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;gap:6px;
  height:32px;padding:0 14px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);
  background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;
  white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,border-color 120ms ease,opacity 120ms ease}
@media (hover:hover){.dl-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dl-btn:disabled{opacity:.5;cursor:default}
.dl-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.dl-btn[data-variant="primary"]{height:36px;padding:0 16px;border-color:transparent;font-size:14px;font-weight:500;
  background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
@media (hover:hover){.dl-btn[data-variant="primary"]:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}
.dl-link{border:0;padding:0;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;
  line-height:18px;cursor:pointer}
@media (hover:hover){.dl-link:hover{color:var(--dsw-alias-label-primary);text-decoration:underline;text-underline-offset:2px}}
.dl-link:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}

.dl-backdrop{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;
  padding:24px;box-sizing:border-box;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.24))}
.dl-dialog{box-sizing:border-box;display:flex;flex-direction:column;gap:16px;width:min(420px,100%);
  max-height:calc(100vh - 48px);overflow-y:auto;padding:22px 24px 20px;border:0.5px solid var(--dsw-alias-border-l3);
  border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);
  box-shadow:var(--dsw-elevation-panel,0 3px 8px rgba(0,0,0,.08))}
.dl-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dl-dialog-title{display:flex;align-items:center;gap:8px;margin:0;font-size:16px;line-height:24px;font-weight:500}
.dl-close{box-sizing:border-box;display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;
  padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer}
@media (hover:hover){.dl-close:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dl-close:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.dl-tabs{display:flex;flex-wrap:wrap;gap:6px}
.dl-filterbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dl-filter{display:inline-flex;align-items:center;gap:6px}
.dl-filter-count{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.dl-filter[data-on="1"] .dl-filter-count{color:inherit;opacity:.8}
.dl-filter-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dl-tab{box-sizing:border-box;height:28px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l4);
  border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;
  font-size:13px;line-height:18px;cursor:pointer}
@media (hover:hover){.dl-tab:hover:not([data-on="1"]){background:var(--dsw-alias-interactive-bg-hover)}}
.dl-tab[data-on="1"]{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.dl-tab:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.dl-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dl-label{font-size:12px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.dl-input{box-sizing:border-box;width:100%;height:36px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l4);
  border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);
  font:inherit;font-size:14px;line-height:22px}
.dl-input::placeholder{color:var(--dsw-alias-label-caption)}
.dl-input:focus{outline:none;border-color:var(--dsw-alias-state-business-primary)}
.dl-inline{display:flex;align-items:flex-end;gap:8px;min-width:0}
.dl-inline .dl-field{flex:1}
.dl-qr{display:flex;flex-direction:column;align-items:center;gap:10px;padding:2px 0}
.dl-qr img{width:148px;height:148px;box-sizing:content-box;padding:6px;border-radius:var(--dsw-radius-md);
  background:#fff;border:0.5px solid var(--dsw-alias-border-l2)}
.dl-qr-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);text-align:center;min-height:18px}
.dl-error{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.dl-dialog-foot{display:flex;align-items:center;justify-content:space-between;gap:12px}
.dl-dialog-actions{display:flex;align-items:center;gap:8px}
.dl-note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dl-note a{color:var(--dsw-alias-state-business-primary);text-decoration:none}
@media (hover:hover){.dl-note a:hover{text-decoration:underline}}
.dl-card-actions{display:flex;align-items:center;gap:8px;flex:none}
.dl-token{font-family:var(--dsw-font-family);letter-spacing:0}
.dl-tick{grid-column:1/-1;flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:10px 14px}
.dl-tick .dl-card-row{flex:1 1 auto;gap:10px}
.dl-tick .dl-card-note{flex-basis:100%}
@media (max-width:820px){
  .dl-row{grid-template-columns:minmax(0,1fr) auto 48px;column-gap:10px}
  .dl-plat{display:none}
  .dl-head{padding-top:20px}
}
`

    /* ------------------------------------------------------------ helpers */

    function plural(locale, count) {
      return locale === 'zh' ? `${count} 条` : `${count}`
    }

    function fill(template, values) {
      return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''))
    }

    function formatDateTime(iso, locale) {
      if (!iso) return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const sameYear = date.getFullYear() === new Date().getFullYear()
      return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
        month: '2-digit',
        day: '2-digit',
        ...(sameYear ? {} : { year: 'numeric' }),
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date)
    }

    function dayKey(date) {
      return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
    }

    function dueText(iso, locale, t) {
      if (!iso) return ''
      const date = new Date(iso)
      const diff = date.getTime() - Date.now()
      const abs = Math.abs(diff)
      const unit = (value, key) => `${value}${t(key)}`
      let text
      if (abs < 3_600_000) text = unit(Math.max(1, Math.round(abs / 60_000)), 'minutes')
      else if (abs < 86_400_000) text = unit(Math.round(abs / 3_600_000), 'hours')
      else text = unit(Math.round(abs / 86_400_000), 'days')
      return diff >= 0 ? `${t('remainingPrefix')}${text}` : `${t('overduePrefix')}${text}`
    }

    function groupOf(item) {
      if (!item.deadline) return 'unknown'
      const date = new Date(item.deadline)
      const now = new Date()
      if (date.getTime() < now.getTime()) return 'overdue'
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      if (dayKey(date) === dayKey(now)) return 'today'
      const tomorrow = new Date(start.getTime() + 86_400_000)
      if (dayKey(date) === dayKey(tomorrow)) return 'tomorrow'
      if (date.getTime() < start.getTime() + 7 * 86_400_000) return 'thisWeek'
      return 'later'
    }

    /** 只用状态精确匹配：unknown 不冒充未完成，也不冒充已完成。 */
    function matchesFilter(item, filter) {
      if (filter === 'open') return item.status === 'unsubmitted'
      if (filter === 'done') return item.status === 'submitted'
      return true
    }

    async function api(path, body) {
      const options =
        body === undefined
          ? { method: 'GET' }
          : {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            }
      const response = await fetch(`${API}${path}`, options)
      const text = await response.text()
      let data = null
      try {
        data = JSON.parse(text)
      } catch {
        throw new Error(`HTTP ${response.status}`)
      }
      if (!response.ok) throw new Error(data?.error ?? `HTTP ${response.status}`)
      return data
    }

    function stateKey(platform) {
      if (platform.state === 'ok') return 'ok'
      if (platform.state === 'idle') return 'idle'
      if (platform.state === 'needs_login') return 'needsLogin'
      if (platform.state === 'error') return 'error'
      return 'disconnected'
    }

    function dotColor(platform) {
      if (platform.state === 'ok') return 'var(--dsw-alias-state-success-primary)'
      if (platform.state === 'needs_login' || platform.state === 'error') return 'var(--dsw-alias-state-error-primary)'
      if (platform.state === 'idle') return 'var(--dsw-alias-state-warn-primary)'
      return 'var(--dsw-alias-label-caption)'
    }

    function platformName(id, t) {
      return {
        chaoxing: '学习通',
        yuketang: '雨课堂',
        zhihuishu: '智慧树',
        educoder: '头歌',
        manual: t ? t('manualName') : '手动添加',
      }[id] ?? id
    }

    const METHOD_TAB = { qr: 'tabQr', password: 'tabPassword', sms: 'tabSms' }

    /* --------------------------------------------------------------- page */

    function Panel({ ctx }) {
      const locale = ctx.locale.useLocale ? ctx.locale.useLocale() : 'zh'
      const t = useCallback((key) => ctx.locale.bind(NS)(key), [ctx])
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)

      const [dialog, setDialog] = useState(null)
      const [showOld, setShowOld] = useState(false)

      const [ticktick, setTicktick] = useState(null)
      const [ttDialog, setTtDialog] = useState(null)
      const [ttBusy, setTtBusy] = useState(false)
      const [ttNotice, setTtNotice] = useState(null)

      const [manualDialog, setManualDialog] = useState(null)
      const [filter, setFilter] = useState(() => {
        try {
          const saved = window.localStorage.getItem(FILTER_KEY)
          return saved === 'open' || saved === 'done' ? saved : 'all'
        } catch {
          return 'all'
        }
      })

      const load = useCallback(async () => {
        try {
          const [data, tick] = await Promise.all([
            api('/snapshot'),
            api('/ticktick/status').catch(() => null),
          ])
          setSnapshot(data)
          if (tick !== null) setTicktick(tick)
          setError(null)
          return data
        } catch (failure) {
          setError(String(failure.message ?? failure))
          return null
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => {
        load()
        const timer = setInterval(load, 60_000)
        return () => clearInterval(timer)
      }, [load])

      /* QR polling: serial, one request at a time, stops when the dialog closes. */
      const loginId = dialog?.loginId
      useEffect(() => {
        if (loginId === undefined || loginId === null) return undefined
        let cancelled = false
        let timer = null
        const tick = async () => {
          if (cancelled) return
          try {
            const result = await api('/login/poll', { loginId })
            if (cancelled) return
            if (result.state === 'ok') {
              setDialog(null)
              await load()
              return
            }
            if (result.state === 'waiting' || result.state === 'scanned') {
              setDialog((current) =>
                current && current.loginId === loginId ? { ...current, qrState: result.state } : current,
              )
            } else if (result.state === 'expired' || result.state === 'canceled' || result.state === 'error') {
              setDialog((current) =>
                current && current.loginId === loginId
                  ? { ...current, error: result.message ?? result.error ?? t('expired') }
                  : current,
              )
              return
            }
          } catch {
            /* transient failure: keep polling */
          }
          if (!cancelled) timer = setTimeout(tick, 1_500)
        }
        timer = setTimeout(tick, 400)
        return () => {
          cancelled = true
          if (timer !== null) clearTimeout(timer)
        }
      }, [loginId, load, t])

      /* Escape closes every dialog. */
      const dialogOpen = dialog !== null || ttDialog !== null || manualDialog !== null
      useEffect(() => {
        if (!dialogOpen) return undefined
        const onKey = (event) => {
          if (event.key === 'Escape') {
            setDialog(null)
            setTtDialog(null)
            setManualDialog(null)
          }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [dialogOpen])

      const refresh = useCallback(async () => {
        setBusy(true)
        try {
          await api('/refresh', {})
          await load()
        } catch (failure) {
          setError(String(failure.message ?? failure))
        } finally {
          setBusy(false)
        }
      }, [load])

      const openLogin = useCallback(async (platform) => {
        const fallback = Array.isArray(platform.loginMethods) && platform.loginMethods.length > 0
          ? platform.loginMethods
          : ['password']
        setDialog({
          platform: platform.id,
          name: platform.name,
          methods: fallback,
          method: fallback[0],
          starting: true,
          error: null,
          qrState: 'waiting',
          loginId: null,
          image: null,
          account: '',
          password: '',
          phone: '',
          code: '',
          smsAt: 0,
          cooldown: 60,
          smsBusy: false,
          submitting: false,
          loginNote: platform.loginNote ?? null,
          smsSend: platform.smsSend !== false,
        })
        try {
          const result = await api('/login/start', { platform: platform.id })
          const methods =
            Array.isArray(result.methods) && result.methods.length > 0
              ? result.methods
              : result.image
                ? ['qr']
                : result.mode === 'qr'
                  ? ['qr']
                  : fallback
          setDialog((current) => {
            if (current === null || current.platform !== platform.id) return current
            const preferred = methods.includes('qr') ? 'qr' : methods.includes('password') ? 'password' : methods[0]
            return {
              ...current,
              name: result.name ?? current.name,
              methods,
              method: preferred,
              starting: false,
              loginId: result.loginId ?? null,
              image: result.image ?? null,
              error: result.ok === false ? (result.error ?? null) : null,
            }
          })
        } catch (failure) {
          setDialog((current) =>
            current === null || current.platform !== platform.id
              ? current
              : { ...current, starting: false, error: String(failure.message ?? failure) },
          )
        }
      }, [])

      const patchDialog = useCallback((values) => {
        setDialog((current) => (current === null ? current : { ...current, ...values }))
      }, [])

      const submitPassword = useCallback(async () => {
        if (dialog === null) return
        if (dialog.account.trim() === '' || dialog.password === '') {
          patchDialog({ error: t('account') + ' / ' + t('password') })
          return
        }
        patchDialog({ submitting: true, error: null })
        try {
          const result = await api('/login/password', {
            platform: dialog.platform,
            username: dialog.account.trim(),
            password: dialog.password,
          })
          if (result.ok) {
            setDialog(null)
            await load()
          } else {
            patchDialog({ error: result.error ?? '登录失败', submitting: false })
          }
        } catch (failure) {
          patchDialog({ error: String(failure.message ?? failure), submitting: false })
        }
      }, [dialog, load, patchDialog, t])

      const sendCode = useCallback(async () => {
        if (dialog === null) return
        const phone = dialog.phone.trim()
        if (!/^1[3-9]\d{9}$/.test(phone)) {
          patchDialog({ error: t('phone') })
          return
        }
        patchDialog({ smsBusy: true, error: null })
        try {
          const result = await api('/login/sms/send', { platform: dialog.platform, phone })
          if (result.ok) {
            patchDialog({ smsAt: Date.now(), cooldown: Math.max(30, Number(result.cooldown) || 60), smsBusy: false })
          } else {
            patchDialog({ error: result.error ?? '发送失败', smsBusy: false })
          }
        } catch (failure) {
          patchDialog({ error: String(failure.message ?? failure), smsBusy: false })
        }
      }, [dialog, patchDialog, t])

      const submitSms = useCallback(async () => {
        if (dialog === null) return
        const phone = dialog.phone.trim()
        const code = dialog.code.trim()
        if (!/^1[3-9]\d{9}$/.test(phone) || code === '') {
          patchDialog({ error: t('phone') + ' / ' + t('code') })
          return
        }
        patchDialog({ submitting: true, error: null })
        try {
          const result = await api('/login/sms/verify', { platform: dialog.platform, phone, code })
          if (result.ok) {
            setDialog(null)
            await load()
          } else {
            patchDialog({ error: result.error ?? '登录失败', submitting: false })
          }
        } catch (failure) {
          patchDialog({ error: String(failure.message ?? failure), submitting: false })
        }
      }, [dialog, load, patchDialog, t])

      const signOut = useCallback(async (platform) => {
        try {
          await api('/logout', { platform: platform.id })
          await load()
        } catch (failure) {
          setError(String(failure.message ?? failure))
        }
      }, [load])

      const openManual = useCallback(() => {
        setManualDialog({ title: '', courseName: '', deadline: '', error: null, busy: false })
      }, [])

      const patchManual = useCallback((values) => {
        setManualDialog((current) => (current === null ? current : { ...current, ...values }))
      }, [])

      const changeFilter = useCallback((value) => {
        setFilter(value)
        try {
          window.localStorage.setItem(FILTER_KEY, value)
        } catch {
          // localStorage 被禁用时只影响记忆，不影响本次筛选。
        }
      }, [])

      const saveManual = useCallback(async () => {
        if (manualDialog === null) return
        const title = manualDialog.title.trim()
        if (title === '') {
          patchManual({ error: t('manualTitleRequired') })
          return
        }
        let deadline = null
        if (manualDialog.deadline !== '') {
          const date = new Date(manualDialog.deadline)
          if (Number.isNaN(date.getTime())) {
            patchManual({ error: t('manualDeadlineInvalid') })
            return
          }
          deadline = date.toISOString()
        }
        patchManual({ busy: true, error: null })
        try {
          const result = await api('/manual/add', {
            title,
            courseName: manualDialog.courseName.trim(),
            deadline,
          })
          if (result.ok === false) {
            patchManual({ busy: false, error: result.error ?? t('error') })
            return
          }
          setManualDialog(null)
          // 手动任务一定是未完成；如果当前停在「已完成」，切回全部把它显示出来。
          changeFilter('all')
          await load()
        } catch (failure) {
          patchManual({ busy: false, error: String(failure.message ?? failure) })
        }
      }, [manualDialog, load, patchManual, changeFilter, t])

      const deleteManual = useCallback(async (item) => {
        if (!window.confirm(t('manualDeleteConfirm'))) return
        try {
          await api('/manual/delete', { id: item.id })
          await load()
        } catch (failure) {
          setError(String(failure.message ?? failure))
        }
      }, [load, t])

      const openTicktick = useCallback(() => {
        setTtDialog({ token: '', region: ticktick?.region ?? 'cn', busy: false, error: null })
      }, [ticktick])

      const patchTtDialog = useCallback((values) => {
        setTtDialog((current) => (current === null ? current : { ...current, ...values }))
      }, [])

      const saveTicktick = useCallback(async () => {
        if (ttDialog === null) return
        patchTtDialog({ busy: true, error: null })
        try {
          const result = await api('/ticktick/token', {
            token: ttDialog.token,
            region: ttDialog.region,
          })
          if (result.ok === false) {
            patchTtDialog({ busy: false, error: result.error ?? t('ttSyncFail') })
            return
          }
          setTtDialog(null)
          setTicktick(result)
          setTtNotice(null)
        } catch (failure) {
          patchTtDialog({ busy: false, error: String(failure.message ?? failure) })
        }
      }, [ttDialog, patchTtDialog, t])

      const disconnectTicktick = useCallback(async () => {
        try {
          const result = await api('/ticktick/token', { clear: true })
          setTicktick(result)
          setTtNotice(null)
        } catch (failure) {
          setTtNotice(String(failure.message ?? failure))
        }
      }, [])

      const syncTicktick = useCallback(async () => {
        setTtBusy(true)
        setTtNotice(null)
        try {
          const result = await api('/ticktick/push', {})
          if (result.ok === false) {
            setTtNotice(result.error ?? t('ttSyncFail'))
            return
          }
          let text = fill(t('ttSyncOk'), {
            a: result.created,
            b: result.updated,
            c: result.adopted + result.skipped,
          })
          if (result.skippedPast > 0) text += fill(t('ttSyncPast'), { n: result.skippedPast })
          if (Array.isArray(result.errors) && result.errors.length > 0) text += ` · ${result.errors[0]}`
          setTtNotice(text)
          setTicktick(await api('/ticktick/status').catch(() => ticktick))
        } catch (failure) {
          setTtNotice(String(failure.message ?? failure))
        } finally {
          setTtBusy(false)
        }
      }, [t, ticktick])

      const counts = useMemo(() => {
        const list = snapshot?.assignments ?? []
        let open = 0
        let done = 0
        let unknown = 0
        for (const item of list) {
          if (item.status === 'submitted') done += 1
          else if (item.status === 'unsubmitted') open += 1
          else unknown += 1
        }
        return { all: list.length, open, done, unknown }
      }, [snapshot])

      const matching = useMemo(() => {
        const list = snapshot?.assignments ?? []
        return list.filter((item) => matchesFilter(item, filter))
      }, [snapshot, filter])

      const items = useMemo(() => {
        const cutoff = Date.now() - 30 * 86_400_000
        return matching.filter((item) => {
          if (showOld || !item.deadline) return true
          return Date.parse(item.deadline) >= cutoff
        })
      }, [matching, showOld])

      const oldHidden = useMemo(() => {
        if (showOld) return 0
        const cutoff = Date.now() - 30 * 86_400_000
        return matching.filter(
          (item) => item.deadline && Date.parse(item.deadline) < cutoff,
        ).length
      }, [matching, showOld])

      const groups = useMemo(() => {
        const order = ['today', 'tomorrow', 'thisWeek', 'later', 'overdue', 'unknown']
        const buckets = new Map(order.map((key) => [key, []]))
        for (const item of items) buckets.get(groupOf(item))?.push(item)
        return order
          .map((key) => ({ key, items: buckets.get(key) }))
          .filter((group) => group.items.length > 0)
      }, [items])

      const olderControl =
        oldHidden > 0
          ? h(
              'div',
              { className: 'dl-group-head', style: { paddingTop: 12 } },
              h(
                'button',
                { className: 'dl-link', type: 'button', onClick: () => setShowOld(true) },
                fill(t('olderCount'), { n: oldHidden }),
              ),
            )
          : showOld
            ? h(
                'div',
                { className: 'dl-group-head', style: { paddingTop: 12 } },
                h(
                  'button',
                  { className: 'dl-link', type: 'button', onClick: () => setShowOld(false) },
                  t('hideOld'),
                ),
              )
            : null

      const platforms = snapshot?.platforms ?? []
      const countOf = (platform) => (snapshot?.assignments ?? []).filter((item) => item.platform === platform.id).length
      const hasAny = (snapshot?.assignments ?? []).length > 0



      return h(
        'div',
        { className: 'dl-page' },
        h('style', null, CSS),
        h(
          'header',
          { className: 'dl-head' },
          h(
            'div',
            { className: 'dl-head-copy' },
            h('h1', { className: 'dl-title' }, t('title')),
            h('p', { className: 'dl-sub' }, t('subtitle')),
          ),
          h(
            'div',
            { className: 'dl-toolbar' },
            h(
              'span',
              { className: 'dl-updated' },
              snapshot?.generatedAt
                ? `${t('updated')} ${formatDateTime(snapshot.generatedAt, locale)}`
                : t('never'),
            ),
            h(
              'button',
              { className: 'dl-btn', type: 'button', onClick: openManual },
              t('addManual'),
            ),
            h(
              'button',
              { className: 'dl-btn', type: 'button', disabled: busy, onClick: refresh },
              busy ? t('refreshing') : t('refresh'),
            ),
          ),
        ),
        h(
          'div',
          { className: 'dl-body' },
          h(
            'div',
            { className: 'dl-stack' },
            error === null ? null : h('p', { className: 'dl-error' }, error),
            h(
              'section',
              { className: 'dl-cards', 'aria-label': t('title') },
              platforms.map((platform) =>
                h(PlatformCard, {
                  key: platform.id,
                  platform,
                  count: countOf(platform),
                  locale,
                  t,
                  onSignIn: () => openLogin(platform),
                  onSignOut: () => signOut(platform),
                }),
              ),
              h(ManualCard, {
                key: 'manual',
                count: snapshot?.manualCount ?? 0,
                locale,
                t,
                onAdd: openManual,
              }),
              h(TickTickCard, {
                ticktick,
                busy: ttBusy,
                notice: ttNotice,
                locale,
                t,
                onConnect: openTicktick,
                onSync: syncTicktick,
                onDisconnect: disconnectTicktick,
              }),
            ),
            hasAny
              ? h(FilterBar, {
                  filter,
                  counts,
                  t,
                  onChange: changeFilter,
                })
              : null,
            loading && snapshot === null
              ? h('div', { className: 'dl-empty' }, '…')
              : groups.length === 0
                ? h(
                    'div',
                    { className: 'dl-empty' },
                    h('b', null, hasAny ? t('filterEmpty') : t('empty')),
                    h('span', null, hasAny ? t('filterEmptyHint') : t('emptyHint')),
                    hasAny && filter !== 'all' && counts.unknown > 0
                      ? h('span', null, fill(t('filterUnknownHint'), { n: counts.unknown }))
                      : null,
                    olderControl,
                  )
                : h(
                    'section',
                    { className: 'dl-groups' },
                    groups.map((group) =>
                      h(
                        'div',
                        { key: group.key, className: 'dl-group' },
                        h(
                          'div',
                          { className: 'dl-group-head' },
                          h('span', null, t(group.key === 'unknown' ? 'noDeadline' : group.key)),
                          h('span', { className: 'dl-group-count' }, plural(locale, group.items.length)),
                        ),
        group.items.map((item) => h(Row, {
          key: item.id,
          item,
          locale,
          t,
          onDelete: item.platform === 'manual' ? () => deleteManual(item) : undefined,
        })),
                      ),
                    ),
                    olderControl,
                  ),
            ),
          ),
        dialog === null ? null : h(LoginDialog, {
          dialog,
          locale,
          t,
          onClose: () => setDialog(null),
          onPatch: patchDialog,
          onPassword: submitPassword,
          onSendCode: sendCode,
          onSubmitSms: submitSms,
        }),
        ttDialog === null ? null : h(TickTickDialog, {
          dialog: ttDialog,
          t,
          onClose: () => setTtDialog(null),
          onPatch: patchTtDialog,
          onSave: saveTicktick,
        }),
        manualDialog === null ? null : h(ManualDialog, {
          dialog: manualDialog,
          t,
          onClose: () => setManualDialog(null),
          onPatch: patchManual,
          onSave: saveManual,
        }),
      )
    }

    function FilterBar({ filter, counts, t, onChange }) {
      const options = [
        ['all', 'filterAll', counts.all],
        ['open', 'filterOpen', counts.open],
        ['done', 'filterDone', counts.done],
      ]
      return h(
        'div',
        { className: 'dl-tabs dl-filterbar', role: 'tablist', 'aria-label': t('filterLabel') },
        options.map(([value, label, count]) =>
          h(
            'button',
            {
              key: value,
              className: 'dl-tab dl-filter',
              type: 'button',
              role: 'tab',
              'data-filter': value,
              'aria-selected': filter === value ? 'true' : 'false',
              'data-on': filter === value ? '1' : '0',
              onClick: () => onChange(value),
            },
            h('span', null, t(label)),
            h('span', { className: 'dl-filter-count' }, count),
          ),
        ),
        filter !== 'all' && counts.unknown > 0
          ? h('span', { className: 'dl-filter-note' }, fill(t('filterUnknownHint'), { n: counts.unknown }))
          : null,
      )
    }

    function PlatformCard({ platform, count, locale, t, onSignIn, onSignOut }) {
      const signedIn = platform.hasSession === true
      const state = stateKey(platform)
      const needsSignIn = !signedIn || platform.state === 'needs_login' || platform.state === 'error'
      return h(
        'div',
        { className: 'dl-card' },
        h(
          'div',
          { className: 'dl-card-row' },
          h('span', { className: 'dl-dot', style: { background: dotColor(platform) } }),
          h('span', { className: 'dl-card-name dl-grow' }, platform.name),
          h('span', { className: 'dl-card-state' }, t(state)),
        ),
        h(
          'div',
          { className: 'dl-card-row' },
          h(
            'span',
            { className: 'dl-card-meta dl-grow', title: platform.error ?? platform.account ?? undefined },
            signedIn ? [plural(locale, count), platform.account ? ` · ${platform.account}` : ''].join('') : '',
          ),
          signedIn ? h('button', { className: 'dl-link', type: 'button', onClick: onSignOut }, t('signOut')) : null,
          needsSignIn ? h('button', { className: 'dl-btn', type: 'button', onClick: onSignIn }, t('login')) : null,
        ),
        platform.warning ? h('div', { className: 'dl-card-note', title: platform.warning }, platform.warning) : null,
        platform.state === 'error' && platform.error
          ? h('div', { className: 'dl-card-note' }, platform.error)
          : null,
      )
    }

    function ManualCard({ count, locale, t, onAdd }) {
      return h(
        'div',
        { className: 'dl-card' },
        h(
          'div',
          { className: 'dl-card-row' },
          h('span', { className: 'dl-dot', style: { background: PLATFORM_COLORS.manual } }),
          h('span', { className: 'dl-card-name dl-grow' }, t('manualName')),
          h('span', { className: 'dl-card-state' }, t('manualState')),
        ),
        h(
          'div',
          { className: 'dl-card-row' },
          h('span', { className: 'dl-card-meta dl-grow' }, plural(locale, count)),
          h('button', { className: 'dl-btn', type: 'button', onClick: onAdd }, t('addManual')),
        ),
        h('div', { className: 'dl-card-note' }, t('manualHint')),
      )
    }

    function TickTickCard({ ticktick, busy, notice, locale, t, onConnect, onSync, onDisconnect }) {
      const connected = ticktick?.connected === true
      const meta = connected
        ? [
            ticktick.projectName ? `${t('ttProject')}：${ticktick.projectName}` : null,
            fill(t('ttSynced'), { n: ticktick.syncedCount ?? 0 }),
          ]
            .filter(Boolean)
            .join(' · ')
        : t('ttHint')
      const last = connected && ticktick?.lastSyncAt
        ? `${t('ttLastSync')} ${formatDateTime(ticktick.lastSyncAt, locale)}`
        : null
      return h(
        'div',
        { className: 'dl-card dl-tick' },
        h(
          'div',
          { className: 'dl-card-row' },
          h('span', { className: 'dl-dot', style: { background: 'var(--dsw-alias-brand-primary)' } }),
          h('span', { className: 'dl-card-name' }, t('ttName')),
          h('span', { className: 'dl-card-state' }, connected ? t('ttConnected') : t('ttDisconnected')),
          h('span', { className: 'dl-card-meta dl-grow', title: ticktick?.error ?? meta }, meta),
          connected
            ? h(
                'button',
                { className: 'dl-btn', type: 'button', disabled: busy, onClick: onSync },
                busy ? t('ttSyncing') : t('ttSync'),
              )
            : h('button', { className: 'dl-btn', type: 'button', onClick: onConnect }, t('ttConnect')),
          connected
            ? h('button', { className: 'dl-link', type: 'button', onClick: onDisconnect }, t('ttDisconnect'))
            : null,
        ),
        last === null ? null : h('div', { className: 'dl-card-note' }, last),
        connected && !ticktick?.lastSyncAt ? h('div', { className: 'dl-card-note' }, t('ttNever')) : null,
        notice === null ? null : h('div', { className: 'dl-card-note', title: notice }, notice),
      )
    }

    function Row({ item, locale, t, onDelete }) {
      const color = PLATFORM_COLORS[item.platform] ?? 'var(--dsw-alias-label-caption)'
      const statusKey =
        item.status === 'submitted' ? 'submitted' : item.status === 'unsubmitted' ? 'unsubmitted' : 'unknown'
      const deadline = item.deadline ? new Date(item.deadline) : null
      const overdue = deadline !== null && deadline.getTime() < Date.now()
      const soon = deadline !== null && !overdue && deadline.getTime() - Date.now() < 86_400_000
      return h(
        'div',
        { className: 'dl-row' },
        h(
          'div',
          { className: 'dl-plat', title: platformName(item.platform, t) },
          h('span', { className: 'dl-dot', style: { background: color } }),
          h('span', null, platformName(item.platform, t)),
        ),
        h(
          'div',
          { className: 'dl-main' },
          h(
            'a',
            {
              className: 'dl-name',
              href: item.detailUrl || undefined,
              target: item.detailUrl ? '_blank' : undefined,
              rel: 'noreferrer',
              title: item.title,
              onClick: item.detailUrl ? undefined : (event) => event.preventDefault(),
            },
            item.title || '—',
          ),
          item.courseName ? h('span', { className: 'dl-course', title: item.courseName }, item.courseName) : null,
        ),
        h(
          'div',
          { className: 'dl-due', 'data-over': overdue ? '1' : '0', 'data-soon': soon ? '1' : '0' },
          h('b', null, deadline === null ? t('noDeadline') : formatDateTime(item.deadline, locale)),
          deadline === null ? null : h('span', null, dueText(item.deadline, locale, t)),
        ),
        h(
          'div',
          { className: 'dl-status', 'data-s': statusKey },
          h('span', null, t(statusKey)),
          onDelete ? h('button', { className: 'dl-link dl-delete', type: 'button', onClick: onDelete }, t('manualDelete')) : null,
        ),
      )
    }

    function LoginDialog({ dialog, locale, t, onClose, onPatch, onPassword, onSendCode, onSubmitSms }) {
      const [tick, setTick] = useState(0)
      const cooldownLeft =
        dialog.smsAt > 0 ? Math.max(0, Math.ceil((dialog.smsAt + dialog.cooldown * 1000 - Date.now()) / 1000)) : 0
      useEffect(() => {
        if (dialog.smsAt === 0) return undefined
        const timer = setInterval(() => setTick((value) => value + 1), 1000)
        return () => clearInterval(timer)
      }, [dialog.smsAt])
      useEffect(() => {
        if (dialog.method === 'qr' || cooldownLeft <= 0) return
        // keep the visible countdown in sync after it reaches zero
      }, [cooldownLeft, dialog.method])

      const method = dialog.method
      const canClose = true
      const busy = dialog.submitting === true
      const qrHint =
        dialog.error !== null && dialog.error !== undefined
          ? dialog.error
          : dialog.starting
            ? t('starting')
            : dialog.qrState === 'scanned'
              ? t('scanned')
              : t('waiting')

      return h(
        'div',
        {
          className: 'dl-backdrop',
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) onClose()
          },
        },
        h(
          'div',
          { className: 'dl-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${dialog.name} ${t('signInTitle')}` },
          h(
            'div',
            { className: 'dl-dialog-head' },
            h(
              'h2',
              { className: 'dl-dialog-title' },
              h('span', { className: 'dl-dot', style: { background: PLATFORM_COLORS[dialog.platform] ?? 'var(--dsw-alias-label-caption)' } }),
              `${dialog.name} · ${t('signInTitle')}`,
            ),
            h(
              'button',
              { className: 'dl-close', type: 'button', onClick: onClose, title: t('close'), 'aria-label': t('close') },
              h(CloseIcon, null),
            ),
          ),
          dialog.methods.length > 1
            ? h(
                'div',
                { className: 'dl-tabs', role: 'tablist' },
                dialog.methods.map((entry) =>
                  h(
                    'button',
                    {
                      key: entry,
                      className: 'dl-tab',
                      type: 'button',
                      role: 'tab',
                      'aria-selected': entry === method ? 'true' : 'false',
                      'data-on': entry === method ? '1' : '0',
                      onClick: () => onPatch({ method: entry, error: null }),
                    },
                    t(METHOD_TAB[entry] ?? entry),
                  ),
                ),
              )
            : null,
          method === 'qr'
            ? h(
                'div',
                { className: 'dl-qr' },
                dialog.image === null
                  ? h('div', { className: 'dl-qr-hint' }, t('starting'))
                  : h('img', { src: dialog.image, alt: t('tabQr'), width: 148, height: 148 }),
                h('p', { className: 'dl-qr-hint' }, qrHint),
                h('p', { className: 'dl-qr-hint' }, t('scanHint')),
                dialog.methods.length === 1 && dialog.loginNote
                  ? h('p', { className: 'dl-note' }, dialog.loginNote)
                  : null,
              )
            : null,
          method === 'password'
            ? h(
                React.Fragment,
                null,
                h(
                  'label',
                  { className: 'dl-field' },
                  h('span', { className: 'dl-label' }, t('account')),
                  h('input', {
                    className: 'dl-input',
                    value: dialog.account,
                    placeholder: t('accountHint'),
                    autoComplete: 'username',
                    autoFocus: true,
                    onChange: (event) => onPatch({ account: event.target.value, error: null }),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') onPassword()
                    },
                  }),
                ),
                h(
                  'label',
                  { className: 'dl-field' },
                  h('span', { className: 'dl-label' }, t('password')),
                  h('input', {
                    className: 'dl-input',
                    type: 'password',
                    value: dialog.password,
                    placeholder: t('password'),
                    autoComplete: 'current-password',
                    onChange: (event) => onPatch({ password: event.target.value, error: null }),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') onPassword()
                    },
                  }),
                ),
              )
            : null,
          method === 'sms'
            ? h(
                React.Fragment,
                null,
                h(
                  'div',
                  { className: 'dl-inline' },
                  h(
                    'label',
                    { className: 'dl-field' },
                    h('span', { className: 'dl-label' }, t('phone')),
                    h('input', {
                      className: 'dl-input',
                      value: dialog.phone,
                      inputMode: 'numeric',
                      autoComplete: 'tel',
                      autoFocus: true,
                      onChange: (event) => onPatch({ phone: event.target.value.replace(/[^\d]/g, ''), error: null }),
                    }),
                  ),
                  dialog.smsSend === false
                    ? null
                    : h(
                        'button',
                        {
                          className: 'dl-btn',
                          type: 'button',
                          disabled: dialog.smsBusy === true || cooldownLeft > 0,
                          onClick: onSendCode,
                        },
                        dialog.smsBusy
                          ? t('sending')
                          : cooldownLeft > 0
                            ? `${cooldownLeft}s`
                            : dialog.smsAt > 0
                              ? t('resend')
                              : t('sendCode'),
                      ),
                ),
                dialog.smsSend === false
                  ? h('p', { className: 'dl-note' }, dialog.loginNote ?? t('smsManualHint'))
                  : null,
                h(
                  'label',
                  { className: 'dl-field' },
                  h('span', { className: 'dl-label' }, t('code')),
                  h('input', {
                    className: 'dl-input',
                    value: dialog.code,
                    inputMode: 'numeric',
                    autoComplete: 'one-time-code',
                    maxLength: 6,
                    onChange: (event) => onPatch({ code: event.target.value.replace(/[^\d]/g, ''), error: null }),
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') onSubmitSms()
                    },
                  }),
                ),
              )
            : null,
          dialog.error !== null && dialog.error !== undefined && method === 'qr'
            ? null
            : dialog.error !== null && dialog.error !== undefined
              ? h('p', { className: 'dl-error' }, dialog.error)
              : null,
          h(
            'div',
            { className: 'dl-dialog-foot' },
            h('p', { className: 'dl-note' }, t('localOnly')),
            h(
              'div',
              { className: 'dl-dialog-actions' },
              method === 'password'
                ? h(
                    'button',
                    { className: 'dl-btn', 'data-variant': 'primary', type: 'button', disabled: busy, onClick: onPassword },
                    busy ? t('verifying') : t('submit'),
                  )
                : null,
              method === 'sms'
                ? h(
                    'button',
                    { className: 'dl-btn', 'data-variant': 'primary', type: 'button', disabled: busy, onClick: onSubmitSms },
                    busy ? t('verifying') : t('submit'),
                  )
                : null,
            ),
          ),
        ),
      )
    }

    function ManualDialog({ dialog, t, onClose, onPatch, onSave }) {
      const busy = dialog.busy === true
      return h(
        'div',
        {
          className: 'dl-backdrop',
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) onClose()
          },
        },
        h(
          'div',
          {
            className: 'dl-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('manualDialogTitle'),
          },
          h(
            'div',
            { className: 'dl-dialog-head' },
            h('h2', { className: 'dl-dialog-title' }, t('manualDialogTitle')),
            h(
              'button',
              { className: 'dl-close', type: 'button', onClick: onClose, 'aria-label': t('close') },
              h(CloseIcon),
            ),
          ),
          h(
            'label',
            { className: 'dl-field' },
            h('span', { className: 'dl-label' }, t('manualTitle')),
            h('input', {
              className: 'dl-input',
              value: dialog.title,
              placeholder: t('manualTitlePh'),
              maxLength: 200,
              autoFocus: true,
              disabled: busy,
              onChange: (event) => onPatch({ title: event.target.value, error: null }),
              onKeyDown: (event) => {
                if (event.key === 'Enter' && !busy) onSave()
              },
            }),
          ),
          h(
            'label',
            { className: 'dl-field' },
            h('span', { className: 'dl-label' }, t('manualCourse')),
            h('input', {
              className: 'dl-input',
              value: dialog.courseName,
              placeholder: t('manualCoursePh'),
              maxLength: 80,
              disabled: busy,
              onChange: (event) => onPatch({ courseName: event.target.value, error: null }),
              onKeyDown: (event) => {
                if (event.key === 'Enter' && !busy) onSave()
              },
            }),
          ),
          h(
            'label',
            { className: 'dl-field' },
            h('span', { className: 'dl-label' }, t('manualDeadline')),
            h('input', {
              className: 'dl-input',
              type: 'datetime-local',
              value: dialog.deadline,
              step: 60,
              disabled: busy,
              onChange: (event) => onPatch({ deadline: event.target.value, error: null }),
            }),
            h('span', { className: 'dl-note' }, t('manualDeadlineHint')),
          ),
          dialog.error ? h('p', { className: 'dl-error' }, dialog.error) : null,
          h(
            'div',
            { className: 'dl-dialog-foot' },
            h('p', { className: 'dl-note' }, t('manualLocalNote')),
            h(
              'div',
              { className: 'dl-dialog-actions' },
              h('button', { className: 'dl-btn', type: 'button', disabled: busy, onClick: onClose }, t('manualCancel')),
              h(
                'button',
                { className: 'dl-btn', 'data-variant': 'primary', type: 'button', disabled: busy, onClick: onSave },
                busy ? t('manualSaving') : t('manualSave'),
              ),
            ),
          ),
        ),
      )
    }

    function TickTickDialog({ dialog, t, onClose, onPatch, onSave }) {
      const busy = dialog.busy === true
      return h(
        'div',
        {
          className: 'dl-backdrop',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) onClose()
          },
        },
        h(
          'div',
          {
            className: 'dl-dialog',
            role: 'dialog',
            'aria-modal': true,
            'aria-label': t('ttDialogTitle'),
          },
          h(
            'div',
            { className: 'dl-dialog-head' },
            h('h2', { className: 'dl-dialog-title' }, t('ttDialogTitle')),
            h(
              'button',
              { className: 'dl-close', type: 'button', onClick: onClose, 'aria-label': t('close') },
              h(CloseIcon),
            ),
          ),
          h(
            'p',
            { className: 'dl-note' },
            t('ttIntro'),
            ' ',
            h(
              'a',
              { href: 'https://dida365.com', target: '_blank', rel: 'noreferrer' },
              t('ttOpenSite'),
            ),
          ),
          h(
            'div',
            { className: 'dl-field' },
            h('span', { className: 'dl-label' }, t('ttRegion')),
            h(
              'div',
              { className: 'dl-tabs' },
              ['cn', 'intl'].map((region) =>
                h(
                  'button',
                  {
                    key: region,
                    className: 'dl-tab',
                    type: 'button',
                    'data-on': dialog.region === region ? '1' : '0',
                    disabled: busy,
                    onClick: () => onPatch({ region }),
                  },
                  region === 'cn' ? t('ttRegionCn') : t('ttRegionIntl'),
                ),
              ),
            ),
          ),
          h(
            'label',
            { className: 'dl-field' },
            h('span', { className: 'dl-label' }, t('ttToken')),
            h('input', {
              className: 'dl-input dl-token',
              type: 'password',
              value: dialog.token,
              placeholder: t('ttTokenPh'),
              autoComplete: 'off',
              spellCheck: false,
              disabled: busy,
              onChange: (event) => onPatch({ token: event.target.value, error: null }),
              onKeyDown: (event) => {
                if (event.key === 'Enter' && !busy && dialog.token.trim() !== '') onSave()
              },
            }),
          ),
          dialog.error ? h('p', { className: 'dl-error' }, dialog.error) : null,
          h('p', { className: 'dl-note' }, t('ttLocalOnly')),
          h(
            'div',
            { className: 'dl-dialog-actions', style: { justifyContent: 'flex-end' } },
            h('button', { className: 'dl-btn', type: 'button', disabled: busy, onClick: onClose }, t('ttCancel')),
            h(
              'button',
              {
                className: 'dl-btn',
                'data-variant': 'primary',
                type: 'button',
                disabled: busy || dialog.token.trim() === '',
                onClick: onSave,
              },
              busy ? t('ttSaving') : t('ttSave'),
            ),
          ),
        ),
      )
    }

    function CloseIcon() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' },
        h('path', { d: 'M4 4l8 8M12 4l-8 8' }),
      )
    }

    /* ------------------------------------------------------------- plugin */

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), 'deadlines: locale')
        const t = (key) => ctx.locale.bind(NS)(key)

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 31,
              label: () => t('nav'),
            },
            Icon,
          ),
        )

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
            },
            () => h(Panel, { ctx }),
          ),
        )
      },
    }

    function Icon() {
      return h(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        h('rect', { x: 2, y: 3, width: 12, height: 11, rx: 2 }),
        h('path', { d: 'M2 6.5h12M5.5 2v2.5M10.5 2v2.5' }),
        h('path', { d: 'M5.5 9.5l1.6 1.6 3.4-3.4' }),
      )
    }
  },
})
