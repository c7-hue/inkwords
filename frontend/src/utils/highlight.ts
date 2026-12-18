// 搜索关键词高亮：结果通过 v-html 渲染，所以先转义原文，再把关键词包成 <span class="highlight">
const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

// 关键词里的正则特殊字符（( [ * 等）按字面匹配，不能当正则语法
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const highlightKeywords = (text: string, keyword?: string) => {
  const safe = escapeHtml(text || '')
  const key = (keyword || '').trim()
  if (!key) return safe
  const regex = new RegExp(escapeRegExp(escapeHtml(key)), 'gi')
  return safe.replace(regex, (match) => `<span class="highlight">${match}</span>`)
}
