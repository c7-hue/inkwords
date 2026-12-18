// 覆盖率采集专用启动器（Windows 无法给后台进程发 Ctrl+C，c8 要等进程正常退出才写报告）：
// 用法：npx c8 --reporter=text --reporter=html node coverage-run.js
// 停止：在本目录创建 coverage.stop 空文件，进程发现后自行退出，c8 随即写覆盖率报告
require('./blog.js')

const fs = require('fs')
const stopFile = __dirname + '/coverage.stop'
const timer = setInterval(() => {
  if (fs.existsSync(stopFile)) {
    try { fs.unlinkSync(stopFile) } catch { /* 忽略 */ }
    clearInterval(timer)
    console.log('[coverage] 收到停止信号，正在退出并写覆盖率报告…')
    process.exit(0)
  }
}, 500)
