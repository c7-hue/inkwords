// 账号与登录校验：注册、登录、token 中间件、资料修改
const test = require('node:test')
const assert = require('node:assert/strict')
const { BASE, ready, post, registerUser, tokenFor, purgeUser, close } = require('./helpers')

const created = []
const track = (user) => { created.push(user); return user }

test.after(async () => {
  for (const user of created) await purgeUser(user.id)
  await close()
})

test('服务根路径与注册状态接口', async () => {
  await ready
  const root = await (await fetch(BASE + '/')).json()
  assert.equal(root.code, 200)
  assert.equal(root.name, '墨语')
  const isRegister = await post('/isRegister')
  assert.equal(isRegister.json.code, 200)
})

test('注册参数校验', async () => {
  await ready
  const noName = await post('/register', { password: '123456' })
  assert.equal(noName.json.code, 400)
  const noPassword = await post('/register', { name: 'someone' })
  assert.equal(noPassword.json.code, 400)
  const shortPassword = await post('/register', { name: 'someone', password: '123' })
  assert.equal(shortPassword.json.code, 400)
  const longName = await post('/register', { name: 'x'.repeat(51), password: '123456' })
  assert.equal(longName.json.code, 400)
})

test('注册 → 登录 → 获取资料的完整链路', async () => {
  await ready
  const user = track(await registerUser('auth'))
  // 注册返回
  // 登录（正确密码）
  const login = await post('/login', { name: user.name, password: user.password })
  assert.equal(login.json.code, 200)
  assert.equal(login.json.data.id, user.id)
  assert.equal(login.json.data.role, 0)
  assert.ok(login.json.data.token)
  // 登录（错误密码 / 不存在的用户）
  const wrong = await post('/login', { name: user.name, password: 'wrong-password' })
  assert.equal(wrong.json.code, 400)
  const ghost = await post('/login', { name: 'no_such_user_xyz', password: '123456' })
  assert.equal(ghost.json.code, 401)
  // 重名注册被拒
  const dup = await post('/register', { name: user.name, password: user.password })
  assert.equal(dup.json.code, 400)
  // 资料接口不泄露密码字段
  const info = await post('/getUserInfo', {}, user.token)
  assert.equal(info.json.code, 200)
  assert.equal(info.json.data.id, user.id)
  assert.equal(info.json.data.name, user.name)
  assert.equal(info.json.data.role, 0)
  assert.equal('password' in info.json.data, false)
  assert.equal('password_hash' in info.json.data, false)
})

test('token 中间件：缺失、伪造、篡改一律 401', async () => {
  await ready
  const user = track(await registerUser('token'))
  const missing = await post('/getUserInfo', {})
  assert.equal(missing.status, 401)
  assert.equal(missing.json.code, 300)
  const garbage = await post('/getUserInfo', {}, 'not-a-jwt')
  assert.equal(garbage.status, 401)
  // 把签名最后一位改掉，模拟篡改
  const token = user.token
  const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')
  const bad = await post('/getUserInfo', {}, tampered)
  assert.equal(bad.status, 401)
  // token 放在请求体里也可以（旧前端的传法）
  const viaBody = await post('/getUserInfo', { token })
  assert.equal(viaBody.json.code, 200)
})

test('修改资料：校验与生效', async () => {
  await ready
  const user = track(await registerUser('profile'))
  const tooLongNickname = await post('/updateUserInfo', { nickname: '长'.repeat(21) }, user.token)
  assert.equal(tooLongNickname.json.code, 400)
  const badEmail = await post('/updateUserInfo', { email: 'not-an-email' }, user.token)
  assert.equal(badEmail.json.code, 400)
  const tooLongBio = await post('/updateUserInfo', { bio: '介'.repeat(201) }, user.token)
  assert.equal(tooLongBio.json.code, 400)
  const empty = await post('/updateUserInfo', {}, user.token)
  assert.equal(empty.json.code, 400)

  const ok = await post('/updateUserInfo', { nickname: '新昵称', email: 'me@example.com', bio: '一句话简介' }, user.token)
  assert.equal(ok.json.code, 200)
  const info = await post('/getUserInfo', {}, user.token)
  assert.equal(info.json.data.nickname, '新昵称')
  assert.equal(info.json.data.email, 'me@example.com')
  assert.equal(info.json.data.bio, '一句话简介')

  // 主页背景图：写入生效、可清空恢复默认
  const bg = await post('/updateUserInfo', { banner: 'bg_test.jpg' }, user.token)
  assert.equal(bg.json.code, 200)
  const infoBanner = await post('/getUserInfo', {}, user.token)
  assert.equal(infoBanner.json.data.banner, 'bg_test.jpg')
  const bgCleared = await post('/updateUserInfo', { banner: '' }, user.token)
  assert.equal(bgCleared.json.code, 200)
  const infoBanner2 = await post('/getUserInfo', {}, user.token)
  assert.equal(infoBanner2.json.data.banner, '')

  // 允许用空字符串清空昵称/简介
  const cleared = await post('/updateUserInfo', { nickname: '', bio: '' }, user.token)
  assert.equal(cleared.json.code, 200)
  const info2 = await post('/getUserInfo', {}, user.token)
  assert.equal(info2.json.data.nickname, '')
  assert.equal(info2.json.data.bio, '')
})

test('修改密码：原密码校验 → 新密码登录生效', async () => {
  await ready
  const user = track(await registerUser('psw'))
  // 缺参数 / 新密码太短
  const missing = await post('/changePassword', { newPsw: 'abcdef' }, user.token)
  assert.equal(missing.json.code, 400)
  const tooShort = await post('/changePassword', { oldPsw: user.password, newPsw: '123' }, user.token)
  assert.equal(tooShort.json.code, 400)
  // 原密码不对
  const wrongOld = await post('/changePassword', { oldPsw: 'not-the-password', newPsw: 'newpass123' }, user.token)
  assert.equal(wrongOld.json.code, 400)
  // 改成功：旧密码失效、新密码能登录
  const ok = await post('/changePassword', { oldPsw: user.password, newPsw: 'newpass123' }, user.token)
  assert.equal(ok.json.code, 200)
  const oldLogin = await post('/login', { name: user.name, password: user.password })
  assert.equal(oldLogin.json.code, 400)
  const newLogin = await post('/login', { name: user.name, password: 'newpass123' })
  assert.equal(newLogin.json.code, 200)
})

test('封禁的账号无法登录，解封后恢复', async () => {
  await ready
  const user = track(await registerUser('banned'))
  const admin = tokenFor('demo', 1, 1)
  const ban = await post('/admin/userStatus', { id: user.id, status: 0 }, admin)
  assert.equal(ban.json.code, 200)
  const bannedLogin = await post('/login', { name: user.name, password: user.password })
  assert.equal(bannedLogin.json.code, 403)
  const unban = await post('/admin/userStatus', { id: user.id, status: 1 }, admin)
  assert.equal(unban.json.code, 200)
  const login = await post('/login', { name: user.name, password: user.password })
  assert.equal(login.json.code, 200)
})
