import os from 'node:os';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';

export function resolveUserConfigPath(env = process.env) {
  const home = env.USERPROFILE || env.HOME || os.homedir();
  return home ? path.join(home, '.gemini', 'config', 'config.json') : '';
}

export function extractVoiceInputDeviceId(rawJson) {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return '';
  try {
    const parsed = JSON.parse(rawJson);
    const value = parsed?.userSettings?.voiceInputDeviceId;
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

export function createVoiceDeviceReader(options = {}) {
  const env = options.env ?? process.env;
  const configPath = options.configPath ?? resolveUserConfigPath(env);
  const statFn = options.stat ?? stat;
  const readFileFn = options.readFile ?? (filePath => readFile(filePath, 'utf8'));
  let lastMtimeMs = null;
  let lastSize = null;
  let cachedDeviceId = '';

  return async function readVoiceInputDeviceId() {
    if (!configPath) return '';
    try {
      const info = await statFn(configPath);
      if (lastMtimeMs === info.mtimeMs && lastSize === info.size) {
        return cachedDeviceId;
      }
      const raw = await readFileFn(configPath);
      cachedDeviceId = extractVoiceInputDeviceId(raw);
      lastMtimeMs = info.mtimeMs;
      lastSize = info.size;
      return cachedDeviceId;
    } catch {
      lastMtimeMs = null;
      lastSize = null;
      cachedDeviceId = '';
      return '';
    }
  };
}
