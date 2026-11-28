/**
 * @file harness/pi-agent.mjs
 * @description pi agent 调用封装——读图、施工、反身写回 canvas。
 *
 * 用法：
 *   import { piPrompt, buildFromDesign, reflexUpdate } from './pi-agent.mjs';
 *   await piPrompt('snake-build', '实现 index.html...');
 *   await reflexUpdate('snake-build', 'progress', '✅架构 ✅渲染');
 */
const PI_RUNNER = process.env.PI_RUNNER_URL || 'http://127.0.0.1:4000';
const ADMIN_KEY = process.env.PI_ADMIN_KEY || 'change-me-pi-admin-key';

const headers = { Authorization: `Bearer ${ADMIN_KEY}`, 'Content-Type': 'application/json' };

/** 发送 prompt 到 pi agent 会话（返回后不等待完成，用 pollState 轮询） */
export async function piPrompt(room, nodeId, message, opts = {}) {
  const { backend = 'pi', maxTurns = 8, autoApproveUi = true } = opts;
  const res = await fetch(`${PI_RUNNER}/pi/admin/${room}/${nodeId}/prompt`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ message, backend, stopCondition: { autoApproveUi, maxTurns } }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(`piPrompt failed: ${JSON.stringify(j.error || j)}`);
  return j;
}

/** 轮询会话直到 idle 或超时（返回 outputText + modifiedFiles） */
export async function pollState(room, nodeId, timeoutMs = 120000, intervalMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await sleep(intervalMs);
    const res = await fetch(`${PI_RUNNER}/pi/admin/${room}/${nodeId}/state`, { headers });
    const j = await res.json();
    if (j.status === 'idle') return { status: j.status, outputText: j.outputText, modifiedFiles: j.modifiedFiles };
    if (j.status === 'exited') return { status: j.status, outputText: j.outputText };
  }
  return { status: 'timeout' };
}

/** 一键：发 prompt + 等完成 */
export async function runPi(room, nodeId, message, opts = {}) {
  await piPrompt(room, nodeId, message, opts);
  return pollState(room, nodeId, opts.timeoutMs || 120000);
}

/** 反身写回 canvas 进度（agent 调 atlas_apply_ops 更新进度卡片） */
export async function reflexUpdate(room, nodeId, progressText, designRoom = 'snake-arch-diagram', progressId = 'progress') {
  const msg = `调用 atlas_apply_ops 工具，参数：room=${designRoom}, ops=[{op:"update_widget", id:"${progressId}", body:"${progressText}"}]。只做这一件事。`;
  return runPi(room, nodeId, msg, { maxTurns: 3, timeoutMs: 90000 });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
