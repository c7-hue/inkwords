// 创作中心（旧内容层）：笔记 / 分组 / 标签 / 随笔 / 文件 / 总览 / 评论面板
const path = require('path')
const fs = require('fs')
const test = require('node:test')
const assert = require('node:assert/strict')
const { ready, post, registerUser, tokenFor, upload, purgeUser, purgeArticle, query, PNG_1X1, close } = require('./helpers')
const { FILES_DIR } = require('../lib/mkdir')

const created = []
const track = (user) => { created.push(user); return user }
const state = {}

test.before(async () => { await ready })
test.after(async () => {
  for (const user of created) await purgeUser(user.id)
  // 借管理员身份建的笔记也要清掉
  if (state.adminNoteId) await purgeArticle(state.adminNoteId)
  await close()
})

// 本文件按顺序共享一个测试账号

test('准备：注册测试账号，初始状态下创作中心为空', async () => {
  state.user = track(await registerUser('content'))
  state.admin = tokenFor('demo', 1, 1)
  const article = await post('/article', { classify: 0, state: -1, subsetId: -1, count: true }, state.user.token)
  assert.equal(article.json.code, 200)
  assert.equal(article.json.data.count, 0)
  assert.deepEqual(article.json.data.result, [])
  const diary = await post('/diary', { count: true }, state.user.token)
  assert.equal(diary.json.data.count, 0)
  const file = await post('/getFile', { subsetId: -1, count: true }, state.user.token)
  assert.equal(file.json.data.count, 0)
  const overview = await post('/overview', {}, state.user.token)
  assert.deepEqual(overview.json.data, { article: 0, gallery: 0, diary: 0, file: '0B' })
})

test('新建笔记：普通用户发布公开笔记进入待审，管理员直接通过', async () => {
  // 不传 state 默认是未发布（草稿），这里直接发布
  const draft = await post('/createArticle', { title: '草稿', content: '<p>x</p>' }, state.user.token)
  assert.equal(draft.json.code, 200)
  const draftRow = (await query('select state,audit_status from article where id=?', [draft.json.data]))[0]
  assert.deepEqual(draftRow, { state: 0, audit_status: 0 })
  await purgeArticle(draft.json.data)

  const mine = await post('/createArticle', { title: '测试笔记', content: '<p>正文</p>', introduce: '摘要', label: ['Vue3', '工程化'], state: 1 }, state.user.token)
  assert.equal(mine.json.code, 200)
  state.noteId = mine.json.data
  const row = (await query('select * from article where id=?', [state.noteId]))[0]
  assert.equal(row.author_id, state.user.id)
  assert.equal(row.state, 1)
  assert.equal(row.audit_status, 0)
  assert.equal(row.visibility, 1)
  assert.equal(row.label, 'Vue3,工程化')
  assert.match(String(row.moment), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)

  const byAdmin = await post('/createArticle', { title: '管理员笔记', content: '<p>x</p>', classify: 0 }, state.admin)
  assert.equal(byAdmin.json.code, 200)
  state.adminNoteId = byAdmin.json.data
  const adminRow = (await query('select audit_status,author_id from article where id=?', [state.adminNoteId]))[0]
  assert.equal(adminRow.audit_status, 1)
  assert.equal(adminRow.author_id, 1)

  // 图库作品不进社区流，直接通过
  const gallery = await post('/createArticle', { title: '测试图库作品', content: '<p><img src="/files/x.png"></p>', classify: 1, cover: 'x.png' }, state.user.token)
  assert.equal(gallery.json.code, 200)
  state.galleryId = gallery.json.data
  const galleryRow = (await query('select audit_status,classify from article where id=?', [state.galleryId]))[0]
  assert.equal(galleryRow.audit_status, 1)
  assert.equal(galleryRow.classify, 1)

  // 标题必填
  const noTitle = await post('/createArticle', { content: 'x' }, state.user.token)
  assert.equal(noTitle.json.code, 400)
})

test('笔记列表：带 count 标志时返回总数，列表项补充评论/点赞数和标签数组', async () => {
  const list = await post('/article', { classify: 0, state: -1, subsetId: -1, count: true }, state.user.token)
  assert.equal(list.json.data.count, 1)
  assert.equal(list.json.data.result.length, 1)
  const item = list.json.data.result[0]
  assert.equal(item.id, state.noteId)
  assert.deepEqual(item.label, ['Vue3', '工程化'])
  assert.equal(item.comment, 0)
  assert.equal(item.praise, 0)
  assert.equal(item.subsetId, 0)
  // 图库分类分开统计
  const gallery = await post('/article', { classify: 1, state: -1, subsetId: -1, count: true }, state.user.token)
  assert.equal(gallery.json.data.count, 1)
  // 状态数量
  const stateCounts = await post('/articleState', {}, state.user.token)
  assert.equal(stateCounts.json.data[0].value, 0)
  assert.equal(stateCounts.json.data[1].value, 1)
  // 标签筛选：前端「全部」传 labelId=-1，不能被当成筛选条件；传不存在的标签则查不到
  const allLabels = await post('/article', { classify: 0, state: -1, subsetId: -1, labelId: -1, count: true }, state.user.token)
  assert.equal(allLabels.json.data.count, 1)
  const missLabel = await post('/article', { classify: 0, state: -1, subsetId: -1, labelId: 99999999, count: true }, state.user.token)
  assert.equal(missLabel.json.data.count, 0)
  const vueLabel = (await query("select id from label where label_name='Vue3'"))[0]
  if (vueLabel) {
    const byLabel = await post('/article', { classify: 0, state: -1, subsetId: -1, labelId: vueLabel.id, count: true }, state.user.token)
    assert.equal(byLabel.json.data.count, 1)
  }
})

test('修改笔记：白名单字段生效，其余字段被忽略；被驳回后修改会重新进入审核', async () => {
  const update = await post('/updateArticle', { id: state.noteId, value: { title: '测试笔记（改）', views: 999, author_id: 1, audit_status: 1 } }, state.user.token)
  assert.equal(update.json.code, 200)
  const row = (await query('select title,views,author_id,audit_status from article where id=?', [state.noteId]))[0]
  assert.equal(row.title, '测试笔记（改）')
  assert.equal(row.views, 0)
  assert.equal(row.author_id, state.user.id)
  assert.equal(row.audit_status, 0)

  const emptyTitle = await post('/updateArticle', { id: state.noteId, value: { title: '  ' } }, state.user.token)
  assert.equal(emptyTitle.json.code, 400)
  const nothing = await post('/updateArticle', { id: state.noteId, value: {} }, state.user.token)
  assert.equal(nothing.json.code, 400)

  // 管理员驳回 → 作者修改 → 重新待审
  const reject = await post('/admin/auditAction', { id: state.noteId, status: 2, reason: '内容不完整' }, state.admin)
  assert.equal(reject.json.code, 200)
  const rejected = await post('/myNotes', {}, state.user.token)
  assert.equal(rejected.json.data.list[0].audit_status, 2)
  assert.equal(rejected.json.data.list[0].audit_reason, '内容不完整')
  await post('/updateArticle', { id: state.noteId, value: { content: '<p>补充后的正文</p>' } }, state.user.token)
  const row2 = (await query('select audit_status,audit_reason from article where id=?', [state.noteId]))[0]
  assert.equal(row2.audit_status, 0)
  assert.equal(row2.audit_reason, '')
})

test('分组：新建、改名、删除及各种边界', async () => {
  const add = await post('/addSubset', { value: { classify: 0, subset_name: '测试分组' } }, state.user.token)
  assert.equal(add.json.code, 200)
  const subsetId = add.json.data
  const dup = await post('/addSubset', { value: { classify: 0, subset_name: '测试分组' } }, state.user.token)
  assert.equal(dup.json.code, 400)
  const blank = await post('/addSubset', { value: { classify: 0, subset_name: '  ' } }, state.user.token)
  assert.equal(blank.json.code, 400)
  const long = await post('/addSubset', { value: { classify: 0, subset_name: '长'.repeat(21) } }, state.user.token)
  assert.equal(long.json.code, 400)

  // 把笔记移进分组后，分组计数与未分类数随之变化
  await post('/updateArticle', { id: state.noteId, value: { subset_id: subsetId } }, state.user.token)
  const list = await post('/subset', { classify: 0 }, state.user.token)
  assert.equal(list.json.data.count, 1)
  assert.equal(list.json.data.uncategorized, 0)
  assert.equal(list.json.data.list.length, 1)
  assert.equal(list.json.data.list[0].id, subsetId)
  assert.equal(list.json.data.list[0].value, 1)

  const rename = await post('/updateSubset', { subsetId, subsetName: '测试分组2' }, state.user.token)
  assert.equal(rename.json.code, 200)
  const blankRename = await post('/updateSubset', { subsetId, subsetName: '' }, state.user.token)
  assert.equal(blankRename.json.code, 400)
  const renamed = await post('/subset', { classify: 0 }, state.user.token)
  assert.equal(renamed.json.data.list[0].name, '测试分组2')

  // 按分组筛选列表
  const inSubset = await post('/article', { classify: 0, state: -1, subsetId, count: true }, state.user.token)
  assert.equal(inSubset.json.data.count, 1)
  // 字符串形式的分组 id = 未分类筛选
  const uncategorized = await post('/article', { classify: 0, state: -1, subsetId: String(subsetId), count: true }, state.user.token)
  assert.equal(uncategorized.json.data.count, 0)

  const remove = await post('/deleteSubset', { subsetId }, state.user.token)
  assert.equal(remove.json.code, 200)
  const after = await post('/subset', { classify: 0 }, state.user.token)
  assert.equal(after.json.data.list.length, 0)
  assert.equal(after.json.data.uncategorized, 1)
  const row = (await query('select subset_id from article where id=?', [state.noteId]))[0]
  assert.equal(row.subset_id, 0)
})

test('标签：全站共用，只有管理员能增删', async () => {
  const labels = await post('/getLabel', {}, state.user.token)
  assert.equal(labels.json.code, 200)
  assert.ok(Array.isArray(labels.json.data))
  const addByUser = await post('/addLabel', { value: { label_name: '测试标签' } }, state.user.token)
  assert.equal(addByUser.status, 403)
  const addByAdmin = await post('/addLabel', { value: { label_name: '测试标签' } }, state.admin)
  assert.equal(addByAdmin.json.code, 200)
  const labelId = addByAdmin.json.data
  const dup = await post('/addLabel', { value: { label_name: '测试标签' } }, state.admin)
  assert.equal(dup.json.code, 400)
  const delByUser = await post('/deleteLabel', { labelId }, state.user.token)
  assert.equal(delByUser.status, 403)
  const delByAdmin = await post('/deleteLabel', { labelId }, state.admin)
  assert.equal(delByAdmin.json.code, 200)
  const after = await post('/getLabel', {}, state.user.token)
  assert.equal(after.json.data.some((l) => l.id === labelId), false)
})

test('随笔：新建、列表、删除', async () => {
  const bad = await post('/createDiary', { value: { title: '', content: 'x' } }, state.user.token)
  assert.equal(bad.json.code, 400)
  const create = await post('/createDiary', { value: { title: '测试随笔', content: '今天写测试', picture: '[]', weather_id: 2, mood: 1 } }, state.user.token)
  assert.equal(create.json.code, 200)
  const diaryId = create.json.id
  const list = await post('/diary', { count: true }, state.user.token)
  assert.equal(list.json.data.count, 1)
  assert.equal(list.json.data.list[0].title, '测试随笔')
  assert.equal(list.json.data.list[0].weather_id, 2)
  // 不传天气时为 null 而不是 0
  const noWeather = await post('/createDiary', { value: { title: '无天气', content: 'x' } }, state.user.token)
  assert.equal(noWeather.json.code, 200)
  const row = (await query('select weather_id from diary where id=?', [noWeather.json.id]))[0]
  assert.equal(row.weather_id, null)
  // 随笔允许补记：前端选了日期就按该日期存；乱填 / 超出范围的日期回落为当前时间
  const backfill = await post('/createDiary', { value: { title: '补记', content: 'x', moment: '2026-11-20 12:00:00' } }, state.user.token)
  assert.equal(backfill.json.code, 200)
  const backfillRow = (await query('select moment from diary where id=?', [backfill.json.id]))[0]
  assert.equal(String(backfillRow.moment), '2026-11-20 12:00:00')
  const junk = await post('/createDiary', { value: { title: '乱填日期', content: 'x', moment: '2099-01-01 00:00:00' } }, state.user.token)
  const junkRow = (await query('select moment from diary where id=?', [junk.json.id]))[0]
  assert.doesNotMatch(String(junkRow.moment), /^2099/)
  assert.match(String(junkRow.moment), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  // 这两条只为验证日期，清掉以免影响后面的总览计数
  for (const id of [backfill.json.id, junk.json.id]) {
    assert.equal((await post('/deleteDiary', { diaryId: id }, state.user.token)).json.code, 200)
  }
  const del = await post('/deleteDiary', { diaryId }, state.user.token)
  assert.equal(del.json.code, 200)
  const missing = await post('/deleteDiary', { diaryId: 99999999 }, state.user.token)
  assert.equal(missing.json.code, 404)
  const noId = await post('/deleteDiary', {}, state.user.token)
  assert.equal(noId.json.code, 400)
})

test('文件上传：类型/大小限制，记录归属，删除时物理文件一并清理', async () => {
  const ok = await upload(state.user.token, 'test.png', PNG_1X1, 'image/png')
  assert.equal(ok.json.code, 200)
  const fileId = ok.json.data.id
  const row = (await query('select * from file where id=?', [fileId]))[0]
  assert.equal(row.user_id, state.user.id)
  assert.equal(row.format, 'png')
  assert.equal(row.size, PNG_1X1.length)
  assert.ok(fs.existsSync(path.join(FILES_DIR, path.basename(row.url))))

  const svg = await upload(state.user.token, 'evil.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml')
  assert.equal(svg.json.code, 400)
  const exe = await upload(state.user.token, 'evil.exe', 'MZ', 'application/octet-stream')
  assert.equal(exe.json.code, 400)
  const html = await upload(state.user.token, 'evil.html', '<script>1</script>', 'text/html')
  assert.equal(html.json.code, 400)
  const tooBig = await upload(state.user.token, 'big.png', Buffer.alloc(21 * 1024 * 1024), 'image/png')
  assert.equal(tooBig.status, 400)
  const noToken = await upload('bad-token', 'x.png', PNG_1X1, 'image/png')
  assert.equal(noToken.status, 401)

  const list = await post('/getFile', { subsetId: -1, count: true }, state.user.token)
  assert.equal(list.json.data.count, 1)
  assert.equal(list.json.data.list[0].id, fileId)
  const overview = await post('/overview', {}, state.user.token)
  assert.equal(overview.json.data.file, `${PNG_1X1.length}B`)

  // 移动到分组
  const move = await post('/removeFile', { id: fileId, subsetId: 99 }, state.user.token)
  assert.equal(move.json.code, 200)
  const moved = (await query('select subset_id from file where id=?', [fileId]))[0]
  assert.equal(moved.subset_id, 99)

  const url = row.url
  const del = await post('/deleteFile', { filesId: fileId }, state.user.token)
  assert.equal(del.json.code, 200)
  assert.equal((await query('select count(*) c from file where id=?', [fileId]))[0].c, 0)
  assert.equal(fs.existsSync(path.join(FILES_DIR, path.basename(url))), false)
  const missing = await post('/deleteFile', { filesId: 99999999 }, state.user.token)
  assert.equal(missing.json.code, 404)
})

test('总览数字随内容变化', async () => {
  const overview = await post('/overview', {}, state.user.token)
  assert.equal(overview.json.data.article, 1)
  assert.equal(overview.json.data.gallery, 1)
  assert.equal(overview.json.data.diary, 1)
})

test('删除笔记与图库作品', async () => {
  const delGallery = await post('/deleteArticle', { id: state.galleryId }, state.user.token)
  assert.equal(delGallery.json.code, 200)
  const delNote = await post('/deleteArticle', { id: state.noteId }, state.user.token)
  assert.equal(delNote.json.code, 200)
  const missing = await post('/deleteArticle', { id: state.noteId }, state.user.token)
  assert.equal(missing.json.code, 404)
  const overview = await post('/overview', {}, state.user.token)
  assert.equal(overview.json.data.article, 0)
  assert.equal(overview.json.data.gallery, 0)
})

test('草稿：存草稿不进我的笔记列表，发布后重新进入审核', async () => {
  // 存草稿：state=0 只要求标题，audit_status 置 1（不进任何待审语义）
  const draft = await post('/createNote', { title: '草稿笔记', state: 0, visibility: 1 }, state.user.token)
  assert.equal(draft.json.code, 200)
  assert.equal(draft.json.data.state, 0)
  const draftId = draft.json.data.id
  const row = (await query('select state,audit_status,visibility from article where id=?', [draftId]))[0]
  assert.deepEqual(row, { state: 0, audit_status: 1, visibility: 1 })

  // 「我的笔记」默认列表不含草稿
  const notes = await post('/myNotes', { pageSize: 50, nowPage: 1 }, state.user.token)
  assert.equal(notes.json.code, 200)
  assert.ok(!notes.json.data.list.some((n) => n.id === draftId))

  // 「我的草稿」filter=drafts 只含草稿
  const drafts = await post('/myNotes', { pageSize: 50, nowPage: 1, filter: 'drafts' }, state.user.token)
  assert.equal(drafts.json.code, 200)
  assert.ok(drafts.json.data.list.some((n) => n.id === draftId))
  assert.ok(drafts.json.data.list.every((n) => n.state === 0))
  assert.equal(drafts.json.data.total, drafts.json.data.list.length)

  // 草稿不进管理员待审队列
  const pending = await post('/admin/auditList', { pageSize: 50, nowPage: 1 }, state.admin)
  assert.ok(!pending.json.data.list.some((n) => n.id === draftId))

  // 发布草稿：state 0→1，公开笔记重新进入待审
  const pub = await post('/updateNote', { articleId: draftId, value: { state: 1 } }, state.user.token)
  assert.equal(pub.json.code, 200)
  const row2 = (await query('select state,audit_status from article where id=?', [draftId]))[0]
  assert.deepEqual(row2, { state: 1, audit_status: 0 })

  // 发布后「我的笔记」可见、「我的草稿」消失
  const notes2 = await post('/myNotes', { pageSize: 50, nowPage: 1 }, state.user.token)
  assert.ok(notes2.json.data.list.some((n) => n.id === draftId))
  const drafts2 = await post('/myNotes', { pageSize: 50, nowPage: 1, filter: 'drafts' }, state.user.token)
  assert.ok(!drafts2.json.data.list.some((n) => n.id === draftId))

  await purgeArticle(draftId)
})

test('官网：siteStats/siteFeatured 免登录可用，只回公开已过审数据', async () => {
  // 免登录：不带 token 直接调
  const stats = await post('/siteStats', {})
  assert.equal(stats.json.code, 200)
  assert.ok(stats.json.data.note_count >= 0)
  assert.ok(stats.json.data.creator_count >= 0)
  assert.ok(stats.json.data.visit_daily >= 0)

  const featured = await post('/siteFeatured', { limit: 5 })
  assert.equal(featured.json.code, 200)
  assert.ok(Array.isArray(featured.json.data.list))
  assert.ok(featured.json.data.list.length <= 5)
  // 每条都带作者与互动计数；列表里的笔记必须全是公开已过审
  for (const n of featured.json.data.list) {
    assert.ok(n.title !== undefined)
    assert.ok(n.praise_count >= 0 && n.fav_count >= 0 && n.comment_count >= 0)
    const row = (await query('select state,visibility,audit_status from article where id=?', [n.id]))[0]
    assert.deepEqual(row, { state: 1, visibility: 1, audit_status: 1 })
  }

  // 待审/私密/草稿不进精选：造一条待审笔记，确认不在列表里
  const note = await post('/createNote', { title: '官网精选排除验证', content: '<p>待审</p>', visibility: 1 }, state.user.token)
  assert.equal(note.json.code, 200)
  const again = await post('/siteFeatured', { limit: 50 })
  assert.ok(!again.json.data.list.some((n) => n.id === note.json.data.id))
  await purgeArticle(note.json.data.id)
})

test('信息流话题筛选：label 参数只回含该话题的公开笔记', async () => {
  // 造一条带话题「测试话题A」的公开过审笔记（createNote 默认待审，直接改库过审）
  const note = await post('/createNote', { title: '话题筛选验证', content: '<p>话题</p>', visibility: 1 }, state.user.token)
  assert.equal(note.json.code, 200)
  const noteId = note.json.data.id
  await query(`update article set label=?, audit_status=1 where id=?`, ['测试话题A,日常', noteId])

  // 命中话题：在列表里，且列表每条都含该话题
  const hit = await post('/feed', { tab: 'recommend', pageSize: 50, nowPage: 1, label: '测试话题A' }, state.user.token)
  assert.equal(hit.json.code, 200)
  assert.ok(hit.json.data.list.some((n) => n.id === noteId))
  assert.ok(hit.json.data.list.every((n) => (n.label || []).includes('测试话题A')))
  assert.equal(hit.json.data.total, hit.json.data.list.length)

  // 多话题笔记能被另一个话题命中
  const hit2 = await post('/feed', { tab: 'recommend', pageSize: 50, nowPage: 1, label: '日常' }, state.user.token)
  assert.ok(hit2.json.data.list.some((n) => n.id === noteId))

  // 不存在的话题：总数 0，不漏数据
  const miss = await post('/feed', { tab: 'recommend', pageSize: 50, nowPage: 1, label: '不存在的话题XYZ' }, state.user.token)
  assert.equal(miss.json.data.total, 0)
  assert.equal(miss.json.data.list.length, 0)

  // 不传 label（全部）：不受话题限制
  const all = await post('/feed', { tab: 'recommend', pageSize: 50, nowPage: 1 }, state.user.token)
  assert.ok(all.json.data.total >= 1)

  await purgeArticle(noteId)
})

test('我的历史标签：聚合自己笔记的标签，最新使用的排最前，去重且不包含别人的标签', async () => {
  // 两篇笔记带标签：旧的「旧标签甲,共用标签」，新的「新标签乙,共用标签」
  const n1 = await post('/createNote', { title: '标签历史旧', content: '<p>1</p>', visibility: 0 }, state.user.token)
  const n2 = await post('/createNote', { title: '标签历史新', content: '<p>2</p>', visibility: 0 }, state.user.token)
  assert.equal(n1.json.code, 200)
  assert.equal(n2.json.code, 200)
  const id1 = n1.json.data.id
  const id2 = n2.json.data.id
  await query(`update article set label=? where id=?`, ['旧标签甲,共用标签', id1])
  await query(`update article set label=? where id=?`, ['新标签乙,共用标签', id2])

  const res = await post('/myLabels', {}, state.user.token)
  assert.equal(res.json.code, 200)
  const names = res.json.data
  assert.ok(Array.isArray(names))
  // 最新笔记的标签在前：新标签乙 先于 旧标签甲；共用标签最近一次使用在新笔记，也先于旧标签甲
  assert.ok(names.indexOf('新标签乙') > -1 && names.indexOf('新标签乙') < names.indexOf('旧标签甲'))
  assert.ok(names.indexOf('共用标签') < names.indexOf('旧标签甲'))
  // 去重：共用标签只出现一次
  assert.equal(names.filter((n) => n === '共用标签').length, 1)
  // 只含自己的标签：张总账号笔记的「寒假」不该出现在测试号里
  assert.ok(!names.includes('寒假'))

  await purgeArticle(id1)
  await purgeArticle(id2)
})
