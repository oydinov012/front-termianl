import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

// Backend manzili faqat .env faylidagi VITE_API_URL dan olinadi.
// Lokal: VITE_API_URL=http://localhost:8000
// Production: VITE_API_URL=http://<SERVER_IP>:8000 (yoki https://domen)
const envApiUrl = import.meta.env.VITE_API_URL as string | undefined;
if (!envApiUrl) {
  console.error("VITE_API_URL .env faylida ko'rsatilmagan! So'rovlar joriy sayt manziliga ketadi.");
}
export const API_BASE_URL = (envApiUrl || '').replace(/\/+$/, '');

const ACCESS_KEY = 'access_token';
const REFRESH_KEY = 'refresh_token';

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY);
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY);
  },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  // Server javob bermasa so'rov cheksiz osilib qolmasligi uchun
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = tokens.access;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Bir vaqtda kelgan bir nechta 401 uchun bitta refresh so'rovi
let refreshing: Promise<string> | null = null;

export function refreshAccessToken(): Promise<string> {
  if (!refreshing) {
    refreshing = (async () => {
      const refresh = tokens.refresh;
      if (!refresh) throw new Error('refresh token yo\'q');
      const res = await axios.post(`${API_BASE_URL}/api/auth/token/refresh/`, { refresh });
      tokens.set(res.data.access, res.data.refresh);
      return res.data.access as string;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

function forceLogout() {
  tokens.clear();
  if (window.location.pathname !== '/auth') window.location.href = '/auth';
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const isAuthCall = original?.url?.includes('/api/auth/');

    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      try {
        const access = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${access}`;
        return api(original);
      } catch (refreshError) {
        forceLogout();
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

/** Backend xatosidan o'qiladigan matn chiqaradi ({detail}, {field: [..]} va h.k.) */
export function errorText(err: unknown, fallback = 'Xatolik yuz berdi.'): string {
  const data = (err as AxiosError<any>)?.response?.data;
  if (!data) return fallback;
  if (typeof data === 'string') return data.length < 300 ? data : fallback;
  if (data.detail) return data.message ? `${data.detail}\n${data.message}` : String(data.detail);
  if (typeof data === 'object') {
    return Object.entries(data)
      .map(([key, value]) => {
        const text = Array.isArray(value) ? value.join(', ') : String(value);
        return key === 'non_field_errors' ? text : `${key}: ${text}`;
      })
      .join('\n');
  }
  return fallback;
}

export default api;
