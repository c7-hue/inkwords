const multer = require('multer')
const path = require('path')
const { FILES_DIR } = require('./mkdir')

// 单文件上限 20M（与前端页面提示一致）
const MAX_SIZE = 20 * 1024 * 1024

// 文件管理允许的类型：图片 / 视频 / 音频（svg、html、js 这类可执行脚本一律拒收）
const MEDIA_EXTS = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif',
  'mp4', 'webm', 'mov', 'm4v',
  'mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac',
])
// 截图识别只收图片
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp'])

// 扩展名取最后一段（"游记.v2.jpg" → jpg），统一小写
const extOf = (originalname) => (path.extname(originalname || '') || '').replace(/^\./, '').toLowerCase()

// 2026-12-15 张总验收：中文文件名上传后乱码（如「生活照.jpg」变「çæ´»çç§.jpg」）
// 根因：busboy 把 multipart 里的文件名按 latin1 逐字节解码，UTF-8 中文名全成高位乱码
// 修法：含 U+0080~U+00FF（latin1 高位区，正常中文 U+4E00+ 与纯 ASCII 都不在此区）就转回 UTF-8；
//       转换后出现 U+FFFD 替换字符说明原名不是 UTF-8 字节流，保持原样
// 注意：源码只写纯 ASCII——码点用 0x 十六进制比较、U+FFFD 用 String.fromCharCode 生成，
//       避免正则字符类连字符坑和特殊字符字面量的文件编码坑
const REPLACEMENT_CHAR = String.fromCharCode(0xFFFD)
const hasHighLatin1 = (s) => {
  for (const ch of s) {
    const code = ch.codePointAt(0)
    if (code >= 0x80 && code <= 0xFF) return true
  }
  return false
}
const fixOriginalName = (name) => {
  if (!name) return ''
  if (hasHighLatin1(name)) {
    try {
      const converted = Buffer.from(name, 'latin1').toString('utf8')
      if (!converted.includes(REPLACEMENT_CHAR)) return converted
    } catch { /* 转换失败保持原名 */ }
  }
  return name
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, FILES_DIR),
  // 时间戳 + 随机数命名，避免重名覆盖
  filename: (req, file, cb) => cb(null, `${Date.now()}${Math.floor(Math.random() * 1000)}.${extOf(file.originalname)}`),
})

// 类型不符：带 400 状态的错误，blog.js 的统一错误处理据此回 400 而不是 500
class UnsupportedFileTypeError extends Error {
  constructor(message) {
    super(message)
    this.status = 400
    this.code = 'LIMIT_FILE_TYPE'
  }
}

// 只允许指定扩展名的文件
const onlyExts = (allowed, message) => (req, file, cb) => {
  if (!allowed.has(extOf(file.originalname))) return cb(new UnsupportedFileTypeError(message))
  cb(null, true)
}

module.exports = {
  extOf,
  fixOriginalName,
  MAX_SIZE,
  // 文件管理上传：图片/视频/音频
  media: multer({
    storage,
    limits: { fileSize: MAX_SIZE, files: 1 },
    fileFilter: onlyExts(MEDIA_EXTS, '仅支持图片、视频、音频文件'),
  }),
  // 账号数据截图识别
  image: multer({
    storage,
    limits: { fileSize: MAX_SIZE, files: 1 },
    fileFilter: onlyExts(IMAGE_EXTS, '仅支持 png/jpg/jpeg/webp 图片'),
  }),
}
