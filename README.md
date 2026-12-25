# 知序 · 课程笔记整理与练习系统

毕业设计题目：**基于 Spring Boot 和 React 的课程笔记整理与练习系统设计与实现**。

面向学生个人学习场景，将 Markdown 笔记、PDF 课件、思维导图、练习题和基于个人资料的智能问答整合到一个学习空间。后端使用 Spring Boot 与 Spring AI，前端使用 React 与 TypeScript。

## 主要功能

- **笔记管理**：Markdown 编辑、搜索与排序、标题修改、草稿暂存与恢复、版本冲突保护、快捷键保存和导出。
- **双模式导图**：Markmap 本地快速生成；React Flow＋ELK 支持 AI 归纳、增量同步、节点编辑与手动布局。
- **练习与复习**：按导图节点生成单选题、简答题，支持题目确认、题目记录与复习测试。AI 初稿需要核对。
- **PDF 导入**：使用 PDFBox 提取文本，检查文件头、大小、页数与空白页比例，生成可编辑的 Markdown 草稿。
- **学习助手**：通过只读工具检索个人笔记、导图、题目与长期记忆，流式回答并标注证据来源。
- **长期记忆**：记录学习偏好、目标、薄弱点等信息，支持语义去重、跨会话注入与长对话摘要。
- **个人模型设置**：每个账号可配置一个 OpenAI 兼容聊天模型，测试连接、保存加密密钥，并查看模型用量。
- **工程支持**：用户数据隔离、JWT/JWE、Flyway 迁移、乐观锁、MQ＋Outbox、SSE、限流与 Prometheus 指标。

以下截图于 **2026-12-25 使用 ego 浏览器从本地运行的当前版本实拍**，展示验收账号的演示笔记与实际调用记录。点击图片可查看大图。

![当前版本的笔记记录页面](docs/ui-shots/2026-12-25/notes.png)

| 学习助手演示 | 题目演示 |
| --- | --- |
| ![当前版本学习助手及已保存的对话](docs/ui-shots/2026-12-25/ai.png) | ![当前版本题目记录与答案解析](docs/ui-shots/2026-12-25/questions.png) |

## 两种导图怎么选

在学习工作台点击「生成思维导图」，可先查看说明，再选择生成方式。

| 对比 | Markmap 快速导图 | AI 归纳 · 可编辑导图 |
| --- | --- | --- |
| 渲染方式 | Markmap | React Flow＋ELK |
| 内容处理 | 标题、列表生成分支；普通段落保留为节点备注 | 标题、列表按规则处理；普通段落由 AI 提炼为知识要点 |
| 速度 | 浏览器本地解析，通常更快；大文档仍需布局时间 | 需等待模型与布局，长文通常更慢 |
| 编辑方式 | 修改左侧笔记后自动更新，包含未保存的草稿 | 可增删节点、改名、编辑摘要、拖拽并保存布局 |
| Token | 生成、查看与导出不调用模型 | AI 归纳时消耗；纯标题、列表可无需调用模型；手动编辑、布局、导出不额外调用模型 |
| 适用场景 | 浏览笔记结构、大纲整理、课堂展示 | 提炼知识点、手动整理、后续按节点出题 |

Markmap 页面固定展示当前笔记，不提供内容来源下拉框。若想把已经整理好的 AI 节点保存为 Markmap HTML，可在可编辑导图中使用「导出 Markmap」，无需再次调用模型。

HTML 导出内嵌客户端，文字导图可离线缩放与折叠；外部图片、链接仍取决于对应资源。Markmap 的 SVG 导出保留当前画面，可编辑导图另支持展开全部节点后导出 SVG。

生成练习题会另外调用模型，当前仍基于后端可编辑导图的节点。只有 Markmap 预览时，需要先生成可编辑导图，才能按节点出题。详见：[思维导图双模式](docs/思维导图双模式.md)。

| 可编辑导图 · React Flow＋ELK | Markmap · 当前笔记结构 |
| --- | --- |
| ![可编辑导图的章节展开与自动布局](docs/ui-shots/2026-12-25/mindmap-flow.png) | ![Markmap 本地导图与零 Token 提示](docs/ui-shots/2026-12-25/mindmap-markmap.png) |

<details>
<summary>查看生成方式选择界面</summary>

![两种导图模式的速度、编辑能力与用量说明](docs/ui-shots/2026-12-25/mindmap-modes.png)

</details>

## 个人模型与用量

登录后进入「设置 → 模型设置」，填写服务名称、协议、API 地址、模型名称和 API Key。连接测试成功后再保存；测试本身也会调用模型并消耗 Token。

- 当前支持 **OpenAI 兼容 Chat Completions** 协议；未实现 Anthropic 原生 Messages 或 OpenAI Responses。
- 个人设置支持标准地址（如 `https://api.openai.com/v1`）和自定义路径（如 `https://ark.cn-beijing.volces.com/api/coding/v3`），后端追加 `/chat/completions`。
- API Key 使用 AES-256-GCM 加密保存，接口只返回星号；再次保存时留空表示保留，修改 API 地址时需重新填写密钥。
- 个人模型用于助手、导图归纳、出题、会话摘要、记忆合并等流程；关闭个人模型后使用系统默认模型。
- 用量页面提供最近 7、30、90 天的调用次数、成功/失败、输入输出 Token、平均耗时与明细。Token 以服务商返回的 usage 为准，缺失时显示未返回。
- 费用按选填的人民币/百万 Token 单价估算，不等于服务商账单；一项业务任务可能拆成多次模型调用。
- Embedding 仍由系统统一配置，个人聊天模型设置不会替换向量模型或重建索引。

部署时必须设置独立的 `MODEL_SETTINGS_ENCRYPTION_KEY` 才能保存个人密钥。详见：[个人模型设置与用量统计](docs/个人模型设置与用量统计.md)。

| 个人模型设置 · 密钥脱敏 | 模型用量 · 实际调用记录 |
| --- | --- |
| ![个人模型协议、地址、名称与密钥设置](docs/ui-shots/2026-12-25/model-settings.png) | ![调用次数、输入输出 Token 和调用明细](docs/ui-shots/2026-12-25/model-usage.png) |

## 架构与可靠性

```mermaid
flowchart LR
    U[React 浏览器应用] --> M[Markmap 本地解析与布局]
    U --> A[Spring Boot API]
    A --> PG[(PostgreSQL)]
    A --> Q[(Qdrant)]
    A --> R[(Redis)]
    A --> MQ[(RabbitMQ / Outbox)]
    A --> LLM[个人或系统聊天模型]
    A --> E[系统 Embedding 服务]
```

- **可编辑导图同步**：Markdown 解析 → 块级差异 → 规则操作 → 必要时 AI 归纳 → 校验 → 预览与动画 → 发布。失败不覆盖原图。
- **长文本恢复**：按段落分批，遇到截断或 JSON 解析失败自动缩小批次，并在上限内增加输出预算；持续失败时保留已发布图。
- **节点预算**：深度裁剪与节点折叠控制新增节点数量，超出预算的内容保留在父节点摘要中。
- **助手检索**：意图路由、工具调用、证据收集、流式回答与引用检查；工具从服务端认证上下文读取用户身份。
- **异步处理**：同步、出题、摘要和向量索引使用任务状态与重试机制；可配置 RabbitMQ＋Outbox，关闭 MQ 时使用本地异步兜底。

导图初次输出额度由 `AI_MAX_OUTPUT_TOKENS` 控制，默认 2000；截断后的独立恢复额度由 `AI_MINDMAP_MAX_OUTPUT_TOKENS` 控制，默认 8192，不改变助手的预算。自动恢复可能增加模型调用与用量。

## 技术栈与目录

| 层次 | 技术 |
| --- | --- |
| 后端 | Java 21、Spring Boot 3.4、Spring AI 1.0、Spring Security、Spring Data JPA、Flyway |
| 数据与任务 | PostgreSQL、Qdrant gRPC、Redis、RabbitMQ、Outbox、SSE、虚拟线程 |
| 前端 | React 18、TypeScript、Vite、CodeMirror 6、Zustand、Markmap、React Flow、ELK.js |
| 测试 | JUnit、Mockito、Testcontainers、Vitest、Testing Library |
| 默认 AI 配置 | DeepSeek 聊天模型、阿里云 text-embedding-v3；聊天支持个人 OpenAI 兼容服务 |

```text
mindmap-backend/        Spring Boot 后端、数据库迁移与测试
mindmap-frontend/       React 前端、样式与交互测试
docs/                  设计文档、评测与验收记录
samples/               示例 Markdown
```

## 本地启动

### 1. 准备依赖

- JDK 21、Maven 3.9+、受支持的 Node.js LTS 版本及 npm。
- PostgreSQL 16，提前创建 `aimindmap` 数据库；启动时 Flyway 自动迁移表结构。
- Qdrant，默认使用 gRPC 端口 `6334`，以及可用的 Embedding 服务。
- Redis、RabbitMQ 默认启用；单机开发可分别通过 `APP_CACHE_REDIS_ENABLED=false`、`APP_MQ_ENABLED=false` 关闭。关闭这两项不会移除 PostgreSQL、Qdrant 与 Embedding 的依赖。
- AI 功能需要系统默认聊天模型，或登录后配置个人模型。Markmap 本地转换无需模型密钥，但使用完整应用仍需启动前后端及基础服务。

### 2. 配置并启动后端

下例适用于 PowerShell，请用实际配置替换占位符：

```powershell
cd mindmap-backend

$env:DB_URL = 'jdbc:postgresql://localhost:5432/aimindmap'
$env:DB_USERNAME = 'postgres'
$env:DB_PASSWORD = '<数据库密码>'
$env:EMBEDDING_API_KEY = '<向量服务密钥>'
$env:QDRANT_HOST = '127.0.0.1'
$env:QDRANT_GRPC_PORT = '6334'

# 单机开发可关闭 MQ 与 Redis；启用时请配置对应连接信息。
$env:APP_MQ_ENABLED = 'false'
$env:APP_CACHE_REDIS_ENABLED = 'false'

# 可选：系统默认聊天模型；也可启动后为每个账号配置个人模型。
$env:AI_BASE_URL = 'https://api.deepseek.com'
$env:AI_MODEL = 'deepseek-chat'
$env:AI_API_KEY = '<系统聊天模型密钥>'

# 个人模型加密主密钥：首次生成后保存到部署配置，重启时复用。
# 此处填写 Base64 编码的随机 32 字节密钥，生成方法见下方说明。
$env:MODEL_SETTINGS_ENCRYPTION_KEY = '<已保存的加密主密钥>'

mvn.cmd spring-boot:run
```

首次生成加密主密钥可在 PowerShell 中运行以下命令，将输出妥善保存在部署配置中，不能提交到仓库：

```powershell
$modelKeyBytes = [byte[]]::new(32)
[System.Security.Cryptography.RandomNumberGenerator]::Fill($modelKeyBytes)
[Convert]::ToBase64String($modelKeyBytes)
```

后端默认地址为 `http://localhost:8080`。系统默认 `AI_BASE_URL` 使用服务根地址，默认客户端会追加 `/v1/chat/completions`；自定义完整路径应通过个人模型设置配置。

Embedding 默认连接阿里云兼容接口，使用 `text-embedding-v3`、1024 维。更换 Embedding 模型时需同时检查模型配置、向量维度与集合，已有向量不能直接与不同模型混用。

也可使用本地 `mindmap-backend/config/application.yml` 覆盖默认配置，该目录被 Git 忽略。仓库内的 `src/main/resources/application.yml` 提供默认值与环境变量占位符，不包含实际服务密钥。个人密钥加密主密钥须备份，遗失或更换后旧密文无法解密，需重新填写 API Key；不要每次启动都重新生成。

公网部署前还需替换 `JWT_SECRET`、`EXTERNAL_ID_SALT` 及中间件默认凭据。个人模型接口默认仅允许公网 HTTPS 地址；不要在无隔离的公网环境开启 `MODEL_API_ALLOW_PRIVATE_NETWORK`。

### 3. 启动前端

另开一个终端：

```powershell
cd mindmap-frontend
npm ci
npm run dev
```

访问 `http://localhost:5273`，注册账号后登录。API 通过 `/api` 代理到 `http://localhost:8080`。

后端使用其他端口时，复制 `mindmap-frontend/.env.example` 为 `.env`，设置 `API_PROXY_TARGET` 后重启 Vite。例如：

```text
API_PROXY_TARGET=http://127.0.0.1:18080
```

### 4. 开始使用

1. 新建 Markdown 笔记，或在「笔记记录」导入 PDF。
2. 点击「生成思维导图」，选择 Markmap 快速模式或 AI 归纳的可编辑模式。
3. 需要调用模型时，先在「设置」配置个人模型或使用管理员配置的默认模型。
4. 基于可编辑导图生成练习题，核对题目后进行复习测试。
5. 在「学习助手」中围绕个人资料追问，在「设置 → 模型用量」查看调用记录。

## 测试与验证范围

在仓库根目录运行完整后端测试（需要 Docker 和相关中间件测试环境）：

```powershell
mvn.cmd -f mindmap-backend/pom.xml -B test
```

前端测试与生产构建：

```powershell
cd mindmap-frontend
npm test
npm run build
```

2026-12-25 本轮记录：

- 前端 **26 项测试通过**，TypeScript 与 Vite 生产构建通过。
- 后端可独立测试与专用数据库测试曾有 **1137 项全通过**的运行；提交前复跑时 1 项助手超时边界测试首次失败，单独复跑通过，存在时序波动。该范围不等于完整中间件集成测试。
- 真实火山 `glm-5.4` 已验证模型连接、助手回答、导图归纳及出题；3221 字开题报告在截断后自动恢复，生成并发布 39 个节点，单次验收约 139 秒，不代表固定性能。
- 本轮本机向量服务使用测试替身，未据此宣称真实 Qdrant 检索或完整多实例中间件链路通过。

历史完整环境曾记录 **1154 项通过 / 4 项跳过**，属于此前版本的基线，不作为当前版本全量测试结果。详细命令、专用数据库条件及验证结果见对应文档。

## 评测与已知限制

- 历史 P0 Agent 评测集共 50 条，记录为 50/50 PASS；工具选择 F1 为 0.7921、引用覆盖率 0.4327，两项未达到既定门槛。P1 尚无统一的端到端效果评测结果，不能仅凭机制单测宣称效果达标。
- 历史真实 DeepSeek 宽文档验收生成 200 个节点，将 48 项折叠到摘要中；折叠内容需查看父节点摘要。
- 当前为单 Agent 与只读工具，不支持多 Agent 协作或让模型直接写入业务数据。
- 扫描型 PDF 不提供 OCR；Markmap 不自动归纳正文，AI 生成的要点、题目和回答需要核对。
- 每个账号当前保存一个个人聊天模型；向量模型由系统统一管理。用量统计不是服务商账单，历史未记录的调用不会补记。
- 尚无一键 Docker Compose 或公开在线 Demo；本项目定位为毕业设计，仍需在实际部署环境补充验证。

## 开发与文档

项目使用 Codex / Claude Code 辅助开发，由作者负责需求、架构取舍、审查与验收。数据库结构通过 Flyway 迁移，模型输出在发布前校验，API Key 不以明文提交到代码仓库或写入数据库。

- [个人模型设置与用量统计](docs/个人模型设置与用量统计.md)
- [思维导图双模式](docs/思维导图双模式.md)
- [长文本导图截断修复](docs/长文本导图截断修复.md)
- [界面与交互检查记录](docs/界面与交互检查-20261225.md)
- [系统实施方案 v1.1](docs/AI智能思维导图系统-实施方案-v1.1.md)
- [学习 Agent 综合升级方案](docs/学习Agent综合升级方案-上下文工程与高并发-v1.0.md)
- [P0 总验收记录](docs/P0-总验收记录-20261026.md)
- [P1 总汇报](docs/P1-总汇报-20261028.md)
- [节点预算与折叠方案](docs/思维导图节点预算与折叠实施方案-v1.0.md)
- [节点预算与折叠完成汇报](docs/思维导图节点预算与折叠完成汇报-20261104.md)
- [Agent 评测报告](docs/agent-eval/2026-10-26-final.md)

## License

未指定开源协议。如需引用或二次开发，请先联系作者。
