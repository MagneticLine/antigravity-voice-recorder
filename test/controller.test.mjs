import test from 'node:test';
import assert from 'node:assert/strict';
import { CdpController } from '../src/cdp/controller.mjs';
import { candidatePortPaths } from '../src/cdp/devtools-port.mjs';
import { createVoiceDeviceReader, extractVoiceInputDeviceId } from '../src/cdp/user-settings.mjs';
import { buildOverlayBundle } from '../src/injected/overlay-bundle.mjs';

test('CdpController deduplicates repeated discovery errors and recovers cleanly', async () => {
  const errors = [];
  let shouldFail = true;
  const controller = new CdpController({
    onError: error => errors.push(error.message),
    discover: async () => {
      if (shouldFail) throw new Error('port missing');
      return { targets: [] };
    },
  });

  await controller.poll();
  await controller.poll();
  assert.equal(errors.length, 1);
  assert.equal(errors[0], 'port missing');

  shouldFail = false;
  await controller.poll();
  shouldFail = true;
  await controller.poll();
  assert.equal(errors.length, 2);
  await controller.dispose();
});

test('CdpController reconnects automatically after a target websocket closes', async () => {
  const clients = [];
  const evaluations = [];
  const controller = new CdpController({
    onError: () => {},
    discover: async () => ({
      targets: [{ id: 'page-1', type: 'page', title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:9999/page/1' }],
    }),
    createClient: (url, opts) => {
      const fake = {
        url,
        isOpen: true,
        closed: false,
        async connect() { return this; },
        async evaluate(expr) { evaluations.push(expr); return 'injected'; },
        close() { this.isOpen = false; this.closed = true; },
        simulateDrop() { this.isOpen = false; opts?.onClose?.(); },
      };
      clients.push(fake);
      return fake;
    },
  });

  await controller.poll();
  assert.equal(clients.length, 1);
  assert.equal(evaluations.length, 1);

  // Drop connection on same target ID; next poll must reconnect
  clients[0].simulateDrop();
  await controller.poll();
  assert.equal(clients.length, 2);
  assert.equal(evaluations.length, 2);

  await controller.dispose();
  assert.equal(clients[1].closed, true);
});

test('candidatePortPaths resolves darwin and linux paths', () => {
  const macPaths = candidatePortPaths({ HOME: '/Users/demo' }, 'darwin');
  assert.ok(macPaths.some(p => p.includes('Application Support') && p.endsWith('DevToolsActivePort')));

  const linuxPaths = candidatePortPaths({ HOME: '/home/demo', XDG_CONFIG_HOME: '/home/demo/.cfg' }, 'linux');
  assert.ok(linuxPaths.some(p => p.replace(/\\/g, '/').startsWith('/home/demo/.cfg/') && p.endsWith('DevToolsActivePort')));
});

test('extractVoiceInputDeviceId and createVoiceDeviceReader read and cache userSettings.voiceInputDeviceId', async () => {
  assert.equal(extractVoiceInputDeviceId('{"userSettings":{"voiceInputDeviceId":"  dev-123  "}}'), 'dev-123');
  assert.equal(extractVoiceInputDeviceId('{"userSettings":{}}'), '');
  assert.equal(extractVoiceInputDeviceId('not-json'), '');

  let mtimeMs = 100;
  let reads = 0;
  let content = JSON.stringify({ userSettings: { voiceInputDeviceId: 'dev-a' } });
  const reader = createVoiceDeviceReader({
    configPath: '/virtual/config.json',
    stat: async () => ({ mtimeMs, size: content.length }),
    readFile: async () => { reads += 1; return content; },
  });

  assert.equal(await reader(), 'dev-a');
  assert.equal(await reader(), 'dev-a');
  assert.equal(reads, 1);

  mtimeMs = 200;
  content = JSON.stringify({ userSettings: { voiceInputDeviceId: 'dev-b' } });
  assert.equal(await reader(), 'dev-b');
  assert.equal(reads, 2);
});

test('CdpController passes configured voiceInputDeviceId into injected evaluation', async () => {
  const evaluations = [];
  let deviceId = 'dev-b2';
  const controller = new CdpController({
    onError: () => {},
    readVoiceDeviceId: async () => deviceId,
    discover: async () => ({
      targets: [{ id: 'page-1', type: 'page', title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:9999/page/1' }],
    }),
    createClient: () => ({
      isOpen: true,
      async connect() { return this; },
      async evaluate(expr) { evaluations.push(expr); return 'present'; },
      close() {},
    }),
  });

  await controller.poll();
  assert.match(evaluations[0], /__voiceRecorderPreferredDeviceId="dev-b2"/);

  deviceId = 'dev-mic';
  await controller.poll();
  assert.match(evaluations[1], /__voiceRecorderPreferredDeviceId="dev-mic"/);
  await controller.dispose();
});

test('overlay bundle v12 compiles cleanly with global dispose guard, preferred device alignment, top-layer portal, 10-minute cap and Escape handling', () => {
  const source = buildOverlayBundle('12');
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /MAX_MS\s*=\s*10\s*\*\s*60\s*\*\s*1000/);
  assert.match(source, /Escape/);
  assert.match(source, /点击\/按住录音/);
  assert.match(source, /data-voice-recorder-portal/);
  assert.match(source, /showPopover/);
  assert.match(source, /voice-start-button/);
  assert.match(source, /__voiceRecorderPreferredDeviceId/);
  assert.match(source, /__voiceRecorderDispose/);
  assert.match(source, /OverconstrainedError/);
});
