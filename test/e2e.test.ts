/**
 * End to end: the built plugin (dist/index.js, loaded with require like PicGo does) runs inside a real
 * PicGo-Core instance against a local mock TinyPNG server. Uploads go through PicGo's real lifecycle
 * with a fake uploader, and HTTP goes through ctx.request.
 * Run `pnpm build` first (`pnpm test` does).
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { PicGo, type IPicGo } from 'picgo'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { detectFormat } from '../src/format'
import { fakeImage, LIMIT_KEY, MockTinify, NOT_SMALLER, UNREADABLE, VALID_KEY } from './helpers/mockTinify'

const require = createRequire(__filename)
const DIST = path.resolve(__dirname, '../dist/index.js')
const PLUGIN = 'picgo-plugin-tinify'

interface Uploaded {
  fileName: string
  extname?: string
  contentType?: string
  bytes: Buffer
}

let mock: MockTinify
let server: { url: string, close: () => Promise<void> }
let baseDir: string
let configPath: string
let workDir: string
let uploads: Uploaded[] = []
const savedEnv = { ...process.env }

const createPicGo = (pluginConfig: Record<string, unknown>): PicGo => {
  const picgo = new PicGo(configPath)
  picgo.helper.uploader.register('fake', {
    handle: async (ctx: IPicGo) => {
      for (const item of ctx.output) {
        uploads.push({ fileName: item.fileName ?? '', extname: item.extname, contentType: item.contentType, bytes: item.buffer ?? Buffer.from(item.base64Image ?? '', 'base64') })
        item.imgUrl = `https://img.example.com/${item.fileName}`
      }
      return ctx
    }
  })
  picgo.setConfig({ [PLUGIN]: pluginConfig })
  if (!fs.existsSync(DIST)) {
    throw new Error('dist/index.js is missing, run `pnpm build` first')
  }
  picgo.use(require(DIST), PLUGIN)
  return picgo
}

const writeImage = (name: string, bytes: Buffer): string => {
  const file = path.join(workDir, name)
  fs.writeFileSync(file, bytes)
  return file
}

const upload = async (pluginConfig: Record<string, unknown>, files: string[]): Promise<{ notifications: Array<{ title: string, body: string }> }> => {
  const picgo = createPicGo(pluginConfig)
  const notifications: Array<{ title: string, body: string }> = []
  picgo.on('notification', (n: { title: string, body: string }) => notifications.push(n))
  await picgo.upload(files)
  return { notifications }
}

const cli = async (pluginConfig: Record<string, unknown>, ...args: string[]): Promise<number> => {
  const picgo = createPicGo(pluginConfig)
  picgo.registerCommands()
  process.exitCode = undefined
  await (picgo.cmd.program as any).parseAsync(args, { from: 'user' })
  const exitCode = process.exitCode ?? 0
  process.exitCode = undefined
  return exitCode
}

const shrinkCount = (): number => mock.requests.filter(r => r.path === '/shrink').length

beforeAll(async () => {
  mock = new MockTinify()
  server = await mock.listen()
  baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tinify-e2e-'))
  configPath = path.join(baseDir, 'config.json')
  fs.writeFileSync(configPath, JSON.stringify({
    picBed: { uploader: 'fake', current: 'fake' },
    settings: {},
    picgoPlugins: {}
  }))
  process.env.TINIFY_API_URL = server.url
  delete process.env.TINYPNG_API_KEY
})

beforeEach(() => {
  mock.reset()
  uploads = []
  workDir = fs.mkdtempSync(path.join(baseDir, 'work-'))
})

afterAll(async () => {
  process.env = savedEnv
  await server.close()
  // PicGo's logger writes on a timer; let it finish before the folder goes away.
  await new Promise(resolve => { setTimeout(resolve, 100) })
  fs.rmSync(baseDir, { recursive: true, force: true })
})

describe('before upload', () => {
  it('compresses images and keeps the name', async () => {
    const original = fakeImage('png')
    await upload({ tinypngApiKey: VALID_KEY }, [writeImage('a.png', original)])
    expect(uploads).toHaveLength(1)
    expect(uploads[0].fileName).toBe('a.png')
    expect(detectFormat(uploads[0].bytes)).toBe('png')
    expect(uploads[0].bytes.length).toBeLessThan(original.length)
    expect(mock.requests.map(r => `${r.method} ${r.path.replace(/\d+$/, ':id')}`)).toEqual(['POST /shrink', 'GET /output/:id'])
  })

  it('converts to the configured format and renames the file', async () => {
    await upload({ tinypngApiKey: VALID_KEY, convert: 'webp', preserve: ['copyright', 'creation'] }, [writeImage('photo.jpg', fakeImage('jpeg'))])
    expect(uploads[0].fileName).toBe('photo.webp')
    expect(uploads[0].extname).toBe('.webp')
    expect(uploads[0].contentType).toBe('image/webp')
    expect(detectFormat(uploads[0].bytes)).toBe('webp')
    expect(mock.requests[1].body).toEqual({ convert: { type: 'image/webp' }, preserve: ['copyright', 'creation'] })
  })

  it('sends the background when converting to JPEG', async () => {
    await upload({ tinypngApiKey: VALID_KEY, convert: 'jpeg', background: '#112233' }, [writeImage('logo.png', fakeImage('png'))])
    expect(uploads[0].fileName).toBe('logo.jpg')
    expect(mock.requests[1].body).toEqual({ convert: { type: 'image/jpeg' }, transform: { background: '#112233' } })
  })

  it('skips small, unsupported and already optimized images', async () => {
    const small = fakeImage('png', 'tiny')
    const gif = fakeImage('gif')
    const optimized = fakeImage('png', `${NOT_SMALLER}${'y'.repeat(2000)}`)
    await upload({ tinypngApiKey: VALID_KEY, minSize: '0.5' }, [writeImage('small.png', small), writeImage('anim.gif', gif), writeImage('opt.png', optimized)])
    const byName = Object.fromEntries(uploads.map(u => [u.fileName, u.bytes]))
    expect(byName['small.png'].equals(small)).toBe(true)
    expect(byName['anim.gif'].equals(gif)).toBe(true)
    expect(byName['opt.png'].equals(optimized)).toBe(true)
    // Only the optimized PNG reached the API.
    expect(shrinkCount()).toBe(1)
  })

  it('passes other files through without a key and without errors', async () => {
    const pdf = Buffer.from('%PDF-1.7 not an image')
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')
    const gif = fakeImage('gif')
    const { notifications } = await upload({}, [writeImage('doc.pdf', pdf), writeImage('icon.svg', svg), writeImage('anim.gif', gif)])
    expect(uploads.map(u => u.fileName).sort()).toEqual(['anim.gif', 'doc.pdf', 'icon.svg'])
    const byName = Object.fromEntries(uploads.map(u => [u.fileName, u.bytes]))
    expect(byName['doc.pdf'].equals(pdf)).toBe(true)
    expect(byName['icon.svg'].equals(svg)).toBe(true)
    expect(byName['anim.gif'].equals(gif)).toBe(true)
    expect(notifications).toHaveLength(0)
    expect(mock.requests).toHaveLength(0)
  })

  it('skips images TinyPNG cannot read without reporting a failure', async () => {
    const unreadable = fakeImage('png', `${UNREADABLE}${'z'.repeat(1000)}`)
    const { notifications } = await upload({ tinypngApiKey: VALID_KEY }, [writeImage('odd.png', unreadable), writeImage('ok.png', fakeImage('png'))])
    const byName = Object.fromEntries(uploads.map(u => [u.fileName, u.bytes]))
    expect(byName['odd.png'].equals(unreadable)).toBe(true)
    expect(byName['ok.png'].length).toBeLessThan(unreadable.length)
    expect(notifications).toHaveLength(0)
  })

  it('counts only the images in the failure notification', async () => {
    const { notifications } = await upload({}, [writeImage('doc.pdf', Buffer.from('%PDF-1.7')), writeImage('a.png', fakeImage('png'))])
    expect(uploads).toHaveLength(2)
    expect(notifications).toHaveLength(1)
    expect(notifications[0].body).toContain('1 images')
  })

  it('uploads the originals and notifies when the key is wrong', async () => {
    const original = fakeImage('png')
    const { notifications } = await upload({ tinypngApiKey: 'wrong' }, [writeImage('a.png', original)])
    expect(uploads[0].bytes.equals(original)).toBe(true)
    expect(notifications).toHaveLength(1)
    expect(notifications[0].body).toContain('TinyPNG rejected the API key')
  })

  it('uploads the originals when no key is set', async () => {
    const original = fakeImage('png')
    const { notifications } = await upload({}, [writeImage('a.png', original)])
    expect(uploads[0].bytes.equals(original)).toBe(true)
    expect(notifications[0].body).toContain('TINYPNG_API_KEY')
    expect(mock.requests).toHaveLength(0)
  })

  it('stops calling the API once the quota is used up', async () => {
    const files = Array.from({ length: 6 }, (_, i) => writeImage(`${i}.png`, fakeImage('png')))
    const { notifications } = await upload({ tinypngApiKey: LIMIT_KEY }, files)
    expect(uploads).toHaveLength(6)
    // At most one round of in-flight requests before the stop.
    expect(shrinkCount()).toBeLessThanOrEqual(3)
    expect(notifications[0].body).toContain('6 images')
  })
})

describe('picgo tinify', () => {
  it('overwrites files whose format does not change', async () => {
    const original = fakeImage('png')
    const file = writeImage('a.png', original)
    expect(await cli({ tinypngApiKey: VALID_KEY }, 'tinify', file)).toBe(0)
    expect(fs.readFileSync(file).length).toBeLessThan(original.length)
  })

  it('writes converted files next to the original and keeps it', async () => {
    const original = fakeImage('png')
    const file = writeImage('a.png', original)
    expect(await cli({ tinypngApiKey: VALID_KEY }, 'tinify', '--convert', 'avif', file)).toBe(0)
    expect(fs.readFileSync(file).equals(original)).toBe(true)
    expect(detectFormat(fs.readFileSync(path.join(workDir, 'a.avif')))).toBe('avif')
  })

  it('writes into --out-dir and leaves the inputs alone', async () => {
    const original = fakeImage('jpeg')
    const file = writeImage('b.jpeg', original)
    const out = path.join(workDir, 'out')
    expect(await cli({ tinypngApiKey: VALID_KEY, convert: 'webp' }, 'tinify', '-o', out, '--convert', 'none', file)).toBe(0)
    expect(fs.readFileSync(file).equals(original)).toBe(true)
    expect(fs.readFileSync(path.join(out, 'b.jpeg')).length).toBeLessThan(original.length)
  })

  it('skips files that are not compressible images', async () => {
    const pdf = writeImage('doc.pdf', Buffer.from('%PDF-1.7'))
    const odd = writeImage('odd.png', fakeImage('png', UNREADABLE))
    expect(await cli({ tinypngApiKey: VALID_KEY }, 'tinify', pdf, odd)).toBe(0)
    expect(fs.readFileSync(pdf).toString()).toBe('%PDF-1.7')
  })

  it('fails for missing files and a bad key', async () => {
    expect(await cli({ tinypngApiKey: VALID_KEY }, 'tinify', path.join(workDir, 'missing.png'))).toBe(1)
    const file = writeImage('a.png', fakeImage('png'))
    expect(await cli({ tinypngApiKey: 'wrong' }, 'tinify', file)).toBe(1)
    expect(await cli({}, 'tinify', file)).toBe(1)
  })
})
