const serve = require('../controller/serve')
const upload = require('../lib/upload')
const jwt = require('../lib/jwt')
const { nowStr } = require('../lib/util')

// 文件上传（挂在 index 路由之后，受登录中间件保护）
// 记录归属当前登录用户，并写入文件大小；类型/大小限制见 lib/upload.js
module.exports = function (app) {
  app.post('/upload', upload.media.single('file'), (req, res, next) => {
    // 中文文件名乱码修复（busboy 按 latin1 解码所致），详见 lib/upload.js fixOriginalName
    const originalName = upload.fixOriginalName(req.file.originalname)
    serve.upload({
      url: req.file.filename,
      file_name: originalName.replace(/\.[^.]*$/, ''),
      format: upload.extOf(originalName),
      size: req.file.size,
      subset_id: 0,
      user_id: jwt.verifyToken(req.authToken).uid,
      moment: nowStr(),
    }, res).catch(next)
  })
}
