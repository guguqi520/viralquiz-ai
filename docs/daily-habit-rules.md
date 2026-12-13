# 每日挑战、容错连胜与不重复题目规则

状态：**纯函数规则草稿，尚未接入生产后端、奖励账本或每日提醒。** 页面中的模拟日期和账户只用于演示，不是玩家完成记录。模块不请求网络，不读取浏览器存储，不使用设备当前时间，不授予会员、现金或抽奖资格，也不安排通知。

## 1. 什么算完成一天

同一账户完成一局有效的 **5道题**，在账户保存时区的当天计一次。正确率不作为连胜门槛；登录、打开页面、领取按钮、仅答4题或未作答的自动超时都不能直接记为完成。

“有效”由服务器先确认：这一局确实属于该账户，5道题各有服务器接受的最终作答记录，canonical source ID 不重复，题目与预留归属、已答历史和局完成状态均有效。然后才把完成事件传入本模块。仅有一个 `verified: true`、客户端统计的题数或5个字符串，都不是可信完成凭据。

同一天再完成其他有效局，可以继续练习，但不会再增加当日完成数、连胜天数或累计完成天数。每个实际完成日期最多贡献1天。

## 2. 容错及重置

取服务器UTC时间在**已保存 IANA 时区**中的日历日期。令 `gap` 为当前本地日期减去最后完成日期的日历序号之差：

| 日期差 | 当前状态 | 当天完成下一局后的计数 |
| --- | --- | --- |
| 0 | 今天已完成 | 保持，不重复计数 |
| 1 | 新的一天，尚无完整未完成日 | 原连胜＋1 |
| 2 | 中间有1个完整未完成日，处于缓冲范围 | 原连胜＋1，中间空档不计天数 |
| ≥3 | 中间至少2个完整未完成日，当前连胜归零 | 从1重新开始 |

例如周一完成、周二和周三都没有完成，周四本地日期开始时归零。周三23:59完成仍可延续，周四不会因为之前空过周二而归零。缓冲按每次有效完成之后的间隔判断；周一、周三、周五各完成一局时计3个完成日，中间空档不加天数。

边界不能换算成48或72小时：周一23:59到周四00:00约48小时1分钟，已经是日期差3；周一00:01到周三23:59接近72小时，仍只是日期差2。夏令时的23小时、25小时或半小时变化都沿相同日历规则处理。

`project()` 根据可信服务器时钟即时显示归零，不需要先由客户端写一次“重置”。原始状态中的 `runLength` 保留“最后完成时的连胜长度”；**展示应读取 `progress.current`**，不要把 `project()` 返回的视图覆盖成原始状态。`resetOnDate` 是最后完成日＋3的日期标签，重置后它可能已在过去，不是自动计算好的下一次通知时间。

## 3. 最佳、累计与装饰成就

当前连胜重置时，历史最佳 `best`、累计完成日期数 `lifetimeCompletedDays` 和已领取的装饰成就都保留。

| 里程碑 | 稳定ID | 类型 |
| --- | --- | --- |
| 3个连胜完成日 | `daily_habit_3` | 徽章 `badge` |
| 7个连胜完成日 | `daily_habit_7` | 头像框 `frame` |
| 14个连胜完成日 | `daily_habit_14` | 主题装饰 `theme` |
| 30个连胜完成日 | `daily_habit_30` | 纪念头像框 `frame` |

每项成就按账户终身首次达标计算。下一里程碑是超过历史最佳的第一档，因此归零后不会重新出现已经达标的3天或7天奖励。达到30后 `nextMilestone` 为 `null`，仍可继续增加当前、最佳和累计完成天数。

`newlyEarned` 表示本次首次达到的装饰资格；`awardCandidates` 是已经达标但尚未收到领取凭据的ID。二者都不是发奖授权。模块不会自行修改 `claimedAchievementIds`。正式服务应在可信完成事务之后，经奖励账本确认再发放，并用 `(account_id, achievement_id)` 的唯一约束或等价机制保证终身只领取一次。已经达标、尚未领取的资格在连胜归零后仍保留。

## 4. 时钟、时区及反复改区边界

所有入口显式要求 `serverNow`：真实 `Date` 对象，或严格的 `YYYY-MM-DDTHH:mm:ss[.SSS]Z` 字符串（小数可为1至3位）。不使用 `Date.now()` 默认值；不接受无时区日期、数字时间戳、`+08:00` 等偏移字符串、非法日期自动进位或未来完成事件。数据库若返回其他合法时间格式，服务器适配层应先转换成可信 `Date` 或UTC的 `Z` 格式。

时区必须是运行环境识别的命名 IANA Zone/Link，允许 `UTC`，拒绝数值偏移和未知名称；不回退到浏览器或主机默认时区。`Intl.DateTimeFormat` 先把真实UTC时刻投影成本地年月日，再对这些日期标签计算 Gregorian ordinal。代码中的一天毫秒数只用于日期标签的序号运算，**不用于判断现实中经过了几个24小时**。

**v1时区边界：首次保存后锁定，无普通自助改区入口。** `createState()` 只可用于账户第一次建立习惯记录；已有账户不得通过再次调用它清掉历史或换区重计。完成事件中的 `timeZone`、`clientNow` 等字段不能覆盖已保存时区。旅行时继续按该账户原时区计日。后续确需改区，应另做受控迁移方案，保留原完成日期、最佳、累计及已领成就，不能重新授权历史奖励；本模块未实现该迁移。

部署方需明确服务器的 ICU/IANA 数据版本。IANA规则会因时区政策变化而更新；升级时应核对已有完成日期与新的规则，不能静默重写已记入的历史日期。遇到本地午夜被跳过的日期，以UTC时钟实际进入该本地日期的第一个时刻判断，模块不尝试构造不存在的本地00:00。

参考：[ECMA-402命名时区与日期格式化](https://402.ecma-international.org/13.0/)、[IANA时区数据库](https://www.iana.org/time-zones)。

## 5. API及数据形状

浏览器导出 `VQDailyHabitRules`，CommonJS导出同一组函数。没有生产入口自动加载或执行。

```js
const state = rules.createState({
  accountId: 'synthetic-account',
  timeZone: 'Australia/Perth',
  serverNow: '2026-12-07T00:00:00Z'
});

const result = rules.applyCompletion(state, {
  accountId: 'synthetic-account',
  roundId: 'synthetic-round-1',
  completedAt: '2026-12-07T04:00:00Z',
  canonicalQuestionIds: ['source-a', 'source-b', 'source-c', 'source-d', 'source-e']
}, { serverNow: '2026-12-07T04:00:01Z' });

const progress = rules.project(result.state, {
  serverNow: '2026-12-09T16:00:00Z'
}); // Perth已到周四：current=0；best和累计仍为1。
```

原始状态为：`schemaVersion: 1`、`accountId`、`timeZone`、`timeZoneSetAt`、`runLength`、`best`、`lifetimeCompletedDays`、`completedDate`、`lastCompletionAt`、`claimedAchievementIds`。所有时间戳保存为UTC ISO字符串，日期保存为本地日期标签。

`project()` 返回：

```text
current, best, lifetimeCompletedDays,
completedDate, today, completedToday, missedFullDays,
resetOnDate, timeZone,
nextMilestone: null | { id, milestone, kind, remainingCompletions },
achievements: [{ id, milestone, kind, earned, claimed }]
```

`applyCompletion()` 返回 `{state, progress, credited, reason, newlyEarned, awardCandidates}`。`newlyEarned` 是 `{id,milestone,kind}` 数组；`awardCandidates` 是ID数组。`reason` 为 `counted`、`already_completed_date` 或 `older_event_ignored`。

事件按服务器认定的 `completedAt` 计日，再按 `serverNow` 生成展示状态。因此周三23:59已由服务器确认、周四才处理完的事件仍可记在周三。早于已经记入的最后日期的事件不会倒填日期或追溯延长当前连胜。生产适配必须按账户序列化有效完成事件；如果需补历史事件，应另走经审查的重建流程。

相同日期的顺序重试是幂等的，但纯函数没有数据库锁。正式后端仍需账户行锁/CAS、不可变round完成事件，以及 `(account_id, completed_local_date)` 等唯一约束，避免两个设备并发从同一旧状态重复结算。客户端不应上传本模块原始状态作为可信事实。

## 6. 题目选择及库存不足

```js
rules.selectFreshQuestions({
  candidates: [
    { id: 'localized-row-en', locale: 'en', canonicalSourceId: 'source-a' }
    // 其余为服务器已筛选并排序的候选题
  ],
  answeredHistory: ['already-answered-source'],
  activeReservations: ['reserved-source']
});
```

输入必须使用真正跨语言共享的 `canonicalSourceId`。不能拿译文行ID、显示语言或选项顺序当作题目身份。已答历史和活跃预留接收canonical ID数组或Set，由服务器先将历史译文行映射到规范源ID，并判定哪些预留仍有效。

选择过程同时排除：已答历史、其他活跃预留、同一局重复canonical ID。候选顺序由调用方提供，模块保留顺序，从每个可用canonical源只取第一条；目标语言、发布审核、难度及账户权限应在进入候选池之前由服务器过滤。

成功返回 `{ok:true, questions:[5条], canonicalIds:[5个], required:5, available}`。不足5个不同新题时返回：

```js
{
  ok: false,
  reason: 'insufficient_fresh_questions',
  questions: [], canonicalIds: [],
  required: 5, available: 4
}
```

不会返回半局，不会用同一题的其他语言版本凑满5题，也不会默默回收已经答过的题。界面应明确提示暂缺足够新题，等待题库补充。

本函数只选择，不创建预留。正式服务应在事务中根据最新历史/预留重新检查并原子预留这5个canonical源；若另一个设备抢先预留，重新读取后再选择，不绕过去重。作答后及时把canonical ID写入可信历史，不能等到整局完成才排除已答题。

### 现有题目来源与提醒边界

后续每日挑战应消费[现有每日题库流水线](daily-question-automation.md)已经审核、发布且适合当前账户的题目。`daily_question_pipeline.py` 的既有目标为每日 **50道Free、100道Premium**；目标数量不等于某一天已经成功发布的证据。沿用这些规范源ID与审核绑定，不把语言译文当成新增独立题目，也不把会员题自动开放到免费挑战。

本次新增的是规则与选题函数，**没有创建新题目producer、新生成任务或生产API**，也没有调用既有付费生成流水线。库存不足时读取或等待现有合格内容补充，不触发第二套自动生成器。来源投影和实际服务器接入见同目录的 `daily-habit-integration.md`，仍需单独实现及验收。

每日提醒目前仅为交互原型；预览中的开关和时间选择不代表已获得系统通知权限，也不代表系统提醒、推送或邮件已经排程。本规则模块不读取通知权限或发送提醒。

## 7. 已完成的验证及尚未实现内容

执行：

```sh
node --test tests/daily_habit_rules_test.cjs
```

29项合成测试通过，覆盖严格时钟、有效IANA时区、跨本地午夜、同日重试、4题拒绝、周一/周三/周四边界、48小时与近72小时反例、未来事件与回退时钟、延迟事件、跨年闰日、纽约23/25小时夏令时、悉尼与Lord Howe半小时变化、归零保留历史与奖品、终身里程碑、跨语言去重、预留排除和库存不足整局拒绝。输入冻结测试确认函数不修改调用方状态。

尚未实现：生产完成事件接线、数据库并发事务、装饰奖励实际发放、每日提醒与取消订阅、系统通知权限、原生推送、七语生产展示文案。当前交互预览与纯函数测试不能作为这些功能已上线的证据。
