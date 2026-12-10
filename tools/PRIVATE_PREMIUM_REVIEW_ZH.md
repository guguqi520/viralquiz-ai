# ViralQuiz 普通 Premium 私有题库｜1至50题渐进式审核流程

此流程用于**全年龄普通 Premium**；18+ 课程与旧 `premium_private` 不在范围内。

## 目标

把一批 1–50 道候选题转换成可供独立复核的私有待入库材料。所有个人素材、题目、答案及审核记录只保存在用户指定的**公开 GitHub 仓库之外**。工具不调用 OpenAI、不连接 Supabase/Stripe、不发布题目、不授予会员权益。

## 实际操作

1. 将 1–50 道普通 Premium 中英双语候选题 JSON 和已独立核实的完整普通 Premium 双语历史清单保存在本地私有文件夹。普通 Premium 历史文件格式为：
   `{"content_bank":"general_content","inventory_count":0,"stems":[],"translated_stems":[]}`（**仅在实际确认普通历史库为空时可用**）。
2. 创建只包含 PENDING 审核状态的模板：

   `python general_private_review_template.py --candidates /private/premium-50.json --private-history /private/general-history.json --output /private/review-pending.json`

3. 在本地浏览器打开 `tools/private-premium-review.html`，选择这两个私有 JSON 文件；逐题查看英文、中文、四个选项、答案、解释和资料来源，并标记五项检查与 APPROVE/REJECT。可随时导出审核 JSON，未完成部分保留 PENDING。若中途返回，请重新载入**新导出的** JSON 作为审核模板继续。
4. 可逐题审核，并在至少1道题的五项审核全部PASS且最终决定为APPROVE后，运行严格的候选完整性、人工审核及独立库字段预检。其余题目可以继续PENDING；明确REJECT的题必须注明原因：

   `python general_private_import_preflight.py --candidates /private/premium-50.json --review /private/review-final.json --private-history /private/general-history.json --private-output /private/private-import-staged.json`

5. 预检会核验**整批1–50道**候选的身份、不可变内容哈希与去重条件，但**只提取明确 APPROVE 且五项全部 PASS 的题目**。其余 PENDING 不会计为已批准或进入待入库包，REJECT 仍需真实审核理由。少于50道的私人批次必须100%通过逐题结构、双语、来源及跨历史去重检查；50题批次仍执行完整难度分布和答案位置检查。小批次不单独代表整套1000题的难度平衡已经达标。仅当至少一题通过时才写出私有结果，并分别记录 `approved_by_editor`、`rejected_by_editor`、`pending_by_editor`、`partial_human_review`，不得将整批标为完成。该文件标记为 `PRIVATE_PENDING_SERVER_REVIEW_NOT_IMPORTABLE`：还需受信任编辑记录和独立的数据库写入授权，**不是数据库导入指令**。

## 安全与限制

- 以上工具全部离线；`tools/private-premium-review.html` 不调用 `fetch` 或其他网络接口，不保存浏览器历史/本地存储中的题目。
- **不要**将私有 JSON 或已审核资料上传到 GitHub 公开仓库、发送给未授权第三方，或复制到公开网站的 Pages 目录。
- 审核模板的 SHA-256 是**完整性校验**，不是编辑签名或身份认证。正式入库应独立记录经过认证的编辑者及其批准，防止伪造审核文件。
- 所有入库候选行都被强制标记 `pending_review` 与 `is_published=false`；当前已安装的 `general_content.release_control.enabled` 仍为 false。
- 免费的 162 道候选题使用不同的免费审核工具链，不得直接上传到本私有 Premium 数据库。
- GitHub Actions 仅运行离线测试，不调用生产密钥，不能据此认定已完成付费内容上线。
