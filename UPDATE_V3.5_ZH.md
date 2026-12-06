# ViralQuiz AI V3.5：每日 AI 新题与自动部署

## 默认运行方式

- 每天5道普通题＋5道成人图片题，中英文同步。
- 珀斯08:17主运行，10:17恢复检查。GitHub任务可能延迟；网页显示实际成功发布的日期。
- 同一天成功发布后不再生成一遍，可以免费重试部署。
- 新题检查中英文重复、近似改写、历史语义相似度、内容审核及答案/来源。合格的多余题目留作后续日期使用。
- 普通题与成人题分别生成、分别审核；普通题的双语题干、所有选项和解析另有分类检查。误分类候选题会隔离保存，不会发布。
- 只有两类都各有5道合格新题才发布。失败保留已上线题库，不拿旧题充当当天新题。
- 成人区保留18+确认、收藏、错题复习与可选设备保存。

## 一次性部署设置

1. 将本次更新合并到现有仓库根目录，保留 `.github/workflows/` 和 `tests/` 目录结构，不清空原仓库。
2. **Settings → Secrets and variables → Actions → Secrets**：确认已有有效的 **OPENAI_API_KEY**。密钥只留在GitHub，不要贴进网页、代码或聊天。
3. **Settings → Pages → Build and deployment → Source**：选择 **GitHub Actions**。
4. 提交到main后，配置文件的修改启动 **Publish daily AI questions**，**Deploy and verify website** 负责部署与线上核对。
5. 手动启动：**Actions → Publish daily AI questions → Run workflow**，选择main。不要使用旧Generate AI candidates代替新工作流。
6. 确认生成和部署都成功，检查网站3.5、实际更新日期、普通5题及成人图片5题。首次API运行完成前会显示“每日新题暂未就绪”，不会显示假题。

旧Generate AI candidates仍可手动使用，但不再定时运行。旧变量ENABLE_DAILY_AI不控制新任务。

## 费用保护

默认每次生成先预留0.20美元估算额度，每天最多两次，月度估算上限4美元。成功后按API使用量结算本地记录；请求超时或结果不明时保留估算额度。没有无限重试，也不会自动选择更贵模型。

这是该工作流的估算保护，不是OpenAI账户硬性账单上限，也无法读取你的余额。独立手动生成、其他应用及未来价格变化不包含在内。答题、收藏与复习不调用付费API。

## 去重与储备题

所有新题与现有普通题、AI题、成人图片题、成人文字题及历史生成记录比较。中英文任一种重复会被拦截；换说法还会进行语义比对和独立审核。自动语义判断有局限，系统会在不确定时拒绝发布。

合格但未发布的题目留在储备队列，后续可以不调用API直接发布。普通AI在线题库最多2000题、成人图片在线题库最多500题。较早的自动题可以退出在线库，但去重记录保留，完整旧版仍在Git历史中。

成人题使用尚未考过、核对过来源的知识点及来源页正文摘录，不再把旧题解析当成新题素材。已使用的知识点进入永久历史；网页正文按日期轮换，最多读取3页。核验事实快照超过180天后停用，不能凭空编造来源。自动审核不等于临床专业审核，内容保持教育用途。

每一类审核完成后立即保留合格储备，后续审核超时不会丢掉前面已完成的工作。审核失败会记录具体未通过项及简短原因，便于定位分类、答案、翻译、来源或重复问题。

真假陈述、自指和说谎者类谜题暂不进入每日新题，需有形式验证后再开放。题目解析会去掉程序式的答案编号说明。发现错误时保留撤回记录及原有费用，用合格储备题替换，并重新核对当天发布文件。

## 失败时查看哪里

在 **Actions → Publish daily AI questions** 查看最新运行。原因可能包括API余额/权限、密钥失效、重复题过多、费用保护、GitHub写入/Pages权限或线上文件核对失败。

不要删除 `.ai-state` 的账本和历史强行重跑；它们限制费用并防止旧题再次生成。该目录不发布到网站，但会提交在公开GitHub仓库中，仅含题目与运行信息，不含访客学习记录或密钥。

暂停每天生成：在 **Settings → Secrets and variables → Actions → Variables** 设置 **DAILY_AI_PAUSED=true**，恢复时改为false。也可以将配置文件中的enabled改为false。

## 主要文件

- `daily_ai.py`：日期锁、预算预留、生成、审核、储备及发布。
- `ai_dedupe.py`：双语去重和语义比对辅助逻辑。
- `ai_audience.py`：普通区分类检查与错误候选题隔离。
- `ai_reasoning.py`：拦截尚无形式验证的真假陈述、自指类谜题。
- `daily_sources.py`、`daily-source-facts.json`、`source_text.py`：未考过的来源知识点与正文提取。
- `daily-ai-config.json`：时区、数量、模型与估算费用限制。
- `daily.js`及原前端文件：显示更新日期和每日题组。
- `daily-status.json`与`daily-questions.json`：必须匹配的公开发布结果。
- `build_site.py`：打包网站资源、验证线上文件。
- `.github/workflows/daily-ai.yml`：每日出题和提交。
- `.github/workflows/pages.yml`：自动部署和验证。
- `tests/`：离线模拟检查，不调用付费API。

网站：https://guguqi520.github.io/viralquiz-ai/

普通每日题：https://guguqi520.github.io/viralquiz-ai/?quiz=aidaily

成人图片题：https://guguqi520.github.io/viralquiz-ai/?quiz=adultvisual
