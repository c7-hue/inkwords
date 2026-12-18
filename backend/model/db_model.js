const db = require('./db')

// 原样透传查询（controller 里有临时 SQL 需求时用）
exports.query2Raw = (sql, values) => db.query2(sql, values)

const toPositiveInt = (value, fallback = 0) => {
  const number = Number.parseInt(value, 10)
  return Number.isSafeInteger(number) && number >= 0 ? number : fallback
}

const toIdList = (value) => String(value ?? '')
  .split(',')
  .map((item) => Number.parseInt(item, 10))
  .filter((item) => Number.isSafeInteger(item) && item >= 0)

const inClause = (ids) => ids.map(() => '?').join(',')

// 查询数据库是否有注册用户
exports.isRegister = async(data)=>{
  let _sql = 'select count(*) as count from users'
  return db.query2(_sql)
}

// 用户注册（bcrypt 哈希入库；是否管理员由 controller 决定）
exports.insertUserV2=(value)=>{
  let _sql = 'insert into users (name, password, password_hash, nickname, bio, role, moment) values (?, ?, ?, ?, ?, ?, ?)'
  return db.query2(_sql, [value.name, '', value.password_hash, value.nickname, value.bio || '', value.role || 0, value.moment])
}

// 按登录名查用户（登录、注册查重）
exports.login=(name)=>{
  let _sql = 'select * from users where name=?'
  return db.query2(_sql, [name])
}

// 获取用户信息（按 users.id）
exports.getUserInfo=(uid)=>{
  let _sql = 'select id, name, nickname, avatar, banner, email, bio, role, status, moment from users where id=?'
  return db.query2(_sql, [uid])
}

// 更新用户资料（头像/昵称/邮箱）
exports.updateUserInfo=(value)=>{
  let _sql = 'update users set ? where id=?'
  return db.query2(_sql, [value.data, value.id])
}

// 按 id 取含密码字段的行（修改密码前校验原密码）
exports.userSecretById=(id)=>{
  let _sql = 'select id, name, password, password_hash from users where id=?'
  return db.query2(_sql, [id])
}

// 修改密码（写新哈希，同时清掉旧明文）
exports.updateUserPassword=(id, hash)=>{
  let _sql = "update users set password_hash=?, password='' where id=?"
  return db.query2(_sql, [hash, id])
}

// ==================== 旧内容层：笔记/图库/随笔/文件/分组/评论 ====================
// 统一按归属隔离：普通用户只能看到、操作自己的数据；管理员可管理全站

// 取笔记归属（越权校验用）
exports.articleOwner = (id) => {
  return db.query2('select id, author_id, title, classify, state, visibility, audit_status from article where id=?', [id])
}

// 取单条评论（带所属笔记作者，越权校验用）
exports.commentById = (id) => {
  return db.query2(`select c.*, a.author_id as article_author_id
    from comment c left join article a on a.id = c.article_id where c.id=?`, [id])
}

// 评论可见范围：管理员看全站；普通用户只看自己笔记下的评论
const commentScope = (uid, isAdmin) => (
  isAdmin
    ? { sql: '1=1', values: [] }
    : { sql: 'article_id in (select id from article where author_id=?)', values: [uid] }
)

// 获取评论（带所属笔记标题）
exports.getCommentPage = (pageSize, nowPage, uid, isAdmin) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 100)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const scope = commentScope(uid, isAdmin)
  const _sql = `select c.*, a.title as article_title, a.author_id as article_author_id, u.avatar as avatar
    from comment c left join article a on a.id = c.article_id
    left join users u on u.id = c.user_id
    where ${scope.sql} order by c.id desc limit ?, ?`
  return db.query2(_sql, [...scope.values, (nowPage - 1) * pageSize, pageSize])
}

// 评论总数（与 getCommentPage 同范围）
exports.commentCountScoped = (uid, isAdmin) => {
  const scope = commentScope(uid, isAdmin)
  return db.query2(`select count(*) as count from comment where ${scope.sql}`, scope.values)
}

// 单篇笔记/单个用户的评论数（articleId=-1 且 userId=-1 时统计全站）
exports.commentCount = (articleId, userId) => {
  if (articleId == -1 && userId == -1) {
    return db.query2('select count(*) as count from comment')
  }
  if (userId == -1) {
    return db.query2('select count(*) as count from comment where article_id=?', [articleId])
  }
  return db.query2('select count(*) as count from comment where user_id=?', [userId])
}

// 评论标为已读
exports.commentIsread = (id) => {
  return db.query2('update comment set isread=1 where id=?', [id])
}

// 删除评论（连同它楼下的回复，避免回复变成无人可见却仍计数的孤儿）
exports.deleteComment = async (id) => {
  await db.query2('delete from comment where parent_id=?', [id])
  return db.query2('delete from comment where id=?', [id])
}

// 笔记/图库列表的公共筛选（始终限定为当前用户自己的内容；各条件可叠加）
const articleWhere = ({ state, subsetId, searchTerm, labelId, classify, uid, publicOnly }) => {
  const where = ['classify=?', 'author_id=?']
  const values = [classify, uid]
  if (searchTerm) {
    where.push('concat(title,introduce) like ?')
    values.push(`%${searchTerm}%`)
  }
  // -1 / 空 表示不限标签（前端「全部」传 -1，不能当成真值去筛）
  if (Number(labelId) > 0) {
    where.push('find_in_set((select label_name from label where id=?), label)')
    values.push(labelId)
  }
  if (typeof subsetId == 'string') {
    // “未分类”：不在任何一个已有分组里（分组 id 列表由前端传入）
    const ids = toIdList(subsetId)
    if (ids.length) {
      where.push(`(subset_id is null or subset_id not in(${inClause(ids)}))`)
      values.push(...ids)
    }
  } else if (Number(subsetId) > -1) {
    where.push('subset_id=?')
    values.push(subsetId)
  }
  // 他人视角（个人主页合集条）：只数完全公开的笔记，私密/待审核不透出
  if (publicOnly) {
    where.push('state=1', 'visibility=1', 'audit_status=1')
  } else if (Number(state) > -1) {
    where.push('state=?')
    values.push(state)
  }
  return { sql: where.join(' and '), values }
}

// 获取笔记/图库
exports.getArticlePage = (pageSize, nowPage, filters) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 100)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const where = articleWhere(filters)
  return db.query2(`select * from article where ${where.sql} order by id desc limit ?, ?`,
    [...where.values, (nowPage - 1) * pageSize, pageSize])
}

// 笔记/图库总数
exports.articleCount = (filters) => {
  const where = articleWhere(filters)
  return db.query2(`select count(*) as count from article where ${where.sql}`, where.values)
}

// 修改笔记发布状态（0 未发布 / 1 已发布）
exports.changeArticleState = (id, state) => {
  return db.query2('update article set state=? where id=?', [state, id])
}

// 删除笔记（连带清理该笔记的点赞、收藏、评论、版本历史）
exports.deleteArticle = async (id) => {
  if (id === undefined || id === null || isNaN(id)) {
    throw new Error('Invalid article id')
  }
  await db.query2('delete from praise where article_id=?', [id])
  await db.query2('delete from favorites where article_id=?', [id])
  await db.query2('delete from comment where article_id=?', [id])
  await db.query2('delete from note_versions where article_id=?', [id])
  await db.query2('delete from notice where article_id=?', [id])
  return db.query2('delete from article where id=?', [id])
}

// 新建点赞
exports.addPraise = (value) => {
  return db.query2('insert into praise set ?', value)
}

// 点赞数（userId=-1 统计笔记总点赞数，否则统计某人对某笔记的点赞）
exports.praiseCount = (articleId, userId) => {
  if (userId == -1) {
    return db.query2('select count(*) as count from praise where article_id=?', [articleId])
  }
  return db.query2('select count(*) as count from praise where article_id=? and user_id=?', [articleId, userId])
}

// 某用户全部笔记获得的点赞总数
exports.praiseTotalByUser = (uid) => {
  return db.query2('select count(*) as count from praise where article_id in (select id from article where author_id=?)', [uid])
}

// ==================== 分组（笔记/图库/文件共用，classify 区分，按用户隔离） ====================

// 新建分组
exports.addSubset = (value) => {
  return db.query2('insert into subset set ?', value)
}

// 某用户某类分组
exports.getSubset = (classify, uid) => {
  return db.query2('select * from subset where classify=? and user_id=? order by id asc', [classify, uid])
}

// 取单条分组（越权校验用）
exports.subsetById = (id) => {
  return db.query2('select * from subset where id=?', [id])
}

// 修改分组名称
exports.updateSubset = (subsetId, subsetName) => {
  return db.query2('update subset set subset_name=? where id=?', [subsetName, subsetId])
}

// 删除分组：组内内容回到未分类
exports.deleteSubset = async (subsetId, classify) => {
  if (Number(classify) === 2) {
    await db.query2('update file set subset_id=0 where subset_id=?', [subsetId])
  } else {
    await db.query2('update article set subset_id=0 where subset_id=?', [subsetId])
  }
  return db.query2('delete from subset where id=?', [subsetId])
}

// ==================== 标签（全站共用，仅管理员可增删） ====================

// 获取标签
exports.Label = () => {
  return db.query2('select * from label order by id desc')
}

// 新建标签
exports.addLabel = (value) => {
  return db.query2('insert into label set ?', value)
}

// 删除标签
exports.deleteLabel = (labelId) => {
  return db.query2('delete from label where id=?', [labelId])
}

// ==================== 本地文件（按用户隔离） ====================

// 归属条件：uid 为 null 表示管理员，不限归属
const ownerClause = (uid) => (
  uid === null || uid === undefined ? { sql: '1=1', values: [] } : { sql: 'user_id=?', values: [uid] }
)

// 文件列表的公共筛选
const fileWhere = (subsetId, uid) => {
  const owner = ownerClause(uid)
  const where = [owner.sql]
  const values = [...owner.values]
  if (typeof subsetId == 'string') {
    const ids = toIdList(subsetId)
    if (ids.length) {
      where.push(`(subset_id is null or subset_id not in(${inClause(ids)}))`)
      values.push(...ids)
    }
  } else if (Number(subsetId) > -1) {
    where.push('subset_id=?')
    values.push(subsetId)
  }
  return { sql: where.join(' and '), values }
}

// 获取文件
exports.getFilePage = (pageSize, nowPage, subsetId, uid) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 100)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const where = fileWhere(subsetId, uid)
  return db.query2(`select * from file where ${where.sql} order by id desc limit ?, ?`,
    [...where.values, (nowPage - 1) * pageSize, pageSize])
}

// 文件总数
exports.fileCount = (subsetId, uid) => {
  const where = fileWhere(subsetId, uid)
  return db.query2(`select count(*) as count from file where ${where.sql}`, where.values)
}

// 按 id 取文件（删除前校验归属、拿物理文件名用）
exports.fileByIds = (ids) => {
  const list = toIdList(ids)
  if (!list.length) return Promise.resolve([])
  return db.query2(`select * from file where id in (${inClause(list)})`, list)
}

// 移动文件到分组
exports.removeFile = (id, subsetId, uid) => {
  const ids = toIdList(id)
  if (!ids.length) return Promise.reject(new Error('Invalid file ids'))
  const owner = ownerClause(uid)
  return db.query2(`update file set subset_id=? where id in (${inClause(ids)}) and ${owner.sql}`,
    [subsetId, ...ids, ...owner.values])
}

// 重命名文件显示名（物理文件名不动，只改 file 表的 file_name）
exports.renameFile = (id, name, uid) => {
  const ids = toIdList(id)
  if (!ids.length) return Promise.reject(new Error('Invalid file ids'))
  const owner = ownerClause(uid)
  return db.query2(`update file set file_name=? where id in (${inClause(ids)}) and ${owner.sql}`,
    [name, ...ids, ...owner.values])
}

// 用户历史标签原始行（2026-12-15 张总验收：编辑器标签弹窗推荐「我用过的标签」）
// 只取该作者所有笔记的 label 列（逗号/顿号分隔字符串），拆分去重排序在 controller 做；
// id 自增≈时间序，id desc 即最新笔记在前
exports.myArticleLabels = (uid) => {
  return db.query2('select label from article where author_id=? and label is not null and label<>"" order by id desc', [uid])
}

// 删除文件记录
exports.deleteFile = (id, uid) => {
  const ids = toIdList(id)
  if (!ids.length) return Promise.reject(new Error('Invalid file ids'))
  const owner = ownerClause(uid)
  return db.query2(`delete from file where id in (${inClause(ids)}) and ${owner.sql}`, [...ids, ...owner.values])
}

// 某用户上传文件占用的空间（字节）
exports.fileSizeByUser = (uid) => {
  return db.query2('select ifnull(sum(size),0) as size from file where user_id=?', [uid])
}

// 物理文件是否仍被笔记封面/正文、随笔图片、档案截图引用（删除文件记录前判断能否删盘上文件）
// 封面历史数据里有存完整地址的（http://.../files/xxx.jpg），所以封面也按包含文件名匹配
exports.fileRefCount = (name) => {
  const like = `%${name}%`
  return db.query2(`select
    (select count(*) from article where cover like ? or content like ?) +
    (select count(*) from diary where picture like ?) +
    (select count(*) from account_archives where screenshot like ?) +
    (select count(*) from file where url=?) as count`, [like, like, like, like, name])
}

// ==================== 随笔（按用户隔离） ====================

const diaryWhere = (searchTerm, uid) => {
  const where = ['user_id=?']
  const values = [uid]
  if (searchTerm) {
    where.push('concat(title,content) like ?')
    values.push(`%${searchTerm}%`)
  }
  return { sql: where.join(' and '), values }
}

// 获取随笔
exports.getDiaryPage = (pageSize, nowPage, searchTerm, uid) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 100)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const where = diaryWhere(searchTerm, uid)
  return db.query2(`select * from diary where ${where.sql} order by id desc limit ?, ?`,
    [...where.values, (nowPage - 1) * pageSize, pageSize])
}

// 随笔总数
exports.diaryCount = (searchTerm, uid) => {
  const where = diaryWhere(searchTerm, uid)
  return db.query2(`select count(*) as count from diary where ${where.sql}`, where.values)
}

// 取单条随笔（越权校验用）
exports.diaryById = (id) => {
  return db.query2('select * from diary where id=?', [id])
}

// 删除随笔（uid 为 null 表示管理员，不限归属；controller 已校验权限）
exports.deleteDiary = (id, uid) => {
  const owner = ownerClause(uid)
  return db.query2(`delete from diary where id=? and ${owner.sql}`, [id, ...owner.values])
}

// ==================== 内容写入 ====================

// 新建笔记/图库
exports.createArticle = (value) => {
  return db.query2('insert into article set ?', value)
}

// 获取笔记/图库详情
exports.gainArticle = (id) => {
  return db.query2('select * from article where id=?', [id])
}

// 修改笔记/图库（controller 已做字段白名单）
exports.updateArticle = (id, value) => {
  return db.query2('update article set ? where id=?', [value, id])
}

// 新建随笔
exports.createDiary = (value) => {
  return db.query2('insert into diary set ?', value)
}

// 新建文件记录
exports.upload = (value) => {
  return db.query2('insert into file set ?', value)
}

// ==================== 社区互动：点赞/收藏/关注/评论 ====================

// 点赞是否存在
exports.praiseExists = (uid, articleId) => {
  let _sql = 'select id from praise where user_id=? and article_id=?'
  return db.query2(_sql, [String(uid), articleId])
}

// 批量查询：一次拿回某用户对一批笔记的点赞/收藏标记（信息流 N+1 优化用，2026-12-16）
exports.praiseBatchExists = (uid, articleIds) => {
  if (!articleIds.length) return Promise.resolve([])
  return db.query2('select article_id from praise where user_id=? and article_id in (?)', [String(uid), articleIds])
}

// 取消点赞
exports.deletePraise = (uid, articleId) => {
  let _sql = 'delete from praise where user_id=? and article_id=?'
  return db.query2(_sql, [String(uid), articleId])
}

// 收藏是否存在
exports.favExists = (uid, articleId) => {
  let _sql = 'select id from favorites where user_id=? and article_id=?'
  return db.query2(_sql, [uid, articleId])
}

exports.favBatchExists = (uid, articleIds) => {
  if (!articleIds.length) return Promise.resolve([])
  return db.query2('select article_id from favorites where user_id=? and article_id in (?)', [String(uid), articleIds])
}

// 添加收藏
exports.addFav = (uid, articleId, moment) => {
  let _sql = 'insert into favorites (user_id, article_id, moment) values (?, ?, ?)'
  return db.query2(_sql, [uid, articleId, moment])
}

// 取消收藏
exports.deleteFav = (uid, articleId) => {
  let _sql = 'delete from favorites where user_id=? and article_id=?'
  return db.query2(_sql, [uid, articleId])
}

// 我的收藏列表（带笔记信息）
exports.favListByUser = (uid, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql = `select f.article_id, f.moment as fav_moment, a.title, a.introduce, a.cover, a.author_id, u.nickname
    from favorites f
    left join article a on a.id = f.article_id
    left join users u on u.id = a.author_id
    where f.user_id=? order by f.id desc limit ?, ?`
  return db.query2(_sql, [uid, (nowPage - 1) * pageSize, pageSize])
}

exports.favCountByUser = (uid) => {
  let _sql = 'select count(*) as count from favorites where user_id=?'
  return db.query2(_sql, [uid])
}

// 关注是否存在
exports.followExists = (followerId, followingId) => {
  let _sql = 'select id from follows where follower_id=? and following_id=?'
  return db.query2(_sql, [followerId, followingId])
}

// 添加关注
exports.addFollow = (followerId, followingId, moment) => {
  let _sql = 'insert into follows (follower_id, following_id, moment) values (?, ?, ?)'
  return db.query2(_sql, [followerId, followingId, moment])
}

// 取消关注
exports.deleteFollow = (followerId, followingId) => {
  let _sql = 'delete from follows where follower_id=? and following_id=?'
  return db.query2(_sql, [followerId, followingId])
}

// 关注/粉丝列表（type: following=我关注的 / follower=关注我的）
exports.followList = (uid, type, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 50), 100);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql;
  if(type === 'follower'){
    _sql = `select u.id, u.name, u.nickname, u.avatar, u.bio, f.moment
      from follows f left join users u on u.id = f.follower_id
      where f.following_id=? order by f.id desc limit ?, ?`
  }else{
    _sql = `select u.id, u.name, u.nickname, u.avatar, u.bio, f.moment
      from follows f left join users u on u.id = f.following_id
      where f.follower_id=? order by f.id desc limit ?, ?`
  }
  return db.query2(_sql, [uid, (nowPage - 1) * pageSize, pageSize])
}

// 关注数统计
exports.followStats = (uid) => {
  let _sql = `select
    (select count(*) from follows where follower_id=?) as following_count,
    (select count(*) from follows where following_id=?) as follower_count`
  return db.query2(_sql, [uid, uid])
}

// 我是否关注了某人
exports.isFollowing = (followerId, followingId) => {
  return exports.followExists(followerId, followingId)
}

// 带楼层的评论列表（先查顶层再查回复，controller 组装）
// join users 取头像：comment 表只存 user_id/user_name，头像以 users 表现值为准
exports.commentListByArticle = (articleId) => {
  let _sql = 'select c.*, u.avatar as avatar from comment c left join users u on u.id = c.user_id where c.article_id=? order by c.id asc'
  return db.query2(_sql, [articleId])
}

// 插入评论（带 parent_id）
exports.insertCommentV2 = (value) => {
  let _sql = `insert into comment(user_id, user_type, user_name, article_id, parent_id, moment, content, complaint, isread)
    values (?, ?, ?, ?, ?, ?, ?, 0, 0)`
  return db.query2(_sql, [value.user_id, value.user_type, value.user_name, value.article_id, value.parent_id, value.moment, value.content])
}

// ==================== 信息流与笔记公开展示 ====================

// 社区信息流（tab: recommend 热度推荐 / follow 关注流）
exports.feedPage = (tab, uid, pageSize, nowPage, searchTerm, label) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  const offset = (nowPage - 1) * pageSize;
  // 2026-12-16 性能优化：互动计数从「逐行相关子查询」改为「派生表一次聚合」，
  // 万级数据下推荐流从不可用（>10min）回到毫秒级；小数据量下两者等价
  const baseSelect = `select a.id, a.title, a.introduce, a.cover, a.label, a.views, a.moment, a.author_id,
    u.nickname, u.avatar,
    coalesce(pc.c, 0) as praise_count, coalesce(fc.c, 0) as fav_count, coalesce(cc.c, 0) as comment_count
    from article a left join users u on u.id = a.author_id
    left join (select article_id, count(*) c from praise group by article_id) pc on pc.article_id = a.id
    left join (select article_id, count(*) c from favorites group by article_id) fc on fc.article_id = a.id
    left join (select article_id, count(*) c from comment group by article_id) cc on cc.article_id = a.id`;
  const baseWhere = `where a.classify=0 and a.state=1 and a.visibility=1 and a.audit_status=1`;
  // 话题筛选：label 存逗号分隔字符串，find_in_set 精确匹配单个话题词
  const labelClause = label ? ` and find_in_set(?, a.label)` : ''
  const labelValues = label ? [String(label).slice(0, 32)] : []
  let _sql; let values;
  if(searchTerm){
    _sql = `${baseSelect} ${baseWhere}${labelClause} and concat(a.title, a.introduce) like ? order by a.id desc limit ?, ?`
    values = [...labelValues, `%${searchTerm}%`, offset, pageSize]
  }else if(tab === 'follow'){
    _sql = `${baseSelect} ${baseWhere}${labelClause} and a.author_id in (select following_id from follows where follower_id=?) order by a.id desc limit ?, ?`
    values = [...labelValues, uid, offset, pageSize]
  }else{
    // 推荐流：热度分 = 点赞x3 + 收藏x4 + 评论x2，热度相同按新笔记优先（冷启动自然按 id desc）
    _sql = `${baseSelect} ${baseWhere}${labelClause} order by (coalesce(pc.c, 0)*3
      + coalesce(fc.c, 0)*4
      + coalesce(cc.c, 0)*2) desc, a.id desc limit ?, ?`
    values = [...labelValues, offset, pageSize]
  }
  return db.query2(_sql, values)
}

exports.feedCount = (tab, uid, searchTerm, label) => {
  let _sql; let values;
  const baseWhere = `where classify=0 and state=1 and visibility=1 and audit_status=1`;
  const labelClause = label ? ` and find_in_set(?, label)` : ''
  const labelValues = label ? [String(label).slice(0, 32)] : []
  if(searchTerm){
    _sql = `select count(*) as count from article ${baseWhere}${labelClause} and concat(title, introduce) like ?`
    values = [...labelValues, `%${searchTerm}%`]
  }else if(tab === 'follow'){
    _sql = `select count(*) as count from article ${baseWhere}${labelClause} and author_id in (select following_id from follows where follower_id=?)`
    values = [...labelValues, uid]
  }else{
    _sql = `select count(*) as count from article ${baseWhere}${labelClause}`
    values = [...labelValues]
  }
  return db.query2(_sql, values)
}

// 笔记公开详情（带作者信息）
exports.noteDetail = (id) => {
  let _sql = `select a.*, u.nickname, u.avatar, u.bio as author_bio from article a
    left join users u on u.id = a.author_id where a.id=?`
  return db.query2(_sql, [id])
}

// ==================== 官网（未登录可见，只读公开数据） ====================

// 官网「关于我们」数据条：公开笔记数 / 创作者数 / 近7日日均访问（真实库内统计，不许写死）
exports.siteStats = () => {
  const _sql = `select
    (select count(*) from article where classify=0 and state=1 and visibility=1 and audit_status=1) as note_count,
    (select count(*) from users where status=1) as creator_count,
    (select round(count(*)/7) from record where moment >= date_sub(curdate(), interval 7 day)) as visit_daily`
  return db.query2(_sql, [])
}

// 官网「社区精选/首页」笔记卡：热度前 N 的公开笔记（热度公式与推荐流一致：赞x3+收藏x4+评论x2）
exports.siteFeatured = (limit) => {
  limit = Math.min(toPositiveInt(limit, 5), 12);
  const _sql = `select a.id, a.title, a.introduce, a.cover, a.views, a.moment,
    u.nickname, u.avatar,
    (select count(*) from praise p where p.article_id=a.id) as praise_count,
    (select count(*) from favorites f where f.article_id=a.id) as fav_count,
    (select count(*) from comment c where c.article_id=a.id) as comment_count
    from article a left join users u on u.id = a.author_id
    where a.classify=0 and a.state=1 and a.visibility=1 and a.audit_status=1
    order by ((select count(*) from praise p where p.article_id=a.id)*3
      + (select count(*) from favorites f where f.article_id=a.id)*4
      + (select count(*) from comment c where c.article_id=a.id)*2) desc, a.id desc limit ?`
  return db.query2(_sql, [limit])
}

// 某作者的公开笔记
exports.notesByAuthor = (authorId, includeAll, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql;
  if(includeAll){
    // 本人视角：subset_id 供个人主页按合集筛选（漏了它合集筛选会全空）
    _sql = `select id, title, introduce, cover, label, views, state, visibility, audit_status, audit_reason, moment, subset_id
      from article where author_id=? and classify=0 order by id desc limit ?, ?`
  }else{
    // 公开笔记：置顶优先，卡上要显示 ❤ 数；subset_id 供个人主页按合集筛选
    _sql = `select a.id, a.title, a.introduce, a.cover, a.label, a.views, a.moment, a.top, a.subset_id,
      (select count(*) from praise p where p.article_id=a.id) as praise_count
      from article a where a.author_id=? and a.classify=0 and a.state=1 and a.visibility=1 and a.audit_status=1
      order by a.top desc, a.id desc limit ?, ?`
  }
  return db.query2(_sql, [authorId, (nowPage - 1) * pageSize, pageSize])
}

// 作者置顶/取消（限本人，controller 校验归属）
exports.setNoteTop = (articleId, top) => {
  return db.query2('update article set top=? where id=?', [top, articleId])
}

// 某作者的私密笔记（仅本人视角；含审核状态用于角标）
exports.notesPrivateByUser = (uid, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql = `select a.id, a.title, a.introduce, a.cover, a.views, a.moment, a.audit_status,
    (select count(*) from praise p where p.article_id=a.id) as praise_count
    from article a where a.author_id=? and a.classify=0 and a.state=1 and a.visibility=0
    order by a.id desc limit ?, ?`
  return db.query2(_sql, [uid, (nowPage - 1) * pageSize, pageSize])
}

exports.notesPrivateCount = (uid) => {
  return db.query2('select count(*) as count from article where author_id=? and classify=0 and state=1 and visibility=0', [uid])
}

// 某用户赞过的公开笔记（个人主页「赞过」页签）
exports.praisedByUser = (uid, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql = `select a.id, a.title, a.introduce, a.cover, a.views, a.moment, a.author_id, u.nickname,
    (select count(*) from praise p2 where p2.article_id=a.id) as praise_count
    from praise p
    join article a on a.id = p.article_id and a.state=1 and a.visibility=1 and a.audit_status=1
    left join users u on u.id = a.author_id
    where p.user_id=? order by p.id desc limit ?, ?`
  return db.query2(_sql, [String(uid), (nowPage - 1) * pageSize, pageSize])
}

exports.praisedCountByUser = (uid) => {
  let _sql = `select count(*) as count from praise p
    join article a on a.id = p.article_id and a.state=1 and a.visibility=1 and a.audit_status=1
    where p.user_id=?`
  return db.query2(_sql, [String(uid)])
}

// 某用户收藏的公开笔记（个人主页「收藏」页签）
exports.favListPublic = (uid, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql = `select a.id, a.title, a.introduce, a.cover, a.views, a.moment, a.author_id, u.nickname,
    (select count(*) from praise p where p.article_id=a.id) as praise_count
    from favorites f
    join article a on a.id = f.article_id and a.state=1 and a.visibility=1 and a.audit_status=1
    left join users u on u.id = a.author_id
    where f.user_id=? order by f.id desc limit ?, ?`
  return db.query2(_sql, [uid, (nowPage - 1) * pageSize, pageSize])
}

exports.favListPublicCount = (uid) => {
  let _sql = `select count(*) as count from favorites f
    join article a on a.id = f.article_id and a.state=1 and a.visibility=1 and a.audit_status=1
    where f.user_id=?`
  return db.query2(_sql, [uid])
}

exports.notesByAuthorCount = (authorId, includeAll) => {
  let _sql;
  if(includeAll){
    _sql = 'select count(*) as count from article where author_id=? and classify=0'
  }else{
    _sql = 'select count(*) as count from article where author_id=? and classify=0 and state=1 and visibility=1 and audit_status=1'
  }
  return db.query2(_sql, [authorId])
}

// 浏览数 +1
exports.incrViews = (id) => {
  let _sql = 'update article set views = views + 1 where id=?'
  return db.query2(_sql, [id])
}

// 我的笔记（创作管理）。filter='drafts' 只查草稿（state=0）；默认只查已上架（state=1），草稿不进列表
// audit 审核状态筛选：undefined=全部，0 审核中，1 已发布，2 已驳回
exports.myNotes = (uid, pageSize, nowPage, searchTerm, filter, audit) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  const stateCond = filter === 'drafts' ? ' and state=0' : ' and state=1'
  const auditCond = (audit === 0 || audit === 1 || audit === 2) ? ` and audit_status=${audit}` : ''
  let _sql; let values;
  if(searchTerm){
    _sql = `select id, title, introduce, cover, label, views, state, visibility, audit_status, audit_reason, moment,
        (select count(*) from praise p where p.article_id=article.id) as praise_count,
        (select count(*) from favorites f where f.article_id=article.id) as fav_count
      from article where author_id=? and classify=0${stateCond}${auditCond} and concat(title,introduce) like ? order by id desc limit ?, ?`
    values = [uid, `%${searchTerm}%`, (nowPage - 1) * pageSize, pageSize]
  }else{
    _sql = `select id, title, introduce, cover, label, views, state, visibility, audit_status, audit_reason, moment,
        (select count(*) from praise p where p.article_id=article.id) as praise_count,
        (select count(*) from favorites f where f.article_id=article.id) as fav_count
      from article where author_id=? and classify=0${stateCond}${auditCond} order by id desc limit ?, ?`
    values = [uid, (nowPage - 1) * pageSize, pageSize]
  }
  return db.query2(_sql, values)
}

exports.myNotesCount = (uid, filter, audit) => {
  const stateCond = filter === 'drafts' ? ' and state=0' : ' and state=1'
  const auditCond = (audit === 0 || audit === 1 || audit === 2) ? ` and audit_status=${audit}` : ''
  let _sql = 'select count(*) as count from article where author_id=? and classify=0' + stateCond + auditCond
  return db.query2(_sql, [uid])
}

// 用户公开主页信息（banner 为主页背景图文件名，空则前端用渐变占位）
exports.userPublicInfo = (uid) => {
  let _sql = 'select id, name, nickname, avatar, banner, bio, moment from users where id=? and status=1'
  return db.query2(_sql, [uid])
}

// 某作者当前置顶中的笔记数（controller 做置顶上限校验用）
exports.topCountByUser = (uid) => {
  return db.query2('select count(*) as count from article where author_id=? and classify=0 and top=1', [uid])
}

// 某作者收到的赞/收藏明细（praise.user_id 是 varchar 需要 cast；favorites.user_id 是 int）
// 主页「获赞」点击后的明细列表：谁、什么时候、赞/收藏了哪篇
exports.praiseReceivedByUser = (uid, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 20), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql = `select * from (
      select p.id, 'praise' as type, u.id as from_uid, u.nickname, u.name, u.avatar,
        a.id as article_id, a.title, p.moment
      from praise p
      join article a on a.id = p.article_id
      left join users u on u.id = cast(p.user_id as unsigned)
      where a.author_id = ?
      union all
      select f.id, 'fav' as type, u.id as from_uid, u.nickname, u.name, u.avatar,
        a.id as article_id, a.title, f.moment
      from favorites f
      join article a on a.id = f.article_id
      left join users u on u.id = f.user_id
      where a.author_id = ?
    ) t order by t.moment desc, t.id desc limit ?, ?`
  return db.query2(_sql, [uid, uid, (nowPage - 1) * pageSize, pageSize])
}

exports.praiseReceivedCount = (uid) => {
  let _sql = `select (
      select count(*) from praise p join article a on a.id=p.article_id where a.author_id=?
    ) + (
      select count(*) from favorites f join article a2 on a2.id=f.article_id where a2.author_id=?
    ) as count`
  return db.query2(_sql, [uid, uid])
}

// ==================== 发布流程与后台审核 ====================

// 审核列表：status 0=待审核 1=已通过 2=已驳回（17 画板三个 chips）
// 待审核只排队已发布且公开的笔记（草稿/私密不进审核）；已通过/已驳回是审核历史，不限发布状态
exports.auditList = (status, pageSize, nowPage) => {
  status = [0, 1, 2].includes(Number(status)) ? Number(status) : 0
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  const scope = status === 0
    ? 'a.audit_status=0 and a.classify=0 and a.state=1 and a.visibility=1'
    : 'a.audit_status=? and a.classify=0'
  const values = status === 0 ? [] : [status]
  const _sql = `select a.id, a.title, a.introduce, a.cover, a.label, a.moment, a.author_id, a.audit_status, a.audit_reason, u.nickname, u.name
    from article a left join users u on u.id = a.author_id
    where ${scope} order by a.id ${status === 0 ? 'asc' : 'desc'} limit ?, ?`
  return db.query2(_sql, [...values, (nowPage - 1) * pageSize, pageSize])
}

exports.auditCount = (status) => {
  status = [0, 1, 2].includes(Number(status)) ? Number(status) : 0
  const _sql = status === 0
    ? 'select count(*) as count from article where audit_status=0 and classify=0 and state=1 and visibility=1'
    : 'select count(*) as count from article where audit_status=? and classify=0'
  return db.query2(_sql, status === 0 ? [] : [status])
}

// 审核结果写入
exports.auditSet = (id, status, reason) => {
  let _sql = 'update article set audit_status=?, audit_reason=? where id=?'
  return db.query2(_sql, [status, reason || '', id])
}

// 用户列表（管理）：带笔记数（18 画板「笔记数」列）
exports.userList = (pageSize, nowPage, searchTerm) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  const select = `select u.id, u.name, u.nickname, u.avatar, u.email, u.bio, u.role, u.status, u.moment,
    (select count(*) from article a where a.author_id=u.id and a.classify=0) as note_count from users u`
  let _sql; let values;
  if(searchTerm){
    _sql = `${select} where concat(u.name, u.nickname) like ? order by u.id asc limit ?, ?`
    values = [`%${searchTerm}%`, (nowPage - 1) * pageSize, pageSize]
  }else{
    _sql = `${select} order by u.id asc limit ?, ?`
    values = [(nowPage - 1) * pageSize, pageSize]
  }
  return db.query2(_sql, values)
}

// 用户总数（带搜索词时只数匹配的，和列表口径一致）
exports.userCount = (searchTerm) => {
  if(searchTerm){
    return db.query2('select count(*) as count from users where concat(name, nickname) like ?', [`%${searchTerm}%`])
  }
  return db.query2('select count(*) as count from users')
}

// 封禁/解封
exports.setUserStatus = (uid, status) => {
  let _sql = 'update users set status=? where id=?'
  return db.query2(_sql, [status, uid])
}

// 平台统计（数据总览用）
exports.platformStats = () => {
  let _sql = `select
    (select count(*) from users where role=0) as user_count,
    (select count(*) from article where classify=0) as note_count,
    (select count(*) from article where classify=0 and audit_status=0 and state=1 and visibility=1) as audit_pending,
    (select count(*) from praise) as praise_count,
    (select count(*) from favorites) as fav_count,
    (select count(*) from comment) as comment_count,
    (select count(*) from follows) as follow_count`
  return db.query2(_sql)
}

// ==================== 私信（点对点） ====================

// 发送私信
exports.sendDm = (fromUid, fromName, toUid, content, moment) => {
  let _sql = 'insert into message (user_id, user_name, to_id, moment, content, isread) values (?, ?, ?, ?, ?, 0)'
  return db.query2(_sql, [String(fromUid), fromName, toUid, moment, content])
}

// 会话列表：取我收发的全部私信，controller 按 对方uid 归并
exports.dmAllByUser = (uid) => {
  let _sql = `select m.*, u.nickname, u.avatar from message m
    left join users u on u.id = m.to_id
    where m.user_id=? or m.to_id=? order by m.id asc`
  return db.query2(_sql, [String(uid), uid])
}

// 会话对象昵称（发件人是字符串 uid，关联 users）
exports.dmSenderInfo = (uid) => {
  let _sql = 'select id, name, nickname, avatar from users where id=?'
  return db.query2(_sql, [uid])
}

// 与某人的聊天记录
exports.dmHistory = (uid, otherUid, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 50), 200);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  let _sql = `select * from message
    where (user_id=? and to_id=?) or (user_id=? and to_id=?)
    order by id desc limit ?, ?`
  return db.query2(_sql, [String(uid), otherUid, String(otherUid), uid, (nowPage - 1) * pageSize, pageSize])
}

// 标记对方发来的私信为已读
exports.dmMarkRead = (otherUid, uid) => {
  let _sql = 'update message set isread=1 where user_id=? and to_id=? and isread=0'
  return db.query2(_sql, [String(otherUid), uid])
}

// 我的未读私信数
exports.dmUnreadCount = (uid) => {
  let _sql = 'select count(*) as count from message where to_id=? and isread=0'
  return db.query2(_sql, [uid])
}

// ==================== 管理员：评论管理 / 私信管理 ====================

// 全站评论分页（管理员视角）：带所属笔记标题 + 评论者昵称，可按内容搜索
exports.adminCommentPage = (search, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 100)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const where = search ? 'where c.content like ?' : ''
  const values = search ? [`%${search}%`] : []
  const _sql = `select c.*, a.title as article_title, u.nickname as user_nickname
    from comment c
    left join article a on a.id = c.article_id
    left join users u on u.id = c.user_id
    ${where} order by c.id desc limit ?, ?`
  return db.query2(_sql, [...values, (nowPage - 1) * pageSize, pageSize])
}

// 与 adminCommentPage 同范围的总数
exports.adminCommentCount = (search) => {
  const where = search ? 'where content like ?' : ''
  const values = search ? [`%${search}%`] : []
  return db.query2(`select count(*) as count from comment ${where}`, values)
}

// 全站私信分页（管理员视角）：带发送者/接收者昵称
exports.adminDmPage = (pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 100)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const _sql = `select m.*, s.nickname as sender_nickname, r.nickname as receiver_nickname
    from message m
    left join users s on s.id = m.user_id
    left join users r on r.id = m.to_id
    order by m.id desc limit ?, ?`
  return db.query2(_sql, [(nowPage - 1) * pageSize, pageSize])
}

// 私信总数
exports.adminDmCount = () => db.query2('select count(*) as count from message')

// 删除单条私信（管理员清理违规内容）
exports.adminDeleteDm = (id) => db.query2('delete from message where id=?', [id])

// ==================== 站内通知（赞/收藏/评论/关注） ====================

// 写一条通知。自己对自己的行为不产生通知；
// 赞/收藏按「接收者+类型+笔记」聚合未读条：已存在则 cnt+1、行为者和时间更新为最新（对应设计稿「某某 等 N 人」）
exports.notify = async ({ userId, actorId, type, articleId = null, commentId = null, content = '', moment }) => {
  if (!userId || !actorId || Number(userId) === Number(actorId)) return
  if (type === 'praise' || type === 'collect') {
    const dup = await db.query2(
      'select id from notice where user_id=? and type=? and article_id=? and is_read=0 order by id desc limit 1',
      [userId, type, articleId]
    )
    if (dup.length > 0) {
      await db.query2('update notice set cnt=cnt+1, actor_id=?, moment=? where id=?', [actorId, moment, dup[0].id])
      return
    }
  }
  await db.query2(
    'insert into notice(user_id, actor_id, type, article_id, comment_id, content, cnt, is_read, moment) values(?,?,?,?,?,?,1,0,?)',
    [userId, actorId, type, articleId, commentId, String(content || '').slice(0, 300), moment]
  )
}

// 通知分页列表。types 为空数组=全部类型；联 users 取行为者昵称头像、article 取笔记标题封面
exports.noticePage = (uid, types, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 20), 50)
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1)
  const t = types.length > 0 ? `and n.type in (${types.map(() => '?').join(',')})` : ''
  let _sql = `select n.id, n.type, n.content, n.cnt, n.is_read, n.moment, n.comment_id,
    n.actor_id, u.nickname as actor_nickname, u.avatar as actor_avatar,
    n.article_id, a.title as article_title, a.cover as article_cover
    from notice n
    left join users u on u.id = n.actor_id
    left join article a on a.id = n.article_id
    where n.user_id=? ${t}
    order by n.id desc limit ?, ?`
  return db.query2(_sql, [uid, ...types, (nowPage - 1) * pageSize, pageSize])
}

exports.noticeCount = (uid, types) => {
  const t = types.length > 0 ? `and type in (${types.map(() => '?').join(',')})` : ''
  return db.query2(`select count(*) as count from notice where user_id=? ${t}`, [uid, ...types])
}

// 未读数按类型分组（{ praise: n, collect: n, comment: n, follow: n }）
exports.noticeUnreadCount = (uid) => {
  return db.query2('select type, count(*) as count from notice where user_id=? and is_read=0 group by type', [uid])
}

// 单条已读（限本人）
exports.noticeMarkRead = (uid, id) => {
  return db.query2('update notice set is_read=1 where id=? and user_id=?', [id, uid])
}

// 全部已读；types 非空时只清这几类
exports.noticeMarkAllRead = (uid, types) => {
  if (types.length > 0) {
    const t = `and type in (${types.map(() => '?').join(',')})`
    return db.query2(`update notice set is_read=1 where user_id=? ${t}`, [uid, ...types])
  }
  return db.query2('update notice set is_read=1 where user_id=?', [uid])
}

// ==================== 账号数据档案 ====================

// 新增档案（AI 预填 confirmed=0，人工确认 confirmed=1）
exports.addArchive = (value) => {
  let _sql = `insert into account_archives
    (user_id, platform, archive_date, followers, likes_favorites, notes_count, screenshot, extra, confirmed, moment)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  return db.query2(_sql, [value.user_id, value.platform, value.archive_date, value.followers,
    value.likes_favorites, value.notes_count, value.screenshot || '', value.extra || null, value.confirmed, value.moment])
}

// 把 AI 预填记录确认为正式数据
exports.confirmArchive = (id, uid) => {
  let _sql = 'update account_archives set confirmed=1 where id=? and user_id=?'
  return db.query2(_sql, [id, uid])
}

// 删除档案记录
exports.deleteArchive = (id, uid) => {
  let _sql = 'delete from account_archives where id=? and user_id=?'
  return db.query2(_sql, [id, uid])
}

// 编辑档案记录（限本人；数值/日期/平台可改，confirmed 不变）
exports.updateArchive = (id, uid, value) => {
  let _sql = `update account_archives set platform=?, archive_date=?, followers=?, likes_favorites=?, notes_count=? where id=? and user_id=?`
  return db.query2(_sql, [value.platform, value.archive_date, value.followers, value.likes_favorites, value.notes_count, id, uid])
}

// 数据管理页：分页 + 平台筛选 + 搜索（日期或平台名）+ 起始日期，日期倒序
exports.archivePage = (uid, platform, search, startDate, pageSize, nowPage) => {
  pageSize = Math.min(toPositiveInt(pageSize, 10), 50);
  nowPage = Math.max(toPositiveInt(nowPage, 1), 1);
  const conds = ['user_id=?']
  const values = [uid]
  if (platform) { conds.push('platform=?'); values.push(platform) }
  if (search) { conds.push('(archive_date like ? or platform like ?)'); values.push(`%${search}%`, `%${search}%`) }
  if (startDate) { conds.push('archive_date >= ?'); values.push(startDate) }
  values.push((nowPage - 1) * pageSize, pageSize)
  const _sql = `select * from account_archives where ${conds.join(' and ')} order by archive_date desc, id desc limit ?, ?`
  return db.query2(_sql, values)
}

exports.archivePageCount = (uid, platform, search, startDate) => {
  const conds = ['user_id=?']
  const values = [uid]
  if (platform) { conds.push('platform=?'); values.push(platform) }
  if (search) { conds.push('(archive_date like ? or platform like ?)'); values.push(`%${search}%`, `%${search}%`) }
  if (startDate) { conds.push('archive_date >= ?'); values.push(startDate) }
  return db.query2(`select count(*) as count from account_archives where ${conds.join(' and ')}`, values)
}

// 合集封面拼图：合集内最近 3 篇已发布笔记的封面与更新时间（合集管理卡片用）
// onlyPublic=true（他人主页视角）时只取完全公开的笔记，不透出私密/待审核封面
exports.subsetCovers = (subsetId, onlyPublic) => {
  const _sql = `select cover, moment from article where subset_id=? and classify=0 and state=1 ${onlyPublic ? 'and visibility=1 and audit_status=1' : ''} order by id desc limit 3`
  return db.query2(_sql, [subsetId])
}

// 本平台实时统计：粉丝数 / 获赞与收藏（我笔记的赞+藏）/ 笔记数（已上架）
exports.archiveLocalStats = (uid) => {
  const _sql = `select
      (select count(*) from follows where following_id=?) as followers,
      (select count(*) from praise p join article a on p.article_id=a.id where a.author_id=? and a.classify=0) as praise_total,
      (select count(*) from favorites f join article a on f.article_id=a.id where a.author_id=? and a.classify=0) as fav_total,
      (select count(*) from article where author_id=? and classify=0 and state=1) as notes_count`
  return db.query2(_sql, [uid, uid, uid, uid])
}

// 我的档案列表（按平台+日期）
exports.archiveList = (uid, platform) => {
  let _sql = 'select * from account_archives where user_id=? order by archive_date asc'
  let values = [uid]
  if(platform){
    _sql = 'select * from account_archives where user_id=? and platform=? order by archive_date asc'
    values = [uid, platform]
  }
  return db.query2(_sql, values)
}

// ==================== 访问记录（前端埋点，真实数据） ====================

// 写入一条访问记录（uid=0 表示未登录游客）
exports.addVisitRecord = (uid, userType, position, moment) => {
  let _sql = 'insert into record (user_id, user_type, position, moment) values (?, ?, ?, ?)'
  return db.query2(_sql, [String(uid), userType, position, moment])
}

// 按天聚合的访问量（近 days 天，缺数据的日期由 controller 补 0）
exports.visitDaily = (days) => {
  let _sql = `select date(moment) as day, count(*) as count from record
    where moment >= date_sub(curdate(), interval ? - 1 day)
    group by date(moment)`
  return db.query2(_sql, [days])
}

// 访问汇总：总量 / 今日 / 独立用户数（按 user_type 区分，user_id 是 varchar 不能和 0 比较）
exports.visitSummary = () => {
  let _sql = `select
    (select count(*) from record) as visit_total,
    (select count(*) from record where date(moment)=curdate()) as visit_today,
    (select count(distinct user_id) from record where user_type=1) as visit_users`
  return db.query2(_sql)
}

// 页面访问排行（前十）
exports.visitTopPosition = () => {
  let _sql = 'select position, count(*) as count from record group by position order by count desc limit 10'
  return db.query2(_sql)
}
