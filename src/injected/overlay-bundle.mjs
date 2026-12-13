function installOverlay(version) {
  const HOST_ATTRIBUTE = 'data-voice-recorder-host';
  const COMPOSER = '[data-agent-composer-root]';
  const INPUT_BOX = '[data-testid="agent-input-box"]';
  const EDITOR = '[contenteditable="true"][aria-label="Message input"]';
  const HOLD_MS = 250;
  const MIN_MS = 200;
  if (window.__voiceRecorderVersion === version && document.querySelectorAll(`[${HOST_ATTRIBUTE}]`).length === 1) return;
  for (const existing of document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)) {
    try { existing.__voiceRecorderDispose?.(); } catch {}
    existing.remove();
  }
  window.__voiceRecorderVersion = version;
  const host = document.createElement('div');
  host.setAttribute(HOST_ATTRIBUTE, version);
  host.style.cssText = 'display:inline-flex;position:relative;z-index:20;vertical-align:middle';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
    :host{font:inherit;color:var(--color-text-primary,#e6e6e6);display:inline-flex;align-items:center;position:relative}
    button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--color-border-primary,rgba(255,255,255,.12));background:var(--color-background-secondary,rgba(255,255,255,.06));border-radius:8px;padding:5px 12px;font-size:12.5px;font-weight:500;line-height:1.4;transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease}
    button:hover{background:var(--color-background-tertiary,rgba(255,255,255,.12))} button:disabled{opacity:.45;cursor:not-allowed}
    .mic-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center}
    .mic{width:32px;height:32px;padding:0;border-radius:9999px;border:none;background:transparent;display:inline-flex;align-items:center;justify-content:center;color:var(--color-text-secondary,#b4b4b4);transition:background-color 140ms ease,color 140ms ease}
    .mic:hover,.mic:focus-visible{background:var(--color-background-tertiary,rgba(255,255,255,.10));color:var(--color-text-primary,#f0f0f0);outline:none}
    .mic svg{width:17px;height:17px;display:block}
    .tip{position:absolute;bottom:calc(100% + 9px);left:50%;transform:translateX(-50%) translateY(3px);white-space:nowrap;padding:5px 12px;border-radius:9999px;background:var(--color-background-primary,#171717);border:1px solid var(--color-border-primary,rgba(255,255,255,.14));color:var(--color-text-primary,#ececec);font-size:12px;font-weight:500;line-height:1.35;box-shadow:0 6px 20px rgba(0,0,0,.48);pointer-events:none;opacity:0;transition:opacity 120ms ease,transform 120ms ease;z-index:2147483001}
    .mic-wrap:hover .tip,.mic-wrap:focus-within .tip{opacity:1;transform:translateX(-50%) translateY(0)}
    .mic-wrap.recording .tip{opacity:0 !important}
    .card{position:fixed;z-index:2147483000;right:24px;bottom:110px;width:min(316px,calc(100vw - 32px));box-sizing:border-box;padding:12px 14px;border:1px solid var(--color-border-primary,rgba(255,255,255,.14));border-radius:14px;background:var(--color-background-primary,#1a1a1d);box-shadow:0 12px 36px rgba(0,0,0,.55);color:var(--color-text-primary,#ececec);display:flex;flex-direction:column;gap:10px}
    .hidden{display:none !important}
    .head{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .head-left{display:flex;align-items:center;gap:7px;min-width:0}
    .head-right{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .dot{width:7px;height:7px;border-radius:9999px;background:#60a5fa;flex-shrink:0}
    .dot.live{background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.22);animation:vr-pulse 1.2s ease-in-out infinite}
    @keyframes vr-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(.85)}}
    .title{font-size:12.5px;font-weight:500;color:var(--color-text-secondary,#b8b8c0);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .time{font-size:12px;font-weight:600;color:var(--color-text-primary,#e8e8ee);font-variant-numeric:tabular-nums}
    .close-btn{width:22px;height:22px;padding:0;border:none;border-radius:6px;background:transparent;color:var(--color-text-secondary,#8e8e98);display:inline-flex;align-items:center;justify-content:center;font-size:15px;line-height:1}
    .close-btn:hover{background:rgba(255,255,255,.10);color:var(--color-text-primary,#f0f0f0)}
    .player{display:flex;align-items:center;gap:10px;height:40px;padding:0 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}
    .play-btn{width:26px;height:26px;padding:0;border-radius:9999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.08);color:var(--color-text-primary,#f0f0f0);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;font-size:11px;line-height:1}
    .play-btn:hover{background:rgba(255,255,255,.16)}
    .wave{flex:1;height:28px;display:flex;align-items:center;justify-content:space-between;gap:2px}
    .bar{flex:1;max-width:4px;min-width:2px;border-radius:9999px;background:#6b93f8;height:4px;transition:height 70ms ease}
    .error-msg{font-size:12px;color:#ff9c9c;line-height:1.4;margin:0}
    .actions{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .actions-right{display:flex;align-items:center;gap:6px}
    .ghost{background:transparent;border-color:transparent;color:var(--color-text-secondary,#9e9ea8);padding:5px 8px}
    .ghost:hover{background:rgba(239,68,68,.12);color:#fca5a5}
    .danger{background:#dc2626;border-color:#dc2626;color:#fff}
    .danger:hover{background:#b91c1c;border-color:#b91c1c}
    .primary{background:#3b6ef5;border-color:#3b6ef5;color:#fff}
    .primary:hover{background:#2d5ce0;border-color:#2d5ce0}
  </style><span class="mic-wrap"><button class="mic" type="button" aria-label="录制并发送音频"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0"/><path d="M12 17v4"/><path d="M8.5 21h7"/><circle cx="19" cy="5" r="2" fill="currentColor" stroke="none"/></svg></button><span class="tip" role="tooltip">录制并发送音频</span></span><section class="card hidden" role="dialog" aria-label="语音录音"><div class="head"><div class="head-left"><span class="dot"></span><span class="title">按住录音，点击可锁定</span></div><div class="head-right"><span class="time">0:00</span><button class="close-btn" type="button" aria-label="关闭并丢弃">×</button></div></div><div class="player"><button class="play-btn hidden" type="button" aria-label="试听">▶</button><div class="wave" aria-hidden="true">${'<i class="bar"></i>'.repeat(36)}</div></div><div class="error-msg hidden" aria-live="polite"></div><div class="actions"></div></section>`;
  const micWrap = shadow.querySelector('.mic-wrap');
  const mic = shadow.querySelector('.mic');
  const card = shadow.querySelector('.card');
  const dot = shadow.querySelector('.dot');
  const status = shadow.querySelector('.title');
  const time = shadow.querySelector('.time');
  const closeBtn = shadow.querySelector('.close-btn');
  const playBtn = shadow.querySelector('.play-btn');
  const errorBox = shadow.querySelector('.error-msg');
  const bars = [...shadow.querySelectorAll('.bar')];
  const actions = shadow.querySelector('.actions');
  const editor = () => document.querySelector(EDITOR);
  const composer = () => document.querySelector(COMPOSER);
  const inputBox = () => document.querySelector(INPUT_BOX) ?? composer();
  let state = 'idle';
  let stream;
  let context;
  let source;
  let processor;
  let analyser;
  let animation;
  let startedAt = 0;
  let durationMs = 0;
  let capturedSampleRate = 48000;
  let samples = [];
  let wavBlob;
  let objectUrl;
  let holdTimer;
  let previewAudio;
  let previewContext;
  let previewSource;
  let previewAnalyser;
  let previewAnimation;
  let previewButton;

  function stopPreview(restoreStatus = true) {
    if (previewAnimation) cancelAnimationFrame(previewAnimation);
    previewAnimation = null;
    if (previewAudio) {
      previewAudio.onended = null;
      try { previewAudio.pause(); previewAudio.currentTime = 0; } catch {}
    }
    previewAudio = null;
    try { previewSource?.disconnect(); previewAnalyser?.disconnect(); } catch {}
    previewSource = previewAnalyser = null;
    if (previewContext && previewContext.state !== 'closed') void previewContext.close().catch(() => {});
    previewContext = null;
    for (const bar of bars) bar.style.height = '4px';
    playBtn.textContent = '▶';
    playBtn.setAttribute('aria-label', '试听');
    if (restoreStatus && state === 'review') {
      time.textContent = formatTime(durationMs);
      clearError();
      status.textContent = '录音完成';
    }
  }

  function updatePreviewWaveform() {
    if (!previewAudio || previewAudio.paused || !previewAnalyser) return;
    const data = new Uint8Array(previewAnalyser.fftSize);
    previewAnalyser.getByteTimeDomainData(data);
    const amplitude = data.reduce((sum, value) => sum + Math.abs(value - 128), 0) / data.length;
    for (let index = 0; index < bars.length; index += 1) {
      bars[index].style.height = `${4 + Math.min(22, (0.35 + Math.random() * 0.9) * amplitude * 1.6)}px`;
    }
    time.textContent = `${formatTime(previewAudio.currentTime * 1000)} / ${formatTime(durationMs)}`;
    previewAnimation = requestAnimationFrame(updatePreviewWaveform);
  }

  function togglePreview() {
    if (previewAudio) {
      stopPreview(true);
      return;
    }
    if (!objectUrl) return;
    try {
      const audio = new Audio(objectUrl);
      const ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audio);
      const ana = ctx.createAnalyser();
      ana.fftSize = 256;
      src.connect(ana);
      ana.connect(ctx.destination);
      previewAudio = audio;
      previewContext = ctx;
      previewSource = src;
      previewAnalyser = ana;
      playBtn.textContent = '■';
      playBtn.setAttribute('aria-label', '结束试听');
      clearError();
      status.textContent = '正在试听';
      audio.onended = () => stopPreview(true);
      void audio.play().then(() => {
        if (previewAudio === audio) previewAnimation = requestAnimationFrame(updatePreviewWaveform);
      }).catch(error => {
        stopPreview(false);
        setError(`预览播放失败：${error.message}`);
      });
    } catch (error) {
      stopPreview(false);
      setError(`预览播放失败：${error.message}`);
    }
  }

  function releaseAudio() {
    if (animation) cancelAnimationFrame(animation);
    animation = null;
    try { processor?.disconnect(); source?.disconnect(); analyser?.disconnect(); } catch {}
    processor = source = analyser = null;
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream = null;
    if (context && context.state !== 'closed') void context.close().catch(() => {});
    context = null;
  }

  function reset() {
    clearTimeout(holdTimer);
    stopPreview(false);
    releaseAudio();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    wavBlob = null;
    previewButton = null;
    samples = [];
    state = 'idle';
    card.classList.add('hidden');
    playBtn.classList.add('hidden');
    dot.classList.remove('live');
    micWrap.classList.remove('recording');
    actions.replaceChildren();
    clearError();
    status.textContent = '按住录音，点击可锁定';
    mic.disabled = false;
  }

  function formatTime(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function updateWaveform() {
    if (!analyser || state !== 'recording_pressing' && state !== 'recording_locked') return;
    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    const amplitude = data.reduce((sum, value) => sum + Math.abs(value - 128), 0) / data.length;
    for (let index = 0; index < bars.length; index += 1) bars[index].style.height = `${4 + Math.random() * amplitude * 1.5}px`;
    time.textContent = formatTime(Date.now() - startedAt);
    animation = requestAnimationFrame(updateWaveform);
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function setError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove('hidden');
  }

  function makeButton(label, action, variant = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (variant) button.className = variant;
    button.addEventListener('click', action);
    return button;
  }

  function showRecordingControls() {
    positionCard();
    playBtn.classList.add('hidden');
    dot.classList.add('live');
    const discard = makeButton('丢弃', reset, 'ghost');
    const right = document.createElement('div');
    right.className = 'actions-right';
    right.append(makeButton('结束录音', stopRecording, 'danger'));
    actions.replaceChildren(discard, right);
  }

  function showReview() {
    positionCard();
    stopPreview(false);
    state = 'review';
    dot.classList.remove('live');
    card.classList.remove('hidden');
    clearError();
    time.textContent = formatTime(durationMs);
    status.textContent = '录音完成';
    const canAttach = durationMs >= MIN_MS && wavBlob && wavBlob.size > 44;
    playBtn.classList.toggle('hidden', !canAttach);
    playBtn.disabled = !canAttach;
    const discard = makeButton('丢弃', reset, 'ghost');
    const attach = makeButton('附加', () => void attachAudio(false));
    const send = makeButton('发送', () => void attachAudio(true), 'primary');
    attach.disabled = send.disabled = !canAttach;
    const right = document.createElement('div');
    right.className = 'actions-right';
    right.append(attach, send);
    actions.replaceChildren(discard, right);
    if (!canAttach) setError('录音不足 200 毫秒或 WAV 数据为空，请重新录制。');
  }

  function positionCard() {
    const root = composer();
    if (!root) return;
    const bounds = root.getBoundingClientRect();
    card.style.right = `${Math.max(16, window.innerWidth - bounds.right)}px`;
    card.style.bottom = `${Math.max(16, window.innerHeight - bounds.top + 10)}px`;
  }

  function makeWav(floatSamples, sampleRate) {
    const targetRate = 16000;
    const outputLength = Math.max(1, Math.round(floatSamples.length * targetRate / sampleRate));
    const bytes = new ArrayBuffer(44 + outputLength * 2);
    const view = new DataView(bytes);
    const tag = (offset, value) => [...value].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
    tag(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); tag(8, 'WAVE'); tag(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true); view.setUint32(28, targetRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, 'data'); view.setUint32(40, outputLength * 2, true);
    for (let index = 0; index < outputLength; index += 1) {
      const position = index * sampleRate / targetRate;
      const left = Math.min(Math.floor(position), floatSamples.length - 1);
      const right = Math.min(left + 1, floatSamples.length - 1);
      const fraction = position - left;
      const sample = Math.max(-1, Math.min(1, floatSamples[left] * (1 - fraction) + floatSamples[right] * fraction));
      view.setInt16(44 + index * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
    }
    return bytes;
  }

  async function beginRecording() {
    if (state !== 'idle') return;
    state = 'recording_pressing';
    startedAt = Date.now();
    samples = [];
    durationMs = 0;
    card.classList.remove('hidden');
    micWrap.classList.add('recording');
    clearError();
    status.textContent = '正在请求麦克风…';
    showRecordingControls();
    holdTimer = setTimeout(() => {
      if (state === 'recording_pressing') status.textContent = '录音中 · 松开即结束';
    }, HOLD_MS);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('此 renderer 不支持 getUserMedia');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (state !== 'recording_pressing' && state !== 'recording_locked') { releaseAudio(); return; }
      context = new AudioContext();
      capturedSampleRate = context.sampleRate;
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = event => samples.push(new Float32Array(event.inputBuffer.getChannelData(0)));
      source.connect(analyser);
      source.connect(processor);
      processor.connect(context.destination);
      status.textContent = state === 'recording_locked' ? '录音中 · 点击“结束录音”完成' : '录音中 · 松开停止，短按可锁定';
      animation = requestAnimationFrame(updateWaveform);
    } catch (error) {
      releaseAudio();
      state = 'review';
      setError(`无法开始录音：${error.message}`);
      actions.replaceChildren(makeButton('关闭', reset));
    }
  }

  function stopRecording() {
    if (!['recording_pressing', 'recording_locked'].includes(state)) return;
    clearTimeout(holdTimer);
    durationMs = Date.now() - startedAt;
    releaseAudio();
    const total = samples.reduce((sum, chunk) => sum + chunk.length, 0);
    if (total > 0) {
      const merged = new Float32Array(total);
      let offset = 0;
      for (const chunk of samples) { merged.set(chunk, offset); offset += chunk.length; }
      const wav = makeWav(merged, capturedSampleRate);
      wavBlob = new Blob([wav], { type: 'audio/wav' });
      objectUrl = URL.createObjectURL(wavBlob);
    }
    showReview();
  }

  function attachmentMetrics(container) {
    const durationMatches = (container.textContent || '').match(/\d+:\d{2}\s*\/\s*\d+:\d{2}/g) || [];
    const buttonCount = container.querySelectorAll('button').length;
    const selector = '[data-testid*="attachment" i],[data-testid*="file" i],[data-attachment-id],[data-file-name],audio,[class*="attachment" i],[class*="file-pill" i]';
    const mediaNodes = new Set(container.querySelectorAll(selector));
    return { durationCount: durationMatches.length, buttonCount, mediaNodes };
  }

  function hasNewAttachment(container, before) {
    const after = attachmentMetrics(container);
    if (after.durationCount > before.durationCount) return true;
    if (after.buttonCount > before.buttonCount) return true;
    return [...after.mediaNodes].some(node => !before.mediaNodes.has(node));
  }

  const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  async function waitForAttachment(container, before, timeoutMs = 900) {
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      if (hasNewAttachment(container, before)) return true;
      await wait(40);
    }
    return false;
  }

  async function tryFileInput(container, root, file, before) {
    const input = container.querySelector('input[type="file"][multiple]') ?? root.querySelector('input[type="file"]');
    if (!input) return false;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'files')?.set;
      if (!setter) return false;
      setter.call(input, transfer.files);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return waitForAttachment(container, before);
    } catch (error) { setError(`文件输入附加失败：${error.message}`); return false; }
  }

  async function tryPaste(container, file, before) {
    const target = editor();
    if (!target) return false;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      target.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
      return waitForAttachment(container, before);
    } catch { return false; }
  }

  async function tryDrop(container, root, file, before) {
    const target = root ?? container;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      return waitForAttachment(container, before);
    } catch { return false; }
  }

  async function attachAudio(sendAfterAttach) {
    stopPreview(false);
    if (state !== 'review' || !wavBlob || durationMs < MIN_MS || wavBlob.size <= 44) {
      setError('录音过短或 WAV 数据为空，无法附加。');
      return;
    }
    const root = composer();
    const container = inputBox();
    if (!root || !container) { setError('找不到当前 composer，录音仍保留在卡片中。'); return; }
    state = sendAfterAttach ? 'submitting' : 'review';
    actions.querySelectorAll('button').forEach(button => { button.disabled = true; });
    clearError();
    status.textContent = '正在附加 WAV…';
    const file = new File([wavBlob], `recording-${Date.now()}.wav`, { type: 'audio/wav', lastModified: Date.now() });
    const before = attachmentMetrics(container);
    let attached = await tryFileInput(container, root, file, before);
    if (!attached) attached = await tryPaste(container, file, before);
    if (!attached) attached = await tryDrop(container, root, file, before);
    if (!attached) {
      state = 'review';
      status.textContent = '附加失败';
      setError('未检测到新的 composer 附件。录音仍保留，可重试或丢弃。');
      actions.querySelectorAll('button').forEach(button => { button.disabled = false; });
      return;
    }
    if (!sendAfterAttach) { reset(); return; }
    status.textContent = '附件已确认，正在发送…';
    await wait(160);
    const isPopupTrigger = btn => btn.hasAttribute('aria-haspopup') || /model|模型|auto|权限|录制|voice|语音|添加|context/i.test(`${btn.getAttribute('aria-label') || ''} ${btn.textContent || ''}`);
    const findSendButton = () => {
      const explicit = [...container.querySelectorAll('button[aria-label*="Send" i],button[aria-label*="发送"],button[data-testid*="send" i],button[data-testid*="submit" i]')]
        .find(btn => !btn.disabled && !isPopupTrigger(btn));
      if (explicit) return explicit;
      const nativeMic = root.querySelector(NATIVE_MIC_SELECTOR);
      if (nativeMic?.parentElement) {
        const siblings = [...nativeMic.parentElement.querySelectorAll('button')]
          .filter(btn => btn !== nativeMic && !btn.closest(`[${HOST_ATTRIBUTE}]`) && !btn.disabled && !isPopupTrigger(btn));
        if (siblings.length > 0) return siblings[siblings.length - 1];
      }
      const boxRect = container.getBoundingClientRect();
      const rightSideButtons = [...root.querySelectorAll('button')]
        .filter(btn => !btn.closest(`[${HOST_ATTRIBUTE}]`) && !btn.disabled && !isPopupTrigger(btn))
        .filter(btn => btn.getBoundingClientRect().left > boxRect.left + boxRect.width * 0.6);
      return rightSideButtons[rightSideButtons.length - 1] ?? null;
    };
    const sendButton = findSendButton();
    if (sendButton) sendButton.click();
    else {
      const input = editor();
      if (!input) { state = 'review'; setError('找不到可用的发送按钮或编辑器，附件已保留且未发送。'); return; }
      input.focus();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    }
    reset();
  }

  mic.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    mic.setPointerCapture?.(event.pointerId);
    void beginRecording();
  });
  mic.addEventListener('pointerup', () => {
    if (state === 'recording_pressing') {
      if (Date.now() - startedAt < HOLD_MS) { state = 'recording_locked'; status.textContent = '录音中 · 点击“结束录音”完成'; }
      else stopRecording();
    }
  });
  closeBtn.addEventListener('click', reset);
  playBtn.addEventListener('click', togglePreview);
  const onKeyDown = event => {
    if (event.key === 'Escape' && state !== 'idle') {
      event.preventDefault();
      event.stopPropagation();
      reset();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  mic.addEventListener('pointercancel', () => { if (state === 'recording_pressing') stopRecording(); });
  window.addEventListener('blur', () => { if (state === 'recording_pressing') stopRecording(); });

  const NATIVE_MIC_SELECTOR = '[aria-label="录制语音备忘"],[aria-label*="voice memo" i],[aria-label*="dictate" i],[aria-label*="录制音频"]';
  const mount = () => {
    for (const other of document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)) {
      if (other !== host) {
        try { other.__voiceRecorderDispose?.(); } catch {}
        other.remove();
      }
    }
    if (host.isConnected) return;
    const footer = document.querySelector('[data-agent-composer-root]');
    const box = document.querySelector('[data-testid="agent-input-box"]');
    if (!footer || !box || !box.contains(footer)) return;
    const nativeRecord = footer.querySelector(NATIVE_MIC_SELECTOR);
    if (nativeRecord) {
      let row = nativeRecord.parentElement;
      while (row && row !== footer && row.querySelectorAll('button').length < 2) {
        row = row.parentElement;
      }
      if (row) {
        const directChildren = [...row.children].filter(el => el !== host && !el.hasAttribute(HOST_ATTRIBUTE));
        const rightmost = directChildren[directChildren.length - 1];
        if (rightmost && rightmost !== nativeRecord && !rightmost.contains(nativeRecord)) {
          rightmost.insertAdjacentElement('beforebegin', host);
          return;
        }
      }
      nativeRecord.insertAdjacentElement('beforebegin', host);
      return;
    }
    footer.append(host);
  };
  const observer = new MutationObserver(mount);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mount();
  host.__voiceRecorderDispose = () => { observer.disconnect(); window.removeEventListener('keydown', onKeyDown, true); reset(); };
}

export function buildOverlayBundle(version = '5') {
  return `(${installOverlay.toString()})(${JSON.stringify(version)})`;
}
