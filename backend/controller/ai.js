const https = require('https')
const http = require('http')

// ===== 大模型接入层（OpenAI 兼容 chat/completions 协议，厂商可插拔）=====
// 换厂商只需改 .env：LLM_BASE_URL / LLM_API_KEY / LLM_MODEL
// 默认 DeepSeek；LLM_* 未配置时回落旧的 DEEPSEEK_* 变量名
const DEFAULT_LLM_BASE = 'https://api.deepseek.com'
const DEFAULT_LLM_MODEL = 'deepseek-v4-pro'

const llmConfig = () => {
  const base = (process.env.LLM_BASE_URL || DEFAULT_LLM_BASE).replace(/\/+$/, '')
  const url = new URL(base)
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : (url.protocol === 'http:' ? 80 : 443),
    // 地址不带路径时 url.pathname 是 "/",直接拼会变成 //chat/completions
    path: (url.pathname || '').replace(/\/+$/, '') + '/chat/completions',
    transport: url.protocol === 'http:' ? http : https,
    apiKey: process.env.LLM_API_KEY || process.env.DEEPSEEK_API_KEY || '',
    model: process.env.LLM_MODEL || process.env.DEEPSEEK_MODEL || DEFAULT_LLM_MODEL,
  }
}

// Python AI 服务(FastAPI):提供 RAG 检索增强问答;不可用时降级为直连 DeepSeek
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:3002'

// 调用 AI 服务;失败(未启动/超时/报错)返回 null,由调用方走降级逻辑
const callAiService = async (path, body, timeoutMs = 3000, signal) => {
  try {
    const response = await fetch(`${AI_SERVICE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal || AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return null
    return response
  } catch {
    return null
  }
}

const normalizeMessage = (message) => {
  return typeof message === 'string' ? message.trim() : String(message || '').trim()
}

const normalizeContext = (context) => {
  if (!Array.isArray(context)) return []

  return context
    .filter((item) => item && typeof item.content === 'string')
    .slice(-8)
    .map((item) => ({
      role: item.role === 'assistant' ? 'assistant' : 'user',
      content: item.content.slice(0, 2000),
    }))
}

// 请求体带 rag:false 的不走 AI 服务:编辑器里的创作请求(标题/大纲/正文/润色等)不是在问平台笔记,
// RAG 的系统提示词却要求先交代"笔记里有没有找到相关内容",还会把检索到的笔记片段带进回答,会污染创作输出
const wantsRag = (body) => body?.rag !== false

const extractAIResponse = (result) => {
  const content = result?.choices?.[0]?.message?.content
  return typeof content === 'string' ? content.trim() : ''
}

const requestLLM = (payload) => {
  const cfg = llmConfig()

  if (!cfg.apiKey) {
    return Promise.reject(new Error('Missing LLM_API_KEY'))
  }

  const postData = JSON.stringify(payload)

  const options = {
    hostname: cfg.host,
    port: cfg.port,
    path: cfg.path,
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData),
    },
  }

  return new Promise((resolve, reject) => {
    const request = cfg.transport.request(options, (response) => {
      let data = ''

      response.on('data', (chunk) => {
        data += chunk
      })

      response.on('end', () => {
        try {
          const result = JSON.parse(data)

          if (response.statusCode >= 400 || result.error) {
            const message = result.error?.message || `LLM request failed: ${response.statusCode}`
            reject(new Error(message))
            return
          }

          resolve(result)
        } catch (error) {
          reject(error)
        }
      })
    })

    request.on('error', reject)
    request.write(postData)
    request.end()
  })
}
const requestLLMStream = (payload, onDelta) => {
  const cfg = llmConfig()

  if (!cfg.apiKey) {
    return Promise.reject(new Error('Missing LLM_API_KEY'))
  }

  const postData = JSON.stringify({ ...payload, stream: true })
  const options = {
    hostname: cfg.host,
    port: cfg.port,
    path: cfg.path,
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData),
    },
  }

  return new Promise((resolve, reject) => {
    const request = cfg.transport.request(options, (response) => {
      let buffer = ''

      // 接口报错(密钥失效 401 / 余额不足 402 / 限流 429)时回的是普通 JSON 而不是 SSE,
      // 不拦的话会被当成"模型什么都没说"静默结束;这里照非流式的规矩转成异常
      if (response.statusCode >= 400) {
        let data = ''
        response.on('data', (chunk) => {
          data += chunk
        })
        response.on('end', () => {
          let message = `LLM stream failed: ${response.statusCode}`
          try {
            message = JSON.parse(data).error?.message || message
          } catch {
            // 响应不是 JSON 就用状态码
          }
          reject(new Error(message))
        })
        return
      }

      response.on('data', (chunk) => {
        buffer += chunk.toString('utf8')
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const text = line.trim()
          if (!text.startsWith('data:')) continue

          const data = text.replace(/^data:\s*/, '')
          if (data === '[DONE]') {
            resolve()
            return
          }

          try {
            const json = JSON.parse(data)
            if (json.error) {
              reject(new Error(json.error.message || 'LLM stream failed'))
              return
            }
            const content = json.choices?.[0]?.delta?.content || ''
            if (content) onDelta(content)
          } catch (error) {
            reject(error)
            return
          }
        }
      })

      response.on('end', resolve)
    })

    request.on('error', reject)
    request.write(postData)
    request.end()
  })
}

exports.chatWithAI = async (req, res) => {
  try {
    const cleanMessage = normalizeMessage(req.body.message)

    if (!cleanMessage) {
      res.json({
        code: 400,
        response: '请输入要发送给 AI 的内容。',
      })
      return
    }

    // 优先走 AI 服务的 RAG 问答(检索平台笔记作为上下文,回答附来源);创作类请求跳过
    const upstream = wantsRag(req.body)
      ? await callAiService(
          '/rag/chat',
          { question: cleanMessage, history: normalizeContext(req.body.context) },
          60000,
        )
      : null
    if (upstream) {
      const result = await upstream.json()
      res.json({
        code: 200,
        model: result.model || 'deepseek',
        response: result.answer || '抱歉，AI 暂时没有生成有效内容，请稍后再试。',
        sources: result.sources || [],
      })
      return
    }

    // 降级:直连 DeepSeek(无 RAG)
    const messages = [
      {
        role: 'system',
        content:
          '你是一个中文图文内容创作助手。回答要面向内容创作者，结构清晰，避免空泛套话。涉及文案、选题或排版时优先给可执行建议。',
      },
      ...normalizeContext(req.body.context),
      {
        role: 'user',
        content: cleanMessage,
      },
    ]

    const payload = {
      model: llmConfig().model,
      messages,
      stream: false,
      temperature: 0.7,
    }

    const result = await requestLLM(payload)
    const aiResponse = extractAIResponse(result) || '抱歉，AI 暂时没有生成有效内容，请稍后再试。'

    res.json({
      code: 200,
      model: payload.model,
      response: aiResponse,
    })
  } catch (error) {
    console.error('AI service failed:', error.message)
    res.json({
      code: 500,
      response:
        error.message === 'Missing LLM_API_KEY'
          ? '后端还没有配置 LLM_API_KEY（或 DEEPSEEK_API_KEY），请先设置环境变量。'
          : 'AI 服务暂时不可用，请稍后再试。',
    })
  }
}
exports.chatWithAIStream = async (req, res) => {
  try {
    const cleanMessage = normalizeMessage(req.body.message)

    if (!cleanMessage) {
      res.writeHead(400, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })
      res.write(`data: ${JSON.stringify({ error: '请输入要发送给 AI 的内容。' })}\n\n`)
      res.end()
      return
    }

    // 优先走 AI 服务的 RAG 流式问答,事件格式与下方降级路径保持一致;创作类请求跳过
    const controller = new AbortController()
    // 客户端提前断开才中止上游;Express 5 里 req 的 close 在请求体读完就触发,不能用它判断断连
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })
    let upstream = null
    if (wantsRag(req.body)) {
      // 连接超时和流式读取要分开控制:5 秒连不上就走降级,连上后允许长回答
      const connectTimer = setTimeout(() => controller.abort(), 5000)
      upstream = await callAiService(
        '/rag/chat/stream',
        { question: cleanMessage, history: normalizeContext(req.body.context) },
        undefined,
        controller.signal,
      ).finally(() => clearTimeout(connectTimer))
    }
    if (upstream && upstream.body) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      for await (const chunk of upstream.body) {
        if (controller.signal.aborted) break
        res.write(chunk)
      }
      res.end()
      return
    }

    // 降级:直连 DeepSeek(无 RAG)
    const messages = [
      {
        role: 'system',
        content:
          '你是一个中文图文内容创作助手。回答要面向内容创作者，结构清晰，避免空泛套话。涉及文案、选题或排版时优先给可执行建议。',
      },
      ...normalizeContext(req.body.context),
      {
        role: 'user',
        content: cleanMessage,
      },
    ]

    const payload = {
      model: llmConfig().model,
      messages,
      temperature: 0.7,
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })

    await requestLLMStream(payload, (content) => {
      res.write(`data: ${JSON.stringify({ content })}\n\n`)
    })

    res.write(`data: ${JSON.stringify({ done: true, model: payload.model })}\n\n`)
    res.end()
  } catch (error) {
    console.error('AI stream failed:', error.message)
    if (!res.headersSent) {
      res.writeHead(500, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })
    }
    res.write(
      `data: ${JSON.stringify({
        error:
          error.message === 'Missing LLM_API_KEY'
            ? '后端还没有配置 LLM_API_KEY（或 DEEPSEEK_API_KEY），请先设置环境变量。'
            : 'AI 服务暂时不可用，请稍后再试。',
      })}\n\n`,
    )
    res.end()
  }
}
