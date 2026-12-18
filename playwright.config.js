// 端到端测试配置（Playwright）
// 运行前提：后端（3001）和前端开发服务器（5173）已经启动，数据库可用
const { defineConfig } = require('@playwright/test')

const FRONTEND_URL = process.env.E2E_BASE_URL || 'http://localhost:5173'

module.exports = defineConfig({
  testDir: './tests/e2e',
  // 开跑前检查前后端是否在线；跑完把测试账号和测试期间产生的数据清掉
  globalSetup: require.resolve('./tests/e2e/global-setup'),
  globalTeardown: require.resolve('./tests/e2e/global-teardown'),
  // 用例共用同一个数据库和同一批账号，必须串行跑，并行会互相改数
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60 * 1000,
  expect: { timeout: 10 * 1000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: FRONTEND_URL,
    // 直接用系统自带的 Edge，不需要再下载浏览器
    channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
    headless: true,
    viewport: { width: 1600, height: 1000 },
    locale: 'zh-CN',
    // 失败时保留现场，方便排查
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  outputDir: 'test-results',
})
