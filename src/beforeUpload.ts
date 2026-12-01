import type { IImgInfo, IPicGo, IPlugin } from 'picgo'
import { compressImage, mapLimit } from './compress'
import { configuredEngine, getSettings, getUserConfig } from './config'
import { createEngine, ENGINE_INPUT_FORMATS, EngineError } from './engines'
import { currentExtname, detectFormat, extnameFor, formatBytes, formatRatio, MIME_TYPES, replaceExtname } from './format'
import { T } from './i18n'
import { createSpinner, spinnerLogger } from './spinner'

const CONCURRENCY = 3

const readBuffer = (item: IImgInfo): Buffer | undefined => {
  if (item.buffer) {
    return item.buffer
  }
  if (item.base64Image) {
    return Buffer.from(item.base64Image, 'base64')
  }
  return undefined
}

/** Puts the compressed bytes into the upload item and renames it when the format changed. */
const applyResult = (item: IImgInfo, buffer: Buffer, format: Parameters<typeof extnameFor>[0], inputFormat: string): void => {
  item.buffer = buffer
  item.base64Image &&= buffer.toString('base64')
  item.size = buffer.length
  if (format !== inputFormat) {
    const extname = extnameFor(format)
    item.fileName &&= replaceExtname(item.fileName, extname)
    item.extname = extname
    item.contentType = MIME_TYPES[format]
  } else if (item.fileName && !item.extname) {
    item.extname = currentExtname(item.fileName)
  }
}

interface Candidate {
  item: IImgInfo
  input: Buffer
}

/**
 * Compresses every image in `ctx.output` before the uploader runs. Files that are not images, or
 * images the engine can't compress, pass through untouched without touching the config, so a
 * missing key never gets in the way of uploading other files. Any failure (no key, bad key, quota,
 * network) leaves that image as it was, so the upload still goes through with the original.
 */
export const handleBeforeUpload = async (ctx: IPicGo): Promise<IPicGo> => {
  const $T = T(ctx)
  const engineId = configuredEngine(getUserConfig(ctx))
  const accepted = engineId ? ENGINE_INPUT_FORMATS[engineId] : undefined

  const candidates: Candidate[] = []
  for (const item of ctx.output) {
    const input = readBuffer(item)
    if (!input) {
      continue
    }
    const format = detectFormat(input)
    // With an unknown engine every image stays a candidate, so getSettings reports the bad config below.
    if (!format || (accepted && !accepted.includes(format))) {
      ctx.log.info($T('TINIFY_SKIP_UNSUPPORTED', { name: item.fileName ?? '' }))
      continue
    }
    candidates.push({ item, input })
  }
  if (candidates.length === 0) {
    return ctx
  }

  const failures: string[] = []
  const notifyFailure = (count: number): void => {
    ctx.log.warn($T('TINIFY_UPLOAD_ORIGINAL'))
    ctx.emit('notification', {
      title: $T('TINIFY_NOTIFY_FAILED_TITLE'),
      body: $T('TINIFY_NOTIFY_FAILED_BODY', { count: String(count), message: failures[0] ?? '' })
    })
  }

  let settings
  try {
    settings = getSettings(ctx, $T)
  } catch (e) {
    failures.push((e as Error).message)
    ctx.log.warn((e as Error).message)
    notifyFailure(candidates.length)
    return ctx
  }
  const engine = createEngine(ctx, settings, $T)
  let failed = 0
  let stopped = false

  const spinner = createSpinner(ctx)
  const log = spinnerLogger(ctx, spinner)
  let done = 0
  const progress = (): void => {
    spinner.update($T('TINIFY_PROGRESS', { engine: engine.name, done: String(done), total: String(candidates.length) }))
  }
  progress()

  const compressOne = async ({ item, input }: Candidate): Promise<void> => {
    const name = item.fileName ?? ''
    if (stopped) {
      failed++
      return
    }
    if (input.length < settings.minSizeBytes) {
      log.info($T('TINIFY_SKIP_SMALL', { name, size: formatBytes(settings.minSizeBytes) }))
      return
    }
    try {
      const outcome = await compressImage(engine, input, {
        convert: settings.convert,
        background: settings.background,
        preserve: settings.preserve
      })
      if (outcome.status === 'unsupported') {
        log.info($T('TINIFY_SKIP_UNSUPPORTED', { name }))
        return
      }
      if (outcome.status === 'notSmaller') {
        log.info($T('TINIFY_SKIP_NOT_SMALLER', { name }))
        return
      }
      applyResult(item, outcome.buffer, outcome.format, outcome.inputFormat)
      log.success($T('TINIFY_COMPRESSED', {
        name: item.fileName ?? name,
        before: formatBytes(outcome.before),
        after: formatBytes(outcome.after),
        ratio: formatRatio(outcome.before, outcome.after)
      }))
    } catch (e) {
      failed++
      const message = e instanceof Error ? e.message : String(e)
      failures.push(message)
      log.warn($T('TINIFY_FAILED_ITEM', { name, message }))
      // A bad key or a used-up quota fails every image the same way; don't spend more requests.
      if (e instanceof EngineError && e.fatal) {
        stopped = true
      }
      if (!(e instanceof EngineError)) {
        log.error(e)
      }
    }
  }

  await mapLimit(candidates, CONCURRENCY, async candidate => {
    try {
      await compressOne(candidate)
    } finally {
      done++
      progress()
    }
  }).finally(() => { spinner.stop() })

  const usage = engine.usage?.()
  if (usage) {
    ctx.log.info(usage)
  }
  if (failed > 0) {
    notifyFailure(failed)
  }
  return ctx
}

export const beforeUploadPlugin: IPlugin = {
  handle: handleBeforeUpload
}
