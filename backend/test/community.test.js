// 用户端社区：信息流 / 点赞 / 收藏 / 关注 / 评论 / 我的笔记 / 版本历史 / 私信 / 账号档案
const test = require('node:test')
const assert = require('node:assert/strict')
const { ready, post, registerUser, tokenFor, purgeUser, purgeArticle, query, close } = require('./helpers')

const created = []
const track = (user) => { created.push(user); return user }
const state = {}

test.before(async () => { await ready })
test.after(async () => {
  for (const user of created) await purgeUser(user.id)
  await close()
})

test('准备：两个测试账号', async () => {
  state.a = track(await registerUser('social_a'))
  state.b = track(await registerUser('social_b'))
  state.admin = tokenFor('demo', 1, 1)
})

test('信息流：只出现已发布、公开、审核通过的笔记', async () => {
  const before = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.a.token)
  assert.equal(before.json.code, 200)
  state.feedTotal = before.json.data.total
  assert.ok(before.json.data.list.every((n) => typeof n.praised === 'boolean' && typeof n.faved === 'boolean'))
  assert.ok(before.json.data.list.every((n) => typeof n.praise_count === 'number' && typeof n.comment_count === 'number'))

  // A 发布一篇公开笔记 → 待审，不进信息流
  const create = await post('/createNote', { title: '社区测试笔记', content: '<p>第一版正文</p>', introduce: '摘要', label: ['测试'] }, state.a.token)
  assert.equal(create.json.code, 200)
  state.noteId = create.json.data.id
  assert.equal(create.json.data.audit_status, 0)
  const pending = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.b.token)
  assert.equal(pending.json.data.total, state.feedTotal)

  // 管理员通过 → 信息流 +1
  await post('/admin/auditAction', { id: state.noteId, status: 1 }, state.admin)
  const after = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.b.token)
  assert.equal(after.json.data.total, state.feedTotal + 1)
  const published = after.json.data.list.find((n) => n.id === state.noteId)
  assert.equal(published.nickname, '测试账号')
  assert.equal(published.praised, false)

  // 搜索
  const search = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50, searchTerm: '社区测试' }, state.b.token)
  assert.equal(search.json.data.total, 1)
})

test('关注流：只看到我关注的人的笔记', async () => {
  const empty = await post('/feed', { tab: 'follow', nowPage: 1, pageSize: 50 }, state.b.token)
  assert.equal(empty.json.data.total, 0)
  const follow = await post('/follow', { followingId: state.a.id }, state.b.token)
  assert.equal(follow.json.data.following, true)
  const followed = await post('/feed', { tab: 'follow', nowPage: 1, pageSize: 50 }, state.b.token)
  assert.equal(followed.json.data.total, 1)
  assert.equal(followed.json.data.list[0].id, state.noteId)
})

test('笔记详情：浏览量自增、作者标识、关注状态', async () => {
  const first = await post('/note', { id: state.noteId }, state.b.token)
  assert.equal(first.json.code, 200)
  assert.equal(first.json.data.views, 1)
  assert.equal(first.json.data.is_owner, false)
  assert.equal(first.json.data.following, true)
  assert.equal(first.json.data.praise_count, 0)
  assert.equal(first.json.data.comment_count, 0)
  assert.deepEqual(first.json.data.label, ['测试'])
  const second = await post('/note', { id: state.noteId }, state.a.token)
  assert.equal(second.json.data.views, 2)
  assert.equal(second.json.data.is_owner, true)
  const missing = await post('/note', { id: 99999999 }, state.a.token)
  assert.equal(missing.json.code, 404)
})

test('点赞：toggle、计数、不能给不存在的笔记点赞', async () => {
  const like = await post('/praise', { articleId: state.noteId }, state.b.token)
  assert.deepEqual(like.json.data, { praised: true, count: 1 })
  const again = await post('/praise', { articleId: state.noteId }, state.b.token)
  assert.deepEqual(again.json.data, { praised: false, count: 0 })
  const missing = await post('/praise', { articleId: 99999999 }, state.b.token)
  assert.equal(missing.json.code, 404)
  const noId = await post('/praise', {}, state.b.token)
  assert.equal(noId.json.code, 400)
  // 点赞后信息流里高亮
  await post('/praise', { articleId: state.noteId }, state.b.token)
  const feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.b.token)
  assert.equal(feed.json.data.list.find((n) => n.id === state.noteId).praised, true)
})

test('收藏：toggle、我的收藏列表', async () => {
  const fav = await post('/fav', { articleId: state.noteId }, state.b.token)
  assert.deepEqual(fav.json.data, { faved: true })
  const list = await post('/myFavorites', { nowPage: 1, pageSize: 10 }, state.b.token)
  assert.equal(list.json.data.total, 1)
  assert.equal(list.json.data.list[0].title, '社区测试笔记')
  assert.equal(list.json.data.list[0].nickname, '测试账号')
  const unfav = await post('/fav', { articleId: state.noteId }, state.b.token)
  assert.deepEqual(unfav.json.data, { faved: false })
  const empty = await post('/myFavorites', { nowPage: 1, pageSize: 10 }, state.b.token)
  assert.equal(empty.json.data.total, 0)
})

test('关注：toggle、统计、列表、边界', async () => {
  // B 已经关注了 A（上一个用例）
  const stats = await post('/followStats', { uid: state.a.id }, state.a.token)
  assert.equal(stats.json.data.follower_count, 1)
  assert.equal(stats.json.data.following_count, 0)
  const followers = await post('/followList', { uid: state.a.id, type: 'follower' }, state.a.token)
  assert.equal(followers.json.data.list.length, 1)
  assert.equal(followers.json.data.list[0].id, state.b.id)
  const following = await post('/followList', { uid: state.b.id, type: 'following' }, state.b.token)
  assert.equal(following.json.data.list.length, 1)
  assert.equal(following.json.data.list[0].id, state.a.id)
  assert.equal(following.json.data.list[0].following, true)
  // A 回关 B
  const mutual = await post('/follow', { followingId: state.b.id }, state.a.token)
  assert.equal(mutual.json.data.following, true)
  const profile = await post('/userProfile', { uid: state.a.id }, state.b.token)
  assert.equal(profile.json.data.follower_count, 1)
  assert.equal(profile.json.data.following_count, 1)
  assert.equal(profile.json.data.note_count, 1)
  assert.equal(profile.json.data.praise_total, 1)
  assert.equal(profile.json.data.is_self, false)
  assert.equal(profile.json.data.following, true)
  assert.equal(profile.json.data.user.id, state.a.id)
  const self = await post('/userProfile', { uid: state.b.id }, state.b.token)
  assert.equal(self.json.data.is_self, true)
  const ghost = await post('/userProfile', { uid: 99999999 }, state.b.token)
  assert.equal(ghost.json.code, 404)
  // 不能关注自己 / 不存在的用户
  const selfFollow = await post('/follow', { followingId: state.a.id }, state.a.token)
  assert.equal(selfFollow.json.code, 400)
  const ghostFollow = await post('/follow', { followingId: 99999999 }, state.a.token)
  assert.equal(ghostFollow.json.code, 404)
  // 取关
  const unfollow = await post('/follow', { followingId: state.a.id }, state.b.token)
  assert.equal(unfollow.json.data.following, false)
  const stats2 = await post('/followStats', { uid: state.a.id }, state.a.token)
  assert.equal(stats2.json.data.follower_count, 0)
})

test('评论：发表、两层结构、回复归顶层、字数限制', async () => {
  const post1 = await post('/commentPost', { articleId: state.noteId, content: '第一条评论' }, state.b.token)
  assert.equal(post1.json.data.count, 1)
  const post2 = await post('/commentPost', { articleId: state.noteId, content: '作者回复' }, state.a.token)
  assert.equal(post2.json.data.count, 2)
  const list = await post('/commentList', { articleId: state.noteId }, state.a.token)
  assert.equal(list.json.data.total, 2)
  assert.equal(list.json.data.list.length, 2)
  assert.equal(list.json.data.list[0].content, '第一条评论')
  assert.equal(list.json.data.list[0].user_name, '测试账号')
  assert.deepEqual(list.json.data.list[0].replies, [])
  state.topCommentId = list.json.data.list[0].id
  // 回复顶层评论
  const reply = await post('/commentPost', { articleId: state.noteId, parentId: state.topCommentId, content: '回复你' }, state.a.token)
  assert.equal(reply.json.data.count, 3)
  // 回复回复：自动归到同一顶层下
  const replyRow = (await query('select id from comment where content=? order by id desc limit 1', ['回复你']))[0]
  await post('/commentPost', { articleId: state.noteId, parentId: replyRow.id, content: '楼中楼' }, state.b.token)
  const list2 = await post('/commentList', { articleId: state.noteId }, state.a.token)
  const top = list2.json.data.list.find((c) => c.id === state.topCommentId)
  assert.equal(top.replies.length, 2)
  assert.equal(list2.json.data.list.length, 2)
  assert.equal(list2.json.data.total, 4)
  // 笔记详情里的评论数同步
  const detail = await post('/note', { id: state.noteId }, state.a.token)
  assert.equal(detail.json.data.comment_count, 4)
  // 边界
  const tooLong = await post('/commentPost', { articleId: state.noteId, content: '长'.repeat(101) }, state.b.token)
  assert.equal(tooLong.json.code, 400)
  const blank = await post('/commentPost', { articleId: state.noteId, content: '   ' }, state.b.token)
  assert.equal(blank.json.code, 400)
  const badParent = await post('/commentPost', { articleId: state.noteId, parentId: 99999999, content: 'x' }, state.b.token)
  assert.equal(badParent.json.code, 400)
  const ghost = await post('/commentList', { articleId: 99999999 }, state.b.token)
  assert.equal(ghost.json.code, 404)
})

test('我的笔记：列表含各状态，编辑回显', async () => {
  const mine = await post('/myNotes', { nowPage: 1, pageSize: 10 }, state.a.token)
  assert.equal(mine.json.data.total, 1)
  assert.equal(mine.json.data.list[0].audit_status, 1)
  // 浏览量与库里一致（前面详情页一共打开过 3 次）
  const row = (await query('select views from article where id=?', [state.noteId]))[0]
  assert.equal(row.views, 3)
  assert.equal(mine.json.data.list[0].views, row.views)
  const search = await post('/myNotes', { nowPage: 1, pageSize: 10, searchTerm: '社区测试' }, state.a.token)
  assert.equal(search.json.data.total, 1)
  const forEdit = await post('/noteForEdit', { articleId: state.noteId }, state.a.token)
  assert.equal(forEdit.json.code, 200)
  assert.equal(forEdit.json.data.title, '社区测试笔记')
  assert.deepEqual(forEdit.json.data.label, ['测试'])
})

test('版本历史：修改内容自动存版本，可回滚', async () => {
  const versionsEmpty = await post('/noteVersions', { articleId: state.noteId }, state.a.token)
  assert.equal(versionsEmpty.json.data.list.length, 0)
  // 内容没变不产生版本
  await post('/updateNote', { articleId: state.noteId, value: { content: '<p>第一版正文</p>' } }, state.a.token)
  const stillEmpty = await post('/noteVersions', { articleId: state.noteId }, state.a.token)
  assert.equal(stillEmpty.json.data.list.length, 0)
  // 内容变了 → 存下旧版本
  const update = await post('/updateNote', { articleId: state.noteId, value: { title: '社区测试笔记（二版）', content: '<p>第二版正文</p>' }, source: 1 }, state.a.token)
  assert.equal(update.json.code, 200)
  const versions = await post('/noteVersions', { articleId: state.noteId }, state.a.token)
  assert.equal(versions.json.data.list.length, 1)
  assert.equal(versions.json.data.list[0].version_no, 1)
  assert.equal(versions.json.data.list[0].content, '<p>第一版正文</p>')
  assert.equal(versions.json.data.list[0].source, 1)
  // 回滚到版本 1
  const rollback = await post('/noteRollback', { articleId: state.noteId, versionNo: 1 }, state.a.token)
  assert.equal(rollback.json.code, 200)
  const after = await post('/noteForEdit', { articleId: state.noteId }, state.a.token)
  assert.equal(after.json.data.content, '<p>第一版正文</p>')
  // 回滚前的那一版也进了历史
  const versions2 = await post('/noteVersions', { articleId: state.noteId }, state.a.token)
  assert.equal(versions2.json.data.list.length, 2)
  // 边界
  const ghostVersion = await post('/noteRollback', { articleId: state.noteId, versionNo: 99 }, state.a.token)
  assert.equal(ghostVersion.json.code, 404)
  const noParams = await post('/noteRollback', {}, state.a.token)
  assert.equal(noParams.json.code, 400)
  // 2026-12-17 起「过审后编辑重新待审」（缺口 D6 已关闭）：上面的内容编辑已让笔记回到待审，
  // 这里由管理员重新通过，恢复后续用例假设的「公开过审」状态
  await post('/admin/auditAction', { id: state.noteId, status: 1 }, state.admin)
})

test('私密笔记：只有作者和管理员能看，不进信息流', async () => {
  const create = await post('/createNote', { title: '私密笔记', content: '<p>私密</p>', visibility: 0 }, state.a.token)
  assert.equal(create.json.code, 200)
  assert.equal(create.json.data.visibility, 0)
  const privateId = create.json.data.id
  const feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 50 }, state.b.token)
  assert.equal(feed.json.data.list.some((n) => n.id === privateId), false)
  const byOther = await post('/note', { id: privateId }, state.b.token)
  assert.equal(byOther.json.code, 403)
  const byOwner = await post('/note', { id: privateId }, state.a.token)
  assert.equal(byOwner.json.code, 200)
  const byAdmin = await post('/note', { id: privateId }, state.admin)
  assert.equal(byAdmin.json.code, 200)
  const comments = await post('/commentList', { articleId: privateId }, state.b.token)
  assert.equal(comments.json.code, 403)
  // 作者主页只展示公开笔记
  const profile = await post('/userProfile', { uid: state.a.id }, state.b.token)
  assert.equal(profile.json.data.note_count, 1)
  // 我的笔记里能看到私密的那篇
  const mine = await post('/myNotes', {}, state.a.token)
  assert.equal(mine.json.data.total, 2)
  // 改为公开 → 重新进入审核
  const publish = await post('/updateNote', { articleId: privateId, value: { visibility: 1 } }, state.a.token)
  assert.equal(publish.json.code, 200)
  const row = (await query('select visibility,audit_status from article where id=?', [privateId]))[0]
  assert.equal(row.visibility, 1)
  assert.equal(row.audit_status, 0)
})

test('删除笔记：连带评论/点赞/版本一起清理', async () => {
  const del = await post('/deleteNote', { articleId: state.noteId }, state.b.token)
  assert.equal(del.json.code, 403)
  const own = await post('/deleteNote', { articleId: state.noteId }, state.a.token)
  assert.equal(own.json.code, 200)
  const counts = (await query(`select
    (select count(*) from article where id=?) as a,
    (select count(*) from comment where article_id=?) as c,
    (select count(*) from praise where article_id=?) as p,
    (select count(*) from note_versions where article_id=?) as v`, [state.noteId, state.noteId, state.noteId, state.noteId]))[0]
  assert.deepEqual(counts, { a: 0, c: 0, p: 0, v: 0 })
  const ghost = await post('/deleteNote', { articleId: state.noteId }, state.a.token)
  assert.equal(ghost.json.code, 404)
})

test('私信：发送、会话归并、未读数、已读标记', async () => {
  // A → B 两条，B → A 一条
  const send1 = await post('/dmSend', { toId: state.b.id, content: '在吗' }, state.a.token)
  assert.equal(send1.json.code, 200)
  await post('/dmSend', { toId: state.b.id, content: '第二句' }, state.a.token)
  await post('/dmSend', { toId: state.a.id, content: '在的' }, state.b.token)
  // 边界
  const self = await post('/dmSend', { toId: state.a.id, content: 'x' }, state.a.token)
  assert.equal(self.json.code, 400)
  const tooLong = await post('/dmSend', { toId: state.b.id, content: '长'.repeat(101) }, state.a.token)
  assert.equal(tooLong.json.code, 400)
  const blank = await post('/dmSend', { toId: state.b.id, content: ' ' }, state.a.token)
  assert.equal(blank.json.code, 400)
  const ghost = await post('/dmSend', { toId: 99999999, content: 'x' }, state.a.token)
  assert.equal(ghost.json.code, 404)
  // 未读：A 收到 1 条（B 的回复），B 收到 2 条
  const unreadA = await post('/dmUnread', {}, state.a.token)
  assert.equal(unreadA.json.data, 1)
  const unreadB = await post('/dmUnread', {}, state.b.token)
  assert.equal(unreadB.json.data, 2)
  // 会话列表：B 只有一个会话，对方是 A，未读 2，最后一条是最新消息
  const convs = await post('/dmConversations', {}, state.b.token)
  assert.equal(convs.json.data.list.length, 1)
  assert.equal(convs.json.data.list[0].uid, state.a.id)
  assert.equal(convs.json.data.list[0].nickname, '测试账号')
  assert.equal(convs.json.data.list[0].unread, 2)
  assert.equal(convs.json.data.list[0].last.content, '在的')
  // 打开会话 → 3 条按时间正序，未读清零
  const chat = await post('/dmChat', { uid: state.a.id }, state.b.token)
  assert.equal(chat.json.data.list.length, 3)
  assert.deepEqual(chat.json.data.list.map((m) => m.content), ['在吗', '第二句', '在的'])
  assert.equal(chat.json.data.unread_total, 0)
  assert.equal(chat.json.data.other.id, state.a.id)
  const unreadAfter = await post('/dmUnread', {}, state.b.token)
  assert.equal(unreadAfter.json.data, 0)
  // A 那边仍有 1 条未读
  const unreadA2 = await post('/dmUnread', {}, state.a.token)
  assert.equal(unreadA2.json.data, 1)
})

test('通知：赞/收藏/评论/关注触发，聚合、未读数、已读', async () => {
  // 独立账号闭环（不受前面用例历史未读影响）：c 是作者，d/e 是读者
  state.c = track(await registerUser('notice_c'))
  state.d = track(await registerUser('notice_d'))
  state.e = track(await registerUser('notice_e'))
  const create = await post('/createNote', { title: '通知测试笔记', content: '<p>正文</p>' }, state.c.token)
  const nid = create.json.data.id
  await post('/admin/auditAction', { id: nid, status: 1 }, state.admin)

  // d 关注 c、d 和 e 先后点赞（聚合）、d 收藏、d 评论
  await post('/follow', { followingId: state.c.id }, state.d.token)
  await post('/praise', { articleId: nid }, state.d.token)
  await post('/praise', { articleId: nid }, state.e.token)
  await post('/fav', { articleId: nid }, state.d.token)
  await post('/commentPost', { articleId: nid, content: '写得真好' }, state.d.token)

  // c 的通知列表：关注 1 + 赞聚合 1 + 收藏 1 + 评论 1 = 4
  const all = await post('/noticeList', { tab: '', nowPage: 1, pageSize: 20 }, state.c.token)
  assert.equal(all.json.code, 200)
  assert.equal(all.json.data.total, 4)
  const praiseRow = all.json.data.list.find((n) => n.type === 'praise')
  assert.equal(praiseRow.cnt, 2) // d 和 e 聚成一条
  assert.equal(praiseRow.actor_id, state.e.id) // 最新行为者是 e
  assert.equal(praiseRow.article_title, '通知测试笔记')
  const commentRow = all.json.data.list.find((n) => n.type === 'comment')
  assert.equal(commentRow.content, '写得真好')
  assert.ok(commentRow.actor_nickname)

  // 页签筛选：点赞页签=赞+收藏，评论页签=评论
  const praiseTab = await post('/noticeList', { tab: 'praise', nowPage: 1, pageSize: 20 }, state.c.token)
  assert.equal(praiseTab.json.data.total, 2)
  assert.deepEqual(praiseTab.json.data.list.map((n) => n.type).sort(), ['collect', 'praise'])
  const commentTab = await post('/noticeList', { tab: 'comment', nowPage: 1, pageSize: 20 }, state.c.token)
  assert.equal(commentTab.json.data.total, 1)
  const badTab = await post('/noticeList', { tab: 'hack', nowPage: 1, pageSize: 20 }, state.c.token)
  assert.equal(badTab.json.code, 400)

  // 自己赞自己不产生通知
  await post('/praise', { articleId: nid }, state.c.token)
  const afterSelf = await post('/noticeList', { tab: '', nowPage: 1, pageSize: 20 }, state.c.token)
  assert.equal(afterSelf.json.data.total, 4)

  // 未读数：c 评论1+赞页签2+关注1；d 还没有通知
  const unreadC = await post('/noticeUnread', {}, state.c.token)
  assert.equal(unreadC.json.data.comment, 1)
  assert.equal(unreadC.json.data.praise, 2)
  assert.equal(unreadC.json.data.follow, 1)
  const unreadD = await post('/noticeUnread', {}, state.d.token)
  assert.equal(unreadD.json.data.comment, 0)

  // c 回复 d 的评论 → d 收到评论通知
  const clist = await post('/commentList', { articleId: nid }, state.c.token)
  await post('/commentPost', { articleId: nid, parentId: clist.json.data.list[0].id, content: '谢谢喜欢' }, state.c.token)
  const dNotice = await post('/noticeList', { tab: 'comment', nowPage: 1, pageSize: 20 }, state.d.token)
  assert.equal(dNotice.json.data.total, 1)
  assert.equal(dNotice.json.data.list[0].content, '谢谢喜欢')

  // 单条已读 + 页签全部已读
  const firstId = all.json.data.list.find((n) => n.type === 'comment').id
  await post('/noticeRead', { id: firstId }, state.c.token)
  const afterOne = await post('/noticeUnread', {}, state.c.token)
  assert.equal(afterOne.json.data.comment, 0)
  await post('/noticeReadAll', { tab: 'praise' }, state.c.token)
  const afterAll = await post('/noticeUnread', {}, state.c.token)
  assert.equal(afterAll.json.data.praise, 0)
  assert.equal(afterAll.json.data.follow, 1) // 关注通知没动
  await post('/noticeReadAll', {}, state.c.token)
  const clean = await post('/noticeUnread', {}, state.c.token)
  assert.equal(clean.json.data.total, clean.json.data.dm) // 站内通知全清，只剩私信（此处为 0）
  assert.equal(clean.json.data.dm, 0)

  // 删笔记连带清通知
  await purgeArticle(nid)
  const orphan = await query('select count(*) as count from notice where article_id=?', [nid])
  assert.equal(orphan[0].count, 0)
})

test('个人主页页签：公开/收藏/赞过/私密，置顶排序', async () => {
  state.f = track(await registerUser('profile_f'))
  state.g = track(await registerUser('profile_g'))
  // f 发三篇公开（过审）+ 一篇私密
  const ids = []
  for (const t of ['主页笔记一', '主页笔记二', '主页笔记三']) {
    const c = await post('/createNote', { title: t, content: '<p>正文</p>' }, state.f.token)
    await post('/admin/auditAction', { id: c.json.data.id, status: 1 }, state.admin)
    ids.push(c.json.data.id)
  }
  const priv = await post('/createNote', { title: '主页私密笔记', content: '<p>私密</p>', visibility: 0 }, state.f.token)
  await post('/admin/auditAction', { id: priv.json.data.id, status: 1 }, state.admin)
  // g 收藏笔记一、赞笔记二
  await post('/fav', { articleId: ids[0] }, state.g.token)
  await post('/praise', { articleId: ids[1] }, state.g.token)

  // 公开笔记页签：3 篇，倒序（笔记三在最前），带赞数
  const notes = await post('/userProfileTab', { uid: state.f.id, tab: 'notes', nowPage: 1, pageSize: 10 }, state.g.token)
  assert.equal(notes.json.data.total, 3)
  assert.equal(notes.json.data.list[0].title, '主页笔记三')
  const two = notes.json.data.list.find((n) => n.id === ids[1])
  assert.equal(two.praise_count, 1)

  // g 的收藏/赞过页签
  const fav = await post('/userProfileTab', { uid: state.g.id, tab: 'fav', nowPage: 1, pageSize: 10 }, state.f.token)
  assert.equal(fav.json.data.total, 1)
  assert.equal(fav.json.data.list[0].title, '主页笔记一')
  const praised = await post('/userProfileTab', { uid: state.g.id, tab: 'praised', nowPage: 1, pageSize: 10 }, state.f.token)
  assert.equal(praised.json.data.total, 1)
  assert.equal(praised.json.data.list[0].title, '主页笔记二')

  // 私密页签：本人可见（含私密那篇，不含公开），别人 403
  const privList = await post('/userProfileTab', { uid: state.f.id, tab: 'private', nowPage: 1, pageSize: 10 }, state.f.token)
  assert.equal(privList.json.data.total, 1)
  assert.equal(privList.json.data.list[0].title, '主页私密笔记')
  const privByOther = await post('/userProfileTab', { uid: state.f.id, tab: 'private', nowPage: 1, pageSize: 10 }, state.g.token)
  assert.equal(privByOther.json.code, 403)
  // 私密笔记不进收藏/赞过的公开结果（g 收藏 f 的私密笔记也查不到——先造一条收藏再验证）
  await post('/fav', { articleId: priv.json.data.id }, state.g.token)
  const fav2 = await post('/userProfileTab', { uid: state.g.id, tab: 'fav', nowPage: 1, pageSize: 10 }, state.f.token)
  assert.equal(fav2.json.data.total, 1) // 仍只有公开那篇
  await post('/fav', { articleId: priv.json.data.id }, state.g.token) // 取消，还原

  // 置顶：笔记一顶到最前，带 top=1；取消后回倒序
  const topRes = await post('/noteTop', { articleId: ids[0] }, state.f.token)
  assert.deepEqual(topRes.json.data, { top: 1 })
  const notes2 = await post('/userProfileTab', { uid: state.f.id, tab: 'notes', nowPage: 1, pageSize: 10 }, state.g.token)
  assert.equal(notes2.json.data.list[0].id, ids[0])
  assert.equal(notes2.json.data.list[0].top, 1)
  const untop = await post('/noteTop', { articleId: ids[0] }, state.f.token)
  assert.deepEqual(untop.json.data, { top: 0 })
  const notes3 = await post('/userProfileTab', { uid: state.f.id, tab: 'notes', nowPage: 1, pageSize: 10 }, state.g.token)
  assert.equal(notes3.json.data.list[0].title, '主页笔记三')
  // 边界：别人不能置顶我的笔记 / 不存在 / 缺参 / 非法页签
  const topByOther = await post('/noteTop', { articleId: ids[0] }, state.g.token)
  assert.equal(topByOther.json.code, 403)
  const topGhost = await post('/noteTop', { articleId: 99999999 }, state.f.token)
  assert.equal(topGhost.json.code, 404)
  const topNoId = await post('/noteTop', {}, state.f.token)
  assert.equal(topNoId.json.code, 400)
  const badTab = await post('/userProfileTab', { uid: state.f.id, tab: 'hack' }, state.f.token)
  assert.equal(badTab.json.code, 400)
})

test('置顶最多2篇 + 获赞明细：谁赞/藏了我哪篇', async () => {
  state.h = track(await registerUser('top_h'))
  state.i = track(await registerUser('top_i'))
  // h 发三篇公开并过审
  const ids = []
  for (const t of ['上限一', '上限二', '上限三']) {
    const c = await post('/createNote', { title: t, content: '<p>正文</p>' }, state.h.token)
    await post('/admin/auditAction', { id: c.json.data.id, status: 1 }, state.admin)
    ids.push(c.json.data.id)
  }
  // 前两篇置顶成功，第三篇被上限拦下（中文提示）
  const t1 = await post('/noteTop', { articleId: ids[0] }, state.h.token)
  assert.equal(t1.json.code, 200)
  const t2 = await post('/noteTop', { articleId: ids[1] }, state.h.token)
  assert.equal(t2.json.code, 200)
  const t3 = await post('/noteTop', { articleId: ids[2] }, state.h.token)
  assert.equal(t3.json.code, 400)
  assert.match(t3.json.message, /最多置顶 2 篇/)
  // 取消一篇后又能置顶了
  await post('/noteTop', { articleId: ids[0] }, state.h.token)
  const t4 = await post('/noteTop', { articleId: ids[2] }, state.h.token)
  assert.equal(t4.json.code, 200)

  // i 赞第一篇、收藏第二篇 → h 的获赞明细能按类型对上标题与昵称
  await post('/praise', { articleId: ids[0] }, state.i.token)
  await post('/fav', { articleId: ids[1] }, state.i.token)
  const recv = await post('/praiseReceived', { uid: state.h.id, nowPage: 1, pageSize: 10 }, state.i.token)
  assert.equal(recv.json.code, 200)
  const mine = recv.json.data.list.filter((r) => ['上限一', '上限二'].includes(r.title))
  assert.equal(mine.length, 2)
  const praiseRow = mine.find((r) => r.type === 'praise')
  const favRow = mine.find((r) => r.type === 'fav')
  assert.ok(praiseRow && favRow, '赞和收藏都要在明细里')
  assert.equal(praiseRow.title, '上限一')
  assert.equal(favRow.title, '上限二')
  assert.ok(praiseRow.from_uid > 0)
  assert.ok(recv.json.data.total >= 2)
  // 缺参 400
  const noUid = await post('/praiseReceived', {}, state.i.token)
  assert.equal(noUid.json.code, 400)
})

test('账号档案：保存草稿 → 确认 → 列表 → 删除', async () => {
  const noDate = await post('/archiveSave', { followers: 1 }, state.a.token)
  assert.equal(noDate.json.code, 400)
  const draft = await post('/archiveSave', { archive_date: '2026-10-01', platform: 'xiaohongshu', followers: 100, likes_favorites: 20, notes_count: 3, extra: { note: '测试' } }, state.a.token)
  assert.equal(draft.json.code, 200)
  const id = draft.json.data.id
  const list = await post('/archiveList', {}, state.a.token)
  assert.equal(list.json.data.list.length, 1)
  assert.equal(list.json.data.list[0].confirmed, 0)
  assert.deepEqual(list.json.data.list[0].extra, { note: '测试' })
  const confirm = await post('/archiveConfirm', { id }, state.a.token)
  assert.equal(confirm.json.data, 1)
  const confirmed = await post('/archiveList', { platform: 'xiaohongshu' }, state.a.token)
  assert.equal(confirmed.json.data.list[0].confirmed, 1)
  // 别人删不掉
  const delByOther = await post('/archiveDelete', { id }, state.b.token)
  assert.equal(delByOther.json.code, 200)
  assert.equal((await post('/archiveList', {}, state.a.token)).json.data.list.length, 1)
  const del = await post('/archiveDelete', { id }, state.a.token)
  assert.equal(del.json.code, 200)
  assert.equal((await post('/archiveList', {}, state.a.token)).json.data.list.length, 0)
})

test('账号档案：编辑已有记录 → 越权编辑被拒 → 数据管理分页搜索', async () => {
  const created = await post('/archiveSave', { archive_date: '2026-11-01', platform: 'douyin', followers: 50, likes_favorites: 8, notes_count: 2, confirmed: 1 }, state.a.token)
  assert.equal(created.json.code, 200)
  const id = created.json.data.id

  // 编辑：改粉丝数和日期
  const edited = await post('/archiveSave', { id, archive_date: '2026-11-02', platform: 'douyin', followers: 66, likes_favorites: 9, notes_count: 2 }, state.a.token)
  assert.equal(edited.json.code, 200)
  const after = await post('/archiveList', {}, state.a.token)
  assert.equal(after.json.data.list[0].followers, 66)
  assert.equal(after.json.data.list[0].archive_date, '2026-11-02')

  // 别人改不动（id 属于 a）
  const editByOther = await post('/archiveSave', { id, archive_date: '2026-11-03', platform: 'douyin', followers: 1 }, state.b.token)
  assert.equal(editByOther.json.code, 404)
  // 不存在的 id
  const editMissing = await post('/archiveSave', { id: 999999, archive_date: '2026-11-03' }, state.a.token)
  assert.equal(editMissing.json.code, 404)

  // 数据管理：分页 + 平台筛选 + 搜索日期
  const pageAll = await post('/archivePage', { pageSize: 10, nowPage: 1 }, state.a.token)
  assert.equal(pageAll.json.data.total, 1)
  assert.equal(pageAll.json.data.list[0].id, id)
  const pageByPlatform = await post('/archivePage', { platform: 'douyin', pageSize: 10, nowPage: 1 }, state.a.token)
  assert.equal(pageByPlatform.json.data.total, 1)
  const pageOtherPlatform = await post('/archivePage', { platform: 'bilibili', pageSize: 10, nowPage: 1 }, state.a.token)
  assert.equal(pageOtherPlatform.json.data.total, 0)
  const pageSearch = await post('/archivePage', { search: '2026-11', pageSize: 10, nowPage: 1 }, state.a.token)
  assert.equal(pageSearch.json.data.total, 1)
  const pageSearchMiss = await post('/archivePage', { search: '2025-01', pageSize: 10, nowPage: 1 }, state.a.token)
  assert.equal(pageSearchMiss.json.data.total, 0)

  await post('/archiveDelete', { id }, state.a.token)
})

test('账号档案：本平台实时统计返回当前粉丝/获赞收藏/笔记数', async () => {
  const res = await post('/archiveLocal', {}, state.a.token)
  assert.equal(res.json.code, 200)
  const d = res.json.data
  assert.equal(d.platform, 'local')
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(d.archive_date))
  for (const k of ['followers', 'likes_favorites', 'notes_count']) {
    assert.equal(typeof d[k], 'number', `${k} 应为数字`)
    assert.ok(d[k] >= 0)
  }
})
