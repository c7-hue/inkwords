const dbModel = require('../model/db_model')
const jwt = require('../lib/jwt')
const mkdir = require('../lib/mkdir')
const aiIndex = require('../lib/aiIndex')
const bcrypt = require('bcryptjs')
const { recordFail, clearFails } = require('../lib/rateLimit')
const { nowStr, toMomentStr } = require('../lib/util')

// 当前登录用户（全局 auth 中间件已验过 token）；uid/role 统一成数字，便于和数据库数值比较
const me = (req) => {
  const info = jwt.verifyToken(req.authToken) || {}
  info.uid = Number(info.uid)
  info.role = Number(info.role)
  return info
}
const isAdmin = (user) => user && user.role === 1

// 归属校验：本人或管理员放行，否则回 403 并返回 false
const allowOwner = (res, user, ownerId) => {
  if (isAdmin(user) || Number(ownerId) === Number(user.uid)) return true
  res.send({ code: 403, message: '无权操作他人的内容' })
  return false
}

// 评论操作权限：评论作者、笔记作者或管理员
const allowComment = (res, user, comment) => {
  if (isAdmin(user) || Number(comment.user_id) === Number(user.uid)) return true
  return allowOwner(res, user, comment.article_author_id)
}

const toInt = (v) => {
  const n = Number.parseInt(v, 10)
  return Number.isSafeInteger(n) ? n : 0
}

// 字节数转可读大小
const formatSize = (bytes) => {
  if (bytes < 1024) return bytes + 'B'
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024 * 100) / 100 + 'KB'
  if (bytes < 1024 * 1024 * 1024) return Math.round(bytes / 1024 / 1024 * 100) / 100 + 'MB'
  return Math.round(bytes / 1024 / 1024 / 1024 * 100) / 100 + 'GB'
}

// 是否已有注册用户
exports.isRegister = async (req, res) => {
  const result = await dbModel.isRegister()
  res.send({ code: result[0].count > 0 ? 200 : 401 })
}

// 用户注册：首个注册的账号自动成为管理员（全新部署时用来初始化管理员），其余均为普通用户
exports.register = async (req, res) => {
  const data = req.body
  const name = (data.name || '').trim()
  const psw = data.password || data.psw
  const nickname = (data.nickname || '').trim() || name
  // 参数校验
  if (!name || !psw) {
    res.send({ code: 400, message: '请填写账号和密码' })
    return
  }
  if (name.length > 50 || psw.length < 6 || psw.length > 50) {
    res.send({ code: 400, message: '账号不超过50字符，密码长度6-50位' })
    return
  }
  // 边界值测试发现：昵称超 50 字（users.nickname 列宽）会直接漏到 SQL 层报 500
  if (nickname.length > 50) {
    res.send({ code: 400, message: '昵称不超过50字符' })
    return
  }
  try {
    const exists = await dbModel.login(name)
    if (exists.length > 0) {
      res.send({ code: 400, message: '用户名已被占用' })
      return
    }
    const total = await dbModel.isRegister()
    const role = total[0].count === 0 ? 1 : 0
    const hash = bcrypt.hashSync(psw, 10)
    const result = await dbModel.insertUserV2({
      name,
      nickname,
      password_hash: hash,
      bio: '',
      role,
      moment: nowStr(),
    })
    const token = jwt.generateToken(name, result.insertId, role)
    res.send({
      code: 200,
      message: '注册成功',
      data: { id: result.insertId, name, nickname, role, token },
    })
  } catch (error) {
    console.error('注册失败，错误：', error.message)
    res.send({ code: 500, message: '注册失败，请稍后重试' })
  }
}

// 用户登录（password_hash 走 bcrypt 校验；无哈希的老号走明文兼容）
exports.login = async (req, res) => {
  const data = req.body
  const psw = data.psw || data.password
  try {
    const result = await dbModel.login(data.name)
    if (result.length === 0) {
      recordFail(req)
      res.send({ code: 401, data: {}, message: '用户不存在' })
      return
    }
    const user = result[0]
    // 封禁检查
    if (user.status === 0) {
      res.send({ code: 403, data: {}, message: '账号已被封禁，请联系管理员' })
      return
    }
    const ok = user.password_hash ? bcrypt.compareSync(psw, user.password_hash) : psw === user.password
    if (ok) {
      clearFails(req)
      res.send({
        code: 200,
        data: {
          id: user.id,
          name: user.name,
          nickname: user.nickname || '',
          avatar: user.avatar || '',
          role: user.role,
          token: jwt.generateToken(user.name, user.id, user.role),
        },
      })
    } else {
      recordFail(req)
      res.send({ code: 400, data: {}, message: '密码错误' })
    }
  } catch (error) {
    console.error('登录失败，错误：', error.message)
    res.send({ code: 500, data: {}, message: '登录失败，请稍后重试' })
  }
}

// 修改密码：校验原密码（哈希 / 旧明文兼容），新密码哈希入库并清掉旧明文
exports.changePassword = async (req, res) => {
  const user = me(req)
  const oldPsw = String(req.body.oldPsw || '')
  const newPsw = String(req.body.newPsw || '')
  if (!oldPsw) {
    res.send({ code: 400, message: '请输入原密码' })
    return
  }
  if (newPsw.length < 6 || newPsw.length > 50) {
    res.send({ code: 400, message: '新密码长度6-50位' })
    return
  }
  try {
    const rows = await dbModel.userSecretById(user.uid)
    if (!rows.length) {
      res.send({ code: 404, message: '用户不存在' })
      return
    }
    const u = rows[0]
    const ok = u.password_hash ? bcrypt.compareSync(oldPsw, u.password_hash) : oldPsw === u.password
    if (!ok) {
      res.send({ code: 400, message: '原密码不正确' })
      return
    }
    await dbModel.updateUserPassword(user.uid, bcrypt.hashSync(newPsw, 10))
    res.send({ code: 200, message: '密码已修改' })
  } catch (error) {
    console.error('changePassword error:', error.message)
    res.send({ code: 500, message: '修改失败，请稍后重试' })
  }
}

// 获取用户资料
exports.getUserInfo = async (req, res) => {
  const user = me(req)
  try {
    const result = await dbModel.getUserInfo(user.uid)
    if (result.length === 0) {
      res.send({ code: 400, message: '用户不存在' })
      return
    }
    const u = result[0]
    res.send({
      code: 200,
      data: {
        id: u.id,
        name: u.name,
        nickname: u.nickname || '',
        avatar: u.avatar || '',
        banner: u.banner || '',
        email: u.email || '',
        bio: u.bio || '',
        role: u.role,
        status: u.status,
        moment: u.moment,
      },
    })
  } catch (error) {
    res.send({ code: 500, message: '获取用户资料失败' })
  }
}

// 修改用户资料（头像/昵称/邮箱/简介，不涉及登录账号）
exports.updateUserInfo = async (req, res) => {
  const data = req.body
  const user = me(req)
  try {
    const result = await dbModel.getUserInfo(user.uid)
    if (result.length === 0) {
      res.send({ code: 400, message: '用户不存在' })
      return
    }
    const old = result[0]
    const update = {}
    // 昵称：允许传空字符串（清空昵称，展示时回退账号名）
    if (typeof data.nickname === 'string') {
      const nickname = data.nickname.trim()
      if (nickname.length > 20) { res.send({ code: 400, message: '昵称不超过20字' }); return }
      update.nickname = nickname
    }
    // 头像：存文件名，允许传空字符串（清空头像）
    if (typeof data.avatar === 'string') update.avatar = data.avatar.trim()
    // 主页背景图：存文件名，允许传空字符串（恢复默认渐变）
    if (typeof data.banner === 'string') update.banner = data.banner.trim()
    // 邮箱：允许传空字符串
    if (typeof data.email === 'string') {
      const email = data.email.trim()
      if (email && !/^[\w.-]+@[\w-]+(\.[\w-]+)+$/.test(email)) { res.send({ code: 400, message: '邮箱格式不正确' }); return }
      update.email = email
    }
    // 个人简介：允许传空字符串
    if (typeof data.bio === 'string') {
      const bio = data.bio.trim()
      if (bio.length > 200) { res.send({ code: 400, message: '简介不超过200字' }); return }
      update.bio = bio
    }
    if (Object.keys(update).length === 0) {
      res.send({ code: 400, message: '没有需要修改的内容' })
      return
    }
    await dbModel.updateUserInfo({ id: old.id, data: update })
    res.send({
      code: 200,
      message: '修改成功',
      data: {
        id: old.id,
        name: old.name,
        nickname: update.nickname !== undefined ? update.nickname : (old.nickname || ''),
        avatar: update.avatar !== undefined ? update.avatar : (old.avatar || ''),
        banner: update.banner !== undefined ? update.banner : (old.banner || ''),
        email: update.email !== undefined ? update.email : (old.email || ''),
        bio: update.bio !== undefined ? update.bio : (old.bio || ''),
        role: old.role,
      },
    })
  } catch (error) {
    res.send({ code: 500, message: '修改用户资料失败' })
  }
}

// 获取评论：管理员看全站；普通用户只看自己笔记下的评论
exports.getComment = async (req, res) => {
  const user = me(req)
  const data = req.body
  try {
    const result = await dbModel.getCommentPage(data.pageSize, data.nowPage, user.uid, isAdmin(user))
    let count = -1
    if (data.count) count = (await dbModel.commentCountScoped(user.uid, isAdmin(user)))[0].count
    // 前端按 article.id / article.title 展示评论所属笔记
    for (const item of result) {
      item.article = item.article_title ? { id: item.article_id, title: item.article_title } : { id: -1 }
    }
    res.send({ code: 200, data: { count, result } })
  } catch (error) {
    console.error('getComment error:', error.message)
    res.send({ code: 500, message: '获取评论失败' })
  }
}

// 评论标为已读：仅评论作者、笔记作者或管理员
exports.commentIsread = async (req, res) => {
  try {
    const rows = await dbModel.commentById(req.body.id)
    if (rows.length === 0) { res.send({ code: 404, message: '评论不存在' }); return }
    if (!allowComment(res, me(req), rows[0])) return
    await dbModel.commentIsread(rows[0].id)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 500, message: '操作失败' })
  }
}

// 删除评论：仅评论作者、笔记作者或管理员
exports.deleteComment = async (req, res) => {
  try {
    const rows = await dbModel.commentById(req.body.id)
    if (rows.length === 0) { res.send({ code: 404, message: '评论不存在' }); return }
    if (!allowComment(res, me(req), rows[0])) return
    await dbModel.deleteComment(rows[0].id)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 500, message: '删除失败' })
  }
}

// 获取笔记/图库列表（只返回当前用户自己的内容）
exports.getArticle = async (req, res) => {
  const user = me(req)
  const data = req.body
  const filters = {
    state: data.state,
    subsetId: data.subsetId,
    searchTerm: data.searchTerm ?? data.serchTerm,
    labelId: data.labelId,
    classify: Number(data.classify) === 1 ? 1 : 0,
    uid: user.uid,
  }
  try {
    const result = await dbModel.getArticlePage(data.pageSize, data.nowPage, filters)
    let count = -1
    if (data.count) count = (await dbModel.articleCount(filters))[0].count
    for (const item of result) {
      item.comment = (await dbModel.commentCount(item.id, -1))[0].count
      item.praise = (await dbModel.praiseCount(item.id, -1))[0].count
      item.label = item.label ? String(item.label).split(',').filter((s) => s) : []
      item.subsetId = item.subset_id ?? 0
    }
    res.send({ code: 200, data: { count, result } })
  } catch (error) {
    console.error('getArticle error:', error.message)
    res.send({ code: 500, message: '获取失败' })
  }
}

// 取笔记并校验归属（不存在回 404，非本人且非管理员回 403）
const ownArticle = async (req, res) => {
  const body = req.body || {}
  const id = body.articleId || (body.value && body.value.id) || body.id
  const rows = id ? await dbModel.articleOwner(id) : []
  if (!rows || rows.length === 0) {
    res.send({ code: 404, message: '内容不存在' })
    return null
  }
  return allowOwner(res, me(req), rows[0].author_id) ? rows[0] : null
}

// 修改笔记发布状态
exports.changeArticleState = async (req, res) => {
  try {
    const article = await ownArticle(req, res)
    if (!article) return
    await dbModel.changeArticleState(article.id, Number(req.body.state) === 1 ? 1 : 0)
    aiIndex.indexArticle(article.id)
    res.send({ code: 200 })
  } catch (error) {
    console.error('changeArticleState error:', error.message)
    res.send({ code: 500, message: '操作失败' })
  }
}

// 删除笔记
exports.deleteArticle = async (req, res) => {
  try {
    const article = await ownArticle(req, res)
    if (!article) return
    await dbModel.deleteArticle(article.id)
    aiIndex.removeArticleIndex(article.id)
    res.send({ code: 200 })
  } catch (error) {
    console.error('deleteArticle error:', error.message)
    res.send({ code: 400, message: error.message })
  }
}

// 当前用户笔记各状态的数量（分组栏的 未发布/已发布 筛选用）
exports.articleState = async (req, res) => {
  const user = me(req)
  const unpublish = await dbModel.articleCount({ state: 0, subsetId: -1, classify: 0, uid: user.uid })
  const publish = await dbModel.articleCount({ state: 1, subsetId: -1, classify: 0, uid: user.uid })
  res.send({
    code: 200,
    data: [
      { id: 0, name: '未发布', value: unpublish[0].count },
      { id: 1, name: '已发布', value: publish[0].count },
    ],
  })
}

// 获取当前用户的分组及各组数量（classify 0 笔记 / 1 图库 / 2 文件）
// 2026-12-15 张总验收：个人主页合集条支持传 uid 查看他人合集（他人视角只统计公开笔记）
exports.subset = async (req, res) => {
  const user = me(req)
  const classify = [0, 1, 2].includes(Number(req.body.classify)) ? Number(req.body.classify) : 0
  const viewUid = toInt(req.body.uid) > 0 ? toInt(req.body.uid) : user.uid
  const publicOnly = viewUid !== user.uid // 看别人主页：不透出私密/待审核内容
  const countOf = async (subsetId) => (classify === 2
    ? (await dbModel.fileCount(subsetId, user.uid))[0].count
    : (await dbModel.articleCount({ state: -1, subsetId, classify, uid: viewUid, publicOnly }))[0].count)
  try {
    const result = await dbModel.getSubset(classify, viewUid)
    const list = []
    for (const s of result) {
      const item = { id: s.id, name: s.subset_name, value: await countOf(s.id), moment: s.moment }
      // 笔记合集卡片：带前 3 篇笔记封面做拼图，更新时间为合集内最新笔记时间
      if (classify === 0) {
        const rows = await dbModel.subsetCovers(s.id, publicOnly)
        item.covers = rows.map((r) => r.cover).filter(Boolean)
        item.latest = rows.length ? rows[0].moment : s.moment
      }
      list.push(item)
    }
    // “未分类”数量：不在任何一个已有分组里
    const ids = result.map((s) => s.id)
    const uncategorized = ids.length ? await countOf(ids.join(',')) : await countOf(-1)
    res.send({ code: 200, data: { count: await countOf(-1), uncategorized, list } })
  } catch (error) {
    console.error('subset error:', error.message)
    res.send({ code: 500, message: '获取分组失败' })
  }
}

// 新建分组（归属当前用户）
exports.addSubset = async (req, res) => {
  const user = me(req)
  const v = req.body.value || {}
  const classify = [0, 1, 2].includes(Number(v.classify)) ? Number(v.classify) : 0
  const subsetName = String(v.subset_name || '').trim()
  if (!subsetName) { res.send({ code: 400, message: '请输入分组名称' }); return }
  if (subsetName.length > 20) { res.send({ code: 400, message: '分组名称不超过20字' }); return }
  try {
    const exists = await dbModel.getSubset(classify, user.uid)
    if (exists.some((s) => s.subset_name === subsetName)) { res.send({ code: 400, message: '已有同名分组' }); return }
    const result = await dbModel.addSubset({ classify, subset_name: subsetName, user_id: user.uid, moment: nowStr() })
    res.send({ code: 200, data: result.insertId })
  } catch (error) {
    console.error('addSubset error:', error.message)
    res.send({ code: 500, message: '新建分组失败' })
  }
}

// 取分组并校验归属（早期公共分组没有归属，只有管理员能改）
const ownSubset = async (req, res) => {
  const rows = await dbModel.subsetById(req.body.subsetId)
  if (!rows || rows.length === 0) {
    res.send({ code: 404, message: '分组不存在' })
    return null
  }
  const ownerId = rows[0].user_id === null ? (isAdmin(me(req)) ? me(req).uid : -1) : rows[0].user_id
  return allowOwner(res, me(req), ownerId) ? rows[0] : null
}

// 修改分组名称
exports.updateSubset = async (req, res) => {
  const subsetName = String(req.body.subsetName || '').trim()
  if (!subsetName) { res.send({ code: 400, message: '请输入分组名称' }); return }
  try {
    const subset = await ownSubset(req, res)
    if (!subset) return
    await dbModel.updateSubset(subset.id, subsetName)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 500, message: '修改失败' })
  }
}

// 删除分组（组内内容回到未分类）
exports.deleteSubset = async (req, res) => {
  try {
    const subset = await ownSubset(req, res)
    if (!subset) return
    await dbModel.deleteSubset(subset.id, subset.classify)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 500, message: '删除失败' })
  }
}

// 获取标签（全站共用）
exports.Label = async (req, res) => {
  await dbModel.Label().then((result) => {
    res.send({ code: 200, data: result })
  })
}

// 新建标签（仅管理员）
exports.addLabel = async (req, res) => {
  const v = req.body.value || {}
  const name = String(v.label_name || '').trim()
  if (!name) { res.send({ code: 400, message: '请输入标签名称' }); return }
  if (name.length > 20) { res.send({ code: 400, message: '标签名称不超过20字' }); return }
  try {
    const exists = await dbModel.Label()
    if (exists.some((l) => l.label_name === name)) { res.send({ code: 400, message: '标签已存在' }); return }
    const result = await dbModel.addLabel({ label_name: name, moment: nowStr() })
    res.send({ code: 200, data: result.insertId })
  } catch (error) {
    res.send({ code: 500, message: '新建标签失败' })
  }
}

// 删除标签（仅管理员）
exports.deleteLabel = async (req, res) => {
  try {
    await dbModel.deleteLabel(req.body.labelId)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 500, message: '删除失败' })
  }
}

// 获取文件（只返回当前用户上传的）
exports.getFile = async (req, res) => {
  const user = me(req)
  const data = req.body
  try {
    const list = await dbModel.getFilePage(data.pageSize, data.nowPage, data.subsetId, user.uid)
    let count = -1
    if (data.count) count = (await dbModel.fileCount(data.subsetId, user.uid))[0].count
    res.send({ code: 200, data: { count, list } })
  } catch (error) {
    res.send({ code: 500, message: '获取文件失败' })
  }
}

// 移动文件到分组（仅上传者或管理员）
exports.removeFile = async (req, res) => {
  const user = me(req)
  try {
    const rows = await dbModel.fileByIds(req.body.id ?? req.body.fileId)
    if (rows.length === 0) { res.send({ code: 404, message: '文件不存在' }); return }
    for (const f of rows) {
      if (!allowOwner(res, user, f.user_id)) return
    }
    await dbModel.removeFile(rows.map((f) => f.id), toInt(req.body.subsetId), isAdmin(user) ? null : user.uid)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 400, message: error.message })
  }
}

// 获取随笔（只返回当前用户自己的）
exports.getDiaryPage = async (req, res) => {
  const user = me(req)
  const data = req.body
  try {
    const list = await dbModel.getDiaryPage(data.pageSize, data.nowPage, data.searchTerm, user.uid)
    let count = -1
    if (data.count) count = (await dbModel.diaryCount(data.searchTerm, user.uid))[0].count
    res.send({ code: 200, data: { count, list } })
  } catch (error) {
    res.send({ code: 500, message: '获取随笔失败' })
  }
}

// 删除随笔
exports.deleteDiary = async (req, res) => {
  const user = me(req)
  const id = req.body.diaryId
  if (!id) { res.send({ code: 400, message: '缺少日记ID' }); return }
  try {
    const rows = await dbModel.diaryById(id)
    if (rows.length === 0) { res.send({ code: 404, message: '随笔不存在' }); return }
    if (!allowOwner(res, user, rows[0].user_id)) return
    await dbModel.deleteDiary(id, isAdmin(user) ? null : user.uid)
    res.send({ code: 200 })
  } catch (error) {
    res.send({ code: 500, message: '删除失败' })
  }
}

// 新建笔记/图库（旧版编辑器入口；社区写作走 /createNote）
// 普通用户的笔记发布后进入审核；图库不进社区流直接通过；管理员直接通过
exports.createArticle = async (req, res) => {
  const user = me(req)
  const reqData = req.body
  const title = String(reqData.title || '').trim()
  if (!title) { res.send({ code: 400, message: '请填写标题' }); return }
  const classify = Number(reqData.classify) === 1 ? 1 : 0
  try {
    const label = Array.isArray(reqData.label) ? reqData.label.map((s) => String(s).trim()).filter((s) => s) : []
    const data = {
      author_id: user.uid,
      title,
      subset_id: toInt(reqData.subset_id),
      classify,
      label: label.join(','),
      introduce: reqData.introduce || '',
      cover: reqData.cover || '',
      state: Number(reqData.state) === 1 ? 1 : 0,
      content: reqData.content || '',
      visibility: 1,
      audit_status: classify === 1 || isAdmin(user) ? 1 : 0,
      moment: nowStr(),
    }
    const result = await dbModel.createArticle(data)
    aiIndex.indexArticle(result.insertId)
    res.send({ code: 200, data: result.insertId })
  } catch (error) {
    console.error('创建文章失败:', error.message)
    res.send({ code: 500, message: '创建文章失败' })
  }
}

// 获取笔记/图库详情（仅作者或管理员）
exports.gainArticle = async (req, res) => {
  try {
    const article = await ownArticle(req, res)
    if (!article) return
    const rows = await dbModel.gainArticle(article.id)
    res.send({ code: 200, data: rows[0] })
  } catch (error) {
    res.send({ code: 500, message: '获取失败' })
  }
}

// 修改笔记/图库（仅作者或管理员；只接受白名单字段）
exports.updateArticle = async (req, res) => {
  const user = me(req)
  const v = req.body.value || {}
  try {
    const article = await ownArticle(req, res)
    if (!article) return
    const update = {}
    if (v.title !== undefined) {
      const title = String(v.title).trim()
      if (!title) { res.send({ code: 400, message: '标题不能为空' }); return }
      update.title = title
    }
    if (v.subset_id !== undefined) update.subset_id = toInt(v.subset_id)
    if (v.label !== undefined) {
      update.label = Array.isArray(v.label)
        ? v.label.map((s) => String(s).trim()).filter((s) => s).join(',')
        : String(v.label)
    }
    if (v.introduce !== undefined) update.introduce = String(v.introduce)
    if (v.cover !== undefined) update.cover = String(v.cover)
    if (v.state !== undefined) update.state = Number(v.state) === 1 ? 1 : 0
    if (v.content !== undefined) update.content = String(v.content)
    if (Object.keys(update).length === 0) { res.send({ code: 400, message: '没有需要修改的内容' }); return }
    // 被驳回的公开笔记修改后重新进入审核
    if (!isAdmin(user) && article.classify === 0 && article.visibility === 1 && article.audit_status === 2) {
      update.audit_status = 0
      update.audit_reason = ''
    }
    await dbModel.updateArticle(article.id, update)
    aiIndex.indexArticle(article.id)
    res.send({ code: 200 })
  } catch (error) {
    console.error('updateArticle error:', error.message)
    res.send({ code: 500, message: '保存失败' })
  }
}

// 新建随笔
exports.createDiary = async (req, res) => {
  const user = me(req)
  const v = req.body.value || {}
  const title = String(v.title || '').trim()
  const content = String(v.content || '').trim()
  if (!title || !content) { res.send({ code: 400, message: '标题和内容不能为空' }); return }
  // 边界值测试发现：随笔标题超 100 字（diary.title 列宽）会漏到 SQL 层报 500
  if (title.length > 100) { res.send({ code: 400, message: '随笔标题不超过100字' }); return }
  const weatherId = v.weather_id
  try {
    const result = await dbModel.createDiary({
      user_id: user.uid,
      title,
      content,
      picture: typeof v.picture === 'string' ? v.picture : '',
      weather_id: weatherId === undefined || weatherId === null || weatherId === '' ? null : toInt(weatherId),
      mood: toInt(v.mood),
      // 随笔允许补记：前端选了日期就用它（2000 年以后、不晚于现在），否则取当前时间
      moment: toMomentStr(v.moment) || nowStr(),
    })
    res.send({ code: 200, id: result.insertId, data: result.insertId })
  } catch (error) {
    console.error('createDiary error:', error.message)
    res.send({ code: 500, message: '保存失败' })
  }
}

// 新建文件记录（由 /upload 路由调用）
exports.upload = async (data, res) => {
  await dbModel.upload(data).then((result) => {
    res.send({ code: 200, data: { ...data, id: result.insertId } })
  })
}

// 删除文件记录：仅上传者或管理员；物理文件未被笔记/随笔/档案引用时一并删除
exports.deleteFile = async (req, res) => {
  const user = me(req)
  const data = req.body
  if (!data.filesId) { res.send({ code: 400, message: '缺少文件ID' }); return }
  try {
    const rows = await dbModel.fileByIds(data.filesId)
    if (rows.length === 0) { res.send({ code: 404, message: '文件不存在' }); return }
    for (const f of rows) {
      if (!allowOwner(res, user, f.user_id)) return
    }
    await dbModel.deleteFile(data.filesId, isAdmin(user) ? null : user.uid)
    for (const f of rows) {
      if ((await dbModel.fileRefCount(f.url))[0].count === 0) mkdir.deleteFile(f.url)
    }
    res.send({ code: 200 })
  } catch (error) {
    console.error('deleteFile error:', error.message)
    res.send({ code: 500, message: '删除失败' })
  }
}

// 重命名文件记录（2026-12-15 张总验收：图片管理支持改文件名，只改显示名 file_name，物理文件不动）
exports.renameFile = async (req, res) => {
  const user = me(req)
  const data = req.body
  const newName = String(data.name || '').trim()
  if (!data.filesId) { res.send({ code: 400, message: '缺少文件ID' }); return }
  if (!newName) { res.send({ code: 400, message: '文件名不能为空' }); return }
  if (newName.length > 120) { res.send({ code: 400, message: '文件名太长了（120 字以内）' }); return }
  // 名字里不许带路径符号，防止误解成路径（显示名不进文件系统，仅库里展示）
  if (/[/\\]/.test(newName)) { res.send({ code: 400, message: '文件名不能包含 / 或 \\' }); return }
  try {
    const rows = await dbModel.fileByIds(data.filesId)
    if (rows.length === 0) { res.send({ code: 404, message: '文件不存在' }); return }
    if (!allowOwner(res, user, rows[0].user_id)) return
    await dbModel.renameFile(data.filesId, newName, isAdmin(user) ? null : user.uid)
    res.send({ code: 200 })
  } catch (error) {
    console.error('renameFile error:', error.message)
    res.send({ code: 500, message: '重命名失败' })
  }
}

// 我的历史标签（2026-12-15 张总验收：编辑器「插入标签」弹窗的推荐区改成该用户自己用过的标签，
// 最新用的排最前；用户发布时自定义标签随文章 label 入库，下次打开弹窗自然出现在推荐里，无需新表）
exports.myLabels = async (req, res) => {
  const user = me(req)
  try {
    const rows = await dbModel.myArticleLabels(user.uid)
    const names = []
    for (const row of rows) {
      for (const part of String(row.label || '').split(/[,，、]/)) {
        const name = part.trim()
        // 行已按笔记 id 倒序，标签首次出现即它最近一次被使用
        if (name && !names.includes(name)) names.push(name)
      }
    }
    // 推荐区只放两行，16 个足够
    res.send({ code: 200, data: names.slice(0, 16) })
  } catch (error) {
    console.error('myLabels error:', error.message)
    res.send({ code: 500, message: '获取标签失败' })
  }
}

// 数据总览（当前用户自己的笔记/图库/随笔数量与上传空间占用）
exports.overview = async (req, res) => {
  const user = me(req)
  const base = { state: -1, subsetId: -1, uid: user.uid }
  const article = await dbModel.articleCount({ ...base, classify: 0 })
  const gallery = await dbModel.articleCount({ ...base, classify: 1 })
  const diary = await dbModel.diaryCount('', user.uid)
  const size = await dbModel.fileSizeByUser(user.uid)
  res.send({
    code: 200,
    data: { article: article[0].count, gallery: gallery[0].count, diary: diary[0].count, file: formatSize(size[0].size) },
  })
}
