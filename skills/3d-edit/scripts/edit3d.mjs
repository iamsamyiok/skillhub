#!/usr/bin/env node
/* ============================================================================
 * edit3d.mjs — 3d-edit 技能：对单文件 HTML 场景做确定性 patch 与结构体检
 *
 * 设计：写文件（离线、可脚本化）与看效果（浏览器 + CITY.shot）分离。
 *       本脚本只碰两处标记区：patches（编辑数据）和 kit（运行时，用 sync 维护）。
 *       解析/校验纯函数在 scripts/lib/scene-core.mjs（v1.4.0 拆分）。
 *
 *   node edit3d.mjs check    <file>             结构体检：标记区/锚点唯一性/MANIFEST/kit 同步态
 *   node edit3d.mjs doctor                     技能环境自检：模板/kit 同步/编辑器/配方 在位性（JSON）
 *   node edit3d.mjs find     <file> <词>        口语 → 可编辑地址（参数/实体）
 *   node edit3d.mjs manifest <file> [--json]    参数说明书
 *   node edit3d.mjs entities <file> [--like X]  场景注册的语义实体 id
 *   node edit3d.mjs list     <file>             当前 patches
 *   node edit3d.mjs apply    <file> --set k=v --note "..." --entity id:prop=v --preset 3
 *   node edit3d.mjs apply    <file> --json '[{"op":"param","path":"fog","value":0.002}]'
 *   node edit3d.mjs apply    <file> --json '[{"op":"add","id":"prop-1-box","kind":"box","props":{...}}]'
 *                            op 支持 param/entity/preset/add/remove；add.kind ∈ box/cyl/cone/sphere/torus/plane
 *   node edit3d.mjs undo     <file> [n]         丢弃最后 n 条 patch（默认 1；n 必须为正整数）
 *   node edit3d.mjs clear    <file>             清空 patches（回出厂状态）
 *   node edit3d.mjs upgrade  <file>             给 v1.0 老文件注入 patches+kit 区
 *   node edit3d.mjs sync     <file>             用技能内 editkit.js 覆盖 kit 区
 *   node edit3d.mjs editor   <file> [--install|--remove|--status]  人工编辑宿主页 editor.html 装卸（不碰场景文件）
 *   node edit3d.mjs serve    [dir|file] [--port 5173] [--token]  本地 http + 接收页内「保存」写回 patches 区
 *
 * 退出码：0 成功 / 2 参数或校验错误 / 3 文件结构不合规
 * ==========================================================================*/
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, extname, join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { KIT_MARK_OPEN, KIT_MARK_CLOSE, P_OPEN, P_CLOSE,
         region, setRegion, stripMarks, readPatches, patchesBlock,
         manifest, configDefaults, entities, parseVal,
         applyBatch } from './lib/scene-core.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const die = (msg, code = 2) => { console.error('✗ ' + msg); process.exit(code); };
const ok = msg => console.log('✓ ' + msg);
const J = v => JSON.stringify(v, null, 1);
const kitSource = () => stripMarks(readFileSync(resolve(here, '../assets/editkit.js'), 'utf8'), 'kit');

function read(file) {
  const p = resolve(file);
  if (!existsSync(p)) die('文件不存在: ' + p);
  const src = readFileSync(p, 'utf8');
  if (!/three/i.test(src)) die('看起来不是 three.js 场景 HTML: ' + file, 3);
  return { p, src };
}
/* P0-3 统一写闸：任何 patches 落盘都先备份 .bak */
const writePatches = ({ p, src }, merged) => {
  writeFileSync(p + '.bak', src, 'utf8');
  writeFileSync(p, setRegion(src, P_OPEN, P_CLOSE, patchesBlock(merged)), 'utf8');
  return p;
};
const write = ({ p, src }) => { writeFileSync(p, src, 'utf8'); return p; };

function main() {
const [cmd, ...rest] = process.argv.slice(2);
const file = rest[0];
const flags = rest.slice(1);
const flag = name => { const i = flags.indexOf('--' + name); return i < 0 ? null : flags[i + 1]; };
const all = name => flags.reduce((a, f, i) => (f === '--' + name ? [...a, flags[i + 1]] : a), []);
const hasFlag = name => flags.includes('--' + name);

if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('=*=/')[0].replace(/^[\s\S]*?\/\*/, '').replace(/\*\/$/, ''));
  process.exit(0);
}

if (cmd === 'doctor') {
  const rel = f => resolve(here, f);
  const tpl = existsSync(rel('../assets/template.html')) ? readFileSync(rel('../assets/template.html'), 'utf8') : '';
  const kit = existsSync(rel('../assets/editkit.js')) ? readFileSync(rel('../assets/editkit.js'), 'utf8') : '';
  const kr = region(tpl, KIT_MARK_OPEN, KIT_MARK_CLOSE);
  const anchors = [...tpl.matchAll(/\/\*@([a-z0-9][a-z0-9-]*)@\*\//g)].map(m => m[1]);
  const r = {
    skill: '3d-edit', version: '1.4.0', tool: 'edit3d v1.4', node: process.version, platform: process.platform,
    template: tpl ? 'OK' : 'MISSING',
    kitSync: kr ? (kr.body.trim() === stripMarks(kit, 'kit').trim() ? 'OK' : 'DRIFT（跑 sync 修复）') : 'MISSING',
    manifestParams: tpl ? manifest(tpl).length : 0,
    anchors: anchors.length,
    glbExport: /async glb\(\)/.test(tpl) ? 'OK' : 'MISSING（v1.1 模板才有，G 键 / CITY.saveGlb）',
    measure: /measure\(t\)/.test(tpl) ? 'OK' : 'MISSING（v1.1 模板才有，M 键 / CITY.measure）',
    editor: existsSync(rel('../assets/editor.html')) ? 'OK' : 'MISSING',
    recipes: existsSync(rel('../references/recipes.md')) ? 'OK' : 'MISSING',
    note: '视觉复核另需浏览器 + three.js CDN；离线只能静态体检（check / doctor）'
  };
  console.log(JSON.stringify(r, null, 2));
  const bad = r.template !== 'OK' || r.kitSync !== 'OK' || r.manifestParams === 0 || r.anchors === 0;
  process.exit(bad ? 1 : 0);
}

if (cmd === 'serve') {
  let root = resolve(file || '.');
  const entry = existsSync(root) && /\.[a-z0-9]{2,5}$/i.test(root) ? root.split(/[\\/]/).pop() : '';
  if (entry) root = dirname(root) || '.';
  const port = +(flag('port') || 5173);
  const token = hasFlag('token') ? Math.random().toString(36).slice(2, 10) : null;
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.css': 'text/css' };
  const MAX_BODY = 2 * 1024 * 1024;   // 2MB：patches 数组远用不到，超出即拒（P0-4 体积限制）
  createServer((req, res) => {
    let u;
    try { u = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { res.writeHead(400); return res.end('{"error":"bad url"}'); }
    /* P0-4：编辑器与场景同源加载，无需跨域 → 不再回 CORS 头；带 Origin 的跨源 POST 直接拒 */
    const origin = req.headers['origin'];
    if (origin && !origin.startsWith('http://localhost') && !origin.startsWith('http://127.0.0.1')) {
      res.writeHead(403); return res.end('{"error":"cross-origin refused"}');
    }
    /* 人工编辑器「保存」的落点：只写 patches 区，先备份 .bak，统一走 applyBatch 校验闸 */
    if (req.method === 'POST' && u === '/__save') {
      if (token) {
        const t = req.headers['x-token'] || new URL(req.url, 'http://localhost').searchParams.get('token') || '';
        if (t !== token) { res.writeHead(403); return res.end('{"error":"token 不匹配"}'); }
      }
      let body = '', over = false;
      req.on('data', c => { body += c; if (body.length > MAX_BODY) { over = true; req.destroy(); } });
      req.on('error', () => {});
      req.on('end', () => {
        if (over) return;
        res.setHeader('content-type', 'application/json');
        let arr;
        try { arr = JSON.parse(body); } catch { res.writeHead(400); return res.end('{"error":"body 不是 JSON"}'); }
        /* P0-4：文件名白名单 + 根目录真实路径校验（分隔符感知，堵 rootX 前缀兄弟目录） */
        const name = (flag('file') || new URL(req.url, 'http://localhost').searchParams.get('file')
          || req.headers['x-file'] || entry || 'index.html')
          .split(/[\\/]/).pop().replace(/[^\w.\-]/g, '');
        if (!/^[\w.\-]+\.html?$/i.test(name)) { res.writeHead(400); return res.end('{"error":"文件名不合法: ' + name + '"}'); }
        const target = resolve(root, name);
        if (target !== root && !target.startsWith(root + (root.endsWith('\\') || root.endsWith('/') ? '' : /[\\/]/.test(root.slice(-1)) ? '' : require('node:path').sep))) {
          res.writeHead(400); return res.end('{"error":"路径越界"}');
        }
        if (!existsSync(target)) { res.writeHead(400); return res.end('{"error":"文件不存在: ' + name + '"}'); }
        const src = readFileSync(target, 'utf8');
        if (!region(src, P_OPEN, P_CLOSE)) { res.writeHead(400); return res.end('{"error":"' + name + ' 没有 patches 区（先跑 upgrade）"}'); }
        const r = applyBatch(readPatches(src), arr, manifest(src), configDefaults(src), entities(src).map(e => e.id));
        if (!r.ok) { res.writeHead(400); console.log('✗ 拒绝 ' + name + ' → ' + r.error); return res.end(JSON.stringify({ error: r.error })); }
        writeFileSync(target + '.bak', src, 'utf8');
        writeFileSync(target, setRegion(src, P_OPEN, P_CLOSE, patchesBlock(r.merged)), 'utf8');
        res.writeHead(200);
        console.log('✓ 写回 ' + name + ' ' + r.merged.length + ' 条（.bak 已留）');
        res.end(JSON.stringify({ ok: true, count: r.merged.length, file: name, bak: name + '.bak' }));
      });
      return;
    }
    let f = join(root, u === '/' ? (entry || 'index.html') : u);
    const rp = resolve(f);
    if (!existsSync(rp) || (rp !== root && !rp.startsWith(root + (root.endsWith('\\') || root.endsWith('/') ? '' : /[\\/]/.test(root.slice(-1)) ? '' : require('node:path').sep)))) { res.writeHead(404); return res.end('404'); }
    if (!/\.[a-z0-9]+$/i.test(rp)) f = join(rp, 'index.html');
    else f = rp;
    const body = readFileSync(f);
    res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
    res.end(body);
  }).listen(port, '127.0.0.1', () => console.log(`serving ${root} → http://localhost:${port}/${entry}${token ? ' (token: ' + token + ')' : ''}
   人工编辑器：node edit3d.mjs editor <scene.html> --install 后开 http://localhost:${port}/editor.html?src=${entry || 'index.html'}${token ? '&token=' + token : ''}`));
  return;
}

if (cmd === 'editor') {
  const { p, src } = read(file);
  const dir = dirname(p);
  const host = join(dir, 'editor.html');
  const name = p.split(/[\\/]/).pop();
  const ours = t => /3d-edit host v1/.test(t);
  const want = hasFlag('remove') ? 'remove' : hasFlag('status') ? 'status' : 'install';
  if (want === 'status') {
    if (!existsSync(host)) { console.log('! 未安装（跑 editor <file> --install）'); process.exit(1); }
    const oursOk = ours(readFileSync(host, 'utf8'));
    console.log((oursOk ? '✓ ' : '! ') + '宿主页面在位: ' + host + (oursOk ? '' : '  ⚠ 不是本技能装的，别覆盖'));
    console.log('  场景 kit: ' + (/kit:\s*'v1\.3'/.test(src) ? 'v1.3 ✓' : '需要 sync 到 v1.3 ✗'));
    console.log('  契约 controls: ' + (/three:\s*\{[^}]*controls/.test(src) ? '有 ✓'
      : '缺 ✗（拖 gizmo 会同时转相机；在 SCENE.three 里补 controls）'));
    process.exit(0);
  }
  if (want === 'remove') {
    if (!existsSync(host)) return ok('没有可移除的 editor.html');
    if (!ours(readFileSync(host, 'utf8'))) die(host + ' 不是本技能装的文件，拒绝删除（自己确认后再手动删）');
    rmSync(host);
    return ok('已移除 ' + host + '（场景文件本来就没被改过，patches/kit 区不受影响）');
  }
  if (!region(src, P_OPEN, P_CLOSE) || !region(src, KIT_MARK_OPEN, KIT_MARK_CLOSE))
    die('场景缺 patches/kit 区：先跑 upgrade + sync', 3);
  if (!/kit:\s*'v1\.3'/.test(src)) console.warn('! 场景 kit 不像 v1.3 —— 先跑 sync，否则编辑器会提示版本不匹配');
  if (existsSync(host) && !ours(readFileSync(host, 'utf8')))
    die('目录里已有非本技能装的 editor.html，拒绝覆盖: ' + host);
  writeFileSync(host, readFileSync(resolve(here, '../assets/editor.html'), 'utf8'), 'utf8');
  ok('已装宿主编辑器 → ' + host);
  console.log(`用法：node edit3d.mjs serve ${name} --port 8765
     然后浏览器打开 http://localhost:8765/editor.html?src=${name}
   场景文件本身一个字节都没多（UI 不进场景），只依赖它的 kit v1.3 + patches 区。`);
  return;
}

const { p, src } = read(file);

if (cmd === 'manifest') {
  const man = manifest(src), cfg = configDefaults(src);
  const show = (d, v) => d.kind === 'color' && typeof v === 'number' ? '#' + v.toString(16).padStart(6, '0') : v;
  const rows = man.map(d => ({ ...d, value: show(d, d.path.split('.').reduce((a, k) => (a == null ? a : a[k]), cfg)) }));
  if (!rows.length) die('没找到 const MANIFEST = [...]（v1.0 老文件？先跑 upgrade）', 3);
  console.log(flags.includes('--json') ? J(rows)
    : rows.map(r => `${r.path.padEnd(20)} ${String(r.effect).padEnd(8)} ${String(r.value).padEnd(12)} ${r.label || ''}${r.desc ? ' — ' + r.desc : ''}`).join('\n')
      + `\n\n共 ${rows.length} 个可编辑参数（hot ${rows.filter(r => r.effect === 'hot').length} / rebuild ${rows.filter(r => r.effect !== 'hot').length}）`);
  return;
}

if (cmd === 'entities') {
  const list = entities(src, flag('like'));
  if (!list.length) die('没解析到 SCENE.reg(...) 实体注册', 3);
  console.log(flags.includes('--json') ? J(list) : list.map(e => `${e.id.padEnd(24)} ${e.group.padEnd(10)} ${e.label}`).join('\n') + `\n\n共 ${list.length} 个实体`);
  return;
}

if (cmd === 'list') {
  let ps;
  try { ps = readPatches(src); } catch (e) { die(e.message, 3); }
  console.log(ps.length ? ps.map((x, i) => `${String(i + 1).padStart(3)}  ${J(x).replace(/\n\s*/g, ' ')}`).join('\n') + `\n\n共 ${ps.length} 条` : '（无编辑，出厂状态）');
  return;
}

if (cmd === 'check') {
  const issues = [];
  const say = (cond, label, extra) => { console.log((cond ? '✓ ' : '✗ ') + label + (extra ? '  ' + extra : '')); if (!cond) issues.push(label); };
  say(!!region(src, P_OPEN, P_CLOSE), 'patches 标记区在位');
  const kr = region(src, KIT_MARK_OPEN, KIT_MARK_CLOSE);
  say(!!kr, 'kit 标记区在位');
  if (kr) {
    const synced = kr.body.trim() === kitSource().trim();
    console.log((synced ? '✓ ' : '! ') + 'kit 与技能 assets/editkit.js 同步' + (synced ? '' : '（跑 sync 更新）'));
    if (!synced) issues.push('kit 未同步');
  }
  say(/kit:\s*'v1\.3'/.test(src), 'kit 版本 v1.3（人工编辑器依赖）', '低于 v1.3 时 editor.html 会拒绝装载');
  say(/three:\s*\{[^}]*\bcontrols\b/.test(src), 'SCENE.three 契约含 controls',
    /three:\s*\{[^}]*\bcontrols\b/.test(src) ? '' : '缺则拖 gizmo 会同时转相机');
  let patches;
  try { patches = readPatches(src); say(true, 'patches 可解析 ' + patches.length + ' 条'); }
  catch (e) { patches = []; say(false, 'patches 解析', e.message); }
  const man = manifest(src);
  const invalid = applyBatch([], patches, man, configDefaults(src)).ok ? null : '存在非法 op';
  say(!invalid, 'patches 全部是合法 op', invalid || '');
  say(/window\.SCENE\s*=/.test(src), 'SCENE 契约在位');
  say(/const\s+CONFIG\s*=/.test(src), 'CONFIG 在位');
  say(man.length > 0, 'MANIFEST 解析成功', man.length + ' 参数');
  const dupMan = man.map(d => d.path).filter((p2, i, a) => a.indexOf(p2) !== i);
  say(!dupMan.length, 'MANIFEST path 唯一', dupMan.join(', '));
  const ids = entities(src).map(e => e.id);
  const dupId = ids.filter((x, i, a) => a.indexOf(x) !== i);
  say(!dupId.length, '实体注册 id（字面量）唯一', dupId.join(', '));
  const anchors = [...src.matchAll(/\/\*@([a-z0-9][a-z0-9-]*)@\*\//g)].map(m => m[1]);
  const dupA = anchors.filter((x, i, a) => a.indexOf(x) !== i);
  say(anchors.length > 0, '规则锚点', anchors.length + ' 个' + (anchors.length ? ': ' + anchors.join(', ') : ''));
  say(!dupA.length, '锚点名唯一', '重复: ' + dupA.join(', '));
  say(/\[(3d-creat|3d-edit)\] OK/.test(src), '自检锚点日志在位（[3d-edit] OK，旧产物 [3d-creat] OK 亦可）');
  const host = join(dirname(p), 'editor.html');
  console.log(existsSync(host) ? '✓ 人工编辑宿主页在位 ' + host
    : '! 未装人工编辑器（node edit3d.mjs editor ' + p.split(/[\\/]/).pop() + ' --install）');
  console.log(issues.length ? '✗ 体检不过 ' + issues.length + ' 项: ' + issues.join(' / ') : '✓ 全绿');
  process.exit(issues.length ? 3 : 0);
}

if (cmd === 'find') {
  const q = (flags[0] || '').trim();
  const man = manifest(src).filter(d => [d.path, d.label, d.desc || '', ...(d.aliases || [])].join(' ').includes(q));
  const ent = entities(src).filter(e => (e.id + e.label + e.group).includes(q));
  console.log(J({ query: q, params: man, entities: ent.slice(0, 40), total: { params: man.length, entities: ent.length } }));
  if (!man.length && !ent.length) console.error('（无命中：换词再 find，或用 manifest/entities 全量看）');
  return;
}

if (cmd === 'apply') {
  if (region(src, P_OPEN, P_CLOSE) === null && !src.includes(P_OPEN))
    die('没有 patches 区，先跑 upgrade', 3);
  const man = manifest(src), cfg = configDefaults(src);
  let ps;
  try { ps = readPatches(src); } catch (e) { die(e.message, 3); }
  const batch = [];
  for (const s of all('set')) {
    const i = s.indexOf('='); if (i < 0) die(`--set 需要 path=value，得到 ${s}`);
    batch.push({ op: 'param', path: s.slice(0, i).trim(), value: parseVal(s.slice(i + 1).trim()) });
  }
  for (const s of all('entity')) {
    const i = s.indexOf(':'), j = s.indexOf('=', i);
    if (i < 0 || j < 0) die(`--entity 需要 id:prop=value，得到 ${s}`);
    batch.push({ op: 'entity', id: s.slice(0, i).trim(), prop: s.slice(i + 1, j).trim(), value: parseVal(s.slice(j + 1).trim()) });
  }
  for (const v of all('preset')) batch.push({ op: 'preset', value: parseVal(v) });
  for (const j of all('json')) {
    try { batch.push(...JSON.parse(j)); }
    catch (e) { die('--json 不是合法 JSON: ' + e.message); }
  }
  if (!batch.length) die('没有要应用的编辑：给 --set / --entity / --preset / --json');

  /* P0-3：CLI 与编辑器保存共用 applyBatch 校验闸（param 范围/add 冲突/remove 时序一次过） */
  const dyn = entities(src).some(e => e.id.includes('${'));
  const known = dyn ? null : entities(src).map(e => e.id);
  const r = applyBatch(ps, batch, man, cfg, known);
  if (!r.ok) die(r.error);
  const note = flag('note');
  if (note) batch.forEach(x => { x.note = note; });
  writePatches({ p, src }, r.merged);
  ok(`${batch.length} 条已写入 ${p}（累计 ${r.merged.length}，.bak 已留）`);
  console.log(batch.map(x => '  · ' + J(x).replace(/\n\s*/g, ' ')).join('\n'));
  console.log('下一步：serve + 浏览器打开，看 CITY.editLog()/shot 复核；不满意用 undo');
  return;
}

if (cmd === 'undo') {
  /* P0-2：n 必须是正整数——v1.3 的 splice(-n) 在 n=0/NaN/负数时会从头部删光全部历史 */
  const raw = flags[0] || '1';
  const n = /^\d+$/.test(raw) ? parseInt(raw, 10) : NaN;
  if (!Number.isInteger(n) || n < 1) die(`undo 次数必须是正整数，得到 ${raw}（0 会清空全部历史，明确拒绝）`);
  let ps;
  try { ps = readPatches(src); } catch (e) { die(e.message, 3); }
  if (!ps.length) return ok('已经是出厂状态，无需 undo');
  if (n > ps.length) console.warn(`! 请求丢弃 ${n} 条，历史只有 ${ps.length} 条——按可用的最大值执行（.bak 仍可整页回滚）`);
  const dropped = ps.splice(-Math.min(n, ps.length));
  writePatches({ p, src }, ps);
  ok(`丢弃 ${dropped.length} 条: ${dropped.map(d => d.path || d.id || d.op).join(', ') || '(无)'}（剩余 ${ps.length}）`);
  return;
}

if (cmd === 'clear') {
  writePatches({ p, src }, []);
  ok('patches 已清空（回出厂状态，.bak 已留）: ' + p);
  return;
}

if (cmd === 'sync' || cmd === 'upgrade') {
  let out = src;
  const placeholder = '/*@3d-edit:kit@*/';
  const kitBlock = () => KIT_MARK_OPEN + '\n' + kitSource() + '\n' + KIT_MARK_CLOSE + '\n';
  if (out.includes(placeholder)) out = out.replace(placeholder, kitBlock());
  else if (region(out, KIT_MARK_OPEN, KIT_MARK_CLOSE)) out = setRegion(out, KIT_MARK_OPEN, KIT_MARK_CLOSE, kitSource());
  else if (cmd === 'upgrade') {
    const i = out.lastIndexOf('</script>');
    if (i < 0) die('找不到 </script>，无法定位插入点', 3);
    out = out.slice(0, i) + '\n/* ============ 3d-edit kit（由 edit3d.mjs sync 维护） ============ */\n'
      + kitBlock() + '\n' + out.slice(i);
  } else die('没有 kit 标记区，先跑 upgrade', 3);

  if (cmd === 'upgrade') {
    if (region(out, P_OPEN, P_CLOSE)) { console.warn('! 已有 patches 区，跳过'); }
    else {
      const i = out.search(/const\s+CONFIG\s*=/);
      if (i < 0) die('找不到 CONFIG，插入点不明（手工把 patches 区放到 CONFIG 之前）', 3);
      out = out.slice(0, i) + `/* 3d-edit patches 区（edit3d.mjs 维护） */\n${P_OPEN}\nwindow.__3D_EDITS__ = [];\n${P_CLOSE}\n\n` + out.slice(i);
    }
  }
  write({ p, src: out });
  ok(`${cmd} 完成: ${p}`);
  if (cmd === 'upgrade') console.log(`
⚠ upgrade 只装运行时。要真正可编辑，还需在场景里补 SCENE 契约（否则控制台会打 [3d-edit] SKIP）：
  1) 把生成几何的代码包成 build*() + rebuild()，让参数改动能重建；
  2) 加 const MANIFEST = [...]（每个参数：path/label/kind/min/max/step/effect/aliases/desc，hot 的写 apply）；
  3) 给可指认的对象加 SCENE.reg(id, target, {label, group})，实例用 {index:k}，id 要跨 rebuild 稳定；
  4) 末尾加 window.SCENE = { meta, THREE, CONFIG, home, three, manifest, rebuild, regQueue:[], reg(...a){this.regQueue.push(a)} };
  照抄参考：本技能 assets/template.html 的第 5/7/10 节（契约/注册/rebuild 三节）。`);
  return;
}

die(`未知命令 ${cmd}（--help 看用法）`);
}

try { main(); }
catch (e) { die(e.message || String(e), 3); }
