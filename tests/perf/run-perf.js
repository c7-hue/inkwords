// 接口负载测试（autocannon）
// 针对「已经在运行的后端」（默认 http://127.0.0.1:3001，可用 BACKEND_URL 覆盖）。
// 使用临时注册的压测账号和自己的草稿笔记，跑完整个删掉，不污染既有数据。
//
// 用法：node tests/perf/run-perf.js [--quick]
//   --quick 只跑 10/50 两档并发、每档 5 秒（平时自检用）
// 结果：tests/perf/results/YYYY-MM-DD_HHmm/ 下输出 result.json 和 report.md

const path = require('path')
const fs = require('fs')
const autocannon = require('autocannon')

const BASE = process.env.BACKEND_URL || 'http://127.0.0.1:3001'
// 复用接口测试的注册/清理工具（同一仓库内）
const helpers = require(path.join(__dirname, '..', '..', 'backend', 'test', 'helpers.js'))

const QUICK = process.argv.includes('--quick')
// 可用环境变量自定义并发档位：PERF_LEVELS=200,400（找拐点用）
const LEVELS = process.env.PERF_LEVELS
  ? process.env.PERF_LEVELS.split(',').map(Number).filter(Boolean)
  : (QUICK ? [10, 50] : [10, 50, 100])
const DURATION = QUICK ? 5 : 10 // 每档秒数

function run(url, { connections, token, body }) {
  return new Promise((resolve, reject) => {
    const instance = autocannon({
      url: BASE + url,
      connections,
      duration: DURATION,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body || {}),
    }, (err, result) => (err ? reject(err) : resolve(result)))
    autocannon.track(instance, { renderProgressBar: false })
  })
}

async function main() {
  await helpers.ready
  // 1) 准备压测账号 + 一篇自己的草稿（/note 详情压测用，作者本人可见）
  const user = await helpers.registerUser('perf')
  const created = await helpers.post('/createNote', {
    title: '压测临时笔记', content: '性能测试专用，跑完即删。', state: 0, visibility: 0,
  }, user.token)
  if (created.json.code !== 200) throw new Error('建压测笔记失败: ' + JSON.stringify(created.json))
  const noteId = created.json.data.id

  // 2) 被测接口清单：name 只用于报告展示
  // 注意：login 用 bcrypt 验密，高并发下 CPU 打满且请求在服务端排队，
  // 必须放在最后测，否则上一轮的积压请求会污染下一个接口的数据。
  const endpoints = [
    { name: '官网统计 siteStats', url: '/siteStats', token: null, body: {} },
    { name: '官网精选 siteFeatured', url: '/siteFeatured', token: null, body: {} },
    { name: '信息流 feed', url: '/feed', token: user.token, body: { tab: 'recommend', nowPage: 1, pageSize: 10 } },
    { name: '笔记详情 note', url: '/note', token: user.token, body: { id: noteId } },
    { name: '创作总览 overview', url: '/overview', token: user.token, body: {} },
    { name: '登录 login', url: '/login', token: null, body: { name: user.name, password: user.password } },
  ]

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  const startedAt = new Date()
  const rows = []
  try {
    for (const ep of endpoints) {
      for (const c of LEVELS) {
        process.stdout.write('压测 ' + ep.name + ' @ ' + c + ' 并发 ' + DURATION + 's ... ')
        const r = await run(ep.url, { connections: c, token: ep.token, body: ep.body })
        const row = {
          接口: ep.name, 并发: c, 时长s: DURATION,
          总请求: r.requests.total,
          RPS: Math.round(r.requests.average),
          平均延迟ms: +r.latency.average.toFixed(1),
          p97ms: +r.latency.p97_5.toFixed(1),
          p99ms: +r.latency.p99.toFixed(1),
          吞吐KBs: Math.round(r.throughput.average / 1024),
          超时: r.timeouts,
          错误: r.errors + r.non2xx,
        }
        rows.push(row)
        console.log('RPS=' + row.RPS + ' 平均=' + row.平均延迟ms + 'ms p97.5=' + row.p97ms + 'ms 超时=' + row.超时 + ' 错误=' + row.错误)
        await sleep(2500) // 等服务端把积压请求消化完再测下一个
      }
    }
  } finally {
    // 3) 清理：压测账号连同它的笔记/互动数据整个删掉
    await helpers.purgeUser(user.id)
    await helpers.query('delete from `user` where id=?', [user.id]).catch(() => {})
  }

  // 4) 落盘结果
  const stamp = startedAt.toISOString().slice(0, 16).replace('T', '_').replace(/:/g, '')
  const dir = path.join(__dirname, 'results', stamp)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify({ startedAt, base: BASE, quick: QUICK, rows }, null, 2))

  const head = [
    '# 接口负载测试报告',
    '',
    '- 时间：' + startedAt.toLocaleString('zh-CN'),
    '- 目标：' + BASE + '（本机，后端单进程 + MySQL）',
    '- 工具：autocannon；每档并发压 ' + DURATION + ' 秒',
    '',
    '| 接口 | 并发 | 总请求 | RPS | 平均延迟(ms) | p97.5(ms) | p99(ms) | 吞吐(KB/s) | 超时 | 错误 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  const lines = rows.map(r => '| ' + r.接口 + ' | ' + r.并发 + ' | ' + r.总请求 + ' | ' + r.RPS + ' | ' + r.平均延迟ms + ' | ' + r.p97ms + ' | ' + r.p99ms + ' | ' + r.吞吐KBs + ' | ' + r.超时 + ' | ' + r.错误 + ' |')
  fs.writeFileSync(path.join(dir, 'report.md'), head.concat(lines, '').join('\n'))
  console.log('\n报告已写入 ' + dir)
  process.exit(0)
}

main().catch((e) => { console.error(e); process.exit(1) })
