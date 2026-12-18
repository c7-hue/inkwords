-- Blueprint v2 migration, 2026-11-25
-- Doc: docs/database-design.md
-- Notes:
--   article.cover / article.views / article.label already exist -> NOT re-added.
--   topics use existing article.label (comma separated) -> no join table.
--   legacy articles belong to admin account zhangzhang (users.id=44).

-- ---------- alter existing ----------

alter table users
  add column role tinyint not null default 0 comment '0 user, 1 admin' after password,
  add column password_hash varchar(100) null comment 'bcrypt hash, used by new registrations' after role,
  add column bio varchar(200) null comment 'bio' after email,
  add column status tinyint not null default 1 comment '1 normal, 0 banned';

update users set role=1 where id=44;  -- zhangzhang = admin

alter table article
  add column author_id int not null default 0 comment 'author users.id' after id,
  add column visibility tinyint not null default 1 comment '1 public, 0 private' after state,
  add column audit_status tinyint not null default 1 comment '0 pending, 1 approved, 2 rejected' after visibility,
  add column audit_reason varchar(200) null comment 'reject reason when audit_status=2' after audit_status;

update article set author_id=44;  -- legacy articles -> zhangzhang

alter table article
  add key idx_author (author_id),
  add key idx_visible_audit (visibility, audit_status);

alter table comment
  add column parent_id int null comment 'parent comment id, null = top level' after article_id,
  add key idx_parent (parent_id);

alter table message
  add column to_id int not null default 1 comment 'receiver users.id' after user_id,
  add key idx_conv (user_id, to_id);

alter table praise
  add unique key uk_praise (user_id, article_id);

-- ---------- new tables ----------

create table note_versions (
  id int not null auto_increment,
  article_id int not null comment 'note id',
  version_no int not null comment 'version number, starts at 1',
  title varchar(200) not null,
  content varchar(5000) not null,
  source tinyint not null default 0 comment '0 manual save, 1 AI adopted',
  moment varchar(100) not null,
  primary key (id),
  unique key uk_article_version (article_id, version_no)
) default charset utf8mb4;

create table favorites (
  id int not null auto_increment,
  user_id int not null comment 'users.id',
  article_id int not null,
  moment varchar(100) not null,
  primary key (id),
  unique key uk_fav (user_id, article_id)
) default charset utf8mb4;

create table follows (
  id int not null auto_increment,
  follower_id int not null comment 'the follower, users.id',
  following_id int not null comment 'the followed, users.id',
  moment varchar(100) not null,
  primary key (id),
  unique key uk_follow (follower_id, following_id),
  key idx_following (following_id)
) default charset utf8mb4;

create table collections (
  id int not null auto_increment,
  user_id int not null comment 'creator, users.id',
  name varchar(100) not null,
  introduce varchar(300) null,
  cover varchar(300) null,
  moment varchar(100) not null,
  primary key (id)
) default charset utf8mb4;

create table collection_item (
  collection_id int not null,
  article_id int not null comment 'image note, classify=1',
  sort int not null default 0,
  primary key (collection_id, article_id)
) default charset utf8mb4;

create table account_archives (
  id int not null auto_increment,
  user_id int not null comment 'owner, users.id',
  platform varchar(50) not null default 'xiaohongshu',
  archive_date varchar(20) not null comment 'data date YYYY-MM-DD',
  followers int null,
  likes_favorites int null,
  notes_count int null,
  screenshot varchar(300) null comment 'uploaded screenshot url',
  extra json null comment 'other recognized metrics',
  confirmed tinyint not null default 0 comment '0 AI draft, 1 human confirmed',
  moment varchar(100) not null,
  primary key (id),
  key idx_user_date (user_id, platform, archive_date)
) default charset utf8mb4;
