# General Premium 私有题库：安装与回滚审核（尚未执行）

> 设计审核材料。当前没有得到用户批准，不得执行 SQL、开放 Data API、创建付费会员授权或发布题目。

## 适用范围

仅适用于当前 Supabase Sydney 项目中尚不存在 `general_content` 架构的全新安装。与旧成人 `premium_private` 和现有 TEST 账单 `general_billing` 完全分开。

SQL 原稿：`supabase/design/general-content-foundation-review.sql`。该文件仅首次运行有效，刻意不使用 `IF NOT EXISTS`，遇到同名 schema 或对象立即报错并回滚事务，严禁在未知现有表上覆盖权限。

## 安装前人工检查（只读）

1. 确认 Supabase 项目 URL 与项目名，确保不是其他测试或正式数据库。
2. 查询 `pg_namespace`，确认 `general_content` 尚不存在。若已存在，立即停止；先逐项检查表、拥有者、策略、授权、数据，不可直接重跑。
3. 检查 DB Security Advisors、新建对象默认权限、Postgres 版本与数据库管理员角色。
4. 审核 SQL 全文及事务行为；由授权负责人明确批准仅安装空的私有基础结构。

## SQL 完成后的验证（仍不授权开放）

使用只读 SQL 校验：
- `general_content.questions`、`general_content.release_control` 各存在一张表，题目计数 **0**。
- 所有表 RLS 为 enabled + forced，没有任何针对 `anon` / `authenticated` 的公开策略。
- `anon`、`authenticated`、`service_role` 均没有对 schema 的 USAGE，也没有对任何表的 SELECT / INSERT / UPDATE / DELETE 权限。
- `release_control` 恰有一条 `singleton=true, enabled=false`。
- 仅允许 `audience='general'`，不能发布未获编辑批准的题目；上线批准之前不插入任何内容。
- `general_billing.release_control.enabled=false` 及 `premium_private.release_control.enabled=false`，并复核旧表及 TEST 收据没有变化。

## 失败处理、回滚和重复执行

- SQL 使用单个事务。任何语句失败，都应通过事务 `ROLLBACK` 退出，**不要**绕过检查或拆散执行。
- 如果 SQL 已提交成功，**禁止自动执行 `DROP SCHEMA ... CASCADE`**：该命令可能删除在安装后由其他服务创建的数据、函数或权限对象。
- 需要移除时，先核对当前 schema 的所有对象、外部依赖、非空表、访问日志及备份；在再次取得明确的破坏性操作批准后，准备精确的清理脚本并核验其影响。
- 在上述检查未完成之前，保留空表且 `enabled=false` 是默认的安全回滚状态。

## 尚未批准或完成

- 此 SQL 没有安装；不存在正式普通 Premium 内容读取 API。
- A$79.99 Stripe TEST 年费收据与 Sandbox 样题成功 **不等于**真实 Premium 内容授权。
- 普通 Premium 内容需人工审稿、订阅状态/退款/争议撤权实测和另行批准的服务端权限机制。
- Live Stripe 收费、真实 Premium 解锁、所有成人/18+ 内容均保持关闭。
