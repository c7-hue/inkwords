// 排版类断言：在页面里量尺寸，再交给 expect 判断
// （之前出过的问题：卡片宽度不齐、右侧空一半、空状态偏左、页脚悬在页面中间）
const { expect } = require('./fixture')

// 打开页面并等某个后端接口返回（页面数据是接口回来之后才渲染的，等 load 不够）
async function openPage(page, path, apiMarker) {
  if (apiMarker) {
    const waited = page.waitForResponse((res) => res.request().method() === 'POST' && res.url().endsWith(`/${apiMarker}`))
    await page.goto(path)
    await waited
    return
  }
  await page.goto(path)
}

// 一组卡片：宽度一致；铺满的那一行在容器里左右居中（右边不能空出一大块）
async function expectUniformCards(page, cardSelector, containerSelector) {
  await expect(page.locator(cardSelector).first(), `${cardSelector} 至少渲染一个`).toBeVisible()
  const info = await page.evaluate(([card, box]) => {
    const rects = Array.from(document.querySelectorAll(card)).map((el) => el.getBoundingClientRect())
    const c = document.querySelector(box).getBoundingClientRect()
    // 按顶边分组得到每一行
    const rows = []
    for (const r of rects) {
      const row = rows.find((item) => Math.abs(item.top - r.top) < 2)
      if (row) row.items.push(r)
      else rows.push({ top: r.top, items: [r] })
    }
    const rowSize = Math.max(...rows.map((row) => row.items.length))
    // 只看铺满的那一行：最后一行不满时靠左是正常的网格行为
    const full = rows.find((row) => row.items.length === rowSize)
    const first = full.items[0]
    const last = full.items[full.items.length - 1]
    return {
      count: rects.length,
      widths: Array.from(new Set(rects.map((r) => Math.round(r.width * 10) / 10))),
      rowSize,
      leftGap: Math.round((first.left - c.left) * 10) / 10,
      rightGap: Math.round((c.right - last.right) * 10) / 10,
      // 铺满的一行占容器宽度的比例
      coverage: (last.right - first.left) / c.width,
    }
  }, [cardSelector, containerSelector])
  expect(info.count, `${cardSelector} 至少渲染一个`).toBeGreaterThan(0)
  expect(info.widths.length, `${cardSelector} 宽度应一致，实际出现：${info.widths.join(' / ')} px`).toBe(1)
  if (info.rowSize > 1) {
    expect(
      Math.abs(info.leftGap - info.rightGap),
      `${cardSelector} 应在容器里左右居中（左 ${info.leftGap}px / 右 ${info.rightGap}px）`,
    ).toBeLessThanOrEqual(2)
    expect(info.coverage, `${cardSelector} 铺满的一行应基本占满容器（实际 ${Math.round(info.coverage * 100)}%）`).toBeGreaterThanOrEqual(0.8)
  }
  return info
}

// 空状态提示在容器里水平居中
async function expectEmptyCentered(page, containerSelector = '.empty') {
  const empty = page.locator(`${containerSelector} .yk-empty`).first()
  await expect(empty, `页面应有空状态提示（${containerSelector} 里的 .yk-empty）`).toBeVisible()
  const text = (await empty.innerText()).trim().replace(/\s+/g, ' ')
  expect(text.length, '空状态应有提示文字').toBeGreaterThan(0)
  const gap = await page.evaluate(([container, selector]) => {
    const box = document.querySelector(container)
    const target = box.querySelector(selector)
    const b = box.getBoundingClientRect()
    const e = target.getBoundingClientRect()
    return Math.abs((b.left + b.width / 2) - (e.left + e.width / 2))
  }, [containerSelector, '.yk-empty'])
  expect(gap, '空状态应在容器里水平居中').toBeLessThanOrEqual(2)
  return text
}

// 页脚：是墨语的文案、没有原模板的域名/备案号；页面不满一屏时贴底、超过一屏时在最下面；无横向滚动
async function expectFooterHealthy(page) {
  const info = await page.evaluate(() => {
    const footer = document.querySelector('.site-footer')
    if (!footer) return null
    const rect = footer.getBoundingClientRect()
    return {
      text: (footer.innerText || '').replace(/\s+/g, ' ').trim(),
      bottom: rect.bottom + window.scrollY,
      pageBottom: Math.max(document.documentElement.scrollHeight, window.innerHeight),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }
  })
  expect(info, '页面应有页脚').not.toBeNull()
  expect(info.text).toContain('墨语')
  expect(/zzlabai|ICP|备案/i.test(info.text), `页脚不应残留原模板信息：${info.text}`).toBe(false)
  expect(Math.abs(info.bottom - info.pageBottom), `页脚应贴在页面底部（页脚底 ${info.bottom} / 页面底 ${info.pageBottom}）`).toBeLessThanOrEqual(1)
  expect(info.scrollWidth, '页面不应出现横向滚动').toBeLessThanOrEqual(info.innerWidth + 1)
}

module.exports = { openPage, expectUniformCards, expectEmptyCentered, expectFooterHealthy }
