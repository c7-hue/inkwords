const serve = require('../controller/serve')
const ai = require('../controller/ai')
const community = require('../controller/community')
const adminx = require('../controller/adminx')
const record = require('../controller/record')
const exportPdf = require('../controller/exportPdf')
const upload = require('../lib/upload')
const jwt = require('../lib/jwt')
const { loginLimiter } = require('../lib/rateLimit')

module.exports = function(app){
  app.get('/', (req, res) => {
    res.send({ code: 200, name: '墨语', service: 'backend' })
  })

  // ==================== 公开接口（无需登录） ====================

  // 是否已有注册用户
  app.post('/isRegister', (req, res) => {
    serve.isRegister(req, res)
  })

  // 用户注册
  app.post('/register', (req, res) => {
    serve.register(req, res)
  })

  // 用户登录（带失败次数限流，防暴力破解）
  app.post('/login', loginLimiter, (req, res) => {
    serve.login(req, res)
  })

  // 页面访问埋点（游客/登录用户都记录）
  app.post('/record', (req, res) => {
    record.add(req, res)
  })

  // 官网数据条（公开笔记数/创作者数/日均访问）
  app.post('/siteStats', (req, res) => {
    community.siteStats(req, res)
  })

  // 官网精选笔记卡（热度前 N 的公开笔记）
  app.post('/siteFeatured', (req, res) => {
    community.siteFeatured(req, res)
  })

  // ==================== 登录校验：以下所有接口都需要有效 token ====================
  app.use((req, res, next) => {
    const authorization = req.headers.authorization || ''
    const bearerToken = authorization.startsWith('Bearer ')
      ? authorization.slice(7)
      : ''
    const token = bearerToken || (req.body && req.body.token)

    if (!token || !jwt.verifyToken(token)) {
      return res.status(401).send({ code: 300, message: 'Token invalid or expired' })
    }

    req.authToken = token
    next()
  })

  // 管理员权限校验：挂在需要管理员身份的路由前使用，如 app.post('/xxx', app.requireAdmin, handler)
  app.requireAdmin = (req, res, next) => {
    const info = jwt.verifyToken(req.authToken)
    if (!info || info.role !== 1) {
      return res.status(403).send({ code: 403, message: '需要管理员权限' })
    }
    req.auth = info
    next()
  }

  // ==================== AI 助手 ====================
  app.post('/ai/chat', (req, res) => {
    ai.chatWithAI(req, res)
  })
  app.post('/ai/chat-stream', (req, res) => {
    ai.chatWithAIStream(req, res)
  })

  // ==================== 账号 ====================
  app.post('/getUserInfo', (req, res) => {
    serve.getUserInfo(req, res)
  })
  app.post('/updateUserInfo', (req, res) => {
    serve.updateUserInfo(req, res)
  })
  // 修改密码（校验原密码后写新哈希）
  app.post('/changePassword', (req, res) => {
    serve.changePassword(req, res)
  })

  // ==================== 评论（总览页评论面板） ====================
  app.post('/comment', (req, res) => {
    serve.getComment(req, res)
  })
  app.post('/commentIsread', (req, res) => {
    serve.commentIsread(req, res)
  })
  app.post('/deleteComment', (req, res) => {
    serve.deleteComment(req, res)
  })

  // ==================== 笔记 / 图库（创作中心，按用户隔离） ====================
  app.post('/article', (req, res) => {
    serve.getArticle(req, res)
  })
  app.post('/changeArticleState', (req, res) => {
    serve.changeArticleState(req, res)
  })
  app.post('/deleteArticle', (req, res) => {
    serve.deleteArticle(req, res)
  })
  app.post('/articleState', (req, res) => {
    serve.articleState(req, res)
  })
  app.post('/createArticle', (req, res) => {
    serve.createArticle(req, res)
  })
  app.post('/gainArticle', (req, res) => {
    serve.gainArticle(req, res)
  })
  app.post('/updateArticle', (req, res) => {
    serve.updateArticle(req, res)
  })

  // ==================== 分组 / 标签 ====================
  app.post('/subset', (req, res) => {
    serve.subset(req, res)
  })
  app.post('/addSubset', (req, res) => {
    serve.addSubset(req, res)
  })
  app.post('/updateSubset', (req, res) => {
    serve.updateSubset(req, res)
  })
  app.post('/deleteSubset', (req, res) => {
    serve.deleteSubset(req, res)
  })
  // 标签字典全站共用，只有管理员能增删
  app.post('/getLabel', (req, res) => {
    serve.Label(req, res)
  })
  app.post('/addLabel', app.requireAdmin, (req, res) => {
    serve.addLabel(req, res)
  })
  app.post('/deleteLabel', app.requireAdmin, (req, res) => {
    serve.deleteLabel(req, res)
  })

  // ==================== 本地文件 / 随笔 ====================
  app.post('/getFile', (req, res) => {
    serve.getFile(req, res)
  })
  app.post('/removeFile', (req, res) => {
    serve.removeFile(req, res)
  })
  app.post('/deleteFile', (req, res) => {
    serve.deleteFile(req, res)
  })
  // 2026-12-15 张总验收：图片管理支持重命名（仅上传者或管理员）
  app.post('/renameFile', (req, res) => {
    serve.renameFile(req, res)
  })
  // 2026-12-15 张总验收：编辑器标签弹窗推荐「我用过的标签」（按最近使用排序）
  app.post('/myLabels', (req, res) => {
    serve.myLabels(req, res)
  })
  app.post('/diary', (req, res) => {
    serve.getDiaryPage(req, res)
  })
  app.post('/deleteDiary', (req, res) => {
    serve.deleteDiary(req, res)
  })
  app.post('/createDiary', (req, res) => {
    serve.createDiary(req, res)
  })
  app.post('/overview', (req, res) => {
    serve.overview(req, res)
  })

  // ==================== 用户端：信息流/互动/创作/私信/档案 ====================

  app.post('/feed', (req,res)=> community.feed(req,res))
  app.post('/note', (req,res)=> community.note(req,res))
  app.post('/praise', (req,res)=> community.praiseToggle(req,res))
  app.post('/fav', (req,res)=> community.favToggle(req,res))
  app.post('/myFavorites', (req,res)=> community.myFavorites(req,res))
  app.post('/follow', (req,res)=> community.followToggle(req,res))
  app.post('/followList', (req,res)=> community.followList(req,res))
  app.post('/followStats', (req,res)=> community.followStats(req,res))
  app.post('/commentPost', (req,res)=> community.commentPost(req,res))
  app.post('/commentList', (req,res)=> community.commentList(req,res))
  app.post('/createNote', (req,res)=> community.createNote(req,res))
  app.post('/updateNote', (req,res)=> community.updateNote(req,res))
  app.post('/deleteNote', (req,res)=> community.deleteNote(req,res))
  app.post('/myNotes', (req,res)=> community.myNotes(req,res))
  app.post('/noteForEdit', (req,res)=> community.noteForEdit(req,res))
  app.post('/noteVersions', (req,res)=> community.noteVersions(req,res))
  app.post('/noteRollback', (req,res)=> community.noteRollback(req,res))
  app.post('/userProfile', (req,res)=> community.userProfile(req,res))
  app.post('/userProfileTab', (req,res)=> community.userProfileTab(req,res))
  app.post('/noteTop', (req,res)=> community.noteTop(req,res))
  app.post('/praiseReceived', (req,res)=> community.praiseReceived(req,res))
  app.post('/dmConversations', (req,res)=> community.dmConversations(req,res))
  app.post('/dmChat', (req,res)=> community.dmChat(req,res))
  app.post('/dmSend', (req,res)=> community.dmSend(req,res))
  app.post('/dmUnread', (req,res)=> community.dmUnread(req,res))
  app.post('/noticeList', (req,res)=> community.noticeList(req,res))
  app.post('/noticeUnread', (req,res)=> community.noticeUnread(req,res))
  app.post('/noticeRead', (req,res)=> community.noticeRead(req,res))
  app.post('/noticeReadAll', (req,res)=> community.noticeReadAll(req,res))
  app.post('/archiveSave', (req,res)=> community.archiveSave(req,res))
  app.post('/archiveConfirm', (req,res)=> community.archiveConfirm(req,res))
  app.post('/archiveDelete', (req,res)=> community.archiveDelete(req,res))
  app.post('/archiveList', (req,res)=> community.archiveList(req,res))
  app.post('/archivePage', (req,res)=> community.archivePage(req,res))
  app.post('/archiveLocal', (req,res)=> community.archiveLocal(req,res))
  app.post('/archiveRecognize', upload.image.single('file'), (req,res)=> community.archiveRecognize(req,res))

  // 笔记导出 PDF（App 端调用，返回文件地址）
  app.post('/exportPdf', (req,res)=> exportPdf.exportPdf(req,res))

  // ==================== 管理员：审核/用户管理/平台统计 ====================

  app.post('/admin/auditList', app.requireAdmin, (req,res)=> adminx.auditList(req,res))
  app.post('/admin/auditAction', app.requireAdmin, (req,res)=> adminx.auditAction(req,res))
  app.post('/admin/userList', app.requireAdmin, (req,res)=> adminx.userPage(req,res))
  app.post('/admin/userStatus', app.requireAdmin, (req,res)=> adminx.userStatus(req,res))
  app.post('/admin/stats', app.requireAdmin, (req,res)=> adminx.stats(req,res))
  app.post('/admin/commentList', app.requireAdmin, (req,res)=> adminx.commentList(req,res))
  app.post('/admin/commentDelete', app.requireAdmin, (req,res)=> adminx.commentDelete(req,res))
  app.post('/admin/dmList', app.requireAdmin, (req,res)=> adminx.dmList(req,res))
  app.post('/admin/dmDelete', app.requireAdmin, (req,res)=> adminx.dmDelete(req,res))
  app.post('/admin/visitStats', app.requireAdmin, (req,res)=> record.visitStats(req,res))

}

