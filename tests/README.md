# 测试说明

项目有四套自动化功能测试 + 安全测试 + 性能测试 + AI 真机联调，按「测的是哪一层」放在各自的工程目录里：

- **单元 / 接口测试跟着源码工程走**——和被测代码在同一个 package 里，后端的在 `backend/test/`，前端的在 `frontend/test/`，AI 服务的在 `ai-service/`，各自一条命令即可运行。
- **跨工程的页面级测试放在仓库根目录的 `tests/`**——它要同时用到前端和后端，不属于任何一边。

| 测试 | 位置 | 运行方式 | 运行前要先启动 | 会不会动库里的数据 |
| --- | --- | --- | --- | --- |
| 后端接口测试（含安全） | `backend/test/*.test.js` | `cd backend` → `npm test` | 后端（3001）+ MySQL（`ai.test.js` 两个都不需要） | 只用临时注册的测试账号，跑完删除 |
| 前端单元测试 | `frontend/test/*.test.mjs` | `cd frontend` → `npm test` | 不需要 | 不连库 |
| AI 服务单元测试 | `ai-service/test_rag.py` | `cd ai-service` → `venv\Scripts\python -m pytest test_rag.py` | 不需要 | 不连库 |
| 页面级 e2e（含 XSS 安全） | `tests/e2e/*.spec.js` | 项目根目录 → `npm run test:e2e` | 后端（3001）+ 前端（5173）+ MySQL | 只用临时注册的测试账号，跑完删除 |
| 接口负载测试 | `tests/perf/run-perf.js` | 项目根目录 → `node tests/perf/run-perf.js`（`--quick` 快速档） | 后端（3001）+ MySQL | 临时压测账号，跑完删除 |
| 页面加载性能 | `tests/perf/page-timing.js` | 项目根目录 → `node tests/perf/page-timing.js` | 前端（5173）+ 后端（3001） | 只读 demo 账号，不写 |
| AI 真机联调（花钱，勿日常跑） | `tests/ai-live/run-live.js` | 项目根目录 → `node tests/ai-live/run-live.js` | 后端（3001）+ ai-service（3002）+ MySQL | 临时账号跑完删除；真实调用大模型 |

三套 Node 测试都基于 Node.js 自带的 `node:test`（e2e 另外用 Playwright 驱动浏览器），不需要额外装测试框架。

## 一、后端接口测试（93 个，含安全 13 个 / 边界值 9 个 / 状态机 2 个 / 并发幂等 4 个）

```bash
cd backend
npm test            # 等价于 node --test --test-concurrency=1 test/*.test.js
```

除 `ai.test.js` 外，都是针对**已经在运行的后端**发真实 HTTP 请求（默认 `http://127.0.0.1:3001`，可用环境变量 `BACKEND_URL` 换地址），并直接查库核对结果。

| 文件 | 覆盖内容 |
| --- | --- |
| `auth.test.js` | 注册参数校验、注册 → 登录 → 取资料的链路、token 缺失 / 伪造 / 篡改一律 401、修改资料、封禁后不能登录 |
| `content.test.js` | 笔记新建 / 修改 / 删除、分组与标签、随笔、文件上传（类型 / 大小限制、物理文件清理）、总览数字 |
| `community.test.js` | 信息流与关注流的可见范围、点赞 / 收藏 / 关注的 toggle 与计数、两层评论、版本历史与回滚、私密笔记、私信、账号档案 |
| `admin.test.js` | 审核通过与驳回（必须填理由）、用户列表、平台统计、访问埋点聚合 |
| `ownership.test.js` | 多用户越权：别人创作的「取 / 改 / 删」一律 403，管理员可管理全部内容 |
| `schema.test.js` | 表结构：表 / 字段 / 索引齐全、字符集统一、唯一约束生效 |
| `ai.test.js` | AI 对话接口的分流规则（不连库、不连真实的 ai-service 和大模型——在本机起两个临时假服务顶替，看请求被分到哪条路）：普通问答走 RAG 且带来源、创作类请求 `rag:false` 跳过 RAG、流式接口事件透传、ai-service 连不上时降级、空消息 400、大模型接口报错时返回可展示的提示 |
| `security.test.js` | 安全测试：SQL 注入（登录/注册/搜索/详情 id 载荷）、密码 bcrypt 存储核验、XSS 载荷存储行为、上传类型白名单（html/svg/js/php/exe 拒收） |
| `security2.test.js` | OWASP 补充：JWT alg=none 算法混淆、弱密钥伪造、响应敏感字段泄露检查、/files 目录遍历、安全响应头、AI 接口未授权 401 |
| `boundary.test.js` | 边界值专项：账号/密码/昵称/笔记标题/随笔标题/评论/私信/分组名的列宽临界值 ±1，分页边界 |
| `state.test.js` | 笔记状态机全生命周期：草稿→待审→通过→驳回→再编辑→再送审→删除，以及非法状态迁移防护 |
| `idempotent.test.js` | 并发幂等：狂点赞/狂收藏不产生重复数据、同名并行注册最多成功一个、重复评论的语义 |

公共工具在 `backend/test/helpers.js`（发请求、注册测试账号、查库、清理）。

> 真实的 ai-service 和大模型要花钱、要联网、每次回答都不一样，不适合放进自动化测试。实机联调 AI 用的是另外的一次性脚本，不在这个目录里。

## 二、前端单元测试（16 个）

```bash
cd frontend
npm test            # 等价于 node --experimental-strip-types test/all.test.mjs
```

只测不依赖浏览器的纯函数：登录态的读取与清理（`utils/auth.ts`）、AI 文本处理的几个函数（`utils/aiText.ts`：元信息解析、生成结果里取标题 / 摘要、HTML 转义、文本差异）、笔记版本历史的去重与条数上限（`utils/versionHistory.ts`）。

## 三、AI 服务单元测试（9 个）

```bash
cd ai-service
venv\Scripts\python -m pytest test_rag.py
```

RAG 里的纯函数：HTML 清洗、滑动窗口分块、余弦相似度、提示词拼装（带资料来源 / 无资料时拒答 / 保留最近对话）。不连数据库和网络。

## 四、页面级 e2e 测试（51 个，含存储型 XSS 2 个 / 兼容性 3 个 / 无障碍 2 个）

```bash
# 1) 先把后端和前端跑起来
cd backend && node blog.js
cd frontend && npm run dev

# 2) 回到项目根目录执行
npm run test:e2e         # 无头模式跑全部用例
npm run test:e2e:ui      # 或者用 Playwright 的界面挑着跑、看每一步的截图
```

用 Playwright 驱动**系统自带的 Edge**（不用另外下载浏览器），以 1600×1000 视口真实打开页面、点按钮、填表单，再断言页面上看到的内容。配置在 `playwright.config.js`，用例在 `tests/e2e/`：

| 文件 | 覆盖内容 |
| --- | --- |
| `auth.spec.js` | 未登录访问受保护页面跳登录页并记住原目标、登录页不发需要登录态的请求、密码错误 / 用户不存在的提示、登录成功后的跳转、退出后清登录态、普通用户进不了后台、页面注册 |
| `content.spec.js` | 本地文件上传 / 删除；写笔记从空提交被拦 → 发布 → 待审核 → 编辑 → 删除的完整流程；三个编辑页能打开；AI 创作助手生成标题 → 回填表单（流式接口用 Playwright 拦下来回固定结果，不真的调大模型） |
| `community.spec.js` | 审核 → 信息流 → 点赞 / 收藏 / 评论的全链路；关注 / 取关在三处（主页、关注列表、设置页统计）一致；私信未读数、已读、回复 |
| `admin.spec.js` | 后台搜索用户、封禁（无法登录）与解封；驳回必须填理由，作者能看到理由，被驳回的笔记不公开 |
| `layout.spec.js` | 排版回归：列表卡片等宽且整行居中、空状态居中、页脚贴底且是墨语自己的文案、页面不横向滚动、左侧菜单每个入口都能打开、页面列出的就是库里的内容 |
| `security.spec.js` | 存储型 XSS 页面级验证：攻击者走接口提交带 `<img onerror>` 载荷的笔记，详情页渲染不应执行（2026-12-15 曾借此发现 v-html 直渲染漏洞，已用 DOMPurify 修复）；标题载荷在信息流卡片上只显示为文本 |
| `compat.spec.js` | 兼容性：375px 手机视口横向滚动检查（当前为已知缺陷，用 test.fail 登记在案，修复后自动提醒移除）、慢 3G 网络（400kbps/2000msRTT）下登录页可用性 |
| `a11y.spec.js` | 无障碍：axe-core 扫官网首页/登录页/信息流，critical 级问题判失败（信息流头像缺 alt 曾触发，已用装饰图指令修复） |

辅助代码在 `tests/e2e/lib/`：`backend.js`（走接口登录 / 注册测试账号）、`layout.js`（排版断言）、`fixture.js`（每个用例跑完检查控制台没有报错、没有 5xx）。

### e2e 测试对数据的要求

- **不会动现有数据**：所有操作都用临时注册的测试账号（用户名形如 `e2e_xxx`），`global-teardown` 在整套跑完后把它们和它们产生的内容整个删掉；测试期间产生的页面访问记录（`record` 表）也一并回滚，库和跑之前一样。
- **会以「只读」身份登录几个联调账号**（`demo`、`taotao`，密码 `123456`，见 `tests/e2e/lib/backend.js` 的 `SEED_PASSWORD`），目的是验证「有内容的页面」排版正确。只读它们的内容，不增不改；如果改了这些账号的密码，对应用例会在登录这一步失败。
- **页面上的控制台报错也算失败**：用例通过断言但页面有未捕获异常、控制台 error 或接口 5xx，同样判失败（少数预期内的除外，比如用户不存在时后端返回的 401）。

### 看失败原因

跑完后根目录会生成两个目录（已加入 `.gitignore`）：

- `playwright-report/`：HTML 报告，直接打开 `playwright-report/index.html`。
- `test-results/`：每个失败用例的截图、页面快照（`error-context.md`）和操作录像（`trace.zip`，用 `npx playwright show-trace <文件>` 查看）。

## 五、性能测试

### 接口负载（autocannon）

```bash
node tests/perf/run-perf.js          # 6 个核心接口 × 10/50/100 并发 × 10 秒
node tests/perf/run-perf.js --quick  # 快速档：10/50 两档 × 5 秒
```

覆盖接口：官网统计/精选、信息流、笔记详情、创作总览、登录。报告落在 `tests/perf/results/<时间戳>/report.md`。

注意：**登录接口必须排最后测**——bcrypt 验密是 CPU 密集操作，高并发压完后服务端还有几十秒的积压请求在消化，不隔开会把下一个接口的数据全污染（2026-12-15 实测踩过）。

### 页面加载性能（Playwright + Performance API）

```bash
node tests/perf/page-timing.js       # 官网/登录/信息流等 7 个页面，每页 3 次取中位数
```

产出 FCP（首次内容绘制）、DOM 就绪、完全加载、资源请求数、传输体积，报告在 `tests/perf/results/<时间戳>/page-timing.md`。

### 阶梯加压 / 大数据量 / 浸泡

```bash
$env:PERF_LEVELS="10,50,100,200,400"; node tests/perf/run-perf.js   # 阶梯加压找拐点
node tests/perf/mass-data2.js     # 1 万笔记 + 5 万评论下的 SQL 级耗时（跑完自动清干净）
node tests/perf/soak.js           # 50 并发浸泡 10 分钟 + 后端内存采样（查内存泄漏）
```

## 六、AI 真机联调（会产生真实模型调用费用）

自动化回归里的 AI 用例全部是 mock（真大模型要花钱、结果不确定）。真机抽样用：

```bash
# 先启动 ai-service：cd ai-service && venv\Scripts\python -m uvicorn main:app --port 3002
node tests/ai-live/run-live.js
```

覆盖 RAG 检索问答（要求带资料来源）、创作类直答、SSE 流式三条链路，记录在 `tests/ai-live/record-<时间戳>.md`。
