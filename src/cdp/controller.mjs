import { discoverDevTools } from './devtools-port.mjs';
import { CdpClient } from './client.mjs';
import { buildOverlayBundle } from '../injected/overlay-bundle.mjs';

const OVERLAY_KEY = 'data-voice-recorder-host';
const OVERLAY_VERSION = '7';

export class CdpController {
  #clients = new Map();
  #timer;
  #disposed = false;
  #bundle = buildOverlayBundle(OVERLAY_VERSION);

  constructor(options = {}) { this.intervalMs = options.intervalMs ?? 1500; this.onError = options.onError ?? (error => process.stderr.write(`[voice-recorder] ${error.message}\n`)); }

  start() {
    if (this.#timer || this.#disposed) return;
    void this.poll();
    this.#timer = setInterval(() => void this.poll(), this.intervalMs);
    this.#timer.unref?.();
  }

  async poll() {
    if (this.#disposed) return;
    let discovery;
    try { discovery = await discoverDevTools(); } catch (error) { this.onError(error); return; }
    const pages = discovery.targets.filter(target => target.type === 'page' && target.webSocketDebuggerUrl && (target.title?.includes('Antigravity') || target.url?.includes('127.0.0.1:')));
    const liveIds = new Set(pages.map(page => page.id));
    for (const [id, client] of this.#clients) if (!liveIds.has(id)) { client.close(); this.#clients.delete(id); }
    await Promise.all(pages.map(page => this.#inject(page)));
  }

  async #inject(page) {
    try {
      let client = this.#clients.get(page.id);
      if (!client) { client = await new CdpClient(page.webSocketDebuggerUrl).connect(); this.#clients.set(page.id, client); }
      await client.evaluate(`(()=>{if(window.__voiceRecorderVersion==='${OVERLAY_VERSION}'&&document.querySelectorAll('[${OVERLAY_KEY}]').length===1)return 'present';for(const el of document.querySelectorAll('[${OVERLAY_KEY}]')){try{el.__voiceRecorderDispose?.();}catch{}el.remove();}${this.#bundle}\nreturn 'injected'})()`);
    } catch (error) { this.onError(new Error(`CDP target ${page.id}: ${error.message}`)); }
  }

  async dispose() {
    this.#disposed = true;
    clearInterval(this.#timer);
    await Promise.all([...this.#clients.values()].map(async client => {
      try { await client.evaluate(`(()=>{delete window.__voiceRecorderVersion;for(const host of document.querySelectorAll('[${OVERLAY_KEY}]')){try{host.__voiceRecorderDispose?.();}catch{}host.remove();}return true})()`); } catch (error) { this.onError(error); }
      client.close();
    }));
    this.#clients.clear();
  }
}
