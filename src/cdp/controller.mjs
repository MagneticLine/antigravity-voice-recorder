import { discoverDevTools } from './devtools-port.mjs';
import { CdpClient } from './client.mjs';
import { createVoiceDeviceReader } from './user-settings.mjs';
import { buildOverlayBundle } from '../injected/overlay-bundle.mjs';

const OVERLAY_KEY = 'data-voice-recorder-host';
const PORTAL_KEY = 'data-voice-recorder-portal';
const OVERLAY_VERSION = '12';

export class CdpController {
  #clients = new Map();
  #lastErrors = new Map();
  #timer;
  #disposed = false;
  #bundle = buildOverlayBundle(OVERLAY_VERSION);
  #discoverFn;
  #clientFactory;
  #readVoiceDeviceId;

  constructor(options = {}) {
    this.intervalMs = options.intervalMs ?? 1500;
    this.onError = options.onError ?? (error => process.stderr.write(`[voice-recorder] ${error.message}\n`));
    this.#discoverFn = options.discover ?? discoverDevTools;
    this.#clientFactory = options.createClient ?? ((url, opts) => new CdpClient(url, opts));
    this.#readVoiceDeviceId = options.readVoiceDeviceId ?? createVoiceDeviceReader();
  }

  #reportError(key, error) {
    const message = error instanceof Error ? error.message : String(error);
    if (this.#lastErrors.get(key) === message) return;
    this.#lastErrors.set(key, message);
    this.onError(error instanceof Error ? error : new Error(message));
  }

  #clearError(key) {
    this.#lastErrors.delete(key);
  }

  start() {
    if (this.#timer || this.#disposed) return;
    void this.poll();
    this.#timer = setInterval(() => void this.poll(), this.intervalMs);
    this.#timer.unref?.();
  }

  async poll() {
    if (this.#disposed) return;
    let discovery;
    try {
      discovery = await this.#discoverFn();
      this.#clearError('discover');
    } catch (error) {
      this.#reportError('discover', error);
      return;
    }
    const pages = discovery.targets.filter(target => target.type === 'page' && target.webSocketDebuggerUrl && (target.title?.includes('Antigravity') || target.url?.includes('127.0.0.1:')));
    const liveIds = new Set(pages.map(page => page.id));
    for (const [id, client] of this.#clients) {
      if (!liveIds.has(id) || client.isOpen === false) {
        try { client.close(); } catch {}
        this.#clients.delete(id);
        this.#clearError(`target:${id}`);
      }
    }
    const preferredDeviceId = await this.#readVoiceDeviceId().catch(() => '');
    await Promise.all(pages.map(page => this.#inject(page, preferredDeviceId)));
  }

  async #inject(page, preferredDeviceId = '') {
    const errKey = `target:${page.id}`;
    try {
      let client = this.#clients.get(page.id);
      if (!client || client.isOpen === false) {
        client = this.#clientFactory(page.webSocketDebuggerUrl, {
          onClose: () => {
            if (this.#clients.get(page.id) === client) this.#clients.delete(page.id);
          },
        });
        await client.connect();
        this.#clients.set(page.id, client);
      }
      const deviceExpr = `window.__voiceRecorderPreferredDeviceId=${JSON.stringify(preferredDeviceId)};`;
      await client.evaluate(`(()=>{${deviceExpr}if(window.__voiceRecorderVersion==='${OVERLAY_VERSION}'&&typeof window.__voiceRecorderDispose==='function')return 'present';try{window.__voiceRecorderDispose?.();}catch{}for(const el of document.querySelectorAll('[${OVERLAY_KEY}]')){try{el.__voiceRecorderDispose?.();}catch{}el.remove();}for(const portal of document.querySelectorAll('[${PORTAL_KEY}]')){portal.remove();}${this.#bundle}\nreturn 'injected'})()`);
      this.#clearError(errKey);
    } catch (error) {
      const dead = this.#clients.get(page.id);
      if (dead) {
        try { dead.close(); } catch {}
        this.#clients.delete(page.id);
      }
      this.#reportError(errKey, new Error(`CDP target ${page.id}: ${error.message}`));
    }
  }

  async dispose() {
    this.#disposed = true;
    clearInterval(this.#timer);
    await Promise.all([...this.#clients.values()].map(async client => {
      try { await client.evaluate(`(()=>{try{window.__voiceRecorderDispose?.();}catch{}delete window.__voiceRecorderDispose;delete window.__voiceRecorderVersion;delete window.__voiceRecorderPreferredDeviceId;for(const host of document.querySelectorAll('[${OVERLAY_KEY}]')){try{host.__voiceRecorderDispose?.();}catch{}host.remove();}for(const portal of document.querySelectorAll('[${PORTAL_KEY}]')){portal.remove();}return true})()`); } catch (error) { this.onError(error); }
      client.close();
    }));
    this.#clients.clear();
    this.#lastErrors.clear();
  }
}
