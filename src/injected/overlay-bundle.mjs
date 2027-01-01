function installOverlay(version) {
  const HOST_ATTRIBUTE = 'data-voice-recorder-host';
  const PORTAL_ATTRIBUTE = 'data-voice-recorder-portal';
  const COMPOSER = '[data-agent-composer-root]';
  const INPUT_BOX = '[data-testid="agent-input-box"]';
  const EDITOR = '[contenteditable="true"][aria-label="Message input"]';
  const HOLD_MS = 250;
  const MIN_MS = 200;
  const MAX_MS = 10 * 60 * 1000;
  const TARGET_RATE = 16000;
  const MAX_PCM_SAMPLES = TARGET_RATE * (MAX_MS / 1000);
  if (window.__voiceRecorderVersion === version && typeof window.__voiceRecorderDispose === 'function') return;
  try { window.__voiceRecorderDispose?.(); } catch {}
  for (const existing of document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)) {
    try { existing.__voiceRecorderDispose?.(); } catch {}
    existing.remove();
  }
  for (const existingPortal of document.querySelectorAll(`[${PORTAL_ATTRIBUTE}]`)) {
    existingPortal.remove();
  }
  window.__voiceRecorderVersion = version;
  let disposed = false;
  const host = document.createElement('div');
  host.setAttribute(HOST_ATTRIBUTE, version);
  host.style.cssText = 'display:inline-flex;position:relative;vertical-align:middle;margin:0 4px 0 -2px';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
    :host{font:inherit;color:var(--color-text-primary,#e6e6e6);display:inline-flex;align-items:center;position:relative}
    .mic-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center}
    .mic{width:32px;height:32px;padding:0;border-radius:9999px;border:none;background:transparent;display:inline-flex;align-items:center;justify-content:center;color:var(--color-text-secondary,#b4b4b4);cursor:pointer;transition:background-color 140ms ease,color 140ms ease}
    .mic:hover,.mic:focus-visible{background:rgba(255,255,255,.10);color:var(--color-text-primary,#f0f0f0);outline:none}
    .mic:disabled{opacity:.42;cursor:not-allowed}
    .mic svg{width:17px;height:17px;display:block}
    .tip{position:absolute;bottom:calc(100% + 9px);left:50%;transform:translateX(-50%) translateY(3px);white-space:nowrap;padding:5px 12px;border-radius:9999px;background:#161618;border:1px solid rgba(255,255,255,.11);color:#ececec;font-size:12px;font-weight:500;line-height:1.35;box-shadow:0 6px 20px rgba(0,0,0,.52);pointer-events:none;opacity:0;transition:opacity 120ms ease,transform 120ms ease;z-index:2147483001}
    .mic-wrap:hover .tip,.mic-wrap:focus-within .tip{opacity:1;transform:translateX(-50%) translateY(0)}
    .mic-wrap.recording .tip{opacity:0 !important}
  </style><span class="mic-wrap"><button class="mic" type="button" aria-label="点击/按住录音"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2.5H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5L14 2.5Z"/><path d="M14 2.5v5h5"/><path d="M9.5 14v2"/><path d="M12 11.5v5"/><path d="M14.5 13.5v3"/></svg></button><span class="tip" role="tooltip">点击/按住录音</span></span>`;
  const cardHost = document.createElement('div');
  cardHost.setAttribute(PORTAL_ATTRIBUTE, version);
  cardHost.setAttribute('popover', 'manual');
  cardHost.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:none;background:transparent;overflow:visible;pointer-events:none;z-index:2147483647';
  const cardShadow = cardHost.attachShadow({ mode: 'open' });
  cardShadow.innerHTML = `<style>
    :host{font:inherit;color:var(--color-text-primary,#e6e6e6);pointer-events:none}
    button{font:inherit;color:inherit;cursor:pointer;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);border-radius:9999px;padding:5px 12px;font-size:12px;font-weight:500;line-height:1.35;transition:background-color 140ms ease,border-color 140ms ease,color 140ms ease}
    button:hover{background:rgba(255,255,255,.12)} button:disabled{opacity:.42;cursor:not-allowed}
    .card{pointer-events:auto;position:fixed;z-index:2147483647;right:24px;bottom:110px;width:min(196px,calc(100vw - 32px));box-sizing:border-box;padding:10px 11px;border:1px solid rgba(255,255,255,.09);border-radius:12px;background:#141416;box-shadow:0 12px 32px rgba(0,0,0,.62);color:#e8e8ec;display:flex;flex-direction:column;gap:9px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
    .hidden{display:none !important}
    .head{display:flex;justify-content:space-between;align-items:center;gap:6px;padding-bottom:7px;border-bottom:1px solid rgba(255,255,255,.07)}
    .head-left{display:flex;align-items:center;gap:6px;min-width:0}
    .head-right{display:flex;align-items:center;gap:4px;flex-shrink:0}
    .dot{width:6px;height:6px;border-radius:9999px;background:#8ab4f8;flex-shrink:0}
    .dot.live{background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.20);animation:vr-pulse 1.2s ease-in-out infinite}
    @keyframes vr-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.85)}}
    .title{font-size:12px;font-weight:500;color:#a8a8b2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .time{font-size:11.5px;font-weight:600;color:#e4e4ea;font-variant-numeric:tabular-nums}
    .close-btn{width:20px;height:20px;padding:0;border:none;border-radius:9999px;background:transparent;color:#7c7c86;display:inline-flex;align-items:center;justify-content:center;font-size:14px;line-height:1}
    .close-btn:hover{background:rgba(255,255,255,.09);color:#f0f0f4}
    .player{display:flex;align-items:center;gap:8px;height:30px;padding:0 2px}
    .play-btn{width:24px;height:24px;padding:0;border-radius:9999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.07);color:#ececf0;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;font-size:10px;line-height:1}
    .play-btn:hover{background:rgba(255,255,255,.15)}
    .wave{flex:1;height:24px;display:flex;align-items:center;justify-content:space-between;gap:2px}
    .bar{flex:1;max-width:3px;min-width:2px;border-radius:9999px;background:#8ab4f8;opacity:.85;height:4px;transition:height 70ms ease}
    .error-msg{font-size:11.5px;color:#fca5a5;line-height:1.35;margin:0}
    .actions{display:flex;align-items:center;gap:6px;padding-top:2px}
    .actions button{flex:1;text-align:center}
    .danger{background:rgba(239,68,68,.16);border-color:rgba(239,68,68,.35);color:#fca5a5}
    .danger:hover{background:rgba(239,68,68,.26);border-color:rgba(239,68,68,.5)}
    .primary{background:#e8eaed;border-color:#e8eaed;color:#141416;font-weight:600}
    .primary:hover{background:#ffffff;border-color:#ffffff}
  </style><section class="card hidden" role="dialog" aria-label="语音录音"><div class="head"><div class="head-left"><span class="dot"></span><span class="title">语音录音</span></div><div class="head-right"><span class="time">0:00</span><button class="close-btn" type="button" aria-label="关闭并丢弃">×</button></div></div><div class="player"><button class="play-btn hidden" type="button" aria-label="试听">▶</button><div class="wave" aria-hidden="true">${'<i class="bar"></i>'.repeat(18)}</div></div><div class="error-msg hidden" aria-live="polite"></div><div class="actions"></div></section>`;
  const micWrap = shadow.querySelector('.mic-wrap');
  const mic = shadow.querySelector('.mic');
  const card = cardShadow.querySelector('.card');
  const dot = cardShadow.querySelector('.dot');
  const status = cardShadow.querySelector('.title');
  const time = cardShadow.querySelector('.time');
  const closeBtn = cardShadow.querySelector('.close-btn');
  const playBtn = cardShadow.querySelector('.play-btn');
  const errorBox = cardShadow.querySelector('.error-msg');
  const bars = [...cardShadow.querySelectorAll('.bar')];
  const actions = cardShadow.querySelector('.actions');
  function ensurePortal() {
    const parent = document.body ?? document.documentElement;
    if (parent && cardHost.parentElement !== parent) parent.append(cardHost);
  }
  function showCard() {
    ensurePortal();
    card.classList.remove('hidden');
    try { if (!cardHost.matches(':popover-open')) cardHost.showPopover?.(); } catch {}
  }
  function hideCard() {
    card.classList.add('hidden');
    try { if (cardHost.matches(':popover-open')) cardHost.hidePopover?.(); } catch {}
  }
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
  let pcmChunks = [];
  let totalPcmSamples = 0;
  let resampleOffset = 0;
  let wavBlob;
  let objectUrl;
  let holdTimer;
  let maxTimer;
  let recordingEpoch = 0;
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
      status.textContent = '试听中';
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
    recordingEpoch += 1;
    clearTimeout(holdTimer);
    clearTimeout(maxTimer);
    stopPreview(false);
    releaseAudio();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    wavBlob = null;
    previewButton = null;
    pcmChunks = [];
    totalPcmSamples = 0;
    resampleOffset = 0;
    state = 'idle';
    hideCard();
    playBtn.classList.add('hidden');
    dot.classList.remove('live');
    micWrap.classList.remove('recording');
    actions.replaceChildren();
    clearError();
    status.textContent = '语音录音';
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
    actions.replaceChildren(makeButton('结束录音', stopRecording, 'danger'));
  }

  function showReview(reachedLimit = false) {
    positionCard();
    stopPreview(false);
    state = 'review';
    dot.classList.remove('live');
    showCard();
    clearError();
    time.textContent = formatTime(durationMs);
    status.textContent = reachedLimit ? '已达上限' : '已录制';
    const canAttach = durationMs >= MIN_MS && wavBlob && wavBlob.size > 44;
    playBtn.classList.toggle('hidden', !canAttach);
    playBtn.disabled = !canAttach;
    const attach = makeButton('附加', () => void attachAudio(false));
    const send = makeButton('发送', () => void attachAudio(true), 'primary');
    attach.disabled = send.disabled = !canAttach;
    actions.replaceChildren(attach, send);
    if (!canAttach) setError('录音过短，请重录');
  }

  function positionCard() {
    const root = composer();
    if (!root) return;
    const bounds = root.getBoundingClientRect();
    card.style.right = `${Math.max(16, window.innerWidth - bounds.right)}px`;
    card.style.bottom = `${Math.max(16, window.innerHeight - bounds.top + 10)}px`;
  }

  function downsampleToInt16(floatChunk, sampleRate) {
    const step = sampleRate / TARGET_RATE;
    const estimated = Math.max(0, Math.ceil((floatChunk.length - resampleOffset) / step));
    if (estimated === 0) {
      resampleOffset -= floatChunk.length;
      return new Int16Array(0);
    }
    const out = new Int16Array(estimated);
    let written = 0;
    while (resampleOffset < floatChunk.length && written < out.length) {
      const i0 = Math.floor(resampleOffset);
      const i1 = Math.min(i0 + 1, floatChunk.length - 1);
      const frac = resampleOffset - i0;
      const sample = Math.max(-1, Math.min(1, floatChunk[i0] * (1 - frac) + floatChunk[i1] * frac));
      out[written++] = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
      resampleOffset += step;
    }
    resampleOffset -= floatChunk.length;
    return written === out.length ? out : out.subarray(0, written);
  }

  function buildWavFromInt16(chunks, sampleCount) {
    const bytes = new ArrayBuffer(44 + sampleCount * 2);
    const view = new DataView(bytes);
    const tag = (offset, value) => [...value].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
    tag(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); tag(8, 'WAVE'); tag(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, TARGET_RATE, true); view.setUint32(28, TARGET_RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, 'data'); view.setUint32(40, sampleCount * 2, true);
    const pcmView = new Int16Array(bytes, 44, sampleCount);
    let offset = 0;
    for (const chunk of chunks) {
      const remaining = sampleCount - offset;
      if (remaining <= 0) break;
      const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      pcmView.set(slice, offset);
      offset += slice.length;
    }
    return bytes;
  }

  async function beginRecording() {
    if (state === 'submitting') return;
    if (state !== 'idle') reset();
    const epoch = ++recordingEpoch;
    state = 'recording_pressing';
    startedAt = Date.now();
    pcmChunks = [];
    totalPcmSamples = 0;
    resampleOffset = 0;
    durationMs = 0;
    time.textContent = '0:00';
    showCard();
    micWrap.classList.add('recording');
    clearError();
    status.textContent = '启动中…';
    showRecordingControls();
    maxTimer = setTimeout(() => {
      if (epoch === recordingEpoch && (state === 'recording_pressing' || state === 'recording_locked')) {
        stopRecording({ reachedLimit: true });
      }
    }, MAX_MS);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('此 renderer 不支持 getUserMedia');
      const baseAudio = { channelCount: 1, echoCancellation: true, noiseSuppression: true };
      const preferredDeviceId = typeof window.__voiceRecorderPreferredDeviceId === 'string'
        ? window.__voiceRecorderPreferredDeviceId.trim()
        : '';
      let captured;
      if (preferredDeviceId && preferredDeviceId !== 'default') {
        try {
          captured = await navigator.mediaDevices.getUserMedia({ audio: { ...baseAudio, deviceId: { exact: preferredDeviceId } } });
        } catch (deviceError) {
          if (epoch !== recordingEpoch || (state !== 'recording_pressing' && state !== 'recording_locked')) return;
          if (deviceError?.name === 'OverconstrainedError' || deviceError?.name === 'NotFoundError') {
            captured = await navigator.mediaDevices.getUserMedia({ audio: baseAudio });
          } else {
            throw deviceError;
          }
        }
      } else {
        captured = await navigator.mediaDevices.getUserMedia({ audio: baseAudio });
      }
      if (epoch !== recordingEpoch || (state !== 'recording_pressing' && state !== 'recording_locked')) {
        for (const track of captured.getTracks()) track.stop();
        return;
      }
      stream = captured;
      context = new AudioContext();
      capturedSampleRate = context.sampleRate;
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = event => {
        if (epoch !== recordingEpoch || (state !== 'recording_pressing' && state !== 'recording_locked')) return;
        const downsampled = downsampleToInt16(event.inputBuffer.getChannelData(0), capturedSampleRate);
        if (downsampled.length === 0) return;
        const room = MAX_PCM_SAMPLES - totalPcmSamples;
        if (room <= 0) {
          stopRecording({ reachedLimit: true });
          return;
        }
        const accepted = downsampled.length > room ? downsampled.subarray(0, room) : downsampled;
        pcmChunks.push(accepted);
        totalPcmSamples += accepted.length;
        if (totalPcmSamples >= MAX_PCM_SAMPLES) stopRecording({ reachedLimit: true });
      };
      source.connect(analyser);
      source.connect(processor);
      processor.connect(context.destination);
      status.textContent = '录音中';
      animation = requestAnimationFrame(updateWaveform);
    } catch (error) {
      if (epoch !== recordingEpoch) return;
      clearTimeout(maxTimer);
      releaseAudio();
      state = 'review';
      dot.classList.remove('live');
      status.textContent = '录音失败';
      setError(`无法开始录音：${error.message}`);
      actions.replaceChildren(makeButton('关闭', reset));
    }
  }

  function stopRecording(options = {}) {
    if (!['recording_pressing', 'recording_locked'].includes(state)) return;
    clearTimeout(holdTimer);
    clearTimeout(maxTimer);
    durationMs = Math.min(MAX_MS, Date.now() - startedAt);
    releaseAudio();
    if (totalPcmSamples > 0) {
      const wav = buildWavFromInt16(pcmChunks, totalPcmSamples);
      wavBlob = new Blob([wav], { type: 'audio/wav' });
      objectUrl = URL.createObjectURL(wavBlob);
    }
    pcmChunks = [];
    showReview(Boolean(options.reachedLimit));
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
    status.textContent = '附加中…';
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
    status.textContent = '发送中…';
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
      if (Date.now() - startedAt < HOLD_MS) { state = 'recording_locked'; status.textContent = '录音中'; }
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

  const NATIVE_MIC_SELECTOR = '[aria-label*="录制语音"],[aria-label*="语音备忘"],[aria-label*="录制音频"],[aria-label*="听写"],[aria-label*="voice memo" i],[aria-label*="dictate" i]';
  const PRIMARY_ACTION_SELECTOR = '[data-testid="voice-start-button"],[data-testid*="send" i],button[aria-label*="发送"],button[aria-label*="Send" i]';
  const mount = () => {
    if (disposed) return;
    for (const other of document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)) {
      if (other !== host) {
        try { other.__voiceRecorderDispose?.(); } catch {}
        other.remove();
      }
    }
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
          if (host.parentElement === row && host.nextElementSibling === rightmost) return;
          rightmost.insertAdjacentElement('beforebegin', host);
          return;
        }
      }
      if (host.parentElement === nativeRecord.parentElement && host.nextElementSibling === nativeRecord) return;
      nativeRecord.insertAdjacentElement('beforebegin', host);
      return;
    }
    const primaryAction = footer.querySelector(PRIMARY_ACTION_SELECTOR);
    if (primaryAction) {
      let target = primaryAction;
      while (target.parentElement && target.parentElement !== footer && target.parentElement.children.length === 1) {
        target = target.parentElement;
      }
      if (host.parentElement === target.parentElement && host.nextElementSibling === target) return;
      target.insertAdjacentElement('beforebegin', host);
      return;
    }
    if (!host.isConnected) footer.append(host);
  };
  const observer = new MutationObserver(mount);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mount();
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    window.removeEventListener('keydown', onKeyDown, true);
    reset();
    host.remove();
    cardHost.remove();
    if (window.__voiceRecorderDispose === dispose) delete window.__voiceRecorderDispose;
  };
  host.__voiceRecorderDispose = dispose;
  window.__voiceRecorderDispose = dispose;
}

export function buildOverlayBundle(version = '12') {
  return `(${installOverlay.toString()})(${JSON.stringify(version)})`;
}
