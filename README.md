# personal-website · 个人数字工作台

[模块索引与在研分支](docs/MODULES.md) · [食材刚刚好验收说明](modules/pantry/trial/README.md)


[食材刚刚好 · pantry 接手入口](modules/pantry/README.md) · V4 独立交互原型，尚未接入主站。


**接手入口 · 个人 AI 智能体平台**  从现有 CBB Home 逐步扩展。先读 [协作规则](AGENTS.md)、[当前交接](docs/PROGRESS.md)、[需求与验收](docs/REQUIREMENTS.md) 和 [决策](docs/DECISIONS.md)。代码仓库已设为私有，仅授权客户端可访问，禁止提交私人内容。

已发布的 CBB Home 的首页和登录方案见 [交互设计](docs/UI_DESIGN.md) 与 [笔记说明](docs/NOTES.md)。

> 历史里程碑：阶段 4 私人笔记测试版（2026-12-21，北京时间）。运行 `python3 -m http.server 8080 --directory public` 预览静态页。

这是一个长期维护的个人云端数字工作台项目。目标是将独立网页、个人笔记、知识库、学习管理、项目/Skill 管理和实用工具逐步集成到一个统一入口。用户可通过手机、电脑浏览器随时访问；个人内容通过认证和云端数据服务保存，不依赖某台本地电脑或某个聊天窗口。

## 从哪里开始

- [生活百科 · 雍和宫礼佛指南](docs/modules/YONGHEGONG.md) 已改为仅本人访问，线上状态待复核。勿发布旧静态分支。

- [AGENTS.md](AGENTS.md)：所有接手智能体先读，定义开发与安全规范。
- [项目上下文](docs/PROJECT_CONTEXT.md)：项目缘起、目标、已确认约束和历史背景。
- [功能需求](docs/REQUIREMENTS.md)：MVP、后续模块及验收标准。
- [技术架构](docs/ARCHITECTURE.md)：组件职责、候选技术与验证顺序。
- [数据设计](docs/DATABASE.md)：拟议数据模型及权限原则（首版迁移见笔记说明）。
- [交互设计](docs/UI_DESIGN.md)：响应式布局与交互要求。
- [路线图](docs/ROADMAP.md) · [进度](docs/PROGRESS.md) · [决策记录](docs/DECISIONS.md)
- [部署说明](docs/DEPLOYMENT.md) · [安全规范](docs/SECURITY.md) · [更新记录](CHANGELOG.md)

## 核心约束

1. 云端优先、手机电脑共用同一个网站；私人内容跨设备同步、访客不可读。
2. 公开内容与私人应用分开；不擅自公开或部署任何敏感数据。
3. 优先免费额度。若确实需要付费，说明原因、预算和替代方案，取得用户确认后再操作。
4. GitHub 是代码与项目文档的长期归属；真实业务/个人数据另存数据库，避免平台锁定。
5. 每次开发通过小步验证、独立分支、测试和文档更新形成可追溯记录。

## 当前阶段

[个人笔记](https://cbbhome.pages.dev/notes/)已通过手机登录、云端保存和 JSON 内容恢复测试。跨设备同步尚待验证。

云端已验证检出、分支提交和推送。可运行 `python3 tests/check_docs.py` 检查交接文档和相对链接。[打开工作台公开测试版](https://cbbhome.pages.dev/)。用户已确认当前网络关闭 VPN 后可访问。Supabase 测试库已创建，用户反馈关闭 VPN 后两个检测接口可达。参阅[私人笔记启用和验收说明](docs/NOTES.md)。开发、托管、域名与数据是独立组件；自有域名目前可选。

首页不连接数据库。连接检测页位于 public/check/。此前另有独立 AppDeploy 测试站与 Cloudflare Pages 简历站，两者均独立于本项目。勿将旧测试站视为生产环境。

仓库：https://github.com/chubinbin666/personal-website
