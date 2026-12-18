// 管理后台：用户禁用 / 启用，评论管理，私信管理，内容审核驳回
// 管理员用种子账号 demo（只读它的身份，不改它的内容），被操作的都是测试账号
const { test, expect } = require('./lib/fixture')
const { registerE2EUser, loginViaApi, signIn, post, waitApi } = require('./lib/backend')
const { openPage } = require('./lib/layout')

const confirmPop = (page) => page.locator('.yk-popconfirm__button-group').getByRole('button', { name: '确认' }).click()

test.describe('用户管理', () => {
  test('搜索用户 → 禁用（无法登录）→ 启用（恢复登录）', async ({ page }) => {
    const user = await registerE2EUser('ban')
    const demo = await loginViaApi('demo')
    await signIn(page, demo)
    await openPage(page, '/admin/users', 'admin/userList')

    const search = page.getByPlaceholder('🔍  搜索昵称 / 账号')
    await search.fill(user.name)
    const listed = waitApi(page, 'admin/userList')
    await search.press('Enter')
    await listed
    const row = page.locator('.urow', { hasText: user.name })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('正常')

    // 禁用（弹层确认）
    const banned = waitApi(page, 'admin/userStatus')
    await row.getByText('禁用', { exact: true }).click()
    await confirmPop(page)
    await banned
    await expect(row.locator('.status-pill')).toHaveText('禁用')
    const loginBanned = await post('/login', { name: user.name, password: user.password })
    expect(loginBanned.json.code, '禁用后不能登录').toBe(403)

    // 启用（以前触发器有两个根节点，点「启用」没反应，靠 key 重建）
    const unbanned = waitApi(page, 'admin/userStatus')
    await row.getByText('启用', { exact: true }).click()
    await confirmPop(page)
    await unbanned
    await expect(row.locator('.status-pill')).toHaveText('正常')
    const loginOk = await post('/login', { name: user.name, password: user.password })
    expect(loginOk.json.code).toBe(200)
  })
})

test.describe('评论管理', () => {
  test('搜索命中 → meta 完整 → 删除后消失', async ({ page }) => {
    const author = await registerE2EUser('cm_author')
    const speaker = await registerE2EUser('cm_speaker')
    const admin = await loginViaApi('demo')
    const title = `e2e 评论管理笔记 ${Date.now().toString(36)}`
    const created = await post('/createNote', { title, content: '<p>评论管理用</p>', visibility: 1 }, author.token)
    const noteId = created.json.data.id
    await post('/admin/auditAction', { id: noteId, status: 1 }, admin.token)
    const unique = `独特评论${Date.now().toString(36)}`
    const posted = await post('/commentPost', { articleId: noteId, content: unique }, speaker.token)
    expect(posted.json.code).toBe(200)

    await signIn(page, admin)
    await openPage(page, '/admin/comments', 'admin/commentList')

    // 搜索命中：内容 + meta（《笔记标题》· 昵称 · 相对时间）
    const searchBox = page.getByPlaceholder('🔍 搜索评论内容')
    await searchBox.fill(unique)
    const searched = waitApi(page, 'admin/commentList')
    await searchBox.press('Enter')
    await searched
    const row = page.locator('.crow', { hasText: unique })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText(`《${title}》`)
    await expect(row).toContainText('测试账号')

    // 删除（popconfirm 确认）后行消失、接口数据同步
    const deleted = waitApi(page, 'admin/commentDelete')
    await row.locator('.crow__del').click()
    await confirmPop(page)
    await deleted
    await expect(page.locator('.crow', { hasText: unique })).toHaveCount(0)
  })
})

test.describe('私信管理', () => {
  test('列表显示双方昵称 → 删除后消失', async ({ page }) => {
    const from = await registerE2EUser('dm_from')
    const to = await registerE2EUser('dm_to')
    const admin = await loginViaApi('demo')
    const unique = `需要管理员看到的私信${Date.now().toString(36)}`
    const sent = await post('/dmSend', { toId: to.id, content: unique }, from.token)
    expect(sent.json.code).toBe(200)

    await signIn(page, admin)
    await openPage(page, '/admin/dms', 'admin/dmList')
    await expect(page.getByText('管理员可查看全站私信、删除违规内容')).toBeVisible()

    const row = page.locator('.drow', { hasText: unique })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('测试账号 → 测试账号')

    const deleted = waitApi(page, 'admin/dmDelete')
    await row.locator('.drow__del').click()
    await confirmPop(page)
    await deleted
    await expect(page.locator('.drow', { hasText: unique })).toHaveCount(0)
  })
})

test.describe('内容审核', () => {
  test('驳回要填理由；作者在「我的笔记」能看到驳回理由，笔记不会公开', async ({ page }) => {
    const author = await registerE2EUser('reject')
    const admin = await loginViaApi('demo')
    const title = `e2e 待驳回笔记 ${Date.now().toString(36)}`
    const created = await post('/createNote', { title, content: '<p>准备被驳回的正文</p>', visibility: 1 }, author.token)
    expect(created.json.code).toBe(200)
    const id = created.json.data.id

    await signIn(page, admin)
    await openPage(page, '/admin/audit', 'admin/auditList')
    const card = page.locator('.arow', { hasText: title })
    await expect(card).toHaveCount(1)
    await card.getByRole('button', { name: '驳回' }).click()
    const modal = page.locator('.yk-modal', { hasText: '驳回笔记' })
    await expect(modal).toBeVisible()
    // 空理由提交不了
    await modal.getByRole('button', { name: '确定' }).click()
    await expect(page.getByText('请填写驳回理由')).toBeVisible()
    await modal.getByPlaceholder('填写驳回理由（将展示给作者）').fill('e2e 驳回理由：测试内容')
    await modal.getByRole('button', { name: '确定' }).click()
    // toast 提示（页面常驻 chip 也叫「已驳回」，不能直接 getByText，会命中两个元素）
    await expect(page.locator('.yk-message', { hasText: '已驳回' })).toBeVisible()
    await expect(card).toHaveCount(0)

    // 「已驳回」chips：能看到这篇笔记和驳回原因（expect 自带重试，等列表刷新）
    await page.locator('.chip', { hasText: '已驳回' }).click()
    const rejRow = page.locator('.arow', { hasText: title })
    await expect(rejRow).toHaveCount(1)
    await expect(rejRow).toContainText('驳回原因：e2e 驳回理由：测试内容')
    // 回到待审核 tab
    await page.locator('.chip', { hasText: '待审核' }).click()

    // 作者视角
    const mine = await page.context().newPage()
    await signIn(mine, author)
    await openPage(mine, '/mynotes', 'myNotes')
    const row = mine.locator('.note-row', { hasText: title })
    await expect(row).toContainText('已驳回')
    await expect(row).toContainText('原因：e2e 驳回理由：测试内容')

    // 别人看不到
    const viewer = await registerE2EUser('viewer')
    const feed = await post('/feed', { tab: 'recommend', pageSize: 100, nowPage: 1 }, viewer.token)
    expect(feed.json.data.list.some((n) => n.id === id), '被驳回的笔记不应出现在信息流').toBe(false)
    const detail = await post('/note', { id }, viewer.token)
    expect(detail.json.code, '被驳回的笔记别人打不开').toBe(403)
  })
})
