# 墨语 · 部署文档

> 本文档覆盖「墨语」从零到跑起来的全部步骤：本机开发部署、Docker 一键部署、生产部署建议、备份与故障排查。
> 前置阅读：项目总览 [README.md](../README.md)；环境变量键名以各服务的 `.env.example` 为准。

## 1. 架构与端口

```
浏览器 ──(开发)──▶ 前端 Vite  dev server   :5173 ──直连──▶ 后端 Express   :3001 ──▶ MySQL :3306
浏览器 ──(生产)──▶ Nginx :80/443 ──静态文件 + /api 反代──▶ 后端 Express   :3001 ──▶ MySQL :3306
                                                                    │
                                                        AI 微服务 FastAPI :3002（RAG 问答，可选）
```

- 后端、AI 服务各自连同一个 MySQL 库 `aicreator`，互不依赖对方的进程。
- ai-service 不启动时，后端其余功能正常，仅 RAG 问答不可用（会提示「不可达」）。

## 2. 环境要求

| 依赖 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | >= 22 | 后端、前端 |
| MySQL | 8.0 | 字符集 utf8mb4（docker 方式已内置） |
| Python | 3.12+ | 仅 ai-service；依赖清单 `ai-service/requirements.txt` |
| Docker / Docker Compose | 任意近期版本 | 仅 docker 部署方式需要 |

## 3. 方式一：本机开发部署

### 3.1 准备数据库

只要有一个能连上的 MySQL 8.0 即可，**不用手工建库建表**：

```bash
mysql -uroot -p -e "SELECT VERSION();"
```

后端首次启动会自动建库 `aicreator`、建 15 张业务表并做结构自检；向量表 `article_embedding` 由 ai-service 启动时自建。全新部署库为空——**第一个注册的账号自动成为管理员**（`role=1`），之后注册的都是普通用户。

### 3.2 配置后端环境变量

复制 `backend/.env.example` 为 `backend/.env`，按需填写（所有键都可以留空走默认，但生产环境必须改 `JWT_SECRET` 和数据库密码）：

| 键名 | 必填 | 说明 |
| --- | --- | --- |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | AI 功能必填 | 对话大模型三参数（OpenAI 兼容协议，厂商可插拔：DeepSeek / Kimi / Qwen / GLM…）。不配则回落旧的 `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` |
| `ZHIPU_API_KEY` | 截图识别必填 | 智谱密钥，数据档案截图识别用；`ZHIPU_MODEL` 可覆盖模型（默认 `glm-5.3-flash`） |
| `JWT_SECRET` | 生产必填 | JWT 签名密钥，随机长字符串 |
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | 按需 | 默认 `localhost` / `root` / `123456` / `aicreator` |
| `AI_SERVICE_URL` | 按需 | 默认 `http://127.0.0.1:3002` |

> ⚠️ `.env` 不入 Git、不写进任何文档与聊天记录。

### 3.3 配置 AI 服务环境变量（可选）

复制 `ai-service/.env.example` 为 `ai-service/.env`：

| 键名 | 说明 |
| --- | --- |
| `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | 与后端同一个库 |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` | RAG 问答的对话模型 |
| `EMBEDDING_API_KEY` / `EMBEDDING_MODEL` | 向量嵌入（硅基流动）；无效时检索退化为通用回答（不报错） |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` / `TOP_K` / `MIN_SCORE` | 分块与检索参数，有默认值 |
| `AI_SERVICE_PORT` | 默认 3002 |

首次安装依赖（Windows）：

```bash
cd ai-service
python -m venv venv
venv\Scripts\python -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
```

### 3.4 启动（三个终端，顺序不限，建议按此顺序）

```bash
# 终端 1：后端（端口 3001）
cd backend
npm install
node blog.js            # 开发期可用 npm run dev（nodemon 热重载）

# 终端 2：AI 微服务（端口 3002，可选）
cd ai-service
venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 3002

# 终端 3：前端（端口 5173）
cd frontend
npm install
npm run dev
```

### 3.5 验证

| 检查 | 期望 |
| --- | --- |
| 浏览器开 `http://localhost:5173` | 看到墨语首页信息流 |
| 注册第一个账号并登录 | 自动成为管理员，左侧出现管理后台入口 `/admin` |
| 后端日志 | 无建表报错；调用 AI 接口时无 401 |
| `http://localhost:3002/docs` | FastAPI 自带接口页（ai-service 起来了） |

> 注意：脚本/命令行访问前端要用 `localhost:5173`，Vite dev server 只绑 IPv6，`127.0.0.1:5173` 会拒连（浏览器不受影响）。

## 4. 方式二：Docker Compose 一键部署

项目根自带 `docker-compose.yml`（前端 Nginx + 后端 Node + AI 服务 + MySQL 8.0 四容器）。

### 4.1 准备 .env

在项目根（与 `docker-compose.yml` 同目录）创建 `.env`：

```ini
MYSQL_ROOT_PASSWORD=换成强密码
DEEPSEEK_API_KEY=对话模型key
DEEPSEEK_MODEL=deepseek-chat
ZHIPU_API_KEY=智谱key
JWT_SECRET=随机长字符串
EMBEDDING_API_KEY=向量key（不配则RAG检索不可用，服务照常启动）
```

### 4.2 构建并启动

```bash
docker compose up -d --build
```

- 容器名：`bloghub-frontend` / `bloghub-backend` / `bloghub-ai` / `bloghub-db`。
- 数据持久化：MySQL 数据卷 `mysql_data`、上传图片卷 `backend_data`——删容器不丢数据。
- MySQL **不暴露宿主机端口**，只在容器内网互访（`DB_HOST=db`）。
- 后端依赖 MySQL 就绪，前几次自动重启属正常（`restart: unless-stopped` 会拉起）。
- 宿主机 80 被占用时，把 compose 里前端端口改为 `"8080:80"`，访问 `http://服务器IP:8080`。

### 4.3 常用运维命令

```bash
docker compose ps              # 看四个容器状态
docker compose logs -f backend # 跟后端日志
docker compose restart backend # 改完 .env 后重启对应服务
docker compose down            # 全停（数据卷保留）
docker compose up -d --build backend   # 只重建某个服务
```

## 5. 生产部署建议（本机方式上云）

1. **前端**：`cd frontend && npm run build` 出 `dist/`，交给 Nginx 托管；`/api` 反代到后端 `127.0.0.1:3001`，`/files` 反代到后端上传目录。
2. **后端**：用 PM2 守护——`pm2 start blog.js --name moyu-backend`，开机自启 `pm2 startup && pm2 save`。
3. **ai-service**：`pm2 start` 或 systemd 托管 uvicorn，同上。
4. **MySQL**：生产库密码必须强密码；`JWT_SECRET` 用 `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` 生成。
5. **HTTPS**：证书放 `/www/certs`（compose 已挂卷）或 Nginx 配置 ssl；443 入方向放行。
6. **防火墙**：对外只开 80/443；3001/3002/3306 全部留在内网。

## 6. 备份与恢复

```bash
# 备份数据库（本机方式）
mysqldump -uroot -p aicreator > aicreator_备份日期.sql

# 备份数据库（docker 方式）
docker exec bloghub-db mysqldump -uroot -p你的密码 aicreator > aicreator_备份日期.sql

# 备份上传的图片
# 本机：直接打包 backend/data/files/
# docker：docker run --rm -v 项目根_backend_data:/data -v %cd%:/bak alpine tar czf /bak/files_备份日期.tar.gz -C /data .

# 恢复
mysql -uroot -p aicreator < aicreator_备份日期.sql   # 库需先存在，后端启动会自动建
```

建议至少每周备份一次数据库 + 上传目录；两处缺一，恢复后图片会 404。

## 7. 故障排查速查表

| 症状 | 排查 |
| --- | --- |
| 后端启动报 `ECONNREFUSED 3306` | MySQL 没起，或 `.env` 的 `DB_HOST/DB_USER/DB_PASSWORD` 不对 |
| 页面能开但接口全 401 | `JWT_SECRET` 换过导致旧 token 失效——重新登录即可 |
| AI 接口报 401/余额不足 | `LLM_API_KEY`（或回落的 `DEEPSEEK_API_KEY`）失效/欠费，换 key 重启 backend |
| 截图识别 429/403 | 智谱 key 套餐问题；确认 `ZHIPU_API_KEY` 与 Coding Plan 通道一致 |
| AI 问答回答不带来源 | `EMBEDDING_API_KEY` 失效（401）→ 换 key 重启 ai-service，跑 `venv\Scripts\python backfill.py` 回填索引 |
| 前端白屏、网络面板全 failed | 后端没起；或生产环境 Nginx 的 `/api` 反代没配 |
| 图片 404 | 上传目录丢了（见第 6 节备份）；或 `/files` 反代没指对 |
| docker 后端反复重启 | 前几次正常（等 MySQL 就绪）；一直起不来则 `docker compose logs db` 看数据库 |
| 3001/3002/5173 被占用 | `netstat -ano \| findstr :端口` 找 PID 后结束旧进程 |
