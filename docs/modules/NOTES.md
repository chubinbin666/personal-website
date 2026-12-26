# 笔记维护地图

路径均相对于 public/notes/，脚本顺序见 index.html。功能边界见[详细说明](../NOTES.md)。

| 修改目标 | 先读 |
|---|---|
| 登录、笔记与文件夹 | session.js、client.js |
| 自动保存、草稿、附件、预览 | workspace.js、safety.js |
| 输入、选区、键盘、文章目录 | rich.js、tools.js、mobile.js |
| 块解析、图示、表格 | blocks.js、studio.js、sheets.js |
| 看板、偏好、主题 | hub.js、appearance.js |
| 安装与缓存 | notes.webmanifest、offline.js，修改静态资源时检查缓存版本 |

正文持久化为文本，包含代码围栏和表格元数据。改格式必须验证旧笔记打开、编辑、保存、预览和导出再读。同步需测试未授权、账号切换、同篇冲突、重连重复提交与草稿恢复。用户确认不同笔记跨端互见，不能据此推断同篇并发安全。附件和历史版本依赖[待迁移结构](../DATABASE.md)。私人体验站的模拟数据不会自动转入云端。
