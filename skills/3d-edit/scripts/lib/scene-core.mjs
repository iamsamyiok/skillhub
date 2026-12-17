#!/usr/bin/env node
/* ============================================================================
 * scene-core.mjs — 3d-edit 纯函数核心层（v1.4.0 拆分自 edit3d.mjs）
 *
 * 数据边界：本模块只做「解析 / 校验 / 变换」，不做 IO、不退出进程。
 * 所有函数返回值或抛 Error(msg)，由 CLI / serve 各自决定如何呈现。
 *
 * 安全设计（v1.4.0）：
 *   - parseLiteral：纯 JSON → 受限字面量 → 明确失败的三级解析，
 *     全程不执行代码（替代 v1.3 的 Function 求值，P0-1）
 *   - applyBatch：CLI apply 与编辑器「保存」共用同一校验闸（P0-3），
 *     按顺序在临时状态上验证每个 op（含 param 范围 / add 唯一性 / remove 只删 add 产物）
 *   - 每条关系都可追溯到证据（MANIFEST / SCENE.reg 字面量）
 * ==========================================================================*/

/* ---------- 标记区常量 ---------- */
export const KIT_MARK_OPEN = '//<<3d-edit:kit';
export const KIT_MARK_CLOSE = '//<</3d-edit:kit>>';
export const P_OPEN = '//<<3d-edit:patches>>';
export const P_CLOSE = '//<</3d-edit:patches>>';
export const XF_PROPS = new Set(['visible', 'translate', 'scale', 'rotateY', 'rotate']);
export const MF_PROPS = new Set(['color', 'emissive', 'emissiveIntensity', 'opacity', 'roughness', 'metalness', 'intensity']);
export const KINDS = new Set(['box', 'cyl', 'cone', 'sphere', 'torus', 'plane']);

/* ---------- 受限字面量解析（P0-1：全程不执行代码） ---------- */
const isSafeKey = k => /^[A-Za-z_$][\w$]*$/.test(k);
/* 输出目标是 JSON：键名必须带引号（isSafeKey 保证无需转义） */
const jquote = k => isSafeKey(k) ? `"${k}"` : JSON.stringify(k);

/** 单引号字符串 → 双引号（不处理转义以外的内容；含转义时保守拒绝走下一级） */
function sqToJson(seg) {
  if (/\\/.test(seg)) return null;                    // 有转义序列：交给更严格路径
  return '"' + seg.replace(/"/g, '\\"') + '"';
}

/** 去注释（仅 // 行注释与 /* 块注释，字符串字面量内的 // 不动） */
function stripComments(s) {
  let out = '', i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') {        // 字符串原样保留
      const q = c; out += c; i++;
      while (i < s.length && s[i] !== q) { if (s[i] === '\\') { out += s[i] + (s[i + 1] || ''); i += 2; } else { out += s[i]; i++; } }
      out += q; i++;
      continue;
    }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; continue; }
    out += c; i++;
  }
  return out;
}

/** 跳过函数值（键后是 `(` 开头或 标识符+`=>`/`(` 的运行时回调）：平衡扫描到同层 `,` 或容器闭合符 */
function skipValueAt(s, i, n) {
  let depth = 0;
  while (i < n) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') { i++; while (i < n && s[i] !== c) { if (s[i] === '\\') i++; i++; } i++; continue; }
    if (c === '(' || c === '[' || c === '{') { depth++; i++; continue; }
    if (c === ')' || c === ']' || c === '}') { if (depth === 0) return i; depth--; i++; continue; }
    if (c === ',' && depth === 0) return i;          // 值结束，主循环会处理这个逗号
    i++;
  }
  return n;                                           // 文件尾（缺闭合符会在 JSON.parse 阶段报错）
}

/**
 * 受限 JS 字面量 → JSON 可解析文本。
 * 只允许：对象/数组/字符串(单双引号)/数字/true/false/null + 无引号键。
 * 函数值（`apply: v => ...` 这类运行时回调）被**跳过**——数据字段保留、代码不进离线层；
 * 裸标识符引用（非关键字且非函数的标识符值）直接抛错——这正是 P0-1 要杜绝的执行面。
 */
function literalToJson(src) {
  let s = stripComments(src).trim();
  let out = '', i = 0;
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (c === '{' || c === '[' || c === ',' || c === ':') { out += c; i++; continue; }
    if (c === '}' || c === ']') { out += c; i++; continue; }
    if (c === '"' || c === "'") {
      const q = c; let j = i + 1, seg = '';
      while (j < n && s[j] !== q) { if (s[j] === '\\') { seg += s[j] + (s[j + 1] || ''); j += 2; } else { seg += s[j]; j++; } }
      if (j >= n) throw new Error('字符串未闭合');
      out += (q === "'") ? (sqToJson(seg) ?? JSON.stringify(seg)) : s.slice(i, j + 1);
      i = j + 1; continue;
    }
    if (c === '`') throw new Error('模板串不支持离线解析');
    if (/\s/.test(c)) { out += ' '; i++; continue; }
    // 数字 / true / false / null
    const m = /^(-?\d+(\.\d+)?([eE][-+]?\d+)?)/.exec(s.slice(i));
    if (m) { out += m[1]; i += m[1].length; continue; }
    const kw = /^(true|false|null)\b/.exec(s.slice(i));
    if (kw) { out += kw[1]; i += kw[1].length; continue; }
    // 无引号键（仅当后面跟着 ':'）
    const km = /^([A-Za-z_$][\w$]*)\s*:/.exec(s.slice(i));
    if (km) {
      const mark = out.length;
      out += jquote(km[1]) + ':'; i += km[0].length;   // 消费完整 'key:'（含冒号）
      /* P0-1：键值若是函数（`(` 开头或 标识符+`=>`/`(`），跳过整个值——数据字段保留，代码不执行 */
      let k = i; while (k < n && /\s/.test(s[k])) k++;
      const idm = /^([A-Za-z_$][\w$]*)/.exec(s.slice(k));
      if (s[k] === '(' || (idm && /^(=>\s*|\()/.test(s.slice(k + idm[1].length).replace(/^\s+/, '')))) {
        const end = skipValueAt(s, k, n);
        i = (s[end] === ',') ? end + 1 : end;          // 连同值后的分隔逗号一起消费，避免双逗号
        out = out.slice(0, mark);                      // 函数值不入产物：连键一起回滚
        continue;
      }
      continue;
    }
    throw new Error('出现不受支持的表达式（标识符/变量引用）: ' + s.slice(i, i + 24));
  }
  // 尾逗号清理（JSON 不允许）
  return out.replace(/,(\s*[}\]])/g, '$1');
}

/**
 * parseLiteral — 三级解析：JSON → 受限字面量 → 失败(抛错, 不执行任何代码)
 * P0-1：替代 v1.3 的 Function 求值。旧场景的 JS 字面量写法仍可读，
 * 含函数调用/变量的恶意或意外内容会明确报错并提示迁移。
 */
export function parseLiteral(src, what = '数据块') {
  const t = (src || '').trim();
  if (!t) return null;
  try { return JSON.parse(t); } catch { /* 走受限字面量 */ }
  let converted;
  try { converted = literalToJson(t); }
  catch (e) {
    throw new Error(`${what}不是纯 JSON/受限字面量（${e.message}）。` +
      `v1.4 起不再执行代码：请把该字段改为纯 JSON 数据，或删除此函数值字段。`);
  }
  try { return JSON.parse(converted); }
  catch (e) {
    const pm = /position (\d+)/.exec(e.message);
    const pos = pm ? +pm[1] : 0;
    const ctx = converted.slice(Math.max(0, pos - 60), pos + 40);
    throw new Error(`${what}受限解析后仍不是合法 JSON（${e.message}；出错点上下文: …${ctx}…）。` +
      `v1.4 起不再执行代码：请修复该段数据的字面量写法。`);
  }
}

/* ---------- 标记区 ---------- */
export function region(src, open, close) {
  const a = src.indexOf(open), b = src.indexOf(close);
  if (a < 0 || b < 0) return null;
  return { start: a, end: b + close.length, body: src.slice(a + open.length, b) };
}
export const stripMarks = (s, name) =>
  s.split('\n').filter(l => !new RegExp('^\\s*\\/\\/<<\\/?3d-edit:(?:' + name + ')').test(l)).join('\n').trim();

export function setRegion(src, open, close, body) {
  const r = region(src, open, close);
  if (!r) return src;
  const re = new RegExp('^\\s*' + close.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n?');
  let tail = src.slice(r.end);
  while (re.test(tail)) tail = tail.replace(re, '');
  return src.slice(0, r.start) + open + '\n' + stripMarks(body, 'kit|ui|patches').trim() + '\n' + close + tail;
}

/* ---------- patches ---------- */
export function readPatches(src) {
  const r = region(src, P_OPEN, P_CLOSE);
  if (!r) return [];
  const m = r.body.match(/window\.__3D_EDITS__\s*=\s*(\[[\s\S]*\])/);
  if (!m) return [];
  try { return parseLiteral(m[1], 'patches 区') || []; }
  catch (e) { throw new Error('patches 区解析失败: ' + e.message); }
}
export const patchesBlock = arr =>
  `window.__3D_EDITS__ = ${arr.length ? '[\n' + arr.map(p => ' ' + JSON.stringify(p)).join(',\n') + '\n]' : '[]'};`;

/* ---------- 场景侧清单（静态解析） ---------- */
export function manifest(src) {
  const m = src.match(/const\s+MANIFEST\s*=\s*(\[[\s\S]*?\n\]);/);
  if (!m) return [];
  const arr = parseLiteral(m[1], 'MANIFEST');
  return (arr || []).map(d => ({ path: d.path, label: d.label, kind: d.kind || 'number',
    effect: d.effect || 'rebuild', min: d.min, max: d.max, step: d.step,
    unit: d.unit, aliases: d.aliases || [], desc: d.desc }));
}
export function configDefaults(src) {
  const m = src.match(/const\s+CONFIG\s*=\s*(\{[\s\S]*?\n\});/);
  if (!m) return {};
  try { return parseLiteral(m[1].replace(/\/\/[^\n]*/g, ''), 'CONFIG') || {}; }
  catch { return {}; }   // CONFIG 仅用于展示当前值，解析失败不阻塞只读命令
}
export function entities(src, like) {
  const out = [];
  const re = /SCENE\.reg\(\s*(`[^`]*`|'[^']*'|"[^"]*")\s*,([\s\S]*?)\{([\s\S]*?)\}\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    const id = m[1].replace(/[`'"]/g, '');
    const meta = m[3] || '';
    const label = (meta.match(/label:\s*(`[^`]*`|'[^']*')/) || [, ''])[1].replace(/[`']/g, '');
    const group = (meta.match(/group:\s*'([^']*)'/) || [, ''])[1];
    if (like && !(id.includes(like) || label.includes(like) || group.includes(like))) continue;
    out.push({ id, label, group });
  }
  return out;
}

/* ---------- 校验（纯函数：返回错误串或 null） ---------- */
export function parseVal(s) {
  if (/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(s)) return +s;
  if (/^0x[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (s === 'true' || s === 'false') return s === 'true';
  if (/^\[.*\]$/.test(s) || /^\{.*\}$/.test(s)) return JSON.parse(s);
  return s;
}
export function checkParamError(p, man, cfg) {
  const d = man.find(x => x.path === p.path);
  if (!d) {
    const near = man.filter(x => x.path.includes(p.path) || (x.aliases || []).some(a => p.path.includes(a))).map(x => x.path);
    return `未知参数 ${p.path}` + (near.length ? `；近似候选: ${near.slice(0, 6).join(', ')}` : '；先跑 find/manifest');
  }
  const cur = p.path.split('.').reduce((a, k) => (a == null ? a : a[k]), cfg);
  if (d.kind === 'number') {
    if (typeof p.value !== 'number') return `${p.path} 需要数字，得到 ${JSON.stringify(p.value)}`;
    const lo = d.min ?? -Infinity, hi = d.max ?? Infinity;
    if (p.value < lo || p.value > hi) return `${p.path}=${p.value} 超出范围 [${lo}, ${hi}]`;
  }
  if (d.kind === 'color' && !/^(#[0-9a-fA-F]{6}|0x[0-9a-fA-F]{6}|\d+)$/.test(String(p.value)))
    return `${p.path} 需要颜色，如 #ffd9a0 / 0xffd9a0`;
  return null;
}

export function validOps(arr, man) {
  if (!Array.isArray(arr)) return '不是数组';
  for (const x of arr) {
    if (!x || typeof x !== 'object') return '元素不是对象';
    if (x.op === 'param') { if (!man.some(d => d.path === x.path)) return '未知参数 path: ' + x.path; }
    else if (x.op === 'entity') { if (!XF_PROPS.has(x.prop) && !MF_PROPS.has(x.prop)) return '未知实体属性: ' + x.prop;
      if (!x.id) return 'entity 缺 id'; }
    else if (x.op === 'preset') { /* 机位号，不入历史 */ }
    else if (x.op === 'add') { if (!/^[\w.\-]+$/.test(String(x.id || ''))) return 'add 缺 id 或含非法字符';
      if (!KINDS.has(x.kind)) return 'add 不支持的 kind: ' + x.kind + '（可用 ' + [...KINDS].join('/') + '）'; }
    else if (x.op === 'remove') { if (!x.id) return 'remove 缺 id'; }
    else return '未知 op: ' + x.op;
  }
  return null;
}

/**
 * applyBatch — P0-3 统一校验闸：CLI apply 与编辑器「保存」共用。
 * 按顺序在临时状态上验证 batch（param 范围 / add id 冲突 / remove 只删 add 产物），
 * 返回 { ok:true, merged } 或 { ok:false, error }。绝不写盘。
 */
export function applyBatch(existing, batch, man, cfg, knownIds = null) {
  const bad = validOps(batch, man);
  if (bad) return { ok: false, error: 'patch 校验不过: ' + bad };
  const merged = [...existing];
  for (const x of batch) {
    if (x.op === 'param') {
      const err = checkParamError(x, man, cfg);
      if (err) return { ok: false, error: err };
      if (x.note == null && man.find(d => d.path === x.path)?.label) x.note = man.find(d => d.path === x.path).label;
    }
    if (x.op === 'entity' && knownIds && !knownIds.includes(x.id)) {
      return { ok: false, error: `未知实体 ${x.id}；先跑 entities --like 查 id` };
    }
    if (x.op === 'add') {
      const P = x.props || {};
      for (const k of ['size', 'height', 'radius', 'depth'])
        if (P[k] != null && !isFinite(+P[k])) return { ok: false, error: `add.props.${k} 需要数字` };
      if (P.pos && (!Array.isArray(P.pos) || P.pos.length !== 3 || P.pos.some(n => !isFinite(+n))))
        return { ok: false, error: 'add.props.pos 需要 [x,y,z] 三个数字' };
      const added = merged.filter(q => q.op === 'add').map(q => q.id);
      if (added.includes(x.id)) return { ok: false, error: `add 的 id 与已有 patch 冲突: ${x.id}` };
    }
    if (x.op === 'remove') {
      const added = merged.filter(q => q.op === 'add').map(q => q.id);
      if (!added.includes(x.id))
        return { ok: false, error: `remove 只能删 op:add 加出来的物件（当前可删: ${added.join(', ') || '无'}）。原生几何属生成规则层 → 用 entity visible=false 隐藏，或走锚点手术` };
    }
  }
  merged.push(...batch);
  return { ok: true, merged };
}
