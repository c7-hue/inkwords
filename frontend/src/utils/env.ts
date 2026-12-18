let baseUrl=""
let baseImgUrl=""   //后端图片地址

if(import.meta.env.MODE==="development"){

  // 开发环境 - 直接连接本机后端
    baseUrl="http://127.0.0.1:3001";
    baseImgUrl="http://127.0.0.1:3001/files";
}else{
  // 生产环境 - 走同源 Nginx 反向代理
    baseUrl="/api";
    baseImgUrl="/api/files";
}

// 数据库里可能存文件名（xxx.jpg）也可能存完整地址，统一补成可访问的 URL
const fileUrl = (url?: string | null) => {
  if (!url) return ''
  return /^(https?:|blob:|data:|\/)/.test(url) ? url : `${baseImgUrl}/${url}`
}

export {
  baseUrl,
  baseImgUrl,
  fileUrl
}
