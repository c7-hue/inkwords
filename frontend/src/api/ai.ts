import axios from '@/utils/axios'
import { baseUrl } from '@/utils/env'
import { getAccessToken } from '@/utils/auth'

export type AIChatRole = 'user' | 'assistant'

export interface AIChatContext {
  role: AIChatRole
  content: string
}

export interface AIChatResponse {
  code: number
  response: string
}

interface AIStreamEvent {
  content?: string
  error?: string
}

export interface AIChatOptions {
  // 默认 true：ai-service 在线时先检索平台笔记再回答（全局助手用）。
  // 编辑器里的创作请求传 false：不检索，直接让对话大模型生成，避免检索问答的口径混进创作内容
  rag?: boolean
}

export const chatWithAI = (
  message: string,
  context: AIChatContext[] = [],
  options: AIChatOptions = {},
) => {
  return axios.post<AIChatResponse, AIChatResponse>('/ai/chat', {
    message,
    context,
    rag: options.rag ?? true,
  })
}
export const streamChatWithAI = async (
  message: string,
  context: AIChatContext[] = [],
  onDelta: (content: string) => void,
  signal?: AbortSignal,
  options: AIChatOptions = {},
) => {
  const token = getAccessToken()
  const response = await fetch(`${baseUrl}/ai/chat-stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, context, rag: options.rag ?? true }),
    signal,
  })

  if (!response.ok || !response.body) {
    throw new Error('AI stream request failed')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split('\n\n')
    buffer = events.pop() || ''

    for (const event of events) {
      const line = event
        .split('\n')
        .find((item) => item.startsWith('data:'))

      if (!line) continue

      const payload = line.replace(/^data:\s*/, '')
      const data = JSON.parse(payload) as AIStreamEvent

      if (data.error) {
        throw new Error(data.error)
      }
      if (data.content) {
        onDelta(data.content)
      }
    }
  }
}
