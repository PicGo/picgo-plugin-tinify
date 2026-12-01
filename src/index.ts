import type { IPicGo, IPicGoPluginInterface } from 'picgo'
import { beforeUploadPlugin } from './beforeUpload'
import { registerCli } from './cli'
import { PLUGIN_NAME, pluginConfig } from './config'
import { initI18n, T } from './i18n'

export = (ctx: IPicGo): IPicGoPluginInterface => {
  initI18n(ctx)
  return {
    register: () => {
      ctx.helper.beforeUploadPlugins.register(PLUGIN_NAME, beforeUploadPlugin)
      registerCli(ctx)
    },
    config: (ctx: IPicGo) => pluginConfig(ctx, T(ctx))
  }
}
