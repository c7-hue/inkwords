// 账号与登录态：路由守卫、登录 / 注册 / 退出、按角色分流
const { test, expect, ignoreErrors } = require('./lib/fixture')
const { BACKEND_URL, registerE2EUser, loginViaApi, trackUser, signIn } = require('./lib/backend')

// 在登录页用表单登录
async function loginByForm(page, name, password) {
  await page.goto('/login')
  await page.getByPlaceholder('请输入用户名').fill(name)
  await page.getByPlaceholder('请输入密码').fill(password)
  await page.getByRole('button', { name: '登录' }).click()
}

test.describe('未登录状态', () => {
  test('访问受保护页面会跳到登录页，并记住原目标', async ({ page }) => {
    await page.goto('/favorites')
    await expect(page).toHaveURL(/\/login\?redirect=\/favorites$/)
  })

  test('登录页不会发需要登录态的请求（以前头栏会在登录页偷偷请求资料，控制台一堆 401）', async ({ page }) => {
    const authed = []
    page.on('request', (req) => {
      if (/\/(getUserInfo|dmUnread|myNotes|followStats)(\?|$)/.test(req.url())) authed.push(req.url())
    })
    page.on('response', (res) => {
      if (res.status() === 401) authed.push(`401 ${res.url()}`)
    })
    await page.goto('/login')
    await expect(page.getByText('欢迎回来')).toBeVisible()
    await page.waitForTimeout(800)
    expect(authed, '登录页不应出现带登录态的请求').toEqual([])
  })

  test('直接输一个不存在的地址不会白屏，会回到官网首页', async ({ page }) => {
    await page.goto('/no-such-page-e2e')
    await expect(page).toHaveURL(/\/$/)
  })

  test('官网首页：未登录可看 hero 与真数据卡片，点登录进登录页', async ({ page }) => {
    await page.goto('/')
    // hero 大标题与副标
    await expect(page.getByRole('heading', { name: /用 AI 记录/ })).toBeVisible()
    await expect(page.getByText('墨语 · 基于大语言模型的图文内容创作与分享平台')).toBeVisible()
    // 真数据笔记卡（库里至少有公开过审笔记）
    await expect(page.locator('.note-card').first()).toBeVisible()
    // 右上角登录 → 登录页（张总验收主路径）
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText('欢迎回来')).toBeVisible()
  })

  test('官网五页未登录都能打开', async ({ page }) => {
    // 每页等专属元素渲染稳再跳下一页（dev 下跳太快会把 less 编译请求 abort 成 ERR_ABORTED）
    const pages = [
      { path: '/features', sel: '.hero-card' },
      { path: '/explore', sel: '.site-explore__title' },
      { path: '/help', sel: '.faq' },
      { path: '/about', sel: '.stats-bar__num' },
    ]
    for (const p of pages) {
      await page.goto(p.path)
      await expect(page).toHaveURL(new RegExp(`${p.path}$`))
      await expect(page.locator(p.sel).first()).toBeVisible()
    }
    // 关于页数据条是真接口渲染（数字非空）
    await expect(page.locator('.stats-bar__num').first()).not.toHaveText('')
  })
})

test.describe('登录', () => {
  test('密码错误：提示「密码错误」并留在登录页', async ({ page }) => {
    const user = await registerE2EUser('pw')
    await loginByForm(page, user.name, 'wrong-password')
    await expect(page.getByText('密码错误')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => localStorage.getItem('user'))).toBeNull()
  })

  test('用户不存在：提示并引导去注册页', async ({ page, errors }) => {
    await loginByForm(page, 'no_such_user_e2e', '123456')
    await expect(page.getByText('用户不存在，请先注册')).toBeVisible()
    await expect(page).toHaveURL(/\/register$/)
    // 用户不存在时后端返回 HTTP 401，浏览器会在控制台记一条资源加载失败，这是预期的
    ignoreErrors(errors, /401/)
  })

  test('登录成功：进入信息流，头栏显示昵称，登录态落盘', async ({ page }) => {
    const user = await registerE2EUser('login')
    await loginByForm(page, user.name, user.password)
    await expect(page).toHaveURL(/\/feed$/)
    await expect(page.locator('.user-card__name')).toHaveText(user.nickname)
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('user') || 'null'))
    expect(stored && stored.id).toBe(user.id)
    expect(stored && typeof stored.token).toBe('string')
  })

  test('登录后回到登录前想去的页面', async ({ page }) => {
    const user = await registerE2EUser('goback')
    await page.goto('/favorites')
    await expect(page).toHaveURL(/\/login\?redirect=\/favorites$/)
    await page.getByPlaceholder('请输入用户名').fill(user.name)
    await page.getByPlaceholder('请输入密码').fill(user.password)
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page).toHaveURL(/\/favorites$/)
    await expect(page.getByText('收藏夹是空的，去信息流逛逛吧')).toBeVisible()
  })

  test('退出：清掉登录态并回到登录页，再访问受保护页面仍需登录', async ({ page, context }) => {
    const user = await registerE2EUser('logout')
    await signIn(page, user)
    await page.goto('/mynotes')
    await expect(page).toHaveURL(/\/mynotes$/)
    await page.getByRole('button', { name: '退出' }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.evaluate(() => localStorage.getItem('user'))).toBeNull()
    // 开一个不带登录态脚本的新标签页（同一个浏览器上下文，共享 localStorage）
    const other = await context.newPage()
    await other.goto('/mynotes')
    await expect(other).toHaveURL(/\/login\?redirect=\/mynotes$/)
  })
})

test.describe('按角色分流', () => {
  test('普通用户进不了管理后台，管理员可以', async ({ browser }) => {
    const user = await registerE2EUser('role')
    const demo = await loginViaApi('demo')
    expect(demo.role, 'demo 应是管理员').toBe(1)

    const userCtx = await browser.newContext()
    const userPage = await userCtx.newPage()
    await signIn(userPage, user)
    await userPage.goto('/admin/overview')
    await expect(userPage).toHaveURL(/\/feed$/)
    await userCtx.close()

    const adminCtx = await browser.newContext()
    const adminPage = await adminCtx.newPage()
    await signIn(adminPage, demo)
    await adminPage.goto('/admin/overview')
    await expect(adminPage).toHaveURL(/\/admin\/overview$/)
    await expect(adminPage.locator('.admin-side__brand-name')).toHaveText('墨语 · 管理后台')
    await adminCtx.close()
  })

  test('普通用户直接调管理接口会被 403', async ({ request }) => {
    const user = await registerE2EUser('forbid')
    const res = await request.post(`${BACKEND_URL}/admin/userList`, {
      headers: { authorization: `Bearer ${user.token}` },
      data: { nowPage: 1, pageSize: 10 },
    })
    expect(res.status()).toBe(403)
  })
})

test.describe('注册', () => {
  test('两次密码不一致会提示；注册成功即登录并进入信息流', async ({ page }) => {
    const stamp = Date.now().toString(36)
    const name = `e2e_ui_${stamp}`
    const password = 'e2e-pass-123'
    await page.goto('/register')
    await page.getByPlaceholder('用户名', { exact: true }).fill(name)
    await page.getByPlaceholder('昵称（不填则与用户名相同）').fill('页面注册的测试号')
    await page.getByPlaceholder('密码（至少6位）').fill(password)
    await page.getByPlaceholder('确认密码').fill('another-pass')
    await page.getByRole('button', { name: '注册' }).click()
    await expect(page.getByText('两次输入的密码不一致')).toBeVisible()

    await page.getByPlaceholder('确认密码').fill(password)
    await page.getByRole('button', { name: '注册' }).click()
    await expect(page.getByText('注册成功，欢迎加入！')).toBeVisible()
    await expect(page).toHaveURL(/\/feed$/)
    await expect(page.locator('.user-card__name')).toHaveText('页面注册的测试号')

    // 重名注册被拒
    const dup = await page.request.post(`${BACKEND_URL}/register`, {
      data: { name, password, nickname: '重名' },
    })
    expect((await dup.json()).code).toBe(400)

    // 记下来，teardown 删掉
    const me = await loginViaApi(name, password)
    trackUser(me.id)
  })
})
