/* eslint-disable no-template-curly-in-string */
export const en = {
  TINIFY_CONFIG_ENGINE: 'Compression engine',
  TINIFY_CONFIG_ENGINE_TIP: 'Service that compresses the images',
  TINIFY_CONFIG_TINYPNG_API_KEY: 'TinyPNG API key',
  TINIFY_CONFIG_TINYPNG_API_KEY_TIP: 'Get a free key at https://tinypng.com/developers (500 compressions a month)',
  TINIFY_CONFIG_CONVERT: 'Convert to',
  TINIFY_CONFIG_CONVERT_TIP: 'Converting counts as one extra compression',
  TINIFY_CONFIG_CONVERT_NONE: 'Keep format',
  TINIFY_CONFIG_BACKGROUND: 'JPEG background',
  TINIFY_CONFIG_BACKGROUND_TIP: 'Fills transparent areas when converting to JPEG: white, black or #RRGGBB',
  TINIFY_CONFIG_PRESERVE: 'Keep metadata',
  TINIFY_CONFIG_PRESERVE_TIP: 'Location is not kept in PNG',
  TINIFY_CONFIG_PRESERVE_COPYRIGHT: 'Copyright',
  TINIFY_CONFIG_PRESERVE_CREATION: 'Creation time',
  TINIFY_CONFIG_PRESERVE_LOCATION: 'Location',
  TINIFY_CONFIG_MIN_SIZE: 'Minimum size (KB)',
  TINIFY_CONFIG_MIN_SIZE_TIP: 'In KB, e.g. 50 means 50 KB. Images smaller than this are uploaded as is; 0 compresses every image',

  TINIFY_NO_API_KEY: 'Set a TinyPNG API key first: picgo set plugin tinify, the PicGo plugin settings, or the TINYPNG_API_KEY environment variable',
  TINIFY_INVALID_CONVERT: 'Unknown target format "${value}", use one of: ${formats}',
  TINIFY_INVALID_BACKGROUND: 'Invalid JPEG background "${value}", use white, black or #RRGGBB',
  TINIFY_INVALID_MIN_SIZE: 'Invalid minimum size "${value}", use a number of KB',
  TINIFY_INVALID_PRESERVE: 'Unknown metadata "${value}", use: ${keys}',
  TINIFY_UNKNOWN_ENGINE: 'Unknown compression engine "${value}"',

  TINIFY_ERROR_UNAUTHORIZED: 'TinyPNG rejected the API key',
  TINIFY_ERROR_LIMIT: 'TinyPNG limit reached: ${message}',
  TINIFY_ERROR_UNSUPPORTED: 'TinyPNG cannot read this image',
  TINIFY_ERROR_SERVER: 'TinyPNG server error (HTTP ${status}), try again in a few minutes',
  TINIFY_ERROR_REQUEST: 'TinyPNG error (HTTP ${status}): ${message}',
  TINIFY_ERROR_NETWORK: 'Cannot reach TinyPNG: ${message}',

  TINIFY_COMPRESSED: '${name}: ${before} → ${after} (${ratio})',
  TINIFY_SKIP_SMALL: '${name}: smaller than ${size}, not compressed',
  TINIFY_SKIP_UNSUPPORTED: '${name}: not an image the engine can compress, skipped',
  TINIFY_SKIP_NOT_SMALLER: '${name}: already optimized, kept as is',
  TINIFY_FAILED_ITEM: '${name}: ${message}',
  TINIFY_UPLOAD_ORIGINAL: 'Compression failed, uploading the original images',
  TINIFY_NOTIFY_FAILED_TITLE: 'Image compression failed',
  TINIFY_NOTIFY_FAILED_BODY: '${count} images were uploaded uncompressed. ${message}',
  TINIFY_PROGRESS: 'Compressing with ${engine}, ${done}/${total} done',
  TINIFY_COMPRESSION_COUNT: 'TinyPNG compressions this month: ${count}',

  TINIFY_CLI_WROTE: '${name}: ${before} → ${after} (${ratio}) → ${path}',
  TINIFY_CLI_NOT_FILE: '${path}: not a file',
  TINIFY_CLI_SUMMARY: '${done} compressed, ${skipped} skipped, ${failed} failed, ${before} → ${after}',
  TINIFY_CLI_STOPPED: 'Stopped: ${message}'
}

export type ILocalesKey = keyof typeof en
