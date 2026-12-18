const dbModel = require('../model/db_model')
const jwt = require('../lib/jwt')
const aiIndex = require('../lib/aiIndex')
const https = require('https')

// 当前时间字符串 YYYY-MM-DD HH:mm:ss
function nowStr() {
  var d = new Date(); var Y = d.getFullYear(); var M = d.getMonth() + 1; var D = d.getDate(); var h = d.getHours(); var m = d.getMinutes(); var s = d.getSeconds(); if (M < 10) M = '0' + M; if (D < 10) D = '0' + D; if (h < 10) h = '0' + h; if (m < 10) m = '0' + m; if (s < 10) s = '0' + s; return Y + '-' + M + '-' + D + ' ' + h + ':' + m + ':' + s;
}

// 从 token 取当前用户（全局 auth 中间件已验过 token）
// uid/role 统一成数字，和数据库里查出来的数值字段才能用 === 比较
function currentUser(req) {
  const info = jwt.verifyToken(req.authToken)
  info.uid = Number(info.uid)
  info.role = Number(info.role)
  return info
}

// splitLabel：标签数组 <-> 逗号字符串
function labelToStr(label) {
  if (Array.isArray(label)) return label.join(',')
  return label || ''
}
function strToLabel(label) {
  if (typeof label === 'string' && label) return label.split(',').filter(s => s.trim())
  return []
}

// ==================== 官网（未登录可见，只读公开数据） ====================

// 官网数据条：公开笔记数 / 创作者数 / 近7日日均访问
exports.siteStats = async (req, res) => {
  await dbModel.siteStats().then((rows) => {
    res.send({ code: 200, data: rows[0] || { note_count: 0, creator_count: 0, visit_daily: 0 } })
  }).catch((e) => {
    console.error('siteStats error:', e)
    res.send({ code: 500, message: '获取站点统计失败' })
  })
}

// 官网精选笔记卡：热度前 N 的公开笔记
exports.siteFeatured = async (req, res) => {
  const limit = Number(req.body && req.body.limit) || 5
  await dbModel.siteFeatured(limit).then((list) => {
    for (const item of list) item.label = strToLabel(item.label)
    res.send({ code: 200, data: { list } })
  }).catch((e) => {
    console.error('siteFeatured error:', e)
    res.send({ code: 500, message: '获取精选笔记失败' })
  })
}

// ==================== 信息流 ====================

// 信息流（tab: recommend/follow，支持 searchTerm）
exports.feed = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  // 话题筛选（02 画板 chips）：label 为单个话题词，空值表示「全部」
  const label = typeof data.label === 'string' && data.label.trim() ? data.label.trim() : ''
  await dbModel.feedPage(data.tab, me.uid, data.pageSize, data.nowPage, data.searchTerm, label).then(async (list) => {
    const c = await dbModel.feedCount(data.tab, me.uid, data.searchTerm, label)
    // 补充我对每条笔记的点赞/收藏状态（前端按钮高亮用）
    // 2026-12-16 性能优化：原来是 N+1（每条笔记 2 次查询），压测 100 并发下延迟 1.36s；
    // 改为两次 IN 批量查询，请求固定 4 条 SQL（列表 + 计数 + 点赞标记 + 收藏标记）
    const ids = list.map((item) => item.id)
    const [praisedRows, favRows] = await Promise.all([
      dbModel.praiseBatchExists(me.uid, ids),
      dbModel.favBatchExists(me.uid, ids),
    ])
    const praisedSet = new Set(praisedRows.map((r) => r.article_id))
    const favSet = new Set(favRows.map((r) => r.article_id))
    for (const item of list) {
      item.praised = praisedSet.has(item.id)
      item.faved = favSet.has(item.id)
      item.label = strToLabel(item.label)
    }
    res.send({ code: 200, data: { list, total: c[0].count } })
  }).catch((e) => {
    console.error('feed error:', e)
    res.send({ code: 500, message: '获取信息流失败' })
  })
}

// 笔记公开详情（附互动状态与作者）
exports.note = async (req, res) => {
  const me = currentUser(req)
  const rawId = req.body.id || req.body.articleId
  // 入参校验：id 必须是正整数，非法格式直接 400（安全测试发现：字符串载荷会漏到 SQL 层抛 500）
  const id = Number(rawId)
  if (!rawId || !Number.isInteger(id) || id <= 0) { res.send({ code: 400, message: '笔记id不合法' }); return }
  await dbModel.noteDetail(id).then(async (result) => {
    if (result.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    const note = result[0]
    // 私密/待审/下架的笔记只有作者本人和管理员能看
    const isOwner = note.author_id === me.uid
    const isAdmin = me.role === 1
    const isPublic = note.visibility === 1 && note.audit_status === 1 && note.state === 1
    if (!isPublic && !isOwner && !isAdmin) {
      res.send({ code: 403, message: '该笔记不可见' })
      return
    }
    await dbModel.incrViews(id)
    const p = await dbModel.praiseExists(me.uid, id)
    const f = await dbModel.favExists(me.uid, id)
    const follow = await dbModel.isFollowing(me.uid, note.author_id)
    const praiseCount = await dbModel.praiseCount(id, -1)
    const commentCount = await dbModel.commentCount(id, -1)
    res.send({
      code: 200,
      data: {
        ...note,
        label: strToLabel(note.label),
        views: (note.views || 0) + 1,
        praised: p.length > 0,
        faved: f.length > 0,
        following: follow.length > 0,
        praise_count: praiseCount[0].count,
        comment_count: commentCount[0].count,
        is_owner: isOwner
      }
    })
  }).catch((e) => {
    console.error('note error:', e)
    res.send({ code: 500, message: '获取笔记失败' })
  })
}

// ==================== 点赞/收藏/关注 ====================

// 点赞/取消（toggle）
exports.praiseToggle = async (req, res) => {
  const me = currentUser(req)
  const articleId = req.body.articleId
  if (!articleId) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(articleId)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    const exists = await dbModel.praiseExists(me.uid, articleId)
    if (exists.length > 0) {
      await dbModel.deletePraise(me.uid, articleId)
    } else {
      try {
        await dbModel.addPraise({ user_id: String(me.uid), user_type: 0, article_id: articleId, moment: nowStr() })
        // 通知作者（自己赞自己不通知；聚合在 notify 里做）
        await dbModel.notify({ userId: rows[0].author_id, actorId: me.uid, type: 'praise', articleId, moment: nowStr() })
      } catch (e) {
        // 并发狂点时 check-then-insert 存在竞态：唯一约束兜底挡下重复行，
        // 这里把撞约束当作「已点赞」正常返回，而不是 500（幂等测试发现）
        if (e.code !== 'ER_DUP_ENTRY') throw e
      }
    }
    const c = await dbModel.praiseCount(articleId, -1)
    res.send({ code: 200, data: { praised: exists.length === 0, count: c[0].count } })
  } catch (e) {
    console.error('praiseToggle error:', e)
    res.send({ code: 500, message: '点赞失败' })
  }
}

// 收藏/取消（toggle）
exports.favToggle = async (req, res) => {
  const me = currentUser(req)
  const articleId = req.body.articleId
  if (!articleId) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(articleId)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    const exists = await dbModel.favExists(me.uid, articleId)
    if (exists.length > 0) {
      await dbModel.deleteFav(me.uid, articleId)
    } else {
      try {
        await dbModel.addFav(me.uid, articleId, nowStr())
        await dbModel.notify({ userId: rows[0].author_id, actorId: me.uid, type: 'collect', articleId, moment: nowStr() })
      } catch (e) {
        // 同点赞：并发撞唯一约束按「已收藏」正常返回
        if (e.code !== 'ER_DUP_ENTRY') throw e
      }
    }
    res.send({ code: 200, data: { faved: exists.length === 0 } })
  } catch (e) {
    console.error('favToggle error:', e)
    res.send({ code: 500, message: '收藏失败' })
  }
}

// 我的收藏列表
exports.myFavorites = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  await dbModel.favListByUser(me.uid, data.pageSize, data.nowPage).then(async (list) => {
    const c = await dbModel.favCountByUser(me.uid)
    res.send({ code: 200, data: { list, total: c[0].count } })
  }).catch(() => {
    res.send({ code: 500, message: '获取收藏列表失败' })
  })
}

// 关注/取关（toggle）
exports.followToggle = async (req, res) => {
  const me = currentUser(req)
  const followingId = req.body.followingId
  if (!followingId) { res.send({ code: 400, message: '缺少用户id' }); return }
  if (Number(followingId) === Number(me.uid)) { res.send({ code: 400, message: '不能关注自己' }); return }
  try {
    const target = await dbModel.userPublicInfo(followingId)
    if (target.length === 0) { res.send({ code: 404, message: '用户不存在' }); return }
    const exists = await dbModel.followExists(me.uid, followingId)
    if (exists.length > 0) {
      await dbModel.deleteFollow(me.uid, followingId)
    } else {
      try {
        await dbModel.addFollow(me.uid, followingId, nowStr())
        await dbModel.notify({ userId: followingId, actorId: me.uid, type: 'follow', moment: nowStr() })
      } catch (e) {
        // 同点赞：并发撞唯一约束按「已关注」正常返回
        if (e.code !== 'ER_DUP_ENTRY') throw e
      }
    }
    res.send({ code: 200, data: { following: exists.length === 0 } })
  } catch (e) {
    console.error('followToggle error:', e)
    res.send({ code: 500, message: '关注操作失败' })
  }
}

// 关注/粉丝列表（type: following/follower）
exports.followList = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const uid = data.uid || me.uid
  await dbModel.followList(uid, data.type, data.pageSize, data.nowPage).then(async (list) => {
    // 标出我是否关注了列表里的人
    for (const u of list) {
      if (u.id && u.id !== me.uid) {
        const f = await dbModel.isFollowing(me.uid, u.id)
        u.following = f.length > 0
      } else {
        u.following = false
        u.is_self = u.id === me.uid
      }
    }
    res.send({ code: 200, data: { list } })
  }).catch(() => {
    res.send({ code: 500, message: '获取关注列表失败' })
  })
}

// 关注数统计
exports.followStats = async (req, res) => {
  const me = currentUser(req)
  const uid = req.body.uid || me.uid
  await dbModel.followStats(uid).then((r) => {
    res.send({ code: 200, data: r[0] })
  })
}

// ==================== 评论与回复 ====================

// 评论/回复（parent_id 可选，只支持一层回复）
exports.commentPost = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const content = (data.content || '').trim()
  if (!data.articleId || !content) { res.send({ code: 400, message: '缺少评论内容' }); return }
  if (content.length > 100) { res.send({ code: 400, message: '评论最多100字' }); return }
  try {
    // 只能评论存在且对自己可见的笔记
    const rows = await dbModel.gainArticle(data.articleId)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    const target = rows[0]
    const targetPublic = target.visibility === 1 && target.audit_status === 1 && target.state === 1
    if (!targetPublic && target.author_id !== me.uid && me.role !== 1) {
      res.send({ code: 403, message: '该笔记不可评论' }); return
    }
    let parentId = data.parentId || null
    if (parentId) {
      // 校验父评论存在且本身是顶层评论（不允许套娃）
      const all = await dbModel.commentListByArticle(data.articleId)
      const parent = all.find(c => c.id === parentId)
      if (!parent) { res.send({ code: 400, message: '父评论不存在' }); return }
      if (parent.parent_id) { parentId = parent.parent_id } // 回复楼中楼自动归到顶层
    }
    const userInfo = await dbModel.getUserInfo(me.uid)
    const name = (userInfo[0] && (userInfo[0].nickname || userInfo[0].name)) || me.name
    const ins = await dbModel.insertCommentV2({
      user_id: String(me.uid), user_type: 0, user_name: name,
      article_id: data.articleId, parent_id: parentId, moment: nowStr(), content
    })
    // 通知：评论→笔记作者；回复→父评论作者（自己回自己不重复通知，notify 里已挡）
    const now = nowStr()
    await dbModel.notify({
      userId: target.author_id, actorId: me.uid, type: 'comment',
      articleId: data.articleId, commentId: ins.insertId, content, moment: now
    })
    if (parentId) {
      const all2 = await dbModel.commentListByArticle(data.articleId)
      const parent2 = all2.find(c => c.id === parentId)
      if (parent2 && Number(parent2.user_id) !== Number(target.author_id)) {
        // reply 独立类型：前端区分「评论了你的笔记 / 回复了你的评论」；页签归并进 comment
        await dbModel.notify({
          userId: parent2.user_id, actorId: me.uid, type: 'reply',
          articleId: data.articleId, commentId: ins.insertId, content, moment: now
        })
      }
    }
    const c = await dbModel.commentCount(data.articleId, -1)
    res.send({ code: 200, data: { count: c[0].count } })
  } catch (e) {
    console.error('commentPost error:', e)
    res.send({ code: 500, message: '评论失败' })
  }
}

// 评论列表（顶层+回复两层结构；私密笔记只有作者和管理员能看）
exports.commentList = async (req, res) => {
  const me = currentUser(req)
  const articleId = req.body.articleId
  if (!articleId) { res.send({ code: 400, message: '缺少笔记id' }); return }
  const rows = await dbModel.gainArticle(articleId)
  if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
  const target = rows[0]
  const targetPublic = target.visibility === 1 && target.audit_status === 1 && target.state === 1
  if (!targetPublic && target.author_id !== me.uid && me.role !== 1) {
    res.send({ code: 403, message: '该笔记不可见' }); return
  }
  await dbModel.commentListByArticle(articleId).then((all) => {
    const tops = []
    const replyMap = {}
    for (const c of all) {
      if (!c.parent_id) {
        c.replies = []
        tops.push(c)
        replyMap[c.id] = c
      }
    }
    for (const c of all) {
      if (c.parent_id && replyMap[c.parent_id]) {
        replyMap[c.parent_id].replies.push(c)
      }
    }
    res.send({ code: 200, data: { list: tops, total: all.length } })
  }).catch(() => {
    res.send({ code: 500, message: '获取评论失败' })
  })
}

// ==================== 创作：我的笔记 ====================

// 新建笔记（普通用户发布默认进入待审；管理员直接通过；state=0 存草稿——不进审核、不进信息流，只在「我的草稿」可见）
exports.createNote = async (req, res) => {
  const me = currentUser(req)
  const reqData = req.body
  const state = reqData.state === 0 ? 0 : 1
  // 草稿只要求有标题（内容可以写一半）；正式发布才要求标题+正文齐全
  if (!reqData.title || (state === 1 && !reqData.content)) { res.send({ code: 400, message: state === 0 ? '草稿至少需要一个标题' : '标题和内容不能为空' }); return }
  // 边界值测试发现：标题超 200 字（article.title 列宽）会漏到 SQL 层报 500
  if (String(reqData.title).length > 200) { res.send({ code: 400, message: '标题不超过200字' }); return }
  try {
    const visibility = reqData.visibility === 0 ? 0 : 1
    // 草稿不需要审核：audit_status 置 1，避免出现在任何待审语义里（审核列表按 state=1 过滤本就排除草稿）
    const auditStatus = state === 0 ? 1 : (me.role === 1 ? 1 : (visibility === 1 ? 0 : 1))
    const data = {
      title: reqData.title,
      subset_id: reqData.subset_id || 0,
      classify: 0, // 用户端只创作笔记
      label: labelToStr(reqData.label),
      introduce: reqData.introduce || '',
      cover: reqData.cover || '',
      state: state,
      content: reqData.content || '',
      author_id: me.uid,
      visibility: visibility,
      audit_status: auditStatus,
      moment: nowStr()
    }
    const result = await dbModel.createArticle(data)
    aiIndex.indexArticle(result.insertId)
    res.send({
      code: 200, data: {
        id: result.insertId,
        state: state,
        audit_status: auditStatus,
        visibility: visibility
      }
    })
  } catch (e) {
    console.error('createNote error:', e)
    res.send({ code: 500, message: '发布失败' })
  }
}

// 修改笔记（仅作者或管理员；写版本历史）
exports.updateNote = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const id = data.articleId || data.id
  if (!id) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(id)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    const old = rows[0]
    if (old.author_id !== me.uid && me.role !== 1) {
      res.send({ code: 403, message: '只能编辑自己的笔记' }); return
    }
    // 内容有变化时把当前版本存入历史
    const newContent = data.value && data.value.content !== undefined ? data.value.content : old.content
    if (newContent !== old.content) {
      const hist = await dbModel.query2Raw('select count(*) as c from note_versions where article_id=?', [id])
      const versionNo = (hist[0].c || 0) + 1
      await dbModel.query2Raw(
        'insert into note_versions (article_id, version_no, title, content, source, moment) values (?, ?, ?, ?, ?, ?)',
        [id, versionNo, old.title, old.content || '', data.source === 1 ? 1 : 0, nowStr()]
      )
    }
    const update = {}
    const v = data.value || {}
    if (v.title !== undefined) update.title = v.title
    if (v.introduce !== undefined) update.introduce = v.introduce
    if (v.content !== undefined) update.content = v.content
    if (v.cover !== undefined) update.cover = v.cover
    if (v.label !== undefined) update.label = labelToStr(v.label)
    if (v.subset_id !== undefined) update.subset_id = v.subset_id
    if (v.visibility !== undefined) {
      update.visibility = v.visibility === 0 ? 0 : 1
      // 普通用户把笔记改为公开发布时，重新进入待审；管理员不受影响
      if (update.visibility === 1 && me.role !== 1 && old.audit_status === 1 && old.visibility === 0) {
        update.audit_status = 0
      }
    }
    if (v.state !== undefined) {
      update.state = v.state === 0 ? 0 : 1
      // 草稿正式发布（state 0→1）：普通用户且公开可见时进入待审
      if (update.state === 1 && old.state === 0 && me.role !== 1) {
        const vis = update.visibility !== undefined ? update.visibility : old.visibility
        if (vis === 1) update.audit_status = 0
      }
    }
    // 空更新对象会触发 sql-escaper 同步抛异常（曾导致进程崩溃），提前拦下
    if (Object.keys(update).length === 0) { res.send({ code: 400, message: '没有可更新的字段' }); return }
    // 被驳回的公开笔记修改后重新进入审核（与 /updateArticle 既有规则对齐；
    // 2026-12-16 状态机测试发现新接口漏了这条，驳回后作者永远无法重新送审）
    if (me.role !== 1 && old.visibility === 1 && old.audit_status === 2) {
      update.audit_status = 0
      update.audit_reason = ''
    }
    // 2026-12-17 关闭设计缺口 D6：已过审的公开笔记被普通作者改动内容字段，
    // 重新进入待审（防"过审后偷换内容"）；管理员编辑不受限
    if (me.role !== 1 && old.state === 1 && old.visibility === 1 && old.audit_status === 1) {
      const contentTouched = ['title', 'content', 'introduce', 'cover', 'label'].some((k) => update[k] !== undefined)
      if (contentTouched) {
        update.audit_status = 0
        update.audit_reason = ''
      }
    }
    await dbModel.updateArticle(id, update)
    // 重新待审的笔记先从 RAG 索引撤下，通过后再回来
    if (update.audit_status === 0) aiIndex.removeArticleIndex(id)
    else aiIndex.indexArticle(id)
    res.send({ code: 200 })
  } catch (e) {
    console.error('updateNote error:', e)
    res.send({ code: 500, message: '保存失败' })
  }
}

// 删除笔记（仅作者或管理员）
exports.deleteNote = async (req, res) => {
  const me = currentUser(req)
  const id = req.body.articleId || req.body.id
  if (!id) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(id)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    if (rows[0].author_id !== me.uid && me.role !== 1) {
      res.send({ code: 403, message: '只能删除自己的笔记' }); return
    }
    await dbModel.deleteArticle(id)
    aiIndex.removeArticleIndex(id)
    res.send({ code: 200 })
  } catch (e) {
    console.error('deleteNote error:', e)
    res.send({ code: 500, message: '删除失败' })
  }
}

// 我的笔记列表（全部状态）
exports.myNotes = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  // filter='drafts' 只查草稿；默认只查已上架（草稿不进「我的笔记」列表）
  const filter = data.filter === 'drafts' ? 'drafts' : undefined
  // audit 审核状态筛选（0 审核中 / 1 已发布 / 2 已驳回），非法值按全部处理
  const audit = [0, 1, 2].includes(Number(data.audit)) ? Number(data.audit) : undefined
  await dbModel.myNotes(me.uid, data.pageSize, data.nowPage, data.searchTerm, filter, audit).then(async (list) => {
    const c = await dbModel.myNotesCount(me.uid, filter, audit)
    for (const n of list) { n.label = strToLabel(n.label) }
    res.send({ code: 200, data: { list, total: c[0].count } })
  }).catch((e) => {
    console.error('myNotes error:', e)
    res.send({ code: 500, message: '获取我的笔记失败' })
  })
}

// 笔记编辑数据（仅作者或管理员可取）
exports.noteForEdit = async (req, res) => {
  const me = currentUser(req)
  const id = req.body.articleId || req.body.id
  if (!id) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(id)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    if (rows[0].author_id !== me.uid && me.role !== 1) {
      res.send({ code: 403, message: '只能编辑自己的笔记' }); return
    }
    const note = rows[0]
    note.label = strToLabel(note.label)
    res.send({ code: 200, data: note })
  } catch (e) {
    res.send({ code: 500, message: '获取失败' })
  }
}

// 版本历史列表
exports.noteVersions = async (req, res) => {
  const me = currentUser(req)
  const id = req.body.articleId
  if (!id) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(id)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    if (rows[0].author_id !== me.uid && me.role !== 1) {
      res.send({ code: 403, message: '无权查看' }); return
    }
    const list = await dbModel.query2Raw('select id, version_no, title, content, source, moment from note_versions where article_id=? order by version_no desc', [id])
    res.send({ code: 200, data: { list } })
  } catch (e) {
    res.send({ code: 500, message: '获取版本失败' })
  }
}

// 回滚到历史版本（写入为新版本）
exports.noteRollback = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  if (!data.articleId || !data.versionNo) { res.send({ code: 400, message: '缺少参数' }); return }
  try {
    const rows = await dbModel.gainArticle(data.articleId)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    if (rows[0].author_id !== me.uid && me.role !== 1) {
      res.send({ code: 403, message: '无权操作' }); return
    }
    const v = await dbModel.query2Raw('select * from note_versions where article_id=? and version_no=?', [data.articleId, data.versionNo])
    if (v.length === 0) { res.send({ code: 404, message: '版本不存在' }); return }
    const old = rows[0]
    // 当前内容入历史
    const hist = await dbModel.query2Raw('select count(*) as c from note_versions where article_id=?', [data.articleId])
    await dbModel.query2Raw(
      'insert into note_versions (article_id, version_no, title, content, source, moment) values (?, ?, ?, ?, 0, ?)',
      [data.articleId, (hist[0].c || 0) + 1, old.title, old.content || '', nowStr()]
    )
    // 回滚
    await dbModel.updateArticle(data.articleId, { title: v[0].title, content: v[0].content })
    aiIndex.indexArticle(data.articleId)
    res.send({ code: 200 })
  } catch (e) {
    console.error('noteRollback error:', e)
    res.send({ code: 500, message: '回滚失败' })
  }
}

// ==================== 用户公开主页 ====================

exports.userProfile = async (req, res) => {
  const me = currentUser(req)
  const uid = req.body.uid
  if (!uid) { res.send({ code: 400, message: '缺少用户id' }); return }
  try {
    const info = await dbModel.userPublicInfo(uid)
    if (info.length === 0) { res.send({ code: 404, message: '用户不存在' }); return }
    const stats = await dbModel.followStats(uid)
    const notes = await dbModel.notesByAuthor(uid, false, 50, 1)
    const isSelf = Number(uid) === Number(me.uid)
    const follow = isSelf ? { length: 0 } : await dbModel.isFollowing(me.uid, uid)
    const noteCount = await dbModel.notesByAuthorCount(uid, false)
    const praiseTotal = await dbModel.praiseTotalByUser(uid)
    // 补当前访问者对每条笔记的点赞状态（主页笔记卡爱心高亮用，与 feed 同口径）
    for (const item of notes) {
      const p = await dbModel.praiseExists(me.uid, item.id)
      item.praised = p.length > 0
    }
    res.send({
      code: 200,
      data: {
        user: info[0],
        following_count: stats[0].following_count,
        follower_count: stats[0].follower_count,
        note_count: noteCount[0].count,
        praise_total: praiseTotal[0].count,
        notes,
        following: follow.length > 0,
        is_self: isSelf
      }
    })
  } catch (e) {
    console.error('userProfile error:', e)
    res.send({ code: 500, message: '获取用户主页失败' })
  }
}

// 个人主页页签数据：fav 收藏 / praised 赞过 / private 私密（仅本人）/ notes 公开笔记
exports.userProfileTab = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const uid = parseInt(data.uid, 10)
  const tab = typeof data.tab === 'string' ? data.tab : ''
  if (!uid) { res.send({ code: 400, message: '缺少用户id' }); return }
  if (!['fav', 'praised', 'private', 'notes'].includes(tab)) { res.send({ code: 400, message: '页签不合法' }); return }
  if (tab === 'private' && Number(uid) !== Number(me.uid)) {
    res.send({ code: 403, message: '私密笔记仅本人可见' }); return
  }
  try {
    let list = []
    let total = 0
    if (tab === 'fav') {
      list = await dbModel.favListPublic(uid, data.pageSize, data.nowPage)
      total = (await dbModel.favListPublicCount(uid))[0].count
    } else if (tab === 'praised') {
      list = await dbModel.praisedByUser(uid, data.pageSize, data.nowPage)
      total = (await dbModel.praisedCountByUser(uid))[0].count
    } else if (tab === 'private') {
      list = await dbModel.notesPrivateByUser(uid, data.pageSize, data.nowPage)
      total = (await dbModel.notesPrivateCount(uid))[0].count
    } else {
      list = await dbModel.notesByAuthor(uid, false, data.pageSize, data.nowPage)
      total = (await dbModel.notesByAuthorCount(uid, false))[0].count
    }
    // 补当前访问者对每条笔记的点赞状态（卡片爱心高亮用，与 feed 同口径）
    for (const item of list) {
      const p = await dbModel.praiseExists(me.uid, item.id)
      item.praised = p.length > 0
    }
    res.send({ code: 200, data: { list, total } })
  } catch (e) {
    console.error('userProfileTab error:', e)
    res.send({ code: 500, message: '获取列表失败' })
  }
}

// 置顶/取消置顶（toggle，限作者本人；置顶效果体现在个人主页笔记页签最前+角标）
// 上限：每人最多同时置顶 2 篇（张总 2026-12-15 定的规矩）
const TOP_LIMIT = 2
exports.noteTop = async (req, res) => {
  const me = currentUser(req)
  const articleId = parseInt(req.body.articleId, 10)
  if (!articleId) { res.send({ code: 400, message: '缺少笔记id' }); return }
  try {
    const rows = await dbModel.gainArticle(articleId)
    if (rows.length === 0) { res.send({ code: 404, message: '笔记不存在' }); return }
    if (Number(rows[0].author_id) !== Number(me.uid)) { res.send({ code: 403, message: '只能置顶自己的笔记' }); return }
    const next = rows[0].top ? 0 : 1
    if (next === 1) {
      const topped = await dbModel.topCountByUser(me.uid)
      if (topped[0].count >= TOP_LIMIT) {
        res.send({ code: 400, message: `最多置顶 ${TOP_LIMIT} 篇笔记，先取消一篇再置顶新的` })
        return
      }
    }
    await dbModel.setNoteTop(articleId, next)
    res.send({ code: 200, data: { top: next } })
  } catch (e) {
    console.error('noteTop error:', e)
    res.send({ code: 500, message: '置顶操作失败' })
  }
}

// 某作者收到的赞/收藏明细（主页「获赞」点击弹窗；与主页数据一样公开可查）
exports.praiseReceived = async (req, res) => {
  const uid = parseInt(req.body.uid, 10)
  if (!uid) { res.send({ code: 400, message: '缺少用户id' }); return }
  try {
    const list = await dbModel.praiseReceivedByUser(uid, req.body.pageSize, req.body.nowPage)
    const total = await dbModel.praiseReceivedCount(uid)
    res.send({ code: 200, data: { list, total: total[0].count } })
  } catch (e) {
    console.error('praiseReceived error:', e)
    res.send({ code: 500, message: '获取获赞明细失败' })
  }
}

// ==================== 私信（点对点） ====================

// 会话列表（按对方归并，带最后一条与未读数）
exports.dmConversations = async (req, res) => {
  const me = currentUser(req)
  try {
    const rows = await dbModel.dmAllByUser(me.uid)
    const convMap = {}
    for (const m of rows) {
      const otherId = String(m.user_id) === String(me.uid) ? m.to_id : Number(m.user_id)
      if (!convMap[otherId]) {
        convMap[otherId] = { uid: otherId, last: m, unread: 0, moment: m.moment }
      }
      if (String(m.user_id) !== String(me.uid) && m.isread === 0) {
        convMap[otherId].unread += 1
      }
      // 保持最后一条为最新
      if (Number(m.id) > Number(convMap[otherId].last.id)) {
        convMap[otherId].last = m
        convMap[otherId].moment = m.moment
      }
    }
    const list = Object.values(convMap)
    // 补全对方昵称头像
    for (const conv of list) {
      const u = await dbModel.dmSenderInfo(conv.uid)
      conv.nickname = u.length > 0 ? (u[0].nickname || u[0].name) : '用户' + conv.uid
      conv.avatar = u.length > 0 ? u[0].avatar : ''
    }
    list.sort((a, b) => (a.last.id < b.last.id ? 1 : -1))
    res.send({ code: 200, data: { list } })
  } catch (e) {
    console.error('dmConversations error:', e)
    res.send({ code: 500, message: '获取会话失败' })
  }
}

function otherUidOf(m, myUid) {
  return String(m.user_id) === String(myUid) ? m.to_id : m.user_id
}

// 与某人的聊天记录（自动标记对方发来的为已读）
exports.dmChat = async (req, res) => {
  const me = currentUser(req)
  const otherUid = req.body.uid
  if (!otherUid) { res.send({ code: 400, message: '缺少对方id' }); return }
  try {
    const list = await dbModel.dmHistory(me.uid, otherUid, req.body.pageSize || 50, req.body.nowPage || 1)
    await dbModel.dmMarkRead(otherUid, me.uid)
    const unread = await dbModel.dmUnreadCount(me.uid)
    const u = await dbModel.dmSenderInfo(otherUid)
    res.send({
      code: 200,
      data: {
        list: list.reverse(), // 时间正序展示
        unread_total: unread[0].count,
        other: u.length > 0 ? { id: u[0].id, nickname: u[0].nickname || u[0].name, avatar: u[0].avatar } : null
      }
    })
  } catch (e) {
    console.error('dmChat error:', e)
    res.send({ code: 500, message: '获取聊天记录失败' })
  }
}

// 发送私信
exports.dmSend = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const content = (data.content || '').trim()
  if (!data.toId || !content) { res.send({ code: 400, message: '缺少内容' }); return }
  if (content.length > 100) { res.send({ code: 400, message: '私信最多100字' }); return }
  if (Number(data.toId) === me.uid) { res.send({ code: 400, message: '不能给自己发私信' }); return }
  try {
    const u = await dbModel.dmSenderInfo(data.toId)
    if (u.length === 0) { res.send({ code: 404, message: '对方不存在' }); return }
    const userInfo = await dbModel.getUserInfo(me.uid)
    const name = (userInfo[0] && (userInfo[0].nickname || userInfo[0].name)) || me.name
    await dbModel.sendDm(me.uid, name, data.toId, content, nowStr())
    res.send({ code: 200 })
  } catch (e) {
    console.error('dmSend error:', e)
    res.send({ code: 500, message: '发送失败' })
  }
}

// 未读私信数
exports.dmUnread = async (req, res) => {
  const me = currentUser(req)
  await dbModel.dmUnreadCount(me.uid).then((r) => {
    res.send({ code: 200, data: r[0].count })
  })
}

// ==================== 站内通知 ====================

// 页签 → 通知类型映射：设计稿四个页签「全部/评论/点赞/私信」，
// 收藏通知归进「点赞」页签（展示文案区分「赞了/收藏了」），私信页签走会话接口不进 notice 表
const NOTICE_TAB_TYPES = { '': [], comment: ['comment', 'reply'], praise: ['praise', 'collect'] }
const noticeTypesOf = (tab) => NOTICE_TAB_TYPES[tab] || null

// 通知分页列表（tab: ''=全部 / comment / praise）
exports.noticeList = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const tab = typeof data.tab === 'string' ? data.tab : ''
  const types = noticeTypesOf(tab)
  if (!types) { res.send({ code: 400, message: '页签不合法' }); return }
  try {
    const list = await dbModel.noticePage(me.uid, types, data.pageSize, data.nowPage)
    const c = await dbModel.noticeCount(me.uid, types)
    res.send({ code: 200, data: { list, total: c[0].count } })
  } catch (e) {
    console.error('noticeList error:', e)
    res.send({ code: 500, message: '获取通知失败' })
  }
}

// 未读数：站内通知按页签归并 + 私信未读（侧栏红点/页签徽标共用）
exports.noticeUnread = async (req, res) => {
  const me = currentUser(req)
  try {
    const rows = await dbModel.noticeUnreadCount(me.uid)
    const byType = {}
    for (const r of rows) byType[r.type] = r.count
    const dm = await dbModel.dmUnreadCount(me.uid)
    const comment = (byType.comment || 0) + (byType.reply || 0)
    const praise = (byType.praise || 0) + (byType.collect || 0)
    const follow = byType.follow || 0
    res.send({
      code: 200,
      data: { comment, praise, follow, dm: dm[0].count, total: comment + praise + follow + dm[0].count }
    })
  } catch (e) {
    console.error('noticeUnread error:', e)
    res.send({ code: 500, message: '获取未读数失败' })
  }
}

// 单条已读（点进笔记前调用）
exports.noticeRead = async (req, res) => {
  const me = currentUser(req)
  const id = parseInt(req.body.id, 10)
  if (!id) { res.send({ code: 400, message: '缺少通知id' }); return }
  await dbModel.noticeMarkRead(me.uid, id)
  res.send({ code: 200, data: {} })
}

// 全部已读（tab 非空时只清该页签的类型）
exports.noticeReadAll = async (req, res) => {
  const me = currentUser(req)
  const tab = typeof req.body.tab === 'string' ? req.body.tab : ''
  const types = noticeTypesOf(tab)
  if (!types) { res.send({ code: 400, message: '页签不合法' }); return }
  await dbModel.noticeMarkAllRead(me.uid, types)
  res.send({ code: 200, data: {} })
}

// ==================== 账号数据档案 ====================

// 保存档案（人工确认后的正式入库，或 AI 预填草稿；传 id 则为编辑已有记录）
exports.archiveSave = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  if (!data.archive_date) { res.send({ code: 400, message: '缺少数据日期' }); return }
  try {
    if (data.id) {
      const r = await dbModel.updateArchive(parseInt(data.id, 10), me.uid, {
        platform: data.platform || 'xiaohongshu',
        archive_date: data.archive_date,
        followers: data.followers ?? null,
        likes_favorites: data.likes_favorites ?? null,
        notes_count: data.notes_count ?? null,
      })
      if (r.affectedRows === 0) { res.send({ code: 404, message: '记录不存在' }); return }
      res.send({ code: 200, data: { id: parseInt(data.id, 10) } })
      return
    }
    const result = await dbModel.addArchive({
      user_id: me.uid,
      platform: data.platform || 'xiaohongshu',
      archive_date: data.archive_date,
      followers: data.followers ?? null,
      likes_favorites: data.likes_favorites ?? null,
      notes_count: data.notes_count ?? null,
      screenshot: data.screenshot || '',
      extra: data.extra ? JSON.stringify(data.extra) : null,
      confirmed: data.confirmed ? 1 : 0,
      moment: nowStr()
    })
    res.send({ code: 200, data: { id: result.insertId } })
  } catch (e) {
    console.error('archiveSave error:', e)
    res.send({ code: 500, message: '保存失败' })
  }
}

// 数据管理页（分页 + 平台筛选 + 搜索）
exports.archivePage = async (req, res) => {
  const me = currentUser(req)
  const data = req.body
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(data.startDate || '') ? data.startDate : ''
  try {
    const list = await dbModel.archivePage(me.uid, data.platform || '', data.search || '', startDate, data.pageSize, data.nowPage)
    const c = await dbModel.archivePageCount(me.uid, data.platform || '', data.search || '', startDate)
    for (const a of list) {
      if (a.extra && typeof a.extra === 'string') {
        try { a.extra = JSON.parse(a.extra) } catch { a.extra = null }
      }
    }
    res.send({ code: 200, data: { list, total: c[0].count } })
  } catch (e) {
    console.error('archivePage error:', e)
    res.send({ code: 500, message: '获取档案失败' })
  }
}

// 本平台实时统计（系统统计来源：粉丝/获赞与收藏/笔记数）
exports.archiveLocal = async (req, res) => {
  const me = currentUser(req)
  try {
    const rows = await dbModel.archiveLocalStats(me.uid)
    const s = rows[0] || {}
    res.send({
      code: 200,
      data: {
        platform: 'local',
        archive_date: nowStr().slice(0, 10),
        followers: s.followers || 0,
        likes_favorites: (s.praise_total || 0) + (s.fav_total || 0),
        notes_count: s.notes_count || 0,
      },
    })
  } catch (e) {
    console.error('archiveLocal error:', e)
    res.send({ code: 500, message: '统计失败' })
  }
}

// 确认草稿
exports.archiveConfirm = async (req, res) => {
  const me = currentUser(req)
  await dbModel.confirmArchive(req.body.id, me.uid).then((r) => {
    res.send({ code: 200, data: r.affectedRows })
  }).catch(() => res.send({ code: 500, message: '确认失败' }))
}

// 删除档案
exports.archiveDelete = async (req, res) => {
  const me = currentUser(req)
  await dbModel.deleteArchive(req.body.id, me.uid).then(() => {
    res.send({ code: 200 })
  }).catch(() => res.send({ code: 500, message: '删除失败' }))
}

// 我的档案（含趋势数据）
exports.archiveList = async (req, res) => {
  const me = currentUser(req)
  await dbModel.archiveList(me.uid, req.body.platform).then((list) => {
    for (const a of list) {
      if (a.extra && typeof a.extra === 'string') {
        try { a.extra = JSON.parse(a.extra) } catch { a.extra = null }
      }
    }
    res.send({ code: 200, data: { list } })
  }).catch(() => res.send({ code: 500, message: '获取档案失败' }))
}

// ==================== 智谱视觉截图识别 ====================

// 调智谱多模态接口识别截图（ZHIPU_API_KEY 在 .env）
// 走 GLM Coding Plan 的 Responses API（/api/v1/responses）+ glm-5.3-flash：
// 本机 key 的普通 chat/completions 套餐已到期（429），Responses 口可用且支持 base64 图片输入
function callZhipuVision(imageBase64, ext) {
  const key = process.env.ZHIPU_API_KEY
  if (!key) return Promise.reject(new Error('ZHIPU_API_KEY 未配置'))
  const payload = JSON.stringify({
    model: process.env.ZHIPU_MODEL || 'glm-5.3-flash',
    input: [{
      role: 'user',
      content: [
        { type: 'input_image', image_url: `data:image/${ext};base64,${imageBase64}` },
        { type: 'input_text', text: '这是一张内容平台创作者中心的数据截图。请识别并只输出一个JSON对象（不要输出其他任何文字），字段：platform(截图来自哪个平台,只填xiaohongshu/douyin/bilibili之一,根据页面标题、logo、UI风格判断,实在看不出填null), followers(粉丝数,数字), likes_favorites(获赞与收藏,数字), notes_count(笔记数,数字)。如果截图中看不到某项，对应字段填null。' }
      ]
    }],
    max_output_tokens: 1024
  })
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'open.bigmodel.cn',
      path: '/api/v1/responses',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`,
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 60000
    }, (resp) => {
      let buf = ''
      resp.on('data', (c) => { buf += c })
      resp.on('end', () => {
        try {
          const j = JSON.parse(buf)
          resolve(j)
        } catch (e) { reject(new Error('响应解析失败: ' + buf.slice(0, 200))) }
      })
    })
    req.on('timeout', () => { req.destroy(new Error('请求超时')) })
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
}

// Responses API 返回结构：output[].content[]，只取 output_text（跳过 reasoning_text）
function extractResponseText(j) {
  if (!j || !Array.isArray(j.output)) return ''
  return j.output
    .flatMap(o => Array.isArray(o.content) ? o.content : [])
    .filter(c => c && c.type === 'output_text')
    .map(c => c.text || '')
    .join('')
}

// 识别截图：上传的临时文件 → base64 → GLM-4V → 返回预填 JSON（不入库，人工确认后再保存）
exports.archiveRecognize = async (req, res) => {
  const file = req.file
  if (!file) { res.send({ code: 400, message: '缺少截图文件' }); return }
  const fs = require('fs')
  const path = require('path')
  try {
    const ext = (file.originalname.split('.').pop() || 'png').toLowerCase()
    const allowed = ['png', 'jpg', 'jpeg', 'webp']
    if (!allowed.includes(ext)) { res.send({ code: 400, message: '仅支持 png/jpg/jpeg/webp' }); return }
    const b64 = fs.readFileSync(file.path).toString('base64')
    const raw = await callZhipuVision(b64, ext === 'jpg' ? 'jpeg' : ext)
    const content = extractResponseText(raw)
    // 从回复中抠出 JSON
    let parsed = null
    const m = content.match(/\{[\s\S]*\}/)
    if (m) { try { parsed = JSON.parse(m[0]) } catch { parsed = null } }
    if (!parsed) {
      res.send({ code: 500, message: '识别失败，请重试或手动填写' })
      return
    }
    const num = (v) => {
      if (v === null || v === undefined) return null
      const n = Number(String(v).replace(/[^\d.]/g, ''))
      return isNaN(n) ? null : Math.round(n)
    }
    // 2026-12-15 第八轮：平台由大模型看截图判断（UI 特征），白名单校验防模型乱填
    const platform = ['xiaohongshu', 'douyin', 'bilibili'].includes(parsed.platform) ? parsed.platform : null
    res.send({
      code: 200,
      data: {
        platform,
        followers: num(parsed.followers),
        likes_favorites: num(parsed.likes_favorites),
        notes_count: num(parsed.notes_count),
        screenshot: '/files/' + file.filename,
        raw_text: content
      }
    })
  } catch (e) {
    console.error('archiveRecognize error:', e)
    res.send({ code: 500, message: '识别失败：' + e.message })
  }
}
