# 墨语 · 开发规范

> 本文档约定「墨语」项目的代码组织、编码风格、安全红线与提交流程。所有参与开发（含 AI 结对编程）的改动都必须遵守。
> 文档地图：项目总览见根目录 [README.md](../README.md)；功能设计见 [features.md](features.md)；表结构见 [database-design.md](database-design.md)；接口见 [api.md](api.md)；测试见 [../tests/README.md](../tests/README.md)；部署见 [deployment.md](deployment.md)。

## 1. 环境要求

| 工具 | 版本要求 | 用途 |
| --- | --- | --- |
| Node.js | >= 22 | 后端服务、前端构建、前端/后端测试 |
| MySQL | 8.0 | 数据库（库 `aicreator`，字符集 utf8mb4） |
| Python | 3.12+ | ai-service（必须用项目自带 `ai-service/venv`） |
| Edge | 系统自带 | e2e 测试（Playwright 无头模式真实点击） |

## 2. 目录结构与分层约定

```
项目根/
├── frontend/          # 前端（Vue 3 + TS + Vite，端口 5173）
│   └── src/
│       ├── views/         # 页面级组件（一个路由一个文件）
│       │   └── user/          # 登录后可用的用户端页面
│       ├── components/    # 业务组件，按域分文件夹（ai/article/diary/editor/gallery/...）
│       ├── api/           # 接口封装（ai.ts / community.ts / index.ts / types.ts）
│       ├── store/         # Pinia 状态（user.ts / subset.ts / ai.ts，持久化）
│       ├── router/        # 路由表（index.ts，约 41 条路由）
│       ├── hooks/         # 组合式函数
│       ├── utils/         # 工具（axios 封装 / 鉴权 / 导出 PDF / 版本历史...）
│       ├── types/         # 全局类型声明
│       └── assets|styles/ # 静态资源与全局样式（Less）
├── backend/           # 后端（Express 5 + MySQL，端口 3001）
│   ├── blog.js            # 入口：建库建表自检、挂载路由、启动监听
│   ├── routers/           # 路由聚合（index.js 注册全部业务路由，files.js 静态文件）
│   ├── controller/        # 业务逻辑（serve/ai/community/adminx/record）
│   ├── model/             # 数据层（db.js 连接池、db_model.js 建表与迁移）
│   ├── lib/               # 基础设施（jwt 鉴权 / upload 上传 / aiIndex / env / util / mkdir）
│   ├── config/            # 默认配置
│   ├── data/files/        # 用户上传的图片文件（运行时生成，不入库）
│   ├── sql/               # 历史迁移脚本留档（新部署不需要执行）
│   └── test/              # 后端接口测试（node:test）
├── ai-service/        # AI 微服务（FastAPI + uvicorn，端口 3002）
│   ├── main.py / rag.py / langchain_rag.py / db.py / config.py
│   ├── backfill.py        # 向量索引回填脚本
│   ├── eval_rag.py        # 检索质量评估脚本
│   └── test_rag.py        # 单元测试
├── tests/             # e2e 测试（Playwright），见 tests/README.md
└── docs/              # 全部开发文档
```

**新代码放哪**：

- 新接口 → `backend/controller/` 对应域文件内加函数，在 `routers/index.js` 注册；涉及新表/新字段 → 改 `model/db_model.js`（启动自检会自动补齐结构，不写手工迁移脚本）。
- 新页面 → `frontend/src/views/`（用户端页面放 `views/user/`），在 `router/index.ts` 注册。
- 新组件 → `frontend/src/components/` 对应域文件夹；没有合适的域再新建文件夹。
- 新接口调用 → `frontend/src/api/` 对应文件内加封装函数，**禁止在组件里裸写 axios**。

## 3. 命名规范

| 对象 | 约定 | 示例 |
| --- | --- | --- |
| Vue 组件文件 | PascalCase | `EditArticle.vue`、`AdminOverview.vue` |
| 组件文件夹 | 小写单词 | `components/gallery/` |
| TS 工具/模块 | camelCase | `versionHistory.ts`、`aiText.ts` |
| 后端文件 | 小写单词/下划线 | `serve.js`、`db_model.js` |
| 接口路径 | 小写单词，全 POST | `/article/getArticlePage` |
| 数据库表/字段 | snake_case | `article_embedding`、`now_page` |
| 环境变量 | 大写蛇形 | `LLM_BASE_URL`、`EMBEDDING_API_KEY` |

## 4. 前端规范

1. **一律 `<script setup>` SFC + TypeScript**，不写 Options API。
2. 组件库用 **Yike Design**，按需自动导入（已配 `unplugin-vue-components` + resolver），不要全量 import。
3. 请求一律走 `src/utils/axios.ts` 的封装实例（自动带 token、统一 baseURL）；开发环境 baseURL 在 `src/utils/env.ts`（直连 `http://127.0.0.1:3001`），生产环境请求同源 `/api` 由 Nginx 反代——**切换逻辑只许改 env.ts**。
4. 跨页面共享状态才进 Pinia；单页面内部状态用 `ref/reactive`，不要什么都往 store 塞。
5. 大依赖动态加载：jsPDF / html2canvas 这类重库用动态 `import()` 独立分包，不进首屏。
6. 富文本一律用 wangEditor 的既有封装组件，不另起编辑器。
7. 样式用 Less，颜色/间距优先用 `styles/` 里已有的变量，不到处写死色值。
8. 提交前 `npm run build` 必须过（`vue-tsc` 类型检查不通过不许提交）。

## 5. 后端规范

1. **分层不许跨层**：routers 只做路由注册和中间件挂载；controller 写业务；model 管 SQL；lib 放可复用基础设施。controller 里不许直接拼业务无关的基础代码。
2. **统一返回格式**：`res.send({ code, data?, message? })`。成功 `code: 200`；参数错 `400`；未登录/越权 `401/403`；资源不存在 `404`；服务器错 `500`。`message` 用中文，给前端直接弹提示用。
3. **现有接口全部为 POST**，分页参数统一 `pageSize` / `nowPage`，分页返回 `{ list, total }`。新增接口保持同款，不引入 GET/RESTful 混搭。
4. **参数校验在 controller 入口做**，缺参/非法值直接返回 400，不进 SQL。
5. **SQL 全部用 mysql2 连接池参数化查询**（`?` 占位符），禁止字符串拼接 SQL——注入红线。
6. 鉴权用 `lib/jwt.js` 中间件；管理员接口额外校验 `role=1`。普通用户只能操作自己的资源（笔记/草稿/档案/私信），跨用户访问必须返回 403——有 `ownership.test.js` 专门守这条。
7. 文件上传走 `lib/upload.js`（multer），落地 `data/files/`，数据库只存路径。
8. **大模型接入可插拔**：对话模型读 `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`（未配置时回落 `DEEPSEEK_*`），截图识别读 `ZHIPU_API_KEY`。代码里不许写死任何厂商地址或 key。创作助手请求直连大模型（不走 RAG）；全局助手问答才走 ai-service 的 RAG。
9. SSE 流式输出的接口，出错也要按 SSE 帧格式返回错误，让前端统一收口。

## 6. AI 微服务规范（ai-service）

1. **必须用项目自带 venv**：`ai-service/venv\Scripts\python`。Anaconda 环境的 anthropic/openai 包版本不对会崩，不许用系统 Python 跑。
2. 配置全走 `ai-service/.env`（与后端 `.env` 相互独立），键名见 `.env.example`。
3. 向量表 `article_embedding` 由服务启动时自动建；换了 embedding key 后要跑一次 `venv\Scripts\python backfill.py` 回填已公开笔记。
4. 分块/检索参数（`CHUNK_SIZE` / `CHUNK_OVERLAP` / `TOP_K` / `MIN_SCORE`）只在 `.env` 调，不改代码常量。

## 7. 数据库规范

1. 表结构以 `backend/model/db_model.js` 为唯一事实来源：后端启动时自动建库 `aicreator`、建表、做结构自检（老库缺字段/索引/字符集自动补齐）。**不写手工迁移 SQL**（`backend/sql/` 只是历史留档）。
2. 表名/字段名 snake_case；字符集 utf8mb4（支持 emoji 和生僻字）。
3. 业务数据删除优先软删除/状态标记；物理删除只用于测试数据清理。

## 8. 安全红线（不可违反）

1. **真数据原则**：页面上出现的每一条内容、每一个数字都必须来自数据库或接口返回，**前端代码里禁止写死演示数据**。
2. **密钥三不**：不写进代码、不写进文档、不贴进聊天记录/截图。`.env` 已被 `.gitignore` 排除，文档和示例只写键名不写值（`.env.example` 全部留空）。
3. **e2e 测试只用临时注册的测试账号**，跑完自动删除；绝不动库里的现有账号——**特别禁止登录账号 11**（那是真实用户账号）。demo / taotao 等联调账号对测试只读。
4. **越权零容忍**：任何"改别人的东西"的路径都必须被拦在服务端，返回 403；不能只在前端藏按钮。
5. 管理员密码只存在数据库（bcrypt 哈希），不落任何文档。

## 9. Git 规范

1. 当前阶段仓库**仅本地，不推送远端**。
2. 提交信息格式：`<type>: <中文描述>`，type 取 `feat`（新功能）/ `fix`（修 bug）/ `refactor`（重构）/ `docs`（文档）/ `test`（测试）/ `chore`（杂项）。例：`feat: 笔记版本历史回滚`。
3. `.env`、`node_modules/`、`dist/`、`venv/`、e2e 报告产物一律不入库（`.gitignore` 已配好，不要绕过）。
4. 一次提交只做一件事；动表结构的提交要在描述里写明。

## 10. 提交前自检清单

按顺序过一遍，全绿才许提交：

```bash
# 1. 后端接口测试（54 条，需要先起 MySQL）
cd backend && npm test

# 2. 前端单元测试（16 条）
cd frontend && npm test

# 3. AI 服务单元测试（9 条）
cd ai-service && venv\Scripts\python -m pytest test_rag.py

# 4. 前端类型检查 + 构建
cd frontend && npm run build

# 5. e2e（40 条，需先起 backend + frontend）
npm run test:e2e   # 项目根目录
```

判定标准：

- 四套测试全过；e2e 过程中浏览器 console 出现 error 也算失败（见 `tests/README.md`）。
- 页面没有新增写死的演示数据；没有新增密钥硬编码。

## 11. 常见问题速查

| 症状 | 原因与解法 |
| --- | --- |
| 脚本连 `127.0.0.1:5173` 被拒 | Vite 开发服务器只绑 IPv6，脚本里用 `localhost:5173`（浏览器访问不受影响） |
| `npm install` 卡住/超时 | 本机 npm 代理配置有问题，加 `--registry=https://registry.npmmirror.com` 直连国内镜像 |
| 智谱识别报 429/403 | 走 Coding Plan 通道的 key 与 Codex/Hermes 不一致，核对 `backend/.env` 的 `ZHIPU_API_KEY` |
| AI 问答不带来源 | embedding key 失效（401），换 `ai-service/.env` 的 `EMBEDDING_API_KEY` 后重启并跑 `backfill.py` |
| 启动报端口占用 | 3001/3002/5173 被旧进程占着，找到 PID 杀掉再起 |
