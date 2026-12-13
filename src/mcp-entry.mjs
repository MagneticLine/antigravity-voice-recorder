import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { CdpController } from './cdp/controller.mjs';

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);

function handleRpcMessage(request, onInitialize) {
  if (!request || typeof request !== 'object') return null;
  const hasId = Object.prototype.hasOwnProperty.call(request, 'id') && request.id !== undefined;
  const method = String(request.method || '');
  if (!hasId || method.startsWith('notifications/')) return null;

  if (method === 'initialize') {
    const requested = String(request.params?.protocolVersion || '').trim();
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requested) ? requested : '2025-03-26';
    onInitialize();
    return {
      jsonrpc: '2.0',
      id: request.id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'voice-recorder-host', version: '1.0.0' },
      },
    };
  }
  if (method === 'ping') return { jsonrpc: '2.0', id: request.id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id: request.id, result: { tools: [] } };
  if (method === 'resources/list') return { jsonrpc: '2.0', id: request.id, result: { resources: [] } };
  if (method === 'resources/templates/list') return { jsonrpc: '2.0', id: request.id, result: { resourceTemplates: [] } };
  if (method === 'prompts/list') return { jsonrpc: '2.0', id: request.id, result: { prompts: [] } };
  return { jsonrpc: '2.0', id: request.id, error: { code: -32601, message: `Method not found: ${method}` } };
}

export function createMcpHost(options = {}) {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const controller = options.controller ?? new CdpController();
  let disposed = false;
  let framingMode = 'line';
  let rawBuffer = Buffer.alloc(0);

  const writeResponse = (payload, mode) => {
    const serialized = JSON.stringify(payload);
    if (mode === 'lsp') {
      const byteLen = Buffer.byteLength(serialized, 'utf8');
      output.write(`Content-Length: ${byteLen}\r\n\r\n${serialized}`);
    } else {
      output.write(`${serialized}\n`);
    }
  };

  const dispatchPayload = (parsed, mode) => {
    const onInit = () => controller.start();
    if (Array.isArray(parsed)) {
      const out = parsed.map(item => handleRpcMessage(item, onInit)).filter(Boolean);
      if (out.length > 0) writeResponse(out, mode);
      return;
    }
    const response = handleRpcMessage(parsed, onInit);
    if (response) writeResponse(response, mode);
  };

  const drainBuffer = () => {
    while (rawBuffer.length > 0) {
      const preview = rawBuffer.subarray(0, Math.min(rawBuffer.length, 64)).toString('utf8');
      if (/^Content-Length:/i.test(preview.trimStart())) {
        framingMode = 'lsp';
        const crlfSep = rawBuffer.indexOf('\r\n\r\n');
        const lfSep = crlfSep < 0 ? rawBuffer.indexOf('\n\n') : -1;
        const headerEnd = crlfSep >= 0 ? crlfSep : lfSep;
        const sepLen = crlfSep >= 0 ? 4 : 2;
        if (headerEnd < 0) return;
        const headerStr = rawBuffer.subarray(0, headerEnd).toString('utf8');
        const match = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!match) {
          rawBuffer = rawBuffer.subarray(headerEnd + sepLen);
          continue;
        }
        const contentLen = Number(match[1]);
        const totalLen = headerEnd + sepLen + contentLen;
        if (rawBuffer.length < totalLen) return;
        const body = rawBuffer.subarray(headerEnd + sepLen, totalLen).toString('utf8');
        rawBuffer = rawBuffer.subarray(totalLen);
        try { dispatchPayload(JSON.parse(body), 'lsp'); } catch { /* ignore malformed frame */ }
        continue;
      }

      const nlIdx = rawBuffer.indexOf(0x0a);
      if (nlIdx < 0) return;
      const line = rawBuffer.subarray(0, nlIdx).toString('utf8').trim();
      rawBuffer = rawBuffer.subarray(nlIdx + 1);
      if (!line) continue;
      try { dispatchPayload(JSON.parse(line), framingMode); } catch { /* ignore malformed line */ }
    }
  };

  const dispose = async () => {
    if (disposed) return;
    disposed = true;
    input.removeListener('data', onData);
    await controller.dispose();
  };

  const onData = chunk => {
    if (disposed) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
    rawBuffer = rawBuffer.length === 0 ? buf : Buffer.concat([rawBuffer, buf]);
    drainBuffer();
  };

  input.on('data', onData);
  input.once('end', () => void dispose());
  input.once('close', () => void dispose());
  input.resume?.();
  return { dispose };
}

function isDirectEntry() {
  if (!process.argv[1]) return false;
  const selfPath = resolve(fileURLToPath(import.meta.url));
  const argPath = resolve(process.argv[1]);
  return process.platform === 'win32'
    ? selfPath.toLowerCase() === argPath.toLowerCase()
    : selfPath === argPath;
}

if (isDirectEntry()) {
  const host = createMcpHost();
  const shutdown = () => { void host.dispose().finally(() => process.exit(0)); };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
