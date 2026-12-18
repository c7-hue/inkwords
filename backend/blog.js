const express = require('express')
const { loadEnv } = require('./lib/env')

loadEnv()

const app = express()
const config = require('./config/default')
// 上传文件目录通过 /files/<文件名> 静态访问
app.use(express.static(__dirname + '/data'))

//设置跨域
app.use(function (req, res, next) {
    //允许访问ip *为所有
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    res.header("Access-Control-Allow-Credentials", true);
    res.header("Access-Control-Allow-Methods", "PUT,POST,GET,DELETE,OPTIONS");
    // OWASP 基线安全响应头（2026-12-15 安全测试补充）
    res.header("X-Content-Type-Options", "nosniff");   // 禁止浏览器嗅探 MIME，防伪装脚本
    res.header("X-Frame-Options", "SAMEORIGIN");        // 防点击劫持
    res.header("Referrer-Policy", "same-origin");       // 不向第三方泄露来源路径
    res.header("X-Powered-By", ' 3.2.1')
    //这段仅仅为了方便返回json而已
    res.header("Content-Type", "application/json;charset=utf-8");
    if (req.method == 'OPTIONS') {
        //让options请求快速返回
        res.sendStatus(200);
    } else {
        next();
    }
});

// 解析前端数据（富文本正文较长，放宽到 5mb）
app.use(express.json({ limit: '5mb' }))//解析位 request.body 格式为 json

// 引入路由
console.log('Loading all routes');
try {
  // 业务路由（含登录校验中间件）
  require('./routers/index')(app);
  console.log('Index routes loaded successfully');

  // 文件上传（挂在 index 之后，同样受登录校验保护）
  require('./routers/files')(app);
  console.log('Files routes loaded successfully');
} catch (error) {
  console.error('Error loading routes:', error);
}

// 统一错误处理：上传超限/类型不符、请求体不是合法 JSON 等，一律回 JSON 而不是默认的 HTML 错误页
app.use((err, req, res, next) => {
  if (res.headersSent) { next(err); return }
  if (err && err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? '文件大小超过 20M 限制' : '文件上传失败：' + err.code
    return res.status(400).send({ code: 400, message })
  }
  if (err && err.code === 'LIMIT_FILE_TYPE') {
    return res.status(400).send({ code: 400, message: err.message })
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).send({ code: 400, message: '请求体不是合法的 JSON' })
  }
  console.error('Unhandled error:', err)
  res.status(500).send({ code: 500, message: '服务器内部错误' })
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(`已经启动端口 ${config.port}`)
})
