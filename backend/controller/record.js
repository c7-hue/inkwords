const dbModel = require('../model/db_model')

const now = () => {
  const d = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

const dayKey = (d) => {
  const pad = (value) => String(value).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// ==================== 前端埋点 ====================

// 记录一次页面访问（公开接口：未登录也记，user_type 0=游客 1=登录用户）
exports.add = async (req, res) => {
  const position = String(req.body.position || '/').slice(0, 100)
  let uid = 0
  let userType = 0
  try {
    const info = require('../lib/jwt').verifyToken(req.body.token || '')
    if (info && (info.uid || info.id)) { uid = info.uid || 0; userType = 1 }
  } catch (e) { /* 游客照常记录 */ }
  await dbModel.addVisitRecord(uid, userType, position, now()).then(() => {
    res.send({ code: 200 })
  }).catch((e) => {
    console.error('record add error:', e)
    res.send({ code: 500, message: '记录访问失败' })
  })
}

// ==================== 访问统计（管理员，数据总览用） ====================

// 趋势 + 汇总 + 页面排行（days: 7 或 30）
exports.visitStats = async (req, res) => {
  const days = [7, 30].includes(Number(req.body.days)) ? Number(req.body.days) : 7
  try {
    const daily = await dbModel.visitDaily(days)
    const summary = await dbModel.visitSummary()
    const top = await dbModel.visitTopPosition()
    // 无访问的日期补 0，保证曲线连续
    const map = {}
    for (const row of daily) map[dayKey(new Date(row.day))] = row.count
    const list = []
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = dayKey(d)
      list.push({
        date: key.slice(5).replace('-', '/'),
        count: map[key] || 0,
      })
    }
    res.send({ code: 200, data: { list, summary: summary[0] || {}, top } })
  } catch (e) {
    console.error('visitStats error:', e)
    res.send({ code: 500, message: '获取访问统计失败' })
  }
}
