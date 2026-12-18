import fetch from "../utils/axios"
import type { ApiResponse, LoginRequest, LoginUser, RegisterRequest } from './types'

// 是否有注册
export const isRegisterApi = (data: object) =>
  fetch.post<ApiResponse, ApiResponse, object>('/isRegister', data)

// 用户注册/register（后端注册成功即返回 token，结构与登录一致）
export const registerApi = (data: RegisterRequest) =>
  fetch.post<ApiResponse<LoginUser>, ApiResponse<LoginUser>, RegisterRequest>('/register', data)

// 用户登录/login
export const loginApi = (data: LoginRequest) =>
  fetch.post<ApiResponse<LoginUser>, ApiResponse<LoginUser>, LoginRequest>('/login', data)

// 获取用户资料
export const getUserInfoApi = (data: object) => fetch.post('/getUserInfo', data)

// 修改用户资料（头像/昵称/邮箱/简介）
export const updateUserInfoApi = (data: object) => fetch.post('/updateUserInfo', data)

// 修改密码（校验原密码后写新哈希）
export const changePasswordApi = (data: object) => fetch.post('/changePassword', data)

// 获取总览数据 overview
export const overviewApi = (data: object) => fetch.post('/overview',data)

// 获取评论 comment
export const commentApi = (data: object) => fetch.post('/comment',data)

// 将评论设为已读
export const commentIsreadApi = (data: object) => fetch.post('/commentIsread',data) 

// 删除评论
export const deleteCommentApi = (data: object) => fetch.post('/deleteComment',data)

// 新建分组addSubset
export const addSubsetApi = (data: object) => fetch.post('/addSubset',data)

// 获取分组subset
export const subsetApi = (data: object) => fetch.post('/subset',data)

// 修改分组updateSubset
export const updateSubsetApi = (data: object) => fetch.post('/updateSubset',data)

// 删除分组 deleteSubset
export const deleteSubsetApi = (data: object) => fetch.post('/deleteSubset',data)

// 新建标签
export const addLabelApi = (data: object) => fetch.post('/addLabel',data) 

// 获取标签
export const labelApi = (data: object) => fetch.post('/getLabel',data)

// 删除标签 deleteLabel
export const deleteLabelApi = (data: object) => fetch.post('/deleteLabel',data) 

// 新建笔记/图片 createArticle
export const createArticleApi = (data: object) => fetch.post('/createArticle',data)

// 上传文件upload
export const uploadFileApi = (data: object) => fetch.post('/upload',data)

// 更新笔记 updateArticle
export const updateArticleApi = (data: object) => fetch.post('/updateArticle',data)

// 获取笔记article
export const articleApi = (data: object) => fetch.post('/article',data) 

//获取状态数articleState
export const articleStateApi = (data: object) => fetch.post('/articleState',data)     

// 笔记发布/笔记撤回/changeArticleState
export const changeArticleStateApi = (data: object) => fetch.post('/changeArticleState',data)

// 笔记删除/deleteArticle
export const deleteArticleApi = (data: object) => fetch.post('/deleteArticle',data)

// 获取笔记详情gainArticle
export const gainArticleApi = (data: object) => fetch.post('/gainArticle',data)

// 删除文件/deleteFile
export const deleteFileApi = (data: object) => fetch.post('/deleteFile',data)

// 重命名文件/renameFile（仅上传者或管理员）
export const renameFileApi = (data: object) => fetch.post('/renameFile',data)

// 我的历史标签/myLabels（编辑器标签弹窗推荐：当前用户用过的标签，最新在前）
export const myLabelsApi = (data: object = {}) => fetch.post('/myLabels',data)

// 新建合集/createDiary
export const createDiaryApi = (data: object) => fetch.post('/createDiary',data) 

// 获取合集/diary
export const diaryApi = (data: object) => fetch.post('/diary',data)

// 删除合集/deleteDiary
export const deleteDiaryApi = (data: object) => fetch.post('/deleteDiary',data)

// 获取文件getFile
export const getFileApi = (data: object) => fetch.post('/getFile',data) 

// 移动文件/removeFile
export const removeFileApi = (data: object) => fetch.post('/removeFile',data) 
