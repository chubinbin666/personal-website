# 个人 AI 智能体平台 · 模块索引

2026-12-29 交接快照。先刷新 main 和开放 PR，核对分支头、已合并与未合并内容。PR 已合并时改查主线和后续 PR。不要把历史分支当作线上状态。

|模块|分支及入口|当前边界|
|---|---|---|
|食材刚刚好 / pantry|[PR #25](https://github.com/chubinbin666/personal-website/pull/25) · `feat/pantry-v4` · [开发交接](../modules/pantry/README.md) · [独立验收](../modules/pantry/trial/README.md)|私人验收版已部署，等用户反馈。工作台集成在本地验证，未发布|
|个人智能工作台|[PR #24](https://github.com/chubinbin666/personal-website/pull/24) · `docs/workbench-v73-handoff` · docs/WORKBENCH_HANDOFF.md|交接文档，实际工作台源码位于独立 Sites。接入需另有访问权限|
|笔记|[PR #15](https://github.com/chubinbin666/personal-website/pull/15) · `integration/notes-v31`|笔记整合分支。另查工作台交接，不混用本机与云端数据|
|旅行|[PR #17](https://github.com/chubinbin666/personal-website/pull/17) · `feat/command-lab`|仅指令草稿实验，完整攻略站源码位置待核对|

新增或变更模块时同步更新本表、模块 README、进度和相应 PR。跨智能体依靠仓库和授权，不依赖旧对话。