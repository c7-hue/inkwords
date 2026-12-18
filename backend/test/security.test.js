// 安全测试：SQL 注入、XSS 存储行为、密码存储、上传类型白名单
// 跑在「已经在运行的后端」上（默认 http://127.0.0.1:3001），用完的测试账号随手删
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const { ready, query, post, registerUser, upload, purgeUser, close, PNG_1X1 } = require('./helpers')

const SQL_PAYLOADS = [
  "' OR '1'='1",
  "admin'--",
  "' OR '1'='1' -- ",
  "1; DROP TABLE users;--",
  "' UNION SELECT null,null,null-- ",
]

let user // 本文件共用一个测试账号，after 统一删

before(async () => {
  await ready
  user = await registerUser('sec')
})

after(async () => {
  if (user) await purgeUser(user.id)
  await close()
})

test('SQL 注入：登录接口无法被常见载荷绕过', async () => {
  for (const p of SQL_PAYLOADS) {
    const res = await post('/login', { name: p, password: p })
    assert.notStrictEqual(res.json.code, 200, `载荷 ${p} 不应登录成功`)
    assert.ok(!res.json.data || !res.json.data.token, `载荷 ${p} 不应签发 token`)
  }
})

test('SQL 注入：注册含注入字符的用户名不引发 500，且不破坏数据表', async () => {
  const res = await post('/register', { name: "sec_inj'; DROP TABLE users;--", password: 'test-pass-123', nickname: 'x' })
  assert.ok([200, 400].includes(res.json.code), `注册应正常受理或拒绝，不应 500，实际：${JSON.stringify(res.json)}`)
  // 注册成功说明参数被当作普通字符串入库；无论哪种结果，users 表都必须完好
  const check = await query('select count(*) as count from users')
  assert.ok(check[0].count > 0, 'users 表在注入尝试后必须存在且有数据')
  // 若真的注册成功了，把这个账号清掉
  if (res.json.code === 200) await purgeUser(res.json.data.id)
})

test('SQL 注入：信息流搜索载荷不报错、不越权出数据', async () => {
  for (const p of SQL_PAYLOADS) {
    const res = await post('/feed', { tab: 'recommend', nowPage: 1, pageSize: 10, searchTerm: p }, user.token)
    assert.strictEqual(res.json.code, 200, `搜索载荷 ${p} 不应导致接口报错`)
    assert.ok(Array.isArray(res.json.data.list), '返回结构应为正常列表')
  }
})

test('SQL 注入：笔记详情 id 载荷返回 400/404 而非 500', async () => {
  for (const p of ['1 OR 1=1', '1; DROP TABLE article;--', "' OR '1'='1"]) {
    const res = await post('/note', { id: p }, user.token)
    assert.ok([400, 404].includes(res.json.code), `id 载荷 ${p} 应被校验拦下，实际：${JSON.stringify(res.json)}`)
  }
})

test('密码安全：注册后库中只存 bcrypt 哈希，不落明文', async () => {
  const u = await registerUser('pwd')
  const rows = await query('select password, password_hash from users where id=?', [u.id])
  assert.strictEqual(rows.length, 1)
  assert.strictEqual(rows[0].password, '', '明文密码列应为空')
  assert.ok(/^\$2[aby]\$/.test(rows[0].password_hash), 'password_hash 应为 bcrypt 格式')
  assert.ok(!rows[0].password_hash.includes(u.password), '哈希里不应能直接看到明文')
  await purgeUser(u.id)
})

test('XSS 存储行为：载荷原样入库、接口不炸（渲染侧是否安全由 e2e 详情页用例把关）', async () => {
  const payload = '<p>x</p><img src="bad" onerror="alert(1)"><script>alert(2)</script>'
  const created = await post('/createNote', { title: '安全测试载荷笔记', content: payload, introduce: 'x', state: 0, visibility: 0 }, user.token)
  assert.strictEqual(created.json.code, 200)
  const id = created.json.data.id
  const detail = await post('/note', { id }, user.token)
  assert.strictEqual(detail.json.code, 200, '含载荷的笔记详情应正常返回')
  assert.ok(detail.json.data.content.includes('onerror'), '服务端应原样存储富文本（过滤交给渲染侧统一消毒）')
})

test('上传安全：html/svg/js/php/exe 等可执行类型一律拒收', async () => {
  const cases = [
    ['evil.html', 'text/html'],
    ['evil.svg', 'image/svg+xml'],
    ['evil.js', 'application/javascript'],
    ['evil.php', 'application/x-php'],
    ['evil.exe', 'application/octet-stream'],
  ]
  for (const [name, type] of cases) {
    const res = await upload(user.token, name, PNG_1X1, type)
    assert.strictEqual(res.status, 400, `${name} 应被拒绝，实际 ${res.status}`)
  }
  // 正常图片仍然能传（白名单没误伤）
  const okRes = await upload(user.token, 'ok.png', PNG_1X1, 'image/png')
  assert.strictEqual(okRes.json.code, 200, '正常 png 应能上传')
})
