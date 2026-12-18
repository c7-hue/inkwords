/**
 * 笔记导出 PDF：html2canvas 截图 + jsPDF 按 A4 分页切片
 * 两个库均动态引入，独立分包不拖慢首屏
 */

interface ExportMeta {
  title: string
  author: string
  date: string
  labels?: string[]
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ))

const sanitizeName = (s: string) =>
  s.replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 50) || '笔记'

export async function exportNotePdf(contentEl: HTMLElement, meta: ExportMeta) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ])

  // 离屏容器：A4 宽度比例的白底画布，头部为标题/作者/日期，正文为笔记内容克隆
  const wrapper = document.createElement('div')
  wrapper.style.cssText =
    'position:fixed;left:-99999px;top:0;width:794px;background:#fff;padding:48px 56px;z-index:-1;'
  const header = document.createElement('div')
  header.style.cssText =
    'border-bottom:2px solid #eee;padding-bottom:16px;margin-bottom:24px;'
  const labelStr = meta.labels && meta.labels.length ? `　标签：${escapeHtml(meta.labels.join(' / '))}` : ''
  header.innerHTML = `
    <div style="font-size:26px;font-weight:700;color:#111;line-height:1.4;margin-bottom:12px;">${escapeHtml(meta.title)}</div>
    <div style="font-size:13px;color:#666;">作者：${escapeHtml(meta.author)}　发布时间：${escapeHtml(meta.date)}${labelStr}</div>
  `
  const body = contentEl.cloneNode(true) as HTMLElement
  body.style.cssText = 'font-size:15px;line-height:1.9;color:#222;word-break:break-word;'
  body.querySelectorAll('img').forEach(img => {
    // 克隆节点丢失跨域缓存，显式声明以便 useCORS 拉取后端图片
    img.setAttribute('crossorigin', 'anonymous')
  })
  wrapper.appendChild(header)
  wrapper.appendChild(body)
  document.body.appendChild(wrapper)

  try {
    const canvas = await html2canvas(wrapper, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
    })
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pageW = 210
    const pageH = 297
    const margin = 12
    const imgW = pageW - margin * 2
    const imgH = (canvas.height * imgW) / canvas.width
    const pageContentH = pageH - margin * 2
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
    let offset = 0
    while (offset < imgH - 1) {
      pdf.addImage(dataUrl, 'JPEG', margin, margin - offset, imgW, imgH, undefined, 'FAST')
      offset += pageContentH
      if (offset < imgH - 1) pdf.addPage()
    }
    pdf.save(`${sanitizeName(meta.title)}.pdf`)
  } finally {
    document.body.removeChild(wrapper)
  }
}
