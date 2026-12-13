import test from 'node:test';
import assert from 'node:assert/strict';
import { candidatePortPaths, parseDevToolsActivePort } from '../src/cdp/devtools-port.mjs';

test('parses standard two-line active port content including CRLF', () => {
  assert.deepEqual(parseDevToolsActivePort('62327\r\n/devtools/browser/session\r\n'), { port: 62327, browserPath: '/devtools/browser/session' });
});

test('rejects empty and malformed active port files', () => {
  for (const input of ['', 'abc\n/devtools/browser/x', '70000\n/devtools/browser/x', '1234\n/other/path', '1234']) {
    assert.throws(() => parseDevToolsActivePort(input), /Invalid DevToolsActivePort/);
  }
});

test('resolves Windows candidate path beneath APPDATA Antigravity directory', () => {
  const paths = candidatePortPaths({ APPDATA: 'C:\\Users\\Test\\AppData\\Roaming' }, 'win32');
  assert.ok(paths.some(path => path.endsWith('Antigravity\\DevToolsActivePort')));
  assert.equal(new Set(paths).size, paths.length);
});
