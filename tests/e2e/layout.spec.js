// 排版：列表卡片等宽居中、空状态居中、页脚贴底且是墨语自己的文案、页面不横向滚动、左侧菜单都能点开
const { test, expect } = require('./lib/fixture')
const { registerE2EUser, loginViaApi, signIn, post } = require('./lib/backend')
const { openPage, expectUniformCards, expectEmptyCentered, expectFooterHealthy } = require('./lib/layout')

test.describe('有内容的列表', () => {
  test('信息流：卡片等宽、整行铺满居中', async ({ page }) => {
    const demo = await loginViaApi('demo')
    await signIn(page, demo)
    await openPage(page, '/feed', 'feed')
    const info = await expectUniformCards(page, '.note-card', '.feed__list')
    // 张总 2026-12-15 定的规矩：信息流一行四条
    expect(info.rowSize, '1600 宽视口下信息流一行应有四张卡片').toBe(4)
    await expectFooterHealthy(page)
  })

  test('图文笔记 / 图库 / 随笔：页面列出的就是这个账号在库里的内容', async ({ browser }) => {
    const taotao = await loginViaApi('taotao')
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    await signIn(page, taotao)
    const listFor = async (classify) => {
      const res = await post('/article', { classify, state: -1, subsetId: -1, labelId: -1, count: true, pageSize: 50, nowPage: 1 }, taotao.token)
      expect(res.json.code).toBe(200)
      // /article 接口返回 { count, result }
      return res.json.data.result.map((n) => n.title).sort()
    }

    await openPage(page, '/article', 'article')
    const notes = await expectUniformCards(page, '.article-item', '.article')
    expect(await page.locator('.article-item__title').allInnerTexts().then((t) => t.sort())).toEqual(await listFor(0))
    // 纯文字笔记没有封面时显示占位图，不能是「加载失败」的破图
    const covers = await page.locator('.article-item__cover img, .article-item__cover .article-item__placeholder').count()
    expect(covers, '每张笔记卡片都应有封面或占位图').toBe(notes.count)
    await expectFooterHealthy(page)

    // 图片管理：网格里的就是这个账号文件库里的图片
    await openPage(page, '/gallery', 'getFile')
    const files = await post('/getFile', { pageSize: 50, nowPage: 1, subsetId: -1, count: true }, taotao.token)
    expect(files.json.code).toBe(200)
    await expect(page.locator('.file-item')).toHaveCount(files.json.data.list.length)

    // 合集管理：卡片就是这个账号的笔记合集
    await openPage(page, '/diary', 'subset')
    const subsets = await post('/subset', { classify: 0 }, taotao.token)
    expect(subsets.json.code).toBe(200)
    await expect(page.locator('.subset-card')).toHaveCount(subsets.json.data.list.length)

    // 换一个没内容的账号，同一页面必须是空的（按归属隔离）
    const stranger = await registerE2EUser('isolate')
    const other = await ctx.newPage()
    await signIn(other, stranger)
    // 等空状态渲染出来再数：接口刚返回、列表还没渲染的那一瞬数字不可信
    await openPage(other, '/article', 'article')
    await expect(other.locator('.empty')).toBeVisible()
    expect(await other.locator('.article-item').count()).toBe(0)
    await openPage(other, '/diary', 'subset')
    await expect(other.locator('.empty')).toBeVisible()
    expect(await other.locator('.subset-card').count()).toBe(0)
    await ctx.close()
  })

  test('左侧菜单每个入口都能打开（demo）', async ({ page }) => {
    const demo = await loginViaApi('demo')
    await signIn(page, demo)
    await page.goto('/overview')
    const links = page.locator('.sidebar .nav-item[href]')
    // 整个前端应用挂载完菜单才出现，load 事件不等于渲染完，要先等
    await expect(links.first()).toBeVisible()
    const count = await links.count()
    expect(count).toBeGreaterThan(5)
    const targets = []
    for (let i = 0; i < count; i++) targets.push(await links.nth(i).getAttribute('href'))
    for (const href of targets) {
      await page.locator('.sidebar .nav-item[href="' + href + '"]').click()
      // /admin 会落到默认子页 /admin/overview，所以只要路径以菜单地址开头即可
      await expect(page).toHaveURL(new RegExp(`${href}(/|\\?|$)`))
      await page.waitForLoadState('networkidle')
      await expectFooterHealthy(page)
    }
  })
})

test.describe('新账号的空页面', () => {
  // 新账号什么都没有：每个列表都要有居中的空状态提示，而不是空白或偏左的一行字
  // [路径, 等哪个接口, 空状态容器, 期望文案]
  const EMPTY_PAGES = [
    ['/overview', 'overview', null, null],
    ['/article', 'article', '.empty', '这里还没有笔记'],
    ['/gallery', 'getFile', '.files_empty', '这里还没有文件'],
    ['/diary', 'subset', '.empty', '还没有合集'],
    // /feed（推荐）对新账号不是空的——推荐里是全站已公开的笔记，空状态只在「关注」页签里，见下面的用例
    ['/mynotes', 'myNotes', '.empty', '还没有笔记'],
    ['/favorites', 'myFavorites', '.empty', '收藏夹是空的'],
    ['/follow', 'followList', '.empty', '还没有关注的人'],
    ['/messages', 'dmConversations', '.empty', '还没有消息'],
    ['/archive', 'archiveList', null, null],
    ['/settings', 'getUserInfo', null, null],
    ['/profile', 'userProfile', '.empty', '还没有公开的笔记'],
  ]

  for (const [path, marker, container, text] of EMPTY_PAGES) {
    test(`${path} 空状态居中、页脚贴底`, async ({ page }) => {
      const user = await registerE2EUser('empty')
      await signIn(page, user)
      await openPage(page, path, marker)
      if (text) {
        const shown = await expectEmptyCentered(page, container)
        expect(shown).toContain(text)
      }
      await expectFooterHealthy(page)
    })
  }

  test('信息流「关注」页签：没关注任何人时有空状态', async ({ page }) => {
    const user = await registerE2EUser('followtab')
    await signIn(page, user)
    await openPage(page, '/feed', 'feed')
    const switched = page.waitForResponse((res) => res.url().endsWith('/feed') && res.request().method() === 'POST' && res.request().postDataJSON().tab === 'follow')
    await page.locator('.feed__bar .tab', { hasText: '关注' }).click()
    await switched
    const shown = await expectEmptyCentered(page)
    expect(shown).toContain('还没有关注的人发布笔记')
  })

  test('关注粉丝页切到「关注我的」：空状态同样居中', async ({ page }) => {
    const user = await registerE2EUser('followtab2')
    await signIn(page, user)
    await openPage(page, '/follow', 'followList')
    const switched = page.waitForResponse((res) => res.url().endsWith('/followList') && res.request().method() === 'POST' && res.request().postDataJSON().type === 'follower')
    await page.locator('.tab', { hasText: '关注我的' }).click()
    await switched
    const shown = await expectEmptyCentered(page)
    expect(shown).toContain('还没有粉丝')
  })
})
