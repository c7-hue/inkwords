import fetch from "../utils/axios"

// ==================== 信息流与笔记 ====================

// 信息流（tab: recommend/follow）
export const feedApi = (data: object) => fetch.post('/feed', data)

// 笔记公开详情
export const noteApi = (data: object) => fetch.post('/note', data)

// 笔记编辑数据（作者/管理员）
export const noteForEditApi = (data: object) => fetch.post('/noteForEdit', data)

// 新建笔记
export const createNoteApi = (data: object) => fetch.post('/createNote', data)

// 更新笔记（写版本历史）
export const updateNoteApi = (data: object) => fetch.post('/updateNote', data)

// 删除笔记
export const deleteNoteApi = (data: object) => fetch.post('/deleteNote', data)

// 我的笔记
export const myNotesApi = (data: object) => fetch.post('/myNotes', data)

// 版本历史
export const noteVersionsApi = (data: object) => fetch.post('/noteVersions', data)

// 回滚版本
export const noteRollbackApi = (data: object) => fetch.post('/noteRollback', data)

// 用户公开主页
export const userProfileApi = (data: object) => fetch.post('/userProfile', data)

// 个人主页页签列表（fav 收藏 / praised 赞过 / private 私密 / notes 公开笔记）
export const userProfileTabApi = (data: object) => fetch.post('/userProfileTab', data)

// 置顶/取消置顶自己的笔记（toggle，每人最多同时置顶 2 篇）
export const noteTopApi = (data: object) => fetch.post('/noteTop', data)

// 主页「获赞」点击弹窗：谁赞/收藏了我的哪篇笔记（按时间倒序）
export const praiseReceivedApi = (data: object) => fetch.post('/praiseReceived', data)

// ==================== 互动 ====================

export const praiseApi = (data: object) => fetch.post('/praise', data)
export const favApi = (data: object) => fetch.post('/fav', data)
export const myFavoritesApi = (data: object) => fetch.post('/myFavorites', data)
export const followApi = (data: object) => fetch.post('/follow', data)
export const followListApi = (data: object) => fetch.post('/followList', data)
export const followStatsApi = (data: object) => fetch.post('/followStats', data)

export const commentPostApi = (data: object) => fetch.post('/commentPost', data)
export const commentListApi = (data: object) => fetch.post('/commentList', data)

// ==================== 私信 ====================

export const dmConversationsApi = (data: object) => fetch.post('/dmConversations', data)
export const dmChatApi = (data: object) => fetch.post('/dmChat', data)
export const dmSendApi = (data: object) => fetch.post('/dmSend', data)
export const dmUnreadApi = (data: object) => fetch.post('/dmUnread', data)

// ==================== 站内通知（赞/收藏/评论/关注） ====================

export const noticeListApi = (data: object) => fetch.post('/noticeList', data)
export const noticeUnreadApi = (data: object) => fetch.post('/noticeUnread', data)
export const noticeReadApi = (data: object) => fetch.post('/noticeRead', data)
export const noticeReadAllApi = (data: object) => fetch.post('/noticeReadAll', data)

// ==================== 数据档案 ====================

export const archiveSaveApi = (data: object) => fetch.post('/archiveSave', data)
export const archiveConfirmApi = (data: object) => fetch.post('/archiveConfirm', data)
export const archiveDeleteApi = (data: object) => fetch.post('/archiveDelete', data)
export const archiveListApi = (data: object) => fetch.post('/archiveList', data)
// 数据管理页（分页 + 平台筛选 + 搜索）
export const archivePageApi = (data: object) => fetch.post('/archivePage', data)
// 本平台实时统计（来源：系统统计）
export const archiveLocalApi = (data: object) => fetch.post('/archiveLocal', data)

// 截图识别（multipart）
export const archiveRecognizeApi = (formData: FormData) =>
  fetch.post('/archiveRecognize', formData, { headers: { 'Content-Type': 'multipart/form-data' } })

// ==================== 后台（管理员） ====================

export const auditListApi = (data: object) => fetch.post('/admin/auditList', data)
export const auditActionApi = (data: object) => fetch.post('/admin/auditAction', data)
export const adminUserListApi = (data: object) => fetch.post('/admin/userList', data)
export const adminUserStatusApi = (data: object) => fetch.post('/admin/userStatus', data)
export const adminStatsApi = (data: object) => fetch.post('/admin/stats', data)
export const visitStatsApi = (data: object) => fetch.post('/admin/visitStats', data)
// 评论管理（19 画板）
export const adminCommentListApi = (data: object) => fetch.post('/admin/commentList', data)
export const adminCommentDeleteApi = (data: object) => fetch.post('/admin/commentDelete', data)
// 私信管理（20 画板）
export const adminDmListApi = (data: object) => fetch.post('/admin/dmList', data)
export const adminDmDeleteApi = (data: object) => fetch.post('/admin/dmDelete', data)

// ==================== 访问埋点（公开接口，游客也记） ====================

export const recordVisitApi = (data: object) => fetch.post('/record', data)

// ==================== 官网（公开接口，未登录可用） ====================

// 官网数据条：公开笔记数/创作者数/日均访问
export const siteStatsApi = (data: object = {}) => fetch.post('/siteStats', data)

// 官网精选笔记卡（热度前 N）
export const siteFeaturedApi = (data: object = {}) => fetch.post('/siteFeatured', data)
