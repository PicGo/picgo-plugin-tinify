import { detectFormat, formatFromMime, MIME_TYPES, type ImageFormat } from '../format'
import { NetworkError, type HttpResponse, type HttpTransport } from '../http'
import type { Translate } from '../i18n'
import { EngineError, type CompressionEngine, type CompressOptions, type CompressResult } from './types'

export const TINYPNG_API_URL = 'https://api.tinify.com'
export const TINYPNG_INPUT_FORMATS: readonly ImageFormat[] = ['png', 'jpeg', 'webp', 'avif', 'jxl', 'heic']

export interface TinyPngOptions {
  apiKey: string
  transport: HttpTransport
  $T: Translate
  /** Test hook: a mock server instead of api.tinify.com. */
  baseUrl?: string
}

const parseError = (res: HttpResponse): { error: string, message: string } => {
  try {
    const json = JSON.parse(res.body.toString('utf8')) as { error?: string, message?: string }
    return { error: json.error ?? '', message: json.message ?? '' }
  } catch {
    return { error: '', message: res.body.toString('utf8').slice(0, 200) }
  }
}

/**
 * TinyPNG (Tinify) HTTP API: upload to `/shrink`, then download the output, or POST options
 * (convert, preserve) to the output URL to get the processed image in one request.
 * https://tinypng.com/developers/reference
 */
export class TinyPngEngine implements CompressionEngine {
  readonly id = 'tinypng'
  readonly name = 'TinyPNG'
  readonly inputFormats = TINYPNG_INPUT_FORMATS
  compressionCount?: number

  private readonly auth: string
  private readonly baseUrl: string

  constructor (private readonly options: TinyPngOptions) {
    this.auth = `Basic ${Buffer.from(`api:${options.apiKey}`).toString('base64')}`
    this.baseUrl = (options.baseUrl ?? TINYPNG_API_URL).replace(/\/+$/, '')
  }

  usage (): string | undefined {
    return this.compressionCount === undefined ? undefined : this.options.$T('TINIFY_COMPRESSION_COUNT', { count: String(this.compressionCount) })
  }

  async compress (input: Buffer, options: CompressOptions): Promise<CompressResult> {
    const shrink = await this.send({ method: 'POST', url: `${this.baseUrl}/shrink`, body: input, signal: options.signal })
    if (shrink.status !== 201) {
      throw this.toError(shrink)
    }
    const location = shrink.headers.location ?? this.outputUrl(shrink)
    if (!location) {
      throw new EngineError(this.options.$T('TINIFY_ERROR_REQUEST', { status: String(shrink.status), message: 'no output URL' }))
    }

    const commands: Record<string, unknown> = {}
    if (options.convert) {
      commands.convert = { type: MIME_TYPES[options.convert] }
      if (options.convert === 'jpeg') {
        // Without a background TinyPNG refuses to turn a transparent image into JPEG.
        commands.transform = { background: options.background ?? 'white' }
      }
    }
    if (options.preserve && options.preserve.length > 0) {
      commands.preserve = options.preserve
    }
    const hasCommands = Object.keys(commands).length > 0
    const output = await this.send(hasCommands
      ? { method: 'POST', url: location, body: commands, signal: options.signal }
      : { method: 'GET', url: location, signal: options.signal })
    if (output.status !== 200) {
      throw this.toError(output)
    }
    const format = formatFromMime(output.headers['content-type']) ?? detectFormat(output.body)
    if (!format) {
      throw new EngineError(this.options.$T('TINIFY_ERROR_REQUEST', { status: String(output.status), message: `unexpected content type ${output.headers['content-type'] ?? ''}` }))
    }
    return { buffer: output.body, format }
  }

  private outputUrl (res: HttpResponse): string | undefined {
    try {
      return (JSON.parse(res.body.toString('utf8')) as { output?: { url?: string } }).output?.url
    } catch {
      return undefined
    }
  }

  private async send (req: Parameters<HttpTransport>[0]): Promise<HttpResponse> {
    let res: HttpResponse
    try {
      res = await this.options.transport({ ...req, headers: { ...req.headers, Authorization: this.auth } })
    } catch (e) {
      if (e instanceof NetworkError) {
        throw new EngineError(this.options.$T('TINIFY_ERROR_NETWORK', { message: e.message }))
      }
      throw e
    }
    const count = Number(res.headers['compression-count'])
    if (Number.isFinite(count) && res.headers['compression-count'] !== undefined) {
      this.compressionCount = count
    }
    return res
  }

  private toError (res: HttpResponse): EngineError {
    const { $T } = this.options
    const { message } = parseError(res)
    const status = String(res.status)
    if (res.status === 401) {
      return new EngineError($T('TINIFY_ERROR_UNAUTHORIZED'), { fatal: true })
    }
    if (res.status === 429) {
      return new EngineError($T('TINIFY_ERROR_LIMIT', { message }), { fatal: true })
    }
    if (res.status === 415) {
      return new EngineError($T('TINIFY_ERROR_UNSUPPORTED'), { unsupported: true })
    }
    if (res.status >= 500) {
      return new EngineError($T('TINIFY_ERROR_SERVER', { status }))
    }
    return new EngineError($T('TINIFY_ERROR_REQUEST', { status, message }))
  }
}
