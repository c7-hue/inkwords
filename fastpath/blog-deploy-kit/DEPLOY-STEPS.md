# 墨语 fastpath 生产部署（服务器执行）

> 现役入口仍是 `/www/AI-BlogHub` 和 `bloghub-*` 容器/卷，这些是历史运行时标识，不随 GitHub 仓库改名为 `inkwords` 而调整。
> 日常部署由 GitHub Actions 完成；本文件用于人工核查和故障恢复。**数据库导入、上传目录替换属于一次性维护操作，不在日常部署中执行。**

## 1. 前置检查

```bash
cd /www/AI-BlogHub
git status --short
git remote -v

# 密钥只存在服务器，不进仓库；不要 cat 到公开日志
cd fastpath/blog-deploy-kit
test -s .env
test -s frontend-static/homepage/index.html
test -s /www/certs/zzlabai.top.pem
test -s /www/certs/blog.zzlabai.top.pem
test -s /www/certs/edu.zzlabai.top.pem
docker network inspect bloghub-shared >/dev/null
```

当前 Compose 管理四个服务：`frontend`、`backend`、`ai-service`、`db`。MySQL 还通过 `bloghub-shared` 为智途提供数据库，**不要执行 `down -v`、删除卷或用仓库根目录 Compose 替换生产环境**。

## 2. 拉取代码并预先构建镜像

```bash
set -e
cd /www/AI-BlogHub
git pull --ff-only

docker build -t ai-bloghub-backend:latest ./backend
docker compose -f fastpath/blog-deploy-kit/docker-compose.server.yml build ai-service
```

前端 dist 通常由 Actions 云端构建后上传到 `frontend-static/dist`。人工部署时需先确认其中存在新构建的 `index.html`，不能用旧产物冒充新版本。

```bash
cd /www/AI-BlogHub/fastpath/blog-deploy-kit
test -s frontend-static/dist/index.html
test -s frontend-static/homepage/index.html
docker compose -f docker-compose.server.yml build frontend
```

## 3. 构建全部成功后切换容器

```bash
cd /www/AI-BlogHub/fastpath/blog-deploy-kit
docker compose -f docker-compose.server.yml up -d ai-service
docker compose -f docker-compose.server.yml up -d backend
docker compose -f docker-compose.server.yml up -d frontend
```

这些命令不主动重建 `db`。MySQL 数据、`backend_data` 上传文件和 `bloghub-shared` 网络都应保留。

## 4. 健康检查

```bash
docker compose -f docker-compose.server.yml ps
docker exec bloghub-frontend wget -qO- http://ai-service:3002/health
docker exec bloghub-frontend wget -qO- http://backend:3001/

docker logs bloghub-ai --tail 30
docker logs bloghub-backend --tail 30
```

浏览器回归：

- `https://blog.zzlabai.top`：墨语页面、登录、笔记、社区和图片
- `https://zzlabai.top`：个人主页不受影响
- `https://edu.zzlabai.top`：智途不受影响
- `http://zzlabai.top`：自动 301 跳转 HTTPS

## 5. 数据维护边界

- `aicreator` 的 dump 导入和 `backend_data` 素材替换只能在备份后单独执行，**不得加入 `deploy.yml`**。
- `backend/model/db.js` 启动时会自动建表、补列、补索引和转换字符集，指向任何已有数据库前都要先备份。
- 数据库备份不包含上传文件；上传目录备份也不包含 MySQL 数据，两者必须配套保存。
- 回滚优先使用 `pre-inkwords` 代码标签、旧镜像标签和旧数据备份，不通过删除新库或 Docker 卷来恢复。
