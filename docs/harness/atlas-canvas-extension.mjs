/**
 * @file atlas-canvas-extension.mjs
 * @description pi 扩展：把 Atlas canvas 的 inspect/apply 操作桥接为 pi 可调用工具。
 *   pi agent 用 atlas_inspect_room / atlas_apply_ops 反身控制 canvas 内容。
 *   底层通过 docker exec 调容器内 atlas dist-server 的 MCP（stdio JSON-RPC）。
 */
import { spawn } from "node:child_process";

const CONTAINER = process.env.ATLAS_CONTAINER || "atlas-workshop";
const MCP_PATH = "/app/atlas/dist-server/mcp-server.mjs";
// MCP server 跑在容器内，需用容器内部地址（8787=atlas 内部端口），而非宿主 8099
const BASE_URL = process.env.ATLAS_INTERNAL_URL || "http://127.0.0.1:8787";
const AGENT_KEY = process.env.AGENT_API_KEY || "change-me-agent-key";

let nextId = 1;
const pending = new Map();
let mcpReady = null;
let mcpChild = null;
let buffer = "";

function ensureMcp() {
  if (mcpChild) return mcpChild;
  mcpChild = spawn(
    "docker",
    ["exec", "-i", CONTAINER, "env", `ATLAS_BASE_URL=${BASE_URL}`, `AGENT_API_KEY=${AGENT_KEY}`, "node", MCP_PATH],
    { stdio: ["pipe", "pipe", "pipe"] }
  );
  mcpChild.stdout.setEncoding("utf8");
  mcpChild.stdout.on("data", (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id != null && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      } catch {
        // 非 JSON 行忽略
      }
    }
  });
  mcpChild.stderr.setEncoding("utf8");
  mcpChild.stderr.on("data", (chunk) => {
    process.stderr.write(`[atlas-mcp] ${chunk}`);
  });
  // initialize + initialized 握手（只做一次，复用同一 Promise）
  if (!mcpReady) {
    mcpReady = rpc("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "pi-atlas-ext", version: "1.0" },
    }).then(() => {
      notify("notifications/initialized", {});
      return mcpChild;
    });
  }
  return mcpReady;
}

function rpc(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";
    mcpChild.stdin.write(payload);
  });
}

function notify(method, params) {
  const child = ensureMcp();
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

async function callTool(name, args) {
  await ensureMcp();              // 确保握手完成后再发 tools/call
  const result = await rpc("tools/call", { name, arguments: args });
  // MCP tools/call 返回 { content: [{ type:'text', text }] }
  const text = (result.content || []).map((c) => c.text || "").join("\n");
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return parsed;
}

export default function (pi) {
  pi.registerTool({
    name: "atlas_inspect_room",
    label: "Inspect Atlas Room",
    description: "读取 Atlas Hybrid Canvas 指定房间的实时 revision 与全部控件/连线摘要。room 如 team/design 或 atlas-main。",
    parameters: {
      type: "object",
      properties: {
        room: { type: "string", description: "房间路径，如 snake-game/arch" },
      },
      required: ["room"],
    },
    async execute(_id, params) {
      const data = await callTool("atlas_inspect_room", { room: params.room });
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        details: { raw: data },
      };
    },
  });

  pi.registerTool({
    name: "atlas_apply_ops",
    label: "Apply Atlas Ops",
    description: "在 Atlas Hybrid Canvas 指定房间内原子批量创建/修改/删除控件与连线。用于反身更新 canvas 进度/架构卡片。",
    parameters: {
      type: "object",
      properties: {
        room: { type: "string", description: "房间路径，如 snake-game/arch" },
        ops: {
          type: "array",
          description: "操作数组，元素形如 {op:'update_widget', id:'progress', body:'新内容'} 或 {op:'create_widget', id, title, body}。",
          items: { type: "object" },
        },
      },
      required: ["room", "ops"],
    },
    async execute(_id, params) {
      const data = await callTool("atlas_apply_ops", { room: params.room, ops: params.ops });
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        details: { raw: data },
      };
    },
  });
}
