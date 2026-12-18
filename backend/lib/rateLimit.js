// 登录限流（2026-12-17 安全测试 D3 整改）：
// 按「IP + 账号名」对**失败尝试**做滑动窗口计数——5 分钟内失败 20 次即 429，
// 登录成功立即清零。只数失败不数成功：正常用户不会触发，暴力破解会被掐死。
// 内存实现，单进程够用；多实例部署时换 Redis 即可，接口不变。

const WINDOW_MS = 5 * 60 * 1000
const MAX_FAILS = 20
const buckets = new Map() // key -> { fails, resetAt }

// 定期清扫过期桶，防内存缓慢增长
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k)
}, 60 * 1000).unref()

const keyOf = (req, name) => `${req.ip || req.connection?.remoteAddress || 'unknown'}|${name || ''}`

// 挂在 /login 前：超限直接 429；未超限放行，由登录处理器回报成败后调 recordFail / clearFails
exports.loginLimiter = (req, res, next) => {
  const name = (req.body && (req.body.name || req.body.account)) || ''
  const key = keyOf(req, name)
  const now = Date.now()
  const b = buckets.get(key)
  if (b && b.resetAt > now && b.fails >= MAX_FAILS) {
    const waitMin = Math.ceil((b.resetAt - now) / 60000)
    return res.status(429).send({ code: 429, message: `失败次数过多，请 ${waitMin} 分钟后再试` })
  }
  req.rateLimitKey = key
  next()
}

exports.recordFail = (req) => {
  const key = req.rateLimitKey
  if (!key) return
  const now = Date.now()
  let b = buckets.get(key)
  if (!b || b.resetAt <= now) { b = { fails: 0, resetAt: now + WINDOW_MS }; buckets.set(key, b) }
  b.fails += 1
}

exports.clearFails = (req) => {
  if (req.rateLimitKey) buckets.delete(req.rateLimitKey)
}
