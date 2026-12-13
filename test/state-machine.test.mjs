import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, HOLD_THRESHOLD_MS, STATES, transition } from '../src/injected/state-machine.mjs';

test('short click locks recording, while hold threshold ends into review', () => {
  const down = transition(createState(), { type: 'pointerdown' }, 1000);
  assert.equal(transition(down, { type: 'pointerup' }, 1000 + HOLD_THRESHOLD_MS - 1).state, STATES.LOCKED);
  const held = transition(down, { type: 'pointerup' }, 1000 + HOLD_THRESHOLD_MS);
  assert.equal(held.state, STATES.REVIEW);
  assert.equal(held.durationMs, HOLD_THRESHOLD_MS);
});

test('manual stop and pointer cancellation move active recording to review', () => {
  const down = transition(createState(), { type: 'pointerdown' }, 10);
  assert.equal(transition(down, { type: 'stop' }, 210).state, STATES.REVIEW);
  assert.equal(transition(down, { type: 'pointercancel' }, 220).state, STATES.REVIEW);
});

test('review supports Send, Attach, and Discard, with too-short audio guarded', () => {
  const review = { ...createState(), state: STATES.REVIEW, durationMs: 500 };
  assert.equal(transition(review, { type: 'send', durationMs: 500, byteLength: 100 }, 2).state, STATES.SUBMITTING);
  assert.equal(transition(review, { type: 'attach', durationMs: 500, byteLength: 100 }, 2).state, STATES.IDLE);
  const tooShort = transition(review, { type: 'send', durationMs: 199, byteLength: 100 });
  assert.equal(tooShort.state, STATES.REVIEW);
  assert.match(tooShort.error, /过短/);
  assert.equal(transition(review, { type: 'send', durationMs: 500, byteLength: 44 }).state, STATES.REVIEW);
  assert.equal(transition(review, { type: 'discard' }).state, STATES.IDLE);
});

test('submitting returns to idle after completion and records errors', () => {
  const review = { ...createState(), state: STATES.REVIEW };
  assert.equal(transition(transition(review, { type: 'send', durationMs: 500, byteLength: 45 }), { type: 'submitted' }).state, STATES.IDLE);
  assert.equal(transition(review, { type: 'error', message: 'failed' }).error, 'failed');
});
