# 部署与验证运行手册

## 阶段 2 当前部署

两个项目共用 GitHub 仓库 chubinbin666/personal-website，发布范围仅限 public。合并 main 可能触发两个项目重新发布，包括文档提交。

| 项目 | 入口 | 配置 |
|---|---|---|
| Pages · cbbhome（首选） | https://cbbhome.pages.dev/ | main 自动部署，框架 None，构建命令留空，默认根目录，输出 public |
| Workers · personal-website（保留） | https://personal-website.1327492297.workers.dev/ | 首次缺少静态目录，后由 wrangler.jsonc 指定 ./public，部署命令 npx wrangler deploy |

在 Deployments 核对提交与状态，再用无痕窗口检查入口。具备 Playwright 和系统 Chromium 时可运行 `python3 tests/preview.py https://cbbhome.pages.dev/`。两个项目需分别核实。故障时经授权在受影响项目回滚至已验证版本，并通过 PR 修复源代码。回滚尚未演练。无生产数据库。

## 后续验证流程

任何具体产品界面、套餐、CLI/MCP/API 支持均需查询当前官方文档和实际客户端；不依据历史报价盲配。

## 1. 预检

- GitHub 私有仓库：确认授权账户、main/工作分支、远端最新 commit 与权限。不要在项目里保存 PAT 或 secret。
- Codex Cloud（如选择）：用户授权该仓库并选定环境，先读取 README/AGENTS/commit，无需安装本地软件。核实实际可用的环境、网络、构建权限。
- Cloudflare：核实账号、Pages/Workers Static Assets 适用性、可用免费额度、GitHub 授权、域名/HTTPS、构建命令、产物目录（由实际实现决定，不猜测）。若需国内备用托管，核实其免费地址限制、自定义域名及备案。
- Supabase：核实账号、免费项目限制、区域、网络、数据库/存储、Auth 及闲置暂停/备份政策；区分开发测试与生产，不未经明确授权创建费用项目或生产库。

官方参考入口（实施时核对最新内容）：
- https://developers.cloudflare.com/pages/
- https://developers.cloudflare.com/workers/static-assets/
- https://supabase.com/docs
- https://supabase.com/pricing
- https://docs.github.com/
- https://developers.openai.com/codex/

## 2. 最小静态公开测试（得到发布批准后）

1. 编写无隐私测试页：导航锚点、筛选、搜索或按钮、手机布局。
2. 通过获授权的 GitHub/托管连接创建测试/预览部署，记录真实部署地址、版本、状态、构建结果。不要在返回 ready 前标记可用。
3. 用独立无痕浏览器打开 HTTPS 地址，无需 ChatGPT/平台访客账号；验证交互及资源加载。
4. 用中国大陆普通网络（如用户手机流量、家庭/公司允许的网络）进行实际测试，记录日期、设备/浏览器、网络条件、是否代理、耗时和错误。如果不能访问，记录事实，比较备选；不声称已保证大陆访问。
5. 验证更新源代码触发新版本、回滚，网址稳定；不要在不必要时直接对生产自动发布。

## 3. 数据服务与登录测试

在用户确认的隔离项目中，只用假数据与测试用户。版本化迁移、RLS/存储策略；运行增删改查、无登录/跨账号拒绝、会话退出、错误反馈、手机电脑读取、导出恢复。前端仅使用项目 URL 和允许公开的 publishable key；高权限 secret 放平台受控 secret。确认服务端/数据库 API 的普通网络可达性，不能只测试前端域名。

## 4. 正式发布与域名

应用代码和测试达到 REQUIREMENTS.md 验收条件后，用户选择公开范围并批准发布。记录部署配置、构建命令、环境变量名称（不含值）、迁移/回滚、备份恢复、安全与外部依赖。若以后购买自有域名，检查注册商及续费、DNS、TLS、备案、认证回调、CORS；校验新旧网址和迁移数据。无需默认更换托管商。禁止公开私人模块数据。

## 5. 验收记录模板

- 日期/操作者：
- Commit / 环境 / 部署地址：
- 平台、实际套餐：
- 构建/运行/自动化测试结果：
- 匿名访问、桌面/手机、普通大陆网络：
- 登录和 RLS/所有者隔离：
- 跨设备/持久化/恢复：
- 费用、未验证项及阻塞：
- 回滚方式及批准记录：

## 6. 费用控制

免费方案仅在实际额度与条款内成立。购买/升级/开启按量计费/模型调用前，先列前置条件、费用来源及估算、超额处理、替代方案，经用户确认。定期检查存储与流量，预警额度，不为维持免费额度滥用服务或绕过政策。

## 私人雍和宫（本地开发，未上线）

- 仅从 feat/private-yonghegong 完成权限验证后的版本发布。不得发布旧静态分支。使用仓库根目录构建，静态资源仅 public，Pages 需包含 functions，Workers 使用 wrangler.jsonc。禁止把 server、imports 加入静态输出。不要打开函数响应缓存或记录 Authorization。
- 经用户确认后，在 Pages 生产环境及 Workers 分别配置服务端机密 GUIDE_OWNER_ID，取自现有 Supabase Authentication 的本人 UID。不要使用密码、API 密钥或 GitHub ID。预览环境保持未配置，应拒绝正文请求。未配置时已登录请求返回 503。不得将真实值写入代码、测试或文档。
- 尚未实际验证 Cloudflare 打包、账户免费额度、生产 Auth 连通性及两端绑定。上线需复核无痕直链、未授权 API、本人刷新和跨标签退出。两域名需分别登录。若异常，撤回私人模块至 PR #7 的生产基线，不要回退到已包含静态正文的中间提交。
