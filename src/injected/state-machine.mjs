export const HOLD_THRESHOLD_MS = 250;
export const STATES = Object.freeze({ IDLE: 'idle', PRESSING: 'recording_pressing', LOCKED: 'recording_locked', REVIEW: 'review', SUBMITTING: 'submitting' });

export function createState() { return { state: STATES.IDLE, startedAt: null, durationMs: 0, error: null }; }

export function transition(current, event, now = Date.now()) {
  const next = { ...current };
  if (event.type === 'pointerdown' && current.state === STATES.IDLE) return { state: STATES.PRESSING, startedAt: now, durationMs: 0, error: null };
  if (event.type === 'pointerup' && current.state === STATES.PRESSING) {
    if (now - current.startedAt < HOLD_THRESHOLD_MS) return { ...next, state: STATES.LOCKED };
    return { ...next, state: STATES.REVIEW, durationMs: Math.max(0, now - current.startedAt) };
  }
  if ((event.type === 'stop' || event.type === 'pointercancel' || event.type === 'blur') && [STATES.PRESSING, STATES.LOCKED].includes(current.state)) {
    return { ...next, state: STATES.REVIEW, durationMs: Math.max(0, now - (current.startedAt ?? now)) };
  }
  if (event.type === 'send' || event.type === 'attach') {
    if (current.state !== STATES.REVIEW) return next;
    if (event.durationMs < 200 || event.byteLength <= 44) return { ...next, error: '录音过短，请重新录制。' };
    return { ...next, state: event.type === 'send' ? STATES.SUBMITTING : STATES.IDLE, error: null };
  }
  if (event.type === 'submitted' && current.state === STATES.SUBMITTING) return createState();
  if (event.type === 'discard' && current.state !== STATES.IDLE) return createState();
  if (event.type === 'error' && current.state !== STATES.IDLE) return { ...next, error: String(event.message ?? '操作失败') };
  return next;
}
