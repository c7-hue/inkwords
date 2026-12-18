// AI 服务索引通知:文章变化时异步告知 Python 服务重建/清除向量索引
// AI 服务没启动时静默忽略,不影响平台主流程(问答会自动降级为无 RAG 模式)
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:3002'

const notifyAiService = (path, body) => {
  fetch(`${AI_SERVICE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(2000),
  })
    .then(async (res) => {
      if (!res.ok) console.warn(`[aiIndex] 索引通知失败 ${path} article=${body.article_id} HTTP ${res.status}`)
    })
    .catch((err) => console.warn(`[aiIndex] 索引通知不可达 ${path} article=${body.article_id}: ${err.message}`))
}

exports.indexArticle = (articleId) => notifyAiService('/index/article', { article_id: articleId })
exports.removeArticleIndex = (articleId) => notifyAiService('/index/delete', { article_id: articleId })
