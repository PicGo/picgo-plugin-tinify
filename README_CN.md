<p align="center"><img src="./logo.webp" width="128" alt="picgo-plugin-tinify"></p>

# picgo-plugin-tinify

[English](./README.md)

在 [PicGo](https://picgo.app) 上传前压缩图片，也可以顺便转成 AVIF、WebP、JPEG 或 PNG。插件还提供 `picgo tinify` 命令，用来压缩本地文件。

第一个压缩引擎是 [TinyPNG API](https://tinypng.com/developers)。以后会加入更多引擎，引擎是一个配置项，新引擎会直接出现在那里。

## 要求

- PicGo 3.0.0 及以上（GUI），或 PicGo-Core 3.0.0 及以上（CLI），Node.js 20.19 及以上。
- TinyPNG API Key。在 [tinypng.com/developers](https://tinypng.com/developers) 免费申请，免费额度每月 500 次压缩。

## 安装

GUI：打开 PicGo → 插件设置，搜索 `tinify` 安装。

CLI：

```bash
picgo install tinify
```

## 配置

GUI：插件设置 → tinify → 配置插件。CLI：`picgo set plugin tinify`。

| 配置项 | 说明 |
| --- | --- |
| 压缩引擎 | 目前只有 TinyPNG。 |
| TinyPNG API Key | 必填，保存在 PicGo 的配置文件里。设置了环境变量 `TINYPNG_API_KEY` 时优先用环境变量。 |
| 转换格式 | 不转换（默认）、AVIF、WEBP、JPEG、PNG。转换后文件扩展名跟着变，`photo.png` 会以 `photo.webp` 上传。TinyPNG 把转换额外算一次压缩。 |
| JPEG 背景色 | 转成 JPEG 时填充透明区域：`white`（默认）、`black` 或 `#RRGGBB`。 |
| 保留元数据 | 可多选版权、创建时间、位置。TinyPNG 默认去掉所有元数据。PNG 不保留位置信息。 |
| 最小体积（KB） | 小于这个大小的图片不压缩直接上传，可以省额度。`0`（默认）表示全部压缩。 |

## 上传

配置好之后，每次上传都会先压缩。插件按文件内容判断真实格式，扩展名写错也没关系。以下情况跳过：

- 不是图片的文件（PDF、zip 等）和 TinyPNG 压缩不了的图片（GIF、SVG，或被 TinyPNG 拒绝的文件）：原样上传，不报错也不弹通知，没填 API Key 也一样；
- 小于最小体积的图片；
- 不转换格式时 TinyPNG 压不小的图片：保留原图。

在终端里（`picgo upload`、`picgo tinify`）压缩时会显示转圈和已完成张数。GUI、静默模式和输出被管道接走时不显示。

压缩失败（没填 Key、Key 错误、本月额度用完、网络错误）时上传原图，GUI 弹出通知。Key 错误或额度用完后，这一批剩下的图片不再请求 TinyPNG。

## 命令行

```bash
picgo tinify a.png b.jpg               # 原地压缩
picgo tinify *.png --convert webp      # 在 a.png 旁边写 a.webp，保留 a.png
picgo tinify *.png -o dist/            # 结果写到 dist/，不动原文件
picgo tinify a.jpg --convert none      # 这次忽略配置里的格式转换
picgo tinify a.jpg --preserve copyright,creation
```

| 选项 | 说明 |
| --- | --- |
| `-o, --out-dir <dir>` | 结果写到这个目录（不存在会创建），不写在原文件旁边。 |
| `--convert <format>` | `avif`、`webp`、`jpeg`、`png`，`none` 表示不转换。默认用插件配置。 |
| `--preserve <keys>` | 逗号分隔：`copyright`、`creation`、`location`，传空值表示都不保留。默认用插件配置。 |

不传 `--out-dir` 时，格式不变的文件直接覆盖；转换了格式的文件写在原文件旁边，用新扩展名，原文件保留。命令使用配置里的 API Key、转换格式、背景色和元数据设置；最小体积只对上传生效。有文件失败时退出码为 1。

## 开发

见 [README](./README.md#development)。

## License

MIT
