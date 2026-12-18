// 多用户越权：A 的内容，B 一律看不到列表、改不动、删不掉；管理员可以
const test = require('node:test')
const assert = require('node:assert/strict')
const { ready, post, registerUser, tokenFor, upload, purgeUser, query, PNG_1X1, close } = require('./helpers')

const created = []
const track = (user) => { created.push(user); return user }
const state = {}
const FORBIDDEN = 403

test.before(async () => { await ready })
test.after(async () => {
  for (const user of created) await purgeUser(user.id)
  await close()
})

test('准备：A 造一批内容，B 也造一份自己的', async () => {
  state.a = track(await registerUser('owner_a'))
  state.b = track(await registerUser('owner_b'))
  state.admin = tokenFor('demo', 1, 1)

  // A 的一篇公开笔记（待审），管理员通过后 B 才能看
  const note = await post('/createArticle', { title: 'A 的笔记', content: '<p>a</p>', label: ['测试'], state: 1 }, state.a.token)
  state.aNote = note.json.data
  const pending = await post('/createNote', { title: 'A 的待审笔记', content: '<p>a</p>' }, state.a.token)
  state.aPending = pending.json.data.id
  const gallery = await post('/createArticle', { title: 'A 的图库', content: '<p>a</p>', classify: 1 }, state.a.token)
  state.aGallery = gallery.json.data
  const subset = await post('/addSubset', { value: { classify: 0, subset_name: 'A 的分组' } }, state.a.token)
  state.aSubset = subset.json.data
  const diary = await post('/createDiary', { value: { title: 'A 的随笔', content: 'a' } }, state.a.token)
  state.aDiary = diary.json.id
  const file = await upload(state.a.token, 'a.png', PNG_1X1, 'image/png')
  state.aFile = file.json.data.id
  const comment = await post('/commentPost', { articleId: state.aNote, content: 'A 自己的评论' }, state.a.token)
  assert.equal(comment.json.code, 200)
  state.aComment = (await query('select id from comment where article_id=?', [state.aNote]))[0].id
  const archive = await post('/archiveSave', { archive_date: '2026-11-01', followers: 1 }, state.a.token)
  state.aArchive = archive.json.data.id

  const bNote = await post('/createArticle', { title: 'B 的笔记', content: '<p>b</p>' }, state.b.token)
  state.bNote = bNote.json.data
})

test('创作中心列表只返回自己的内容', async () => {
  const article = await post('/article', { classify: 0, state: -1, subsetId: -1, count: true }, state.b.token)
  assert.equal(article.json.data.count, 1)
  assert.equal(article.json.data.result[0].id, state.bNote)
  const gallery = await post('/article', { classify: 1, state: -1, subsetId: -1, count: true }, state.b.token)
  assert.equal(gallery.json.data.count, 0)
  const diary = await post('/diary', { count: true }, state.b.token)
  assert.equal(diary.json.data.count, 0)
  const file = await post('/getFile', { subsetId: -1, count: true }, state.b.token)
  assert.equal(file.json.data.count, 0)
  const subset = await post('/subset', { classify: 0 }, state.b.token)
  assert.equal(subset.json.data.list.length, 0)
  const overview = await post('/overview', {}, state.b.token)
  assert.deepEqual(overview.json.data, { article: 1, gallery: 0, diary: 0, file: '0B' })
  // 搜索也只能搜到自己的
  const search = await post('/article', { classify: 0, state: -1, subsetId: -1, searchTerm: 'A 的', count: true }, state.b.token)
  assert.equal(search.json.data.count, 0)
})

test('评论面板：普通用户只看自己笔记下的评论，管理员看全站', async () => {
  const asB = await post('/comment', { nowPage: 1, pageSize: 50, count: true }, state.b.token)
  assert.equal(asB.json.data.count, 0)
  const asA = await post('/comment', { nowPage: 1, pageSize: 50, count: true }, state.a.token)
  assert.equal(asA.json.data.count, 1)
  assert.equal(asA.json.data.result[0].content, 'A 自己的评论')
  assert.equal(asA.json.data.result[0].article.id, state.aNote)
  const asAdmin = await post('/comment', { nowPage: 1, pageSize: 200, count: true }, state.admin)
  assert.ok(asAdmin.json.data.result.some((c) => c.id === state.aComment))
})

test('B 对 A 的内容：取、改、删一律 403', async () => {
  const tries = [
    ['/gainArticle', { id: state.aNote }],
    ['/updateArticle', { id: state.aNote, value: { title: '改掉' } }],
    ['/changeArticleState', { id: state.aNote, state: 0 }],
    ['/deleteArticle', { id: state.aNote }],
    ['/gainArticle', { id: state.aGallery }],
    ['/updateSubset', { subsetId: state.aSubset, subsetName: '改掉' }],
    ['/deleteSubset', { subsetId: state.aSubset }],
    ['/deleteDiary', { diaryId: state.aDiary }],
    ['/removeFile', { id: state.aFile, subsetId: 1 }],
    ['/removeFile', { fileId: String(state.aFile) }],
    ['/deleteFile', { filesId: state.aFile }],
    ['/commentIsread', { id: state.aComment }],
    ['/deleteComment', { id: state.aComment }],
  ]
  for (const [url, body] of tries) {
    const res = await post(url, body, state.b.token)
    assert.equal(res.json.code, FORBIDDEN, `${url} 应当 403，实际 ${JSON.stringify(res.json)}`)
  }
  // 内容都还在
  const left = (await query(`select
    (select count(*) from article where id in (?, ?)) as a,
    (select count(*) from subset where id=?) as s,
    (select count(*) from diary where id=?) as d,
    (select count(*) from file where id=?) as f,
    (select count(*) from comment where id=?) as c`, [state.aNote, state.aGallery, state.aSubset, state.aDiary, state.aFile, state.aComment]))[0]
  assert.deepEqual(left, { a: 2, s: 1, d: 1, f: 1, c: 1 })
})

test('社区层：B 看不到/改不了 A 的待审笔记', async () => {
  const tries = [
    ['/note', { id: state.aPending }],
    ['/commentList', { articleId: state.aPending }],
    ['/commentPost', { articleId: state.aPending, content: 'x' }],
    ['/noteForEdit', { articleId: state.aPending }],
    ['/noteVersions', { articleId: state.aPending }],
    ['/noteRollback', { articleId: state.aPending, versionNo: 1 }],
    ['/updateNote', { articleId: state.aPending, value: { title: '改掉' } }],
    ['/deleteNote', { articleId: state.aPending }],
  ]
  for (const [url, body] of tries) {
    const res = await post(url, body, state.b.token)
    assert.equal(res.json.code, FORBIDDEN, `${url} 应当 403，实际 ${JSON.stringify(res.json)}`)
  }
  // 已公开的笔记可以看、可以评论
  await post('/admin/auditAction', { id: state.aNote, status: 1 }, state.admin)
  const view = await post('/note', { id: state.aNote }, state.b.token)
  assert.equal(view.json.code, 200)
  const comment = await post('/commentPost', { articleId: state.aNote, content: 'B 的评论' }, state.b.token)
  assert.equal(comment.json.code, 200)
})

test('管理员可以管理任何人的内容', async () => {
  const gain = await post('/gainArticle', { id: state.aNote }, state.admin)
  assert.equal(gain.json.code, 200)
  const rename = await post('/updateSubset', { subsetId: state.aSubset, subsetName: '管理员改的' }, state.admin)
  assert.equal(rename.json.code, 200)
  const edit = await post('/updateNote', { articleId: state.aPending, value: { title: '管理员改的待审' } }, state.admin)
  assert.equal(edit.json.code, 200)
  const delDiary = await post('/deleteDiary', { diaryId: state.aDiary }, state.admin)
  assert.equal(delDiary.json.code, 200)
  const delFile = await post('/deleteFile', { filesId: state.aFile }, state.admin)
  assert.equal(delFile.json.code, 200)
  const files = await query('select url from file where id=?', [state.aFile])
  assert.equal(files.length, 0)
})

test('管理员专属接口对普通用户返回 HTTP 403', async () => {
  for (const url of ['/admin/auditList', '/admin/auditAction', '/admin/userList', '/admin/userStatus', '/admin/stats', '/admin/visitStats']) {
    const res = await post(url, {}, state.b.token)
    assert.equal(res.status, 403, `${url} 应当 HTTP 403`)
    assert.equal(res.json.code, 403)
  }
  const addLabel = await post('/addLabel', { value: { label_name: 'B 想加的标签' } }, state.b.token)
  assert.equal(addLabel.status, 403)
  const allLabels = await post('/getLabel', {}, state.b.token)
  assert.equal(allLabels.json.data.some((l) => l.label_name === 'B 想加的标签'), false)
})
