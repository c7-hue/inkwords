// 无障碍（a11y）测试：axe-core 扫描核心页面，critical 级问题判失败
// （serious/moderate 记录进报告但不卡门禁——大厂也这么分级）
const { test, expect } = require('./lib/fixture')
const { registerE2EUser, signIn } = require('./lib/backend')
const { AxeBuilder } = require('@axe-core/playwright')

const scan = async (page, pageName) => {
  const results = await new AxeBuilder({ page }).analyze()
  const critical = results.violations.filter((v) => v.impact === 'critical')
  const serious = results.violations.filter((v) => v.impact === 'serious')
  const moderate = results.violations.filter((v) => v.impact === 'moderate')
  console.log(`[a11y] ${pageName}: critical=${critical.length} serious=${serious.length} moderate=${moderate.length}`)
  for (const v of [...critical, ...serious]) {
    console.log(`  - [${v.impact}] ${v.id}: ${v.help}（涉及 ${v.nodes.length} 个节点）`)
  }
  return { critical, serious, moderate }
}

test.describe('无障碍', () => {
  test('官网首页与登录页：无 critical 级无障碍问题', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const home = await scan(page, '官网首页')
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    const login = await scan(page, '登录页')
    expect(home.critical.length + login.critical.length, '官网与登录页不应有 critical 级 a11y 问题').toBe(0)
  })

  test('信息流页（登录态）：无 critical 级无障碍问题', async ({ page }) => {
    const user = await registerE2EUser('a11y')
    await signIn(page, user)
    await page.goto('/feed')
    await page.waitForLoadState('networkidle')
    const feed = await scan(page, '信息流')
    expect(feed.critical.length, '信息流不应有 critical 级 a11y 问题').toBe(0)
  })
})
