// 当前时间字符串 YYYY-MM-DD HH:mm:ss（与库表 moment 字段格式一致）
exports.nowStr = () => {
  const d = new Date()
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

// 把前端传来的时间（Date 的 JSON 串 / YYYY-MM-DD 等）规范成库表格式；非法或为空返回 ''
// 只接受 2000 年以后、不晚于当前时间的时间点，避免随手传个脏数据进库
exports.toMomentStr = (value) => {
  if (!value) return ''
  // 库表格式（2026-11-29 12:00:00）换成 ISO 再解析；ISO 串（带 T/Z）交给 Date 自己处理时区
  const text = typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value) ? value.replace(' ', 'T') : value
  const d = value instanceof Date ? value : new Date(text)
  if (Number.isNaN(d.getTime())) return ''
  if (d.getFullYear() < 2000 || d.getTime() > Date.now() + 24 * 60 * 60 * 1000) return ''
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
