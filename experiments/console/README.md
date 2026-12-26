# CBB Home 管理中心 · 隔离验证

在此目录执行 `node build.mjs`，然后 `node ../commands/server.mjs`，用终端地址加 /console/ 打开。专业笔记组件为可选的独立体验资产。发布私人静态体验站时可指定可信 CBB_NOTES_DIST 和独立输出目录，打包其 notes.html 和 vendor/。默认仓库构建使用轻量归档，不依赖该资产。图标取自 Lucide 0.468.0，授权见 assets/icons.LICENSE。

## 验收

1. 工作台选择旅行，生成、检查并确认归档。换笔记助手使用“笔记：标题：正文”。输入 / 可临时覆盖模板。手动归档和专业笔记分别保存。
2. Skills 支持导入、预览测试、编辑、回退上次编辑及导出。支持[笔记](../commands/skills/notes/SKILL.md)与[旅行](../commands/skills/travel/SKILL.md)两类纯文本格式。自定义智能体绑定一个应用、一个模型、可选技能和只读工具。停用依赖将阻止调用，删除前须解除绑定。
3. MCP 仅接受单连接清单，例如 `{"mcpServers":{"地图":{"url":"https://example.org/mcp","tools":["lookup"]}}}`。不接受命令或凭据。静态站测试仅校验离线配置；本机 /console/ 的旅行示例库可通过 /ai/ 显式授权后执行 HTTP 或 stdio 查询。此处的停用仅限制此控制台；撤回服务端授权请到 /ai/。
4. 模型管理可以登记、选择默认模型和预算参考。外部配置不触发调用，未连接时禁止自动回落。真实服务凭据不能写入此页面。付费模型或飞书只保留[隔离实验](../commands/README.md)的独立入口。
5. 应用清单示例 `{"schemaVersion":1,"id":"reading","name":"阅读","version":"1.0.0","entry":"https://example.org/","display":"external","capabilities":[]}`。无授权网站始终独立打开，回退只恢复上一份入口配置。嵌入式版本测试仍在 /ai/。设置中可导出、恢复本机五中心配置，不含历史版本、归档正文或专业笔记。
6. 数据为浏览器本地体验数据，限单用户、非敏感测试。日志最多 100 条，非服务器审计。浏览器权限不能替代后端权限。设备之间不自动同步。旧窗口检测到其他标签页写入后要求刷新，不保证并发事务。外部接入仍待服务器侧独立授权与持久化。

## 测试和回退

构建后执行 node test.mjs、python3 browser_test.py 和 python3 bridge_test.py。浏览器测试需要 Playwright 和 Chromium，桥接测试另需 commands/requirements.txt。撤回时停用 /console/ 路由，原先正式站无变更。跨分支合并前请保留 #15 和 #16 的交接记录。

## 多会话体验

首页「新建对话」或侧栏「智能对话」进入。关闭标签保留记录，从「历史对话」搜索恢复。每个会话单独保存草稿、消息和工具选择。数据保存在当前浏览器，请只用示例数据。可试问「如何创建 Skill」或「如何接入 MCP」。

静态体验站使用本地指导与示例操作。通用问答需运行本地实验服务，服务端设置 LAB_MODEL、LAB_MODEL_KEY 并逐次授权。只传当前会话最近的通用问答，最多 12 条历史消息。外部模型回复不能直接写入应用或修改源代码。测试运行 node chat.test.mjs 和 python3 chat_browser.py。

## V5.1 第一轮 · 本地流式对话

使用 Node 24，在此目录运行 `node build.mjs` 和 `node ../commands/server.mjs`，打开终端输出地址的 /console/，直接进入管理中心用 /console/#workspace。聊天输入框左下角点模型，选择「模拟流式」，发送任意问题。可测试停止、重试、复制、编辑为新问题、默认模型和切换历史。模拟内容固定，不上传。静态体验不连接后端。

真实问答沿用服务端 LAB_MODEL 和 LAB_MODEL_KEY，可在 LAB_MODELS 中用英文逗号补充同一账号的模型 ID。仅支持 OpenAI Responses，选项来自本地许可列表，未向厂商发现或验证。切换模型会携带本会话最近 12 条已完成的通用消息，排除模拟、工具、失败和停止记录。发送前确认并输入终端临时口令。每进程共用三次请求上限，中断也占用一次，不能代替费用预算。未提供持久密钥库、跨端同步或生产鉴权。不要公开本地端口。

服务端只接受预设目标、模型和普通消息。按行解码 SSE，转为有限字段的 NDJSON。未传入工具定义，输出不能执行操作。仅支持基本强调、标题与代码展示。测试可运行 node ../commands/stream.test.mjs 和 python3 api_browser.py（Python Playwright 与 Chromium）。后者只调用本地替代服务。

## V5.1 第二轮 · 模型管理

本机 /console/ 中点输入区模型 → 模型管理。上半部分展示服务端对话模型，可设置本浏览器别名、隐藏和恢复、输入与输出单价，或直接发起新对话。下方智能体草稿的地址不会用于 API 请求。静态体验站没有本机模型面板。

- OpenAI 沿用第一轮环境变量。DeepSeek 使用 LAB_DEEPSEEK_KEY、LAB_DEEPSEEK_MODELS（英文逗号分隔原始 ID）。只在终端环境配置，切勿把密钥写入仓库。增删许可模型需更新环境并重启。DeepSeek 在本地以 deepseek/ 区分供应商，发送时去掉前缀。
- 连接测试经确认及临时口令授权，只读供应商列表，最多展示 200 个结果。不会自动增加授权或发送对话。两个供应商的流式接口仅通过模拟测试。
- 费用按本进程已报告的输入、输出 tokens 分别乘当前手填人民币单价，再除以一百万。重启清零，不含旧接口、缓存折扣、网络中断和未知用量。未实现账单或按金额硬限额。请求仍受共用的 3 次试用上限约束。
- 检查用 node ../commands/registry.test.mjs 和 python3 api_browser.py。回退时停止进程并恢复上一提交，浏览器偏好 cbb-model-prefs-v1 不影响旧版。
