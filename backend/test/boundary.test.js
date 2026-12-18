// 边界值专项测试：所有输入框的「临界值 ±1」都过一遍
// 方法：等价类划分 + 边界值分析（列宽上限来自 information_schema 实测值）
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const { ready, query, post, registerUser, purgeUser, close } = require('./helpers')

let user

before(async () => {
  await ready
  user = await registerUser('boundary')
})

after(async () => {
  if (user) await purgeUser(user.id)
  await query('delete from `users` where name like ?', ['bd\_%'])
  await close()
})

test('注册：账号名 50 字符可注册，51 字符被拒', async () => {
  const stamp = Date.now().toString(36)
  const ok = await post('/register', { name: ('bd_' + stamp + 'x'.repeat(50)).slice(0, 50), password: 'test-pass-123' })
  assert.strictEqual(ok.json.code, 200, '50 字符账号应注册成功')
  if (ok.json.code === 200) await purgeUser(ok.json.data.id)
  const over = await post('/register', { name: 'bd_' + stamp + 'x'.repeat(51), password: 'test-pass-123' })
  assert.strictEqual(over.json.code, 400, '51 字符账号应被 400 拒绝')
})

test('注册：密码 5/6/50/51 四个边界', async () => {
  const stamp = Date.now().toString(36)
  const mk = (i) => `bd_${stamp}_${i}`
  const tooShort = await post('/register', { name: mk(1), password: '12345' })
  assert.strictEqual(tooShort.json.code, 400, '5 位密码应拒绝')
  const minOk = await post('/register', { name: mk(2), password: '123456' })
  assert.strictEqual(minOk.json.code, 200, '6 位密码应成功')
  if (minOk.json.code === 200) await purgeUser(minOk.json.data.id)
  const maxOk = await post('/register', { name: mk(3), password: 'a'.repeat(50) })
  assert.strictEqual(maxOk.json.code, 200, '50 位密码应成功')
  if (maxOk.json.code === 200) await purgeUser(maxOk.json.data.id)
  const tooLong = await post('/register', { name: mk(4), password: 'a'.repeat(51) })
  assert.strictEqual(tooLong.json.code, 400, '51 位密码应拒绝')
})

test('注册：昵称 50 字符可用，51 字符返回 400（修复前漏到 SQL 报 500）', async () => {
  const stamp = Date.now().toString(36)
  const ok = await post('/register', { name: `bd_nick50_${stamp}`, password: 'test-pass-123', nickname: 'n'.repeat(50) })
  assert.strictEqual(ok.json.code, 200)
  if (ok.json.code === 200) await purgeUser(ok.json.data.id)
  const over = await post('/register', { name: `bd_nick51_${stamp}`, password: 'test-pass-123', nickname: 'n'.repeat(51) })
  assert.strictEqual(over.json.code, 400, '昵称 51 字符应 400 而非 500')
  assert.match(over.json.message, /50/)
})

test('笔记标题：200 字可发布，201 字返回 400（修复前漏到 SQL 报 500）', async () => {
  const ok = await post('/createNote', { title: 't'.repeat(200), content: 'x', state: 0, visibility: 0 }, user.token)
  assert.strictEqual(ok.json.code, 200, '200 字标题应成功')
  const over = await post('/createNote', { title: 't'.repeat(201), content: 'x', state: 0, visibility: 0 }, user.token)
  assert.strictEqual(over.json.code, 400, '201 字标题应 400 而非 500')
})

test('随笔标题：100 字可保存，101 字返回 400（修复前漏到 SQL 报 500）', async () => {
  const ok = await post('/createDiary', { value: { title: 'd'.repeat(100), content: 'x' } }, user.token)
  assert.strictEqual(ok.json.code, 200, '100 字随笔标题应成功')
  const over = await post('/createDiary', { value: { title: 'd'.repeat(101), content: 'x' } }, user.token)
  assert.strictEqual(over.json.code, 400, '101 字随笔标题应 400 而非 500')
})

test('评论：100 字可发，101 字被拒', async () => {
  const note = await post('/createNote', { title: '边界值测试笔记', content: 'x', state: 0, visibility: 0 }, user.token)
  const nid = note.json.data.id
  const ok = await post('/commentPost', { articleId: nid, content: 'c'.repeat(100) }, user.token)
  assert.strictEqual(ok.json.code, 200)
  const over = await post('/commentPost', { articleId: nid, content: 'c'.repeat(101) }, user.token)
  assert.strictEqual(over.json.code, 400)
})

test('私信：100 字可发，101 字被拒', async () => {
  const peer = await registerUser('bd_peer')
  const ok = await post('/dmSend', { toId: peer.id, content: 'm'.repeat(100) }, user.token)
  assert.strictEqual(ok.json.code, 200)
  const over = await post('/dmSend', { toId: peer.id, content: 'm'.repeat(101) }, user.token)
  assert.strictEqual(over.json.code, 400)
  await purgeUser(peer.id)
})

test('分组名：20 字可建，21 字被拒', async () => {
  const ok = await post('/addSubset', { value: { subset_name: 's'.repeat(20), classify: 0 } }, user.token)
  assert.strictEqual(ok.json.code, 200)
  const over = await post('/addSubset', { value: { subset_name: 's'.repeat(21), classify: 0 } }, user.token)
  assert.strictEqual(over.json.code, 400)
})

test('分页边界：nowPage=0 与超大 pageSize 不应报错', async () => {
  const p0 = await post('/feed', { tab: 'recommend', nowPage: 0, pageSize: 10 }, user.token)
  assert.strictEqual(p0.json.code, 200)
  const huge = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 99999 }, user.token)
  assert.strictEqual(huge.json.code, 200)
  const neg = await post('/feed', { tab: 'recommend', nowPage: -1, pageSize: 10 }, user.token)
  assert.ok([200, 400].includes(neg.json.code), '负数页码不应 500')
})
