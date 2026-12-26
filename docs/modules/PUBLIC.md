# 公开页面

- 首页 public/index.html 由 app.js 读取 projects.js 目录。样式在 home.css 和共享 style.css。入口可以公开，私密正文不能随入口发布。
- 食材刚刚好 public/recipes/ 使用 kitchen.js、data.js、guides.js 和 extra-guides.js。修改食谱后检查食材匹配、详情和返回路径。
- 连接检查 public/check/ 用于判断网络可达性。连接成功不证明账号能读取笔记。
- 使用 [交接入口](../HANDOVER.md) 中的本地测试。验收覆盖窄屏、桌面、相对路径与无权限访问。
