#!/usr/bin/env node
/**
 * @file atlas-mcp-bridge.mjs
 * @description 桥接 host pi-runner 与容器内 atlas MCP server。
 *   pi 通过 stdin/stdout 与本进程的 MCP 协议交互，本进程把每条 JSON-RPC 转发到
 *   `docker exec -i atlas-workshop node /app/atlas/dist-server/mcp-server.mjs`（stdio MCP）。
 *   这样 host 上的 pi agent 能通过 atlas_apply_ops/atlas_inspect_room 反身控制 canvas。
 */
import { spawn } from 'node:child_process';

const CONTAINER = process.env.ATLAS_CONTAINER || 'atlas-workshop';
const MCP_CMD = process.env.ATLAS_MCP_CMD || 'node';
const MCP_PATH = process.env.ATLAS_MCP_PATH || '/app/atlas/dist-server/mcp-server.mjs';
const BASE_URL = process.env.ATLAS_BASE_URL || 'http://127.0.0.1:8099';
const AGENT_KEY = process.env.AGENT_API_KEY || 'change-me-agent-key';

// 启动容器内 MCP server（stdio）
const child = spawn('docker', [
  'exec', '-i', CONTAINER,
  'env',
  `ATLAS_BASE_URL=${BASE_URL}`,
  `AGENT_API_KEY=${AGENT_KEY}`,
  MCP_CMD, MCP_PATH,
], { stdio: ['pipe', 'pipe', 'pipe'] });

// pi stdin -> MCP child stdin
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  if (!child.stdin.destroyed) child.stdin.write(chunk);
});

// MCP child stdout -> pi stdout
child.stdout.setEncoding('utf8');
child.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
});

// 容器 MCP stderr -> 我们的 stderr（便于排查）
child.stderr.setEncoding('utf8');
child.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
});

child.on('exit', (code, signal) => {
  process.exit(code ?? 0);
});
process.on('SIGTERM', () => { try { child.kill('SIGTERM'); } catch {} process.exit(0); });
process.on('SIGINT', () => { try { child.kill('SIGINT'); } catch {} process.exit(0); });
