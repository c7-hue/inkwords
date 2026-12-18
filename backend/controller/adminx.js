const dbModel = require('../model/db_model')
const aiIndex = require('../lib/aiIndex')

// ==================== 笔记审核 ====================

// 审核列表：status 0=待审核（默认）1=已通过 2=已驳回
exports.auditList = async (req, res) => {
  const data = req.body
  const status = [0, 1, 2].includes(Number(data.status)) ? Number(data.status) : 0
  await dbModel.auditList(status, data.pageSize, data.nowPage).then(async (list) => {
    const c = await dbModel.auditCount(status)
    res.send({ code: 200, data: { list, total: c[0].count } })
  }).catch((e) => {
    console.error('auditList error:', e)
    res.send({ code: 500, message: '获取审核列表失败' })
  })
}

// 审核动作：status 1=通过 2=驳回（reason 驳回理由）
exports.auditAction = async (req, res) => {
  const data = req.body
  const status = Number(data.status)
  const id = data.id
  if (![1, 2].includes(status)) { res.send({ code: 400, message: '审核状态不合法' }); return }
  if (!id) { res.send({ code: 400, message: '缺少笔记id' }); return }
  if (status === 2 && !(data.reason || '').trim()) { res.send({ code: 400, message: '驳回需要填写理由' }); return }
  try {
    await dbModel.auditSet(id, status, (data.reason || '').trim())
    if (status === 1) {
      aiIndex.indexArticle(id) // 通过后进入检索索引
    } else {
      aiIndex.removeArticleIndex(id) // 驳回移出索引
    }
    res.send({ code: 200 })
  } catch (e) {
    console.error('auditAction error:', e)
    res.send({ code: 500, message: '审核操作失败' })
  }
}

// ==================== 用户管理 ====================

// 用户列表
exports.userPage = async (req, res) => {
  const data = req.body
  await dbModel.userList(data.pageSize, data.nowPage, data.searchTerm).then(async (list) => {
    const c = await dbModel.userCount(data.searchTerm)
    res.send({ code: 200, data: { list, total: c[0].count } })
  }).catch((e) => {
    console.error('userPage error:', e)
    res.send({ code: 500, message: '获取用户列表失败' })
  })
}

// 封禁/解封（status 1=正常 0=封禁；管理员账号不可封）
exports.userStatus = async (req, res) => {
  const data = req.body
  const status = Number(data.status)
  if (![0, 1].includes(status)) { res.send({ code: 400, message: '状态不合法' }); return }
  if (!data.id) { res.send({ code: 400, message: '缺少用户id' }); return }
  try {
    const rows = await dbModel.getUserInfo(data.id)
    if (rows.length === 0) { res.send({ code: 404, message: '用户不存在' }); return }
    if (rows[0].role === 1) { res.send({ code: 400, message: '不能封禁管理员账号' }); return }
    await dbModel.setUserStatus(data.id, status)
    res.send({ code: 200 })
  } catch (e) {
    console.error('userStatus error:', e)
    res.send({ code: 500, message: '操作失败' })
  }
}

// ==================== 平台统计（数据总览补充） ====================

exports.stats = async (req, res) => {
  await dbModel.platformStats().then((r) => {
    res.send({ code: 200, data: r[0] })
  }).catch((e) => {
    console.error('stats error:', e)
    res.send({ code: 500, message: '获取统计失败' })
  })
}

// ==================== 评论管理（19 画板） ====================

// 全站评论分页（可按内容搜索）
exports.commentList = async (req, res) => {
  const data = req.body
  const search = String(data.search || '').trim().slice(0, 50)
  try {
    const list = await dbModel.adminCommentPage(search, data.pageSize, data.nowPage)
    const c = await dbModel.adminCommentCount(search)
    res.send({ code: 200, data: { list, total: c[0].count } })
  } catch (e) {
    console.error('adminCommentList error:', e)
    res.send({ code: 500, message: '获取评论列表失败' })
  }
}

// 删除评论（级联删掉它的楼中楼回复，避免孤儿回复仍计数）
exports.commentDelete = async (req, res) => {
  const id = Number(req.body.id)
  if (!id) { res.send({ code: 400, message: '缺少评论id' }); return }
  try {
    const result = await dbModel.deleteComment(id)
    if (result.affectedRows === 0) { res.send({ code: 404, message: '评论不存在' }); return }
    res.send({ code: 200 })
  } catch (e) {
    console.error('adminCommentDelete error:', e)
    res.send({ code: 500, message: '删除失败' })
  }
}

// ==================== 私信管理（20 画板） ====================

// 全站私信分页
exports.dmList = async (req, res) => {
  const data = req.body
  try {
    const list = await dbModel.adminDmPage(data.pageSize, data.nowPage)
    const c = await dbModel.adminDmCount()
    res.send({ code: 200, data: { list, total: c[0].count } })
  } catch (e) {
    console.error('adminDmList error:', e)
    res.send({ code: 500, message: '获取私信列表失败' })
  }
}

// 删除单条私信
exports.dmDelete = async (req, res) => {
  const id = Number(req.body.id)
  if (!id) { res.send({ code: 400, message: '缺少私信id' }); return }
  try {
    const result = await dbModel.adminDeleteDm(id)
    if (result.affectedRows === 0) { res.send({ code: 404, message: '私信不存在' }); return }
    res.send({ code: 200 })
  } catch (e) {
    console.error('adminDmDelete error:', e)
    res.send({ code: 500, message: '删除失败' })
  }
}
