# ViralQuiz AI V3.3 更新说明

本次基于线上 main 的 `6c9f16d` 版本修改。

## 改了什么

- 成人区图片课程由4题扩充为80道中英双语图片题，分成8个主题，每类10题。
- 每轮5题，选项随机；同一页面会话内优先显示未做过的题，当前主题用完后再打乱。
- 每题有4个选项、答题解析和可点击的参考资料。
- 支持答题中切换中文或英文，保留本轮进度；结束后可继续做题或更换主题。
- 移除成人区视频入口及两段成人视频。旧的成人视频链接转到图片题的18+确认页。
- 保留45道成人文字题、普通题库、一般短视频挑战和现有AI题库。
- 页面版本和静态资源缓存版本统一为3.3。

## 上传更新

如果使用更新压缩包，先解压；将 `UPLOAD_FILES` 内的文件按原路径上传到仓库 main。不要直接把整个ZIP上传成仓库中的一个文件。

网站根目录需要一起更新：

`index.html`、`adult.js`、`visual.js`、`video.js`、`adult.css`、`adult-art.js`、`adult-bank.js`、`adult-questions.json`、`adult-sources.json`、`adult_bank_tools.py`、`generate_ai.py`、`README.md`、`UPDATE_V3.3_ZH.md`。

另将工作流更新到 **`.github/workflows/generate.yml`**，不要将它放到根目录。

不要覆盖或删除现有普通AI题库、封面和语音：`ai-questions.json`、`ai-cover.png`、`ai-orbit.mp3`。保留其他一般游戏文件。

删除6个不再使用的成人媒体文件：

`stress.mp4`、`consent.mp4`、`stress-en.vtt`、`stress-zh.vtt`、`consent-en.vtt`、`consent-zh.vtt`。

提交完成并等GitHub Pages部署成功后，打开原网站，刷新并检查页头显示 **3.3**。进入成人图片题，确认显示 **80道**，主题内显示 **10道**。若浏览器仍显示旧首页，可用强制刷新重新加载。

## 以后如何让OpenAI继续扩充

打开仓库的 Actions → Generate AI candidates → Run workflow，选择模式 `adult`。

每次付费运行生成20道候选图片题，使用原有OpenAI文本模型设置；不会生成成人视频、成人语音或新的图片API素材。输出中的图片标签由网站已有的静态示意图模板呈现。

下载该次生成的候选包，核对中英文题目、选项、正确答案、插图标签与来源。通过后，将候选包中的 **adult-questions.json 和 adult-bank.js 两个文件一起更新**到网站根目录。新题会累积到已发布题库中，上限500道。

此模式不自动发布，不因访客答题而调用API。普通题目的既有定时生成设置未改变；成人模式仅手动选择运行。

本次80道图片题已随更新包提供，不需要先运行付费生成。当前页面不把成人答题答案或主题记录写入本机存储，也不统计成人活动。
