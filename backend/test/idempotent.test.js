// 并发幂等测试：模拟用户「双击/狂点/刷新重提」——并行相同请求不应产生重复数据
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const { ready, query, post, registerUser, purgeUser, close } = require('./helpers')

let user
let noteId

before(async () => {
  await ready
  user = await registerUser('idem')
  const note = await post('/createNote', { title: '幂等测试笔记', content: 'x', state: 0, visibility: 0 }, user.token)
  noteId = note.json.data.id
})

after(async () => {
  if (user) await purgeUser(user.id)
  await query('delete from `users` where name like ?', ['idem\_%'])
  await close()
})

test('点赞狂点：并行 5 个 toggle，praise 表最多 1 行，无 500', async () => {
  const results = await Promise.all(
    Array.from({ length: 5 }, () => post('/praise', { articleId: noteId }, user.token)),
  )
  for (const r of results) assert.ok([200, 400].includes(r.json.code), `toggle 不应 500，实际 ${r.json.code}`)
  const rows = await query('select count(*) c from praise where user_id=? and article_id=?', [String(user.id), noteId])
  assert.ok(rows[0].c <= 1, `唯一约束下最多 1 行点赞记录，实际 ${rows[0].c}`)
})

test('收藏狂点：并行 5 个 toggle，favorites 表最多 1 行', async () => {
  await Promise.all(Array.from({ length: 5 }, () => post('/fav', { articleId: noteId }, user.token)))
  const rows = await query('select count(*) c from favorites where user_id=? and article_id=?', [String(user.id), noteId])
  assert.ok(rows[0].c <= 1, `收藏记录最多 1 行，实际 ${rows[0].c}`)
})

test('同名注册：并行 2 个相同账号名，最多一个成功', async () => {
  const name = `idem_dup_${Date.now().toString(36)}`
  const results = await Promise.all([
    post('/register', { name, password: 'test-pass-123' }),
    post('/register', { name, password: 'test-pass-123' }),
  ])
  const okCount = results.filter((r) => r.json.code === 200).length
  assert.ok(okCount <= 1, '同名账号并行注册最多成功一个')
  for (const r of results) if (r.json.code === 200) await purgeUser(r.json.data.id)
})

test('重复提交评论：相同内容连发 3 次是 3 条独立评论（产品语义：用户确实发了 3 次），但删除单条只删自己', async () => {
  const contents = '幂等评论' + Date.now().toString(36)
  await Promise.all(Array.from({ length: 3 }, () => post('/commentPost', { articleId: noteId, content: contents }, user.token)))
  const rows = await query('select id from `comment` where article_id=? and content=?', [noteId, contents])
  assert.strictEqual(rows.length, 3, '三次提交应是三条评论（防重由前端按钮置灰负责）')
  // 删一条还剩两条
  await post('/deleteComment', { id: rows[0].id }, user.token)
  const left = await query('select count(*) c from `comment` where article_id=? and content=?', [noteId, contents])
  assert.strictEqual(left[0].c, 2)
})
