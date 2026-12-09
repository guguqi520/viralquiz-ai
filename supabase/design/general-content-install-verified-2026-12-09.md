# General-only Premium 私有题库安装验收（2026-12-09）

本记录来自用户对仅安装独立普通 Premium 空私有基础表的明确批准，已在 Sydney Supabase 项目 `viralquiz-premium-au`（`ap-southeast-2`，PostgreSQL 17.12）执行并通过实际 SQL 只读核验。

## 已执行范围

采用 `supabase/design/general-content-foundation-review.sql` 的单事务新建脚本。目标 schema 安装前不存在；新建 `general_content.questions`、`general_content.release_control`，两个中英文题干唯一索引；没有安装读取 API，没有导入题目，没有更改任何 Stripe 配置或旧成人 schema。

## 安装后实际核验

| 项目 | 结果 |
|---|---|
| 表 | questions、release_control，合计 2 张 |
| 所有表 RLS ENABLE + FORCE | 均 true |
| 所有表 RLS policies | 0 |
| anon / authenticated / service_role schema USAGE | 均 false |
| anon / authenticated / service_role 表 SELECT/INSERT/UPDATE/DELETE | 全部 false |
| 普通题库数量 | 0 |
| release_control | 唯一记录 singleton=true、enabled=false |
| 英文/中文独立 UNIQUE 索引 | 2 个 |
| 新 schema 自定义触发器 | 0 |
| general_billing.release_control | false |
| premium_private.release_control | false |
| 旧 premium_private.questions | 84，安装前后未变 |
| 旧 premium_private.question_drafts | 181，安装前后未变 |
| general_billing.test_purchase_events | 3，安装前后未变 |

安装后 Supabase Security Advisors 将 `rls_enabled_no_policy` 信息项从 21 增加至 23；新增两条均是 `general_content` 的刻意 **默认拒绝** 设计，不能通过新增开放策略消除。此前 8 个 `authenticated_security_definer_function_executable` WARN 与 1 个 `auth_leaked_password_protection` WARN 均为既存问题，本轮未改动。

## 后续安全边界

本次批准仅覆盖空表安装，**不**批准向 `general_content` 写题、建立开放读取接口、授予 service_role 或成员读取权限、开启发布开关、真实 Premium 内容授权、Live 交易或任何 18+ 访问。当前 release_control 的 CHECK 约束强制 enabled=false，未有另行授权前不得修改。

如需修改数据库或发布内容，需独立审查权限、数据来源、会员撤权/退款处理与回滚方案。**不要再次运行新建 schema SQL**，也不得自动 DROP schema。维护任务应直接读取本记录和数据库状态，避免重复安装。
