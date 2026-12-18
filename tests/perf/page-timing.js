// 页面加载性能测试（Playwright + 浏览器 Performance API）
// 针对「已经在运行的前端开发服务器」（默认 http://localhost:5173，可用 E2E_BASE_URL 覆盖）。
// 未登录页面直接测；登录后页面以只读身份登 demo 账号（沿用 e2e 的种子账号约定，只读不改数据）。
// 每个页面开 3 次取平均；结果写入 tests/perf/results/<时间戳>/page-timing.md。
//
// 用法：node tests/perf/page-timing.js

const path = require('path')
const fs = require('fs')
const { chromium } = require('@playwright/test')
const helpers = require(path.join(__dirname, '..', '..', 'backend', 'test', 'helpers.js'))

const FRONTEND = process.env.E2E_BASE_URL || 'http://localhost:5173'
const REPEAT = 3

const PUBLIC_PAGES = [
  { name: '官网首页 /', url: '/' },
  { name: '探索页 /explore', url: '/explore' },
  { name: '登录页 /login', url: '/login' },
]
const AUTH_PAGES = [
  { name: '信息流 /feed', url: '/feed' },
  { name: '创作总览 /overview', url: '/overview' },
  { name: '图库 /gallery', url: '/gallery' },
  { name: '设置页 /settings', url: '/settings' },
]

async function measureOnce(context, url, userState) {
  const page = await context.newPage()
  if (userState) {
    await page.addInitScript((value) => { localStorage.setItem('user', JSON.stringify(value)) }, userState)
  }
  await page.goto(FRONTEND + url, { waitUntil: 'load' })
  // 等首屏内容渲染稳定一点再取数
  await page.waitForTimeout(1500)
  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {}
    const paints = performance.getEntriesByType('paint')
    const fcp = (paints.find((p) => p.name === 'first-contentful-paint') || {}).startTime || 0
    const res = performance.getEntriesByType('resource')
    let bytes = nav.transferSize || 0
    let jsBytes = 0
    for (const r of res) {
      bytes += r.transferSize || 0
      if ((r.initiatorType === 'script') || r.name.endsWith('.js')) jsBytes += r.transferSize || 0
    }
    return {
      domContentLoaded: nav.domContentLoadedEventEnd || 0,
      load: nav.loadEventEnd || 0,
      fcp,
      requests: res.length + 1,
      transferKB: Math.round(bytes / 1024),
      jsKB: Math.round(jsBytes / 1024),
    }
  })
  await page.close()
  return m
}

function median(values) {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

async function measurePage(browser, def, userState) {
  const runs = []
  for (let i = 0; i < REPEAT; i++) {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'zh-CN' })
    runs.push(await measureOnce(context, def.url, userState))
    await context.close()
  }
  return {
    页面: def.name,
    DOM就绪ms: Math.round(median(runs.map((r) => r.domContentLoaded))),
    完全加载ms: Math.round(median(runs.map((r) => r.load))),
    首次内容绘制ms: Math.round(median(runs.map((r) => r.fcp))),
    资源请求数: median(runs.map((r) => r.requests)),
    传输总量KB: median(runs.map((r) => r.transferKB)),
    其中JS_KB: median(runs.map((r) => r.jsKB)),
  }
}

async function main() {
  await helpers.ready
  // 只读登录 demo（e2e 约定的种子账号，只读它的页面，不增不改）
  const login = await helpers.post('/login', { name: 'demo', password: '123456' })
  if (login.json.code !== 200) throw new Error('demo 登录失败: ' + JSON.stringify(login.json))
  const u = login.json.data
  const userState = { id: u.id, name: u.name, nickname: u.nickname || '', avatar: u.avatar || '', role: u.role || 0, token: u.token }

  const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || 'msedge', headless: true })
  const rows = []
  try {
    for (const p of PUBLIC_PAGES) {
      process.stdout.write('测量 ' + p.name + ' ... ')
      const row = await measurePage(browser, p, null)
      rows.push(row)
      console.log('FCP=' + row.首次内容绘制ms + 'ms load=' + row.完全加载ms + 'ms')
    }
    for (const p of AUTH_PAGES) {
      process.stdout.write('测量 ' + p.name + '（登录态） ... ')
      const row = await measurePage(browser, p, userState)
      rows.push(row)
      console.log('FCP=' + row.首次内容绘制ms + 'ms load=' + row.完全加载ms + 'ms')
    }
  } finally {
    await browser.close()
  }

  const startedAt = new Date()
  const stamp = startedAt.toISOString().slice(0, 16).replace('T', '_').replace(/:/g, '')
  const dir = path.join(__dirname, 'results', stamp)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'page-timing.json'), JSON.stringify({ startedAt, frontend: FRONTEND, rows }, null, 2))
  const head = [
    '# 页面加载性能报告',
    '',
    '- 时间：' + startedAt.toLocaleString('zh-CN'),
    '- 目标：' + FRONTEND + '（Vite 开发服务器，Edge 无头，1600×1000，每页测 ' + REPEAT + ' 次取中位数）',
    '',
    '| 页面 | 首次内容绘制 FCP(ms) | DOM就绪(ms) | 完全加载(ms) | 资源请求数 | 传输总量(KB) | 其中JS(KB) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  const lines = rows.map((r) => '| ' + r.页面 + ' | ' + r.首次内容绘制ms + ' | ' + r.DOM就绪ms + ' | ' + r.完全加载ms + ' | ' + r.资源请求数 + ' | ' + r.传输总量KB + ' | ' + r.其中JS_KB + ' |')
  fs.writeFileSync(path.join(dir, 'page-timing.md'), head.concat(lines, '').join('\n'))
  console.log('\n报告已写入 ' + dir)
  process.exit(0)
}

main().catch((e) => { console.error(e); process.exit(1) })
