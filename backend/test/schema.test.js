// 表结构：自检后的库应当与 db.js 里的定义一致
const test = require('node:test')
const assert = require('node:assert/strict')
const { ready, query, close } = require('./helpers')
const { SCHEMA } = require('../model/db')

test.after(async () => { await close() })

test('定义里的表都存在，且统一为 utf8mb4_unicode_ci', async () => {
  await ready
  const tables = await query('select table_name as name, table_collation as collation from information_schema.tables where table_schema=database()')
  for (const name of Object.keys(SCHEMA)) {
    const table = tables.find((t) => t.name === name)
    assert.ok(table, `缺少表 ${name}`)
    assert.equal(table.collation, 'utf8mb4_unicode_ci', `${name} 的字符集`)
  }
})

test('定义里的字段和索引都在库里', async () => {
  await ready
  for (const name of Object.keys(SCHEMA)) {
    const columns = await query(`show columns from \`${name}\``)
    const have = new Set(columns.map((c) => c.Field))
    for (const column of Object.keys(SCHEMA[name].columns)) {
      assert.ok(have.has(column), `${name} 缺少字段 ${column}`)
    }
    const indexes = await query(`show index from \`${name}\``)
    const indexNames = new Set(indexes.map((i) => i.Key_name))
    for (const index of Object.keys(SCHEMA[name].indexes)) {
      assert.ok(indexNames.has(index), `${name} 缺少索引 ${index}`)
    }
  }
})

test('字段类型没有被旧库残留的短类型卡住', async () => {
  await ready
  for (const name of Object.keys(SCHEMA)) {
    const columns = await query(`show columns from \`${name}\``)
    const current = new Map(columns.map((c) => [c.Field, String(c.Type || '').toLowerCase()]))
    for (const [column, def] of Object.entries(SCHEMA[name].columns)) {
      if (!current.has(column)) continue
      assert.equal(current.get(column), def.split(' ')[0].toLowerCase(), `${name}.${column} 的类型`)
    }
  }
})

test('唯一约束生效：重复点赞/收藏/关注/同名账号会被数据库拒绝', async () => {
  await ready
  const stamp = `test-${Date.now()}`
  const tries = [
    ['praise', 'insert into praise (user_id, user_type, article_id, moment) values (?, 0, 0, ?)', 'delete from praise where user_id=?'],
    ['favorites', 'insert into favorites (user_id, article_id, moment) values (?, 0, ?)', 'delete from favorites where user_id=?'],
    ['follows', 'insert into follows (follower_id, following_id, moment) values (?, 99999999, ?)', 'delete from follows where follower_id=?'],
    ['users', 'insert into users (name, password, nickname, moment) values (?, "", ?, ?)', 'delete from users where name=?'],
  ]
  for (const [table, sql, cleanup] of tries) {
    const key = table === 'users' ? stamp : 99000000 + Math.floor(Math.random() * 99999)
    const values = table === 'users' ? [key, key, stamp] : [key, stamp]
    await query(sql, values)
    await assert.rejects(query(sql, values), (err) => err.code === 'ER_DUP_ENTRY', `${table} 应有唯一约束`)
    await query(cleanup, [key])
  }
})
