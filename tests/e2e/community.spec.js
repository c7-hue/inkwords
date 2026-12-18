// 社区互动：审核流水线、点赞 / 收藏 / 评论、关注、私信
// 所有互动都发生在「测试账号」和它自己的笔记之间，种子账号只读不写
const { test, expect } = require('./lib/fixture')
const { registerE2EUser, loginViaApi, signIn, post, waitApi } = require('./lib/backend')
const { openPage } = require('./lib/layout')

test.describe('审核 → 信息流 → 互动', () => {
  test.describe.configure({ mode: 'serial' })

  const stamp = Date.now().toString(36)
  const title = `e2e 待审笔记 ${stamp}`
  let author
  let admin
  let note

  test.beforeAll(async () => {
    author = await registerE2EUser('author')
    admin = await loginViaApi('demo')
    const res = await post('/createNote', {
      title,
      content: '<p>这是一篇等待审核的 e2e 测试正文</p>',
      introduce: 'e2e 测试简介',
      label: ['Vue3'],
      visibility: 1,
    }, author.token)
    expect(res.json.code).toBe(200)
    note = res.json.data
    expect(note.audit_status, '普通用户公开发布应进入待审').toBe(0)
  })

  test('待审笔记不会出现在其他人的信息流里', async () => {
    const feed = await post('/feed', { tab: 'recommend', pageSize: 100, nowPage: 1 }, admin.token)
    expect(feed.json.code).toBe(200)
    expect(feed.json.data.list.some((n) => n.id === note.id), '待审笔记不应公开').toBe(false)
    const view = await post('/note', { id: note.id }, admin.token)
    expect(view.json.code, '管理员可以预览待审笔记').toBe(200)
  })

  test('管理员在后台通过审核', async ({ page }) => {
    await signIn(page, admin)
    await openPage(page, '/admin/audit', 'admin/auditList')
    const card = page.locator('.arow', { hasText: title })
    await expect(card).toHaveCount(1)
    await card.getByRole('button', { name: '通过' }).click()
    await expect(page.getByText('已通过，社区可见')).toBeVisible()
    await expect(card).toHaveCount(0)
  })

  test('通过后进入信息流；点赞、收藏、评论、收藏页、个人主页统计都跟着变', async ({ page }) => {
    await signIn(page, author)
    await openPage(page, '/feed', 'feed')
    // 推荐流按热度排序（赞x3+藏x4+评x2），刚通过审核的新笔记热度为 0，会被有数据的老笔记挤出第一页；
    // 用搜索精确定位（搜索接口按 id desc 排，唯一标题必在第一位）
    const searchBox = page.locator('.feed__search')
    await searchBox.fill(title)
    const searched = waitApi(page, 'feed')
    await searchBox.press('Enter')
    await searched
    const card = page.locator('.note-card', { hasText: title })
    await expect(card).toHaveCount(1)
    await card.click()
    await expect(page).toHaveURL(new RegExp(`/note\\?id=${note.id}`))
    await expect(page.locator('.note-title')).toHaveText(title)
    await expect(page.locator('.audit-banner')).toHaveCount(0)

    // 点赞 → 再点一次取消（2026-12-15 起点赞按钮换成爱心图标 PraiseHeart，文本只剩计数）
    const praise = page.locator('.action-bar .action').first()
    await expect(praise).toHaveText('0')
    await praise.click()
    await expect(praise).toHaveText('1')
    await expect(praise).toHaveClass(/on/)
    await praise.click()
    await expect(praise).toHaveText('0')
    await praise.click()
    await expect(praise).toHaveText('1')

    // 收藏
    const fav = page.locator('.action-bar .action').nth(1)
    await expect(fav).toHaveText('☆ 收藏')
    await fav.click()
    await expect(fav).toHaveText('⭐ 已收藏')

    // 评论
    await page.getByPlaceholder('说点什么吧（100字以内）').fill('e2e 评论一条')
    const commented = waitApi(page, 'commentPost')
    await page.getByRole('button', { name: '发表评论' }).click()
    await commented
    await expect(page.locator('.comment-item .comment-text')).toHaveText('e2e 评论一条')
    await expect(page.locator('.comments__title')).toHaveText('评论（1）')

    // 收藏页
    await page.goto('/favorites')
    await expect(page.locator('.my-favs__bar .title')).toHaveText('我的收藏（1）')
    await expect(page.locator('.fav-row__title')).toHaveText(title)

    // 个人主页：1 篇公开笔记、1 个赞
    await page.goto('/profile')
    await expect(page.locator('.profile-view__card .stat').first()).toHaveText('1 笔记')
    await expect(page.locator('.profile-view__card .stat').last()).toHaveText('1 获赞')
    await expect(page.locator('.profile-view__tabs .tab.active')).toHaveText('笔记')
    await expect(page.locator('.profile-view__grid .p-card__title')).toHaveText(title)

    // 收藏页签：刚收藏的那条
    await page.locator('.profile-view__tabs .tab', { hasText: '收藏' }).click()
    await expect(page.locator('.profile-view__grid .p-card__title')).toHaveText(title)

    // 赞过页签：刚赞过的那条
    await page.locator('.profile-view__tabs .tab', { hasText: '赞过' }).click()
    await expect(page.locator('.profile-view__grid .p-card__title')).toHaveText(title)

    // 私密页签：空态
    await page.locator('.profile-view__tabs .tab', { hasText: '私密' }).click()
    await expect(page.locator('.empty')).toContainText('还没有私密笔记')
  })
})

test.describe('关注', () => {
  test('关注 / 取关：主页按钮、关注列表、个人主页统计三处一致', async ({ page }) => {
    const user = await registerE2EUser('follow')
    const demo = await loginViaApi('demo')
    const demoName = demo.nickname || demo.name
    const before = (await post('/userProfile', { uid: demo.id }, demo.token)).json.data.follower_count
    await signIn(page, user)

    await page.goto(`/profile?uid=${demo.id}`)
    const card = page.locator('.profile-view__card')
    const followBtn = card.getByRole('button', { name: '关注', exact: true })
    await expect(followBtn).toBeVisible()
    await followBtn.click()
    await expect(card.getByRole('button', { name: '已关注' })).toBeVisible()
    await expect(card.locator('.stat').nth(1)).toHaveText(`${before + 1} 粉丝`)

    await page.goto('/follow')
    await expect(page.locator('.tab.active')).toHaveText('我关注的（1）')
    await expect(page.locator('.user-row .user-name')).toHaveText(demoName)

    // 新设置页（15 画板）无社区数据卡，改在自己的个人主页核对「关注」数
    await page.goto(`/profile?uid=${user.id}`)
    const mine = page.locator('.profile-view__card')
    await expect(mine.locator('.stat').nth(2)).toHaveText('1 关注')

    await page.goto('/follow')
    await page.locator('.user-row').getByRole('button', { name: '已关注' }).click()
    await expect(page.getByText('已取消关注')).toBeVisible()
    await expect(page.locator('.tab.active')).toHaveText('我关注的（0）')
    await expect(page.getByText('还没有关注的人')).toBeVisible()

    await page.goto(`/profile?uid=${demo.id}`)
    await expect(card.locator('.stat').nth(1)).toHaveText(`${before} 粉丝`)
  })
})

test.describe('私信', () => {
  test('收到私信有未读数；打开会话后清零；回复对方能收到', async ({ page }) => {
    const user = await registerE2EUser('dm')
    const demo = await loginViaApi('demo')
    const demoName = demo.nickname || demo.name
    const sent = await post('/dmSend', { toId: user.id, content: 'e2e：这是一条测试私信' }, demo.token)
    expect(sent.json.code).toBe(200)

    await signIn(page, user)
    await openPage(page, '/messages', 'dmConversations')
    // 消息中心默认「全部」页签，私信在独立页签里
    await page.locator('.msg-tab', { hasText: '私信' }).click()
    const conv = page.locator('.conv-item', { hasText: demoName })
    await expect(conv).toHaveCount(1)
    await expect(conv.locator('.badge')).toHaveText('1')
    await expect(page.locator('.nav-item__badge')).toBeVisible()

    await conv.click()
    await expect(page.locator('.dm-view__chat__head')).toHaveText(demoName)
    await expect(page.locator('.bubble', { hasText: 'e2e：这是一条测试私信' })).toHaveCount(1)
    await expect(conv.locator('.badge')).toBeHidden()

    await page.getByPlaceholder('输入私信内容（100字以内）').fill('e2e：收到，回复你')
    const replied = waitApi(page, 'dmSend')
    await page.getByRole('button', { name: '发送' }).click()
    await replied
    await expect(page.locator('.bubble-row.mine .bubble')).toHaveText('e2e：收到，回复你')

    // 对那边能看到回复；不能给自己发
    const chat = await post('/dmChat', { uid: user.id }, demo.token)
    expect(chat.json.data.list.some((m) => m.content === 'e2e：收到，回复你')).toBe(true)
    const self = await post('/dmSend', { toId: user.id, content: '自言自语' }, user.token)
    expect(self.json.code).toBe(400)
  })
})

test.describe('站内通知', () => {
  test('收到赞/评论/关注通知：页签徽标、列表文案、全部已读', async ({ page }) => {
    const user = await registerE2EUser('notice')
    const demo = await loginViaApi('demo')
    // 用户发笔记 → demo 过审 → demo 点赞+评论+关注（三种通知各一）
    const create = await post('/createNote', { title: 'e2e 通知测试笔记', content: '<p>正文</p>' }, user.token)
    const noteId = create.json.data.id
    await post('/admin/auditAction', { id: noteId, status: 1 }, demo.token)
    await post('/praise', { articleId: noteId }, demo.token)
    await post('/commentPost', { articleId: noteId, content: 'e2e：写得不错' }, demo.token)
    await post('/follow', { followingId: user.id }, demo.token)

    await signIn(page, user)
    await openPage(page, '/messages', 'noticeList')
    // 「全部」页签：三类通知都在，评论带引用
    await expect(page.locator('.msg-row', { hasText: '赞了你的笔记' })).toHaveCount(1)
    await expect(page.locator('.msg-row', { hasText: '评论了你的笔记' })).toHaveCount(1)
    await expect(page.locator('.msg-row', { hasText: '关注了你' })).toHaveCount(1)
    await expect(page.getByText('“e2e：写得不错”')).toBeVisible()
    // 页签徽标各为 1
    await expect(page.locator('.msg-tab', { hasText: '评论' }).locator('.msg-tab__badge')).toHaveText('1')
    await expect(page.locator('.msg-tab', { hasText: '点赞' }).locator('.msg-tab__badge')).toHaveText('1')
    // 切「点赞」页签只剩赞
    await page.locator('.msg-tab', { hasText: '点赞' }).click()
    await expect(page.locator('.msg-row', { hasText: '赞了你的笔记' })).toHaveCount(1)
    await expect(page.locator('.msg-row', { hasText: '评论了你的笔记' })).toHaveCount(0)
    // 全部已读 → 未读点与徽标消失
    await page.locator('.msg-tab', { hasText: '全部' }).click()
    await page.locator('.messages__readall').click()
    await expect(page.locator('.msg-row__dot')).toHaveCount(0)
    await expect(page.locator('.msg-tab__badge')).toHaveCount(0)
  })
})
