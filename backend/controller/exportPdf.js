// 笔记导出 PDF（App 端调用；网页端仍走前端 jsPDF，不受影响）
// 入参：{ title, content(HTML), introduce? }
// 返回：{ code:200, data:{ url:'/files/xxx.pdf', name } }
// 实现：pdfkit + 微软雅黑（C:\Windows\Fonts\msyh.ttc，Windows 自带），
// 正文 HTML 解析为段落/图片块，图片取本地 backend/data/files/ 落盘文件内嵌。
const PDFDocument = require('pdfkit')
const fs = require('fs')
const path = require('path')
const jwt = require('../lib/jwt')

const FONT_PATH = 'C:/Windows/Fonts/msyh.ttc'
const FONT_FAMILY = 'MicrosoftYaHei'
const FILES_DIR = path.join(__dirname, '..', 'data', 'files')

// HTML -> 块序列 [{type:'text'|'img', ...}]
function htmlToBlocks(html) {
  const blocks = []
  if (!html) return blocks
  // 统一换行类标签为分隔符
  let s = String(html)
    .replace(/<\s*(p|h[1-6]|li|blockquote|div|tr)[^>]*>/gi, '\n')
    .replace(/<\s*\/\s*(p|h[1-6]|li|blockquote|div|tr)\s*>/gi, '\n')
    .replace(/<\s*br[^>]*>/gi, '\n')
  // 图片单独成块
  const parts = s.split(/(<img[^>]+>)/gi)
  for (const part of parts) {
    if (!part) continue
    const imgMatch = part.match(/<img[^>]+src=["']([^"']+)["']/i)
    if (imgMatch) {
      blocks.push({ type: 'img', src: imgMatch[1] })
      continue
    }
    const text = part
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
    for (const line of text.split('\n')) {
      const t = line.trim()
      if (t) blocks.push({ type: 'text', text: t })
    }
  }
  return blocks
}

// 图片 src -> 本地绝对路径（仅接受本服务 files 目录内的文件）
function resolveImage(src) {
  if (!src) return null
  const base = path.basename(src.split('?')[0])
  if (!/^[\w.-]+$/.test(base)) return null
  const full = path.join(FILES_DIR, base)
  return fs.existsSync(full) ? full : null
}

exports.exportPdf = async (req, res) => {
  try {
    const info = jwt.verifyToken(req.authToken)
    const { title, content, introduce } = req.body || {}
    if (!title || !content) {
      res.send({ code: 400, message: '标题和正文不能为空' })
      return
    }

    const filename = `export-${Date.now()}-${Math.floor(Math.random() * 10000)}.pdf`
    const full = path.join(FILES_DIR, filename)

    const doc = new PDFDocument({ size: 'A4', margins: { top: 56, bottom: 56, left: 56, right: 56 } })
    const stream = fs.createWriteStream(full)
    doc.pipe(stream)
    doc.font(FONT_PATH, FONT_FAMILY)

    const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right

    // 页眉：平台水印 + 标题 + 作者信息
    doc.fontSize(10).fillColor('#8A8F99').text('墨语 · 图文创作社区', { align: 'left' })
    doc.moveDown(0.6)
    doc.fontSize(20).fillColor('#1E2025').text(String(title), { lineGap: 6 })
    doc.moveDown(0.4)
    const meta = [info.id, introduce ? String(introduce) : '']
      .filter(Boolean)
      .join('  ·  ')
    if (meta) {
      doc.fontSize(10).fillColor('#8A8F99').text(meta)
    }
    doc.moveDown(0.4)
    doc.fontSize(10).fillColor('#8A8F99').text(`导出时间：${new Date().toLocaleString('zh-CN')}`)
    doc.moveTo(doc.page.margins.left, doc.y + 14).lineTo(doc.page.width - doc.page.margins.right, doc.y + 14)
      .strokeColor('#EEF0F4').lineWidth(1).stroke()
    doc.moveDown(1.2)

    // 正文块
    const blocks = htmlToBlocks(content)
    for (const b of blocks) {
      if (b.type === 'text') {
        doc.fontSize(12).fillColor('#333333').text(b.text, { lineGap: 6, paragraphGap: 6 })
      } else {
        const imgPath = resolveImage(b.src)
        if (imgPath) {
          try {
            // 页面空间不足时自动换页
            if (doc.y > doc.page.height - 320) doc.addPage()
            doc.image(imgPath, { fit: [pageW, 300], align: 'center' })
            doc.moveDown(0.8)
          } catch (e) {
            // 图片解析失败则跳过，不影响正文
          }
        }
      }
    }

    doc.end()
    await new Promise((resolve, reject) => {
      stream.on('finish', resolve)
      stream.on('error', reject)
    })
    res.send({ code: 200, data: { url: `/files/${filename}`, name: `${title}.pdf` } })
  } catch (e) {
    console.error('exportPdf error:', e)
    res.send({ code: 500, message: 'PDF 生成失败，请稍后再试' })
  }
}
