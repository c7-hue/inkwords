// 兼容性测试（页面级）：移动端窄屏排版、慢 3G 网络下的可用性
const { test, expect } = require('./lib/fixture')
const { registerE2EUser, signIn } = require('./lib/backend')
const { openPage } = require('./lib/layout')

test.describe('兼容性', () => {
  // 2026-12-16 曾实测 375px 下横向溢出（601/846px，缺陷 C-01/C-02），
  // 2026-12-17 已做响应式修复（SiteHeader/SiteHome/IndexView/SidebarNav/FeedView 媒体查询），两条用例恢复为正式断言
  test('375px 手机视口：官网首页不横向滚动、核心内容可见', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollW, '手机视口下页面不应横向滚动').toBeLessThanOrEqual(375)
    await expect(page.locator('body')).toContainText(/墨语|登录|注册/)
  })

  test('375px 手机视口：信息流页面不横向滚动', async ({ page }) => {
    const user = await registerE2EUser('compat')
    await signIn(page, user)
    await page.setViewportSize({ width: 375, height: 812 })
    await openPage(page, '/feed', 'feed')
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollW, '信息流在手机视口下不应横向滚动').toBeLessThanOrEqual(375)
  })

  test('慢 3G 网络：登录页可渲染可交互（不因慢网卡死/白屏）', async ({ context, page }) => {
    // CDP 节流：400kbps / 2000ms RTT（典型慢 3G）
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 2000, downloadThroughput: 50 * 1024, uploadThroughput: 20 * 1024,
    })
    test.slow() // 慢网下放大超时
    await page.goto('/login')
    // 首屏 2MB 资源在 400kbps 下需 ~40s，给足 90s
    await expect(page.locator('body')).toContainText(/登录|墨语/, { timeout: 90000 })
    // 表单可交互：能输入、登录按钮可见
    await expect(page.locator('input').first()).toBeEditable({ timeout: 30000 })
  })
})
