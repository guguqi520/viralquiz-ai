# ViralQuiz｜集中处理清单（每次只需一次人工操作会话）

> 2026-12-08 · 供项目所有持续开发与巡检任务共同维护。开发完成不代表已部署，GitHub 提交不代表 Supabase SQL 已安装，也不代表付款授权完成。
> **绝不在本文件、GitHub Issue、聊天或截图中记录 Stripe Secret、Webhook Secret、数据库连接串、OpenAI API Key、用户标识、私人题目或信用卡资料。**

## 目前无需用户执行

- 公共站点及免费题库代码、Python/Deno 离线测试、自动部署检查：由自动开发任务继续检查和修复；仅在不能安全独立解决时再列为待办。
- Stripe TEST 模式 Checkout 前后端行动名称已经统一为 `start_test_checkout` 并有回归测试。**此修复不代表 Checkout 已实际开启或付款成功。**
- 题库规模目标：600 道免费、1800 道 Premium；50+50 是候选题产出目标，不是已经上线的每日数量。严禁未经人工审核将敏感医疗教育题目自动发布。
- Premium 课程发布开关和正式收费继续关闭。
- 2026-12-08 发现旧的 A$5 自愿支持链接仍在公共站点配置中启用；已在网站代码中暂停展示并清空公共配置中的 URL，不触碰 Stripe 账户。若要求已分享过的旧链接本身也失效，须在 Stripe Dashboard 的 LIVE Payment Links 中仅核对该旧小费链接的状态，由用户明确授权后才可停用；不要访问链接或付款测试。

## 下次人工参与时集中核查（仅在确实准备进行测试/发布时）

### A. Sydney Supabase 私有数据库迁移与只读审计
**状态：安装状态需要在 Supabase 项目里独立核实，GitHub 代码不能证明已执行。**

在正确的 Sydney 项目 SQL Editor 中核对以下两项是否已安装，已经装过的不必重复安装：
1. `supabase/migrations/20261207_private_ai_review_drafts.sql`：私有 AI 草稿表，用于隔离尚未审核的题目。
2. `supabase/migrations/20261207_private_ai_admin_review_gate.sql`：仅允许可信管理员逐题记录审核结果。

在执行任何 migration 前核对 `premium_private.release_control.enabled=false`。不要启动生成模式，先从 GitHub Actions 的 **Generate private premium OpenAI drafts** 运行 `check`（只读、无 OpenAI 请求）；若有 96 道草稿应停止重复生成。不能根据旧文档直接新增“180 道已发布题”。

### B. Stripe Sandbox 真正的订阅联调
**状态：离线测试通过；实际 Stripe TEST Checkout + Supabase 结算状态流尚未验证完成。**

只有在用户有空并决定进行 Sandbox 测试时，先核对：
- 已绑定的特定 TEST 用户、客户与 A$9.99/月 TEST Price 是否一致；
- `PREMIUM_TEST_CHECKOUT_ENABLED` 仍默认关闭，绝不触碰 live key、live price、live webhook；
- 测试允许的单个客户与旧测试订阅的状态，避免重复扣测试账单或影响历史收据；
- 不因 Checkout 成功页面或 TEST webhook 的状态而解锁 Premium；
- 需测试失败支付、取消/过期、退款争议和重复/乱序 webhook 才能决定将来的授权策略。

**注意：** 本工作清单不是授权打开任何支付开关、创建新订阅或变更私有数据库。

### C. Premium 上线前必须获得的独立批准
尚未达成生产上线的安全条件：可靠的服务端付款资格确认与撤销，真实收款规则与退款/争议处理，支付处理商对相关教育内容的接受，适当的年龄确认、医学来源与翻译内容人工审核，以及独立安全评估。未完成之前保持 Premium 关闭。

## 每日集中反馈格式（由持续开发任务使用）

只报告：**（1）实际已完成并通过测试的提交；（2）部署或生产风险；（3）明天需要用户一次性操作的阻塞事项。**
不要重复索要已经确认的账号信息。不要为了制造进度而要求用户进行无必要的手工检查。如果当日没有任何必需人工操作，明确写 **“今日无需你参与”**；没有实质进展时可不发送。
