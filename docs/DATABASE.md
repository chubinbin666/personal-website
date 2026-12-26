# 数据模型与权限

## 真实库与开发版差异（2026-12-23 只读检查）

真实库已有 notes_members 和 notes，均启用 RLS。未读取私人正文，也未实测真实账号策略。以下为仓库 supabase/migrations 文件顺序，按对象核对，不能推断迁移登记记录。

| 文件 | 用途 | 实测 |
|---|---|---|
| 202612210001_private_notes.sql | 成员及笔记 | 基础表已存在，勿重复执行 |
| 202612220001_note_folders.sql | 三级文件夹 | 缺 note_folders 和 notes.folder_id |
| 202612220002_notes_v2.sql | 快照和附件 | 缺 note_versions、note_files |
| 202612230001_folder_moves.sql | 移动目录 | 缺 move_note_folder(uuid,uuid) |

正式发布 V3.1 前先对照迁移记录和对象差异，按[部署流程](DEPLOYMENT.md)在隔离环境演练。附件现设计为数据库文本，详情见[成本](COST.md)。

## 以下为早期设计候选

新加坡测试库已执行首版迁移，见 [实际实现](NOTES.md)。下列分类与标签等为后续候选。正式建表前须确认 Supabase 项目、认证方式、数据地区、业务需求和备份/权限验证方案，使用测试账号与模拟数据。

## 首版实体建议

| 表 | 字段建议 | 职责 |
|---|---|---|
| profiles（可选） | id(uuid, 对应 Auth 用户), display_name, created_at, updated_at | 账号附加资料，避免非必要 PII |
| notes | id(uuid PK), owner_id(uuid, Auth 用户), title(text), body(text), category_id(uuid nullable), created_at(timestamptz), updated_at(timestamptz) | 私人笔记 |
| note_categories | id(uuid PK), owner_id(uuid), name(text), created_at | 用户的分类 |
| tags | id(uuid PK), owner_id(uuid), name(text), created_at | 可复用标签 |
| note_tags | note_id(uuid), tag_id(uuid), PK(note_id,tag_id) | 笔记与标签的关系；必须校验两端同属该用户 |

MVP 可先只实现 notes；分类和标签的精确设计按需求迭代，避免提前建大量空表。使用外键、长度与非空校验、必要索引。时区采用数据库时间戳并在前端按用户当地时区显示。正文可选 Markdown（渲染必须安全清洗）或纯文本。删除采用明确策略，若引入软删除需定义恢复与永久删除权限。

## 访问规则（必须实际测试）

- 每张私人表启用 RLS，禁匿名读写；经认证者仅允许处理 owner_id = auth.uid() 的记录，INSERT/UPDATE 同时校验写入后数据。服务端不信任客户端提供的 owner_id 或角色。
- 关联表必须校验联系的笔记、标签、分类确属当前用户，避免通过异主键关联访问；禁止 owner_id 篡改。索引 owner_id，并依据搜索量评估全文索引。
- Auth 用户表不直接暴露。匿名门户不查询私人数据。管理员能力单独授权、最小权限。
- Postgres 迁移脚本及 RLS 测试需进入 supabase/migrations 与测试目录；密钥留在受控 secret，不提交 Git。
- 文件后续采用非公开存储桶，按 owner_id 路径/策略限制，授权下载时使用短期授权地址。限制文件大小、类型、总量；不在 notes 表塞二进制。

## 数据同步、冲突与可靠性

不同设备使用同一账户，保存后从云端读取。首次不要求 WebSocket 实时刷新；刷新或重入即能看到已提交数据。编辑需考虑并发更新（例如依据 updated_at 进行冲突检测、提示用户），禁止静默覆盖重要修改；实际策略确认后记录。失败不显示保存成功。

## 备份、导出与迁移

- 首版提供 JSON 或 Markdown 导出，并验证完整、可恢复；定义导入重复 ID、分类映射及冲突策略。
- 版本化结构迁移；定期独立备份数据，恢复演练使用隔离项目。备份包含私人内容，不进 Git、不公开。免费额度和闲置暂停、自动备份政策在使用前核实。
- 后续模块按需独立模型（知识库、学习进度、项目、Skill、任务、工具目录），不要一开始创建所有表。

## 最小权限验收

未登录读写拒绝；A 创建后 A 可查改删；B 无法读取/改删 A（含直接 API）；禁止 A 伪造 B 的 owner_id；标签分类不跨用户；退出与会话过期正确处理；两设备验证数据一致；导出备份可恢复。均未验收。
