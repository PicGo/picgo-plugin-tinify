import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { detectFormat, MIME_TYPES, type ImageFormat } from '../../src/format'

/** Builds bytes that `detectFormat` reads as `format`, followed by `payload`. */
export const fakeImage = (format: ImageFormat, payload: Buffer | string = 'x'.repeat(1000)): Buffer => {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload)
  switch (format) {
    case 'png':
      return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), body])
    case 'jpeg':
      return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), body])
    case 'webp':
      return Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), body])
    case 'avif':
      return Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from('ftypavif'), body])
    case 'heic':
      return Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from('ftypheic'), body])
    case 'jxl':
      return Buffer.concat([Buffer.from([0xff, 0x0a]), body])
    case 'gif':
      return Buffer.concat([Buffer.from('GIF89a'), body])
  }
}

const HEADER_LENGTH: Record<ImageFormat, number> = { png: 8, jpeg: 4, webp: 12, avif: 12, heic: 12, jxl: 2, gif: 6 }

/** Marker in an image payload that makes the mock return an output as large as the input. */
export const NOT_SMALLER = 'NOT_SMALLER'
/** Marker that makes the mock answer 415 although the magic bytes look like an image. */
export const UNREADABLE = 'UNREADABLE'

export const VALID_KEY = 'good-key'
export const LIMIT_KEY = 'limit-key'

interface StoredOutput {
  format: ImageFormat
  payload: Buffer
}

/**
 * A small stand-in for api.tinify.com. Compression halves the payload behind the format header;
 * HEIC comes back as JPEG, like the real service.
 */
export class MockTinify {
  readonly outputs = new Map<string, StoredOutput>()
  readonly requests: Array<{ method: string, path: string, body?: unknown }> = []
  compressionCount = 0
  private server?: http.Server
  private nextId = 1
  url = ''

  async listen (): Promise<{ url: string, close: () => Promise<void> }> {
    this.server = http.createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => { this.handle(req, res, Buffer.concat(chunks)) })
    })
    await new Promise<void>(resolve => { this.server!.listen(0, '127.0.0.1', resolve) })
    const { port } = this.server.address() as AddressInfo
    this.url = `http://127.0.0.1:${port}`
    return {
      url: this.url,
      close: async () => { await new Promise<void>(resolve => { this.server!.close(() => { resolve() }) }) }
    }
  }

  reset (): void {
    this.outputs.clear()
    this.requests.length = 0
    this.compressionCount = 0
  }

  private json (res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Compression-Count': String(this.compressionCount), ...headers })
    res.end(JSON.stringify(body))
  }

  private image (res: http.ServerResponse, out: StoredOutput): void {
    const body = fakeImage(out.format, out.payload)
    res.writeHead(200, { 'Content-Type': MIME_TYPES[out.format], 'Content-Length': String(body.length), 'Compression-Count': String(this.compressionCount) })
    res.end(body)
  }

  private handle (req: http.IncomingMessage, res: http.ServerResponse, body: Buffer): void {
    const path = req.url ?? ''
    const auth = Buffer.from((req.headers.authorization ?? '').replace(/^Basic /, ''), 'base64').toString()
    const isJson = (req.headers['content-type'] ?? '').includes('json')
    this.requests.push({ method: req.method ?? '', path, body: isJson ? JSON.parse(body.toString()) : undefined })
    if (auth === `api:${LIMIT_KEY}`) {
      this.json(res, 429, { error: 'TooManyRequests', message: 'Your monthly limit has been exceeded' })
      return
    }
    if (auth !== `api:${VALID_KEY}`) {
      this.json(res, 401, { error: 'Unauthorized', message: 'Credentials are invalid.' })
      return
    }

    if (req.method === 'POST' && path === '/shrink') {
      const format = detectFormat(body)
      if (!format || format === 'gif' || body.includes(UNREADABLE)) {
        this.json(res, 415, { error: 'Unsupported media type', message: 'File type is not supported.' })
        return
      }
      const payload = body.subarray(HEADER_LENGTH[format])
      const smaller = payload.includes(NOT_SMALLER) ? payload : payload.subarray(0, Math.ceil(payload.length / 2))
      const id = String(this.nextId++)
      this.outputs.set(id, { format: format === 'heic' ? 'jpeg' : format, payload: smaller })
      this.compressionCount++
      const location = `${this.url}/output/${id}`
      this.json(res, 201, { input: { size: body.length, type: MIME_TYPES[format] }, output: { size: smaller.length, url: location } }, { Location: location })
      return
    }

    const match = /^\/output\/(\w+)$/.exec(path)
    const out = match ? this.outputs.get(match[1]) : undefined
    if (!out) {
      this.json(res, 404, { error: 'Not found', message: 'Output not found.' })
      return
    }
    if (req.method === 'GET') {
      this.image(res, out)
      return
    }
    const commands = JSON.parse(body.toString()) as { convert?: { type: string }, transform?: { background?: string } }
    if (commands.convert) {
      const target = (Object.keys(MIME_TYPES) as ImageFormat[]).find(f => MIME_TYPES[f] === commands.convert?.type)
      if (!target) {
        this.json(res, 400, { error: 'BadRequest', message: 'Unknown convert type' })
        return
      }
      if (target === 'jpeg' && !commands.transform?.background) {
        this.json(res, 400, { error: 'BadRequest', message: 'JPEG needs a background' })
        return
      }
      this.compressionCount++
      this.image(res, { format: target, payload: out.payload.subarray(0, Math.ceil(out.payload.length * 0.8)) })
      return
    }
    this.image(res, out)
  }
}
