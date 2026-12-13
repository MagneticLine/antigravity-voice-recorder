import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function candidatePortPaths(env = process.env, platform = process.platform) {
  const paths = [];
  const explicit = String(env.ANTIGRAVITY_DEVTOOLS_PORT_FILE || '').trim();
  if (explicit) paths.push(explicit);

  if (platform === 'win32') {
    const appData = env.APPDATA || join(env.USERPROFILE || homedir(), 'AppData', 'Roaming');
    const localAppData = env.LOCALAPPDATA || join(env.USERPROFILE || homedir(), 'AppData', 'Local');
    paths.push(
      join(appData, 'Antigravity', 'DevToolsActivePort'),
      join(appData, 'Antigravity IDE', 'DevToolsActivePort'),
      join(localAppData, 'Antigravity', 'DevToolsActivePort'),
    );
  } else if (platform === 'darwin') {
    const home = env.HOME || homedir();
    paths.push(
      join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'),
      join(home, 'Library', 'Application Support', 'Antigravity IDE', 'DevToolsActivePort'),
    );
  } else {
    const home = env.HOME || homedir();
    const xdg = env.XDG_CONFIG_HOME || join(home, '.config');
    paths.push(
      join(xdg, 'Antigravity', 'DevToolsActivePort'),
      join(xdg, 'antigravity', 'DevToolsActivePort'),
      join(xdg, 'Antigravity IDE', 'DevToolsActivePort'),
    );
  }
  return [...new Set(paths)];
}

export function parseDevToolsActivePort(contents) {
  const lines = String(contents).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const port = Number(lines[0]);
  const browserPath = lines[1];
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !browserPath?.startsWith('/devtools/browser/')) {
    throw new Error('Invalid DevToolsActivePort contents');
  }
  return { port, browserPath };
}

export async function readDevToolsPort(filePath) {
  return parseDevToolsActivePort(await readFile(filePath, 'utf8'));
}

export async function discoverDevTools(options = {}) {
  const paths = options.paths ?? candidatePortPaths(options.env, options.platform);
  const fetchImpl = options.fetch ?? fetch;
  let lastError;
  for (const filePath of paths) {
    try {
      const parsed = await readDevToolsPort(filePath);
      const baseUrl = `http://127.0.0.1:${parsed.port}`;
      const [versionResponse, targetsResponse] = await Promise.all([fetchImpl(`${baseUrl}/json/version`), fetchImpl(`${baseUrl}/json/list`)]);
      if (!versionResponse.ok || !targetsResponse.ok) throw new Error(`CDP HTTP status ${versionResponse.status}/${targetsResponse.status}`);
      return { ...parsed, baseUrl, version: await versionResponse.json(), targets: await targetsResponse.json(), filePath };
    } catch (error) { lastError = error; }
  }
  throw new Error(`Unable to discover Antigravity DevTools port${lastError ? `: ${lastError.message}` : ''}`);
}
