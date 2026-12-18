// e2e 全局收尾：删掉测试账号及其全部数据（笔记/文件/互动/私信/访问记录），
// 再把测试运行期间新增的访问记录整体清掉（自动测试打开页面也会被埋点，不算真实访问）
const { helpers, readState, readTrackedUsers } = require('./lib/backend')

module.exports = async () => {
  const state = readState()
  const userIds = readTrackedUsers()
  try {
    for (const id of userIds) await helpers.purgeUser(id)
    // 兜底：并行跑两轮 e2e 时 global-setup 会把对方的追踪文件清掉，
    // 被清掉的账号 teardown 就漏删（2026-12-15 张总信息流里出现 e2e 笔记实锤）。
    // 测试账号昵称统一是「测试账号」，按昵称扫库补清，一个不留
    const leftovers = await helpers.query(`select id from users where nickname = '测试账号'`)
    for (const row of leftovers) {
      if (!userIds.includes(row.id)) await helpers.purgeUser(row.id)
    }
    const removed = await helpers.query('delete from record where id > ?', [state.recordMaxId || 0])
    console.log(`\n[e2e teardown] 已删除测试账号 ${userIds.length} 个（兜底补清 ${leftovers.length} 个）；清掉测试期间的访问记录 ${(removed && removed.affectedRows) || 0} 条`)
  } finally {
    await helpers.close()
  }
}
