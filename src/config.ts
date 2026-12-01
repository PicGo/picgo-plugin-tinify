import type { IPicGo, IPluginConfig } from 'picgo'
import type { ConvertFormat, PreserveKey } from './engines/types'
import type { Translate } from './i18n'

export const PLUGIN_NAME = 'picgo-plugin-tinify'
export const CONFIG_KEY = PLUGIN_NAME

export const ENGINES = ['tinypng'] as const
export type EngineId = typeof ENGINES[number]

export const CONVERT_CHOICES = ['none', 'avif', 'webp', 'jpeg', 'png'] as const
export const PRESERVE_KEYS: readonly PreserveKey[] = ['copyright', 'creation', 'location']

/** What PicGo stores under `picgo-plugin-tinify`. Values from the CLI prompt are strings. */
export interface UserConfig {
  engine?: string
  tinypngApiKey?: string
  convert?: string
  background?: string
  preserve?: string[] | string
  minSize?: string | number
}

export interface Settings {
  engine: EngineId
  tinypngApiKey: string
  convert?: ConvertFormat
  background: string
  preserve: PreserveKey[]
  minSizeBytes: number
}

export class ConfigError extends Error {
  constructor (message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

export const getUserConfig = (ctx: IPicGo): UserConfig => ctx.getConfig<UserConfig | undefined>(CONFIG_KEY) ?? {}

export const parseConvert = ($T: Translate, value: string | undefined): ConvertFormat | undefined => {
  const v = (value ?? '').trim().toLowerCase()
  const normalized = v === 'jpg' ? 'jpeg' : v
  if (!normalized || normalized === 'none') {
    return undefined
  }
  if (!(CONVERT_CHOICES as readonly string[]).includes(normalized)) {
    throw new ConfigError($T('TINIFY_INVALID_CONVERT', { value: value ?? '', formats: CONVERT_CHOICES.join(', ') }))
  }
  return normalized as ConvertFormat
}

export const parseBackground = ($T: Translate, value: string | undefined): string => {
  const v = (value ?? '').trim()
  if (!v) {
    return 'white'
  }
  if (/^(white|black)$/i.test(v)) {
    return v.toLowerCase()
  }
  if (/^#[0-9a-f]{6}$/i.test(v)) {
    return v
  }
  throw new ConfigError($T('TINIFY_INVALID_BACKGROUND', { value: v }))
}

export const parsePreserve = ($T: Translate, value: string[] | string | undefined): PreserveKey[] => {
  const list = Array.isArray(value) ? value : (value ?? '').split(/[\s,]+/)
  const keys = list.map(v => v.trim().toLowerCase()).filter(Boolean)
  for (const key of keys) {
    if (!(PRESERVE_KEYS as readonly string[]).includes(key)) {
      throw new ConfigError($T('TINIFY_INVALID_PRESERVE', { value: key, keys: PRESERVE_KEYS.join(', ') }))
    }
  }
  return [...new Set(keys)] as PreserveKey[]
}

export const parseMinSize = ($T: Translate, value: string | number | undefined): number => {
  const raw = typeof value === 'number' ? String(value) : (value ?? '').trim()
  if (!raw) {
    return 0
  }
  const kb = Number(raw)
  if (!Number.isFinite(kb) || kb < 0) {
    throw new ConfigError($T('TINIFY_INVALID_MIN_SIZE', { value: raw }))
  }
  return Math.round(kb * 1024)
}

/** The configured engine id, `tinypng` when unset; undefined when it names no known engine. */
export const configuredEngine = (config: UserConfig): EngineId | undefined => {
  const engine = (config.engine ?? '').trim() || 'tinypng'
  return (ENGINES as readonly string[]).includes(engine) ? engine as EngineId : undefined
}

/** `TINYPNG_API_KEY` when set, else the saved key. */
export const tinypngApiKey = (config: UserConfig, env: NodeJS.ProcessEnv = process.env): string =>
  (env.TINYPNG_API_KEY ?? '').trim() || (config.tinypngApiKey ?? '').trim()

/** Reads and validates the plugin config. Throws ConfigError with a message meant for the user. */
export const getSettings = (ctx: IPicGo, $T: Translate, env: NodeJS.ProcessEnv = process.env): Settings => {
  const config = getUserConfig(ctx)
  const engine = (config.engine ?? '').trim() || 'tinypng'
  if (!(ENGINES as readonly string[]).includes(engine)) {
    throw new ConfigError($T('TINIFY_UNKNOWN_ENGINE', { value: engine }))
  }
  const apiKey = tinypngApiKey(config, env)
  if (engine === 'tinypng' && !apiKey) {
    throw new ConfigError($T('TINIFY_NO_API_KEY'))
  }
  return {
    engine: engine as EngineId,
    tinypngApiKey: apiKey,
    convert: parseConvert($T, config.convert),
    background: parseBackground($T, config.background),
    preserve: parsePreserve($T, config.preserve),
    minSizeBytes: parseMinSize($T, config.minSize)
  }
}

/** Test hook, not shown in the UI: point the TinyPNG engine at a mock server. */
export const apiOverride = (env: NodeJS.ProcessEnv = process.env): string | undefined => env.TINIFY_API_URL?.trim() ? env.TINIFY_API_URL.trim() : undefined

export const pluginConfig = (ctx: IPicGo, $T: Translate): IPluginConfig[] => {
  const config = getUserConfig(ctx)
  const preserve = Array.isArray(config.preserve) ? config.preserve : []
  return [
    {
      name: 'engine',
      type: 'list',
      get alias () { return $T('TINIFY_CONFIG_ENGINE') },
      get message () { return $T('TINIFY_CONFIG_ENGINE_TIP') },
      choices: [{ name: 'TinyPNG', value: 'tinypng' }],
      default: config.engine ?? 'tinypng',
      required: true
    },
    {
      name: 'tinypngApiKey',
      type: 'password',
      get alias () { return $T('TINIFY_CONFIG_TINYPNG_API_KEY') },
      get message () { return $T('TINIFY_CONFIG_TINYPNG_API_KEY_TIP') },
      default: config.tinypngApiKey ?? '',
      required: true
    },
    {
      name: 'convert',
      type: 'list',
      get alias () { return $T('TINIFY_CONFIG_CONVERT') },
      get message () { return $T('TINIFY_CONFIG_CONVERT_TIP') },
      get choices () {
        return [
          { name: $T('TINIFY_CONFIG_CONVERT_NONE'), value: 'none' },
          { name: 'AVIF', value: 'avif' },
          { name: 'WEBP', value: 'webp' },
          { name: 'JPEG', value: 'jpeg' },
          { name: 'PNG', value: 'png' }
        ]
      },
      default: config.convert ?? 'none',
      required: false
    },
    {
      name: 'background',
      type: 'input',
      get alias () { return $T('TINIFY_CONFIG_BACKGROUND') },
      get message () { return $T('TINIFY_CONFIG_BACKGROUND_TIP') },
      default: config.background ?? 'white',
      required: false
    },
    {
      name: 'preserve',
      type: 'checkbox',
      get alias () { return $T('TINIFY_CONFIG_PRESERVE') },
      get message () { return $T('TINIFY_CONFIG_PRESERVE_TIP') },
      get choices () {
        return [
          { name: $T('TINIFY_CONFIG_PRESERVE_COPYRIGHT'), value: 'copyright', checked: preserve.includes('copyright') },
          { name: $T('TINIFY_CONFIG_PRESERVE_CREATION'), value: 'creation', checked: preserve.includes('creation') },
          { name: $T('TINIFY_CONFIG_PRESERVE_LOCATION'), value: 'location', checked: preserve.includes('location') }
        ]
      },
      default: preserve,
      required: false
    },
    {
      name: 'minSize',
      type: 'input',
      get alias () { return $T('TINIFY_CONFIG_MIN_SIZE') },
      get message () { return $T('TINIFY_CONFIG_MIN_SIZE_TIP') },
      default: config.minSize === undefined ? '0' : String(config.minSize),
      required: false
    }
  ]
}
