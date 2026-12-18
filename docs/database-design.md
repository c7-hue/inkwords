# 数据库设计文档

> 项目：墨语 · 基于 Vue3 与大语言模型的图文内容创作与分享平台
> 数据库：MySQL 8.x（utf8mb4），库名 `aicreator`
> 后端：Node.js + Express（`backend/`）＋ FastAPI（`ai-service/`，RAG 向量服务）
> 本文档是开发的地基：改表先改这里，再动代码。
> 表结构的唯一定义在 `backend/model/db.js` 的 `SCHEMA`：后端启动时自动建库、建 15 张表，并给老库补齐缺的字段 / 索引。库里的 `collections`、`collection_item`（合集，本期未做）、`article_embedding`（ai-service 管理）不在这份定义里。

## 0. 设计总原则

1. **表名保留 `article` 不改名**——它是"笔记"实体的物理表。改名会牵连全部现有代码，收益为零。论文与前端界面叙述中称"笔记"。
2. **新功能优先新增表，已有表只加字段**，保证旧数据与旧接口不炸。
3. 主键统一 `id int auto_increment`；时间字段统一 `moment varchar(100)`（沿用现状格式 `YYYY-MM-DD HH:mm:ss`）；字符集 utf8mb4。
4. 密码不再存明文：新增用户走 bcrypt 哈希（`password_hash`），旧 `password` 字段保留兼容，管理员改密后即废弃。

## 1. 表清单总览

| 表名 | 状态 | 用途 |
|---|---|---|
| users | 改造 | 用户（含角色 role、简介） |
| article | 改造 | 笔记（加作者、可见性、审核状态） |
| note_versions | **新增** | 笔记版本历史（AI 采纳/手动保存） |
| subset | 沿用 | 分组（笔记/图库/文件共用，classify 区分） |
| label | 沿用 | 标签库（创作中心选标签、管理员增删）；笔记上的标签实际存 article.label 逗号分隔，见 §2.5 |
| praise | 沿用 | 点赞（已加唯一键防重复） |
| favorites | **新增** | 收藏 |
| follows | **新增** | 关注关系 |
| comment | 改造 | 评论（加 parent_id 支持回复楼层） |
| message | 改造 | 私信（加 to_id 变点对点） |
| collections / collection_item | **新增**（未启用） | 合集；表已建但功能本期未做，两张表是空的，见 features.md |
| file | 沿用 | 本地上传的文件（前台「本地文件」） |
| diary | 沿用 | 随笔（前台「随笔合集」） |
| weather | 沿用 | 天气字典（旧表）；随笔的天气选项现在写在前端 `utils/weather.ts`，这张表没有用到 |
| record | 沿用 | 页面访问记录（前端路由跳转埋点，后台数据总览的访问统计用） |
| account_archives | **新增** | 外部账号数据档案（截图识别+人工确认） |
| article_embedding | 沿用 | RAG 向量（ai-service 管理，不在后端 SCHEMA 里） |

## 2. 现有表 · 改造明细

### 2.1 users（用户）

现有字段：`id, name, password, nickname, avatar, email, moment`

```sql
alter table users
  add column role tinyint not null default 0 comment '0普通用户 1管理员' after password,
  add column password_hash varchar(100) null comment 'bcrypt哈希，注册的新用户用这个' after role,
  add column bio varchar(200) null comment '个人简介' after email,
  add column status tinyint not null default 1 comment '1正常 0封禁';
```

| 字段 | 类型 | 说明 |
|---|---|---|
| id | int PK | 用户 id |
| name | varchar | 登录名（唯一） |
| password | varchar | 旧明文密码（仅存量管理员，废弃中） |
| role | tinyint | 0 普通用户 / 1 管理员；接口权限以此放行 |
| password_hash | varchar(100) | bcrypt 哈希 |
| nickname | varchar | 昵称（信息流展示用） |
| avatar | varchar | 头像 URL |
| email | varchar | 邮箱 |
| bio | varchar(200) | 个人简介 |
| status | tinyint | 1 正常 / 0 封禁（封禁后禁止登录与互动） |
| moment | varchar | 注册时间 |

### 2.2 article（笔记）

现有字段：`id, title, subset_id, classify(0笔记/1图库图片), label, introduce, content, cover, views, state, moment`（cover/views/label 是**已有字段**，不重复加）

早期手工迁移留档（2026-11-25，`backend/sql/migrate_v2_20261125.sql`）；现在这三个字段都在 `SCHEMA` 里，老库缺了会由启动自检补齐，不用手工执行：

```sql
alter table article
  add column author_id int not null default 0 comment '作者users.id' after id,
  add column visibility tinyint not null default 1 comment '1公开(社区) 0仅自己可见' after state,
  add column audit_status tinyint not null default 1 comment '0待审 1通过 2驳回' after visibility;
```

| 字段 | 类型 | 说明 |
|---|---|---|
| author_id | int | 作者 users.id |
| visibility | tinyint | 发布开关："发布到社区 / 仅自己可见" |
| audit_status | tinyint | 普通用户新发默认 0 待审；管理员发布直接 1 |
| audit_reason | varchar(200) | 驳回理由（驳回时必填，作者在「我的笔记」可见） |
| label | varchar(200) | **话题标签就存这里**（逗号分隔字符串），不建关联表；创作中心的笔记列表按标签筛选用 `find_in_set`，社区信息流的搜索只按标题和摘要匹配 |
| cover / views | — | 沿用：封面图、浏览数 |
| classify | tinyint | 沿用：0 笔记 / 1 图库图片 |
| state | tinyint | 沿用：上下架 |

**信息流取数口径**：`visibility=1 and audit_status=1 and state=1` 才进社区信息流。

### 2.3 comment（评论）

```sql
alter table comment
  add column parent_id int null comment '父评论id，null=顶层评论' after article_id,
  add key idx_parent (parent_id);
```

回复楼 = `parent_id` 指向顶层评论；不支持嵌套两层以上（前端按"评论+回复列表"渲染）。

### 2.4 message（私信）

现有是"给我留言"单通道（`user_id, user_name, content, isread`）。改造为点对点：

```sql
alter table message
  add column to_id int not null default 1 comment '接收方users.id' after user_id,
  add key idx_conv (user_id, to_id);
```

`user_id`=发送方，`to_id`=接收方；会话 = 双向两条记录按时间归并。

### 2.5 话题标签（不建关联表）

原方案是 label 表 + article_label 多对多。核对实际库后发现 **article.label varchar(200) 已存在**（旧系统就存逗号分隔标签），遂沿用：话题标签直接写在 `article.label`（如 `AI写作,效率工具,学生党`）。规模到十万级再考虑抽表，毕设体量没必要。

`label` 表没有废弃，它是**标签库**：创作中心写笔记时从标签库里选（`/getLabel`），管理员可以增删标签（`/addLabel`、`/deleteLabel`）；选中的标签落到笔记的 `article.label`。创作中心的图文笔记列表可以按标签库里的标签筛选（`find_in_set`）；社区信息流目前不按标签筛选。

## 3. 新增表

### 3.1 note_versions（版本历史）

```sql
create table note_versions (
  id int not null auto_increment,
  article_id int not null comment '所属笔记',
  version_no int not null comment '第几版，从1起',
  title varchar(200) not null,
  content mediumtext not null,
  source tinyint not null default 0 comment '0手动保存 1AI采纳生成',
  moment varchar(100) not null,
  primary key (id),
  unique key uk_article_version (article_id, version_no)
) default charset utf8mb4;
```

每次"分段采纳完成"或"手动保存"插入一条；回滚 = 取历史版本内容覆盖回 article。

### 3.2 follows（关注关系）

```sql
create table follows (
  id int not null auto_increment,
  follower_id int not null comment '关注方',
  following_id int not null comment '被关注方',
  moment varchar(100) not null,
  primary key (id),
  unique key uk_follow (follower_id, following_id),
  key idx_following (following_id)
) default charset utf8mb4;
```

唯一键防重复关注；不能自己关注自己（接口层校验）。

### 3.3 favorites（收藏）

```sql
create table favorites (
  id int not null auto_increment,
  user_id int not null,
  article_id int not null,
  moment varchar(100) not null,
  primary key (id),
  unique key uk_fav (user_id, article_id)
) default charset utf8mb4;
```

### 3.4 collections（合集）

```sql
create table collections (
  id int not null auto_increment,
  user_id int not null comment '创建者',
  name varchar(100) not null comment '合集名',
  introduce varchar(300) null,
  cover varchar(300) null,
  moment varchar(100) not null,
  primary key (id)
) default charset utf8mb4;

create table collection_item (
  collection_id int not null,
  article_id int not null comment '图库图片(classify=1)',
  sort int not null default 0 comment '排序',
  primary key (collection_id, article_id)
) default charset utf8mb4;
```

合集 = 图片的组织单元（对应原"日记"的对外角色，语义独立成表，不再挪用 diary）。

> **本期未做**：两张表已建但没有接口和页面，库里是空的（见 features.md「设计有、最终没做的」）。

### 3.5 account_archives（账号数据档案）

```sql
create table account_archives (
  id int not null auto_increment,
  user_id int not null comment '所属用户',
  platform varchar(50) not null default 'xiaohongshu' comment '外部平台名',
  archive_date varchar(20) not null comment '数据日期 YYYY-MM-DD',
  followers int null comment '粉丝数',
  likes_favorites int null comment '获赞与收藏',
  notes_count int null comment '笔记数',
  screenshot varchar(300) null comment '截图文件URL（Multer上传）',
  extra json null comment '识别出的其他指标',
  confirmed tinyint not null default 0 comment '0AI预填 1人工确认',
  moment varchar(100) not null,
  primary key (id),
  key idx_user_date (user_id, platform, archive_date)
) default charset utf8mb4;
```

流程：上传截图 → 视觉大模型识别 → 识别结果只回填到表单（**不入库**）→ 用户保存：`confirmed=0` 是草稿，确认后变 `confirmed=1`（也可以保存时直接确认）。趋势图只取 `confirmed=1` 的记录按日期连线。**不自动抓取外部平台，数据均为用户主动提供。**

## 4. 沿用表（不动）

| 表 | 字段要点 | 说明 |
|---|---|---|
| praise | article_id, user_id | 点赞已实现，加唯一键防重复：`unique key uk_praise (user_id, article_id)` |
| subset | subset_name, classify | 分组沿用 |
| file | subset_id, user_id | 本地文件沿用（按上传者归属） |
| diary | title, content, user_id | 随笔沿用（前台「随笔合集」，按作者归属） |
| article_embedding | article_id, chunk_index, content, embedding(JSON) | RAG 分块向量，ai-service 全权管理；笔记保存后回调重建 |

## 5. 信息流排序口径（推荐流）

实际实现（`backend/model/db_model.js` 的 `feedPage`）：

```sql
-- 热度分 = 点赞×3 + 收藏×4 + 评论×2，同分按新笔记优先
order by ((select count(*) from praise p where p.article_id=a.id)*3
        + (select count(*) from favorites f where f.article_id=a.id)*4
        + (select count(*) from comment c where c.article_id=a.id)*2) desc, a.id desc
```

- 设计稿里写过"7 天内满分、之后线性衰减"的时间衰减，**实现时没有做**：现在没有按时间衰减，新笔记靠同分时 `id desc` 排在前面。
- 关注流 = `follows.follower_id=我` 的作者集合内 `id desc`；搜索时忽略 tab，在全站公开笔记里按标题和摘要匹配。
- 进信息流的条件：`classify=0 and state=1 and visibility=1 and audit_status=1`。
- 不引入协同过滤，理由见开题报告 2.4。

## 6. 迁移记录（已于 2026-11-25 执行完毕）

1. 备份：`backend/backup/xxblog_backup_20261125.sql`（947KB，迁移前状态）
2. 迁移脚本：`backend/sql/migrate_v2_20261125.sql`，已全部执行成功
3. 实际管理员账号：**张张 users.id=44**（role=1）；老文章 author_id 已回填 44
4. 验证通过：6 张新表（note_versions/favorites/follows/collections/collection_item/account_archives）就位，users.role/status、article 三新字段、comment.parent_id、message.to_id、praise 唯一键全部生效
5. 与原设计的差异：不加 cover/view_count（article 已有 cover/views）、话题沿用 article.label 不建 article_label 表、praise 旧数据为空故唯一键直接加

> 以上是 2026-11-25 当时的记录，下面几条已经过时，以 2026-11-29 的现状为准：
>
> - **重建数据库不再需要备份 SQL 和迁移脚本**：后端启动时按 `SCHEMA` 自动建库建表并自检，直接 `node blog.js` 即可。
> - 开发库在 2026-11-29 清空重建过，上面的老文章、`users.id=44` 的管理员账号都不在了；现在库里的管理员是 `users.id=1` 的 demo，其余是联调账号（见 README「账号说明」）。
> - 备份 SQL 已移出项目目录，`backend/backup/` 不再存在。
