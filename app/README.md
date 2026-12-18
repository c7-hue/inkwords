# 墨语 App（uni-app 移动端）

基于 uni-app（Vue3 + Vite）的移动端，复用现有 `backend`（Express + MySQL）与
`ai-service`（FastAPI RAG）。UI 对齐 Figma 设计稿（页面「墨语 App 移动端」，含原型动线），
配色与网页端 Yike Design 一致（主色 `#2B5AED`）。

## 页面与功能（对照网站四个主入口）

| Tab | 页面 | 功能 |
| --- | --- | --- |
| 推荐 | `pages/feed/feed` | 双列瀑布流（封面 widthFix 自然错落）、推荐/关注、搜索、下拉刷新、上拉分页 |
| 创作中心 | `pages/creator/creator` | AI 助手入口、我的笔记/草稿/数据档案/合集管理/图片管理/账号设置（实时计数） |
| 消息 | `pages/msg/msg` | 全部/评论/点赞/私信 页签、未读点、私信徽标、全部已读、通知跳转笔记 |
| 个人主页 | `pages/profile/profile` | banner、资料、笔记/获赞/关注/粉丝、笔记/收藏/赞过/私密页签、合集横条、置顶角标 |

**子页面**：笔记详情（关注/点赞/收藏/评论回复）、发布笔记（富文本 + AI 六件套：智能续写/润色改写/生成标题/生成摘要/配图建议/话题推荐 + 封面 + 发布方式 + **导出 PDF**）、
私信聊天（5 秒轮询）、他人主页、我的笔记/草稿（置顶/删除）、账号设置（头像/资料/改密/退出）、
数据档案（本平台实时数据 + 外部平台登记 + **截图 AI 识别预填** + 趋势柱图）、合集管理、图片管理、关注/粉丝列表、AI 助手（**SSE 流式**）、登录/注册。

## 后端配套

- 原有接口零改动，CORS 已放开，JWT 全通用
- **新增** `POST /exportPdf`（`backend/controller/exportPdf.js`）：pdfkit + 微软雅黑生成笔记 PDF，
  文件落盘 `backend/data/files/`，返回 `/files/xxx.pdf`。网页端前端 jsPDF 导出逻辑不受影响

## 开发预览（H5）

```bash
npm run dev:h5    # http://localhost:5175（已改端口，避开网页端 5173）
```

## 真机调试 / 打包 APK

1. 把 `src/config.ts` 里的 `baseUrl` 改成电脑局域网 IP（手机和电脑同一 WiFi）
2. 确保后端已启动：`cd backend && node blog.js`（监听 0.0.0.0:3001）
3. 用 HBuilderX 打开本目录（app/）：
   - **真机预览**：运行 → 运行到手机或模拟器（手机开 USB 调试）
   - **出 APK**：发行 → 原生 App-云打包（appid 留空即可，DCloud 自动生成测试证书）

## 微信小程序（可选）

```bash
npm run dev:mp-weixin   # 然后用微信开发者工具打开 dist/dev/mp-weixin
```

小程序没有 ReadableStream，AI 流式需改用 `uni.request({ enableChunked: true }) + onChunkReceived`，
见 `src/pages/ai/ai.vue` 注释。
