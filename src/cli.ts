import fs from 'node:fs'
import path from 'node:path'
import type { IPicGo } from 'picgo'
import { compressImage, mapLimit } from './compress'
import { ConfigError, getSettings, parseConvert, parsePreserve, type Settings } from './config'
import { createEngine, EngineError } from './engines'
import { currentExtname, extnameFor, formatBytes, formatRatio, replaceExtname } from './format'
import { T, type Translate } from './i18n'
import { createSpinner, spinnerLogger } from './spinner'

const CONCURRENCY = 3

interface TinifyFlags {
  outDir?: string
  convert?: string
  preserve?: string
}

/** Minimal slice of commander's Command used here; PicGo-Core ships commander 8. */
interface CommandLike {
  command: (name: string) => CommandLike
  description: (text: string) => CommandLike
  option: (flags: string, description?: string) => CommandLike
  action: (fn: (...args: any[]) => unknown) => CommandLike
}

/**
 * Where a compressed file goes: next to the input (same name when the format is unchanged, so the
 * input is overwritten; new extension otherwise), or into `outDir`.
 */
export const outputPath = (input: string, extname: string, outDir?: string): string => {
  const fileName = replaceExtname(path.basename(input), extname)
  return path.join(outDir ? path.resolve(outDir) : path.dirname(input), fileName)
}

const resolveSettings = (ctx: IPicGo, $T: Translate, flags: TinifyFlags): Settings => {
  const settings = getSettings(ctx, $T)
  if (flags.convert !== undefined) {
    settings.convert = parseConvert($T, flags.convert)
  }
  if (flags.preserve !== undefined) {
    settings.preserve = parsePreserve($T, flags.preserve)
  }
  return settings
}

export const tinifyCommand = async (ctx: IPicGo, files: string[], flags: TinifyFlags): Promise<void> => {
  const $T = T(ctx)
  let settings: Settings
  try {
    settings = resolveSettings(ctx, $T, flags)
  } catch (e) {
    if (e instanceof ConfigError) {
      ctx.log.error(e.message)
      process.exitCode = 1
      return
    }
    throw e
  }
  const engine = createEngine(ctx, settings, $T)
  if (flags.outDir) {
    fs.mkdirSync(path.resolve(flags.outDir), { recursive: true })
  }

  const counts = { done: 0, skipped: 0, failed: 0, before: 0, after: 0 }
  let stopped: string | undefined

  const spinner = createSpinner(ctx)
  const log = spinnerLogger(ctx, spinner)
  let finished = 0
  const progress = (): void => {
    spinner.update($T('TINIFY_PROGRESS', { engine: engine.name, done: String(finished), total: String(files.length) }))
  }
  progress()

  const tinifyOne = async (file: string): Promise<void> => {
    const input = path.resolve(file)
    const name = path.basename(input)
    if (stopped) {
      counts.failed++
      return
    }
    if (!fs.existsSync(input) || !fs.statSync(input).isFile()) {
      log.error($T('TINIFY_CLI_NOT_FILE', { path: file }))
      counts.failed++
      return
    }
    try {
      const buffer = await fs.promises.readFile(input)
      const outcome = await compressImage(engine, buffer, {
        convert: settings.convert,
        background: settings.background,
        preserve: settings.preserve
      })
      if (outcome.status !== 'compressed') {
        log.info($T(outcome.status === 'unsupported' ? 'TINIFY_SKIP_UNSUPPORTED' : 'TINIFY_SKIP_NOT_SMALLER', { name }))
        counts.skipped++
        if (outcome.status === 'notSmaller' && flags.outDir) {
          // Still deliver the file to the output folder so it holds the full set.
          await fs.promises.writeFile(outputPath(input, currentExtname(name), flags.outDir), buffer)
        }
        return
      }
      const extname = outcome.format === outcome.inputFormat ? currentExtname(name) || extnameFor(outcome.format) : extnameFor(outcome.format)
      const target = outputPath(input, extname, flags.outDir)
      await fs.promises.writeFile(target, outcome.buffer)
      counts.done++
      counts.before += outcome.before
      counts.after += outcome.after
      log.success($T('TINIFY_CLI_WROTE', {
        name,
        before: formatBytes(outcome.before),
        after: formatBytes(outcome.after),
        ratio: formatRatio(outcome.before, outcome.after),
        path: path.relative(process.cwd(), target) || target
      }))
    } catch (e) {
      counts.failed++
      const message = e instanceof Error ? e.message : String(e)
      log.error($T('TINIFY_FAILED_ITEM', { name, message }))
      if (e instanceof EngineError && e.fatal) {
        stopped = message
      }
    }
  }

  await mapLimit(files, CONCURRENCY, async file => {
    try {
      await tinifyOne(file)
    } finally {
      finished++
      progress()
    }
  }).finally(() => { spinner.stop() })

  if (stopped) {
    ctx.log.error($T('TINIFY_CLI_STOPPED', { message: stopped }))
  }
  const summary = $T('TINIFY_CLI_SUMMARY', {
    done: String(counts.done),
    skipped: String(counts.skipped),
    failed: String(counts.failed),
    before: formatBytes(counts.before),
    after: formatBytes(counts.after)
  })
  if (counts.failed > 0) {
    ctx.log.warn(summary)
    process.exitCode = 1
  } else {
    ctx.log.success(summary)
  }
  const usage = engine.usage?.()
  if (usage) {
    ctx.log.info(usage)
  }
}

export const registerCli = (ctx: IPicGo): void => {
  ctx.cmd.register('tinify', {
    handle (ctx: IPicGo) {
      const program = ctx.cmd.program as unknown as CommandLike
      program
        .command('tinify <files...>')
        .description('compress (and optionally convert) local images with the configured engine')
        .option('-o, --out-dir <dir>', 'write results to this folder instead of next to the inputs')
        .option('--convert <format>', 'convert to avif, webp, jpeg or png; none keeps the format (default: plugin config)')
        .option('--preserve <keys>', 'metadata to keep, comma separated: copyright,creation,location (default: plugin config)')
        .action(async (files: string[], flags: TinifyFlags) => {
          await tinifyCommand(ctx, files, flags)
        })
    }
  })
}
