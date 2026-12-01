/* eslint-disable no-template-curly-in-string */
import type { ILocalesKey } from './en'

export const zh: Record<ILocalesKey, string> = {
  TINIFY_CONFIG_ENGINE: '压缩引擎',
  TINIFY_CONFIG_ENGINE_TIP: '用哪个服务压缩图片',
  TINIFY_CONFIG_TINYPNG_API_KEY: 'TinyPNG API Key',
  TINIFY_CONFIG_TINYPNG_API_KEY_TIP: '在 https://tinypng.com/developers 免费申请，每月 500 次',
  TINIFY_CONFIG_CONVERT: '转换格式',
  TINIFY_CONFIG_CONVERT_TIP: '转换会额外多算一次压缩次数',
  TINIFY_CONFIG_CONVERT_NONE: '不转换',
  TINIFY_CONFIG_BACKGROUND: 'JPEG 背景色',
  TINIFY_CONFIG_BACKGROUND_TIP: '转成 JPEG 时填充透明区域：white、black 或 #RRGGBB',
  TINIFY_CONFIG_PRESERVE: '保留元数据',
  TINIFY_CONFIG_PRESERVE_TIP: 'PNG 不保留位置信息',
  TINIFY_CONFIG_PRESERVE_COPYRIGHT: '版权',
  TINIFY_CONFIG_PRESERVE_CREATION: '创建时间',
  TINIFY_CONFIG_PRESERVE_LOCATION: '位置',
  TINIFY_CONFIG_MIN_SIZE: '最小体积（KB）',
  TINIFY_CONFIG_MIN_SIZE_TIP: '单位 KB，比如 50 表示 50 KB。小于这个大小的图片直接上传不压缩，0 表示全部压缩',

  TINIFY_NO_API_KEY: '请先设置 TinyPNG API Key：picgo set plugin tinify、PicGo 插件设置，或环境变量 TINYPNG_API_KEY',
  TINIFY_INVALID_CONVERT: '不支持的目标格式「${value}」，可选：${formats}',
  TINIFY_INVALID_BACKGROUND: 'JPEG 背景色「${value}」无效，请用 white、black 或 #RRGGBB',
  TINIFY_INVALID_MIN_SIZE: '最小体积「${value}」无效，请填 KB 数',
  TINIFY_INVALID_PRESERVE: '不支持的元数据「${value}」，可选：${keys}',
  TINIFY_UNKNOWN_ENGINE: '未知的压缩引擎「${value}」',

  TINIFY_ERROR_UNAUTHORIZED: 'TinyPNG API Key 无效',
  TINIFY_ERROR_LIMIT: 'TinyPNG 额度已用完：${message}',
  TINIFY_ERROR_UNSUPPORTED: 'TinyPNG 无法读取这张图片',
  TINIFY_ERROR_SERVER: 'TinyPNG 服务出错（HTTP ${status}），请过几分钟再试',
  TINIFY_ERROR_REQUEST: 'TinyPNG 出错（HTTP ${status}）：${message}',
  TINIFY_ERROR_NETWORK: '连不上 TinyPNG：${message}',

  TINIFY_COMPRESSED: '${name}：${before} → ${after}（${ratio}）',
  TINIFY_SKIP_SMALL: '${name}：小于 ${size}，不压缩',
  TINIFY_SKIP_UNSUPPORTED: '${name}：不是可压缩的图片，跳过',
  TINIFY_SKIP_NOT_SMALLER: '${name}：已经是最优，保持原样',
  TINIFY_FAILED_ITEM: '${name}：${message}',
  TINIFY_UPLOAD_ORIGINAL: '压缩失败，改为上传原图',
  TINIFY_NOTIFY_FAILED_TITLE: '图片压缩失败',
  TINIFY_NOTIFY_FAILED_BODY: '${count} 张图片未压缩，已按原图上传。${message}',
  TINIFY_PROGRESS: '正在用 ${engine} 压缩，已完成 ${done}/${total}',
  TINIFY_COMPRESSION_COUNT: '本月 TinyPNG 已用 ${count} 次压缩',

  TINIFY_CLI_WROTE: '${name}：${before} → ${after}（${ratio}）→ ${path}',
  TINIFY_CLI_NOT_FILE: '${path}：不是文件',
  TINIFY_CLI_SUMMARY: '压缩 ${done} 张，跳过 ${skipped} 张，失败 ${failed} 张，${before} → ${after}',
  TINIFY_CLI_STOPPED: '已停止：${message}'
}
