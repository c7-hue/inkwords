# 墨语 · 基于 Vue3 与大语言模型的图文内容创作与分享平台

一个前后端分离的多用户图文内容创作与分享平台（简称「墨语」）：注册用户人人可用 AI 助手创作图文笔记，作品保存在平台并可发布到内置社区（信息流、关注、点赞收藏、评论、私信），也可**导出为 PDF 下载到本地**后自行发布至小红书等外部平台（外部平台限制自动化操作，本平台不做任何自动抓取与自动发布）；后台提供笔记审核、用户管理与数据总览；另有账号数据档案（上传外部平台数据截图，AI 识别预填 + 人工确认）与 RAG 检索增强问答。

页面上出现的每一条内容、每一个数字都来自数据库或大模型接口，前端代码里没有写死的演示数据。

## 项目结构

```
基于Vue3与大语言模型的图文内容创作与分享平台的设计与实现/
├── frontend/    # 前端：用户端 + 管理端（Vue 3 + TypeScript + Vite，端口 5173），单元测试在 frontend/test/
├── backend/     # 后端服务（Node.js + Express + MySQL，端口 3001），接口测试在 backend/test/
├── ai-service/  # AI 微服务（Python + FastAPI：RAG 检索增强问答，端口 3002）
├── tests/       # 页面级 e2e 测试（Playwright），说明见 tests/README.md
└── docs/        # 开发文档（功能清单 / 数据库设计 / 接口文档 / 论文大纲）
```

## 技术栈

**前端（frontend/）**

- Vue 3（`<script setup>` SFC）+ TypeScript + Vite
- Pinia（持久化）+ Vue Router
- Yike Design UI（按需自动导入）
- wangEditor 富文本编辑器、ECharts 趋势图表
- jsPDF + html2canvas（笔记导出 PDF，动态加载独立分包）

**后端（backend/）**

- Node.js + Express 5、MySQL（mysql2 连接池）
- JWT 身份认证（区分普通用户 / 管理员）
- Multer 文件上传
- 大模型接入层（OpenAI 兼容 chat/completions 协议，**厂商可插拔**：默认 DeepSeek，改 `.env` 三个参数即可切换 Kimi / Qwen / GLM 等）——创作助手（标题 / 大纲 / 正文 / 润色 / 摘要 / 话题标签，SSE 流式输出；创作请求直连大模型、不走 RAG，全局助手才走 RAG 问答）
- 智谱视觉接口（Responses API + `glm-5.3-flash`，数据档案截图识别，降级可用）

**AI 微服务（ai-service/）**

- FastAPI + uvicorn，滑动窗口分块 + 向量检索 Top-5 的 RAG 问答

## 快速开始

### 环境要求

- Node.js >= 22
- MySQL 8.0（默认连接 `root/123456`，可在 `.env` / 环境变量覆盖）
- Python 3.12+（仅 ai-service 需要）

### 1. 准备数据库

只需要一个能连上的 MySQL，不用手工建库建表：

```bash
mysql -uroot -p -e "SELECT VERSION();"   # 确认 MySQL 能连上即可
```

后端第一次启动时会自动建库 `aicreator`、建它用到的 15 张表，并做结构自检（老库缺的字段 / 索引 / 字符集顺手补齐），全新部署和升级走同一条路；RAG 用的向量表 `article_embedding` 由 ai-service 启动时自己建。`backend/sql/migrate_v2_20261125.sql` 是早期手工迁移脚本的留档，新部署不需要执行。

全新部署的库是空的：**第一个注册的账号自动成为管理员**，之后注册的都是普通用户。

### 2. 启动后端（端口 3001）

```bash
cd backend
npm install
node blog.js
```

**环境变量说明（backend/.env，模板见 backend/.env.example）**

| 变量 | 说明 |
| --- | --- |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 对话大模型接入三参数（OpenAI 兼容协议）。默认 `https://api.deepseek.com`，换厂商改这三个即可（如 Kimi：`https://api.moonshot.cn`、Qwen：`https://dashscope.aliyuncs.com/compatible-mode/v1`）。未配置时回落旧的 `DEEPSEEK_*` 变量名 |
| `ZHIPU_API_KEY` | 智谱 API 密钥，数据档案截图识别用（Responses API，模型可用 `ZHIPU_MODEL` 覆盖，默认 `glm-5.3-flash`） |
| `JWT_SECRET` | JWT 签名密钥 |
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | 数据库连接，默认 `localhost/root/123456/aicreator` |

### 3. 启动前端（端口 5173）

```bash
cd frontend
npm install
npm run dev
```

浏览器访问 `http://localhost:5173`。开发环境前端直连本机后端 `http://127.0.0.1:3001`；打包后的生产包请求同源的 `/api`，由 Nginx 反向代理到后端（两套地址都在 `frontend/src/utils/env.ts`）。

### 4. 启动 AI 微服务（端口 3002，可选）

```bash
cd ai-service
venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 3002
```

RAG 问答的数据库连接与对话大模型密钥读取自 `ai-service/.env`，与后端相互独立；不启动它时，后端的索引通知会提示「不可达」，其余功能不受影响。

## 账号说明

本机开发库里现有的账号如下（都是库里的真实记录；换一台机器全新部署时，按上面说的注册第一个账号即可得到管理员）：

| 角色 | 账号 / 密码 | 说明 |
| --- | --- | --- |
| 管理员 | demo / 123456 | `role=1`，登录后进入独立管理后台 `/admin`（数据总览 / 内容审核 / 用户管理） |
| 普通用户 | taotao、chenmo、yuanqi、jiangwanfeng、linyima / 123456 | 联调用账号，各自发布过图文笔记或图库作品（其中各有一篇待审核、被驳回的笔记，用来走通审核流程） |
| 普通用户 | 注册即得 | 注册页创建，新用户发布的公开笔记进入审核队列，通过后公开可见 |

## 功能模块

- **创作与 AI 助手**：富文本编辑、AI 标题 / 大纲 / 正文 / 润色 / 摘要 / 话题标签（SSE 流式 + 改写差异对比 + 分段采纳）、笔记版本历史与回滚
- **发布与审核**：发布开关（社区公开 / 仅自己可见），普通用户发文进审核队列，管理员通过 / 驳回（带理由）
- **社区互动**：信息流（推荐 / 关注 tab + 搜索）、点赞收藏、两层评论、关注与点对点私信（未读数）
- **笔记导出 PDF**：详情页一键导出，带标题 / 作者 / 时间 / 标签页眉，A4 分页，下载后可自行粘贴发布至外部平台
- **账号数据档案**：上传外部平台数据截图 → 智谱视觉模型识别预填 → 人工确认入库 → ECharts 趋势图（识别不可用时自动降级为手动填写）
- **后台管理**：独立管理后台 `/admin`（前台菜单仅管理员可见入口）——数据总览（七项指标卡 + 真实访问埋点折线 / 饼图）、内容审核、用户管理（搜索 / 封禁 / 解封）
- **RAG 问答**（ai-service）：笔记分块向量化入库，余弦相似度检索 Top-5 片段作上下文，回答标注来源

详细设计见 [docs/features.md](docs/features.md)、[docs/database-design.md](docs/database-design.md)、[docs/api.md](docs/api.md)。

## 测试

四套自动化测试，各测一层，位置和用法见 [tests/README.md](tests/README.md)：

| 测试 | 位置 | 运行 | 数量 |
| --- | --- | --- | --- |
| 后端接口测试 | `backend/test/` | `cd backend` → `npm test` | 53 |
| 前端单元测试 | `frontend/test/` | `cd frontend` → `npm test` | 16 |
| AI 服务单元测试 | `ai-service/test_rag.py` | `cd ai-service` → `venv\Scripts\python -m pytest test_rag.py` | 9 |
| 页面级 e2e | `tests/e2e/` | 项目根目录 → `npm run test:e2e` | 39 |

e2e 用系统自带的 Edge 无头模式真实点击页面，需要先把后端、前端跑起来。所有测试只用临时注册的测试账号，跑完自动清理，不会改动库里的现有数据。

## 接口鉴权

除注册 / 登录外所有接口需携带 `Authorization: Bearer <token>`，token 由登录接口签发；管理员接口额外校验 `role=1`，越权返回 403。现有接口全部为 POST（含分页参数 `pageSize` / `nowPage`），见 [docs/api.md](docs/api.md)。

## 已知问题与注意事项

- **智谱识别走 Coding Plan 通道**：本机智谱 Key 的普通 API 套餐（`/api/paas/v4`）已到期，后端截图识别改走 Coding Plan 的 Responses API（`/api/v1/responses`，模型默认 `glm-5.3-flash`，可用 `ZHIPU_MODEL` 环境变量覆盖）。若报 429/403，检查 `backend/.env` 的 `ZHIPU_API_KEY` 是否与 Codex/Hermes 所用一致。
- **RAG 索引依赖硅基流动的 embedding key**：`ai-service/.env` 的 `EMBEDDING_API_KEY` 无效（接口返回 401）时笔记进不了向量索引，AI 问答会退化成"笔记中没有找到相关内容 + 通用回答"（功能不报错，但回答不带来源）。换好 key 后重启 ai-service，并执行 `venv\Scripts\python backfill.py` 把已公开的笔记回填进索引。
- **脚本访问前端要用 `localhost`**：Vite 开发服务器只绑定 IPv6，`127.0.0.1:5173` 会拒连（浏览器访问无影响）。
- **npm 安装**：本机 npm 代理配置有问题时，用 `npm i xxx --registry=https://registry.npmmirror.com` 直连国内镜像。
