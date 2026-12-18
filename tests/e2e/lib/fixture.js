// 自定义 test：每个用例自动挂上「页面报错收集器」
// 收集控制台报错、未捕获异常、5xx 响应、失败请求；用例结束时统一断言为空，
// 这样任何页面只要在后台偷偷报错，用例就会红，不用每个用例自己写断言
const { test: base, expect } = require('@playwright/test')

const test = base.extend({
  errors: [async ({ page }, use) => {
    const errors = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`)
    })
    page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`))
    page.on('response', (res) => {
      if (res.status() >= 500) errors.push(`[http ${res.status()}] ${res.url()}`)
    })
    page.on('requestfailed', (req) => {
      const reason = req.failure() ? req.failure().errorText : ''
      // 页面跳转时被打断的请求不是程序错误
      if (reason === 'net::ERR_ABORTED' && req.isNavigationRequest()) return
      errors.push(`[request failed] ${req.url()} ${reason}`)
    })
    await use(errors)
  }, { auto: true }],
})

// 某些用例会故意触发预期的报错（比如输错密码时后端返回 401，浏览器会在控制台记一条资源加载失败），
// 用这个把它们从收集器里去掉
const ignoreErrors = (errors, pattern) => {
  for (let i = errors.length - 1; i >= 0; i--) {
    if (pattern.test(errors[i])) errors.splice(i, 1)
  }
}

test.afterEach(async ({ errors }, testInfo) => {
  if (!errors.length) return
  if (testInfo.status !== testInfo.expectedStatus) {
    // 用例本身已经失败了，把报错附在报告里帮助排查，不再叠加断言
    testInfo.annotations.push({ type: 'page-errors', description: errors.join('\n') })
    return
  }
  expect(errors, '页面运行期间不应有控制台报错 / 未捕获异常 / 5xx').toEqual([])
})

module.exports = { test, expect, ignoreErrors }
