import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, WAV_HEADER_BYTES, WAV_SAMPLE_RATE, wavDurationMs } from '../src/injected/wav-encoder.mjs';

test('encodes RIFF/WAVE mono 16 kHz 16-bit PCM with duration metadata', () => {
  const source = new Float32Array(1600).fill(0.25);
  const wav = encodeWav(source, { sourceRate: 16000 });
  const view = new DataView(wav);
  assert.equal(String.fromCharCode(...new Uint8Array(wav, 0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...new Uint8Array(wav, 8, 4)), 'WAVE');
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), WAV_SAMPLE_RATE);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(wav.byteLength, WAV_HEADER_BYTES + 3200);
  assert.equal(view.getInt16(WAV_HEADER_BYTES, true), 8191);
  assert.equal(wavDurationMs(wav), 100);
});

test('resamples source audio to 16 kHz and clamps PCM values', () => {
  const wav = encodeWav(new Float32Array([0, 0.5, 1, -1]), { sourceRate: 32000 });
  const view = new DataView(wav);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint32(40, true), 4);
  assert.equal(view.getInt16(44, true), 0);
  assert.ok(wav.byteLength > WAV_HEADER_BYTES);
});

test('rejects an empty payload and reports invalid duration safely', () => {
  assert.throws(() => encodeWav(new Float32Array()), /must not be empty/);
  assert.equal(wavDurationMs(new ArrayBuffer(10)), 0);
});
