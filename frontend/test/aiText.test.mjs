import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildTextDiff,
  extractSummary,
  extractTitle,
  parseMetaSuggestion,
  splitParagraphs,
  stripHtml,
  textToHtml,
} from '../src/utils/aiText.ts'

test('extractTitle takes the first usable title line without decorations', () => {
  assert.equal(extractTitle('**1. 平江路的秋天，是桂花味儿的**\n周末在平江路慢慢走'), '平江路的秋天，是桂花味儿的')
  assert.equal(extractTitle('以下是 5 个标题：\n- 「周末逛平江路」\n第二条'), '周末逛平江路')
  assert.equal(extractTitle('标题：周末逛平江路'), '周末逛平江路')
  // 数字开头但不是序号的标题要保留
  assert.equal(extractTitle('10月的平江路，巷子里才藏着真苏州'), '10月的平江路，巷子里才藏着真苏州')
  assert.equal(extractTitle('  \n\n'), '')
})

test('extractSummary flattens lines and drops the leading label', () => {
  assert.equal(extractSummary('**摘要：**秋日周末逛平江路，\n桂花香混着评弹声。'), '秋日周末逛平江路， 桂花香混着评弹声。')
  assert.equal(extractSummary('“周末去苏州老街走了走。”'), '周末去苏州老街走了走。')
  assert.equal(extractSummary(''), '')
})

test('parseMetaSuggestion extracts structured AI metadata', () => {
  const result = parseMetaSuggestion('```json\n{"title":"Vue 实战","summary":"项目复盘","category":"前端开发","tags":["Vue","TypeScript","工程化","多余"]}\n```')
  assert.deepEqual(result, {
    title: 'Vue 实战',
    introduce: '项目复盘',
    categoryName: '前端开发',
    tags: ['Vue', 'TypeScript', '工程化'],
  })
})

test('parseMetaSuggestion rejects invalid output', () => {
  assert.equal(parseMetaSuggestion('这不是 JSON'), null)
})

test('textToHtml escapes unsafe text and preserves paragraphs', () => {
  assert.equal(textToHtml('<script>alert(1)</script>\n\n第二段'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p><p>第二段</p>')
})

test('stripHtml returns readable editor text', () => {
  assert.equal(stripHtml('<h2>标题</h2><p>正文 <strong>重点</strong></p>'), '标题 正文 重点')
})

test('splitParagraphs removes blank paragraphs', () => {
  assert.deepEqual(splitParagraphs('第一段\n\n\n第二段\n\n'), ['第一段', '第二段'])
})

test('buildTextDiff can reconstruct both versions', () => {
  const diff = buildTextDiff('今天下雨', '今天下了一场雨')
  const before = diff.filter((item) => item.type !== 'add').map((item) => item.text).join('')
  const after = diff.filter((item) => item.type !== 'remove').map((item) => item.text).join('')
  assert.equal(before, '今天下雨')
  assert.equal(after, '今天下了一场雨')
  assert.ok(diff.some((item) => item.type === 'add'))
})
