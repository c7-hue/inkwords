import { post } from "@/utils/request";

// ==================== 认证 ====================
// 注意：登录参数名是 psw（后端兼容 password），注册参数名是 password
export interface LoginUser {
  id: number;
  name: string;
  nickname?: string;
  avatar?: string;
  role?: number;
  token: string;
}
export const loginApi = (data: { name: string; psw: string }) =>
  post<LoginUser>("/login", data);
export const registerApi = (data: { name: string; password: string; nickname: string }) =>
  post<LoginUser>("/register", data);
export const getUserInfoApi = (data: object = {}) => post<any>("/getUserInfo", data);
export const updateUserInfoApi = (data: object) => post<any>("/updateUserInfo", data);
export const changePasswordApi = (data: { oldPsw: string; newPsw: string }) =>
  post<any>("/changePassword", data);

// ==================== 信息流与笔记 ====================
export interface FeedItem {
  id: number;
  title: string;
  introduce: string;
  cover: string;
  label: string[];
  views: number;
  moment: string;
  author_id: number;
  nickname: string;
  avatar: string;
  praise_count: number;
  fav_count: number;
  comment_count: number;
  praised: boolean;
  faved: boolean;
}
export const feedApi = (data: {
  tab: string; pageSize: number; nowPage: number; searchTerm?: string; label?: string;
}) => post<{ list: FeedItem[]; total: number }>("/feed", data);
export const noteApi = (data: { id: number }) => post<any>("/note", data);
export const createNoteApi = (data: object) => post<any>("/createNote", data);
export const updateNoteApi = (data: object) => post<any>("/updateNote", data);
export const deleteNoteApi = (data: { id: number }) => post<any>("/deleteNote", data);
export const myNotesApi = (data: {
  pageSize: number; nowPage: number; filter?: string; audit?: number; searchTerm?: string;
}) => post<{ list: any[]; total: number }>("/myNotes", data);
export const noteTopApi = (data: { id: number }) => post<any>("/noteTop", data);

// ==================== 互动 ====================
export const praiseApi = (data: { articleId: number }) =>
  post<{ praised: boolean; count: number }>("/praise", data);
export const favApi = (data: { articleId: number }) =>
  post<{ faved: boolean; count: number }>("/fav", data);
export const myFavoritesApi = (data: object) => post<any>("/myFavorites", data);
export const followApi = (data: { followingId: number }) => post<any>("/follow", data);
export const followListApi = (data: {
  uid?: number; type: string; pageSize: number; nowPage: number;
}) => post<{ list: any[] }>("/followList", data);
export const commentListApi = (data: { articleId: number }) =>
  post<{ list: any[]; total: number }>("/commentList", data);
export const commentPostApi = (data: { articleId: number; content: string; parentId?: number | null }) =>
  post<any>("/commentPost", data);

// ==================== 用户主页 ====================
export const userProfileApi = (data: { uid: number }) => post<any>("/userProfile", data);
export const userProfileTabApi = (data: {
  uid: number; tab: string; pageSize: number; nowPage: number;
}) => post<{ list: any[]; total: number }>("/userProfileTab", data);

// ==================== 消息通知 ====================
// tab: ''=全部 / comment=评论回复 / praise=赞与收藏（私信走 dm 接口）
export const noticeListApi = (data: { tab: string; pageSize: number; nowPage: number }) =>
  post<{ list: any[]; total: number }>("/noticeList", data);
export const noticeUnreadApi = (data: object = {}) => post<any>("/noticeUnread", data);
export const noticeReadApi = (data: { id: number }) => post<any>("/noticeRead", data);
export const noticeReadAllApi = (data: { tab: string }) => post<any>("/noticeReadAll", data);

// ==================== 私信 ====================
export const dmConversationsApi = (data: object = {}) => post<any>("/dmConversations", data);
export const dmChatApi = (data: { uid: number; pageSize?: number; nowPage?: number }) =>
  post<any>("/dmChat", data);
export const dmSendApi = (data: { toId: number; content: string }) => post<any>("/dmSend", data);
export const dmUnreadApi = (data: object = {}) => post<any>("/dmUnread", data);

// ==================== 数据档案 ====================
export const archiveLocalApi = (data: object = {}) => post<any>("/archiveLocal", data);
export const archiveListApi = (data: object) => post<any>("/archiveList", data);
export const archiveSaveApi = (data: object) => post<any>("/archiveSave", data);
export const archiveConfirmApi = (data: { id: number }) => post<any>("/archiveConfirm", data);
export const archiveDeleteApi = (data: { id: number }) => post<any>("/archiveDelete", data);

// ==================== 合集 / 标签 / 文件 ====================
export const subsetApi = (data: { classify: number }) => post<any>("/subset", data);
export const addSubsetApi = (data: { value: string; classify: number }) => post<any>("/addSubset", data);
export const updateSubsetApi = (data: { id: number; value: string }) => post<any>("/updateSubset", data);
export const deleteSubsetApi = (data: { id: number }) => post<any>("/deleteSubset", data);
export const getLabelApi = (data: object = {}) => post<any>("/getLabel", data);
export const getFileApi = (data: { pageSize: number; nowPage: number; count?: number }) =>
  post<any>("/getFile", data);
export const deleteFileApi = (data: { filesId: number }) => post<any>("/deleteFile", data);

// ==================== AI（非流式） ====================
// 流式版本见 pages/ai/ai.vue（H5 直接 fetch ReadableStream；App 走 renderjs）
export const aiChatApi = (data: {
  message: string;
  context?: { role: string; content: string }[];
  rag?: boolean;
}) => post<{ response: string }>("/ai/chat", data);
