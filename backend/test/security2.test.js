// 安全测试（OWASP 补充）：JWT 算法混淆 / 弱密钥伪造 / 敏感字段泄露 / 目录遍历 / 安全响应头
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const jwt = require('jsonwebtoken')
const { BASE, ready, post, registerUser, purgeUser, close } = require('./helpers')

let user

before(async () => {
  await ready
  user = await registerUser('sec2')
})

after(async () => {
  if (user) await purgeUser(user.id)
  await close()
})

// 手工拼一个 alg=none 的伪造 token（无签名），尝试扮演管理员
const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
const noneToken = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ id: 'demo', uid: 1, role: 1, time: new Date() })}.`

test('JWT 算法混淆：alg=none 伪造的管理员 token 一律 401', async () => {
  const res = await post('/admin/stats', {}, noneToken)
  assert.strictEqual(res.status, 401, 'alg=none token 不应通过校验')
})

test('JWT 弱密钥伪造：用错误密钥签的 token 一律 401', async () => {
  const forged = jwt.sign({ id: 'demo', uid: 1, role: 1 }, 'wrong-secret')
  const res = await post('/admin/stats', {}, forged)
  assert.strictEqual(res.status, 401, '错误密钥签发的 token 不应通过校验')
})

test('敏感信息泄露：登录/资料/信息流响应不得携带 password 或 password_hash 字段', async () => {
  const login = await post('/login', { name: user.name, password: user.password })
  assert.strictEqual(login.json.code, 200)
  assert.ok(!('password_hash' in login.json.data), '登录响应不应含 password_hash')
  assert.ok(!login.json.data.password, '登录响应不应含明文密码字段')

  const info = await post('/getUserInfo', {}, user.token)
  const flat = JSON.stringify(info.json)
  assert.ok(!flat.includes('password_hash'), '用户资料接口不应泄露 password_hash')

  const feed = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 5 }, user.token)
  assert.ok(!JSON.stringify(feed.json).includes('password'), '信息流响应不应含任何 password 字段')
})

test('目录遍历：/files/.. 形式的路径探测拿不到源码', async () => {
  for (const p of ['/files/..%2Fblog.js', '/files/..%2F..%2Fpackage.json', '/files/%2e%2e%2fconfig%2fdefault.js']) {
    const res = await fetch(BASE + p)
    const text = await res.text()
    assert.ok(res.status !== 200 || !text.includes('require('), `路径 ${p} 不应返回源码`)
  }
})

test('安全响应头：nosniff / frame-options / referrer-policy 齐备', async () => {
  const res = await fetch(BASE + '/')
  assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff')
  assert.strictEqual(res.headers.get('x-frame-options'), 'SAMEORIGIN')
  assert.strictEqual(res.headers.get('referrer-policy'), 'same-origin')
})

test('AI 接口：未携带 token 一律 401', async () => {
  const res = await post('/ai/chat', { message: 'hi' })
  assert.strictEqual(res.status, 401)
})

test('登录限流：同一账号 5 分钟内失败 20 次后返回 429，换账号不受影响', async () => {
  const u = await registerUser('rl_target')
  // 前 20 次失败都应是 400（密码错误），第 21 次触发限流
  for (let i = 0; i < 20; i++) {
    const r = await post('/login', { name: u.name, password: 'wrong-password' })
    assert.strictEqual(r.json.code, 400, `第 ${i + 1} 次失败应为 400 而非 ${r.json.code}`)
  }
  const blocked = await post('/login', { name: u.name, password: 'wrong-password' })
  assert.strictEqual(blocked.status, 429, '第 21 次失败应被限流 429')
  // 换一个账号名（限流按 IP+账号名计数）不受影响
  const other = await registerUser('rl_other')
  const ok = await post('/login', { name: other.name, password: other.password })
  assert.strictEqual(ok.json.code, 200, '其他账号不应被误伤')
  await purgeUser(u.id)
  await purgeUser(other.id)
})
