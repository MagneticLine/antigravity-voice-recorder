import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';

test('stdio MCP host responds to initialize and tools/list and exits on stdin EOF', async () => {
  const entry = resolve('src/mcp-entry.mjs');
  const child = spawn(process.execPath, [entry], { stdio: ['pipe', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => { output += chunk; });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`);
  await new Promise(resolveWait => setTimeout(resolveWait, 100));
  child.stdin.end();
  const [code] = await once(child, 'exit');
  const messages = output.trim().split(/\r?\n/).map(line => JSON.parse(line));
  assert.equal(code, 0);
  assert.equal(messages.find(message => message.id === 1)?.result?.serverInfo?.name, 'voice-recorder-host');
  assert.deepEqual(messages.find(message => message.id === 2)?.result?.tools, []);
});
