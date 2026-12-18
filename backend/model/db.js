const mysql=require('mysql2')
const config=require('../config/default')

//数据库连接(仅用于启动时建库,用完即关,常驻查询一律走下面的连接池)
//用到时才真正创建：测试/一次性脚本设了 DB_NO_INIT 时不会多开一条连接挂住进程
let connection = null
const initConnection = () => {
  if (!connection) {
    connection = mysql.createConnection({
      host:config.database.HOST,
      user:config.database.USER,
      password:config.database.PASSWORD,
    })
    //兜底:连接被 MySQL 超时踢掉等异常时不再击穿进程
    connection.on('error',(err)=>{
      console.error('初始化连接异常(可忽略,业务查询走连接池):',err.code)
    })
  }
  return connection
}

// 直接连接
let query = (sql,values) => {
  return new Promise((resolve,reject) => {
    initConnection().query(sql,values,(err,result) => {
      if(err){
        reject(err)
        return
      }else {
        resolve(result)
      }
    })
  })
}

// 链接指定数据库
const pool = mysql.createPool({
  connectionLimit:10, //连接池最大连接数
  host:config.database.HOST,
  user:config.database.USER,
  password:config.database.PASSWORD,
  database:config.database.DATABASE
})

// 通过pool.getConnection 获得链接
let query2 = (sql,values)=>{
  return new Promise((resolve,reject) => {
    pool.getConnection((err,connection) => {
      if(err){
        reject(err)
      }else {
        try {
          // 2026-12-16 安全测试发现：sql-escaper 格式化失败（如空 SET 对象）会同步抛异常，
          // 不兜住会让整个进程崩溃（单请求 DoS）。这里转成 Promise reject，走业务层 500。
          connection.query(sql,values,(err,result) => {
            if(err){
              reject(err)
            }else {
              resolve(result)
            }
            connection.release();//释放该链接，把该链接放回池里供其他人使用
          })
        } catch (formatErr) {
          connection.release()
          reject(formatErr)
        }
      }
    })
  })
}

// 全库统一 utf8mb4：utf8mb3 存不了 emoji，笔记/评论/私信一带表情就会插入失败
const CHARSET = 'default charset utf8mb4 collate utf8mb4_unicode_ci'
const COLLATION = 'utf8mb4_unicode_ci'

//数据库创建语句(库名跟随 config.database.DATABASE,以后改名只需改配置一处)
let createDbSql = `create database if not exists ${config.database.DATABASE} ${CHARSET}`
let alterDbSql = `alter database ${config.database.DATABASE} ${CHARSET}`

//创建数据库
let createDatabases=(db)=>{
  return query(db,[])
}

// ==================== 表结构唯一定义 ====================
// columns = { 列名: 列定义 }，indexes = { 索引名: 完整子句 }
// 全新数据库按这里 create table；老库缺字段/缺索引时由启动自检(ensure*)按同一份定义补齐，
// 所以不再需要手工执行 sql/ 下的迁移脚本。
const SCHEMA = {
  users: {
    columns: {
      id: "int not null auto_increment",
      name: "varchar(100) not null comment '登录账号'",
      password: "varchar(100) not null default '' comment '旧版明文密码(仅老账号兼容)'",
      password_hash: "varchar(100) null comment 'bcrypt 密码哈希'",
      role: "tinyint not null default 0 comment '0 普通用户，1 管理员'",
      avatar: "varchar(255) default '' comment '头像'",
      banner: "varchar(255) default '' comment '个人主页背景图（文件名，空=默认渐变）'",
      nickname: "varchar(50) default '' comment '昵称（与登录账号无关）'",
      email: "varchar(100) default '' comment '邮箱'",
      bio: "varchar(200) default '' comment '个人简介'",
      status: "tinyint not null default 1 comment '1 正常，0 封禁'",
      moment: "varchar(100) not null comment '注册时间'",
    },
    indexes: { uk_name: "unique key uk_name (name)" },
  },
  // 分组（笔记/图库/文件共用，classify 区分）
  subset: {
    columns: {
      id: "int not null auto_increment",
      subset_name: "varchar(100) not null comment '分组名称'",
      classify: "int not null comment '0 笔记，1 图库，2 文件'",
      user_id: "int null comment '创建者 users.id（为空=公共分组）'",
      moment: "varchar(100) not null comment '创建时间'",
    },
    indexes: { idx_classify: "key idx_classify (classify)" },
  },
  // 本地文件
  file: {
    columns: {
      id: "int not null auto_increment",
      url: "varchar(255) not null comment '存储文件名'",
      file_name: "varchar(255) not null comment '原文件名'",
      format: "varchar(100) not null comment '文件格式'",
      size: "int not null default 0 comment '文件大小（字节）'",
      subset_id: "int not null default 0 comment '所属分组，0=未分组'",
      user_id: "int null comment '上传者 users.id'",
      moment: "varchar(100) not null comment '上传时间'",
    },
    indexes: { idx_user: "key idx_user (user_id)" },
  },
  // 笔记(classify=0)与图库(classify=1)
  article: {
    columns: {
      id: "int not null auto_increment",
      author_id: "int not null default 0 comment '作者 users.id'",
      title: "varchar(200) not null comment '标题'",
      subset_id: "int null comment '所属分组'",
      classify: "int not null comment '0 笔记，1 图库'",
      label: "varchar(200) comment '标签，逗号分隔'",
      introduce: "text comment '简介'",
      content: "mediumtext comment '正文'",
      cover: "varchar(255) comment '封面文件名'",
      views: "int default 0 comment '浏览次数'",
      state: "int default 0 comment '0 未发布，1 已发布'",
      visibility: "tinyint not null default 1 comment '1 公开，0 仅自己可见'",
      audit_status: "tinyint not null default 1 comment '0 待审核，1 通过，2 驳回'",
      audit_reason: "varchar(200) comment '驳回理由'",
      top: "tinyint not null default 0 comment '作者置顶：1 置顶（个人主页笔记页签最前）'",
      moment: "varchar(100) not null comment '发布时间'",
    },
    indexes: {
      idx_author: "key idx_author (author_id)",
      idx_visible_audit: "key idx_visible_audit (visibility, audit_status)",
    },
  },
  // 点赞
  praise: {
    columns: {
      id: "int not null auto_increment",
      user_id: "varchar(100) not null comment '点赞用户 users.id'",
      user_type: "int not null default 0 comment '用户类型'",
      article_id: "int not null comment '所属笔记'",
      moment: "varchar(100) not null comment '时间'",
    },
    // uk_praise 保证不重复点赞（左列 user_id 服务「我赞过哪些」）；
    // idx_article 服务「这篇笔记的赞计数」，没有它 count 会全表扫（大数据量压测发现）
    indexes: { uk_praise: "unique key uk_praise (user_id, article_id)", idx_praise_article: "key idx_praise_article (article_id)" },
  },
  // 评论
  comment: {
    columns: {
      id: "int not null auto_increment",
      user_id: "varchar(100) not null comment '评论用户 users.id'",
      user_type: "int not null comment '用户类型'",
      user_name: "varchar(100) comment '评论时的昵称'",
      article_id: "int not null comment '所属笔记'",
      parent_id: "int null comment '父评论 id，空=顶层评论'",
      moment: "varchar(100) not null comment '时间'",
      content: "varchar(100) not null comment '内容'",
      complaint: "int default 0 comment '举报次数'",
      isread: "int default 0 comment '作者是否已读'",
    },
    // idx_article：按笔记查评论/计数的命脉索引，缺失时 1 万笔记下信息流查询超 10 分钟
    indexes: { idx_parent: "key idx_parent (parent_id)", idx_article: "key idx_article (article_id)" },
  },
  // 标签
  label: {
    columns: {
      id: "int not null auto_increment",
      label_name: "varchar(100) not null comment '名称'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: {},
  },
  // 随笔
  diary: {
    columns: {
      id: "int not null auto_increment",
      user_id: "int null comment '作者 users.id'",
      title: "varchar(100) not null comment '标题'",
      content: "text not null comment '内容'",
      picture: "text comment '图片列表(JSON)'",
      weather_id: "int null comment '天气'",
      mood: "int default 0 comment '心情'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: { idx_user: "key idx_user (user_id)" },
  },
  weather: {
    columns: {
      id: "int not null auto_increment",
      weather_name: "varchar(32) not null comment '名称'",
      icon: "varchar(100) comment '图标'",
    },
    indexes: {},
  },
  // 私信（user_id=发件人，to_id=收件人）
  message: {
    columns: {
      id: "int not null auto_increment",
      user_id: "varchar(100) not null comment '发件人 users.id'",
      user_name: "varchar(100) comment '发件时的昵称'",
      to_id: "int not null comment '收件人 users.id'",
      moment: "varchar(100) not null comment '时间'",
      content: "varchar(100) not null comment '内容'",
      isread: "int default 0 comment '是否已读'",
    },
    indexes: { idx_conv: "key idx_conv (user_id, to_id)" },
  },
  // 页面访问记录
  record: {
    columns: {
      id: "int not null auto_increment",
      user_id: "varchar(100) not null comment '用户'",
      user_type: "int not null comment '用户类型'",
      position: "varchar(100) comment '页面路径'",
      isread: "int default 0 comment '预留'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: { idx_moment: "key idx_moment (moment)" },
  },
  // 笔记版本历史
  note_versions: {
    columns: {
      id: "int not null auto_increment",
      article_id: "int not null comment '笔记 id'",
      version_no: "int not null comment '版本号，从 1 开始'",
      title: "varchar(200) not null comment '版本标题'",
      content: "mediumtext not null comment '版本正文'",
      source: "tinyint not null default 0 comment '0 手动保存，1 AI 采纳'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: { uk_article_version: "unique key uk_article_version (article_id, version_no)" },
  },
  // 收藏
  favorites: {
    columns: {
      id: "int not null auto_increment",
      user_id: "int not null comment '收藏用户 users.id'",
      article_id: "int not null comment '笔记 id'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: { uk_fav: "unique key uk_fav (user_id, article_id)", idx_fav_article: "key idx_fav_article (article_id)" },
  },
  // 关注
  follows: {
    columns: {
      id: "int not null auto_increment",
      follower_id: "int not null comment '关注者 users.id'",
      following_id: "int not null comment '被关注者 users.id'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: {
      uk_follow: "unique key uk_follow (follower_id, following_id)",
      idx_following: "key idx_following (following_id)",
    },
  },
  // 站内通知（赞/收藏/评论/关注；私信走 message 表不进这里）
  // 赞和收藏按「接收者+类型+笔记」聚合未读条：重复触发时 cnt+1、actor 与 moment 更新为最新
  notice: {
    columns: {
      id: "int not null auto_increment",
      user_id: "int not null comment '接收者 users.id'",
      actor_id: "int not null comment '行为者 users.id'",
      type: "varchar(16) not null comment 'praise 赞 / collect 收藏 / comment 评论·回复 / follow 关注'",
      article_id: "int null comment '相关笔记 article.id'",
      comment_id: "int null comment '相关评论 comment.id'",
      content: "varchar(300) not null default '' comment '引用内容（评论/回复片段）'",
      cnt: "int not null default 1 comment '聚合人数（赞/收藏按笔记聚合）'",
      is_read: "tinyint not null default 0 comment '0 未读，1 已读'",
      moment: "varchar(100) not null comment '最近触发时间'",
    },
    indexes: {
      idx_user_read: "key idx_user_read (user_id, is_read)",
      idx_agg: "key idx_agg (type, article_id)",
    },
  },
  // 账号数据档案
  account_archives: {
    columns: {
      id: "int not null auto_increment",
      user_id: "int not null comment '所属用户 users.id'",
      platform: "varchar(50) not null default 'xiaohongshu' comment '平台'",
      archive_date: "varchar(20) not null comment '数据日期 YYYY-MM-DD'",
      followers: "int null comment '粉丝数'",
      likes_favorites: "int null comment '获赞与收藏'",
      notes_count: "int null comment '笔记数'",
      screenshot: "varchar(300) null comment '截图文件名'",
      extra: "json null comment '其他指标'",
      confirmed: "tinyint not null default 0 comment '0 AI 预填，1 人工确认'",
      moment: "varchar(100) not null comment '时间'",
    },
    indexes: { idx_user_date: "key idx_user_date (user_id, platform, archive_date)" },
  },
}

// 由定义生成建表语句
const ddlOf = (name) => {
  const { columns, indexes } = SCHEMA[name]
  const cols = Object.entries(columns).map(([k, v]) => `\n      ${k} ${v}`)
  const keys = ['primary key(id)', ...Object.values(indexes)]
  return `create table if not exists ${name}(${cols.join(',')},\n      ${keys.join(',\n      ')})${CHARSET}`
}

// 创建数据表
const createTable=(sql)=>{
  return query2(sql,[])
}

// 老库缺的列按定义补齐
const ensureColumns = async (table) => {
  const rows = await query2(`show columns from \`${table}\``, [])
  const have = new Set(rows.map((r) => r.Field))
  for (const [name, def] of Object.entries(SCHEMA[table].columns)) {
    if (!have.has(name)) {
      await query2(`alter table \`${table}\` add column \`${name}\` ${def}`, [])
      console.log(`[db] ${table} 表补充字段 ${name}`)
    }
  }
}

// 老库缺的索引按定义补齐
const ensureIndexes = async (table) => {
  const rows = await query2(`show index from \`${table}\``, [])
  const have = new Set(rows.map((r) => r.Key_name))
  for (const [name, clause] of Object.entries(SCHEMA[table].indexes)) {
    if (!have.has(name)) {
      await query2(`alter table \`${table}\` add ${clause}`, [])
      console.log(`[db] ${table} 表补充索引 ${name}`)
    }
  }
}

// 早期版本有些字段建得太短（正文 varchar(5000) 存不下长文，随笔图片 JSON 存不进 varchar(100)）
// 只在当前类型与定义不一致时放宽
const ensureColumnTypes = async (table) => {
  const rows = await query2(`show columns from \`${table}\``, [])
  const current = new Map(rows.map((r) => [r.Field, String(r.Type || '').toLowerCase()]))
  for (const [name, def] of Object.entries(SCHEMA[table].columns)) {
    if (!current.has(name)) continue
    const targetType = def.split(' ')[0].toLowerCase()
    if (current.get(name) !== targetType) {
      await query2(`alter table \`${table}\` modify column \`${name}\` ${def}`, [])
      console.log(`[db] ${table}.${name} 类型放宽为 ${targetType}`)
    }
  }
}

// 老库是 utf8mb3 的表整体转成 utf8mb4（数据随表转换，业务无感）
const ensureCharset = async () => {
  const rows = await query2(
    'select table_name as name, table_collation as collation_name from information_schema.tables where table_schema=?',
    [config.database.DATABASE]
  )
  for (const r of rows) {
    if (r.collation_name !== COLLATION) {
      await query2(`alter table \`${r.name}\` convert to character set utf8mb4 collate ${COLLATION}`, [])
      console.log(`[db] ${r.name} 表转换为 utf8mb4`)
    }
  }
}

// 单步自检失败只告警不中断启动（比如历史脏数据导致唯一索引建不起来，其余步骤照常执行）
// 多个进程同时启动时 alter table 可能撞锁（ER_LOCK_DEADLOCK），等一下重试一次即可
const safe = async (step, fn, retry = 1) => {
  try {
    await fn()
  } catch (err) {
    if (retry > 0 && err && err.code === 'ER_LOCK_DEADLOCK') {
      await new Promise((resolve) => setTimeout(resolve, 500))
      return safe(step, fn, retry - 1)
    }
    console.error(`[db] 自检步骤「${step}」失败:`, err.message)
  }
}

// 先创建数据库再创建表，最后做结构自检（全新部署与老库升级走同一条路）
async function create(){
  await createDatabases(createDbSql)
  await safe('库默认字符集', () => query2(alterDbSql, []))
  for (const name of Object.keys(SCHEMA)) {
    await safe(`建表 ${name}`, () => createTable(ddlOf(name)))
  }
  for (const name of Object.keys(SCHEMA)) {
    await safe(`${name} 补字段`, () => ensureColumns(name))
    await safe(`${name} 补索引`, () => ensureIndexes(name))
    await safe(`${name} 字段类型`, () => ensureColumnTypes(name))
  }
  await safe('字符集转换', ensureCharset)
  console.log(`[db] 数据库 ${config.database.DATABASE} 就绪：${Object.keys(SCHEMA).length} 张表，utf8mb4`)
}

// 开始连接数据库,建库建表完成后关闭这条初始化连接(业务查询走连接池,留着会被 MySQL 超时踢掉)
// 测试/一次性脚本设 DB_NO_INIT=1 可跳过建表自检，只连库查询（表结构由后端启动时负责）
const skipInit = process.env.DB_NO_INIT === '1'
const ready = skipInit
  ? Promise.resolve()
  : create()
    .then(()=>{ initConnection().end() })
    .catch((err)=>{ console.error('初始化数据库失败:',err) })

exports.query2 = query2
// 关闭连接池（命令行脚本/测试跑完退出前调用，否则进程会被空闲连接挂住）
exports.close = () => new Promise((resolve) => pool.end(() => resolve()))
// 表结构定义，测试用来越过库里实际的字段/索引
exports.SCHEMA = SCHEMA
// 表结构自检完成的 promise（脚本/测试需要等库就绪时 await 它）
exports.ready = ready
