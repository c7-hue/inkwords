// 管理后台：审核流、用户管理、平台统计、访问统计
const test = require('node:test')
const assert = require('node:assert/strict')
const { ready, post, registerUser, tokenFor, purgeUser, query, close } = require('./helpers')

const created = []
const track = (user) => { created.push(user); return user }
const state = {}

test.before(async () => { await ready })
test.after(async () => {
  for (const user of created) await purgeUser(user.id)
  await close()
})

test('准备：普通用户发两篇笔记', async () => {
  state.user = track(await registerUser('audit_user'))
  state.admin = tokenFor('demo', 1, 1)
  const one = await post('/createNote', { title: '待审核的笔记', content: '<p>一</p>' }, state.user.token)
  const two = await post('/createNote', { title: '会被驳回的笔记', content: '<p>二</p>' }, state.user.token)
  state.noteA = one.json.data.id
  state.noteB = two.json.data.id
})

test('待审列表包含新发布的公开笔记，审核通过后进入信息流', async () => {
  const list = await post('/admin/auditList', { nowPage: 1, pageSize: 50 }, state.admin)
  assert.equal(list.json.code, 200)
  const item = list.json.data.list.find((n) => n.id === state.noteA)
  assert.ok(item, '待审列表里应有这篇笔记')
  assert.equal(item.author_id, state.user.id)
  assert.equal(item.nickname, '测试账号')

  const badStatus = await post('/admin/auditAction', { id: state.noteA, status: 5 }, state.admin)
  assert.equal(badStatus.json.code, 400)
  const noId = await post('/admin/auditAction', { status: 1 }, state.admin)
  assert.equal(noId.json.code, 400)
  const rejectNoReason = await post('/admin/auditAction', { id: state.noteA, status: 2 }, state.admin)
  assert.equal(rejectNoReason.json.code, 400)

  const approve = await post('/admin/auditAction', { id: state.noteA, status: 1 }, state.admin)
  assert.equal(approve.json.code, 200)
  const row = (await query('select audit_status,audit_reason from article where id=?', [state.noteA]))[0]
  assert.deepEqual(row, { audit_status: 1, audit_reason: '' })
  const feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.user.token)
  assert.ok(feed.json.data.list.some((n) => n.id === state.noteA))
  // 待审列表里不再出现
  const list2 = await post('/admin/auditList', { nowPage: 1, pageSize: 50 }, state.admin)
  assert.equal(list2.json.data.list.some((n) => n.id === state.noteA), false)
})

test('驳回：必须填理由，作者在「我的笔记」里能看到理由', async () => {
  const reject = await post('/admin/auditAction', { id: state.noteB, status: 2, reason: '内容与平台主题不符' }, state.admin)
  assert.equal(reject.json.code, 200)
  const mine = await post('/myNotes', {}, state.user.token)
  const rejected = mine.json.data.list.find((n) => n.id === state.noteB)
  assert.equal(rejected.audit_status, 2)
  assert.equal(rejected.audit_reason, '内容与平台主题不符')
  // 驳回的笔记不进信息流
  const feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.user.token)
  assert.equal(feed.json.data.list.some((n) => n.id === state.noteB), false)
  // 外人看不到
  const other = track(await registerUser('audit_other'))
  const view = await post('/note', { id: state.noteB }, other.token)
  assert.equal(view.json.code, 403)

  // myNotes 按审核状态筛选：1=已发布、2=已驳回；非法值按全部处理；列表带赞/藏数
  const pubOnly = await post('/myNotes', { audit: 1 }, state.user.token)
  assert.ok(pubOnly.json.data.list.some((n) => n.id === state.noteA), 'audit=1 应含已通过的笔记')
  assert.equal(pubOnly.json.data.list.some((n) => n.id === state.noteB), false)
  assert.ok('praise_count' in pubOnly.json.data.list[0] && 'fav_count' in pubOnly.json.data.list[0], '应带赞/藏数')
  const rejOnly = await post('/myNotes', { audit: 2 }, state.user.token)
  assert.ok(rejOnly.json.data.list.some((n) => n.id === state.noteB), 'audit=2 应含被驳回的笔记')
  assert.equal(rejOnly.json.data.list.some((n) => n.id === state.noteA), false)
  const badAudit = await post('/myNotes', { audit: 9 }, state.user.token)
  assert.equal(badAudit.json.code, 200)
  assert.ok(badAudit.json.data.total >= pubOnly.json.data.total, '非法 audit 值应回退为全部')
})

test('审核历史：已通过/已驳回列表（17 画板 chips）', async () => {
  // status=1 含 noteA（已通过）；status=2 含 noteB 及驳回理由
  const okList = await post('/admin/auditList', { status: 1, nowPage: 1, pageSize: 50 }, state.admin)
  assert.equal(okList.json.code, 200)
  assert.ok(okList.json.data.list.some((n) => n.id === state.noteA), '已通过列表应含 noteA')
  const rejList = await post('/admin/auditList', { status: 2, nowPage: 1, pageSize: 50 }, state.admin)
  const rejItem = rejList.json.data.list.find((n) => n.id === state.noteB)
  assert.ok(rejItem, '已驳回列表应含 noteB')
  assert.equal(rejItem.audit_reason, '内容与平台主题不符')
  // 非法 status 回退待审核口径
  const bad = await post('/admin/auditList', { status: 9, nowPage: 1, pageSize: 50 }, state.admin)
  assert.equal(bad.json.code, 200)
  assert.equal(bad.json.data.list.some((n) => n.id === state.noteA), false, '非法 status 不应返回已通过笔记')
})

test('用户列表与平台统计', async () => {
  const list = await post('/admin/userList', { nowPage: 1, pageSize: 50, searchTerm: state.user.name }, state.admin)
  assert.equal(list.json.code, 200)
  assert.equal(list.json.data.total, 1)
  assert.equal(list.json.data.list[0].id, state.user.id)
  assert.equal('password' in list.json.data.list[0], false)
  assert.equal('password_hash' in list.json.data.list[0], false)

  const stats = await post('/admin/stats', {}, state.admin)
  assert.equal(stats.json.code, 200)
  const expected = (await query(`select
    (select count(*) from users where role=0) as user_count,
    (select count(*) from article where classify=0) as note_count,
    (select count(*) from article where classify=0 and audit_status=0 and state=1 and visibility=1) as audit_pending,
    (select count(*) from praise) as praise_count,
    (select count(*) from favorites) as fav_count,
    (select count(*) from comment) as comment_count,
    (select count(*) from follows) as follow_count`))[0]
  assert.deepEqual(stats.json.data, expected)

  // 管理员账号不能被封
  const banAdmin = await post('/admin/userStatus', { id: 1, status: 0 }, state.admin)
  assert.equal(banAdmin.json.code, 400)
  const ghost = await post('/admin/userStatus', { id: 99999999, status: 0 }, state.admin)
  assert.equal(ghost.json.code, 404)
  const badStatus = await post('/admin/userStatus', { id: state.user.id, status: 3 }, state.admin)
  assert.equal(badStatus.json.code, 400)
})

test('评论管理 + 私信管理：列表/搜索/删除，普通用户被拒', async () => {
  // 数据准备：noteA（已通过审核）下一条评论 + 一条私信
  // 评论内容带时间戳后缀，保证每轮唯一：上一轮中断留下的同名评论不会让这轮误判
  const uniqueComment = `管理员能搜到这条独特评论${Date.now().toString(36)}`
  const commented = await post('/commentPost', { articleId: state.noteA, content: uniqueComment }, state.user.token)
  assert.equal(commented.json.code, 200)
  const dmTarget = track(await registerUser('dm_admin'))
  const dm = await post('/dmSend', { toId: state.user.id, content: '这是一条需要管理员看到的私信' }, dmTarget.token)
  assert.equal(dm.json.code, 200)

  // 普通用户访问管理员接口一律 403
  const forbid = await post('/admin/commentList', {}, state.user.token)
  assert.equal(forbid.status, 403)
  const forbidDm = await post('/admin/dmList', {}, state.user.token)
  assert.equal(forbidDm.status, 403)

  // 评论管理：列表带笔记标题/评论者昵称，搜索命中与不命中
  const clist = await post('/admin/commentList', { nowPage: 1, pageSize: 50, search: '独特评论' }, state.admin)
  assert.equal(clist.json.code, 200)
  const crow = clist.json.data.list.find((c) => c.content === uniqueComment)
  assert.ok(crow, '搜索应命中刚发的评论')
  assert.equal(crow.article_title, '待审核的笔记')
  assert.equal(crow.user_nickname, '测试账号')
  const noHit = await post('/admin/commentList', { nowPage: 1, pageSize: 50, search: '不存在的词xyz' }, state.admin)
  assert.equal(noHit.json.data.total, 0)

  // 删除评论：缺 id 400、不存在 404、删除后搜不到
  const noId = await post('/admin/commentDelete', {}, state.admin)
  assert.equal(noId.json.code, 400)
  const ghost = await post('/admin/commentDelete', { id: 99999999 }, state.admin)
  assert.equal(ghost.json.code, 404)
  const del = await post('/admin/commentDelete', { id: crow.id }, state.admin)
  assert.equal(del.json.code, 200)
  const after = await post('/admin/commentList', { nowPage: 1, pageSize: 50, search: uniqueComment }, state.admin)
  assert.equal(after.json.data.total, 0)

  // 私信管理：列表带双方昵称，删除生效
  const dlist = await post('/admin/dmList', { nowPage: 1, pageSize: 50 }, state.admin)
  assert.equal(dlist.json.code, 200)
  const drow = dlist.json.data.list.find((m) => m.content === '这是一条需要管理员看到的私信')
  assert.ok(drow, '私信列表应含刚发的私信')
  assert.equal(drow.sender_nickname, '测试账号')
  assert.equal(drow.receiver_nickname, '测试账号')

  const dmNoId = await post('/admin/dmDelete', {}, state.admin)
  assert.equal(dmNoId.json.code, 400)
  const dmGhost = await post('/admin/dmDelete', { id: 99999999 }, state.admin)
  assert.equal(dmGhost.json.code, 404)
  const dmDel = await post('/admin/dmDelete', { id: drow.id }, state.admin)
  assert.equal(dmDel.json.code, 200)
  const remain = (await query('select count(*) c from message where id=?', [drow.id]))[0].c
  assert.equal(remain, 0)
})

test('访问统计：埋点落库，趋势/汇总/排行为真实聚合', async () => {
  const before = (await query('select count(*) c from record'))[0].c
  const add = await post('/record', { position: '/test-page', token: state.user.token })
  assert.equal(add.json.code, 200)
  await post('/record', { position: '/test-page' })
  const mine = (await query('select user_id,user_type,position from record where position=?', ['/test-page']))
  assert.equal(mine.length, 2)
  assert.ok(mine.some((r) => String(r.user_id) === String(state.user.id) && r.user_type === 1))
  assert.ok(mine.some((r) => String(r.user_id) === '0' && r.user_type === 0))

  const stats = await post('/admin/visitStats', { days: 7 }, state.admin)
  assert.equal(stats.json.code, 200)
  assert.equal(stats.json.data.list.length, 7)
  assert.ok(stats.json.data.list.every((d) => /^\d{2}\/\d{2}$/.test(d.date) && typeof d.count === 'number'))
  assert.equal(stats.json.data.summary.visit_total, before + 2)
  assert.ok(stats.json.data.summary.visit_today >= 2)
  assert.ok(Array.isArray(stats.json.data.top))
  const month = await post('/admin/visitStats', { days: 30 }, state.admin)
  assert.equal(month.json.data.list.length, 30)
  await query('delete from record where position=?', ['/test-page'])
})
