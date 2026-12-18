const fs = require('fs')
const path = require('path')
const fsp = fs.promises

// 上传文件根目录（本地文件、封面、随笔图片、档案截图都存这里，通过 /files 静态访问）
const FILES_DIR = path.join(__dirname, '..', 'data', 'files')
fs.mkdirSync(FILES_DIR, { recursive: true })

// 删除物理文件
// url 只接受文件名：带路径分隔符的一律剥成 basename，防止删到目录之外；文件不存在不算错误
exports.FILES_DIR = FILES_DIR
exports.deleteFile = function (url) {
  const names = Array.isArray(url) ? url : [url]
  for (const name of names) {
    if (typeof name !== 'string' || !name) continue
    const target = path.join(FILES_DIR, path.basename(name))
    // 同步删除:接口返回时必须已删完。异步 unlink 会引入竞态——
    // 调用方(含用户刷新/测试断言)在响应后立刻检查,文件可能还在
    try {
      fs.unlinkSync(target)
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('删除文件失败:', target, err.message)
    }
  }
}

// 目录占用空间（字节）
exports.getDirectorySize = async function (directory) {
  let size = 0

  async function calculateSize(dir) {
    for await (const d of await fsp.readdir(dir, { withFileTypes: true })) {
      const currentPath = path.join(dir, d.name);
      if (d.isDirectory()) {
        await calculateSize(currentPath);
      } else {
        size += (await fsp.stat(currentPath)).size;
      }
    }
  }

  await calculateSize(directory);
  return size;
}
