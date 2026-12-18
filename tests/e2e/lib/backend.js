// e2e 测试的后端辅助：
// - 走真实接口登录/注册账号（不在前端登录页一步一步点，节省时间）
// - 测试用到的账号 id 记到状态文件里，global-teardown 据此把测试数据清干净
// （接口请求与清库逻辑复用 backend/test/helpers.js，避免两份各改各的）
const path = require('path')
const fs = require('fs')
// 注意：这里只拿 expect，不要引 ./fixture（global-setup / teardown 进程也会加载本文件，那里不能注册 afterEach）
const { expect } = require('@playwright/test')

const BACKEND_DIR = path.resolve(__dirname, '../../../backend')
const helpers = require(path.join(BACKEND_DIR, 'test', 'helpers.js'))

// 接口地址（默认本机 3001，可用环境变量 BACKEND_URL 覆盖）
const BACKEND_URL = helpers.BASE

// 种子账号的密码（种子脚本统一用 123456），只用来登录读数据，不要改它们的内容
const SEED_PASSWORD = '123456'

// 全局状态文件：global-setup 创建，只放 recordMaxId（setup 写一次、teardown 读一次，无并发）
// 测试账号 / 登录账号的追踪走 ndjson 追加文件：多个 worker 并行时「读-改-写整个 JSON」会互相覆盖丢记录
// （丢了的账号 teardown 清不掉，残留待审笔记把审核列表顶出第一页），appendFileSync 单行追加不会
const STATE_FILE = path.resolve(__dirname, '../../../test-results/e2e-state.json')
const USERS_FILE = path.resolve(__dirname, '../../../test-results/e2e-users.ndjson')
const ACTORS_FILE = path.resolve(__dirname, '../../../test-results/e2e-actors.ndjson')

const readState = () => {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return { recordMaxId: 0 }
  }
}

const writeState = (state) => {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true })
  fs.writeFileSync(STATE_FILE, JSON.stringify(state))
}

const appendLine = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.appendFileSync(file, `${value}\n`)
}

const readLines = (file) => {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)
  } catch {
    return []
  }
}

// 每轮 e2e 开始时清空追踪文件（global-setup 调）
const resetTracking = () => {
  for (const f of [USERS_FILE, ACTORS_FILE]) {
    try { fs.unlinkSync(f) } catch { /* 不存在就算了 */ }
  }
}

// teardown 读取：本轮注册的全部测试账号 id（去重）
const readTrackedUsers = () => [...new Set(readLines(USERS_FILE).map(Number).filter(Boolean))]
const readTrackedActors = () => [...new Set(readLines(ACTORS_FILE))]

// 记下测试过程中登录过的账号（含种子账号）， teardown 只清这些账号在测试期间产生的访问记录
const noteActor = (id) => appendLine(ACTORS_FILE, String(id))

// 走 /login 接口登录，返回可直接写进 localStorage 的登录态
async function loginViaApi(name, password = SEED_PASSWORD) {
  const res = await helpers.post('/login', { name, password })
  if (!res.json || res.json.code !== 200 || !res.json.data) {
    throw new Error(`登录失败（${name}）：${JSON.stringify(res.json)}`)
  }
  const u = res.json.data
  noteActor(u.id)
  return {
    id: u.id,
    name: u.name,
    nickname: u.nickname || '',
    avatar: u.avatar || '',
    role: u.role || 0,
    token: u.token,
  }
}

// 记下一个需要在 teardown 整个删掉的账号 id（接口注册的、或页面上注册的）
const trackUser = (id) => appendLine(USERS_FILE, String(id))

// 注册一个 e2e 专用账号（名字带时间戳，不会和已有账号撞名），teardown 会整个删掉
async function registerE2EUser(prefix = 'e2e') {
  const user = await helpers.registerUser(prefix)
  trackUser(user.id)
  return {
    id: user.id,
    name: user.name,
    nickname: user.nickname,
    avatar: '',
    role: 0,
    token: user.token,
    password: user.password,
  }
}

// 把登录态写进页面的 localStorage（pinia 持久化的 user），之后打开任何页面都是登录状态
async function signIn(page, user) {
  const state = { id: user.id, name: user.name, nickname: user.nickname || '', avatar: user.avatar || '', role: user.role || 0, token: user.token }
  await page.addInitScript((value) => {
    localStorage.setItem('user', JSON.stringify(value))
  }, state)
}

// 等页面发出某个后端接口并返回，顺手断言 HTTP 200 + 业务码 200（注意：要在触发动作之前调用）
async function waitApi(page, marker) {
  const res = await page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith(`/${marker}`))
  expect(res.status(), `${marker} 的 HTTP 状态`).toBe(200)
  const json = await res.json()
  expect(json.code, `${marker} 的业务码：${json.message || ''}`).toBe(200)
  return json
}

module.exports = {
  ...helpers,
  helpers,
  BACKEND_URL,
  SEED_PASSWORD,
  STATE_FILE,
  readState,
  writeState,
  resetTracking,
  readTrackedUsers,
  readTrackedActors,
  noteActor,
  trackUser,
  loginViaApi,
  registerE2EUser,
  signIn,
  waitApi,
}
