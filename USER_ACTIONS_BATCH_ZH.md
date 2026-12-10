# ViralQuiz｜集中处理清单（每次只需一次人工操作会话）

## 2026-12-10｜普通 Premium 批量审稿 + 会员上线验收一体后台

- **线上管理员界面**：https://playviralquiz.com/premium-editor.html （邮箱OTP登录，须有 server-managed `premium_editor=true`）。本轮改版 PR #65 https://github.com/guguqi520/viralquiz-ai/pull/65 已合并，主分支提交 `f87ad97aad001aae328ea818be6ddb519321cbc4`。GitHub Pages 部署及已发布文件哈希校验工作流 https://github.com/guguqi520/viralquiz-ai/actions/runs/48460914438 **SUCCESS**。
- 新增 **一键选当前页/一键选择最多1000道机审合格题**，支持手工取消有问题的题；机器 QA 摘要展示双语完整性、三层提示、来源 HTTPS 格式、难度/题型构成（链接格式不等于来源真实性）。编辑员必须**亲自明确勾选五项批次审核结论、输入不少于30字审核依据、同意承担审核决定责任，并通过浏览器二次确认**。每个单题携带原私有题库 snapshot SHA 和清晰说明：`编辑员批次审核结论（非逐题独立人审）`，后端继续五项 PASS、去重、身份、来源题内容哈希校验，按最多100题一个独立原子事务分批提交。已成功批次不会因后续失败自动回滚，失败会停止并留待处理；不会自动将所有机审合格题认作人审通过。
- 新增 **“03 从正式签核到会员公开”发布验收进度面板**：页面真实调用安全的服务端 `release_status`；部署 Supabase `public.vq_premium_release_preflight_v1` 只读 `SECURITY DEFINER` 函数，仅服务端 `service_role` 可执行，复核管理员 `auth.users.raw_app_meta_data` 权限，不暴露付费内容。成功安装 `general_premium_release_readiness_dashboard_v1` 迁移，使用 `SET LOCAL ROLE service_role` 实际调用验证 `can_publish=false`、所有阻碍以及匿名/普通用户无EXECUTE。原 `general-premium-editor` Edge Function 已升级 v2 ACTIVE，继续每请求 GoTrue JWT 实名校验。
- **现在“正式发布给会员”按钮明确禁用**，并可点击“刷新发布验收”查看基于数据库实际状态的阻碍：题数不足1000、正式收费开关关闭、Stripe Live产品/Webhook未独立验收、真实会员内容读取接口仍固定拒绝、退款到期撤权未端到端验收。没有发布假功能、没有打开收费或绕过私有RLS。
- **本轮真实统计**：私有81题，机器预检合格69，正式签核0，approved 0，published 0，内容/计费开关全部false；25项自动任务全部保持关闭。GitHub CI两条主分支SUCCESS，Pages真实部署SUCCESS。线上真实用户邮箱验证码登录与实际签核**仍需要用户亲自完成**。
- 后续集中做：由用户登录后台完成批次签核与必要抽查，修正/生成有原创价值的新题至1000，验证 Stripe Live 身份/退款撤权/付费读取并记录独立发布验收，解除正式发布阻挡后再实现按钮实际发布操作。



## 2026-12-10｜Premium 在线管理员审核后台已部署（只开放审核，不开放收费）

- **真实网页入口**：https://playviralquiz.com/premium-editor.html （不在网站公开导航中展示）。PR #64 已合并，主分支提交 `66909dc26b8835725fde3065067471db9d8d7876`。GitHub Pages 工作流 https://github.com/guguqi520/viralquiz-ai/actions/runs/48459932754 已成功，包含静态网页构建、Pages 部署和包括 `premium-editor.html`/`premium-editor.js` 在内的线上文件哈希验证。
- **真实服务器**：Supabase Sydney `general-premium-editor` Edge Function v1 已部署为 ACTIVE；管理页面使用原有邮箱8位验证码登录、共享同标签页 sessionStorage 格式，服务器每次从 GoTrue `/auth/v1/user` 验证 Bearer JWT，数据库再次核查可信 `auth.users.raw_app_meta_data.premium_editor=true` 和邮箱已验证。具备读取机审队列、显示私有中英文答案/提示/解题、五项逐题人工核对及说明、累积最多100道后原子签核、拒绝并留痕。服务器用内置 Secret Key 调用唯一受限的 `public.vq_premium_editor_gateway_v1`，服务密钥绝不写入公开页面或 repo。
- **数据库权限**：新公有 RPC 仅 `service_role` 可执行，`anon` 和普通 `authenticated` 均无 EXECUTE；新私有 `general_content.editorial_rejections_v1` 强制RLS且未给予直接读取。真实数据库已完成 `SET LOCAL ROLE service_role` 的状态 RPC 核验及回滚式伪造权限、空审批、错误摘要探针；未真实批准题目。Supabase 安全检查只发现新增拒绝表无 RLS policy 的 INFO 提示，这正是预期私有隔离；未新增普通用户可执行的 SECURITY DEFINER 警告。
- **仍需首次本人登录验收**：测试代码和真实 DB RPC 已验证，但尚未使用用户邮箱验证码完成浏览器端真实会话，因此不能声称本人登录、提交签核已完成。请本人用 ViralQuiz 关联邮箱 OTP 登录 https://playviralquiz.com/premium-editor.html ，逐道核实并勾选五项 PASS，填写不少于20字的真实审核说明，加入待审批队列后点击顶部“正式提交已核对的签核”。如出现实际错误，优先查 Edge Logs、CORS、Auth OTP 及服务器新 Secret Key; 不得绕过检查或注入假签核。
- **实时数量未变**：81道私有题，69道机器预检可进入编辑审核，12道质量阻断；`editorial_signoffs` 0、已正式批准0、已公开/会员可玩0；新三天/月/年卡收费、会员读取及旧成人发布仍保持关闭。25项自动任务仍未开启。
- **下一重点**：真实编辑签核首批69题、修正阻断12题，之后扩容至1000道并完成真实 Stripe Live 会员权益/退款撤权和内容读取端到端验收。不可宣称审核页面上线等于1000道已上线。



## 2026-12-10 普通 Premium 正式审核上线｜已完成安全审批链

- 用户已明确要求立即推进 **1,000道真正审核通过、付费会员可玩** 的普通 Premium 正式上线；25项定时任务保持暂停，不恢复后台每小时任务。
- **已完成真实生产操作：** PR #63 https://github.com/guguqi520/viralquiz-ai/pull/63 已合并（a9fd14208591）；已通过 Supabase `apply_migration` 安装 `general_content.editorial_signoffs`（强制RLS、无公开SELECT/写入）、不可伪造的完整题目内容 SHA-256 签核栅栏、严格验证 auth.users 服务器侧 app_metadata.premium_editor 角色的独立批准函数、**单次事务1–100道审核批量提交函数**和 `security_invoker=true` 私有审核队列视图。
- 生产迁移前执行了完整DDL+对抗审批SQL的 **ROLLBACK预演**；迁移成功后再次执行真实 PostgreSQL ROLLBACK 探针，验证直接把任何题改成APPROVED、伪造编辑员UUID、提交空审批包及未经确认批量审批均被阻止，数据未受影响。主分支审核及收费 CI 全部 SUCCESS。匿名、普通认证用户、service_role 仍无审批函数 EXECUTE 或签核表 SELECT 权限。不可据此称已经有真人签名。
- **实时DB事实：** 私有81题、人工批准0、公开0；机器初筛69可供编辑审核，12条队列记录阻塞（其中11条有已登记重复警告；其余1条有重复解法源）；13条历史QA重复警告；真实签核0；可信 Premium 编辑员角色设置人数0。***不可自作主张给3个已有Supabase Auth账号中的任何一个添加高级权限***；必须由确认过的账号通过受信任身份管理授予 `raw_app_meta_data.premium_editor=true`。未经本人逐题五项真实审稿不能伪造PASS。
- 普通 Premium Edge 读取仍固定拒绝，三个发布/付费/旧成人开关仍为false，新的Stripe Live正式价签/正式Webhook/权益撤权完整闭环尚未验收。内容入库或CI成功均不构成正式上线或真实付款授权。
- **推进优先级：** 身份受限的编辑员真实审核69道/重写12道、每批100题签核入库直到累计1000，随后真实会员支付、读取、到期和退款撤权端到端验收，最后正式开放；测试或机器质量PASS绝不可计为真人签核或线上题。


## 2026-12-10 普通 Premium 加速 QA｜实时已验证

- 用户已暂停全部25项定时任务，仅在当前对话直接推进 Premium 1000道正式上线，不能恢复按小时巡检。
- **生产数据库：** `general_content.questions` 81道全部 PENDING，APPROVED 0、已发布 0；`editorial_candidates` 83、`independent_answer_checks` 83。历史重复警告原12条，本轮新发现一道不同题干但**双语选项/正确答案/完整解析/来源完全相同**的七珠环形计数重复，针对后入库版本已在数据库补记警告，因此合计**13条QA重复警告**；81道私有题中11道关联警告、70道当前无已知警告。没有篡改或删除原问题证据。
- **上线内容读取前置代码：** [PR #61](https://github.com/guguqi520/viralquiz-ai/pull/61) 已合并（aacf5fec），新增纯服务端 LIVE 普通会员资格合约和多组欺诈/取消/退款/争议/跨用户/TEST/18+负向测试，收费 CI 成功。**目前只为离线测试设计**，生产 `general-premium-content-read` 仍固定拒绝内容，不可宣称已授予会员权益。
- **数据库重复防护：** [PR #62](https://github.com/guguqi520/viralquiz-ai/pull/62) 已合并（f4434eaf），迁移 `20261210_general_premium_solution_collision_warning.sql` 已实际应用 Sydney Supabase；私有 `independent_answer_checks` 现在通过 SECURITY INVOKER trigger 自动警告跨批次相同四选项+正确索引+中英文完整解法。迁移不含发布/收费开关修改，不改私有历史题干。已经对生产数据库执行**事务最终 ROLLBACK 的两行合成探针**：重复行自动标警告、独立行不标警告。事后确认测试探针两表均0残留、触发器存在、QA警告13、正式题库81、正式上线0、三种发布开关false、RLS匿名/普通账户读取禁止。
- **必须注意：** 机器质量通过/原创新题候选不等于逐题真人批准；依然缺乏最终认证编辑签核、1000道达标的原创题及 Live 支付会员权益闭环。不要以历史1000+候选题数替代正式会员可玩数量；当前正式可玩仍0/1000。后续优先解决经身份认证的编辑审核、优质题补充和真正安全的正式读取。



## 2026-12-10 Premium 当前真实私有进度（81条待审；本轮已执行生产事务）

- 已以一个受保护数据库事务，将25道不同推理机制的普通 Premium 私有题正式写入 `general_content.editorial_candidates`、`independent_answer_checks` 和 `questions`。事务在写入前校验三种发布开关均关闭、既有正式库56/候选58/机器验算58及跨库中英文重复冲突；三表插入均为25/25，不修改任何旧题，不涉及Stripe、App、免费区或18+。
- **2026-12-10 实际只读验收**：`general_content.questions=81`（81条 PENDING，0 approved，0 published，81条中英文独立题）；编辑候选83、独立数学验算83。81/81具有四选项、三层双语提示、参考来源及符合现有长度的双语解析；与机器警告记录关联的正式私有题为71条无警告、10条有警告（需进一步人工原创性审核）；新25条全部机器检查通过、无已知跨库近似题干冲突。
- 三个发布开关 `general_content`、`general_billing`、`premium_private` 均为 false。正式题库和发布控制表的 RLS ENABLE/FORCE 均为 true；匿名与普通已认证用户无SELECT权限。**注意：所有81题都未通过真实人工编辑最终签名，也没有授权任何普通 Premium 会员读取或交易。**
- 原有分批审核修复 #59 与1–50题灵活私有审核修复 #60 已通过主分支CI并合并，后续优先对71条无机器警告题进行独立编辑审核、对10条警告题进行实质重写；不能把未审核PENDING按原始数量自动审批，也不应该不断堆积参数化模板。用户目前明确暂停全部定时任务，必须在用户发来消息后于当前会话内执行后续工作，**不可声称后台自动继续**。
- 本轮25道私人题及其审核模板来源于此前 ChatGPT 当前对话私有附件 `ViralQuiz_Premium_New25_Deduped_Private_Review_20261210.zip`，绝不上传候选正文与标准答案到公开仓库。正式目标：**1000道合格Premium正式发布且有效会员可玩**，当前实际仍为0/1000。


## 2026-12-10 Premium 1000题专项直接开发（已关闭全部定时任务）

- 用户明确要求停止所有按小时及其他自动定时任务，改为在对话中直接开展 Premium 1000道正式上线工作。已核实25条任务中原8条启用任务全部设置 is_enabled=false，最终0条启用。包括三条Premium任务与个人邮件、日历、到期提醒，除非用户另行要求，不自动恢复。
- GitHub [PR #57](https://github.com/guguqi520/viralquiz-ai/pull/57) 已合并 main [91ae28b8](https://github.com/guguqi520/viralquiz-ai/commit/91ae28b835c54a09b74e160f7c0e456d62960bc6)：离线审核ID必须精确对应题目完整内容SHA-256前24位，拒绝任意替换或过期ID；PR检查通过。
- 原私有50候选与审稿原件完整批次序列化 SHA256=cf04e40717c24ece19395437f6507ce3d18947379012fcbdc1b3837bd0991cf1，经源文件与Supabase相互独立计算比对一致。对 `general_content.questions` 已存在的48条 pending 题以原子事务从旧 `gq-seed-dec09-NNNN` ID 更新为与规范候选哈希绑定的 `gq-<24 hex>` ID。无外键依赖，全部48条版本和状态核验通过；0正式授权。
- 对8条此前已经私有候选审核并机器验证的替换题/新题重新进行完整SHA-256身份比对，排除已存在题干，并以原子事务新增为 `general_content.questions` 中 pending_review、is_published=false。现 **正式私有题库56条待审（完整三层中英文提示和来源56/56，双语题干唯一56/56，规范哈希ID56/56），真人APPROVE 0、正式发布0**。
- 原编辑候选58条、独立答案检查58条、累计已标记重复警告12条。特别注意：正式私有库56条中**仅46条机器答案验证且当前无重复警告，另10条已有重复警告待独立重审/修订**，全部56条均仍为pending，真人审核批准0。已知警告绝不能靠「已暂存」自动清除或变成可出售题目。
- 已对其他话题私有100新题及额外10题重新独立穷举/组合算法复算，110/110数学答案与原记录相符；但原100题只有20种机制且同机制有80条参数化变体，不能宣称110个全新机制，也不能替代中文、事实、来源、玩法、人工最终编辑审查。私有审核包保存在当前对话中，不上传公共GitHub。
- 本轮生产核验：`general_content.questions`、`general_content.release_control` RLS ENABLE+FORCE，anon/authenticated均无SELECT；三个内容/账单/成人发布开关仍false。独立Premium读取Edge Function依旧拒绝内容，不会误给Stripe TEST或游客权益。**距最终1000道经批准、真实会员可玩差距仍很大，任何人不得把56个pending称为上线**。
- 后续唯一内容工作：彻底解决已知重复与版本回退，继续从私有原创候选中只审查、受控准备真正独立合格题；完成人工编辑审核的可追溯APPROVE后再实施安全会员读取和真实权益验证，最终才开放1000道。禁止恢复小时任务、重复Stripe/App/广告/免费区开发。

## 2026-12-10 原生通知持久化队列（不部署、不启用内购）

- `mobile/server/ledger/staged-ledger.sql` 新增独立通知收件箱：Google Pub/Sub subscription + messageId、Apple Production notification UUID 唯一绑定；不可变事件摘要，重复不覆盖，冲突拒绝；仅接受密文、12字节nonce、16字节认证标签及key ID，禁止同一key/nonce重复。5分钟任务租约、优先处理退款、60秒重试、人工审查状态、过期worker不可完成。数据库不验证签名或执行加密，必须由后续可信服务端完成；不能凭此接收并确认真实通知。
- [最终修正提交 e5acceaf](https://github.com/guguqi520/viralquiz-ai/commit/e5acceafe1c626c13be967970828edd85519f93c)，[PostgreSQL 16 CI 48442434344](https://github.com/guguqi520/viralquiz-ai/actions/runs/48442434344) 实际 success，日志确认通知租约、精确退款、权限及回滚测试通过。初始提交因SQL dollar quoting及正则替换错误导致CI失败，修正后通过。仅临时数据库、合成密文、无生产凭据。
- 已核实上一轮 [APK 48433417206](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417206)、[模拟器 48433417434](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417434) 和[移动CI 48433417216](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417216) 成功。本轮构建/移动CI尚待最终核对。iOS [48389269906](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389269906) 仍 failure、job cancelled、日志404 BlobNotFound；需可用 macOS/Xcode 环境，不声称Swift编译已通过。
- 后续需实际AEAD加密/密钥轮换、权威事件对账worker、独立连接并发测试、原子权益投影/撤销、HTTP ACK只在持久化提交后、独立Sandbox和实体测试。worker必须在同一事务检查finish成功，否则回滚全部权益变化；数据库尚未部署，不自动删除待审事件。此前Apple/Google集中人工清单不变，暂无需新增操作。未启用原生内购、收费、商店发布或成人内容。


## 2026-12-10 Stripe Live 商户描述与上线前集中决定

- 本轮 Stripe Live 账户 API 只读核验发现：现有业务介绍仍将全部答题游戏描述为免费，并称自愿贡献不提供额外权益；与计划上线的普通 Premium 付费内容不同。正式开通前需由商户核实并如实更新 Stripe 业务介绍、网站定价/交付、订阅自动续费、取消及退款条款；向 Stripe 确认完全隔离的内容与拟收费业务符合其当前商户政策。不可凭收款资格已启用认定新商业模式已获批准。本轮未修改商户资料、未访问或修改旧商品。
- 目前三款普通 Live 价格仍 Inactive，正式 webhook 端点0，五张私有账本均空、RLS开启，三个发布开关false。仍须完整真实验收及最终确认；不需立即发送密钥或激活价格。


## 2026-12-10 08:11 普通 Premium 私有待审整合（最新库存）

- 复原历史1000题、新100题、原50题、2替代题及其余8候选共1160条私有比对记录。新增2道候选独立双算法复算通过，双语规范化题干及类别未见相同项，另核对相关相近题型及两份方法参考；不等于完整语义原创证明。修正两题难度虚标及中英文表述，重新生成逐题哈希和PENDING人工审核记录。原子事务仅写独立普通编辑表与答案证据表，数据库完整内容哈希及题干哈希均与离线原件匹配。
- 生产库存：58私有编辑候选、58独立答案验证、12重复警告、48正式待审、0真人批准、0正式发布。四张表RLS、正式题库与控制表FORCE，事务内检查三角色无直接SELECT/INSERT/UPDATE/DELETE，三发布开关全部false。未修改正式库、收费、真实会员授权或其他工作线。
- 最新私人2题审核包在本次对话，勿公开上传；使用最新哈希审稿。已知12条重复警告仍待替代，数学验证不等于人工批准。免费600题不重复开发；不要求重复支付或操作发布开关。无新增必须人工事项。

## 2026-12-10 07:17 普通 Premium 私有待审整合（最新库存）

- 本轮新增2道私有编辑候选，独立双算法复算通过、方法来源可访问，与恢复的1150条历史/原始候选（1124个独立英文题干）筛查未发现相同推理机制；不代表穷尽语义审查。两条完整数据库JSONB哈希与离线审核原件一致；新批次保持PENDING，不公开题干、答案或私人审核记录。
- 实际库存56私有编辑候选、56数学核验、12重复警告、48正式私库待审、0真人批准、0正式发布。新增题只进入编辑库；三个发布开关均false，四张表RLS启用、正式题库及控制表FORCE，三角色无直接SELECT。首次事务因算法说明超过100字符约束而整体回滚；缩短说明后重新核验并原子写入成功。无重复插入、无收费、无授权变化。
- 私人新2题审核包在本次对话，按最新哈希审稿，不上传GitHub。旧重复警告仍阻断批准，需真正真人审稿；无需重复支付或更改任何开关。免费600题既有部署48338500529及增长审计48338500704再次核实成功。

## 2026-12-10 06:15 普通 Premium 最新人工审核交接（优先于历史库存记录）

- 免费600题的既有 Pages 48338500529 已核实通过，不重新发布。普通 Premium 目标以用户最新要求的1000道独立优质题为准。
- 私有编辑候选54、独立数学验证54、正式库待审48、重复警告12、真人批准0、发布0。新增2题已通过独立算法与历史语料筛查，原子暂存于私有编辑表，未转正式库；另发现1题数学正确但与公开参考示例完全相同，阻断并退回原创工作线，未写入。其他候选继续待核，不计上线。
- 私有审核交接使用本次对话的独立2题PENDING包及先前更新的50题审核包，逐题核对最新内容哈希与来源；已标记的12道重复题不能批准，待替代。用户实际审稿决定须由本人记录，后续由服务器独立核验。不公开上传私人包、答案或审核记录；不要求重复支付。
- [PR 58](https://github.com/guguqi520/viralquiz-ai/pull/58) 已合入确定性私有审核ID校验，分支 [安全CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48405531008) 与 [增长CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48405530896) 通过，合并提交 578cfb62；main 合并后 CI 待核。本次仅合入四份预期文件。
- 普通内容与计费开关仍false，四张私有表RLS启用、正式题库与发布控制表FORCE，anon/authenticated/service_role 无直接SELECT。本次未复核旧成人开关；未执行任何支付、真实权益或发布操作。


## 2026-12-10 原生交易归属与退款阻断账本（最新原生工作线）

- [最终提交 f3debee0](https://github.com/guguqi520/viralquiz-ai/commit/f3debee0d03b30cc8cbcec2bb53800e02c9fad54)：`mobile/server/ledger/` 新增独立 PostgreSQL 审查草案，持久化平台/交易链/用户及订单归属、不可变付款证据、精确订单退款阻断记录。三天卡固定72小时，单次 token 禁止重复订单及转成订阅；退款先到或后到均阻止迟到的同订单正向证据，其他合法续费订单不受连带影响。通过事务级订单锁、唯一键、复合外键、RLS及权限隔离保护；拒绝 Stripe、跨用户、冲突绑定和续期篡改。仅为数据库证据暂存，不授予权益。
- [PostgreSQL 16 实际 CI 48433417217](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417217) success，日志确认权限、退款顺序、幂等和事务回滚测试成功。中间两次CI失败源于旧测试用例把一次性 token 当订阅链使用，已修正测试并确认最终通过。[移动 CI 48433417216](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417216) success，18项 Python 及既有41项 Node 验证保留。上轮 [APK 48422401840](https://github.com/guguqi520/viralquiz-ai/actions/runs/48422401840) / [模拟器 48422401784](https://github.com/guguqi520/viralquiz-ai/actions/runs/48422401784) success；本轮 [APK 48433417206](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417206) / [模拟器 48433417434](https://github.com/guguqi520/viralquiz-ai/actions/runs/48433417434) 截至核查仍执行中。iOS [48389269906](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389269906) 仍为 failure/job cancelled，日志404 BlobNotFound，尚未确认Swift编译。
- 账本仅在临时CI数据库安装，不在Sydney部署；无公开执行权限。下一阶段：加密 token、持久化已认证通知与游标、可信 worker 接入、并发独立连接测试、订阅换购链及确认/消费、原子普通会员权益投影和撤权；当前部分退款保守阻断对应订单，退款反转及同订单合法期限调整需要单独核验，不自动恢复。Google订阅起始时间并非每期续订起始，不能直接当实际续期账期。尚需独立Sandbox、商户真实API、macOS/Xcode和实体设备测试。既有Apple/Google人工配置清单保持有效；不需现在创建商品、发送密钥或操作付款。没有部署、开启内购或提交商店，成人内容继续隔离。

## 2026-12-10 Google Play 主动退款对账（原生工作线）

- 新增 [Voided Purchases 读取器 07a4b3e2](https://github.com/guguqi520/viralquiz-ai/commit/07a4b3e2b958ad0c13a00fdfd0282bfbd82a2848) 及 [6组回归测试 993389d9](https://github.com/guguqi520/viralquiz-ai/commit/993389d92d5eceeb6de3e15ff1fb0de8e0f3f5fe)：使用固定应用包名和服务端 OAuth 只读查询 [Google 官方 Voided Purchases API](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list)，包含订阅、一次性商品及数量型部分退款；分页读取、保留同 token 的不同续订订单、拒绝重复页令牌、同一订单归属冲突和不完整扫描。返回订单号及 token SHA-256 指纹，不返回原始 token，不直接撤权或推进游标。[移动 CI 48422401830](https://github.com/guguqi520/viralquiz-ai/actions/runs/48422401830) 已核实 success 和实际日志：18项 Python、41项 Node（含6项新增退款对账测试），零失败；真实商户 API 未验证。
- 上轮 [Android APK 48412917441](https://github.com/guguqi520/viralquiz-ai/actions/runs/48412917441) 和 [模拟器 48412917508](https://github.com/guguqi520/viralquiz-ai/actions/runs/48412917508) 已核实成功；新构建 [APK 48422401840](https://github.com/guguqi520/viralquiz-ai/actions/runs/48422401840)、[模拟器 48422401784](https://github.com/guguqi520/viralquiz-ai/actions/runs/48422401784) 待验收。iOS [48389269906](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389269906) 第二次运行仍 failure/job cancelled，无步骤、日志404 BlobNotFound。不能确认 Swift 编译；已不再重复取消并重排同一任务，集中安排可用 macOS/Xcode 环境或 GitHub macOS runner 恢复后再验证。
- 人工配置沿用下方 Google/Apple 集中清单。Google Play API 最长30天检索窗口；自动对账必须保留重叠时间窗口、持久化原子游标和记录、按订单归属撤权，遗漏超过保留期须人工补账，不得假定没有退款。分页有40页安全上限，超限应缩小窗口重扫。真实商户权限、实际退款数据、持久化账本、独立 Sandbox、实体设备及原生购买闭环仍未验收。当前不部署、不确认收据、不授予权益、不开启收费或发布应用，成人内容隔离。无需新增即时用户操作。

## 2026-12-10 Google Play RTDN 认证与退款通知核验（原生工作线）

- [RTDN 读取器 30ae85a5](https://github.com/guguqi520/viralquiz-ai/commit/30ae85a5d14e37896fb4acebba83a7153d6e2c2e)、[官方 Google Auth SDK 11.4.0](https://github.com/guguqi520/viralquiz-ai/commit/6e19877c0f874d47c50e01aafc5c55bae08cdd23)、[当前事件扩展及测试 8314881e](https://github.com/guguqi520/viralquiz-ai/commit/8314881e6abefff8de54f19d3f28586389a30b16)：校验 Pub/Sub 签名 JWT、issuer、受众、服务账号 email/subject、有效期、固定订阅路径和应用包名；处理订阅、三天卡取消、精确订单退款、重复/延迟通知及待人工处理的争议审查。通知仅输出去敏的待核验元数据，不承认付款、不发放或撤销会员、不确认消息、不自动决定退款；需要权威 API 与持久化归属/账本后才能真正履约。参考 [Google 推送认证](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions)、[RTDN 事件](https://developer.android.com/google/play/billing/rtdn-reference)。
- [移动 CI 48412826651](https://github.com/guguqi520/viralquiz-ai/actions/runs/48412826651) 已核实 success：18项 Python 测试，新增7组 RTDN Node 测试通过，实际安装官方 SDK 并拒绝伪造 JWT。[扩展版本 CI 48412917498](https://github.com/guguqi520/viralquiz-ai/actions/runs/48412917498) 已核实实际日志：18项 Python、35项 Node 全部通过、零失败，包含争议审查及计划转换回归。业务测试仍使用模拟签名后 claims，未完成实际 Pub/Sub 推送。
- 上一轮 [Android APK 48400187415](https://github.com/guguqi520/viralquiz-ai/actions/runs/48400187415) 和 [模拟器 48400187408](https://github.com/guguqi520/viralquiz-ai/actions/runs/48400187408) 均已成功。本轮新构建 [APK](https://github.com/guguqi520/viralquiz-ai/actions/runs/48412917441)、[模拟器](https://github.com/guguqi520/viralquiz-ai/actions/runs/48412917508) 尚待完成。iOS [48389269906](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389269906) 重跑后仍失败，macOS job cancelled、无步骤，日志404 BlobNotFound；无证据定位 Swift 编译错误，不把队列取消当作源码错误。
- 后续集中操作：Google Cloud 项目中使用专用最小权限 Pub/Sub push 服务账号，记录账号 email 与不可变 subject ID、固定 subscription 路径及 HTTPS audience；为 Google Play RTDN topic 配置官方发布方权限、经过认证的推送及独立测试通道。**只有可信服务端持久化队列、重复/乱序保护、退款/到期撤权、加密 purchase token 归属保存、独立测试环境均通过后**才实际设置可处理付费事件的推送端点。当前仅保留 token 指纹；未知 token 事件及人工争议审查须安全保存原始凭据并另行核对，不能直接确认或丢弃。尚需 Google voided purchases 主动对账、持久化权益、生产凭据和真机验收。无需现在发送任何密钥、注册付费商品或提交商店。成人内容继续完全隔离。


## 2026-12-10 Apple Server Notifications V2 签名核验（原生工作线）

- [通知读取器 677eff7d](https://github.com/guguqi520/viralquiz-ai/commit/677eff7d86ff4dad80774f95cbb6dec7cd72cf70) 与 [回归测试 7b561045](https://github.com/guguqi520/viralquiz-ai/commit/7b56104582f0bf6a901c8e24bbab2b379b69244e)：新增 Apple 官方 SDK 生产专用 ASSN V2 外层及嵌套交易/续订 JWS 核验，核对 appAppleId、bundle、Production、普通商品与交易链。退款/撤权/到期/扣款失败优先进入对应交易链重新核验；退款反转、重复或延迟通知不能直接延长或恢复会员。缺失用户 token 时必须由已持久化的交易归属解析。TEST 仅作为传输证据。所有结果均不授权、不确认通知、不部署接口；未知事件、非普通商品、错误签名、Sandbox、家庭共享等拒绝。参考 [Apple 官方 V2 通知](https://developer.apple.com/documentation/appstoreservernotifications/receiving-app-store-server-notifications)。
- [移动 CI 48400187343](https://github.com/guguqi520/viralquiz-ai/actions/runs/48400187343) 已读取实际成功日志：18项 Python、28项 Node（7组新通知测试），零失败；SDK 真实安装并拒绝伪造交易签名。通知测试使用模拟解码结果，尚未验证真实 Apple 推送。
- 上一轮 [APK 48389200389](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389200389) 和[模拟器 48389200092](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389200092) 已成功。当前 [APK 48400187415](https://github.com/guguqi520/viralquiz-ai/actions/runs/48400187415) 与[模拟器 48400187408](https://github.com/guguqi520/viralquiz-ai/actions/runs/48400187408) 执行中。iOS [48389269906](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389269906) 上次整体失败，job cancelled、无步骤、日志404 BlobNotFound，已请求仅重跑此 job；未取得 Swift 编译证据，不能推定具体编译错误。
- 后续需 Google RTDN 与 voided purchases、持久化通知 UUID/交易归属与幂等账本、权威 API 再核验、原子退款撤权与到期处理，再实现安全 HTTP 确认、隔离 Sandbox、真实推送与设备验收。App Store Connect V2 通知 URL 必须在受保护的生产端点具备持久化处理后才配置；先使用独立 Sandbox URL。人工配置沿用下方集中清单，不需现在启用收费或提交商店。成人内容保持隔离。

## 2026-12-10 Apple 三天非续费体验卡服务端核验（原生工作线）

- [代码 febac715](https://github.com/guguqi520/viralquiz-ai/commit/febac715e154cd8123460302539ce3549ee31cc1) 与 [回归测试 c08868fa](https://github.com/guguqi520/viralquiz-ai/commit/c08868fadbc2339e510ae1c85055523374b3e1c3)：Apple 服务端生产专用读取器通过官方 Get Transaction Info 和签名 SDK 验证 `general_pass_3d_apple` 非续费订阅，绑定 appAccountToken、bundle、商品及原始购买交易，按原始付款时刻固定72小时，不信客户端期限、JWS 或环境，不支持叠加。拒绝过期、退款（含部分退款标记）、其他用户、Sandbox、家庭共享、恢复交易重置期限及错误商品；同时加严月/年卡退款标记检查。仅返回非授权证据，未部署或激活内购；实际 Apple 商品的原始交易字段、类型和退款行为必须用官方 Sandbox 及真实授权测试进一步核对。参考 [Apple 类型](https://developer.apple.com/documentation/appstoreserverapi/type)、[非续费期限](https://developer.apple.com/documentation/storekit/handling-subscriptions-billing)。
- [移动 CI 48389200004](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389200004) 实际日志：18项 Python 测试、21项 Node 测试（新增4组 Apple 三天卡测试），全部通过；官方 SDK 安装并拒绝伪造签名。Apple 业务测试仍为模拟 API 响应，未使用真实商户收据。[并行 QA 48389200039](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389200039) success。
- 已确认上一轮 [Android APK 48376293080](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293080) 与 [模拟器 48376293096](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293096) success；本轮 [APK 48389200389](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389200389) in_progress/待结果、[模拟器 48389200092](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389200092) in_progress/待结果。上轮 [iOS 48376293148](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293148) failure、job cancelled、日志404 BlobNotFound，无法定位Swift编译错误。为减少服务端/Android-only修改反复替换排队中的macOS构建，已调整 [iOS触发路径 84684d82](https://github.com/guguqi520/viralquiz-ai/commit/84684d828831980f487e1b30059cc74a2ad22437)，[新iOS运行 48389269906](https://github.com/guguqi520/viralquiz-ai/actions/runs/48389269906) queued/待结果，尚未确认Xcode编译。
- 仍需 Apple Server Notifications V2、Google RTDN/voided orders、持久化权益、事务幂等及退款/到期撤权、独立Sandbox、依赖锁文件、真实签名构建与实体手机测试。人工操作沿用既有 Apple/Google 集中清单，Apple三天商品拟配置非续费订阅、最终须核对注册字段与恢复购买。无需现在创建收费订单、发送密钥、启用内购或提交商店。成人内容继续完全隔离。

## 2026-12-10 03:12 普通 Premium 真实库存同构警告补录（覆盖旧库存描述）

- 实际私有库逐题读取并对照同构解法：原已入库的48条待审题中新增10条重复机制警告（原批次序号11、26、33–35、41–42、46–48）；保留每个同构组的一道代表题。原39/43警告保留。通过锁表、计数、题干SHA256、机器核验及发布开关检查的原子事务，仅将10条 QA duplicate-warning 从false改为true；无题干、答案、正式题、旧证据删除或批准。独立查询已确认：52私有候选、52数学核验、12重复警告、48正式待审（其中10存在警告、38暂无已登记警告）、0真人批准、0发布。不能将38视为最终通过去重。
- 四表RLS仍启用，questions/release_control仍FORCE；anon/authenticated/service_role均无SELECT；general_content/general_billing/premium_private发布开关均false。下一轮不得重复插入或删除48题；10条已入库但新增警告的题必须先解决重复，后续审核不可沿用旧证据。
- 已恢复Library中原1000、新100及最新10道私人源文件，原50题文件与生产库JSONB序列化全文SHA256完全匹配。生成新私有审核交接ZIP（仅内部文件 `ViralQuiz_PRIVATE_Pending_Integration_Review_20261210.zip`）：50题带12条阻断标记及全新PENDING哈希模板；另外10题重新独立计算全部答案并修正4题的翻译、镜像定义及无效干扰选项，10/10与原算法证明答案哈希匹配。与1150条历史/原50候选核对无相同双语题干或分类名，但分类名与精确匹配不等于完整语义去重；未核验实时来源，暂不写入新10题。私有包不进入GitHub。
- 真人编辑请用最新带阻断标记的私有候选及对应新哈希模板，不使用旧50题审核记录。先拒绝或重写12条同构警告；10题新批次仍需独立语义、来源与真人审核。没有新增收费、授予权益或部署操作。免费600题既有Pages成功，不重复开发。

## 2026-12-10 Google Play 三天体验卡独立收据核验（原生工作线）

- [提交 6c8dc77f](https://github.com/guguqi520/viralquiz-ai/commit/6c8dc77f2ab7714431bc6e0e202e5d5abd413364) 在 `mobile/server/google-subscription-reader.cjs` 新增只读 `readPass`，按 [Google 官方 productsv2 GET 契约](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2/getproductpurchasev2) 核对服务端 OAuth、同一 HMAC 用户绑定、普通三天商品、订单、购买状态、单件未退款数量、消费/确认状态；固定从支付完成时刻计算72小时，重放不延长时效，拒绝测试、待付款、已取消、已消费及错误商品。仅返回非授权证据，未接入生产路由或数据库。三天卡正式商品 purchaseOptionId 尚须注册并核对；暂拒绝促销、租赁、预购与数量叠加，已消费订单只能在未来持久化账本中核对，不能再次发放。尚须 RTDN、voided orders、幂等订单和 token、确认/消费及撤权闭环。
- [移动 CI 48376293321](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293321) 实际成功：18项 Python 检查、5组新增三天卡安全测试，以及官方 Apple SDK 签名拒绝测试通过；[并行 QA 48376293133](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293133) 成功。Google 测试采用模拟响应，未验证真实 Play 商户订单。
- 上一轮 Apple 服务端提交的 [Android APK 48364541547](https://github.com/guguqi520/viralquiz-ai/actions/runs/48364541547) 与 [模拟器 48364541700](https://github.com/guguqi520/viralquiz-ai/actions/runs/48364541700) 已成功；[iOS 48364541517](https://github.com/guguqi520/viralquiz-ai/actions/runs/48364541517) 整体失败，macOS job 被取消，无步骤，实际日志 404 BlobNotFound，不能宣称 Swift 已编译。最新 Android [构建](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293080) 与[模拟器](https://github.com/guguqi520/viralquiz-ai/actions/runs/48376293096) 待核实完成结果。
- 人工事项沿用下方 Apple/Google 集中清单，不重复催促。仍需实体 Android/iPhone 测试、实际商品配置、Apple 非续费三天卡读取器、服务端通知与退款撤权、持久化权益及隔离 Sandbox。未开启原生内购、真实收费、发布或成人内容。


## 2026-12-10 Apple 服务端普通订阅签名核验

- 已提交 `656326d`：在独立 `mobile/server` 引入 Apple 官方 App Store Server Library 3.1.0。生产专用读取器通过 Get Transaction Info 和 Get All Subscription Statuses 获取签名交易及最新签名续订状态，在线证书检查开启；校验固定 bundle ID、appAppleId、普通月/年商品、appAccountToken、原始交易链、到期、退款撤权、ACTIVE 状态，不接受 Sandbox、家庭共享、三天非续费、异常签名或其他用户。只返回证据，不授予权益、不开通购买、不部署。
- 最新已完成 Android [APK](https://github.com/guguqi520/viralquiz-ai/actions/runs/48352691820) 和[模拟器](https://github.com/guguqi520/viralquiz-ai/actions/runs/48352691665)均成功；[iOS](https://github.com/guguqi520/viralquiz-ai/actions/runs/48352691763)仍为整体失败、job cancelled、日志 404，未证明 Swift 编译成功。新的提交触发 CI，核对后才可记为通过。
- 仍需 App Store Connect 的数值 appAppleId、专用 In-App Purchase API key/issuer ID/key ID、Apple 官方 DER 根证书（仅进入服务器密钥与信任库）、Sandbox 测试账户、实体 iPhone；需另做完全隔离的 Sandbox 读取器和真实测试交易，禁止 Sandbox 证据进入生产权益。还需 App Store Server Notifications V2、Google RTDN/voided orders、三天卡、跨平台持久化幂等/撤权和实体设备验收。SDK 的直接依赖固定版本，生产部署前仍需生成并审核完整传递依赖锁文件。无需现在上传或启用购买。


## 2026-12-10 原生 App 核验与 Google 服务端订阅读取（本节更新 Android/iOS 历史状态）

- 最新原生 StoreKit 2 桥接提交 `afc0925d` 对应 [Android APK](https://github.com/guguqi520/viralquiz-ai/actions/runs/48339996795)、[Android 模拟器](https://github.com/guguqi520/viralquiz-ai/actions/runs/48339997434)、[移动插件测试](https://github.com/guguqi520/viralquiz-ai/actions/runs/48340003110) 均成功。iOS [48339996880](https://github.com/guguqi520/viralquiz-ai/actions/runs/48339996880) 显示整体 failure、macOS job cancelled，日志 BlobNotFound/404；不能推定 Swift 已编译或确定失败原因。
- 新增独立 `mobile/server/google-subscription-reader.cjs`：实际使用固定 Google Android Publisher subscriptionsv2 GET 接口，服务端 OAuth 和 HMAC 用户绑定，核验普通月/年产品、当前订阅账期、订单及状态；拒绝测试购买、错用户、错产品、未生效或到期、系统/开发者取消及未知状态。已正常取消自动续订但尚未到期的用户仅保留当前账期证据。只返回证据、不授予权益、不创建订单、不确认收据；尚未接入 API 路由、生产数据库或原生购买。三天体验需要独立一次性购买与 voided orders 核验。对应 [CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48352718619) 执行模拟 HTTP 安全测试；真实 Google API 未验收。仍需持久化 token 唯一绑定、RTDN、退款/撤权、base plan、替换订阅、确认购买及真实 Google 测试。
- 集中操作时：Google Play Console 配置普通月/年订阅的商品与 base plan、三天独立商品、许可测试员、最小权限 Play Developer API 服务账户以及 RTDN；OAuth 密钥和长期稳定的账户 HMAC 密钥只进入受保护服务器，不上传仓库或客户端。Apple 仍需 App Store Connect、独立商品、签名/证书、App Store Server API 专用密钥和官方根证书、Sandbox 账号及 iPhone。无需现在开启真实购买或上传商店；待两套可信服务端核验与撤权、实体 Android/iPhone 测试及内容权益验收全部通过后集中处理。


## 2026-12-10 普通 Premium 私有替代题受控整合（本节优先于历史数字）

- 本轮完成实际私有写入：保留原50候选和2条原始重复警告，在独立批次 `premium_replacement_dec10_v1` 安全新增2条待审候选及2条机器答案核验记录。原候选不覆盖、不删除；正式 `questions` 仍48条待审、0 approved、0 published。候选与正式库存不是可相加的独立题量。
- 读取原私人替代附件并验证全内容 SHA256；两题分别独立穷举32种状态和21个可达状态，答案核验2/2，双语选项和三层提示结构通过，方法来源网页均可访问。仅与当前50条私有候选检查题干和分类重复，并针对相关题型人工智能复核；未完成与全部1000条原候选及其他并行私有批次的语义去重，故本轮只进 editorial_candidates，不进正式 questions。方法来源不等于答案证据。所有真人批准仍为0。
- 原子事务锁定相关私有表，核对48/50旧库存、2条原警告、RLS、三开关false及角色权限后才写入；提交后独立查询确认52条候选、52条匹配题干哈希的机器QA、2条旧警告、0授权，正式题库48条未改变。四表RLS启用，正式题库与发布控制FORCE，三个客户端/服务角色均无直接读写权限；候选和QA表尚未FORCE。三个开关仍false。
- 人工交接：审核时使用最新私有候选的全内容哈希，原39/43不可批准；替代题须先与全库完成语义新颖性复核，再进入正式待审队列。不要重复写入该批次或把两条候选当成已批准。私有题目、选项和答案不进入公开仓库；不触碰 Stripe、App 或发布权限。
- 免费600独立题已通过 [Pages 48338500529](https://github.com/guguqi520/viralquiz-ai/actions/runs/48338500529) 实际线上文件验证和 [增长审计48338500704](https://github.com/guguqi520/viralquiz-ai/actions/runs/48338500704)；上一轮 [普通会员CI 48332995702](https://github.com/guguqi520/viralquiz-ai/actions/runs/48332995702) 成功。无需重复发布免费题或重复生成审核工具。

## 2026-12-09 普通 Premium 真实私有入库进度（最新核验；不可误报已上线）

- **已执行并验证的受控数据库写入：** Sydney Supabase \`general_content.questions\` 从 0 变为 **48 道**，全部 \`editorial_status=pending_review\`、\`is_published=false\`、无人工审稿时间、无发布时间；逐条对照私有 \`premium_priority_50_dec09\` 候选题，题干、正确答案和解析 48/48 匹配，提示中英三层和参考来源字段 48/48 完整。操作使用原子事务，只选择机器答案独立核验 PASS 且未标记重复的 48 条，未删除、批准或公开候选，未修改已有 50 条机器 QA。
- **不计入已上线：** 已知两个重复警告原第39、43题仍待重写并再次验证；私有候选原50条仍全部保留待真人五项编辑审核，正式 \`approved=0\`，\`published=0\`。
- **生产访问控制回归：** 正式 \`questions\` 和 \`release_control\` 两表 RLS ENABLE + FORCE、0 policies、anon/authenticated/service_role 无 SELECT 授权。general_content、general_billing、premium_private 三种发布开关均仍为 false，普通 Premium Edge Function 仍固定拒绝付费内容读取。**不可**用 TEST Stripe 收据解锁或打开 LIVE 收费。
- **1000道私有候选的真实质量深审：** 从其他话题已有的 20 批私人ZIP逐题扫描，\`1000/1000\` 基本四选项结构可解析，但 \`0/1000\` 含必需的三层双语提示，仅 \`25/1000\` 达到现有双语解析长度门槛；近似推理模板 \`232\` 种，另外 \`768\` 道为重复模板额外变体，来源 \`1000/1000\` 均指向同一个资料域名的通用数学条目。**尚不具有正式1000题的质量发布条件**，不能伪造真人 APPROVE 或宣称会员已经能玩。
- **接续的高优先级任务：** 先解决第39/43题同构重复；从私人1000题重写重复模板、实现有思路的递进提示与深度双语解析、完成独立算术/来源/事实及可玩性审核；然后依据真实真人审核结果分批受控入库，逐步进入 \`approved\`，真实商业授权验证后再另行单独开启发布。不得在公开仓库上传任何私人Premium题干/答案。其他工作线不要把当前48条私人待审题当上线题或回滚它们。


## 2026-12-09 普通 Premium 已知同构题审核阻断（待 CI）

- 实际只读核实：私有候选 50 道、正式题库 0 道、人工批准 0、已有机器重复警告 2 条。正式题库和发布控制两表 RLS FORCE；候选与机器 QA 两表启用 RLS 但未 FORCE，anon/authenticated 无 SELECT；三个发布开关 false。候选与机器证据不公开。
- 发现现有离线 UI 和入库预检没有针对已知重复警告的硬阻断；修复为必须拒绝或私有重写并重新生成哈希模板，旧审核不能把未解决警告直接批准。另发现同类题型多处集中，需要继续私有重写及人工新颖性审查。
- 明早人工审核以最新候选版本及匹配哈希为准；机器算法验证不是人工批准。旧证据暂保留，不覆盖数据库，私有新题不能上传 GitHub。预检与正式部署仍须分别验收。

## 2026-12-09 当前上线关口（依据已实际执行的 CI、Supabase 与 Stripe 检查）

- **普通 Premium 私有内容：** 第一批50题已在 Sydney `general_content.editorial_candidates` 私有待审核区，50/50具有三层双语提示及完整解析，另有50/50经独立编程算法核验答案；2条（原第39、43题）出现同构重复警告。专用私有 `independent_answer_checks` 保存数学审核证据，RLS保护。**仍无一条真人APPROVE；正式 general_content.questions 为0条，所有发布开关关闭。**另有24道私有新题独立数学验证，仍待编辑，不能当已上线题库。
- **新增正式入库字段：** `general_content.questions` 已新增必须具备的 `hints_en`、`hints_zh`、`source_urls` 及非空/三层约束，`general_private_import_preflight.py` 同步转存提示和来源；[题库 CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48332332407) 已通过。不能单靠字数、公式或者AI核验结果代替真人编辑批准。
- **Stripe Live：** A$2.99三天体验、A$9.99月卡、A$79.99年卡三项真实独立 LIVE Price 已核对并记录于上线配置，但均未激活，站点无正式收费；独立 Live Webhook 当前只提供签名验证诊断，**没有可处理付款、续费、退款撤权的完整生产履约**，勿创建公众扣款链接。现有会员销售相关条款/税务/真实出款状态及取消退款流程仍需完整生产审查。历史 TEST 收据不可作为正式会员授权。
- **Android：** Capacitor Android Debug APK 及模拟器曾成功；当前已编译接入 Google Play Billing 9.2.1 原生商品查询插件的 Debug APK（[编译 CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48330741270)成功；[Billing 桥接后模拟器启动](https://github.com/guguqi520/viralquiz-ai/actions/runs/48330741204) 同样成功；[内部 Debug APK Artifact](https://github.com/guguqi520/viralquiz-ai/actions/runs/48330741270/artifacts/16298271825) 已确认存在），客户实际扣款入口仍关闭。需要真实 Play Console 数字产品、服务端 Google 收据/RTDN/退款/取消核验、实体设备购买测试、正式签名 AAB 和 Google 审核；不能将网页 Stripe Checkout 作为 Android 数字会员内购。
- **iOS：** [上一次模拟器 CI](https://github.com/guguqi520/viralquiz-ai/actions/runs/48330741227) 整体失败，macOS job 被取消，日志下载返回 404，不能判断 Swift 编译错误。已提交 [StoreKit 2 原生商品查询桥接](https://github.com/guguqi520/viralquiz-ai/commit/afc0925d5dedf75d1125983dcc1ac381dc896504)，接入 Capacitor 9 SwiftUI，等待真实 Xcode 编译。拟定独立商品 ID：`general_premium_monthly_apple`、`general_premium_annual_apple`（自动续费），`general_pass_3d_apple`（拟为非续费订阅，最终以店内产品设计验收为准）。未注册商品、未开启购买或完成交易。仍需 App Store Connect 身份/商品/签名证书、可信服务端 Apple 签名交易和通知核验、退款/到期撤权、iPhone Sandbox 真机验收；未发布 IPA。
- **人工操作归并：** 等自动化完成可核验的付费内容及店内服务端闭环后，用户只需集中安排一次 **真人审稿/本地审核 JSON 导出、商户税务与条款验收、Google Play 产品及实体 Android 购买验收、Apple App Store Connect / iPhone 真机验收**。不分拆为夜间逐条问题，也不要上传未完成 App。三条分别的每小时开发任务已启用，早间汇总继续去重。
- **隔离原则：** 18+ 永远不与普通 Premium 共用表、发布通道或收费商品；公共 GitHub 不接收任何未公开私有题目与答案；所有内容、收费、广告、App 公共发布均仍关闭，必须根据最新独立证据逐项解除。


## 2026-12-09 品牌咨询隐私与转化交接（待部署验证）

- 发现赞助页的主要按钮会直接创建公开 GitHub Issue，品牌客户可能误提交商业资料。已移除该公开提交入口，将 CTA 改为合作简报准备；Contact 页公开 Issue 仅允许非敏感纠错和技术故障反馈。普通页面不再重复成人隔离说明。新增离线回归；没有虚构私密邮箱、没有收集表单数据、没有开启广告或付款。
- **唯一待人工操作（品牌咨询）**：在域名服务商管理 playviralquiz.com 的 Email forwarding / Email routing 页面建立专用业务地址（例如 partnerships@playviralquiz.com，仅建议、未创建），转发到你选定的私有收件箱；从另一邮箱发测试信并确认收到及可正常回复，确认公开业务地址后再更新 sponsorship.contact_url、sponsor.html、contact.html。在验证前保持 contact_url 为空；不要把个人邮箱、转发目标或商业咨询内容提交到公开 GitHub。不改变域名 DNS 或邮件设置，实际服务商尚未核实。
- 20:07 再次只读核实：普通私库0题、两表强制RLS、三个发布开关false，购买3、收据2、抑制1；此前失败的会员CI已由最新 main 48297386743 成功替代。PR 51 有冲突，重放其三份业务页面和回归代码，保留 main 最新清单。Stripe 本轮未独立复核，不改动支付配置。

## 2026-12-09 会员转换预览：未知订阅状态不假定有效

- 已修正普通会员展示模型将 unknown/free 状态的月费、年费当作生效订阅，显示转换或续费管理的缺陷；现在提示先核实订阅状态，不计算账单、不建议立即变更。三天卡同套餐重复购买分支不再被通用同套餐判断遮盖。页面缓存版本同步更新；仅离线预览，未改变优惠政策或实际权益。
- Sydney 只读核实独立普通题库0题、两表强制 RLS、三个发布开关关闭、购买3/收据2/抑制1。最近 Pages 48238568392 已成功，174题审核包仍使用 D 项最新链接；不增加人工审核步骤。
- 本轮分支待 CI；没有 DB 写入、收费、退款、取消、发布或广告开关操作。服务器实际抵扣资格及一次性消费防重仍待实现和独立批准。

## 2026-12-09 会员转换预览：已结束订阅与生效订阅区分

- 实际 Stripe TEST GET 列表（无分页）：年费 7999 active，两条月费 999 canceled；旧代码在取消/过期状态下仍会先走月转年、年转月、同套餐管理分支。已修订展示模型及 plans.html 状态选择，已结束的月年订阅须先核对再明确选择新订阅，不显示已结束订阅的按期转换/差额或首笔应付金额；选择免费则无需再取消。状态由访客自行选择，仅为演示，非服务端账单判断。
- 新增离线回归，所有报价、优惠、收费、真实权益及成人访问始终关闭。尚需独立的服务端抵扣一次性校验、实际授权撤权验收；不以展示模型代替。
- Sydney 只读核实普通私库0题、两表 RLS FORCE、三个发布开关 false、购买3、收据2、订阅抑制1；main 4c581182 对应 [Pages 48233340954](https://github.com/guguqi520/viralquiz-ai/actions/runs/48233340954) 已成功。公开日更仍为12月7日。
- 已确认上轮 main 免费审核 CI 48226297867 的 Artifact 上传成功：[174 题最新已核实审核包](https://github.com/guguqi520/viralquiz-ai/actions/runs/48226297867/artifacts/16246609274)，12月16日到期。仍需逐题人工审核，D 项不变。无新增人工操作。
- 本轮分支修复须通过 CI 后再合入；未变更 DB、Stripe、广告或支付配置。7天抵扣是否涵盖已到期的3天通行证仍待正式政策确认，暂不改变既有资格或开启优惠。


## 2026-12-09 免费候选修订冲突处理（等待本分支 CI）

- PR 43 已通过旧分支 CI 48219511340，但与后来隐私及变现清单变更冲突。本分支在 main `ba4aab84` 上逐段重放 A37、A48、B41、C32、C48 的条件修订及回归，保留新清单内容。174 道仍全部待人工审核，不发布；D 项使用最新成功 main 审核包，不用旧 CSV。
- 只读核验普通私库 0 题、两表 RLS FORCE、三个发布开关 false；Stripe TEST 年费 active、两条月费 canceled；最新核实成功 Pages 48224402651。免费 AI 草稿 CSV 独立导出安全 CI 48225799420 已成功，未调用付费 API。

## 2026-12-09 公开网页去除访问者所在地联想（用户明确要求）

- 用户要求不要在网页上显示特定城市的时间，也不要在网站、营销文案和公开介绍中暴露或暗示其个人所在地。此要求优先适用于所有今后公开文案及网站 UI。
- 已把 `daily.js` 中向访问者展示的双语城市时间标签替换为中性「Daily challenge / 每日挑战」，将「按某城市日期轮换」替换为「每天轮换」，不再显示具体城市名称。
- 已更新 `index.html` 的日更脚本缓存参数至 `daily.js?v=3.9`，让老用户获取修订后的网页；已增加首页自动测试，阻止城市时间、所在地推断性文案回归。
- 内部任务仍需稳定的日期轮换时区配置，它**不是用户个人所在地**，不得把技术配置解释成或宣传成个人位置。正式对外只说「每日精选／每日挑战」。
- 以上变更不涉及题目内容、收费、身份认证、广告、18+、个人账户数据或位置收集。独立检查网站构建发布结果后再声称实际对外上线。



## 2026-12-09 商业变现与会员生命周期：第一阶段代码已实施

- 根据用户“做吧”的授权，已创建营销策略文档 `MONETIZATION_MEMBERSHIP_GROWTH_2026-12-09_ZH.md`；实施可安全上线的价格/营销页面，不开启实际交易。
- 新增 `general-plan-lifecycle.js` 非账单权威的纯展示模型：A$2.99三天体验卡→客户明确选择月费/年费；月卡→年卡需服务端报价/按比例计算；年卡→月卡建议在期末生效；取消及续费管理独立处理。匿名访客只看示例，不获得折扣或订阅授权。
- 建议未来实施**体验卡7日内首次升级抵扣A$2.99一次**，候选月费首笔A$7.00、年费A$77.00；不是已经创建或生效的 Stripe Coupon。只读设计要求服务端核实历史购买、所属账号、无退款/争议/抑制、未使用过且不可叠加优惠。不会自动给客户扣款续费。
- `plans.html` 已提供升级/降级规划与年卡比12期月卡省约 A$39.89（约33%）的示例；`index.html` 免费玩家完成一局后有可选的会员方案比较链接，免费游戏仍可继续。没有假折扣倒计时、自动订阅或 Live Checkout。已加入 `tests/general_plan_lifecycle_test.cjs` 与 `tests/test_general_growth_lifecycle.py`，并纳入普通计费 CI；[会员策略 CI 48219720984](https://github.com/guguqi520/viralquiz-ai/actions/runs/48219720984) 成功。
- `ads.txt` 已存在公开 Google AdSense 发布商记录，`monetization-config.json` 中补记同一发布商 ID；`adsense_readiness.py` 和 `tests/test_adsense_readiness.py` 检查发布商匹配、Adsense Ready 状态、CMP/隐私、广告脚本。**广告未开启，AdSense dashboard Sites 是否 Ready 未独立核实；不能声称已有广告收入。**
- **下一步不需要再写营销空方案**：优先（1）普通 Premium 内容真正审核入库/账号访问及撤权；（2）服务器 Stripe TEST 隔离地校验主动升级、期末变更与试用抵扣，禁止重复付款；（3）获得 Google AdSense Ready、CMP 和广告内容审核后才放广告；（4）建立非公开的品牌赞助咨询渠道而非 GitHub 公开 Issues；（5）监测真实站点流量和转化后再优化促销力度。
- 真实 Stripe LIVE 价格/优惠券/主动订阅变更、付款、公开付费题库和 18+，以及 AdSense 广告脚本启用，都需要分别满足安全验收及具体的上线操作许可；本次未执行以上敏感操作。


## 2026-12-09 免费原创题语义去重质量修复（已通过 CI）

- 检查免费候选稿内容时发现，`drafts/free-candidates-2026-12-08-c.json` 第46题（0-based 索引45）与 `drafts/viral-original-puzzle-prototypes-2026-12-09.json` 的旧 `digit-constraints` 原型，虽然中英文题干不同，但都是“百位为个位2倍、十位比个位大1、数字和13”且答案为643，属于**语义重复**，不应计为两个独立原创谜题。
- 在12月9日原创草稿中用新的 `modular-code` 三转轮按键模3运算题替换重复原型，题干/答案/解释中英配套；保留第C批原有已编号草稿、不更改已公开题库。
- 更新 `tests/test_viral_original_prototypes.py`：对新原型进行模3计算核验，明确检测旧643约束与新题不同。当前只是针对已发现的语义重复的定向回归，不能声称已对174题做完全部语义审稿。
- [免费审核 CI 48217784053](https://github.com/guguqi520/viralquiz-ai/actions/runs/48217784053) 成功，**最新174题审核 CSV 已重新生成**；此前下载的审核 CSV 对原型内容及不可变 ID 已过时，务必使用本次最新 Artifact。
- 新题仍为 PENDING，不能将离线数学验证代替编辑事实/语言/可玩性批准。当前没有新增已发布题目，不更改收费、会员或18+访问权限。



## 2026-12-09 免费题人工审核工作台已完成（可开始按 5–20 道分批审核）

- 已实现 **`tools/free-editorial-review.html`** 本地离线审核页面。浏览器内打开完整 `viralquiz_free_editorial_review.csv`，逐题显示中英题干、4 个选项、待核实答案及解释，编辑事实/翻译/可玩性三项 PASS/FAIL/PENDING、APPROVE/REJECT/PENDING 和备注；可以随时导出 CSV，再次导入继续审核。
- 工具不会联网、不写浏览器持久化、不自动授予编辑批准、不改动候选原题、ID 或答案。导出的全部字段与原审核 CSV 顺序一致，仍必须经过既有 Python `validate_free_editorial_review.py`、`stage_reviewed_free_candidates.py`、`free_release_preflight.py`、`free_review_chain_audit.py` 检验，不能自动发布。
- 新增 `tests/test_free_editorial_review_ui.py`，在 Node 中真实测试 CSV 引号、换行、中文、174 行往返、重复 ID、非法审批状态，以及浏览器离线安全；[自动审核 CI 48216722343](https://github.com/guguqi520/viralquiz-ai/actions/runs/48216722343) **成功**并重新生成可下载的 `viralquiz-free-editorial-review` Artifact。
- **需要的具体人工动作已经收敛为一项**：下载审核包，用本地审核页面先审 **5–20 道**，严格核实答案和中英内容，导出 CSV。详细步骤见 [免费题审核操作说明](https://github.com/guguqi520/viralquiz-ai/blob/main/tools/FREE_EDITORIAL_REVIEW_ZH.md)。其余候选保持 PENDING。不要把通过离线校验误称为已发布，真正发布仍需另行授权和 Pages 验证。
- 174 道候选仍无证据证明已有人工 APPROVE；当前实际已公开约 480 道独立题目，不计入这些待审题目。普通 Premium 私有题库目前空表，真实会员解锁和 Live 收费仍关闭。



## 2026-12-09 免费题目支持「分批审核合格、分批准备」（代码和 CI 已验证）

- 已修复 `stage_reviewed_free_candidates.py` 的全局阻塞：原先 **174 道题必须全部做完审核才能准备其中任意一道获批题**。现只需至少一条真正的 `APPROVE`，且该条事实、翻译、趣味三项检查均 PASS；同一审核表中仍可包含 PENDING 或 REJECT，**只提取明确通过的题目**。
- `validate_free_editorial_review.py` 仍逐行检查 **全部 174 条候选的不可变 ID、答案、中英原文和记录完整性**，不能借未审核行绕过原题内容核验。输出新增 `pending_count` 和 `partial_human_review` 明示审核尚未完成。
- `free_review_chain_audit.py` 现对分批审核包校验准确的已批准 ID、原始 CSV SHA-256、题目和答案、`approved_count/rejected_count/pending_count`，数据篡改或待审核数量不匹配会拒绝。
- 最新[免费题审核 CI 48215898207](https://github.com/guguqi520/viralquiz-ai/actions/runs/48215898207) **成功**，新增测试覆盖只审核 1 道、其余 173 道待审仍可准备、PENDING 不会入包、错误状态/数量被拒、相同审核包不可覆盖等。
- **没有自动批准或发布题目**，正式发布仍须独立许可及公开站点回归验收。审核时可先选 5–20 道把关，经过人工逐题 PASS/APPROVE 后再准备这一批，未批准的其他候选可以继续排队，不必一次审完 174 道。



## 2026-12-09 免费找不同重复题实际修复（网站已成功部署）

- 直接逐题核对 `questions.js` 与 `ai-questions.json` 的完整题干、选项数组、正确答案指纹，确认原 130 道找不同中有 **4 组完全重复的16格棋盘**（不是仅题干重复）。
- 已更新 `smart.js` 的 `freshRound`，按标准化题干、完整选项和答案索引只从不同题中发牌；旧本机已玩记录里的重复索引转换为首个规范题的索引，保留随机挑战不重复机制。每日固定挑战在 `index.html` 也改为从去重后的题池抽题。
- **保留原始题库顺序及分享序号**，避免破坏已分享挑战链接；本轮没有删除用户可引用的旧题，也没有添加未经审查的题目。浏览器脚本版本更新为 `smart.js?v=3.7` 防止旧缓存。
- 新增 `tests/smart_deck_dedupe_test.cjs` 并由 Pages 构建执行，覆盖 130/126 找不同实际指纹、连续局不重复、旧本机记录兼容和分享原索引未改变。
- [Pages 部署与完整测试 48214226918](https://github.com/guguqi520/viralquiz-ai/actions/runs/48214226918) **成功**；实际公开题库文件条目仍 484，独立题目指纹仍为 480，差 600 目标 120；原始4处重复数据保留供历史兼容，只在新游戏抽题时排除。
- 下一阶段优先推进 174 道免费候选的独立人工编辑审核及发布批准；不得将尚未审核内容当作已上线题目。普通 Premium、LIVE 收费及成人隔离开关不变。



## 2026-12-09 新增 12 道原创双语烧脑题（审核包已生成，尚未发布）

- 新增 `drafts/viral-original-puzzle-prototypes-2026-12-09.json`，包含 **12 道**原创全年龄逻辑原型（组合、时间角、平均速度、密码约束、排列、卡片翻转等），均附中英文题干、4 个选项、答案和解释；标记 `human_review_required=true`、`publication_authorized=false`。
- `tests/test_viral_original_prototypes.py` 检查数学答案、双语结构、重复题及与现有公开题库冲突；平均速度验算改用 `fractions.Fraction` 避免浮点截断错误。最新[免费审核 CI 48213321663](https://github.com/guguqi520/viralquiz-ai/actions/runs/48213321663) 已通过 **76** 项测试。
- 已成功生成包含 **174 道**待审免费候选题的 CSV 审核包，全部 0 人工批准、0 已发布：150 道普通候选＋之前 12 道原创原型＋新增 12 道。审核包可以从[本次工作流 Artifacts](https://github.com/guguqi520/viralquiz-ai/actions/runs/48213321663) 的 `viralquiz-free-editorial-review` 下载；Artifact 一周保留，过期后可安全重新生成，不需要 API 付费。
- 需人工事实、翻译、答案与可玩性审核，不能把原型结构测试当成人工批准。即使 174 道全获批准，发布仍需要单独验收。
- 当前公开免费题库独立题目约 **480 道**，需要至少再发布 **120 道不重复的已批准题**才到 600。不要把审核包计入已经上线数量。普通 Premium 独立私有题库仍为 0，原有 TEST 付款和正式权益开关不变。



## 2026-12-09 普通 Premium 私有审核提速：本轮开发已验证

- 增加 `general_private_review_template.py`：对 50 道普通 Premium 候选，生成**50 个 PENDING 决定、固定题目哈希和稳定 gq ID**；禁止覆盖已有审核文件，禁止将私人候选或审核文件写入公开仓库。
- 增强 `general_private_import_preflight.py --private-output`：只有完整的五项人工 PASS 和审稿决定、50 题质量门槛、内容哈希、双语 Schema 结构均通过，才在**私有本地路径**创建待入库 JSON；默认不写输出，绝不连接数据库；输出含完整私人候选正文，不得发布到 GitHub。
- 新增 `tools/private-premium-review.html`：在本地浏览器打开私有候选 JSON 和模板，逐题查看双语题目、选项、正确答案、解释及来源，记录人工审核并导出 JSON；代码不执行网络请求、不自动批准。
- `tools/PRIVATE_PREMIUM_REVIEW_ZH.md` 已提供完整离线操作路径和安全限制。新增的审核模板、私有待入库及浏览器 UI 安全测试已通过 [题库自动 CI 48212759837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48212759837)。**这只是工具准备成功，不代表已有50道通过人工审核的新题。**
- 加速原则：从今后优先推进真实可审核原创内容及免费候选 162 题的人工交接，不再反复建立等价的 deny-only 接口。原普通 Premium 已安装数据库仍为0题；没有产生 OpenAI 费用、数据库写入、访问授权或 Live 收费。
- 定时开发巡检已更新优先级，仍为每小时执行一次。需人工审稿和生产权限批准的动作集中到后续单次清单，不擅自绕过。



## 2026-12-09 独立普通 Premium 只读 API 骨架上线（锁定状态，已验证）

- 已新增并部署 Sydney Supabase Edge Function `general-premium-content-read` **版本 1 ACTIVE**。与 `general-billing-test-sample` 分离；使用项目 GoTrue `/auth/v1/user` 验证真实登录会话，不解码未验证 JWT 授权。
- **此版本绝不返回任何 Premium 题目**：即使经过认证，服务端固定拒绝 `ordinary_premium_content_not_released`；不会查询 `general_content`、原有 18+ schema 或将 Stripe TEST 候选视为正式会员权限。
- 已增加 7 项离线授权拒绝场景测试，包括有效认证仍拒绝、匿名/伪造令牌、非法跨域或 Action、异常 Auth、CORS 预检。主分支 [离线 CI 48211957751](https://github.com/guguqi520/viralquiz-ai/actions/runs/48211957751) 通过。
- 已将真实线上匿名/伪造 JWT 请求检查加入 GitHub Actions；[线上烟雾测试 48212090661](https://github.com/guguqi520/viralquiz-ai/actions/runs/48212090661) 成功。
- 部署后只读数据库核对：普通 Premium 正式题目 **0**，独立内容、普通会员账单与旧成人发布开关全为 **false**。
- 下一阶段仍需逐项开发并审批真正的服务端普通会员授权/撤权规则、私有内容审核及受保护读取，在任何功能开放之前分别测试取消、过期、退款、争议、跨账户和 18+ 隔离。**本轮并未开放收费或真实会员内容访问。**



## 2026-12-09 10:13 普通 Premium 账本主体绑定及实际空库核验

- [PR 42](https://github.com/guguqi520/viralquiz-ai/pull/42) 已合入 [main 1e5e8a6a](https://github.com/guguqi520/viralquiz-ai/commit/1e5e8a6a937e0b909affbd7005c8432869fd8c00)。离线读取预演要求服务器核验的账本主体、登录身份与请求用户一致；缺失或其他用户的有效年度收据不能满足先决条件。仍然永不授权真实访问。[PR CI 48211658518](https://github.com/guguqi520/viralquiz-ai/actions/runs/48211658518) 成功，96 项 Python、91 项 Deno 测试通过；[main CI 48211764311](https://github.com/guguqi520/viralquiz-ai/actions/runs/48211764311) 本轮读取状态：success。
- Sydney 直接只读核验：general_content 两张表存在，题目0，两表 RLS ENABLE/FORCE=true、0 policies、anon/authenticated/service_role SELECT=false；general_content、general_billing、premium_private 三个发布开关均 false。Stripe TEST 年费7999 active、两条月费999 canceled；账本购买3、收据2、订阅抑制1，年度候选1、月度0，真实普通和成人访问均0。成人题84、草稿181。本轮不安装或修改数据库。
- [增长 CI 48211600552](https://github.com/guguqi520/viralquiz-ai/actions/runs/48211600552) 成功，47 项测试，仓库免费题484条、480条独立内容（4条完全重复），距600独立内容尚差120；162候选仍按 D 项审核，不自动发布。后续应离线核查4条重复及130个重复题干条目，不按重复题凑数。普通 Premium 空库仍差1800题。
- 本轮复核 [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 和 [线上巡检 48198735117](https://github.com/guguqi520/viralquiz-ai/actions/runs/48198735117) 成功步骤；站点 JSON 直接读取失败，仓库日更仍为12月7日。未改公开资源，不宣称新部署。远端 Checkout 环境开关未独立读取。未执行支付、退款、付费API、数据库写入或授权。
- 无新增必须人工执行事项。已获批的空库安装无需再次确认；待独立 API/导入/审核设计成熟后才分别提交批准，不重复测试付款。

## 2026-12-09 普通 Premium 私有候选题入库预检（代码完成，未写入）

- 新增 `general_private_import_preflight.py`：仅在本地离线读取私有的 Premium 候选 JSON、逐题审核 JSON 与完整双语历史清单，三份资料必须放在**公开 GitHub 仓库之外**。不连接 Supabase 或 OpenAI，不会发布或打印题目正文。
- 复用 50 题结构/去重/受众/来源 URL 基础验证；每个候选位置和不可变 JSON 内容哈希须匹配审核记录；所有题目必须有最终 `APPROVE` 或 `REJECT`，批准项的事实、翻译、答案、来源、玩法检查必须全部 PASS，拒绝项须有理由。审核结果本身**仍需独立人工真实性核验**，哈希不是数字签名。
- 通过的候选只在内存中映射到 `general_content.questions` 字段，并始终默认为 `pending_review` 和 `is_published=false`；命令行仅输出计数，**不生成可直接执行的插库 SQL**。将来实际导入仍须单独批准并完成数据库层不可篡改人工审核。
- 自动回归加入 [题库审计 CI 48211600552](https://github.com/guguqi520/viralquiz-ai/actions/runs/48211600552) 已成功；[会员计费 CI 48211581856](https://github.com/guguqi520/viralquiz-ai/actions/runs/48211581856) 成功。
- 当前 `general_content.questions` 仍为 **0**，发布开关 false。没有新增必须立即人工执行事项；正式导入需要合格私有候选题、真实审核决定与另行的受控写入授权。



## 2026-12-09 独立普通 Premium 空私有题库已获批准并安装（执行完成，无需再次批准）

- 目标：Sydney Supabase `viralquiz-premium-au`；经用户明确批准，仅安装 `general_content` 空私有基础表。**SQL 已成功执行**，不得重复运行。
- **实际核验通过**：两张表、2 个中英文唯一索引；两表 RLS ENABLE/FORCE = true；0 条 RLS policy；`anon`、`authenticated`、`service_role` 没有 schema USAGE 或表读写权限；`questions` 为 0；`release_control` 恰 1 条且 `enabled=false`。
- 普通会员 `general_billing` 和旧成人 `premium_private` 发布开关均保持 false；旧课程题 84、成人草稿 181、普通测试购买记录 3，安装前后未变。
- Supabase Security Advisors 两条新增 `rls_enabled_no_policy` INFO 为刻意默认拒绝；既有 8 条 SECURITY DEFINER WARN、1 条 Auth 密码保护 WARN 未改动。
- [安装与安全验收证据](https://github.com/guguqi520/viralquiz-ai/blob/main/supabase/design/general-content-install-verified-2026-12-09.md)。先前关于“数据库未安装、需再次批准”的章节属于**历史阶段记录，现已被本节替代**。
- 下一阶段仍需独立设计与批准普通 Premium 内容写入/读取 API、人工审核、普通会员授权与撤权，以及内容发布开关；绝不自动开放 Live 收费、成人内容或真实会员权益。



## 2026-12-09 独立私有题库 SQL 安装安全复核（历史：后续已安装）

- 只读确认当前 Sydney Supabase 为 PostgreSQL 17.12，`general_content` 尚不存在。没有执行任何数据库结构修改。
- 将 `supabase/design/general-content-foundation-review.sql` 改为**仅全新安装**，不再采用 `IF NOT EXISTS` 或忽略冲突，以免复用未知旧表/权限；强制启用 RLS（ENABLE + FORCE），默认无公开权限和策略，内容发布永久关闭。
- 添加 `supabase/design/general-content-install-review-zh.md`：安装前核验、安装后权限/RLS及空库验证、失败事务回滚、已提交安装后的非自动化清理审查。**禁止未经批准自动执行 DROP SCHEMA ... CASCADE**。
- 回归测试已在增长审计工作流中执行；[增长与数据库设计 CI 48210379027](https://github.com/guguqi520/viralquiz-ai/actions/runs/48210379027) 成功。
- **此项安装确认已完成，不再是待办。** 后续仍需分别开发受保护的普通题库读取 API、发布审核、会员撤权验收。

## 2026-12-09 普通 Premium 读取授权安全预演（已完成，未开放）

- 离线设计模块 `supabase/design/general-premium-read-policy.ts`、自动测试 `tests/general_premium_read_gate_test.ts` 已入库。已验证 GitHub 主分支 [CI 48209944708](https://github.com/guguqi520/viralquiz-ai/actions/runs/48209944708) 成功。
- 新模块只做独立一般受众题库的先决条件验证：经服务端核验的同一用户、只能是 `general_content`、`general` 题目、人工 `approved` 与 `published=true`、有效 TEST 收据候选、普通会员及内容发布开关、另行审批授权。跨账户、成人内容、取消/过期、错误付款来源、任何关闭开关均拒绝。
- **不管测试先决条件是否全部满足，模块的 `canRead`、`contentDelivered` 和 `entitlementGranted` 均为 false**。这是生产实现前的合约与安全预演，未接入网站 Edge Function，不可把测试付款视为真实会员授权。
- 数据库基础表已在后续获批安装（见最新验收记录），普通 Premium 发布题目数仍为 0。下一步为独立受保护的内容 API 设计及单独验收撤权与年龄隔离，不得接旧 `premium_private` 成人模块。
- 本轮未调用 Stripe 付款 API、付费 OpenAI、修改私有 Supabase 数据或开放 Live 收款。

## 2026-12-09 普通 Premium 独立内容库准备（历史：后续已安装）

- 已直接读取 Sydney Supabase：目前存在普通会员账单架构 `general_billing` 和旧成人/课程架构 `premium_private`，**不存在独立 `general_content` 题库表**。没有将两者混合。
- 已完成 `question-growth-config.json` 中普通 Premium 的错误年龄验证要求修正：全年龄内容不继承成人年龄门槛，仍要求登录和未来独立有效会员授权，任何 LIVE 权限未开放。
- 已提交独立一般受众私有题库的**未执行审核稿**：`supabase/design/general-content-foundation-review.sql`。草稿/人工审核门槛、RLS、匿名拒绝、发布开关永久 false、仅一般内容、双语问题/四个选项约束均已覆盖。当前没有在线安装，正式启用发布开关需另外设计与单独审核。
- 离线测试 `tests/test_general_content_foundation.py` 已加入自动增长审计；[CI 48209263529](https://github.com/guguqi520/viralquiz-ai/actions/runs/48209263529) 通过。该测试仅检验设计约束，**不能替代实际 Supabase 安全审查或真实账号授权测试**。
- **已完成且不再需要用户确认**：仅安装 `general_content` 私有基础表已获明确批准并执行；无任何题目自动发布、无收费或会员解锁。不得重复运行 DDL。
- 普通 Premium 正式题库数量仍为 0；1800 道目标不包括旧成人84道课程题或181道待审成人草稿。人工编辑审核、事实核验和质量检查不能跳过。



> 2026-12-08 · 供项目所有持续开发与巡检任务共同维护。开发完成不代表已部署，GitHub 提交不代表 Supabase SQL 已安装，也不代表付款授权完成。
> **绝不在本文件、GitHub Issue、聊天或截图中记录 Stripe Secret、Webhook Secret、数据库连接串、OpenAI API Key、用户标识、私人题目或信用卡资料。**

## 2026-12-08 Supabase 连接后直接核查（只读，已完成）

- 已确认 **Sydney** 项目 `viralquiz-premium-au`，而非较早的 Mumbai 项目；数据库状态健康。
- `premium_private.release_control.enabled=false`；84 道私有课程题，0 道标为已发布，0 道私人 AI 草稿。
- `premium_private.question_drafts` **已安装**，不必再次执行草稿表迁移。
- `premium_private.admin_review_question_draft(uuid,text)` **已在 2026-12-08 经批准安装并验证**；无需重装。
- 已有一条 Stripe TEST 客户映射、一条状态为 `canceled` 的 TEST 订阅快照，以及两条 TEST webhook 回执；旧订阅虽有尚未到期的账期，但 **canceled 不能成为付费授权**。不要新建/改动订阅用于确认。
- 初步权限核查：`anon` 和 `authenticated` 均不能直接 SELECT 草稿表；`anon` 不可执行 `member_access_status()`，已登录角色可执行只读状态函数。
- **安全关注：** Supabase 安全检查检测 `public.rls_auto_enable()` 为 `SECURITY DEFINER`，且 `anon` 与 `authenticated` 有 EXECUTE grant。已核实其为 Event Trigger 函数，不能据此推断已被远程利用；建议审查并撤销不必要的 PUBLIC/anon/authenticated EXECUTE 权限，同时确保表自动启用 RLS 的 Event Trigger 不受影响。**2026-12-08 已获批撤销并验证；保留事件触发器**。
- Supabase Security 检查同时提示泄露密码保护未启用；正式上线前请在 Auth Settings 核查是否支持启用。其他有意开放给 authenticated 的 SECURITY DEFINER RPC 仍须单独检查授权逻辑，不宜一键撤销。
- 本次只读核查没有运行 SQL DDL、生成付费 AI 内容或改变 Stripe 设置。Stripe TEST 账户现已连接并完成 Stripe API 与 Supabase 交叉核验，详见下方记录。

## 2026-12-08 Stripe TEST 连接后的最新交叉验证（只读）

- Stripe 正确的 `ViralQuiz AI` TEST 账户已连接：A$9.99/月价格为 active、AUD 999 cents、按月收取；这是 **价格配置状态**，不是允许真实收款。
- Stripe 中历史 Premium 测试订阅为 `canceled`，其原始 A$9.99 测试账单有成功付款事件和订阅删除事件；Supabase Sydney 中绑定客户和已取消订阅快照与 Stripe 一致。账期未来结束不意味着取消后仍可授权，禁止用账期时间绕过状态。
- Stripe 另有一组 A$20 手动账单的失败支付事件，对应 **另一个测试客户**，不是原 A$9.99 Premium 订阅，也不应当作为此订阅的失败付款端到端证明。
- 最近只读 DB 复核：`release_control.enabled=false`、有效 `memberships=0`、已发布私有题目 `0`、草稿 `0`、活动 TEST 订阅快照 `0`、取消 TEST 快照 `1`。
- **目前不需要重新创建 TEST 客户/商品或再次支付**。生产支付资格/撤销、支付失败和争议等真实端到端测试仍待单独受控验证；单纯的事件存在不能证明 webhook 安全处理正确。
- 此处历史核查后的两项数据库安全事项均已完成，最新结果以下一节为准；不要重复执行迁移或权限操作。
- 本次未触发 Stripe POST/写入、SQL DDL、付费 OpenAI 或课程发布。

## 2026-12-08 已获批准并执行的数据库安全操作（确认完成）

- 在正确 Sydney Supabase 项目 `viralquiz-premium-au` 已安装 `premium_private.admin_review_question_draft(uuid,text)`（独立迁移），`SECURITY INVOKER`；只有 `postgres` 保留 EXECUTE，`anon`、`authenticated`、`service_role`、`vq_stripe_test_worker` 均无执行权限。该函数只记录待审核草稿的 approved/rejected 状态，不发布课程。
- 已撤销 `PUBLIC`、`anon`、`authenticated` 对 `public.rls_auto_enable()` 的 EXECUTE 权限；数据库管理员仍有 EXECUTE，原有 RLS Event Trigger 仍处于启用状态（检查结果为 1 个）。
- 变更后重新查询确认：`release_control.enabled=false`，私人题目 84 道，已发布 0 道，草稿 0 道，有效会员 0 个；原有题目/会员没有写入或发布。
- Supabase Security Advisors 已不再报告 `rls_auto_enable()` 的公开执行警告；仍报告 8 个提供给 authenticated 的 `SECURITY DEFINER` RPC，须逐一评估其授权设计，**不能批量撤销**。Auth 的泄露密码保护配置警告仍未处理。
- **不需要再次安装上述审核函数或重复执行权限收紧 SQL。** GitHub 中的历史迁移文件只是来源记录，数据库实际执行与确认以 Supabase 结果为准。

## 2026-12-08 GitHub Pages 部署触发范围收紧（已提交）

- 已将 `.github/workflows/pages.yml` 的 `push` 触发从 **main 任意提交** 改为仅公开站点根目录的 HTML/JS/CSS/图像/字体、六个实际公开 JSON、站点配置文件、`build_site.py` 或 Pages workflow 自身变更。
- 题目草稿、人工审核脚本、Supabase 后台代码、数据库迁移、内部预算和进度文档的独立提交不再无谓触发耗时的 GitHub Pages 构建。这减少“新 main 导致旧部署拒绝上线”的竞争，不降低部署时的代码/题库质量测试。
- 已逐项核对 `build_site.py` 的六个 `PUBLIC_JSON` 均在白名单，保留 `workflow_dispatch` 手动部署和 `workflow_call` 每日出题后复用部署。
- 2026-12-08 两次每日 AI 计划运行均为 `startup_failure`，当天 0 次实际生成尝试，未发布当天题目；已有的工作流权限范围修复提交 `2f6760e5` 发生在第二次失败之后，**不能声称它已解决定时启动**。在下一次实际定时运行验证前，绝不主动触发付费重试。
- 每 10 分钟的网站巡检已至少有一次真正的 `schedule` 成功运行，不只是代码推送测试。自动巡检会检测过期题库和 AI 启动失败，当前不自动创建付费出题任务。

## 2026-12-08 AI 日更手动诊断已与付费生成隔离

- `.github/workflows/daily-ai.yml` 的 **Run workflow / workflow_dispatch** 现只执行 `diagnostics` 只读任务：运行每日题库单元测试与 `daily_readiness.py`，不调用 `daily_ai.py prepare` 或 `daily_ai.py run --confirm-paid`，也不加载 OpenAI Key，不修改账本。
- 现有 `generate` 只允许 `github.event_name == 'schedule'` 且未暂停时运行；每日上限、付费前预留和完成后验证仍保留。即使手动点击每日工作流，也不会生成付费题目或发布新题。
- 独立安全 CI `.github/workflows/daily-ai-contract.yml` 在修改该工作流时离线检验以上隔离；已核实 9 项测试通过（2026-12-08）。
- 诊断显示 2026-12-08 的预算及尝试次数未耗尽、当日实际生成尝试为 0，公开新题仍是 2026-12-07。此前两次计划运行均为平台报出的 `startup_failure`；**尚未证明定时生成已恢复**。
- 如需在某天补发，需要单独评估真实定时失败、剩余预算及授权；当前不能用“手动诊断运行成功”声称“日更系统已修复或已发布”。

## 2026-12-08 13:13 公网站点只读巡检复核

- 巡检代码 `648579ed` 现额外验证每日题实际存在于对应公开题库、题库计数与状态相符、视觉 ID 不重复；按每日 AI 工作流单独查询计划运行历史，避免频繁的其他巡检挤出历史记录。
- [CI 47992508159](https://github.com/guguqi520/viralquiz-ai/actions/runs/47992508159) 已通过 20 项离线测试，并在 13:13 Perth 实际核验线上部署清单 `c0147242` 与 7 个公共文件；12 月 8 日两次日更计划均为 startup_failure，0 次实际生成，最新公开批次仍为 12 月 7 日。不是预算耗尽，亦不能宣称调度已恢复。
- main 的 29 道 AI 免费题、130 道原有视觉题、100 道免费离线候选题的本轮精确去重检查通过；每日题均存在于对应题库。候选题仍未获发布授权。无新增必须人工执行的事项。

## 2026-12-08 OpenAI API 开发费用授权

- 用户确认 OpenAI API 当前约有 **US$6 余额**，并授权 ViralQuiz 开发在实际有必要时使用。余额为用户报告，**不是 API 已独立核实的余额**。
- 总花费上限 **不得超过 US$6**；为安全保留余量，建议在 **US$5** 内完成有必要的开发与少量质量验证；花费不等于 API 的真实结算前须核实 token 消耗及账本记录。
- 优先用于能直接解除上线阻塞的验证、经审核的题目生成等；严格遵守现有请求前预算预留、逐次用量统计、重复题过滤、人工内容审核与发布许可。**不因此自动开放 Premium、真实支付、自动发布或取消现有安全开关**。
- 现有 `daily-ai-config.json` 的单日、单月预算与重试上限仍有效。**此授权本身不等于修改现有配置或恢复 GitHub 故障导致未运行的付费工作流**；如需变更配置先单独审查必要性与保证总支出不会超过用户账户余额。
- 只在能核验安全用途与预算保护时发起必要付费调用；不得为追赶目标而无限重复请求。

## 2026-12-08 14:08 免费题双语去重复核

- 免费题人工审核包现阻止跨候选批次及已公开免费题库的中文题干规范化重复，避免不同英文题干掩盖相同中文题。两项新增回归均通过；[CI 47999642178](https://github.com/guguqi520/viralquiz-ai/actions/runs/47999642178) 共 41 项测试通过，100 道候选题重新生成只读审核包，批准数仍为 0，发布未授权。
- 当前 main 免费题库为 455 基础条目 + 29 AI 条目 = 484 条；按完整题目指纹为 480 个不同条目（4 个重复），离 600 个不同免费题仍差 120。100 道候选全部经结构检查但未获人工批准，即使全部批准仍需至少 20 道新题。另有 130 道公开视觉教育题，不能算为已发布私人 Premium。
- 最新成功只读线上巡检 [47994022539](https://github.com/guguqi520/viralquiz-ai/actions/runs/47994022539) 核对 7 个公共文件、实际部署 `c0147242`，12 月 8 日仍无新题发布；当天两次计划运行 startup_failure、实际生成 0 次。保持原有预算及手动诊断隔离，不发起付费补跑。
- 无新增必须人工操作。待独立内容审核仍归入下方 D 项，不另增重复待办；本轮未调用付费 API、修改 Stripe/Supabase 或发布内容。

## 2026-12-08 15:13 免费题第三批及审核包

- 新增第三批 50 道普通受众双语候选题（逻辑与常识），完全离线拟题，未消耗付费 API，未进入网站发布目录。候选提交 `bc6ddca3`。
- 首次 CI 暴露测试固定写死两批/100 道的扩容缺口；已改为逐批核对每批50道、候选 ID 唯一及总量与审核决定守恒（`6e952333`、`78e1a2ce`）。[CI 48008699981](https://github.com/guguqi520/viralquiz-ai/actions/runs/48008699981) 已成功，41 项测试全部通过，三批 150/150 结构合格，人工审核 0、批准 0、发布未授权。
- 现有 480 个不同免费条目，距离 600 仍需正式批准并发布至少 120 道不同新题；候选量已覆盖数量缺口，**不等于事实质量、题目难度或正式数量目标达成**。先做独立审查，不再为了堆数量无条件扩容。
- 最新审核包在上方成功 CI 的 Artifacts，旧100题审核表应保留；已填写的记录不能直接视为新150题完整审核，后续按不可变候选 ID 和内容核对后才可合并，禁止覆盖或自动批准。
- [线上只读巡检 48002345048](https://github.com/guguqi520/viralquiz-ai/actions/runs/48002345048) 实际核验 7 个公共文件、部署版本 `c0147242`；12月8日日更仍停留在12月7日，2次 startup_failure。此次仅草稿与测试变更，无需重新部署。
- 无新增必须人工操作。已有免费编辑审核仍归入 D 项；没有修改 Stripe、Supabase、预算或任何支付/发布开关。

## 2026-12-08 Stripe TEST Checkout 未完成 Session 重复创建保护

- 已独立核实 Stripe `GET /v1/checkout/sessions` 支持 `customer`、`status=open` 和 `limit` 过滤。新 TEST Checkout 开始前，会先只读查询已绑定客户的所有 open Checkout Sessions；如果有任何尚未结束的 Session、返回分页、数据缺失或不可信，**阻止新建 Checkout**。
- 先前已有的订阅状态核验保留：非终止状态的订阅同样阻止新 Checkout。新实现不创建 Stripe 客户、订阅或付款，也不修改 Premium 权限，测试配置开关仍保持关闭。
- `tests/stripe_checkout_open_sessions_test.ts` 新增了空列表、存在未付款 Session、分页、不可信返回和无效客户标识等离线测试；独立 Stripe CI 已通过。
- **仍不算完整防重**：两个同时到达的请求可能都在 Stripe 创建前看到空列表。要真正上线 TEST Checkout，仍需单一客户的原子预留/锁及相关端到端测试，并另行取得授权后才可更改数据库或启用 Checkout。

## 2026-12-08 免费游戏产品体验升级：三大分类与短局留存

- 公开首页 `index.html` 已改为 3 个清晰挑战区域：**烧脑/知识**（逻辑、知识问答）、**眼力/手速**（找不同、记忆、反应、速度与现有视觉玩法）、**趣味/好友**（趣味性格、双人、视频挑战）。保留原有游戏入口、五题单局、成绩和分享链接，没有创建新的未经审核题目。
- 首页增加类别标题、玩法介绍、清晰的“5题/免费”提示和手机端卡片布局；结果页加了符合实际得分的鼓励语及“换个分类继续玩”入口；结果分享卡域名更新为 `playviralquiz.com`。
- 修正 AI 每日入口文字：由“最新题目”改为“今日精选”，避免平台出题任务延误时误称已有新题。仍须从真实 `daily-status.json` 核实当日发布时间。
- 新增 `tests/test_free_homepage_engagement.py`，并接入 Pages CI，检查三类入口、五题/免费双语文案、结果页重玩和首页内联 JS 语法。
- **内容真实状态**：内置普通题 455 条（逻辑 235、知识 80、找不同 130、趣味性格 10），已发布 AI 普通题 29 条，共约 484 条免费题目；另有 150 条未发布候选题，尚待事实、翻译和体验人工审核。600 的目标看“独立有效内容”而不是只看文件条数。
- **付费真实状态**：A$9.99/月 TEST 商品配置不等于允许真实收费。Premium TEST Checkout、正式付款、私有题目发布和会员访问均不得因前端改版而开启；付费前还缺完整安全验收、课程质量审核和用户明确许可。

## 2026-12-08 免费成人题撤下与私有草稿迁移（已核验）

- 用户要求所有免费区的 **18+ 成人题目**转入收费区，免费区改以原创热门烧脑题为主。已完成网站入口、社交分享参数和浏览器打包的隔离：静态构建排除 `adult.js`、`adult-bank.js`、`adult-art.js`、`adult.css`、`adult-questions.json`、`adult-sources.json`；成人 6 案例预览不再在公开页面直接提供题目，旧成人分享链接转到锁定的 Premium 库。**Pages 发布检查成功**（运行 48022289032）；新的只读网站巡检运行 48023254384 成功。
- **Sydney 私有数据库实际完成导入并复核：181 道成人内容待审核草稿**，含原免费成人图片题 130、原成人文字题 45、原公开案例题 6。入库过程中保留原文、选项、答案、解释与已有来源；旧文字题暂无可靠来源，标记需要补充来源审核。模块匹配是初步分类，需人工确认医学事实、年龄相关性、中文翻译、重复和误导风险。导入使用稳定 ID 与重复过滤，不授权发表。
- **数据库发布状态复核：** `premium_private.release_control.enabled=false`，`premium_private.questions.published=true` 为 0，`premium_private.question_drafts.pending_review` 为 181，会员没有因此取得任何访问权限。原有私有 `questions` 84 条仍保持原状态。
- **旧 AI 混合日更安全暂停：** `.github/workflows/daily-ai.yml` 的 `generate.if` 加入 `&& false`，彻底禁止旧的“5 免费＋5 成人”混合流程继续将 18+ 新题写入公开 GitHub 历史。保留预算和自动出题离线回归测试；若要恢复免费日更，需开发单独只生成普通题的工作流并验收。
- **历史公开安全限制（仍待处理）：** 原成人 JS/JSON 源文件目前仍在公开 GitHub 仓库及历史提交中，即使新网站不再打包也不能把此前已经公开的题目视为独家或完全撤销公开。需在安全重构测试依赖、保留私有副本后从公开代码 HEAD 移除，并评估 GitHub 历史及 CDN 缓存的长期可访问性；不得宣称旧内容已自动变成互联网上不可见的独家内容。
- **原创免费内容：** 调研报告 `research/ORIGINAL_VIRAL_PUZZLE_RESEARCH_2026-12-08.md`、12 道双语原创逻辑题原型 `drafts/viral-original-puzzle-prototypes-2026-12-08.json` 已加入仓库和离线测试。题目未发布、未冒用“99% 答错”等无法证明的宣传。150 道其他免费候选题继续在编辑队列，人工审核仍是发布前置条件。
- **收费状态：** A$9.99/月仅为 Stripe TEST 商品配置；LIVE 付款、Premium 课程内容和会员解锁仍没有开放。内容迁移不等于通过年龄验证、结算或退款/撤销的端到端审核。


## 2026-12-08 免费每日精选五题已上线 + 162 题统一审阅

- **已部署并验证免费每日精选**（Pages 运行 `48024426762`，提交 `d8be66b7`）：`free-daily-mix.js` 根据珀斯日期从已经公开的普通题中稳定选择 **2 道逻辑＋2 道知识＋1 道视觉**，没有 OpenAI API 请求、不读取 Premium/18+ 内容。当天未发布新 AI 题时，首页挑战入口自动采用这组已发布题的不同日组合；它是“每日精选”，**不宣称全新原创题每天已生成**。
- 选择器有独立离线 Node 单元测试及完整 GitHub Pages CI 与线上部署验证；同一天所有用户的题目选择一致，不改变原题库，不需要额外收费。结果页仍可挑战好友、分享成绩。
- **免费候选题编辑表升级到 162 道**：原 3 批各 50 道，加 `drafts/viral-original-puzzle-prototypes-2026-12-08.json` 的 12 道原创逻辑原型。统一表保留事实、双语翻译、玩法和最终审核栏。GitHub Actions 运行 `48024126837` 已上传 CSV 与清单、**47 项测试通过**；审核状态仍为全部 PENDING，**0 自动批准、0 发布**。
- **旧 18+ 静态地址验证**：`site_watchdog.py` 只发 HEAD 请求，核对 6 个原公开成人题库网址不再返回内容（只允许 HTTP 404/410）。实际巡检 `48023969357` 通过，验证 `retired_adult_urls_verified_unavailable=6`。但 GitHub 公开仓库源文件与历史提交仍留有既往题目内容，后续需要评估清理 HEAD 和历史缓存，不能声称已经完全不可获得。
- **仍需处理**：在单独审查内容和版本权限后，才能将 162 道未审核内容发布到免费库；旧混合 5+5 的付费日更保持暂停，未来新题自动生成必须拆为只包含普通题的独立流程；Premium 会员真实支付仍关闭。

## 2026-12-08 普通烧脑题独立 AI 草稿工作流已安装

- 新建 `free_only_draft.py` 和独立 GitHub Actions `.github/workflows/free-only-ai-draft.yml`，已通过官方 GitHub API 核实新 workflow 为 **active**。独立安排在珀斯时间每天 **20:37** 尝试一次（GitHub Cron 是 best effort，**首次自动触发与实际 API 生成尚未核验**）。原“5 免费＋5 成人”混合出题工作流仍然暂停，绝不恢复成人静态发布。
- 只生成五道全年龄的原创双语逻辑／知识候选题；结构、四个选项、答案范围、一般受众、推理类型、与现有已上线题及候选题重复检测、跨天哈希去重均有离线自动测试。**不自动授权上架**；结果进入 GitHub Actions 七天有效的 `free-ai-candidates-unreviewed` 编辑候选文件，需独立人工审核。此文件不是正式网站题库，GitHub 仓库仍是公开项目，因此不能把 Actions 附件当作永久机密存储。
- 每次付费请求前必须先向 main 提交唯一日期的费用预留；每日 **最多一次 API 请求**，没有自动重试。单次预留 **US$0.035**、本工作流每月上限 **US$0.70**、累计预留不超过 **US$5**，其上限独立于旧混合日更。一次故障也要消耗该日预留，防止重复扣费。模型 `gpt-5.4-mini-2026-03-17` 价格已核对官方标准文本价格每百万 tokens US$0.75 输入、US$4.50 输出；API 用量只在响应返回且经过核验后记录估算值，不代表用户账户最终账单。
- GitHub `Free-only AI draft safety gate (no paid requests)` 最新运行 **48026010058 成功，10 项测试通过**，涵盖同日仅一次预留、跨日去重、格式与 18+ 排除、失败不重试、工作流隔离；CI 不加载 OpenAI API Key，也不产生费用。
- 旧 18+ 浏览器文件已从新公开站点撤下，但仍存在公开仓库 HEAD 或历史版本；已验证旧站点六个文件网址不再可下载。继续清理源文件时必须调整旧离线日更测试夹具，不能直接删文件导致 CI/部署回归。
- **此工作流新增后尚没有实际付费生成**；发布流程、Premium LIVE 收费和私有课程继续关闭。如后续首轮调度失败，勿把 CI 成功误报为已生成题目。

## 2026-12-08 公开仓库 HEAD 成人题库清理已完成

- **完成：** 已从公开 GitHub `main` 删除 `adult.js`、`adult-bank.js`、`adult-art.js`、`adult.css`、`adult-questions.json`、`adult-sources.json`。已用 GitHub Trees API 对当前主分支核实这六项均不存在；此前公开网站部署包也已排除所有该类资源，并有只读巡检确认旧 URL 六项返回 404/410。
- **AI 状态清理：** `.ai-state/history.json` 中 181 条成人题目记录已清除，保留 389 条普通题历史；`.ai-state/queue.json` 中 6 条成人待生成题和 1 条成人主题误入普通题的隔离记录已移除；旧 `.ai-state/embeddings.json` 含过期成人向量数据，已从当前主分支删除。费用账本和已发布一般题库未删除。
- **替代测试夹具：** 新增 `synthetic_adult_test_fixtures.py`，在测试临时目录使用 125 条专用合成题及模拟引用，而不从仓库读取真实成人课程内容。相应的历史日更、重复检测及来源检验测试已更新。旧混合成人生成工作流保持禁用。
- **统计修正：** `question_growth.adult_public_inventory()` 现在如实返回公开成人题 0；新生产部署只核对公开一般题的每日清单及校验和，不再需要缺失的成人浏览器题库。
- **最终通过：** GitHub Pages 工作流 `48027385579` 在提交 `357136be` 完整通过，并核对线上部署文件一致性；中间各个删除提交的部署失败或取消不能代表最终结果。
- **重要未完成：历史提交无法靠删除 HEAD 文件自动清除。** GitHub 旧 commit、fork、其他缓存或曾下载的文件仍可能保留此前成人题目。不能将这些既往公开题目宣传为从未公开的独家付费内容。历史重写有破坏链接、克隆及自动化的风险，不进行未经单独评估与明确授权的强制推送。
- Sydney Supabase 此前已核对私有待审核草稿 **181 条**（130 图像＋45 文字＋6 案例），所有新内容仍未审核发布；Premium 真实收款和权限继续关闭。已公开过的题目须作为曾公开内容参与产品价值审查。
- 新免费生成器仍只是每天最多一次的低费用**草稿**生成机制，非正式发布流程；首次定时运行和 API 成本尚需验证。


## 2026-12-08 19:15 普通会员隔离及免费审核复核

- 普通会员价格预览（[页面](https://playviralquiz.com/plans.html)）在 [Pages 48043402425](https://github.com/guguqi520/viralquiz-ai/actions/runs/48043402425) 成功部署，实际验证 30 个线上文件。现行方案为 AUD 2.99 三日、9.99 月度、79.99 年度，均标为尚未出售，排除成人权益；这只是仓库中的普通会员规划，不是收费授权。
- 新的普通会员 TEST 后台代码及迁移仅准备于仓库，最新 [离线 CI 48047554923](https://github.com/guguqi520/viralquiz-ai/actions/runs/48047554923) 成功。不能将代码或 CI 视为已经安装数据库、启用客户创建、完成付款或授予真实权益。未核验私有数据库及 Stripe 实际新增配置，不重复安装迁移。
- 免费审核链新增覆盖统计、待发布去重、只读预检及审阅来源核验。最新 [审核包 48038990528](https://github.com/guguqi520/viralquiz-ai/actions/runs/48038990528) 59 项测试通过，162 道候选（逻辑94、知识68），人工审核0、批准0、未发布。D 项使用该最新包，不增加重复待办。
- Pages 触发遗漏 `general-plans.json`，且进度文档可误触发旧部署拒绝。提交 `025ff7cd` 增加公开价格配置触发，仅允许两个明确的非发布进度文档及原有 AI 检查点在构建期间变化，其他变更仍拒绝旧部署。新增两个回归测试， [CI 48048203340](https://github.com/guguqi520/viralquiz-ai/actions/runs/48048203340) 已成功。
- 旧混合出题流程仍暂停，普通免费 AI 草稿定时首次实际运行尚待验证；未触发付费请求或支付。当前没有新增必须人工执行的事项。

## 2026-12-08 晚间普通会员离线验收复核

- [Pages 48060569637](https://github.com/guguqi520/viralquiz-ai/actions/runs/48060569637) 确认实际部署 `e3e59f86`、v3.6、32 个线上文件通过哈希校验，53 项 Stripe 离线测试通过；[只读巡检 48062964508](https://github.com/guguqi520/viralquiz-ai/actions/runs/48062964508) 同样核验该版本、6 个公共文件以及6个已撤下成人网址不可访问。独立网页访问未成功。
- [CI 48057001142](https://github.com/guguqi520/viralquiz-ai/actions/runs/48057001142) 已完成成功。main 的三档普通 TEST 目录及自有账户资格预览代码已有成功 CI，但公开 Checkout、生产收费及成人权益开关仍为 false；目录 active 不代表支付已获授权。本轮未直接核验 Stripe 或私有数据库。
- [提交 9921ab09](https://github.com/guguqi520/viralquiz-ai/commit/9921ab09d57ada33739933ab5c09ba6a4e74e1df) 修复 LIVE 只读审计在公开方案 ID 为数组/对象、TEST 目录缺失或格式异常时抛出类型错误的问题，明确返回阻断原因；[CI 48066857774](https://github.com/guguqi520/viralquiz-ai/actions/runs/48066857774) 成功，74 项 Python、65 项 Deno 测试通过。不改变付款、权限、数据库或站点开关。
- 29 道公开 AI 题及 162 道免费候选重新通过中英文精确去重及四选项/答案索引检查；仍需独立事实、翻译和体验审核，候选未发布。旧混合 AI 日更继续暂停，最后公开批次为12月7日，新独立草稿工作流首次实际执行尚未核实；不手动触发付费补跑。无新增人工待办，沿用 B/C/D 项。

## 2026-12-08 22:15 独立免费 AI 首次真实草稿运行

- [定时运行 48074829908](https://github.com/guguqi520/viralquiz-ai/actions/runs/48074829908) 已成功，日志确认实际生成 5 道未发布普通题，估算 API 费用 US$0.004175，账本当日预留 US$0.035，状态 generated，10 个双语题干哈希。实际账户结算未经独立核对。本轮巡检仅只读复核，没有触发或重试付费请求。
- 独立草稿不等于公开新题：仍须人工审核，线上最后 AI 发布批次仍为 12 月 7 日。现有 162 道候选包与新 5 道临时草稿分别管理，尚未进行统一内容审核。旧混合生成保持暂停。
- [最新成功 Pages 48078917447](https://github.com/guguqi520/viralquiz-ai/actions/runs/48078917447) 实际核验 v3.6、4b84e78c、33 个线上文件；[普通会员离线 CI 48078917854](https://github.com/guguqi520/viralquiz-ai/actions/runs/48078917854) 成功。公开价格和小费付款开关仍关闭。未执行支付或私有数据库操作。
- 离线预算账本校验加固：拒绝不存在的日历日期、非法指纹元素，避免异常格式干扰预算检查；不修改实际账本、费用上限或工作流授权。CI 结果以对应提交运行记录为准。

## 2026-12-08 23:15 普通会员离线 CI 回归修复

- 并行开发的 Stripe v22 `total_taxes` 映射提交 `e641a9ba` 引入转义换行导致 `totalTax` 属性被注释吞掉；[失败 CI 48090379066](https://github.com/guguqi520/viralquiz-ai/actions/runs/48090379066) 确认为 TS2741，而非部署版本竞争。已最小修复 `2189f39d`， [离线 CI 48090525378](https://github.com/guguqi520/viralquiz-ai/actions/runs/48090525378) 及 [无密钥烟雾测试 48090526062](https://github.com/guguqi520/viralquiz-ai/actions/runs/48090526062) 均成功。未改变任何付款开关、数据库或 Stripe 配置。
- [Pages 48086226318](https://github.com/guguqi520/viralquiz-ai/actions/runs/48086226318) 实际构建并验证 `087df652`、v3.6、34 个线上文件；早期 Pages 48083191432 在新代码到达 main 的保护步骤停止，不是测试失败。独立网页访问仍不可用；本次部署依据实际线上哈希日志。普通价格和小费开关在 main 仍关闭；独立 TEST 控制台代码存在不代表允许执行 Checkout。
- 本轮重新读取四批 162 道候选及 29 道公开 AI 普通题，中英文精确去重与四选项/答案索引检查通过，四批 publication_authorized 均为 false。公开日更仍停留在 12 月 7 日仓库批次；5 道新 AI 草稿仍待独立审核。Premium 私有数量未重新核验。现有 B/C/D 待办不变，不重复要求人工操作。

## 2026-12-09 免费审核链离线加固

- [提交 c068244e](https://github.com/guguqi520/viralquiz-ai/commit/c068244e619e33cd1fb17f77467e9a198042c30a) 将来源核查绑定至预检通过的 staging 字节哈希，拒绝预检后被替换的文件；补齐两类预检/来源核查文件的离线 CI 触发路径。[CI 48102714653](https://github.com/guguqi520/viralquiz-ai/actions/runs/48102714653) 成功，60 项测试通过，162 道候选全部通过结构检查，0 审阅、0 批准、未授权发布。无新增人工事项。
- [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 已核验 v3.6、39e28c36、35 个线上文件；前一失败运行 48097491002 在旧版本保护步骤停止，不是代码测试失败。独立网页访问仍未成功。[普通会员离线 CI 48101629225](https://github.com/guguqi520/viralquiz-ai/actions/runs/48101629225) 与 [无密钥烟雾测试 48101629496](https://github.com/guguqi520/viralquiz-ai/actions/runs/48101629496) 成功。未调用付费 API、支付测试或数据库写入；本轮仅复核公开开关，未独立核验远端私有开关。

## 2026-12-09 01:14 普通会员隔离及真实只读交叉核验

- [提交 834bee5f](https://github.com/guguqi520/viralquiz-ai/commit/834bee5f7e357a0a70982d04203ade2fcad6101f) 收紧 TEST 会员预览的到期时间解析，拒绝缺少时区及不存在的日历日期；保留 PostgreSQL 微秒及明确时区偏移格式。共享策略也保护隔离样题。新增两组测试，[离线 CI 48115513379](https://github.com/guguqi520/viralquiz-ai/actions/runs/48115513379) 成功，84 项 Deno 测试通过。未部署 Edge 函数。
- [首次烟雾测试 48115513385](https://github.com/guguqi520/viralquiz-ai/actions/runs/48115513385) 因样题接口收到不支持的 connection_check 动作而返回 400，不是匿名成功。已在 [提交 2ad7f8a3](https://github.com/guguqi520/viralquiz-ai/commit/2ad7f8a38997a53cbca500a851aa362fbe46b467) 改为实际只读 get_sample 动作，不放宽 401/403 判定。[复核 48115724988](https://github.com/guguqi520/viralquiz-ai/actions/runs/48115724988) 成功：五个匿名请求均 401、伪造样题 token 401、无签名 webhook 400、CORS OPTIONS 204。未发起任何支付或已登录请求。
- Stripe TEST GET 订阅列表只读核实：1 个 A$79.99 年度 active、2 个 A$9.99 月度 canceled（其中一个为旧项目历史）；Sydney 私有普通账本有三日通行证 1 条、年度及月度发票各 1 条，年度候选 true、月度候选 false、取消抑制 1 条，实际普通/成人权益为 0。用户此前确认年度样题访问成功，不重测、不重复收款。
- Sydney 的 general_billing 与 premium_private 两个 release_control.enabled 实测均为 false；旧成人私有题 84、成人待审核草稿 181、已发布 0。普通账本与成人表分离，未发现独立正式普通题库表；不能把成人草稿计入普通 Premium 1800 题目标。公开 Checkout、正式收费及小费开关仍为 false；远端 Edge TEST Checkout 环境开关值未读取，不推断其实际状态。
- [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 日志确认为 v3.6、39e28c36、35 个线上文件哈希通过；本轮没有公开站点资源变更，独立站点读取仍失败。29 道公开 AI 题双语精确去重及四选项检查通过；162 道候选的最近成功审核包仍为 48102714653，未批准发布。未增加候选或消耗 API，日更公开批次仍为12月7日。
- 不新增人工操作；正式普通题库须先离线设计独立内容与授权隔离方案，数据库安装及启用仍需明确授权，不接旧 premium_course_*。

## 2026-12-09 02:15 普通会员三日通行证时间边界与只读复核

- [提交 5bfdb132](https://github.com/guguqi520/viralquiz-ai/commit/5bfdb1325f297a51f198f35db80f092edf0c1720) 将纯离线资格预览统一到 UTC，三日通行证按实际 72 小时而不是本地日历计算，拒绝无时区、异常时间和非字符串方案/状态。新增 Sydney 夏令时开始/结束与到期边界测试，不改变真实权益。首次 [CI 48127632800](https://github.com/guguqi520/viralquiz-ai/actions/runs/48127632800) 中夏令时测试通过，异常方案测试夹具因不可哈希输入提前抛错；已修复夹具 [5d5c2ae9](https://github.com/guguqi520/viralquiz-ai/commit/5d5c2ae98a067dc4fef0eb504b20bf80be816483)，[复核 CI 48127692423](https://github.com/guguqi520/viralquiz-ai/actions/runs/48127692423) 当前状态 success。仅离线修复，不部署 Edge。
- [线上只读巡检 48119845528](https://github.com/guguqi520/viralquiz-ai/actions/runs/48119845528) 实际核验 39e28c36、6 个公开文件、6 个已撤下成人 URL 不可访问；最新公开日更仍为12月7日，已出现两日过期警告。不强行补跑。上一成功 Pages 48097731837 不变；直接读取站点 JSON 仍失败。
- 本轮 Stripe TEST GET 实际核验年度 7999 cents active、两条月度 999 cents canceled，无分页遗漏。Sydney 只读 SQL：两类 release 均关闭，3 条普通购买事件、2 条订阅发票收据、1 条普通订阅抑制记录，成人私有题84、草稿181、已发布0。仍不存在独立普通正式题库；不重复支付或把成人内容算入普通1800目标。远端 Edge Checkout 环境开关未读取。
- 29 道公开 AI 题及 162 道免费候选共191条重新通过双语规范化题干精确去重、四选项及答案索引检查；四批候选发布授权均 false。事实与翻译质量仍需审核。未调用付费 API 或更改私有数据库、Stripe 设置、付款/发布开关。
- 下一步独立普通题库优先离线设计：独立 schema 与仅服务端访问的内容表、人工审核状态与发布门控、普通会员专用内容接口及用户绑定的撤权验证；不得复用旧成人 RPC，不把 TEST 候选当成真实授权。数据库安装必须另行批准，设计与验收未完成前不要求人工执行 SQL。无新增必须人工操作。

## 2026-12-09 03:15 普通会员 CI 触发缺口与题库质量复核

- [提交 37ceacb8](https://github.com/guguqi520/viralquiz-ai/commit/37ceacb8b0d81c77a2cac9c27ada79c4e2756c04) 修复普通会员离线 CI 漏触发：此前单独修改 TEST readiness Edge、全年龄 Sandbox 样题 JS、Supabase 配置、普通 SQL 审计或非 12 月 8 日命名的普通迁移时可能不运行该验证。已补齐 push/PR 路径及样题 JS 语法检查。[CI 48140208360](https://github.com/guguqi520/viralquiz-ai/actions/runs/48140208360) 成功，93 项 Python、84 项 Deno 测试通过，LIVE 审计仍为 BLOCKED。仅 CI 修复，无 Edge 或数据库部署。
- 直接读取 Stripe TEST GET 列表：年度 7999 cents active、两条月度 999 cents canceled，无下一页。Sydney 只读核查：两个 release 均关闭，普通购买事件3、发票收据2、订阅抑制1，成人私有题84、待审草稿181、发布0；仍无独立正式普通题库。不重复付款、不把成人草稿计入普通1800目标。远端 Checkout 环境开关未读取；仓库公开价格、LIVE 门控与小费开关仍关闭。
- [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 与 [只读线上巡检 48119845528](https://github.com/guguqi520/viralquiz-ai/actions/runs/48119845528) 的任务和线上验证步骤均成功，仍是本轮可核实的最近部署 39e28c36；直接读取站点 JSON 未成功，不宣称新部署。公开日更仓库状态仍为12月7日。
- 29 道公开 AI 题与 162 道免费候选共191条重新通过双语精确去重、双语选项唯一性与答案索引检查，4 批候选发布授权均 false。但发现一个语义重复：候选 B 第5题与公开 AI 第5题均询问地球大气主要气体；精确去重不能识别该改写。纳入现有 D 项内容审查，建议替换或拒绝该候选，而非为凑600题计入重复概念。未修改候选内容或批准发布。
- 无新增必须人工操作。独立普通 Premium 内容库仍需离线设计及验收；不能接旧成人 RPC，不能将 TEST 样题候选当作真实权益。未执行付费 API、Stripe 写入、私有数据库变更或任何发布开关修改。

## 2026-12-09 04:11 普通会员离线账本异常拒绝与只读复核

- [提交 e05a548c](https://github.com/guguqi520/viralquiz-ai/commit/e05a548c08690859aa52fc02c08c23a0382133e4) 修复离线普通会员投影对缺失、非列表及缺少身份字段的账本处理：此前空对象可能被当成没有撤权记录，异常行可能触发错误；现在统一拒绝不完整账本，合法无关撤权记录仍不影响本用户候选。两项回归已随代码原子提交，[CI 48151117827](https://github.com/guguqi520/viralquiz-ai/actions/runs/48151117827) success。此为离线模型修复，不代表生产授权或 Edge 已变更。
- Stripe TEST GET 列表再次核实年费 7999 cents active、两条月费 999 cents canceled，无分页；Sydney 只读 SQL 确认两类 release=false、购买事件3、发票收据2、会员抑制1、通行证抑制0，成人题84、草稿181、发布0；独立普通正式内容表仍未建立。公开普通方案 Checkout、LIVE 与成人权益配置为 false；远端 Checkout 环境变量未读取，不推断其状态。
- [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 日志确认 v3.6、39e28c36、35 个线上文件通过哈希；[线上巡检 48119845528](https://github.com/guguqi520/viralquiz-ai/actions/runs/48119845528) 记录6个公开文件及6个撤下成人 URL 核验成功。直接访问 deployment.json 和 daily-status.json 仍未成功；公开日更最近核实日期为12月7日。本轮未修改公开站点文件，无新部署声明。
- 四批162道候选与29道公开AI题共191条再次通过双语精确去重、选项及答案索引检查，候选四批仍全部未授权发布。已知大气气体语义重复留在 D 项；内容事实及翻译未完成全面审核。未新增题目或调用付费 API。
- 无新增人工事项；下阶段仍优先设计独立普通 Premium 私有内容表及专属服务端授权契约，先离线审查、未获批准不得安装或开启。未执行 Stripe 写入、数据库变更、部署 Edge 或授予权益。

## 2026-12-09 05:09 普通年度与取消月度隔离回归

- [提交 b305c77b](https://github.com/guguqi520/viralquiz-ai/commit/b305c77b6c96ab52442b1abe43cba766b2c9fa66) 恢复上一轮测试误并入另一测试方法的 SQL 独立安全断言，并覆盖同一用户的年度候选与取消月度候选的隔离、收据顺序无关、年度退款/争议/续费失败和准确到期边界；所有真实会员及成人权限始终为 false。[CI 48161834341](https://github.com/guguqi520/viralquiz-ai/actions/runs/48161834341) success，96 项 Python、84 项 Deno 通过，LIVE 审计 BLOCKED。仅离线测试变更，没有部署或真实支付联调。
- Stripe TEST GET 列表实际核实年费 7999 cents active、两条月费 999 cents canceled、无分页；Sydney 只读 SQL 两类 release=false、普通购买事件3、发票收据2、订阅抑制1、成人题84、待审草稿181、发布0。独立普通正式题库仍不存在于核查的 schema；远端 Checkout 环境开关未读取。公开方案配置 Checkout、LIVE、成人权益均为 false。不重复付款。
- [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 线上哈希日志仍为 v3.6、39e28c36、35 文件；[线上巡检 48119845528](https://github.com/guguqi520/viralquiz-ai/actions/runs/48119845528) 6 个公开文件和6个撤下成人 URL 通过。直接读取站点 JSON 未成功，日更仍为12月7日。29 道公开 AI 和162道免费候选重新通过双语题干精确去重、选项唯一性及答案索引检查；四批候选均未授权发布，已知语义重复继续归 D 项。未追加题目、未调用付费 API。
- 普通 Premium 下一阶段离线设计约束（尚未实施）：拟使用独立私有 general_content schema，题目版本、来源、审核记录及发布门控彼此分离，默认无发布；客户端不可直接查询私有题/答案，未来普通专用服务端接口必须每次验证身份、可信 LIVE 授权和撤权，再读取已批准且已发布的当前版本；答题前不返回答案，禁止浏览器缓存私有响应。TEST 年费仅可接触独立合成样题，不读取正式题库；不复用 premium_course_* 或成人表。须先完成离线契约与负面测试，再单独申请数据库安装批准，目前不要求用户执行 SQL。未改动支付、数据库、权限或任何发布开关，无新增人工事项。


## 2026-12-09 06:06 普通 Premium 离线题库审核隔离

- 真实阻塞：旧 `question_growth.py` 将普通 Premium 与成人候选合在同一审核入口，且要求至少84条私人历史，无法为当前尚为空的独立普通题库启动审核。已在独立分支修复配置、审核代码与测试，验证后以 main 预期 SHA 保护快进至 [607f3850](https://github.com/guguqi520/viralquiz-ai/commit/607f385048b95e98e94f63e661ed5354e27d1457)。[分支 CI 48173375993](https://github.com/guguqi520/viralquiz-ai/actions/runs/48173375993) 成功，62 项测试通过；[main CI 48173520474](https://github.com/guguqi520/viralquiz-ai/actions/runs/48173520474) success。
- 1800目标仅属于 general_content。普通候选须全部标为 general（即使成人行还有其他格式错误也阻断整批），仍需来源、独立人工审核；普通历史清单需明确 content_bank=general_content、inventory_count 与 stems 数量一致，可从经独立核实的0题开始。CLI 拒绝仓库内的 Premium 候选路径。旧混合历史清单不再适用，不能通过改标签把旧成人题算入新库；本轮无数据库、访问、年龄门控或发布变更。清单计数由调用方核实完整性，不能作为授权或完整性证明。未新增私人题。
- Stripe TEST GET 列表实际核实年费7999 cents active、两条月费999 cents canceled、无分页。Sydney 只读 SQL 两类 release=false，购买3、收据2、订阅抑制1、普通候选1、真实访问0、成人题84、草稿181、发布0；未发现 general_content 表。实际同账期冲突组0。现有 SQL 审计视图对同一开始时间的冲突账期排序不足，后续先准备离线回归及单独迁移草案，不得擅自安装。远端 Checkout 环境开关未读取，仓库公开 Checkout、LIVE、成人权益与小费配置均关闭。
- [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 日志确认 v3.6、39e28c36、35个线上文件通过哈希；[线上巡检 48119845528](https://github.com/guguqi520/viralquiz-ai/actions/runs/48119845528) 仍为最近已复核记录。直接读取网站 JSON 未成功；本次未修改站点发布资源，不声称新部署。29公开AI题与162免费候选再次通过双语精确去重、选项、答案索引检查；四批均未授权发布，最新审核表62项测试通过、0审阅0批准，已知语义重复仍归D项。公开日更为12月7日。
- 无新增必须人工事项。不发起任何付款、退款、订阅、付费API、数据库写入或Edge部署。普通私有内容库须继续离线准备。

## 2026-12-09 07:09 免费题库具体答案与语义重复修订

- 在 main `530251d7` 复核29道公开AI题及162道候选的双语精确去重、选项和答案索引；结构通过但内容复核发现候选 A 第1题原标为714而解析正确为741，已改正。候选 B 第5题重复公开氮气概念，改为全新黏度题（在现有 questions.js、AI题及四批候选中未发现该关键词）。两道题仍未授权发布；[提交 4418912e](https://github.com/guguqi520/viralquiz-ai/commit/4418912ee8a12b07268357f99029b58f5a1d1d5f) 新增离线具体答案回归测试，[CI 48184325342](https://github.com/guguqi520/viralquiz-ai/actions/runs/48184325342) success，63项测试通过，162题审核0、批准0、未发布。
- [最新线上巡检 48178151137](https://github.com/guguqi520/viralquiz-ai/actions/runs/48178151137) 日志核验实际部署 `39e28c36`、6个文件和6个已撤下成人URL不可访问；公开日更仍为12月7日，过期2天。最近成功Pages仍为48097731837；本次不改公开资源。
- Stripe TEST只读核验年费7999 active、两条月费999 canceled；Sydney只读核验两类release均false、购买3、收据2、订阅抑制1、普通年度候选1、已取消月度候选0；完整只读审计覆盖3个用户、含三日通行证共2个TEST候选、真实普通及成人授权均0、异常契约0、sandbox_remains_fail_closed=true；成人题84及草稿181，无general_content表。进一步确认实际发票表已有 unique_paid_subscription_period 唯一约束，正常数据不允许同一账户/订阅/开始时间重复，上一轮提出的审计视图同起点冲突属于防御性改进，不是已发生的数据库故障，不新增迁移待办。远端Checkout环境开关未读取。
- 未执行Stripe写入、付费API、数据库写入、权益授予或发布。无新增必须人工操作；沿用 D 项编辑审核。

## 2026-12-09 08:12 免费题候选跨库中文去重补齐

- 旧 `question_growth.py` CLI 只将公开英文题干传入增长审核，中文仅在本批内部去重，存在同一中文题干换英文后绕过跨库检查的缺口。已在独立分支修复并新增回归，实际三批150道也同时检查公开库和前批中英题干。[代码 1c3ac870](https://github.com/guguqi520/viralquiz-ai/commit/1c3ac8700ebc6d36f1deb162bbfd6833c29124d3)、[测试 0893bce4](https://github.com/guguqi520/viralquiz-ai/commit/0893bce4884630ac846af2f6a9e772212470370b)，[分支 CI 48194164069](https://github.com/guguqi520/viralquiz-ai/actions/runs/48194164069) success，64项通过；以 main 预期 SHA 保护快进， [main CI 48194271538](https://github.com/guguqi520/viralquiz-ai/actions/runs/48194271538) success。普通 Premium 私有历史清单仍仅英文，未宣称其跨库双语检查已完成。
- main 455基础题、29公开AI题，四批162免费候选与全部公开题的精确双语题干、候选四选项及答案索引检查均通过，四批发布许可 false；审核包0审核0批准。没有新增候选或正式发布，不以结构检查替代事实/翻译审核。
- [线上巡检 48189051449](https://github.com/guguqi520/viralquiz-ai/actions/runs/48189051449) 实际核实39e28c36、6个公共文件和6个撤下成人URL，日更仍为12月7日；[Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) 成功。本轮不改公开资源，网站JSON直接读取仍失败。
- Stripe TEST GET 实际核验年费7999 active、两条月费999 canceled，无分页；Sydney只读SQL两类release=false，购买3、收据2、订阅抑制1，成人题84、草稿181、已发布0，无 general_content 表。未独立复核远端 Checkout 环境开关或实际用户授权视图。本轮没有支付、退款、付费API、数据库写入、权益授予或发布变更。无新增必须人工事项，沿用 D 项。

## 2026-12-09 09:10 普通 Premium 私有双语历史与审核隔离

- 修复普通 Premium 历史仅含英文的跨库去重缺口；独立 general_content 私有清单须有对应的 stems / translated_stems、数量一致、两种语言均无规范化重复或空白；经独立核实的空库可使用两个空数组。旧英文清单拒绝通过。离线 CLI 与可选付费编辑审核均使用双语历史；后者同时阻止仓库内 Premium 输入，并在任何网络请求之前拒绝有重复的批次。已纠正增长路线图中旧成人84题作为普通历史的错误指引。人工审核和自动生成/发布关闭规则不变。
- [提交 7d2d5800](https://github.com/guguqi520/viralquiz-ai/commit/7d2d580035b75f8e0fdf6d61f9618473c8fbe835)，[分支 CI 48202321896](https://github.com/guguqi520/viralquiz-ai/actions/runs/48202321896) success，74项离线测试通过；经 main SHA 校验快进，[main CI 48202385915](https://github.com/guguqi520/viralquiz-ai/actions/runs/48202385915) success。162免费候选重新通过结构检查，0审核0批准、未授权发布。无新增题目；清单真实完整性及语义/事实质量仍依赖独立核查，不是数据库授权。
- Stripe TEST GET 实际核实年费7999 active、两条月费999 canceled、无分页。Sydney只读SQL两类 release=false，购买3、收据2、订阅抑制1、成人题84、草稿181；general_content 正式库仍无表。普通订阅审计视图年度候选1、月度候选0、真实普通与成人访问均0。仓库公开 Checkout/LIVE 门控为 false，远端 Checkout 环境变量未读取。
- [线上只读巡检 48198735117](https://github.com/guguqi520/viralquiz-ai/actions/runs/48198735117) success：部署39e28c36、6个公开文件、6个撤下成人URL不可访问、日更仍为12月7日；当次巡检12月9日计划运行0、未过恢复窗口。最近已核实 [Pages 48097731837](https://github.com/guguqi520/viralquiz-ai/actions/runs/48097731837) v3.6、35文件哈希验证通过。站点JSON直接读取失败，未改变站点资源、不宣称新部署。未执行任何支付、付费API、数据库写入、权益授予或发布。
- 无新增必须人工操作；D项使用最新审核包。独立普通私有内容库仍需离线设计和验收，实际安装须另行批准。

## 目前无需用户执行

- 公共站点及免费题库代码、Python/Deno 离线测试、自动部署检查：由自动开发任务继续检查和修复；仅在不能安全独立解决时再列为待办。
- Stripe TEST 模式 Checkout 前后端行动名称已经统一为 `start_test_checkout` 并有回归测试。**此修复不代表 Checkout 已实际开启或付款成功。**
- 题库规模目标：600 道免费、1800 道 Premium；50+50 是候选题产出目标，不是已经上线的每日数量。严禁未经人工审核将敏感医疗教育题目自动发布。
- Premium 课程发布开关和正式收费继续关闭。
- 2026-12-08 发现旧的 A$5 自愿支持链接仍在公共站点配置中启用；已在网站代码中暂停展示并清空公共配置中的 URL，不触碰 Stripe 账户。若要求已分享过的旧链接本身也失效，须在 Stripe Dashboard 的 LIVE Payment Links 中仅核对该旧小费链接的状态，由用户明确授权后才可停用；不要访问链接或付款测试。

## 下次人工参与时集中核查（仅在确实准备进行测试/发布时）

### A. Sydney Supabase 私有数据库迁移与只读审计
**状态：旧成人草稿表及管理员审核函数、独立 general_content 空基础表均已在 Supabase 核实安装。不要重复执行。**

以下两项已经核实安装，仅保留历史路径作为参考，不再列为人工待办：
1. `supabase/migrations/20261207_private_ai_review_drafts.sql`：私有 AI 草稿表，用于隔离尚未审核的题目（已安装并核验）。
2. `supabase/migrations/20261207_private_ai_admin_review_gate.sql`：仅允许可信管理员逐题记录审核结果（已安装并核验）。

后续只读检查由开发任务优先执行；不要启动生成模式或重复安装。只有在明确批准准备生成私人草稿时，才核对 `release_control.enabled=false`、现存草稿数量及预算；不能根据旧文档直接新增“180 道已发布题”。

### B. Stripe Sandbox 真正的订阅联调（正式收费前必需，当前无需操作）
**状态：三日、月度与年度普通 TEST 已有入账记录，已取消月费的候选为 false，年度候选为 true；年度独立样题访问此前由用户确认成功。不得重测或重复收款。** 余下仅为独立普通内容库、撤权边界（到期、失败、退款、争议及乱序）的离线验收和将来经批准的受控测试；现阶段无需人工支付。

只有在用户有空并决定进行 Sandbox 测试时，先核对：
- 已绑定的特定 TEST 用户、客户与 A$9.99/月 TEST Price 是否一致；
- `PREMIUM_TEST_CHECKOUT_ENABLED` 仍默认关闭，绝不触碰 live key、live price、live webhook；
- 测试允许的单个客户与旧测试订阅的状态，避免重复扣测试账单或影响历史收据；
- 不因 Checkout 成功页面或 TEST webhook 的状态而解锁 Premium；
- 需测试失败支付、取消/过期、退款争议和重复/乱序 webhook 才能决定将来的授权策略。

**注意：** 本工作清单不是授权打开任何支付开关、创建新订阅或变更私有数据库。

### C. Premium 上线前必须获得的独立批准（正式收费前必需）
尚未达成生产上线的安全条件：可靠的服务端付款资格确认与撤销，真实收款规则与退款/争议处理，支付处理商对相关教育内容的接受，适当的年龄确认、医学来源与翻译内容人工审核，以及独立安全评估。未完成之前保持 Premium 关闭。

### D. 免费候选题独立编辑审核（发布候选题前必需，不影响现有免费答题）
- **2026-12-09 22:12 最新审核包**：[下载174题人工审核CSV及清单](https://github.com/guguqi520/viralquiz-ai/actions/runs/48321044436/artifacts/16293928413)，12月16日到期（本地22:12左右）。PR 53 的分支 CI [48309990489](https://github.com/guguqi520/viralquiz-ai/actions/runs/48309990489) 已通过；核实两份文件自基线未被并行修改后，以非强制原子快进 [75414733](https://github.com/guguqi520/viralquiz-ai/commit/754147332c13b37136ee142674f681707683e6cf) 合入 B36、B45、B46、B48 修订和回归，关闭被替代 PR。main [审核CI 48321044436](https://github.com/guguqi520/viralquiz-ai/actions/runs/48321044436) 与 [增长审计48321044371](https://github.com/guguqi520/viralquiz-ai/actions/runs/48321044371) 均成功。仅用本包进行新审核；旧审核决定必须按不可变 ID 和内容核对，四道修订题须重新审核。174题仍待人工批准，未发布；无需新增人工步骤。
- 2026-12-09 最新修订：[PR 50](https://github.com/guguqi520/viralquiz-ai/pull/50) 已合入 `46f305de`，保留 PR 48/49 的 A35、A36、A43、B39 等概率抽样、独立投掷、不放回、空箱恒速无漏水条件修订及回归测试；答案、选项和解析不变。此前 PR 46 的 C24、C32、C37、C49 修订也保留。分支 CI [48278671518](https://github.com/guguqi520/viralquiz-ai/actions/runs/48278671518)、main 审核 CI [48278777054](https://github.com/guguqi520/viralquiz-ai/actions/runs/48278777054)、增长审计 [48278777213](https://github.com/guguqi520/viralquiz-ai/actions/runs/48278777213) 均成功。174 道仍待人工审核；[上一版（已被上方新版取代）](https://github.com/guguqi520/viralquiz-ai/actions/runs/48278777054/artifacts/16270769396) 已确认上传，12月16日到期。仅使用新审核包，旧审核决定按不可变 ID 与内容核验后合并，修订题须重新审核。无新增人工步骤；未发布或开放权益。
- 路径：GitHub → [Prepare free question editorial review packet (no publishing)](https://github.com/guguqi520/viralquiz-ai/actions/workflows/free-editorial-packet.yml) → **最新成功的 main 运行** → Artifacts → `viralquiz-free-editorial-review`。当前三批各50道及24道原创原型共174道，仍须逐题核对事实、中英翻译、答案、可玩性；旧162题及此前174题CSV不可直接用于修改后的题目。先审5–20道，导出CSV；所有未批准题保持PENDING。审核及发布分开授权。
- 新增 5 道独立免费 AI 草稿：GitHub → [Actions 48074829908](https://github.com/guguqi520/viralquiz-ai/actions/runs/48074829908) → Artifacts → free-ai-candidates-unreviewed（2026-12-15 到期）。如需保留此批，须在到期前下载或通过安全离线流程保存并独立审核；不强制为该批单独安排人工操作，也不为补草稿付费重跑。
- 2026-12-09 修订：候选 A 第1题的正确答案索引由 C 改为 A（417 倒序为741）；候选 B 第5题的氮气重复概念已替换为黏度题。两道修订题仍为 PENDING，须使用新审核包核对事实、翻译及可玩性；旧表中这两道题的决定不可直接沿用。其他题的旧审阅结果仍须按不可变内容核验后合并。精确题干检查不代表全部语义去重。
- 保留已填写的审阅表；重新导出时使用新的输出目录，禁止覆盖已有审核结果。旧100题审阅结果须经候选 ID 和不可变内容核验后合并到162题版本，不能自动批准新增题。
- Auth 泄露密码保护：正式开放付费前，在正确 Sydney 项目 Authentication → Settings（或当前 Dashboard 的 Password Security）核查可用性与套餐限制；不为此擅自升级套餐。

## 每日集中反馈格式（由持续开发任务使用）

只报告：**（1）实际已完成并通过测试的提交；（2）部署或生产风险；（3）明天需要用户一次性操作的阻塞事项。**
不要重复索要已经确认的账号信息。不要为了制造进度而要求用户进行无必要的手工检查。如果当日没有任何必需人工操作，明确写 **“今日无需你参与”**；没有实质进展时可不发送。
