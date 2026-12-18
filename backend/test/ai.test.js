// AI 对话接口的分流规则：普通问答走 ai-service 的 RAG 检索问答，创作类请求（rag:false）直接走对话大模型
// 这个文件不连真实的 ai-service / 大模型，也不连库：在本机起两个临时「假服务」顶替，只看请求被分到哪条路、回了什么
// （controller 一加载就读 AI_SERVICE_URL，所以要先起好假服务、设好环境变量，再 require 它）
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')

// RAG 在没检索到笔记时的开场白——创作结果里绝不能出现这句话
const RAG_PREAMBLE = '笔记中没有找到相关内容。'
const SOURCE = { article_id: 1, title: '别的笔记', snippet: '……', score: 0.8 }
const LLM_ANSWER = '这是直连大模型的回答。'

// 起一个临时假服务：把收到的请求记进 hits，交给 respond 回内容
const startFake = (respond) =>
  new Promise((resolve) => {
    const hits = []
    const server = http.createServer((req, res) => {
      let raw = ''
      req.on('data', (chunk) => {
        raw += chunk
      })
      req.on('end', () => {
        hits.push({ path: req.url, body: raw ? JSON.parse(raw) : null })
        respond(req.url, raw ? JSON.parse(raw) : null, res)
      })
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, hits, url: `http://127.0.0.1:${server.address().port}` })
    })
  })

const stop = (fake) =>
  new Promise((resolve) => {
    if (!fake.server.listening) {
      resolve()
      return
    }
    fake.server.closeAllConnections()
    fake.server.close(() => resolve())
  })

const sse = (payload) => `data: ${JSON.stringify(payload)}\n\n`

// 假 ai-service：接口和返回格式照 ai-service/main.py 来
const fakeAiService = (reqPath, _body, res) => {
  if (reqPath === '/rag/chat') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ code: 200, model: 'llm', answer: `${RAG_PREAMBLE}这是 RAG 的回答。`, sources: [SOURCE] }))
    return
  }
  if (reqPath === '/rag/chat/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.end(
      sse({ meta: { sources: [SOURCE] } }) +
        sse({ content: `${RAG_PREAMBLE}这是 RAG ` }) +
        sse({ content: '的流式回答。' }) +
        sse({ done: true, model: 'llm', sources: [SOURCE] }),
    )
    return
  }
  res.writeHead(404)
  res.end()
}

// 假对话大模型（OpenAI 兼容的 chat/completions）：密钥不对时像真实接口一样回 401（由用例切换）
let llmKeyValid = true
const fakeLLM = (reqPath, body, res) => {
  if (!llmKeyValid) {
    res.writeHead(401, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: { message: 'Invalid API key' } }))
    return
  }
  const chunks = [LLM_ANSWER.slice(0, 4), LLM_ANSWER.slice(4)]
  if (!body.stream) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { content: LLM_ANSWER } }] }))
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  res.end(chunks.map((content) => sse({ choices: [{ delta: { content } }] })).join('') + 'data: [DONE]\n\n')
}

// 最小的 res 替身：记下 json() 的内容或 write() 进来的数据块
const fakeRes = () => ({
  statusCode: 200,
  headersSent: false,
  writableEnded: false,
  headers: null,
  payload: null,
  chunks: [],
  writeHead(status, headers) {
    this.statusCode = status
    this.headers = headers
    this.headersSent = true
    return this
  },
  json(payload) {
    this.headersSent = true
    this.payload = payload
    this.writableEnded = true
    return this
  },
  write(chunk) {
    // 透传 ai-service 时写进来的是二进制分片，自己拼 SSE 时是字符串
    this.chunks.push(Buffer.from(chunk).toString('utf8'))
    return true
  },
  end() {
    this.writableEnded = true
    return this
  },
  on() {
    return this
  },
})

const call = async (handler, body) => {
  const res = fakeRes()
  await handler({ body }, res)
  return res
}

// 把 SSE 数据块拼起来，解出一条条事件
const parseEvents = (chunks) =>
  chunks
    .join('')
    .split('\n\n')
    .map((event) => event.split('\n').find((line) => line.startsWith('data:')))
    .filter(Boolean)
    .map((line) => JSON.parse(line.replace(/^data:\s*/, '')))

let ai
let ragService
let llm

test.before(async () => {
  ragService = await startFake(fakeAiService)
  llm = await startFake(fakeLLM)
  process.env.AI_SERVICE_URL = ragService.url
  process.env.LLM_BASE_URL = llm.url
  process.env.LLM_API_KEY = 'test-key'
  process.env.LLM_MODEL = 'test-model'
  ai = require('../controller/ai')
})

test.after(async () => {
  await stop(ragService)
  await stop(llm)
})

test('普通问答走 ai-service 的 RAG：回答带来源，不请求对话大模型', async () => {
  const res = await call(ai.chatWithAI, {
    message: '  平江路怎么逛？  ',
    context: [
      { role: 'user', content: '上一轮问题' },
      { role: 'assistant', content: '上一轮回答' },
      // 没有正文的项不传；没写 role 的项按用户发言处理
      { role: 'assistant' },
      { content: '没写 role 的历史项按用户发言处理' },
    ],
  })
  assert.deepEqual(res.payload, {
    code: 200,
    model: 'llm',
    response: `${RAG_PREAMBLE}这是 RAG 的回答。`,
    sources: [SOURCE],
  })
  assert.deepEqual(ragService.hits, [
    {
      path: '/rag/chat',
      body: {
        question: '平江路怎么逛？',
        history: [
          { role: 'user', content: '上一轮问题' },
          { role: 'assistant', content: '上一轮回答' },
          { role: 'user', content: '没写 role 的历史项按用户发言处理' },
        ],
      },
    },
  ])
  assert.equal(llm.hits.length, 0)
})

test('创作类请求（rag:false）不碰 RAG，由对话大模型直接生成', async () => {
  const ragHits = ragService.hits.length
  const res = await call(ai.chatWithAI, { message: '请生成 5 个标题', rag: false })
  assert.deepEqual(res.payload, { code: 200, model: 'test-model', response: LLM_ANSWER })
  // RAG 的开场白不能混进创作结果
  assert.equal(String(res.payload.response).includes(RAG_PREAMBLE), false)
  assert.equal(ragService.hits.length, ragHits)
  assert.equal(llm.hits.length, 1)
  assert.equal(llm.hits[0].path, '/chat/completions')
  const sent = llm.hits[0].body
  assert.equal(sent.model, 'test-model')
  assert.match(sent.messages[0].content, /图文内容创作助手/)
  assert.deepEqual(sent.messages.slice(1), [{ role: 'user', content: '请生成 5 个标题' }])
})

test('流式问答默认走 RAG：meta / content / done 事件原样透传', async () => {
  const ragHits = ragService.hits.length
  const res = await call(ai.chatWithAIStream, { message: '平江路怎么逛？' })
  assert.equal(res.statusCode, 200)
  assert.match(res.headers['Content-Type'], /text\/event-stream/)
  assert.deepEqual(parseEvents(res.chunks), [
    { meta: { sources: [SOURCE] } },
    { content: `${RAG_PREAMBLE}这是 RAG ` },
    { content: '的流式回答。' },
    { done: true, model: 'llm', sources: [SOURCE] },
  ])
  assert.deepEqual(ragService.hits.slice(ragHits), [
    { path: '/rag/chat/stream', body: { question: '平江路怎么逛？', history: [] } },
  ])
  assert.equal(llm.hits.length, 1)
})

test('流式创作（rag:false）直连大模型：事件只有 content 和 done', async () => {
  const ragHits = ragService.hits.length
  const llmHits = llm.hits.length
  const res = await call(ai.chatWithAIStream, { message: '请生成 5 个标题', rag: false })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(parseEvents(res.chunks), [
    { content: '这是直连' },
    { content: '大模型的回答。' },
    { done: true, model: 'test-model' },
  ])
  assert.equal(ragService.hits.length, ragHits)
  assert.equal(llm.hits.length, llmHits + 1)
  assert.equal(llm.hits[llm.hits.length - 1].body.stream, true)
})

test('ai-service 连不上时，普通问答降级为直连大模型', async () => {
  await stop(ragService)
  const res = await call(ai.chatWithAI, { message: '平江路怎么逛？' })
  assert.deepEqual(res.payload, { code: 200, model: 'test-model', response: LLM_ANSWER })
  const streamed = await call(ai.chatWithAIStream, { message: '平江路怎么逛？' })
  assert.deepEqual(parseEvents(streamed.chunks).at(-1), { done: true, model: 'test-model' })
})

test('消息为空：两个接口都直接返回 400', async () => {
  const plain = await call(ai.chatWithAI, { message: '   ' })
  assert.deepEqual(plain.payload, { code: 400, response: '请输入要发送给 AI 的内容。' })
  const streamed = await call(ai.chatWithAIStream, { message: '' })
  assert.equal(streamed.statusCode, 400)
  assert.deepEqual(parseEvents(streamed.chunks), [{ error: '请输入要发送给 AI 的内容。' }])
})

test('大模型接口报错时返回能直接展示的提示，不把异常甩给前端', async () => {
  llmKeyValid = false
  // 接口报错时 controller 会 console.error 记一条日志，这里不需要它刷屏
  const logError = console.error
  console.error = () => {}
  try {
    const plain = await call(ai.chatWithAI, { message: '写一段开头', rag: false })
    assert.deepEqual(plain.payload, { code: 500, response: 'AI 服务暂时不可用，请稍后再试。' })
    const streamed = await call(ai.chatWithAIStream, { message: '写一段开头', rag: false })
    assert.deepEqual(parseEvents(streamed.chunks), [{ error: 'AI 服务暂时不可用，请稍后再试。' }])
  } finally {
    console.error = logError
  }
})
