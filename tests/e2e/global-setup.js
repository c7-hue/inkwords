// e2e 全局准备：确认前后端都在跑，记下访问记录表的当前最大 id
// （teardown 会把测试期间新增的访问记录删掉，不让自动测试污染访问统计）
const { BACKEND_URL, helpers, writeState, resetTracking } = require('./lib/backend')

const FRONTEND_URL = process.env.E2E_BASE_URL || 'http://localhost:5173'

module.exports = async () => {
  const checks = [
    ['后端', `${BACKEND_URL}/`],
    ['前端', `${FRONTEND_URL}/login`],
  ]
  for (const [name, url] of checks) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    } catch (e) {
      throw new Error(`${name}（${url}）没有响应：${e.message}。请先启动后端（3001）和前端（5173）再跑 e2e`)
    }
  }

  await helpers.ready
  const rows = await helpers.query('select max(id) as id from record')
  writeState({ recordMaxId: (rows[0] && rows[0].id) || 0 })
  resetTracking()
}
