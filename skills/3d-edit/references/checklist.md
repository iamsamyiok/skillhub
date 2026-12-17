# 自验证循环与故障排查（checklist）

## 核心认知：一次生成不值钱，闭环迭代才值钱

出圈的"one-shot 3D 城市"实测均为 **60~90 分钟、7 轮以上自我修正** 的产物。
Agent 必须执行"写 → 跑 → 看 → 改"循环，禁止写完 HTML 直接交付。

## 标准循环（每轮 5 步）

1. **跑**：**必须用本地 HTTP server，不要 file:// 双击**——本模板是 `<script type="module">`+importmap，`file://` 协议会被浏览器静默拦截跨源 module 加载（无报错、canvas 不出现、网络面板空），极易误判。启动 `python -m http.server 8765` 后访问 `http://127.0.0.1:8765/xxx.html`，等首帧稳定（~2s，CDN 需联网）。成品若交付给走 file:// 的用户，须把 three.module.js 与 addons 下到同目录改相对 import。
   - **无头/隐藏视口兜底**：内置浏览器 `innerWidth` 可能为 0（0x0 画布）。模板暴露 `window.CITY`：`CITY.stats`→`{buildings,cars,drawCalls,tris}`；`CITY.shot(1280,800)` 强制设尺寸+渲染一帧返回 PNG dataURL（无头截图正解）；`CITY.snap(k)` 瞬时切预设机位（k 与键盘一致 1-based）。判断纯色：对 shot 图 canvas 采样算 `lumMax-lumMin` 与 distinctColors，跨度过小=画面异常。
   - **rAF 暂停铁律**：内置浏览器后台标签页会**暂停 requestAnimationFrame**。凡依赖主循环的状态——tween 运镜、`controls.update()` 的相机 lookAt、按相机位置切换的可见性——在 agent 调用时全都不执行。症状：`go(k)` 后截图机位纹丝不动、snap 后相机朝向还是旧的（画面偏出主体）、背面机位穿进墙里。对策：agent 一律用 `snap(k)`（内部已补 `camera.lookAt(target)` + `syncState()`），不要用 `go(k)`；自定义的场景同步逻辑必须抽进 `CITY.syncState()`，禁止只写在 rAF 循环里。
2. **读文本通道**：`list_console_messages` —— 任何 error 级别都要处理；
   先确认 `[3d-edit] OK buildings=... drawCalls=... tris=...`（脚本起来了且首帧渲染完成；技能合并前的老产物打 `[3d-creat] OK`，`check` 两者都认），
   再确认 `[3d-edit] kit v1.3 ready params=... entities=... patches=...`（编辑运行时装载成功，局部修改的前置条件）；
   没有 `[3d-edit] OK` = 脚本在初始化阶段就炸了；有 OK 但无 kit ready（或打 `[3d-edit] SKIP`）= SCENE 契约断了，跑 `node scripts/edit3d.mjs check <file>` 定位。
   > 排障"module 静默不执行却无报错"：取 `[...document.scripts].find(s=>s.type==='module').textContent`，去掉 `import` 行，用 `await import()` 到的依赖作参数 `new Function(...)` 手动调用，异常栈直接指向源码行。实战坑：`-(x)**2`（一元负号紧贴幂）是 JS 语法错误 → 整个 module 静默不执行 → canvas 不出现。
3. **读视觉通道**：优先真图目检，**不要只靠像素统计盲改**（"路灯被楼吞了"这种错，统计只看得到"暖色像素少"，看不出根因）。内置浏览器标签页可见时用 `take_screenshot`；后台/隐藏（报 `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`）时起 `node scripts/capture.mjs <outDir> --port 8941`，页内 `await fetch('http://127.0.0.1:8941/',{method:'POST',headers:{'x-name':'wide'},body:CITY.shot(1280,800)})` 落盘后 Read 目检。对照下方"视觉体检单"逐项检查。
   - **覆盖矩阵，不许只看默认机位**：每个预设机位（snap 1~6）× 每个切换态（标注开/关、开盖件闭合/掀开）都要出一张图目检。角度相关穿帮（近共面 z-fighting 摩尔纹、Sprite 标注穿透模型、部件悬空缝隙）往往只在斜视角暴露——正视干净 ≠ 没问题。
   - evaluate 批量截图注意超时：6 机位一批容易超 15s，分 2~3 张一组。
4. **改**：一轮只处理一类问题（先报错→再黑屏/穿帮→再性能→最后审美），防止改 A 坏 B。
   - **对已有场景的局部诉求**：走 `edit-playbook.md` 三级路由（P1 MANIFEST patch → P2 实体 patch → P3 锚点手术），禁止全文重写；P3 与 rebuild 级改动必须做 playbook 里的**对照对复核**（改前/改后同 seed 同机位逐对目检，无关差异即回滚）。
   - **编辑卫生**：手写/编辑代码后 grep 一遍关键赋值（如 `castShadow`、`receiveShadow`），确认没被上一行的行尾注释吞掉（`// 注释 ... key.castShadow = true;` 会让语句变注释的一部分，**静默失效无报错**）。给 HTML 加注释时，代码语句必须另起一行。
5. **回归**：重跑确认，截图对比上一轮。至少完成 3 轮才能交付；用户说"不够精美"= 继续 2 轮审美专项（配色/雾/辉光/构图），不要空口答应。

## 无浏览器环境：chromium 无头 CLI 渲染配方

沙箱无内置浏览器时（capture.mjs 也没有宿主页面可挂），用 chromium CLI 跑同一套"跑→看→改"循环：

1. **装环境**：`apt-get install -y chromium fonts-noto-cjk`（镜像源个别包 404 就先 `apt-get update` 再装；Noto CJK 是 Canvas 画中文贴图/招牌的前提，缺了渲染成 tofu）。
2. **起本地 HTTP**：`python3 -m http.server 8000`，页面一律走 `http://localhost:PORT/xxx.html`（与 file:// 铁律同源：importmap/module 会被 file:// 拦）。
3. **渲染截图**：
   ```bash
   chromium --headless=new --no-sandbox --disable-gpu-sandbox --enable-unsafe-swiftshader \
     --use-angle=swiftshader --window-size=1600,1000 --virtual-time-budget=15000 \
     --enable-logging=stderr --screenshot=shot.png "http://localhost:8000/xxx.html"
   ```
   stderr 里 dbus/GCM 报错全是噪音；`grep CONSOLE` 拿 `[3d-edit]` 锚点日志（kit ready / OK / surface 三行齐 = 通过）。
4. **rAF 阈值**：swiftshader 软渲染一帧几十到几百 ms，budget 内可能跑不满模板默认的 30 帧阈值 → `[3d-edit] OK` 不出现。生成侧把 `if (++frames > 30) logOK()` 降为 `> 3`（3 帧足以证明主循环存活且拿到 drawCalls/tris 统计），或加大 budget。
5. **无视觉输入时的目检替代**（read 工具读不了图片的环境）——PIL 像素统计做客观验证：
   - 全图：平均 luma、近黑占比（luma<12）；
   - 主体区（包围盒带内）：平均 luma，夜景楼体经验值 **35~45 为可读、<30 读作黑坨**；
   - 冷暖：暖色像素（r>150,g>110,b<130）≈ 亮窗数、冷色像素计数，与 `lit=N` 日志交叉印证；
   - **轮间对比**：每轮调参后同机位重拍看指标趋势（实证：提亮五连调，塔区 luma 27→40、近黑 89%→75% 即达标曲线）。
   统计验证 + 锚点日志统计数双通道齐上；向用户如实说明"像素统计验证，非目检"，别假装看过图。
6. **语法闸（生成脚本做模板手术后的强制步骤）**：任何脚本化替换锚点/区块后，先提取 `<script type="module">` 内容**存成 .mjs** 跑 `node --check`（.js 上 node 的 ESM 自动检测会假通过），过了再 `edit3d.mjs check`，再进无头渲染。三道闸顺序：**语法 → 结构 → 渲染**。
   - 排查 "Unexpected end of input"（报错行= `</script>` 行，不给开启行号）：未闭合括号用状态机扫描器定位——必须处理 `'` `"` `` ` `` `/* */` `//` 五态与 `${}` 嵌套；裸括号计数会被字符串/注释/模板里的括号骗（实证：模板 shader 串里的 `(){}`、注释里的反引号各骗一次）。
7. **GLB 配菜场景专项**：virtual-time 下 rAF 早停早于 GLB 异步加载完成 → 截图里物件集体消失、`renderer.info` 读到加载前旧值（实证：真值 36 万 tris 读成 7,020）。兜底：loadProps 全部 settle 后强制 `composer.render()` 补一帧；drawCalls/tris 核对以 `[3d-edit] props loaded` 之后的锚点日志为准。多机位覆盖矩阵用模板 URL hash `#p1~#p6` 直达（加载即 snap，rAF 早停下比 tween 可靠）。

## 视觉体检单（截图后逐项过）

- [ ] 有东西：非纯黑/纯白/纯色（相机没在地平线下、物体没在 far 外）
- [ ] 有层次：近实远虚（雾生效），画面深浅至少 3 个明度档
- [ ] 有冷暖：夜景 冷蓝环境+暖橙窗光；日景 天蓝+地面暖灰。整图单色相 = 丑
- [ ] 无穿帮：建筑不陷地/不悬空、不互相穿模、车不飘楼里、水面不 Z-fighting 闪面；**斜视角专查近共面分层**（屏幕/玻璃/铭牌层间距 <0.01×场景尺度会出摩尔纹）；线缆/软管末端不悬空成"拐杖钩"
- [ ] 有主体：默认机位里有一个可辨认的焦点（CBD 群/塔/桥），不是均匀麻将盘
- [ ] 无空白大面：产品/装置类场景里的大面积单色板（铭牌、面板）必须有 canvas 文字或细节，否则读作"未完成的白块"
- [ ] **S 档专查·贴地位**：至少 1 张 y≤0.1× 主体高的贴地截图，专抓"立管/支架从主体体积里穿过"——正视与俯视看不见
- [ ] **S 档专查·深色小件**：轮胎/橡胶握把/黑色台面等深色件，在浅背景+弱接触阴影下会糊成一团黑盘，必须给方向性纹理（胎纹/滚花）并把接触阴影压深（地面 `envMapIntensity` 0.3~0.4）
- [ ] **S 档专查·外凸件根部**：扶手、支架、拉杆的根部要么落在主体投影之外，要么走板底/内部受力层，不能"从板子里长出来"
- [ ] 会动：至少一个运动元素（车流/水波/云/自动巡城）；S 档棚拍可豁免运动，但要有自动环绕或机位可切
- [ ] HUD 完整：标题、操作提示、机位说明在位且可读

## 故障对照表

| 症状 | 高概率原因 | 处理 |
|---|---|---|
| 全黑但无报错 | 相机在地面下 / fog 太浓 / bloom threshold 吞光 / 材质 color 与 map 双黑 | 挪相机到 (200,150,300) 试；console.log 相机坐标验证 |
| 全白/糊 | Bloom strength>1.5 或 threshold≈0 | 回到模板默认值再微调 |
| 贴图纯黑 | Canvas 画在纹理上传之后（CanvasTexture 需先画后建）或 needsUpdate 未置 | 调整顺序 |
| 楼陷地/悬空 | 实例支点没 translate 到脚底；makeScale 与 setPosition 顺序错 | 先 makeScale 后 setPosition |
| 地面与水面闪面 | 两个共面几何 Y 相同（Z-fighting） | 拉开 ≥0.15 高差；分层薄面（屏幕+玻璃+铭牌）间距 ≥0.01×场景尺度，斜视角复查 |
| 斜视角才有摩尔纹、正视干净 | 近共面薄层 z-fighting（只在非正对角度暴露） | 拉开层间距或 polygonOffset；**必须换机位复查** |
| go(k) 后截图机位不动 / snap 后画面偏出主体 | 后台标签页 rAF 暂停：tween 与 controls.update() 的 lookAt 不执行 | agent 用 `CITY.snap(k)`（瞬时+手动 lookAt+syncState），别用 go；状态同步别只写在 rAF 循环 |
| 阴影/某属性静默失效、无报错 | 赋值语句被上一行行尾注释吞掉（编辑事故） | 编辑后 grep 关键赋值确认独立成行；注释与代码分行 |
| 金属面白斑过曝（伴随 bloom） | 环境贴图灯板/主光的**镜面反射**进入相机，不是辉光的锅 | 先挪主光改变反射方向，再 roughness↑/envMapIntensity↓；别乱调 bloom（会误伤屏幕辉光） |
| 标注 Sprite 穿透模型悬浮 | depthTest:false + 标签落在模型轮廓投影内 | 标签摆到模型剪影外（引线指向部件）；标注模式必须截图目检 |
| 线缆/软管像"拐杖钩" | Catmull-Rom 端点切线失控；落地水平段太短；管心陷地 | 垂直段+长缓弧+末端被遮挡；贴地段管心抬高一个半径；TubeGeometry 分段 ≥40 |
| 地平线脏边 | 雾色 ≠ 天空地平线色 | 统一取 skyHorizon |
| 掉帧 | drawCalls>150 / pixelRatio 未封顶 / 阴影开了 | 按 recipes 性能预算表逐项砍；夜景直接 renderer.shadowMap 关 |
| import 报错 404 | importmap 用了不存在的版本/裸包名 | 固定 unpkg 已验证版本， addons 路径带 examples/jsm/ |
| 改了没变化 | 浏览器缓存 file:// | 换端口或加 ?v=n 重载 |
| 画面"对但丑" | 缺运动物/缺冷暖/机位平 | 三板斧重跑 + 给 1 个低机位预设 |
| 棚拍整图乳白过曝、接触阴影被冲淡 | 近白背景（`#dfe6ee` 一类）亮度越过 `bloom.threshold` | threshold 抬到 ≥1.05 + 背景/地面 `envMapIntensity` 压到 0.3~0.4；**别靠降 exposure 救**（金属高光一起死） |
| 深色小件（轮胎/握把/黑台面）读成一团黑盘 | 浅背景下无方向性纹理 + 接触阴影太淡 | 加 CanvasTexture 方向纹（胎纹/滚花）+ 地面 `envMapIntensity`↓ 让阴影显形 |
| 面板显示"某层关着"但画面里它还在（或反之） | `effect:'hot'` 的 `apply` 直改对象、绕过实体 props 记录 | 开关"一整层"的参数改用 `effect:'rebuild'`；注册时显式带 `props:{visible:…}`（见 edit-playbook） |
| 用户一打开页面就弹"有 N 条草稿待恢复" | agent 自验证里的 `CITY.set()` 探针写了 localStorage 草稿 | 收尾 `Object.keys(localStorage).forEach(k=>localStorage.removeItem(k))` 并重载，确认 console 无 `pendingRestore` 警告 |
| 特写机位突然只剩一个端盖/物体出画 | 上游 P3 改了尺寸公式，`@presets@` 还按旧外形算 | 改尺寸后重算机位表：距离 = 1.4~1.8× 主体最大外形，1~6 全机位重拍 |
| 产物整页空白，console 报 Unexpected end of input | 生成脚本替换锚点区块时吞了切片内的闭合 `}`/`)` | 提取 module 存 .mjs 跑 node --check；未闭合符用五态状态机扫描器定位（见「无浏览器环境」第 6 条） |
| node --check 通过、浏览器仍报语法错 | .js 上 node 的 ESM 自动检测假通过 | 一律拷 .mjs 再 check |
| 夜景主体读作剪影/黑坨（只有窗光） | 可见立面背光 + 物理光照下强度不足 | 主光挪到相机象限、强度上探 1.5~1.6，加正面 fill，材质微 emissive 兜底；主体区 luma 判定（35~45 达标） |
| GLB 物件截图里消失 / tris 远低于选件表合计 | swiftshader+virtual-time 下 rAF 早停于异步加载前；统计读到加载前旧值 | loadProps settle 后补 composer.render() 一帧；统计以 props loaded 日志后为准（无浏览器配方第 7 条） |
| 点光强度拉满仍无光（水下灯/灯箱） | 光源封在实心几何体内，无任何报错 | 容器改开口壳（四壁片+底），光源内置贴水面/灯罩内侧（实证：封死 8 px → 开口壳 268 px 冷光） |
| GLB 物件在夜景里打不亮 | r155+ 物理光单位 decay=2，1.5 级强度在 PBR 材质上近乎为零（程序化 emissive 会蒙混，GLB 不会） | 点光上探 4~6×（量级表：室内 6/水下 9/柱灯 2.6，见 assetlib.md「夜景打光与无头验证」） |

## GLSL 专项

- shader 编译错误信息在 console 里极长：只取第一处 `ERROR: 0:行号` 定位。
- 保底策略：任何新 shader 先在模板旁开最小页面验证，再合并。
- 精度：`mediump` 在部分设备溢出，全屏效果写 `highp`。

## 交付标准

- 单 HTML 文件、双击可开、CDN 有网即可跑；文件头注释写明"改哪里得到什么"。
- console 有 `[3d-edit] OK` 锚点日志与统计数。
- 截图集命名 `<场景名>-<序号>-<机位名>.png`（`trolley-4-低机位.png` / `city-1-hero.png`）：
  L/M 档出默认 + 最佳 2~4 张；**S 档出全套 6 张**（hero/正侧/俯视/贴地/特写/背面），
  因为单物体的穿模与比例问题只有换足角度才暴露。统计数字必须现测（见 edit-playbook 的探针写法）。
- 附 1 张默认机位截图 + 1 张最佳预设机位截图给用户体验（截图规则见用户偏好：完整内容、浅色 HUD）。
- 说明换 seed 的视觉效果（"再抽一次城"），这是程序化生成的天然演示点。

## 收尾清理清单（交付前逐项打勾，防"把测试痕迹留给用户"）

- [ ] `edit3d.mjs list <file>` 为空或只剩本次任务要求的改动；演练用的 patch 走 `clear`/`undo` 撤掉。
- [ ] 删掉演练产生的 `<file>.bak`（`apply`/`__save` 每次都会备份一份）。
- [ ] 清 localStorage 草稿（探针里的 `CITY.set()` 会写），重载确认 console 无 `pendingRestore` 警告。
- [ ] `check <file>` 全绿；重载后 console 三行齐（kit ready / `[3d-edit] OK` / surface）。
- [ ] 停掉后台 `serve` 与 `capture.mjs`；中间截图从 `scratch/` 删净，只留工作区根目录的交付 PNG。
- [ ] 本次若改了技能自身（references/scripts），把实证编号（截图名、命令输出）记进交付说明，供回溯。



## 常见障碍速查（自 SKILL.md v1.3 迁入，v1.4 重构）

## 常见障碍速查（详见 checklist 故障表）

| 障碍 | 一招破解 |
|---|---|
| token 装不下大场景 | 写生成规则不写结果：几十 KB 代码 → 几十万栋楼 |
| 万级物体掉帧 | InstancedMesh：1 次 draw call 画一整城 |
| 缺素材/CORS/图裂 | Canvas 画贴图 + shader 画天空水面，全文件零外链素材 |
| 真实感日常物件（杯/工具/器械）手搓费 token 还假 | assetlib 先查库（第 1.6 步）：search → fetch → GLTFLoader+MeshoptDecoder；查无再程序化 |
| 灰绿盒子城(丑) | 夜景三板斧：冷暖对比 + FogExp2 + Bloom + ACES 色调映射 |
| 穿模/悬空楼 | 实例几何 translate 到脚底 + 建筑先采样地形高 + 截图专查 |
| 模型看不见结果瞎改 | 强制渲染反馈闭环：console 锚点日志 + 截图体检单 |
| three.js API 版本漂移 | importmap 锁死已验证版本，模板默认 0.160.0 |
| file:// 下 module 静默不执行 | 一律用本地 HTTP server 打开；成品离线则把 three 下到本地改相对 import |
| agent 截预设机位全错位 | 后台标签页 **rAF 被暂停**：tween/lookAt/可见性同步全不执行。用 `CITY.snap(k)`（纯函数、瞬时、1-based 与键盘一致），状态同步写进 `CITY.syncState()` |
| 斜视角才有摩尔纹/穿帮 | 近共面薄层（屏幕+玻璃+铭牌）z-fighting 只在非正对角度暴露：层间距 ≥0.01×场景尺度，且**每个预设机位×每个切换态都要截图目检**，不许只看默认机位 |
| 宏大感缺失 | 必须有地标 + 至少 1 个低机位预设（尺度对比） |
| 用户指着截图说"改那个"，不知道是哪栋楼 | `CITY.pick(nx,ny)` 归一化屏幕坐标 → 语义实体 id（见 edit-playbook"pick 定位流程"），再 entity patch |
| 局部改动牵连别处（改河形机位 5 穿帮） | 对照对复核：改前 snap(1..6) 存图 → 改后同 seed 同机位逐对目检，无关差异即 undo/回滚 |
| 编辑功能静默失效，只有 `[3d-edit] OK`（老产物 `[3d-creat] OK`）没有 `[3d-edit] kit v1.3 ready` | kit 区被手改坏/老文件无 kit：`edit3d.mjs check` 定位 → `sync`（或 `upgrade`）修复 |
| 拖 gizmo 时相机跟着一起转 | 场景契约没给 controls：`SCENE.three` 必须含 `controls`（OrbitControls 实例），kit 拖动时锁、松手恢复；`check` 有专项体检 |
| 用户自己加的物件"没出现" | 落点默认视线中心预填；若场景无 `SCENE.groundY` 且未点画面取落点，物件会埋在原地 (0,0,0) —— 用「选中」页拖 gizmo 抬起来 |
| 撤销一步"什么都没发生" | 空改（改前==改后）已被 `noop` 拦掉不记账；若仍复现，看 `CITY.history()` 的 `label` 定位是哪一步 |
| 内嵌 UI 让场景文件变胖 / 跨 document 材质 instanceof 失败 | UI 不进场景文件：`editor <file> --install` 装独立宿主页，TransformControls 由 kit 在场景自己的模块图里动态 import |
| 新增地面要素（路/路灯/树）被楼埋、穿楼 | 先算**退线**：建筑半宽 ≤ cell/2 − 要素半宽 − 人行道；收窄楼体公式在前、布要素在后；布点用 `CITY.pick` 反查落点归属验证 |
| CanvasTexture 贴图发白/过曝 | 必须 `t.colorSpace = THREE.SRGBColorSpace`（map/emissiveMap 皆然），否则按 linear 解释整体提亮（模板已修） |
| 格状水面旁，摆放物"站在水里" | isRiver 只测格心，水面格向外还扩半格 → 落点判定用 isRiver 加 cell×0.8 水缘余量（nearRiver） |
| drawCalls 恒为 1 | composer 多 pass 会把 renderer.info 重置成最后一个 pass：`info.autoReset=false` + 每帧 `info.reset()`（模板已修） |
| 主循环每帧写 `mesh.visible`，实体显隐失效 | 该组实体注册**组对象**（`SCENE.reg('cars', L.cars)`）而非 lazy children 数组，组级显隐与逐帧可见性互不覆盖 |
| 后台标签页拿不到截图（take_screenshot 报 VIEWPORT_UNAVAILABLE） | `scripts/capture.mjs`：页内 `CITY.shot()` 的 dataURL 用 fetch POST 到本地端口落盘 PNG，再 Read 目检——别只靠像素统计盲改（楼吞路灯就是靠目检发现的） |
| `serve` 传了 html 文件 → 全站 404 无提示 | 新版 `edit3d.mjs serve` 已自动识别文件参数（起其所在目录并打印入口 URL）；旧版记得传目录 |
| S 档照搬 L 档的相机/雾默认值 | 物体小如米粒 + 背景圆盘硬边。按第 1.5 步重推：机位距离 = 1.4~1.8× `D`（`D`=主体包围盒**最长边**，Box3 实测，勿用对角线）、`fog ≈ 0.9 / 地面盘半径` |
| 正视干净、低机位看见"钢管从台实体里穿出来" | 外凸件（立管/支架/斜撑）根部必须落在主体投影**之外**或走板底受力层；预设表里强制留 1 个贴地机位专门抓这类穿模 |
| `CITY.stats()` 抛 `is not a function` | `stats` 是 getter **属性**不是方法，写 `CITY.stats.parts`；同理 `CITY.describe()` 返回对象不是字符串 |
| 面板显示"标注层关着"，画面里标注还在（或反之） | `effect:'hot'` 的 `apply` 直改对象会**绕过实体 props 记录**，`CITY.entProp` 读到过期值。开关"一整层"的参数改用 `effect:'rebuild'`（见 edit-playbook） |
| 隐藏 group 实体永远关不掉 | `SCENE.reg()` 会按 DEFV 把 object/group 复位成 `visible:true`；注册时显式带 `props:{visible:!!CONFIG.xxx}` |
| P3 改完尺寸公式，某个预设机位糊成微距/物体出画 | 机位表是按旧外形算的：改 `@*-rule@` 里任何尺寸后，重算 `@presets@` 并 1~6 全机位重拍 |
| 自验证跑完，用户打开页面弹"有 N 条草稿待恢复" | agent 探针里的 `CITY.set()` 会写 localStorage 草稿。交付前 `Object.keys(localStorage).forEach(k=>localStorage.removeItem(k))` 并重载确认 console 无 `pendingRestore` 警告 |
| 生成脚本做锚点区块手术，产物报 Unexpected end of input（报错行=`</script>` 行） | OLD 切片（锚点→下一地标）夹带的**函数收尾 `}`** 被 NEW 串漏带（如 `@presets@` 块的 `}` 在 `];` 之后、`refreshPresets();` 之前） | NEW 串必须原样带回切片内全部闭合结构；生成后立即过语法闸（见下一行） |
| `node --check` 报 OK，浏览器却报语法错 | node 22 对 .js 的 ESM 自动检测不可靠，坏文件会静默通过 | 提取 `<script type="module">` 内容存成 **.mjs** 再 `node --check`，才是真实 ESM 校验 |
| 沙箱没有浏览器（capture.mjs 也无宿主页可挂） | 无头环境缺渲染通道 | `apt-get install -y chromium fonts-noto-cjk`（Noto CJK 是 Canvas 中文贴图前提）→ 按 checklist「无浏览器环境」配方渲染截图 |
| 无头截图拿不到 `[3d-edit] OK` 日志 | swiftshader 软渲染帧慢，默认 30 帧阈值在 --virtual-time-budget 内跑不满 | 生成侧把 logOK 阈值降到 3（足以证明主循环存活）或加大 budget；grep stderr 拿锚点日志与统计 |
| 夜景楼体黑成一坨、只有窗亮 | r155+ 物理光照下 0.5 级强度真的弱，且可见立面正好背光 | 主光移到相机所在象限并上探强度（moon 1.6 + fill 0.9 实测有效）、立面材质加微 emissive 兜底；判据=主体区平均 luma（像素统计 27→40 达标） |
| 执行环境无法目检图片（read 图像不可用） | 模型无视觉输入 | PIL 像素统计客观验证：分区 luma/近黑占比/暖冷像素计数 + 轮间趋势对比，叠锚点日志统计数；向用户如实说明"像素统计验证，非目检" |
