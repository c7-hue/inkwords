// 创作中心：本地文件上传 / 删除，社区笔记的写 → 发布 → 编辑 → 删除，各编辑页能正常打开，AI 创作助手回填表单
const { test, expect } = require('./lib/fixture')
const { PNG_1X1, registerE2EUser, signIn, waitApi } = require('./lib/backend')
const { openPage, expectFooterHealthy } = require('./lib/layout')

test.describe('本地文件', () => {
  test('上传一张图片 → 列表出现 → 删除 → 回到空状态', async ({ page }) => {
    const user = await registerE2EUser('file')
    await signIn(page, user)
    await openPage(page, '/gallery', 'getFile')
    await expect(page.getByText('这里还没有文件')).toBeVisible()

    // 2026-12-15 张总验收：上传入口收回右上角按钮，点开后拖拽区在弹窗里
    await page.locator('.images-upload-btn').click()
    const uploaded = waitApi(page, 'upload')
    await page.setInputFiles('input.upload-box__input', { name: 'e2e-test.png', mimeType: 'image/png', buffer: PNG_1X1 })
    await uploaded
    // 关掉上传弹窗再看列表
    await page.keyboard.press('Escape')
    await expect(page.locator('.file-item')).toHaveCount(1)
    await expect(page.locator('.file-item__name-file')).toContainText('e2e-test')

    const deleted = waitApi(page, 'deleteFile')
    await page.locator('.file-item .files__tool-delete').click()
    await deleted
    await expect(page.locator('.file-item')).toHaveCount(0)
    await expect(page.getByText('这里还没有文件')).toBeVisible()
    await expectFooterHealthy(page)
  })
})

test.describe('社区笔记', () => {
  test('写笔记：空提交被拦 → 发布 → 待审核 → 编辑 → 删除', async ({ page }) => {
    const user = await registerE2EUser('note')
    await signIn(page, user)
    await page.goto('/noteedit')
    const titleInput = page.locator('input.form__title')
    const publish = page.getByRole('button', { name: '发布', exact: true })
    await expect(titleInput).toBeVisible()

    // 没填标题 / 没写正文都不能提交
    await publish.click()
    await expect(page.getByText('请填写标题')).toBeVisible()
    await titleInput.fill('随便写的')
    await publish.click()
    await expect(page.getByText('请输入正文内容')).toBeVisible()

    const title = `e2e 测试笔记 ${Date.now().toString(36)}`
    await titleInput.fill(title)
    await page.locator('.w-e-text-container [contenteditable="true"]').click()
    await page.keyboard.type('这是 e2e 测试写的正文。')
    const created = waitApi(page, 'createNote')
    await publish.click()
    const note = (await created).data
    await expect(page.getByText('发布成功！笔记进入审核，通过后社区可见')).toBeVisible()
    await expect(page).toHaveURL(/\/mynotes$/)
    const row = page.locator('.note-row', { hasText: title })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('审核中')

    // 详情页：作者能看到「等待审核」的提示
    await page.goto(`/note?id=${note.id}`)
    await expect(page.locator('.note-title')).toHaveText(title)
    await expect(page.locator('.audit-banner')).toContainText('正在等待管理员审核')
    await expect(page.locator('.note-content')).toContainText('这是 e2e 测试写的正文')

    // 编辑：标题回填，改完保存
    await page.goto('/mynotes')
    await row.getByRole('button', { name: '编辑' }).click()
    await expect(page).toHaveURL(new RegExp(`/noteedit\\?id=${note.id}`))
    await expect(titleInput).toHaveValue(title)
    const newTitle = `${title} 已修改`
    await titleInput.fill(newTitle)
    const updated = waitApi(page, 'updateNote')
    await publish.click()
    await updated
    await expect(page).toHaveURL(/\/mynotes$/)
    await expect(page.locator('.note-row', { hasText: newTitle })).toHaveCount(1)

    // 删除：要确认一次，删完回到空状态
    await page.locator('.note-row', { hasText: newTitle }).getByRole('button', { name: '删除' }).click()
    const removed = waitApi(page, 'deleteNote')
    await page.locator('.yk-popconfirm__button-group').getByRole('button', { name: '确认' }).click()
    await removed
    await expect(page.getByText('删除成功')).toBeVisible()
    await expect(page.getByText('还没有笔记，点右上角开始创作')).toBeVisible()
    await expect(page.locator('.note-row')).toHaveCount(0)
  })

  test('存草稿：草稿箱可见、不进我的笔记 → 发布后进入待审核', async ({ page }) => {
    const user = await registerE2EUser('draft')
    await signIn(page, user)
    await page.goto('/noteedit')
    const titleInput = page.locator('input.form__title')
    const draftButton = page.getByRole('button', { name: '存草稿' })
    await expect(draftButton).toBeVisible()

    // 草稿至少要有标题
    await draftButton.click()
    await expect(page.getByText('草稿至少需要一个标题')).toBeVisible()

    const title = `e2e 测试草稿 ${Date.now().toString(36)}`
    await titleInput.fill(title)
    await page.locator('.w-e-text-container [contenteditable="true"]').click()
    await page.keyboard.type('先存个草稿，晚点再发。')
    const created = waitApi(page, 'createNote')
    await draftButton.click()
    await created
    await expect(page.getByText('已存为草稿，可在「我的草稿」继续编辑')).toBeVisible()
    await expect(page).toHaveURL(/\/drafts$/)
    const row = page.locator('.note-row', { hasText: title })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('未发布')

    // 草稿不出现在「我的笔记」里
    await page.goto('/mynotes')
    await expect(page.locator('.note-row')).toHaveCount(0)

    // 回草稿箱点「发布」→ 上架进待审，出现在我的笔记
    await page.goto('/drafts')
    const published = waitApi(page, 'updateNote')
    await row.getByRole('button', { name: '发布', exact: true }).click()
    await published
    await expect(page.getByText('已发布，公开笔记需等待审核')).toBeVisible()
    await expect(page.getByText('没有草稿，写笔记时点「存草稿」会出现在这里')).toBeVisible()
    await page.goto('/mynotes')
    const noteRow = page.locator('.note-row', { hasText: title })
    await expect(noteRow).toHaveCount(1)
    await expect(noteRow).toContainText('审核中')

    // 清理：从我的笔记里删掉
    await noteRow.getByRole('button', { name: '删除' }).click()
    const removed = waitApi(page, 'deleteNote')
    await page.locator('.yk-popconfirm__button-group').getByRole('button', { name: '确认' }).click()
    await removed
    await expect(page.getByText('删除成功')).toBeVisible()
  })

  test('创作中心的三个编辑页都能打开', async ({ page }) => {
    const user = await registerE2EUser('editors')
    await signIn(page, user)
    // 这三个编辑页是整屏排版，不带左侧菜单（和社区「写笔记」一样）
    for (const [path, root] of [['/editarticle', '.edit-article'], ['/editgallery', '.edit-gallery'], ['/editdiary', '.edit-diary'], ['/noteedit', '.user-edit']]) {
      await page.goto(path)
      await expect(page.locator(root), `${path} 页面应渲染出来`).toBeVisible()
      await expectFooterHealthy(page)
    }
  })
})

test.describe('AI 创作助手', () => {
  test('生成标题 → 回填表单：请求不走 RAG，回填的是去掉序号和加粗的标题', async ({ page }) => {
    const user = await registerE2EUser('aiwriter')
    await signIn(page, user)
    // 不真的调大模型：把流式接口拦下来，回一段带序号和加粗的固定结果，看页面怎么处理
    let sent = null
    await page.route('**/ai/chat-stream', (route) => {
      sent = route.request().postDataJSON()
      route.fulfill({
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
        body: [
          'data: {"content":"**1. 平江路的秋天，是桂花味儿的**"}',
          '',
          'data: {"content":"\\n周末在平江路慢慢走"}',
          '',
          'data: {"content":"\\n在平江路听评弹、吃糖粥"}',
          '',
          'data: {"done":true}',
          '',
          '',
        ].join('\n'),
      })
    })
    await page.goto('/noteedit')
    await page.getByRole('button', { name: '生成标题' }).click()
    const result = page.locator('.result-box textarea')
    await expect(result).toHaveValue('**1. 平江路的秋天，是桂花味儿的**\n周末在平江路慢慢走\n在平江路听评弹、吃糖粥')
    // 请求标明了「创作类」(rag:false)：后端不拿它去检索平台笔记，免得问答口径混进创作内容
    expect(sent.rag).toBe(false)
    expect(sent.message).toContain('请生成 5 个适合图文笔记的标题')

    await page.getByRole('button', { name: '回填表单' }).click()
    await expect(page.locator('input.form__title')).toHaveValue('平江路的秋天，是桂花味儿的')
  })
})
