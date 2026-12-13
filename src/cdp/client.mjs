export class CdpClient {
  #socket;
  #nextId = 0;
  #pending = new Map();
  #closed = false;
  #onClose;

  constructor(webSocketDebuggerUrl, options = {}) {
    this.url = webSocketDebuggerUrl;
    this.#onClose = options.onClose ?? null;
  }

  get isOpen() {
    return !this.#closed && this.#socket?.readyState === WebSocket.OPEN;
  }

  async connect() {
    if (this.#socket) return this;
    this.#socket = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.#socket.addEventListener('open', resolve, { once: true });
      this.#socket.addEventListener('error', () => reject(new Error(`CDP websocket connection failed: ${this.url}`)), { once: true });
    });
    this.#socket.addEventListener('message', event => this.#handleMessage(event.data));
    this.#socket.addEventListener('close', () => {
      this.#closed = true;
      this.#failPending(new Error('CDP websocket closed'));
      this.#onClose?.();
    });
    return this;
  }

  send(method, params = {}, options = {}) {
    if (this.#closed || this.#socket?.readyState !== WebSocket.OPEN) return Promise.reject(new Error('CDP websocket is not open'));
    const id = ++this.#nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.#pending.delete(id); reject(new Error(`CDP request timed out: ${method}`)); }, options.timeoutMs ?? 5000);
      this.#pending.set(id, { resolve, reject, timer });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, options = {}) {
    const response = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, options);
    if (response.error) throw new Error(response.error.message);
    if (response.result?.exceptionDetails) throw new Error(response.result.exceptionDetails.text ?? 'Renderer evaluation failed');
    return response.result?.result?.value;
  }

  #handleMessage(data) {
    let message;
    try { message = JSON.parse(String(data)); } catch { return; }
    const pending = this.#pending.get(message.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.#pending.delete(message.id);
    pending.resolve(message);
  }

  #failPending(error) {
    for (const pending of this.#pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.#pending.clear();
  }

  close() {
    this.#closed = true;
    this.#failPending(new Error('CDP client disposed'));
    if (this.#socket && this.#socket.readyState < WebSocket.CLOSING) this.#socket.close();
  }
}
