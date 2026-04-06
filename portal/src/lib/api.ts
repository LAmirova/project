import axios from 'axios'
import { useAuthStore } from './auth'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8010/api',
  timeout: 20000
})

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers = config.headers || {}
    config.headers['Authorization'] = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (r) => r,
  async (e) => {
    if (e?.response?.status === 401) {
      // try to logout token server-side if endpoint exists
      try {
        const token = useAuthStore.getState().token
        if (token) await api.post('/logout')
      } catch {}
      useAuthStore.getState().logout()
    }
    return Promise.reject(e)
  }
)

export default api
