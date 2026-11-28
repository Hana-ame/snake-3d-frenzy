/**
 * @file harness/canvas-api.mjs
 * @description Atlas canvas API 封装——供人/脚本快速画图、读图、反身更新。
 *
 * 用法：
 *   import { inspect, applyOps, upsertWidget, connect, setProgress } from './canvas-api.mjs';
 *   const { revision, nodes } = await inspect('snake-arch-diagram');
 *   await applyOps('snake-arch-diagram', [{ op:'create_widget', id:'x', title:'X' }]);
 */
const BASE = process.env.ATLAS_BASE_URL || 'http://127.0.0.1:8099';
const KEY = process.env.AGENT_API_KEY || 'change-me-agent-key';

const headers = { 'X-Agent-Api-Key': KEY, 'Content-Type': 'application/json' };

/** 读取房间实时状态（revision + 全部节点/连线摘要） */
export async function inspect(room) {
  const res = await fetch(`${BASE}/api/rooms/${room}/agent/state`, { headers });
  if (!res.ok) throw new Error(`inspect ${room} failed: ${res.status}`);
  const j = await res.json();
  return { revision: j.revision, summary: j.summary, raw: j };
}

/** 原子批量执行 ops（自动带当前 revision 乐观锁） */
export async function applyOps(room, ops, opts = {}) {
  const { revision } = await inspect(room);
  const res = await fetch(`${BASE}/api/rooms/${room}/ops`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ actor: opts.actor || 'harness', expectedRevision: revision, ops }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(`applyOps failed: ${JSON.stringify(j.error || j)}`);
  return j;
}

/** 创建或更新一个控件（幂等） */
export async function upsertWidget(room, id, title, body, extra = {}) {
  const { summary } = await inspect(room);
  const exists = (summary?.nodes || []).some((n) => n.id === id);
  const op = exists
    ? { op: 'update_widget', id, ...(title ? { title } : {}), ...(body ? { body } : {}), ...extra }
    : { op: 'create_widget', id, title, body, ...extra };
  return applyOps(room, [op]);
}

/** 连线（source → target，带可选 label） */
export async function connect(room, source, target, label) {
  return applyOps(room, [{ op: 'connect_edge', source, target, ...(label ? { label } : {}) }]);
}

/** 更新进度卡片（常用：把 progress 控件 body 设为进度文本） */
export async function setProgress(room, text, id = 'progress') {
  return upsertWidget(room, id, null, text);
}

/** 读 blueprint（完整节点 body，比 inspect 更全） */
export async function blueprint(room) {
  const res = await fetch(`${BASE}/api/rooms/${room}/blueprint`, { headers });
  const j = await res.json();
  return { serverRevision: j.serverRevision, nodes: j.blueprint?.nodes || {}, edges: j.blueprint?.edges || [] };
}
