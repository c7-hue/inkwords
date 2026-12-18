// 状态机测试：笔记生命周期的每条状态迁移边都走一遍
// 状态模型：state（0 草稿 / 1 发布）× audit_status（0 待审 / 1 通过 / 2 驳回）
// 迁移图：新建草稿 → 发布(待审) → 通过 → 编辑(回待审) → 驳回(带理由) → 再编辑(回待审) → 再通过 → 删除
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const { ready, post, registerUser, tokenFor, purgeUser, close } = require('./helpers')

let user
let admin

before(async () => {
  await ready
  user = await registerUser('state')
  admin = tokenFor('demo', 1, 1) // 种子管理员，只读其权限不改其数据
})

after(async () => {
  if (user) await purgeUser(user.id)
  await close()
})

// 辅助：查笔记当前状态
const stateOf = async (id, token) => (await post('/noteForEdit', { id }, token)).json.data

test('笔记全生命周期状态迁移', async () => {
  // ① 新建草稿：state=0，不进任何公开语义
  const draft = await post('/createNote', { title: '状态机笔记', content: '<p>初稿</p>', state: 0, visibility: 1 }, user.token)
  assert.strictEqual(draft.json.code, 200)
  const id = draft.json.data.id
  assert.strictEqual(draft.json.data.state, 0)
  let feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 100 }, admin)
  assert.ok(!feed.json.data.list.some((n) => n.id === id), '草稿不应出现在信息流')

  // ② 草稿 → 发布：普通用户公开发布进入待审
  const pub = await post('/updateNote', { articleId: id, value: { state: 1, visibility: 1 } }, user.token)
  assert.strictEqual(pub.json.code, 200)
  assert.strictEqual((await stateOf(id, user.token)).audit_status, 0, '发布后应待审核')

  // ③ 待审 → 通过：进入信息流
  const approve = await post('/admin/auditAction', { id, status: 1 }, admin)
  assert.strictEqual(approve.json.code, 200)
  feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 100 }, admin)
  assert.ok(feed.json.data.list.some((n) => n.id === id), '通过后应出现在信息流')

  // ④ 已通过 → 编辑正文 → 重新待审（D6 缺口已于 2026-12-17 修复：防"过审后偷换内容"）
  const edit = await post('/updateNote', { articleId: id, value: { content: '<p>修改后的正文</p>' } }, user.token)
  assert.strictEqual(edit.json.code, 200)
  assert.strictEqual((await stateOf(id, user.token)).audit_status, 0, '已过审内容被编辑后必须重新待审')
  feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 100 }, admin)
  assert.ok(!feed.json.data.list.some((n) => n.id === id), '重新待审期间应退出信息流')

  // ⑤ 管理员对在线笔记执行驳回（必须带理由）：作者可见理由，笔记退出信息流
  const noReason = await post('/admin/auditAction', { id, status: 2 }, admin)
  assert.strictEqual(noReason.json.code, 400, '驳回不给理由应 400')
  const reject = await post('/admin/auditAction', { id, status: 2, reason: '内容不完整' }, admin)
  assert.strictEqual(reject.json.code, 200)
  const mine = await post('/myNotes', { nowPage: 1, pageSize: 50 }, user.token)
  const myNote = mine.json.data.list.find((n) => n.id === id)
  assert.strictEqual(myNote.audit_status, 2)
  assert.strictEqual(myNote.audit_reason, '内容不完整', '作者应能看到驳回理由')
  feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 100 }, admin)
  assert.ok(!feed.json.data.list.some((n) => n.id === id), '被驳回应退出信息流')

  // ⑥ 驳回 → 再编辑 → 回待审（既有设计规则）→ 通过
  await post('/updateNote', { articleId: id, value: { content: '<p>补充完整后的正文</p>' } }, user.token)
  assert.strictEqual((await stateOf(id, user.token)).audit_status, 0, '驳回后编辑应重新待审')
  await post('/admin/auditAction', { id, status: 1 }, admin)
  assert.strictEqual((await stateOf(id, user.token)).audit_status, 1)

  // ⑦ 删除：详情 404，信息流消失
  const del = await post('/deleteNote', { id }, user.token)
  assert.strictEqual(del.json.code, 200)
  const gone = await post('/note', { id }, user.token)
  assert.strictEqual(gone.json.code, 404, '删除后详情应 404')
})

test('非法状态迁移：用户不能通过 updateNote 白名单之外的字段篡改审核状态', async () => {
  const created = await post('/createNote', { title: '防篡改笔记', content: 'x', state: 0, visibility: 1 }, user.token)
  const id = created.json.data.id
  // 尝试直接提交 audit_status=1 自审自批
  await post('/updateNote', { articleId: id, value: { state: 1, visibility: 1, audit_status: 1 } }, user.token)
  const cur = await stateOf(id, user.token)
  assert.strictEqual(cur.audit_status, 0, '普通用户发布后必须仍是待审，不能自审自批')
})
