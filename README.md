# SkillHub

为人类与 AI Agent 提供技能（skill）的浏览、检索、下载与管理。

- **在线静态站点**：https://iamsamyiok.github.io/skillhub/ （GitHub Pages，已上线：浏览/搜索/ZIP 下载/密钥配置生成器）
- **完整版（含管理与 API）**：clone 本仓库后 `node server.js` 自托管

> Pages 由 `.github/workflows/deploy-pages.yml` 自动部署：push 到 main 即自动构建 `docs/` 并发布（workflow 已完成管理员一次性开启）。

---

为人类与 AI Agent 提供技能（skill）的浏览、检索、下载与管理。零 npm 依赖，Node 内置模块实现。

## 启动

```bash
# 启动服务（默认 8000 端口）
cd /workspace/skillhub && node server.js

# 导入/刷新种子技能（工作区现有 skill）
node seeds.js
```

## 人类

- `/` 浏览与搜索技能卡片
- `/skill?id=<id>` 技能详情（SKILL.md 渲染、文件清单、下载）
- `/admin` 管理后台（登录后可新建/编辑/删除技能、生成 Agent 令牌、修改密码）
- 初始账密：`data/initial-credentials.txt`（600 权限，仅存一次；首次登录后请立即改密）

## AI Agent

```text
# 发现
GET /llms.txt                 站点索引（LLM 可读惯例）
GET /skills.txt               全部技能一行一条（含下载地址）

# 检索
GET /api/skills?q=关键词&category=分类

# 详情（含 SKILL.md 全文 body 与文件清单 files）
GET /api/skills/{id}

# 下载（默认 ZIP，Windows 右键即可解压；?format=tgz 得 tar.gz；解压均得到 {id}/ 目录）
GET /api/skills/{id}/download

# 管理（Header: X-API-Token，令牌由 /admin 生成）
POST   /api/skills            { id, category, tags, files: { "SKILL.md": "...", "bin/x.sh": "..." } }
DELETE /api/skills/{id}
```

`files` 必含 `SKILL.md`；frontmatter 的 `name/description/version` 自动成为元数据。
Agent 接入指南页：`/ai`。

## 数据与安全

- 技能存储：`skills/<id>/`（SKILL.md + 附加文件）
- 元数据：`data/meta.json`（分类/标签/下载计数）
- 凭据零明文：密码 scrypt 哈希（`data/auth.json`）、令牌 sha256 哈希（`data/tokens.json`），明文仅首次生成时写入 600 权限的 `data/initial-*.txt`
- 写接口认证：HttpOnly session cookie（人类）或 `X-API-Token`（Agent），二者等效


## Skills Catalog (54 skills)

Every skill is a self-contained folder with `SKILL.md`. Browse the live site: https://iamsamyiok.github.io/skillhub/

```text
# Install as a Claude Code plugin marketplace (all 54 skills):
/plugin marketplace add iamsamyiok/skillhub

# Or download a single skill (zip, extracts to {name}/):
curl -LO https://iamsamyiok.github.io/skillhub/downloads/3d-edit.zip
```

| Skill | Category | Ver | Description |
|---|---|---|---|
| **3d-edit** | 前端开发 | 1.4.0 | 用单文件 HTML + Three.js 程序化生成可交互 3D 场景（城市/滨水/山地/数字孪生/游戏原型/单物体产品图），并对已有场景做确定性局部修改与可视化人工编辑。当用户要"画 3D 城市/场景/三维展示""做个… |
| **agent-file-transfer** | 开发工具 | 1.0.0 | 多台电脑的智能体之间端到端加密传文件——发送端 agent 一条命令建箱上传，配对码经聊天转告，接收端 agent 一条命令下载校验解密落盘。当用户说"把这份文件/目录传给另一台电脑的 agent""帮我接收对端 age… |
| **anysearch** | 网络与搜索 | 3.1.1 | 统一实时搜索引擎技能：通用网页搜索、垂直领域搜索（金融/学术/旅行/法律/代码等 17 个领域，先 get_sub_domains 发现子域再搜索）、并行批量搜索、整页内容提取。内置跨平台 CLI 脚本直接调用公开 HT… |
| **book-to-skill** | 知识转化 | 1.1.0 | 书籍→技能包转化（Book-to-Skill）：把一本书、长文档或章节笔记提炼成符合规范的可复用 SKILL.md 技能包。当用户要求"把这本书变成技能""从文档提取方法论""生成 SKILL.md""把知识转化为工作流… |
| **book-to-skill-oss** | 知识转化 | 1.4.0 | 把整本技术书或文档夹（PDF/EPUB/DOCX/HTML/Markdown/RTF/MOBI）转换成按需加载的结构化 agent 技能包：提取框架、思维模型、原则、技法与反模式，生成分章文件、术语表、模式库与速查表。当… |
| **cad&svg-edit** | 开发工具 | 4.0.1 | 融合「CAD 创建」「SVG 精准编辑」「3D 实体建模」的单一技能。根据用户意图自动路由：从零创建 CAD 图形（优先 CADCraft 真实 CAD 引擎，输出 DXF/SVG/PNG；缺二进制时落回内置 JS 无头… |
| **coding-principles** | 未分类 | 2.1.0 | 生成 Agent 与人类同时好用的程序——面向 MCP/Skill 类双受众工程的核心规范（七条铁律，每条 = Agent 可执行硬规则 + 紧随的人类自然语言说明）：接口双通道输出 Schema+人类备注、日志双通道输… |
| **d2-chart** | 开发工具 | 1.0.0 | D2 图表生成：自然语言转 D2 图表，JSON 中间层防错设计（LLM 产 spec、脚本转换、结构校验 + 编译器验证双层拦截），浏览器本地 WASM 渲染，产单文件离线预览页，可导出 SVG/PNG/PDF。适用于… |
| **doc-router-mcp** | 未分类 | 1.0.0 | 知识库语义路由 MCP server——coding-principles v2.1 的实战参考实现。针对四大社区痛点：P1 工具过载(单入口语义路由, Agent 只见 1 个工具)、P2 输出冗长(双模输出, 默认 … |
| **doc-to-md** | 文档处理 | 1.0.0 | 统一文档转 Markdown 技能：Word(.doc/.docx)/Excel/PPT/PDF/RTF/EPUB/CSV 全格式覆盖，自动降级链路 anydoc(本地Rust,毫秒级) → SiliconFlow OC… |
| **docx** | 文档处理 | 1.0.0 | Word 文档处理技能：创建、读取、编辑、操作 Word 文档（.docx）与模板（.dotx）。支持生成带目录、标题、页码、信头的专业文档，提取与重组内容，插入或替换图片，查找替换，处理修订与批注，以及把报告/备忘录/… |
| **e2e-testing** | 未分类 | 1.0.0 | e2e(tester-army/e2e) AI原生回归测试技能 — 中文界面实测有效, |
| **find-skills** | 开发工具 | 1.0.0 | 帮助用户发现并安装 Agent 技能：当用户问「怎么做 X」「找一个能做 X 的技能」「有没有技能可以…」或想扩展 Agent 能力时使用。适用于用户需要的功能可能已存在为可安装技能的场景。 |
| **firecrawl** | 网络与搜索 | 1.0.0 | 通过 Firecrawl CLI 执行各类实时网页任务：网页搜索、读取与提取页面、收集资料来源、发现站点 URL、批量抓取、整站下载、变更告警，以及需要点击或登录的页面——仅限网页；本地文件请走 firecrawl-pa… |
| **geogpt** | 研究分析 | 1.1.0 | 调用 GeoGPT 科研开发者平台 API 做地理/地质/地球科学研究，提供地学问答、多轮会话、文献知识库检索（公共库/个人库/团队库）、本地论文或报告作为材料的证据增强，以及带文献引用的回答。当用户提出地球科学问题、要… |
| **grilling** | 需求梳理 | 1.0.0 | 拷问式需求访谈（Grilling）：对计划、决策或想法进行多轮穷追式提问压力测试，按轮次展开设计树，每题附推荐答案。当用户想压测自己的方案、梳理需求，或提到 grill/拷问/挑战我的想法 时使用。stress-test… |
| **handoff** | 工作流 | 1.0.0 | Hand off the current work to another AI coding tool (Codex), or resume work that another tool handed off, via … |
| **hybrid-constrained-ml** | 开发工具 | 1.0.0 | 把"规则约束下的机器学习(rcml)白盒先验"与"XGBoost 残差"融合——用同一份声明式配方，冻结你相信正确的结构(符号/膝点/地板/上限)并只训幅度系数，再用 XGBoost 拟合"真实−先验"的残差补抓交互/非… |
| **image-analysis** | 图像理解 | 1.0.1 | 识图理解（图片分析）：描述图片内容、提取图中文字（OCR）、分析页面/设计稿布局、比较图片。当用户给出图片并要求分析、理解、识别、提取文字、描述、总结、审查布局时使用。支持公网图片 URL 与本地图片（先上传）。 |
| **localtunnel-preview** | 开发工具 | 1.0.0 | 通过 localtunnel 将本地 Web 服务暴露为临时公网 URL，5 分钟后自动清理。提供安全防御：端口范围限制、进程隔离、自动回收。适用于需要分享本地项目给他人预览的场景。 |
| **manim-3b1b** | 未分类 | 1.0.0 | 用 Manim（3Blue1Brown 官方动画引擎）制作 3b1b 风格的数学/概念讲解视频，支持中文 + 配音 + 字幕。当用户要求「做 3Blue1Brown 风格动画」「用 manim 做视频」「生成科普/教学动… |
| **mcp-builder** | 开发工具 | 1.0.0 | 创建高质量 MCP（Model Context Protocol）服务器的指南：通过设计良好的工具让大模型与外部服务交互。构建 MCP 服务器集成外部 API 或服务时使用，支持 Python（FastMCP）与 Nod… |
| **mcp-selected-pack** | 未分类 | 1.0.0 | 用户从 100 个精选 MCP 中勾选的 19 项打包——10 项立即可用(npx/uvx 零配置, 已实测可启动) + 9 项需 API 钥的配置模板。含可直接导入 ZCode/Claude 的 mcpServers-… |
| **open2build** | 开发工具 | 0.1.0 | Large-program development by composing open source. Use when the user wants to decompose a program/feature int… |
| **oss-scout** | 研究分析 | 1.0.0 | 智能选型 GitHub 开源项目：自然语言需求 → 搜索 → 深读 → 对比推荐报告。Use when 用户想找开源项目、开源替代品、选型对比、评估某个 repo 是否可用，或提到"站在开源肩膀上""找现成的库/框架/工… |
| **page-visual-review** | 前端开发 | 1.1.0 | 前端界面视觉审查 skill：给网页 URL 或截图，用 AGNES agnes-2.5-flash 识图模型以资深前端 QA 视角全方位审查（美观/结构/可用性/一致性四维评分 + 16 类 LLM 生成页面高频缺陷模… |
| **paper-pipeline** | 学术写作 | 1.0.2 | 证据驱动的学术写作流水线——多源真实检索、[cite:KEY] 逐段引用、三层引用核验、评审团审稿、cited-only 参考文献。Evidence-driven academic writing pipeline. T… |
| **pdf-rust** | 文档处理 | 1.2.1 | ⚡极速 Rust 版 PDF 工具（性能比官方 Python 版快 1.5x~399x，8/8 基准全胜）。纯 Rust PDF 编辑工具集（pdfctl）。当用户需要处理 PDF 时使用：合并、拆分、提取页、删除页、重… |
| **planning-with-files** | 工作流 | 1.0.0 | 面向多步骤 Agent 工作的持久化文件式规划：在磁盘上维护 task_plan.md、findings.md、progress.md 三个文件，生命周期钩子注入选定的项目规划上下文；自动恢复仅读取项目规划文件。适用于需… |
| **pptx** | 文档处理 | 1.0.0 | PowerPoint 处理技能：凡涉及 .pptx 或 .potx 文件（输入、输出或两者）即触发——创建幻灯片、路演稿与演示文稿；读取、解析或提取任意 .pptx/.potx 的文字内容；编辑、修改、更新已有演示；合并… |
| **pre-align** | 需求梳理 | 2.5.0 | 任务前双向对齐——把「用户知道而 AI 不知道」与「AI 知道而用户 不知道」变成共识后再开工。Bidirectional alignment before executing non-trivial tasks. Tr… |
| **program-to-gif** | 视频创作 | 1.0.0 | 把命令行程序/终端演示录制成高质量 GIF（README 配图、文档嵌入）：自包含 demo 脚本 → VHS tape 声明式录制 → ink 帧分析定位内容边界 → gifsicle 裁剪压缩。沉淀了低内存环境下 v… |
| **recorder2skill** | 技能开发 | 1.1.2 | 把一段真实屏幕录制转化为可复用的 Agent 技能。当用户要求录制任务时使用（如「录下我操作的过程」「看我做一遍然后自动化」「把这个变成技能」），支持 Windows 与 Linux；通过 shell 命令驱动内置的 r… |
| **rule-constrained-ml** | 开发工具 | 1.0.0 | 把领域专家的确定性"明规则"(结构+符号+地板+膝点)与少量配对标签数据结合，只训练不确定的幅度系数，产出既精确又数据校准、可读可审计的混合模型。当用户有领域先验/安全约束、样本少、要可解释、不愿纯黑盒或纯规则时使用。触… |
| **searxng-search-mcp** | 未分类 | 1.0.0 | 在 Windows 上部署本机 SearXNG + searxNcrawl MCP 的完整安装包（含全部踩坑修复：PyPI 假包识别、Windows 非法路径解包、pwd stub、JSON 403 白名单）。实测：单查… |
| **show-deploy** | 开发工具 | 1.0.0 | 临时静态站点部署（Show Deploy）：把项目构建产物打包上传到 Show 托管，获得 48 小时自动过期的公网预览 URL，仅需 bash+tar+curl 无需安装 CLI。当用户说 deploy to show… |
| **skill-creator** | 技能开发 | 1.0.0 | 技能创建器（Skill Creator）：从零创建新技能、修改和改进现有技能、运行评估测试（evals）、做技能性能基准分析、优化技能描述的触发准确率。当用户想创建、编辑、优化、评测任何 skill 时使用。create… |
| **skill-updater** | 技能开发 | 0.2.0 | 本地 skill 自进化更新器：基于 AutoSkill（arXiv:2603.01145）官方 SkillEvo 组件（vendored，MIT）。双折回放验收（mutate_dev/promotion_test）、混… |
| **skillmanager** | 开发工具 | 1.0.0 | > |
| **slides-maker** | 文档处理 | 1.0.0 | 制作、重设计、评审演示级幻灯片（.pptx）：科研组会、工作汇报、大会演讲、答辩、教学、网络研讨会均适用。支持有模板（跟随模板风格）或无模板（自动设计干净版式），可从提供的代码/文档/图表取材，也可联网调研并核查事实，中… |
| **srt-whiteboard-animation** | 未分类 | 1.0.0 | 将 SRT 字幕做成暖米黄纸张底的白板手绘动画：读字幕→输出配图策略→确认后生成统一风格线稿→按叙事语义标注分区→预览台调整→渲染 MP4。编排沿用分区遮罩揭示（annotation.json / sequence / … |
| **ste-zh-writing** | 写作工具 | 1.0.0 | 按 STE（简化技术英语）中文落地版生成与改写中文长文档：12 条写作铁律、长文档骨架、术语表纪律，自带 check.js 评分门禁（得分>=90 且 0 错误级才交付）。Use when writing Chinese… |
| **text-to-d2** | 开发工具 | 0.1.2 | 文本转 D2 图表（text-to-d2）：融合语义抽取与视觉交付——从长文本抽取逻辑结构（判断/条件/因果/角色/泳道分组，支持 evidence 溯源），自动映射为 shape 语义化 D2 图表，浏览器本地 WAS… |
| **text-to-diagram** | 开发工具 | 1.3.1 | 把一段自由文本抽取为逻辑图结构化 JSON（nodes/links/groups/graphMeta）。当用户要求把文本转成流程图、因果图、协作图、逻辑图、示意图、时间线，或要求生成图示/画图/梳理流程时使用。Agent… |
| **text-to-image** | 图像生成 | 1.0.0 | 文字转图片（文生图）：把文字描述生成为海报、插画、产品概念图、营销素材、角色场景视觉草案等图片。当用户要求生成图片、画一张图、做海报/插画/配图/封面/壁纸，或提到"文生图""生成图片素材"时使用。有参考图需要修改时应使… |
| **toutiao-mcp** | 未分类 | 1.0.0 | 今日头条内容管理 MCP server——自动登录、图文/微头条发布、数据分析、报告生成。基于 TypeScript + MCP SDK，支持 Cookie 持久化。来源: freedom2022/toutiao-mcp… |
| **typesafe-ai** | 开发工具 | 1.0.0 | Build AI-powered software with TypeSafe: small units of AI intelligence you can use like programming primitive… |
| **unslop** | 写作工具 | 1.0.0 | 去除 AI 写作腔：提供仅审计检测或两遍重写（先诊断后重构）两种流程，编辑、审阅或改写 AI 生成内容使其读起来像人写的。当用户要求「去 AI 味」「拟人化」「修一下 AI 文本」「发布前润色」或文本中存在「让我们深入看… |
| **use-tinyfish** | 网络与搜索 | 1.0.0 | 使用 TinyFish 执行网页搜索、抓取 URL、读取页面、获取最新信息、来源可溯的问答、调研、查文档、看价格与产品页、数据提取、爬取与浏览器自动化。当用户要求搜索、查找、对比、从网页获取信息、总结某个 URL 或自动… |
| **video-producer** | 视频创作 | 1.0.0 | 从分镜板（storyboard.json）批量生产 App 演示/教学视频。五步回路 lint → 配音 → 录制 → 合成 → 质检，设计令牌化字幕/片尾，bgm 自动闪避。适用词：视频、配音、录制、分镜、demo 视… |
| **video-publish** | 视频创作 | 2.1.0 | 为项目/产品制作宣传或解说视频并发布到 B 站，三种模式：①卡片模式（HTML卡片+配音+推镜，零录屏，最快）②录屏模式（Playwright CDP 真实录屏，支持真实 LLM 执行画面）③LLM 一键成稿（一句话主题… |
| **vision-for-dev** | 开发调试 | 1.0.0 | 视觉辅助开发技能：用「识图模型审查 + 像素级测量 + 源码交叉验证」三轨闭环排障 GUI 程序界面问题（豆腐块乱码、按钮重叠、布局错位、黑边阴影、字体渲染等），覆盖交叉编译 + Wine/Xvfb 虚拟显示运行 + 自… |
| **world-generator** | 前端开发 | 1.6.0 | 通用参数化 3D 世界生成器：AI 语义规划 + 程序几何求解，从 JSON 场景计划一键生成单文件 world.html（照片级 CC0 PBR 贴图内嵌、HDRI 实景 IBL、SSAO/SMAA 影视级后处理、圆角… |
| **xlsx** | 文档处理 | 1.0.0 | 电子表格处理技能：凡以表格文件为主要输入或输出的任务即触发——打开、读取、编辑、修复现有 .xlsx/.xlsm/.xltx/.csv/.tsv（加列、算公式、排版、做图、清洗脏数据），从零或从其他数据源新建表格，表格格… |
| **zg-search** | 未分类 | 1.0.0 | zvec-grep(zg) 本地语义检索 — 语义+BM25+rg三合一混合搜索; 已作MCP接入ZCode(zg-search); |

