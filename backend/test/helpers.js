// 测试公共工具：发请求、造测试账号、清理测试数据
// 接口测试针对「已经在跑的后端」进行（默认 http://127.0.0.1:3001，可用环境变量 BACKEND_URL 覆盖）
const path = require('path')
const fs = require('fs')
// 表结构由后端启动时自检，测试只连库查询，不要和后端抢 alter table 的锁
process.env.DB_NO_INIT = '1'
// 测试进程也要加载 .env：JWT_SECRET 等配置必须和被测服务端保持一致，否则签的 token 服务端不认
require('../lib/env').loadEnv()
const jwt = require('../lib/jwt')
const db = require('../model/db')
const { FILES_DIR } = require('../lib/mkdir')

const BASE = process.env.BACKEND_URL || 'http://127.0.0.1:3001'

// 种子管理员：空库时第一个注册的账号会被后端自动设为管理员（serve.register 的产品语义），
// 测试环境必须模拟「系统已初始化」——否则 CI 全新空库里,各测试文件的第一个 registerUser
// 会意外成为管理员(发笔记免审/可调管理接口),而 purgeUser 清空后又让下一个文件重蹈覆辙。
let seedAdmin = null
async function ensureSeedAdmin() {
  if (seedAdmin) return seedAdmin
  const rows = await query('select count(*) as count from users')
  if (rows[0].count > 0) {
    const admins = await query('select id, name from users where role=1 limit 1')
    seedAdmin = admins[0] || { id: 1, name: 'demo' }
    return seedAdmin
  }
  // 空库：走注册接口种下首个账号(产品语义即管理员),常驻不删
  const res = await post('/register', { name: 'seed_admin', password: 'seed-admin-pass-123', nickname: '种子管理员' })
  if (res.json.code !== 200) throw new Error(`种子管理员注册失败: ${JSON.stringify(res.json)}`)
  seedAdmin = { id: res.json.data.id, name: 'seed_admin', token: res.json.data.token }
  return seedAdmin
}

// 库连接就绪 + 种子就绪（测试里要直接查库核对结果）
const ready = db.ready.then(() => ensureSeedAdmin())

const query = (sql, values) => db.query2(sql, values)

// 发 JSON 请求，返回 { status, json }
async function post(url, body, token) {
  const res = await fetch(BASE + url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body || {}),
  })
  let json = null
  try { json = await res.json() } catch { json = null }
  return { status: res.status, json }
}

// 直接用 jwt 库给任意 uid 签 token（测试里扮演管理员等既有账号）
const tokenFor = (name, uid, role = 0) => jwt.generateToken(name, uid, role)

// 真实走 /register 注册一个测试账号（名字带时间戳，避免和已有账号冲突）
async function registerUser(prefix = 'test') {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const name = `${prefix}_${stamp}`.slice(0, 50)
  const password = 'test-pass-123'
  const res = await post('/register', { name, password, nickname: '测试账号' })
  if (res.json.code !== 200) throw new Error(`注册测试账号失败: ${JSON.stringify(res.json)}`)
  return { id: res.json.data.id, name, password, token: res.json.data.token, nickname: '测试账号' }
}

// multipart 上传一个文件（字段名 file）
async function upload(token, filename, content, type = 'image/png') {
  const boundary = `----test${Date.now()}${Math.random().toString(36).slice(2)}`
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`),
    Buffer.isBuffer(content) ? content : Buffer.from(content),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ])
  const res = await fetch(BASE + '/upload', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` },
    body,
  })
  let json = null
  try { json = await res.json() } catch { json = null }
  return { status: res.status, json }
}

// 1x1 透明 png
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

// 删除一篇笔记及其点赞/收藏/评论/版本历史/通知/向量索引
// （article_embedding 也要清：测试直连数据库删文章不会触发后端的 aiIndex 钩子，
//   不清的话孤儿向量会把测试垃圾数据带进 RAG 检索结果）
async function purgeArticle(id) {
  for (const table of ['praise', 'favorites', 'comment', 'note_versions', 'notice', 'article_embedding']) {
    await query(`delete from \`${table}\` where article_id=?`, [id])
  }
  await query('delete from article where id=?', [id])
}

// 把测试账号产生的所有数据清干净（含物理文件），顺序先子后父
async function purgeUser(uid) {
  const ids = (await query('select id from article where author_id=?', [uid])).map((r) => r.id)
  const files = await query('select url from file where user_id=?', [uid])
  const tables = [
    ['praise', 'user_id'],
    ['favorites', 'user_id'],
    ['follows', 'follower_id'],
    ['follows', 'following_id'],
    ['message', 'user_id'],
    ['message', 'to_id'],
    ['comment', 'user_id'],
    ['notice', 'user_id'],
    ['notice', 'actor_id'],
    ['diary', 'user_id'],
    ['file', 'user_id'],
    ['subset', 'user_id'],
    ['account_archives', 'user_id'],
    ['record', 'user_id'],
  ]
  for (const [table, column] of tables) {
    await query(`delete from \`${table}\` where \`${column}\`=?`, [String(uid)])
  }
  for (const id of ids) await purgeArticle(id)
  for (const f of files) {
    const target = path.join(FILES_DIR, path.basename(String(f.url)))
    try { fs.unlinkSync(target) } catch (err) { if (err.code !== 'ENOENT') throw err }
  }
  await query('delete from users where id=?', [uid])
}

module.exports = { BASE, ready, query, post, tokenFor, registerUser, upload, purgeUser, purgeArticle, PNG_1X1, close: db.close }
