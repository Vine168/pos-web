import axios, { AxiosError, type AxiosInstance } from 'axios'
import type { ApiErrorBody } from './types'

/** Base URL of the Laravel API. Dev uses the Vite proxy (/api → pos-backend). */
export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api/v1'

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly errors: Record<string, string[]> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** The request never reached the server (or no answer came back). */
  get isNetwork(): boolean {
    return this.status === 0
  }

  /** Retrying later can succeed (network, timeouts, 5xx, rate limits). */
  get isTransient(): boolean {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500
  }

  firstError(): string {
    const first = Object.values(this.errors)[0]?.[0]
    return first ?? this.message
  }
}

interface Credentials {
  deviceToken: () => string | null
  staffToken: () => string | null
  locale: () => string
  onDeviceRevoked?: () => void
  onStaffSessionEnded?: () => void
}

let credentials: Credentials = {
  deviceToken: () => null,
  staffToken: () => null,
  locale: () => 'km',
}

export function configureApi(c: Credentials): void {
  credentials = c
}

export const http: AxiosInstance = axios.create({
  baseURL: API_BASE,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
})

http.interceptors.request.use((config) => {
  const device = credentials.deviceToken()
  const staff = credentials.staffToken()
  if (device) config.headers.set('Authorization', `Bearer ${device}`)
  if (staff) config.headers.set('X-Staff-Token', staff)
  config.headers.set('Accept-Language', credentials.locale())
  return config
})

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof AxiosError) {
    const status = error.response?.status ?? 0
    const body = error.response?.data as Partial<ApiErrorBody> | undefined
    return new ApiError(
      body?.message ?? error.message,
      body?.code ?? (status === 0 ? 'NETWORK_ERROR' : 'HTTP_ERROR'),
      status,
      body?.errors ?? {},
    )
  }
  return new ApiError(error instanceof Error ? error.message : String(error), 'CLIENT_ERROR', 0)
}

http.interceptors.response.use(undefined, (error: unknown) => {
  const apiError = toApiError(error)
  if (apiError.code === 'DEVICE_REVOKED' || (apiError.status === 401 && apiError.code === 'UNAUTHENTICATED')) {
    credentials.onDeviceRevoked?.()
  } else if (apiError.code === 'STAFF_SESSION_REQUIRED') {
    credentials.onStaffSessionEnded?.()
  }
  return Promise.reject(apiError)
})
