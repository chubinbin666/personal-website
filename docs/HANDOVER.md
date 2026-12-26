# 接手工作台

按 [AGENTS](../AGENTS.md) 的顺序先核对最新主线、开放 PR 和任务分支，再读[当前进度](PROGRESS.md)，再按任务查看[架构](ARCHITECTURE.md)及对应源码。无需读取全部提交、旧聊天、历史进度或压缩库。处理回归时用 git log -- 路径、git blame 或[决策](DECISIONS.md)查原因。

1. 执行 git status -sb、git log -1 --oneline、git branch -avv。核对远端和本地未提交修改。main 与笔记开发分支功能不同。
2. 根据下表选择入口。私人数据、生产操作先读[安全规范](SECURITY.md)。纯文档任务不需要真实账号。
3. 针对修改运行相应检查。交接时写明分支、测试环境、结果、未验证项目和回退方法。

| 任务 | 入口 | 验证 |
|---|---|---|
| 首页、食谱、连接检查 | [公共模块](modules/PUBLIC.md) | python3 tests/preview.py 和 python3 tests/connectivity.py |
| 笔记编辑、同步 | [笔记地图](modules/NOTES.md) | python3 tests/notes.py，模拟接口 |
| 私人指南 | [雍和宫](modules/YONGHEGONG.md) | node --test tests/private-guide.mjs 与 python3 tests/private_guide.py |
| 数据结构 | [数据库](DATABASE.md) | 隔离库执行匹配迁移与 tests 下 SQL，禁止在真实库跑测试 |
| 发布、回退 | [部署](DEPLOYMENT.md) | 比对分支、产物和线上部署 ID |
| 维护、容量 | [成本](COST.md) | python3 tests/repo_audit.py 和 python3 tests/check_docs.py，再执行 git diff --check |

浏览器回归需要 Python Playwright 和系统 Chromium。静态查看可用 python3 -m http.server 8080 --bind 127.0.0.1 --directory public。本地静态服务不运行 Pages Functions，笔记页仍指向真实 Supabase，测试使用拦截接口或隔离项目。

## 每次交付

小改动先本地测试，按可回退里程碑提交。改行为同步模块说明，改权限或存储同步 DATABASE、SECURITY 和 COST，改发布方式同步 DEPLOYMENT。每轮按任务段落更新 PROGRESS，保留其他窗口的有效交接，仅记录当前状态。按版本写 CHANGELOG，阶段结束再归档长记录。文档冲突时核对代码、迁移和实测，保留未决事项。每次发布前复核容量及备份，不自动创建收费服务或定时任务。
