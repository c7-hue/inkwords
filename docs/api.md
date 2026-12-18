# 接口文档

> 项目：墨语 · 基于 Vue3 与大语言模型的图文内容创作与分享平台
> 2026-11-29 对账：以下为**实际实现并测试通过**的接口清单（后端接口测试 53/53、页面级 e2e 39/39 通过，见 tests/README.md）。

## 通用约定

- Base URL：`http://localhost:3001`（backend Express）
- 除登录/注册外，一律带请求头 `Authorization: Bearer <JWT>`
- JWT payload：`{ id: 用户名, uid: 数字id, role: 0普通用户|1管理员, time }`，有效期 30 天
- 管理员账号：`role=1`。全新部署时第一个注册的账号自动成为管理员（本机开发库是 users.id=1 的 demo）
- 响应统一 JSON：`{ code: 200, data: {} }`，失败时 code 为 4xx/5xx，`message` 为可直接展示的中文提示
- 分页参数统一 body：`{ pageSize, nowPage }`，社区类接口返回 `data: { list: [], total: 0 }`（沿用下来的旧接口 `/article`、`/comment` 返回 `{ count, result }`，`/diary`、`/getFile` 返回 `{ count, list }`）
- 所有业务接口均为 `POST`，body 为 JSON（上传接口除外）

## 接口清单（实际实现）

### 认证 ✅

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | / | 无 | 服务信息：`{ code: 200, name: '墨语', service: 'backend' }`，e2e 开跑前用它确认后端在线 |
| POST | /isRegister | 无 | 是否已有注册用户（有 200 / 没有 401） |
| POST | /register | 无 | 注册：name/password/nickname（密码≥6位），bcrypt 入库，成功即自动登录返回 token；库里的第一个账号 role=1（管理员），其余为 0 |
| POST | /login | 无 | 登录：新号 bcrypt 校验，老号明文兼容；封禁号返回 403 |
| POST | /getUserInfo | 登录 | 按 token.uid 查资料，含 bio/role |
| POST | /updateUserInfo | 登录 | 昵称/头像/邮箱/简介 |

### AI 助手 ✅

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /ai/chat | 登录 | 问答：`{ message, context?, rag? }`。默认 ai-service 在线时走 RAG（回答带 `sources` 来源），不在线则降级为直连对话大模型（无来源）；`rag:false` 表示是创作类请求（编辑器里生成标题 / 正文 / 润色等），不检索平台笔记、直接由对话大模型生成 |
| POST | /ai/chat-stream | 登录 | 同上的流式版（SSE），分流规则相同；ai-service 5 秒连不上即降级。大模型接口报错（如密钥失效 401）时回 `data: {"error": "AI 服务暂时不可用，请稍后再试。"}`，不会静默结束 |

### 访问埋点 ✅

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /record | 无 | 记录一次页面访问：`{ position, token? }`；游客也记（user_type 0=游客 1=登录用户），前端路由 afterEach 每次跳转调用 |

### 社区信息流与笔记 ✅

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /feed | 登录 | 信息流：`tab=recommend(热度排序)\|follow(关注的人)`，`searchTerm` 搜索；只返回 `classify=0 and state=1 and visibility=1 and audit_status=1`；每条带 praised/faved 互动状态 |
| POST | /note | 登录 | 笔记详情：公开笔记任何人可见；私密/待审/驳回仅作者与管理员可见；阅读量+1；返回 is_owner/following/praised/faved |
| POST | /createNote | 登录 | 新建笔记：`{title,introduce,label[],subset_id,cover,content,visibility,state}`；state=0 存草稿（只要标题，audit_status=1 不进审核）；state=1(默认) 上架，visibility=1 时普通用户进入待审(audit_status=0)，管理员直接通过 |
| POST | /updateNote | 作者 | 更新笔记；内容变化时自动写入版本历史(note_versions)；visibility 0→1 重新进入审核；state 0→1（草稿发布）且公开时普通用户重新进入待审 |
| POST | /deleteNote | 作者/管理员 | 删除笔记 |
| POST | /myNotes | 登录 | 我的笔记（含各审核状态与驳回理由），分页；`filter:'drafts'` 时返回草稿箱（state=0），默认只返回已上架（state=1） |
| POST | /noteForEdit | 作者/管理员 | 编辑回显：全文+表单数据 |
| POST | /noteVersions | 作者 | 版本历史列表 |
| POST | /noteRollback | 作者 | 回滚到指定版本（当前版本先入历史） |
| POST | /userProfile | 登录 | 用户公开主页：资料+统计(笔记/粉丝/关注/获赞)+公开笔记列表+following 状态 |

### 互动（点赞/收藏/关注/评论）✅

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /praise | 登录 | 点赞 toggle：`{articleId}`，返回 `{praised, count}` |
| POST | /fav | 登录 | 收藏 toggle：`{articleId}`，返回 `{faved, count}` |
| POST | /myFavorites | 登录 | 我的收藏列表（含笔记标题与收藏时间） |
| POST | /follow | 登录 | 关注 toggle：`{followingId}`，不能关注自己 |
| POST | /followList | 登录 | `type=following\|follower`，每项带 following 互关状态 |
| POST | /followStats | 登录 | 关注/粉丝数统计 |
| POST | /commentPost | 登录 | 发评论：`{articleId, content(≤100), parentId?}`；回复的回复自动晋升为对顶级评论的回复（一层嵌套） |
| POST | /commentList | 登录 | 评论列表：顶级+回复两层分组，带点赞状态 |

### 私信 ✅

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /dmConversations | 登录 | 会话列表：按对方分组，含未读数与最后一条 |
| POST | /dmChat | 登录 | 与某人的聊天记录（自动标已读） |
| POST | /dmSend | 登录 | 发私信：`{toId, content(≤100)}`，不能发给自己 |
| POST | /dmUnread | 登录 | 未读总数（左侧菜单角标轮询用） |

### 账号数据档案 ✅（合规：仅人工上传截图，AI 识别仅辅助预填，不自动抓取）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /archiveRecognize | 登录 | multipart 上传截图（png/jpg/jpeg/webp）→ base64 → 智谱视觉模型识别（glm-5.3-flash，Responses API）→ 返回预填数字（**不入库**，人工确认后走 /archiveSave）；识别失败返回提示转手动填写 |
| POST | /archiveSave | 登录 | 保存档案：`{archive_date(必填), platform, followers, likes_favorites, notes_count, screenshot, confirmed(0草稿/1确认)}` |
| POST | /archiveConfirm | 登录 | 草稿 → 确认（趋势图只统计已确认记录） |
| POST | /archiveDelete | 登录 | 删除档案记录 |
| POST | /archiveList | 登录 | 我的档案列表（按平台筛选，extra JSON 解析） |

### 管理后台 ✅（全部挂 requireAdmin，普通用户 403）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /admin/auditList | 管理员 | 待审列表（audit_status=0），分页 |
| POST | /admin/auditAction | 管理员 | `status=1` 通过（入检索索引）/ `status=2` 驳回（必填 reason，移出索引） |
| POST | /admin/userList | 管理员 | 用户列表，`searchTerm` 模糊搜用户名/昵称 |
| POST | /admin/userStatus | 管理员 | 封禁/解封：`status=0\|1`；管理员账号受保护不可封 |
| POST | /admin/stats | 管理员 | 平台统计：用户/笔记/待审/点赞/收藏/评论/关注 七项总数 |
| POST | /admin/visitStats | 管理员 | 访问统计：`{ days: 7\|30 }` → 按日趋势（无访问的日期补 0）+ 累计汇总 + 页面访问排行 |

### 创作中心沿用下来的接口（多用户化改造：列表与增删改都只对自己的内容生效，管理员可管理全部）

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | /article | 登录 | 图文笔记 / 图库列表：`{ classify 0笔记/1图库, state, subsetId, labelId, searchTerm?, count, pageSize, nowPage }`，只返回自己的；每条带 comment/praise 数和 label 数组 |
| POST | /createArticle · /gainArticle · /updateArticle · /deleteArticle | 作者 / 管理员 | 图文笔记与图库作品的新建、详情、修改、删除（非本人非管理员 403） |
| POST | /changeArticleState | 作者 / 管理员 | 作品的发布 / 撤回：`{ id, state 0\|1 }` |
| POST | /articleState | 登录 | 当前用户未发布 / 已发布的笔记数量 |
| POST | /overview | 登录 | 当前用户自己的笔记 / 图库 / 随笔数量与上传空间占用 |
| POST | /subset | 登录 | 当前用户的分组及各组数量：`{ classify 0笔记/1图库/2文件 }` |
| POST | /addSubset · /updateSubset · /deleteSubset | 登录（改、删仅本人或管理员） | 分组的新建（≤20 字、不重名）、改名、删除（组内内容回到未分类） |
| POST | /getLabel | 登录 | 全站标签库 |
| POST | /addLabel · /deleteLabel | 管理员 | 标签库的增删（普通用户只能给作品挂标签） |
| POST | /comment | 登录 | 总览页评论面板：管理员看全站，普通用户只看自己笔记下的评论 |
| POST | /commentIsread · /deleteComment | 评论作者 / 笔记作者 / 管理员 | 评论标已读、删除评论 |
| POST | /diary · /createDiary · /deleteDiary | 登录（删仅本人或管理员） | 随笔的列表、新建、删除 |
| POST | /getFile | 登录 | 当前用户上传的文件列表 `{ pageSize, nowPage, subsetId, count }` |
| POST | /upload | 登录 | multipart 上传，字段名 `file`，单文件 ≤ 20M，类型 / 大小不符返回 400；记录归属当前用户 |
| POST | /removeFile | 上传者 / 管理员 | 把文件移到某个分组 `{ id, subsetId }` |
| POST | /deleteFile | 上传者 / 管理员 | 删除文件记录 `{ filesId }`；物理文件没有被笔记 / 随笔 / 档案引用时一并删除 |

### 上传与静态资源

- 上传：multer 落盘 `backend/data/files/`，文件名时间戳+随机数
- 静态访问：`http://localhost:3001/files/<文件名>`
- 前端 baseUrl 开发时直连 3001，生产走同源 `/api`（见 frontend/src/utils/env.ts）

## 环境依赖

- MySQL80：root/123456，库 `aicreator`（后端启动时自动建库建表并做结构自检；backend/sql/migrate_v2_20261125.sql 是早期手工迁移脚本的留档）
- 对话大模型：backend/.env `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`（OpenAI 兼容协议，不配时回落 `DEEPSEEK_*`）
- 智谱视觉模型：backend/.env `ZHIPU_API_KEY`（走 Coding Plan 的 Responses API `/api/v1/responses`，模型默认 `glm-5.3-flash`，可用 `ZHIPU_MODEL` 覆盖）；识别不可用时上传与手动录入功能不受影响
