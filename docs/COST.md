# 容量与费用 · 2026-12-23 快照

## 代码

以 fa91cb2 为基线。GitHub 私有仓库 API 的 size 为 1969 KiB，约 1.92 MiB。该数值可能延迟。完整本地克隆中，开发分支 45 次提交，main 28 次，所有本地引用共 49 次去重提交。全部可达 Git 对象占 2,771,801 字节，包含当前内容和历史。打包方式影响结果。不能把这些数字相加。

当前快照 90 个受控文件，未压缩 5,608,280 字节。相同内容文件组为 0。三个 vendor 脚本合计 4,793,444 字节，约占 85.5%。Mermaid 最大，其次 ExcelJS、KaTeX。已核对页面引用及[来源](../public/notes/vendor/README.md)。原指南导入件与服务器版本用途不同，保留。未发现可确认安全删除的冗余大文件。未删除分支或重写历史。

运行 python3 tests/repo_audit.py 查看当前提交，末尾可加 fa91cb2 复查基线。先检查是否浅克隆，--all 统计随本地引用变化。测试产物放被忽略的目录，提交前检查 git diff --cached --stat。不要提交附件、数据库备份或网站副本。组件升级核对体积与许可证。压缩合并简化主线，不能保证立即释放旧对象。

## 数据与流量

[Supabase 免费额度](https://supabase.com/docs/guides/platform/billing-on-supabase)作为参考，实际按组织用量页核实。数据库和对象存储独立计量。

| 项目 | 实测 | 免费参考 |
|---|---|---|
| PostgreSQL 当前数据库 | 11,589,299 字节，含系统开销 | 每项目 500 MB，按十进制约 2.32% |
| notes 与 notes_members 含索引 | 48 KiB 与 24 KiB，已计入数据库 | 共用数据库额度 |
| Storage 对象 | 0 个，0 字节 | 1 GB |
| [出站流量](https://supabase.com/docs/guides/storage/serving/bandwidth) | 未读取组织账单 | 缓存与非缓存各 5 GB |

只读复核可用 pg_database_size(current_database())、pg_total_relation_size 和 storage.objects 的 count(*)、metadata 中 size 汇总。不要导出记录正文。SQL 快照与账单指标口径可能不同。

开发版每个附件限制 2 MiB，Base64 使编码长度约增加三分之一，写入 PostgreSQL 的 note_files。历史最多保留每篇 30 个旧版本。上传大量图片前评估私有对象存储和恢复方案。当前 Storage 为空不代表新版附件可直接使用其额度。

GitHub 托管、[Pages 构建](https://developers.cloudflare.com/pages/platform/limits/)、[Workers 请求](https://developers.cloudflare.com/workers/platform/limits/)按各自后台核实。本轮未读取构建次数、请求量、账单或套餐。发布前及大量导入前复查。任一资源达 70% 先分析增量，85% 评估压缩与迁移，95% 建议暂停大批量导入。此为人工建议，无自动限流、提醒或扣费操作。任何付费升级先列费用和替代方案并取得确认。
