import type { IPicGo } from 'picgo'

export interface HttpRequest {
  method: 'GET' | 'POST'
  url: string
  headers?: Record<string, string>
  /** A Buffer is sent as is; anything else is sent as JSON. */
  body?: Buffer | Record<string, unknown>
  signal?: AbortSignal
  timeoutMs?: number
}

export interface HttpResponse {
  status: number
  /** Lower-cased header names. */
  headers: Record<string, string | undefined>
  body: Buffer
}

/** Resolves for every HTTP status, rejects only for network failures. */
export type HttpTransport = (req: HttpRequest) => Promise<HttpResponse>

export class NetworkError extends Error {
  constructor (message: string) {
    super(message)
    this.name = 'NetworkError'
  }
}

const normalizeHeaders = (headers: unknown): Record<string, string | undefined> => {
  const result: Record<string, string | undefined> = {}
  if (!headers || typeof headers !== 'object') {
    return result
  }
  const plain = typeof (headers as { toJSON?: unknown }).toJSON === 'function'
    ? (headers as { toJSON: () => Record<string, unknown> }).toJSON()
    : headers as Record<string, unknown>
  for (const [key, value] of Object.entries(plain)) {
    if (value === undefined || value === null) {
      continue
    }
    result[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : typeof value === 'string' ? value : JSON.stringify(value)
  }
  return result
}

interface PicGoFullResponse {
  status?: number
  statusCode?: number
  headers?: unknown
  data?: unknown
}

type LooseRequest = (options: Record<string, unknown>) => Promise<PicGoFullResponse>

/** Sends requests through `ctx.request`, so PicGo's `picBed.proxy` setting applies. */
export const createPicGoTransport = (ctx: IPicGo): HttpTransport => {
  const request = ctx.request as unknown as LooseRequest
  return async (req: HttpRequest): Promise<HttpResponse> => {
    const headers = { ...(req.headers ?? {}) }
    let data: unknown
    if (Buffer.isBuffer(req.body)) {
      data = req.body
      headers['Content-Type'] ??= 'application/octet-stream'
    } else if (req.body !== undefined) {
      data = JSON.stringify(req.body)
      headers['Content-Type'] = 'application/json'
    }
    let res: PicGoFullResponse
    try {
      res = await request({
        method: req.method,
        url: req.url,
        headers,
        data,
        responseType: 'arraybuffer',
        signal: req.signal,
        timeout: req.timeoutMs ?? 120000,
        validateStatus: () => true,
        resolveWithFullResponse: true
      })
    } catch (e) {
      const message = (e as { message?: string })?.message ?? String(e)
      throw new NetworkError(message || 'Network error')
    }
    const raw = res.data
    const body = Buffer.isBuffer(raw)
      ? raw
      : raw instanceof ArrayBuffer
        ? Buffer.from(raw)
        : Buffer.from(typeof raw === 'string' ? raw : JSON.stringify(raw ?? ''))
    return {
      status: res.status ?? res.statusCode ?? 0,
      headers: normalizeHeaders(res.headers),
      body
    }
  }
}
