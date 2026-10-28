import axios, { AxiosError } from "axios"

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost/api/v1"

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
})

let csrfToken: string | null = null

export async function ensureCsrfToken(): Promise<string | null> {
  if (csrfToken) return csrfToken
  const { data } = await api.get<{ csrf_token: string }>("/auth/csrf-token")
  csrfToken = data.csrf_token
  return csrfToken
}

/** Login (and logout) rotate the server-side session, invalidating any
 * previously cached token. Call this with the fresh token from the login
 * response, or with null after logout to force a refetch next time. */
export function setCsrfToken(token: string | null) {
  csrfToken = token
}

api.interceptors.request.use(async (config) => {
  const method = (config.method ?? "get").toLowerCase()
  if (["post", "put", "patch", "delete"].includes(method)) {
    const token = csrfToken ?? (await ensureCsrfToken())
    if (token) {
      config.headers = config.headers ?? {}
      config.headers["X-CSRF-Token"] = token
    }
  }
  return config
})

export interface ApiErrorShape {
  error: string
}

export function getApiErrorMessage(error: unknown, fallback = "Something went wrong"): string {
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError<ApiErrorShape>
    return err.response?.data?.error ?? err.message ?? fallback
  }
  return fallback
}
