# ViralQuiz 免费题：174 道候选快速审核（本地离线）

截至 2026-12-09，免费候选题共 **174 道**（150 道普通候选＋24 道原创逻辑原型），尚无人工批准。它们不是已经上线的题目。公开免费题按完整内容指纹计算约 480 道，距离 600 道独立内容目标仍需至少 120 道正式获批并发布。

## 最短审核路径

1. 进入 [最新免费候选审核工作流](https://github.com/guguqi520/viralquiz-ai/actions/runs/48216722343)，在 **Artifacts** 下载 `viralquiz-free-editorial-review`，解压得到 `viralquiz_free_editorial_review.csv`。
2. 在 GitHub 打开 [`tools/free-editorial-review.html`](https://github.com/guguqi520/viralquiz-ai/blob/main/tools/free-editorial-review.html)，使用 **Download raw file** 下载 HTML 到自己的电脑，在浏览器中打开本地文件（不要把审核文件上传到公开网站）。
3. 在页面选择第一步下载的 CSV，点击“本地打开”。逐题核对英文、中文、答案、解释和玩法。**任何一项无法独立确认，都保持 PENDING 或标为 FAIL，不可猜测 PASS**。
4. 确认合格的题，三项审核各选 **PASS**，最终决定选 **APPROVE**。有问题的题选 **REJECT** 并注明原因。其余不动，保留 **PENDING**。
5. 每审核 5–20 道或准备停止时，点击“导出当前审核 CSV”；保存为 `viralquiz_free_editorial_review.csv`。重新打开这个文件可继续审核。无需一次审核完 174 道。

**浏览器工具不上传数据、不自行授予任何批准、不写数据库、不修改公开题库。** 导出的 CSV 需要离线核验，且最终公开发布必须另行批准。

## 本地校验与仅准备已批准题目

在 ViralQuiz 仓库工作目录执行（`/private/work/` 需是仓库**之外**的私有路径）：

```bash
python validate_free_editorial_review.py --input /private/work/viralquiz_free_editorial_review.csv
python stage_reviewed_free_candidates.py --review-csv /private/work/viralquiz_free_editorial_review.csv --output /private/work/approved-free-stage.json
python free_release_preflight.py --staged /private/work/approved-free-stage.json
python free_review_chain_audit.py --review-csv /private/work/viralquiz_free_editorial_review.csv --staged /private/work/approved-free-stage.json
```

如果任何步骤报错，停止处理并核对题目，绝不强行插入、公开发布或把审核项改成 PASS。注意 `stage_reviewed_free_candidates.py` 不覆盖旧输出；审核新批次时要选择新的输出文件名。

## 与实际发布的区别

- `APPROVE` 是编辑对单个题目的审核结论，**不是**向生产站点发布的批准。
- 校验通过且至少 1 道被批准时，准备工具允许保留其他题目为 PENDING，因此审核可分批推进。
- 准备文件 `approved-free-stage.json` 并非直接兼容公开题库，不能手工丢进 Pages 根目录。
- 有效发布需要单独核对最新公开题库中的重复项、内容质量、发布差异、GitHub CI、Pages 和旧分享链接。
- 普通 Premium 独立私有题库、Live 收费与 18+ 访问均与本流程无关，继续关闭。
