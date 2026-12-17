---
name: 3d-edit
description: 用单文件 HTML + Three.js 程序化生成可交互 3D 场景（城市/滨水/山地/数字孪生/游戏原型/单物体产品图），并对已有场景做确定性局部修改与可视化人工编辑。当用户要"画 3D 城市/场景/三维展示""做个可交互的 3D 网页""给个小盒子/设备/推车的 3D 图"，或"把塔改红""雾再浓点""楼密一点""改那个"，或"我想自己手动调""给我个能拖的界面"时使用。零美术资产（全代码生成），种子可复现，内置渲染自验证循环、MANIFEST/实体/锚点三级局部编辑层、零依赖人工编辑宿主页、GLB 导出与测量模式、SimReady 物体资产库（2,595 个 CC BY 4.0 真实感 GLB，日常物件先检索复用）。
license: MIT
metadata:
  version: 1.4.0
  category: 前端开发
  tags: [3D, Three.js, 程序化生成, 场景生成, 局部编辑, 参数化, 人工编辑, 数字孪生, WebGL, 资产库, SimReady]
  displayName: 3D Edit — 3D 场景的生成与编辑
  slug: 3d-edit
  summary: 单文件 HTML + Three.js 程序化生成可交互 3D 场景（城市/数字孪生/单物体产品图），对已有场景做确定性局部修改与人工可视化编辑；日常物件可检索复用 SimReady 资产库。
---

# 3D Edit — 3D 场景的生成与编辑（新建 / 改局部 / 手动调 三合一）

## 第 分流步：先判意图，再进对应工作流（每次请求的第一步）

| 用户的话 | 意图 | 走哪条 | 入口 |
|---|---|---|---|
| "画个…""做个…""生成…""来张 3D 汇报图"（**没有**现成 HTML） | 新建 | 工作流 A | 「工作流 A」第 0→4 步 |
| "把…改红""雾再浓点""河往东弯""楼密一点"，或指着截图说"改那个"（**有**现成 HTML） | 改局部 | 工作流 B | 「工作流 B」B1→B4 + `references/edit-playbook.md` |
| "我自己调调看""给我个能拖的页面""别每次都得找你" | 人工微调 | 工作流 B 的人工通道 | B4（`editor.html` 宿主页） |

**S 档（单物体：一个盒子/设备/推车/装置）不要背全城包袱**——新建单物体走 `references/recipes.md` 的「S 档（单物体）分支工作流」（四组标定值：尺度/相机/雾/光照全要重推，v1.4 迁入）。

## 核心原理（本 skill 的世界观）

1. **生成物就是下一轮编辑的输入**：场景 HTML 自带 kit 运行时 + patches 编辑区，命令行与人工面板在同一数据上换补丁，不重写 HTML。
2. **确定性 > 模型自述**：所有修改走 `scripts/edit3d.mjs`（离线可脚本化），写入前过统一校验闸（`scripts/lib/scene-core.mjs` 的 `applyBatch`——CLI apply 与编辑器「保存」共用同一闸，param 范围/add 冲突/remove 时序一次拦），写前必留 `.bak`。
3. **离线不执行代码**（v1.4 安全铁律）：工具对场景文件只做静态解析（纯 JSON/受限字面量，函数值字段自动剥离），HTML 里的表达式/函数一律不进离线层。
4. **写文件（离线）与看效果（浏览器 + CITY.shot）分离**；视觉复核按 checklist 强制执行。

## 工作流 A：新建 3D 场景（第 0→4 步，全程不许跳过第 3 步）

### 第 0 步：需求定型（1 个小表，缺项用默认值，不要连环追问）

用户没说清的档位（L 城/M 镇/S 物）按输入特征默认；其他空缺项填模板默认值。完整档位表见 `references/recipes.md` 开头。

### 第 1 步：从模板起步（不要从零写）

`assets/template.html` 是唯一可信起点（自带 kit/patches 区/契约/锚点）。单物体 S 档走 recipes 的分支（骨架六件套不变，删城市件，四组标定重推）。日常物件**先查资产库**：`assetlib/` 2,595 个 SimReady GLB（CC BY 4.0），检索/下载/加载三行命令与四坑速查见 `references/assetlib.md`；查无或要参数化变体才手搓。

### 第 2 步：按需求取配方

去 `references/recipes.md` grep：地形高度场 / Instancing 细则 / 程序化贴图 / 水面与假反射 / 天空云 / 夜景三板斧 / 车流生活感 / 地标建模 / 运镜交互 / HUD / 性能预算表 / 真实场景改造(水库·管线) / **产品·装置效果图（S 档必读：棚拍布光、外凸件根部、bloom 与近白背景、单件改色要 clone 材质）**。

### 第 3 步：自验证循环（本 skill 的强制环节，不可跳过）

按 `references/checklist.md` 执行：浏览器读 console 锚点日志（`[3d-edit] OK …`；合并前的老产物打 `[3d-creat] OK`，check 两者都认）→ 截图过 7 项视觉体检（有东西/有层次/有冷暖/无穿帮/有主体/会动/HUD 完整）→ 一轮只修一类问题（报错→穿帮→性能→审美）→ 回归重跑。交付前至少 3 轮；用户嫌"不精美"→ 追加 2 轮纯审美专项。无浏览器沙箱的替代验证法见 checklist「无浏览器环境」节。

### 第 4 步：交付

单 HTML + 截图集（`<场景名>-<序号>-<机位名>.png`，六机位：hero/正侧/俯视/贴地/特写/背面）。统计数字**必须现测**（后台标签 rAF 暂停会让 `CITY.stats.drawCalls` 变累计值；真值探针 = `renderer.info.reset()` 后单帧读 render.calls，注明"主渲染 pass，Bloom 合成另计"）。三维资产加导 GLB（G 键 / `CITY.saveGlb('场景名')`，capture 服务在跑则同时落盘 .glb），导出前隐藏标注层与 gizmo。演示时现场换 seed（"再抽一座城"）最有说服力。

### 相机 / 剖切 / 命令通道（v1.2+）

相机 JSON 合同（camera/cam/saveView/view，fov=0 正交）、命名机位、特写/剖视配方（section 开剖切）、`window.CITY.execute` 统一命令通道（人机同源）——完整协议见 `references/camera-protocol.md`（v1.4 自主文件迁入）。

## 工作流 B：编辑已有场景（B1→B4，禁止全文重写）

### B1：先定位，别猜（地址来自命令，不来自记忆）

```bash
node edit3d.mjs check    <file>   # 结构体检（patches/kit/锚点/MANIFEST/kit 同步态）
node edit3d.mjs manifest <file>   # 参数说明书（path/kind/范围/当前值）
node edit3d.mjs entities <file>   # 场景注册的语义实体 id
node edit3d.mjs find     <file> <词>   # 口语→可编辑地址
```

完整路由与命令行手册：`references/edit-playbook.md`。

### B2：三级路由（优先级从上往下，代价从低到高）

1. **改参数**（MANIFEST 已注册的，如雾密度/楼密度）：`apply --set k=v`，hot 参数即时生效。
2. **改实体**（已注册语义 id 的对象）：`apply --entity id:prop=v`（visible/位移/旋转/颜色/透明度…）。
3. **改生成规则**（结构变了才算）：锚点手术——只在 `/*@锚点@*/` 标记的规则行上动刀，改完必须 rebuild 全量验证。
   删除只对 `op:add` 加的物件有效；原生几何用 `visible=false` 隐藏。

### B3：改完必看（没截图目检过的修改不算完成）

serve + 浏览器 + `CITY.editLog()/shot` 复核；不满意 `undo n`（n 必须正整数；.bak 可整页回滚）。完整循环与验证手段见 checklist。

### B4：用户要自己动手改（人工编辑通道，kit v1.3+）

```bash
node edit3d.mjs editor <file> --install   # 装零依赖宿主页（不碰场景文件）
node edit3d.mjs serve <file> --port 8765 [--token]
```
浏览器开 `http://localhost:8765/editor.html?src=<场景>`（加 --token 时 URL 带上 token）。保存走统一校验闸、自动 .bak；ESC 释放鼠标即暂停。

### B 的铁律

- **禁止全文重写**——结构性修改仍在原文件增量完成（v1.4 起工具侧强制：非纯 JSON/受限字面量的数据块会被拒绝并提示迁移，不再静默求值）。
- 多个编辑想一次交付：串成一批 `--json`，工具按顺序整体验证后才落盘。
- 服务器/编辑器只允许 127.0.0.1；保存走白名单文件名+根目录校验+2MB 上限；跨源请求直接拒绝。

## 自检与回归（v1.1 新增）

交付前跑 `node edit3d.mjs check <file>`（全绿才算）；技能环境自检 `doctor`。自动化测试 `test/run-tests.js`（CLI 全流程 + v1.4 负向用例：非法 undo/坏 JSON/越界参数不改原文件）。详见 `references/checklist.md`。

## 边界

- 零美术资产：贴图/模型全部代码生成（SimReady GLB 除外，仅限 CC BY 4.0 授权范围）。
- 离线只能静态体检（check/doctor）；视觉复核需要浏览器 + three.js CDN（或本地依赖包）。
- 涉密/私有数据不要放进公开仓库的场景文件。

## Resources

- `references/recipes.md` — 配方库（地形/水面/夜景/产品效果图/**S 档分支**…）
- `references/edit-playbook.md` — 编辑路由与命令行完整手册
- `references/checklist.md` — 自验证清单 + 故障速查表
- `references/assetlib.md` — 资产库手册（字段表/打光与无头验证/署名）
- `references/camera-protocol.md` — 相机 JSON/机位/剖切/命令通道协议
- `references/editor-enhance.md` — 编辑器增强历史语义
- `assetlib/README.md` — 资产库三脚本用法
- 更新日志：`CHANGELOG.md`（历史版本与兼容说明在文末）
