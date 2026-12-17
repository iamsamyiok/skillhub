#!/usr/bin/env node
// 回归测试：doctor + 模板结构体检 + patch 写入/撤销闭环 + kit 区零污染
// v1.4：负向用例（非法 undo / 坏 JSON / 越界参数不改原文件）+ 并行安全（进程唯一临时目录）
const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync, mkdirSync, rmSync } = require('node:fs');
const { join } = require('node:path');

const here = __dirname;
const cli = join(here, '..', 'scripts', 'edit3d.mjs');
const tpl = join(here, '..', 'assets', 'template.html');
// v1.4: 用进程号隔离临时目录——并行跑多个测试实例不再互踩
const tmp = join(here, '.tmp', 'run-' + process.pid);
const scene = join(tmp, 'scene.html');
const node = process.execPath;
let failed = 0;

function run(args) { return spawnSync(node, [cli, ...args], { encoding: 'utf8' }); }
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (ok ? '' : '  <- ' + String(detail).slice(0, 200)));
  if (!ok) failed++;
}
const snapshot = () => readFileSync(scene, 'utf8');

mkdirSync(tmp, { recursive: true });
const orig = readFileSync(tpl, 'utf8');
writeFileSync(scene, orig);

const d = run(['doctor']);
check('doctor 自检（v1.4.0）', d.status === 0 && /"version": "1\.4\.0"/.test(d.stdout) && /"template": "OK"/.test(d.stdout)
  && /"kitSync": "OK"/.test(d.stdout) && /"recipes": "OK"/.test(d.stdout), d.stdout + d.stderr);

const c0 = run(['check', scene]);
check('模板结构体检 check 全绿', c0.status === 0 && c0.stdout.includes('✓ 全绿'), c0.stdout + c0.stderr);

const m = run(['manifest', scene, '--json']);
let man = null;
try { man = JSON.parse(m.stdout); } catch (e) {}
check('manifest 可解析（v1.4 静态解析，apply 函数字段已剥离）', m.status === 0 && Array.isArray(man) && man.length > 10
  && man.every(p => !('apply' in p)), m.stdout.slice(0, 150));
const perUnit = man && man.find(p => p.path === 'perUnit');
check('测量参数 perUnit 已登记', !!perUnit, 'manifest 无 perUnit');

const a = run(['apply', scene, '--set', 'perUnit=2', '--note', '回归测试：单位换算改 2 米']);
check('apply 参数补丁', a.status === 0 && a.stdout.includes('1 条已写入'), a.stdout + a.stderr);

const l1 = run(['list', scene]);
check('list 记录补丁', l1.status === 0 && l1.stdout.includes('perUnit') && l1.stdout.includes('共 1 条'), l1.stdout);

const bak = readFileSync(scene + '.bak', 'utf8');
check('apply 落盘留 .bak（v1.4 统一写闸）', bak === orig, '.bak 内容与修改前不一致');

const u = run(['undo', scene]);
const l2 = run(['list', scene]);
check('undo 回出厂', u.status === 0 && l2.stdout.includes('（无编辑，出厂状态）'), u.stdout + l2.stdout);

const c1 = run(['check', scene]);
check('补丁往返后 check 仍全绿', c1.status === 0, c1.stdout + c1.stderr);

const kitRegion = s => { const m2 = s.match(/\/\/<<3d-edit:kit[\s\S]*?\/\/<<\/3d-edit:kit>>/); return m2 ? m2[0] : ''; };
check('kit 区零污染', kitRegion(readFileSync(scene, 'utf8')) === kitRegion(orig) && kitRegion(orig).length > 0, 'kit 区被改动');

check('GLB 导出 API 在位', /async glb\(\)/.test(orig) && /saveGlb/.test(orig));
check('测量模式 API 在位', /measure\(t\)/.test(orig) && /updMeas\(\)/.test(orig));

// v1.2 相机 JSON / 剖切 / 命令通道
check('相机 JSON 合同在位', /camera\(spec\)/.test(orig) && /cam\(\)\{/.test(orig) && /degToRad\(camera\.fov\)/.test(orig), 'camera/cam 或 fov 弧度合同缺失');
check('命名机位在位', /saveView\(name\)/.test(orig) && /view\(name\)/.test(orig) && /views\(\)\{/.test(orig));
check('剖切在位', /section\(spec\)/.test(orig) && /clippingPlanes/.test(orig));
check('execute 命令通道在位', /execute\(cmd, params\)/.test(orig) && /commands\(\)\{/.test(orig));

/* ── v1.4 负向用例（P0 验收）：每种非法输入都必须被拒且不改原文件 ── */
const before = snapshot();

const u0 = run(['undo', scene, '0']);
check('undo 0 明确拒绝（防清空历史, P0-2）', u0.status === 2 && /正整数/.test(u0.stderr), u0.stderr + u0.stdout);
const uN = run(['undo', scene, 'abc']);
check('undo 非数字明确拒绝', uN.status === 2, uN.stderr + uN.stdout);
check('undo 拒绝后原文件未变', snapshot() === before, '文件被改动');

const badJson = run(['apply', scene, '--json', '[{"op":"param","path":"perUnit","value":1'], );
check('apply 坏 JSON 明确报错', badJson.status === 2 && /JSON/.test(badJson.stderr + badJson.stdout), badJson.stderr + badJson.stdout);

const oob = run(['apply', scene, '--json', '[{"op":"param","path":"perUnit","value":999999}]']);
check('越界参数拒绝（P0-3 统一闸）', oob.status === 2 && /超出范围/.test(oob.stderr + oob.stdout), oob.stderr + oob.stdout);
check('越界拒绝后原文件未变', snapshot() === before, '文件被改动');

const unknown = run(['apply', scene, '--json', '[{"op":"param","path":"不存在的参数","value":1}]']);
check('未知参数拒绝', unknown.status === 2 && /未知参数/.test(unknown.stderr + unknown.stdout), unknown.stderr + unknown.stdout);

const badOp = run(['apply', scene, '--json', '[{"op":"frobnicate"}]']);
check('未知 op 拒绝', badOp.status === 2 && /未知 op/.test(badOp.stderr + badOp.stdout), badOp.stderr + badOp.stdout);

// 静态解析不执行代码（P0-1）：往 patches 区塞带函数调用的旧式字面量，解析必须拒绝且不执行
const evil = before.replace(
  /window\.__3D_EDITS__\s*=\s*\[\];/,
  'window.__3D_EDITS__ = [{ "note": (function(){ require("node:fs").writeFileSync("' +
  join(tmp, 'pwned.txt').replace(/\\/g, '\\\\') + '", "pwned"); return "x"; })() }];');
if (evil !== before) {
  writeFileSync(scene, evil);
  const ev = run(['list', scene]);
  const pwned = (() => { try { return readFileSync(join(tmp, 'pwned.txt'), 'utf8'); } catch { return null; } })();
  check('v1.4 不执行场景内代码（P0-1 核心验收）', ev.status !== 0 && !pwned, '代码被执行或解析放行: ' + ev.stdout.slice(0, 120));
  writeFileSync(scene, before);   // 恢复
} else {
  check('v1.4 不执行场景内代码（P0-1 核心验收）', false, 'patch 注入锚点未找到，用例未跑');
}

rmSync(tmp, { recursive: true, force: true });
console.log(failed === 0 ? 'ALL_PASS' : failed + ' FAILED');
process.exit(failed === 0 ? 0 : 1);
