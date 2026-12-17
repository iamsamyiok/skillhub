# 相机 JSON / 命名机位 / 剖切 / window 命令通道（v1.2 引入，v1.4 自 SKILL.md 迁入）

### 相机 JSON / 命名机位 / 剖切 / window 命令通道（v1.2 新增，借鉴 SolidCraft camera 合同）

拍特写、复现机位、看内部结构时用这套 API（与 1~6 预设机位并存；控制台/editor/agent 皆可调）：

```js
CITY.camera({ target:[0,20,0], yaw:0.6, pitch:0.35, distance:320, fov:1.0 })  // 立即到位（无 tween）
// yaw 0 = 正面（相机在 -Z 看向 +Z，+X 朝右）；pitch=仰角，π/2=顶视；角一律弧度，距离=场景单位
// fov=垂直视场(弧度)；0/缺省 = 正交观感（半高 0.4×distance，窄视场远距模拟），特写拍立面用它
CITY.cam()              // 读回当前 {target,yaw,pitch,distance,fov}——与 camera() 互逆，可存盘复现
CITY.saveView('hero')   // 存命名机位（存 cam() 快照）；CITY.view('hero') 回放；CITY.views() 列表
CITY.section({ axis:'y', at:12 })            // 剖切：保留法向指向侧（看楼层内部用 axis:'y'+flip）
CITY.section({ origin:[0,12,0], normal:[0,1,0], flip:true })
CITY.section(null)                            // 关闭
CITY.execute('camera', { yaw:0.6, pitch:0.35, distance:320, fov:1.0 })  // 统一命令通道（人机同源）
CITY.commands()   // 目录：camera/cam/view/saveView/views/section/set/snap/shot/stats/measure/dims/glb
```

**特写/剖视配方**（SolidCraft close-up recipe 的移植）：`section` 开剖切 → `camera` 用 `fov:0` 正交 +
`target` 对准剖面中心、`pitch` 压低 → `shot(1280,800)` 落图 → PIL/目检 → 微调 yaw/pitch 再拍。
剖切面在 rebuild 后仍有效（全局裁剪面），改参数看内部结构不用重开。
