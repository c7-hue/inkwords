// ==================== App 端全局配置 ====================
// 后端地址（backend Express，端口 3001）：
// - 电脑浏览器 H5 预览：用 http://127.0.0.1:3001
// - 手机真机调试 / 打包 APK 后：改成电脑的局域网 IP（手机和电脑连同一个 WiFi），
//   例如 http://192.168.1.5:3001 （Windows 下用 ipconfig 查「IPv4 地址」）
// - 安卓模拟器预览：adb reverse tcp:3001 tcp:3001 后同样用 http://127.0.0.1:3001
export const baseUrl = "http://127.0.0.1:3001";

// 后端静态资源（上传的图片等，express.static 挂在 /files 下）
export const baseImgUrl = baseUrl + "/files";

// 数据库里可能存文件名（xxx.jpg）也可能存完整地址，统一补成可访问的 URL
// （与网页端 frontend/src/utils/env.ts 的 fileUrl 同一套规则）
export const fileUrl = (url?: string | null): string => {
  if (!url) return "";
  return /^(https?:|blob:|data:|\/)/.test(url) ? url : `${baseImgUrl}/${url}`;
};

// 富文本 HTML 处理：
// 1. 相对文件名 <img src="xxx.jpg"> 补成完整地址
// 2. 生产环境存的 /files/xxx 也补成完整地址
// 3. 给 img 注入内联样式，保证在 rich-text 里不超出屏幕（scoped 样式进不了 rich-text 内部）
export const richTextUrl = (html?: string | null): string => {
  if (!html) return "";
  return html
    .replace(/(<img[^>]+src=["'])\/(files\/)/gi, `$1${baseUrl}/$2`)
    .replace(
      /(<img[^>]+src=["'])(?!https?:|data:|blob:|\/)([^"']+)(["'])/gi,
      `$1${baseImgUrl}/$2$3`
    )
    .replace(
      /<img/gi,
      '<img style="max-width:100%;border-radius:12rpx;margin:12rpx 0;"'
    );
};
