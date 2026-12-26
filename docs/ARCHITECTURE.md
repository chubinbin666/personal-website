# 个人数字工作台架构

## 已实现的访问路径

浏览器（手机 / 电脑） -> HTTPS 公网入口 -> 静态前端与路由 -> 身份认证 + 数据 API -> 云端数据库。V3.1 的附件也写入数据库，私有对象存储待评估。
GitHub 私有代码仓库 -> 经授权审核合并 -> 托管平台构建与发布；私密数据不会随代码构建发布。

| 入口 | 执行路径 | 数据与权限 |
|---|---|---|
| 首页、食谱、连接检查 | [静态网页](modules/PUBLIC.md) | public 可下载，不放私人正文 |
| 笔记 | [浏览器应用](modules/NOTES.md) → Supabase Auth 与数据 API | 数据库角色权限和行级安全 RLS。草稿及个性化配置在浏览器 |
| 雍和宫 | /api/yonghegong → Pages 的 functions/api/yonghegong.js 或 Workers 的 server/worker.mjs → server/guide.mjs | 服务端核验身份及 GUIDE_OWNER_ID，正文在 server/guide-content.mjs |
| 私人体验 | 独立 Sites 模拟版 | 仅所有者访问，浏览器本地数据，与正式库隔离 |

GitHub 管理源代码与文档，Cloudflare 静态输出目录仅 public。server 和 imports 不得作为静态目录发布。根目录 wrangler.jsonc 描述 Workers 入口。开发分支与主线使用不同笔记结构，见[数据库](DATABASE.md)。未来文件存储、AI 服务均需另行评估。

## 数据访问与安全

浏览器通过 Auth 获得用户身份。可优先使用 Supabase 客户端 + RLS 执行用户级 SQL API（公开 publishable/anon key 不等同于服务秘密，必须配合正确权限配置）。复杂逻辑与高权限操作交给经过鉴权的后端；service role、数据库密码及 AI API 凭据仅在受控服务端 secret 中。

公开门户可匿名访问；私人路由 UI 隐藏不是权限控制。API、RLS、存储桶与对象权限同时限制，禁止默认公开私人数据。真实笔记内容不得写入静态文件或 GitHub。

## 环境、迁移与部署

区分 local/dev/preview/production；main 已关联自动发布，合并前需完成验证并取得授权。代码用 Git 分支及 PR；数据单独备份/导出。URL 由 DNS 域名绑定或平台分配；资源引用尽量可移植；域名迁移时需检查认证回调、CORS、cookie、浏览器存储和链接。私有仓库不能保证构建产物私有。

## 最小验证顺序

1. Codex Cloud 获授权读取 README/AGENTS、当前提交；只读验证。
2. 独立非敏感测试页托管：外部浏览器匿名访问、HTTPS、手机布局、交互；大陆未实测不标通过。
3. 隔离 Supabase 测试项目：核实实际套餐、地区与网络；认证、RLS、CRUD、备份/导入演练。验证前不存真实资料。
4. 集成私密笔记 MVP，验收手机/电脑同账号同步、跨用户访问被拒、刷新保留、异常反馈、导出恢复。
5. 明确回滚、权限、预算，经确认发布，后续按需求增量扩展。

## 成本与长期扩展

初期争取使用免费额度（非永久保证）。付费节点包括：域名注册/续费、存储与计算超量、备份/可用性保障、数据库升级、模型 API。必须实施前查当前官方套餐与账号配置，不自动购买。原有 AppDeploy 测试站不是架构依赖。若大陆使用不满足，优先更换或新增候选托管与数据服务，保留 GitHub 代码和数据迁移能力。
