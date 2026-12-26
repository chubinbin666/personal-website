# CBB Home 智能体平台选型与首版实验

2026-12-26 · 评估基线 main f6c64ea、笔记整合 fde1081。D-016、D-017 是用户约束。以下是工程建议，尚未实测部署或批准消费。

## 推荐路线

保留现有站点、Supabase Auth 与数据表。第一版在独立路径 /ai/ 放原生 JS 页面，在现有 Pages 项目的 functions/api/ai/draft.ts 增加同源接口。现有 wrangler.jsonc 指向 server/worker.mjs，备用 Workers 入口需另配路由才可使用，不假设 Pages Functions 自动在那里执行。先用模拟响应验证界面与协议，再在隔离环境验证打包、密钥绑定、身份和 CPU 消耗。移除入口并禁用端点即可撤回，不迁移旧笔记。

| 调研对象 | 源码依据与取舍 |
|---|---|
| [AI SDK](https://github.com/vercel/ai/tree/main/packages/ai/src/generate-text) | 复用 generateText 和 Output.object 校验标题、正文、建议文件夹。供应商只在服务端适配，固定测试通过的版本。 |
| [Agents Starter](https://github.com/cloudflare/agents-starter) | src/server.ts 演示工具审批和调度，src/app.tsx 使用 React hooks，wrangler.jsonc 有 AI 和 Durable Objects 绑定。借鉴预览交互，首版不搬入远程模型绑定、示例工具、MCP 管理和持久会话。需要后台或断线续传再评估。 |
| [assistant-ui](https://github.com/assistant-ui/assistant-ui) | packages/react-ai-sdk/src/index.ts 转导出 @assistant-ui/ai-sdk。多线程聊天成熟后可单独挂载 React 页面，不改全站。 |
| [LibreChat](https://github.com/LibreChat-AI/LibreChat) | api/server/index.js 启动连接数据库，docker-compose.yml 含 MongoDB 等。整体接入将增加账号和数据同步成本。 |
| [LobeHub](https://github.com/lobehub/lobehub/blob/main/LICENSE) | 参考工作空间交互。package.json 标记与根许可证不一致，修改后分发须先核实附加条款。 |
| [OpenClaw](https://github.com/openclaw/openclaw/blob/main/src/gateway/server.ts) | startGatewayServer 属于独立网关。持续执行任务有明确需求时再评估运行环境。 |

前两轮其余候选按需求保留。知识检索对比 AnythingLLM 和现有 PostgreSQL；工作流考虑 n8n、Dify、Flowise、Coze Studio；复杂编排考虑 LangGraph；浏览器和编程隔离执行分别研究 Stagehand、OpenHands。先不部署这些服务。重新采用前复核许可及资源条件。

## 新增模块如何接入

每个模块声明唯一 ID、入口、版本、输入格式、预览、权限检查、提交和停用方式。服务端以允许列表选择操作，模型不接收数据库密钥，不生成任意 SQL。用第二个模拟工具 travel.draft 验证扩展性，要求只新增适配器、注册和测试，保持原有对话逻辑及笔记模块不变。新增功能仍可能需要专属界面、数据表与迁移。

1. 校验当前登录和成员资格后，按用户限流、校验预算。初次实验只发送合成文本。拒绝匿名请求，密钥仅服务端保存。
2. 只返回可编辑草稿。文件夹从授权列表选择。确认前、取消后均不得写入。禁止模型自己批准操作。
3. main 的 public/notes/client.js 直接调用 Supabase，不能假设已有通用笔记 API。沿用登录与 RLS，提交时再核对权限和文件夹归属。以用户和请求 ID 联合唯一约束保证原子去重，正文变更须重新确认。无数据库改动授权前仅用模拟存储，禁止把浏览器防连点当作生产去重。
4. 用合成数据测试超时、重复请求、越权、取消、刷新、重连和保存失败保留草稿。验证 #15 中回收站和旧客户端差异。上线前需通过独立数据恢复验证。

## 成本与选择标准

以 GPT-5.4 标准短上下文计价示例，每百万未缓存输入 2.50 美元、输出 15 美元。每次 2,000 输入、600 计费输出，单次 0.014 美元，每月 300 / 1,500 / 3,000 次约 4.20 / 21 / 42 美元。重试、多次模型调用、额外推理和工具费另计。模型名称仅作测算。选型用同一批中文任务比较事实准确性、意图、结构有效率、延迟和每次成功成本。越权写入直接淘汰。

现有免费额度内目标新增固定成本为零。Pages Functions 与 Workers 共享请求额度，免费 HTTP CPU 10 ms。先测实际请求包体、CPU 和失败率，超限先简化模型适配器，付费升级另行授权。未核实账号余量或国内访问。

依据：[模型价格](https://developers.openai.com/api/docs/models/gpt-5.4) · [Pages 计费](https://developers.cloudflare.com/pages/functions/pricing/) · [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) · [结构化输出](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)
