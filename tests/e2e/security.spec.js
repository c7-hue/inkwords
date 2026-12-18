// 安全测试（页面级）：存储型 XSS 是否会在真实浏览器里执行
// 攻击者走接口发布带载荷的公开笔记（绕过编辑器，直接提交构造的 HTML），
// 管理员审核通过后，受害者在浏览器打开详情页——断言载荷没有执行。
const { test, expect, ignoreErrors } = require('./lib/fixture')
const { registerE2EUser, loginViaApi, signIn, post } = require('./lib/backend')

test.describe('存储型 XSS', () => {
  test('笔记正文里的事件处理载荷在详情页不应执行', async ({ page, errors }, testInfo) => {
    const attacker = await registerE2EUser('xss')
    const admin = await loginViaApi('demo')
    const marker = 'xss-poc'
    const payload = `<p>看似正常的正文</p><img src="bad-${marker}" onerror="window.__xssFired=(window.__xssFired||0)+1">`
    const created = await post('/createNote', {
      title: `安全测试 ${marker}`,
      content: payload,
      introduce: '安全测试',
      visibility: 1,
    }, attacker.token)
    expect(created.json.code).toBe(200)
    const noteId = created.json.data.id
    const audit = await post('/admin/auditAction', { id: noteId, status: 1 }, admin.token)
    expect(audit.json.code).toBe(200)

    // 受害者（管理员账号）打开这篇笔记的详情页
    await signIn(page, admin)
    await page.goto(`/note?id=${noteId}`)
    await expect(page.locator('.note-title')).toHaveText(`安全测试 ${marker}`)
    await page.waitForTimeout(1000) // 给潜在载荷一个执行窗口
    const fired = await page.evaluate(() => window.__xssFired || 0)
    testInfo.annotations.push({ type: 'xss-fired', description: String(fired) })
    expect(fired, '正文里的 onerror 载荷不应在详情页执行（富文本渲染前需要消毒）').toBe(0)
    // 载荷里那张不存在的图加载失败（404/ORB）属于预期现象，不算页面缺陷
    ignoreErrors(errors, /bad-xss-poc|Failed to load resource|ERR_BLOCKED_BY_ORB/)
  })

  test('笔记标题里的载荷在信息流卡片上只显示为文本', async ({ page, errors }) => {
    const attacker = await registerE2EUser('xss')
    const admin = await loginViaApi('demo')
    const title = `<img src="t" onerror="window.__xssTitle=1">标题${Date.now().toString(36)}`
    const created = await post('/createNote', { title, content: '<p>正文</p>', introduce: 'x', visibility: 1 }, attacker.token)
    expect(created.json.code).toBe(200)
    const audit = await post('/admin/auditAction', { id: created.json.data.id, status: 1 }, admin.token)
    expect(audit.json.code).toBe(200)

    await signIn(page, admin)
    await page.goto('/feed')
    await page.waitForTimeout(1500)
    const fired = await page.evaluate(() => window.__xssTitle || 0)
    expect(fired, '标题载荷不应执行').toBe(0)
    // 测试笔记没有封面，卡片占位图被 ORB 拦截属于预期
    ignoreErrors(errors, /ERR_BLOCKED_BY_ORB|Failed to load resource/)
  })
})
