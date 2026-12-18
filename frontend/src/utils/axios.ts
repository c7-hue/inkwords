import axios from 'axios'
import { YkMessage } from '@yike-design/ui'
import { baseUrl } from './env'
import { clearStoredUser, getAccessToken } from './auth'

const service = axios.create({
  baseURL: baseUrl,
  timeout: 30000,
})

service.interceptors.request.use(
  (config) => {
    const token = getAccessToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
      if (config.method === 'post' && config.data && !(config.data instanceof FormData)) {
        config.data = { ...config.data, token: config.data.token || token }
      }
    }
    return config
  },
  (error) => {
    YkMessage.error(error.message)
    return Promise.reject(error)
  },
)

service.interceptors.response.use(
  (response) => {
    const data = response.data
    if (data?.code === 300) {
      clearStoredUser()
      YkMessage({ type: 'warning', message: '登录已过期，请重新登录' })
      if (window.location.pathname !== '/login') window.location.assign('/login')
    }
    return data
  },
  (error) => {
    if (error.response?.status === 401) {
      // 登录态失效：清掉本地登录态并回登录页；本来就停在登录页（未登录）则不弹提示
      clearStoredUser()
      if (window.location.pathname !== '/login') {
        YkMessage({ type: 'warning', message: '登录已过期，请重新登录' })
        window.location.assign('/login')
      }
      return Promise.reject(error)
    }
    // 后端回了业务提示（如 403「需要管理员权限」）就展示后端的，别只报一串状态码
    const message = error.response?.data?.message || error.message
    YkMessage({ type: 'warning', message })
    return Promise.reject(error)
  },
)

export default service
