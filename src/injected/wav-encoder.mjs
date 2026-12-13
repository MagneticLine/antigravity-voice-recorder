export const WAV_SAMPLE_RATE = 16_000;
export const WAV_HEADER_BYTES = 44;

export function resampleMono(samples, sourceRate, targetRate = WAV_SAMPLE_RATE) {
  if (!(samples instanceof Float32Array)) throw new TypeError('samples must be a Float32Array');
  if (!Number.isFinite(sourceRate) || sourceRate <= 0 || !Number.isFinite(targetRate) || targetRate <= 0) {
    throw new RangeError('sample rates must be positive finite numbers');
  }
  if (samples.length === 0) return new Float32Array();
  if (sourceRate === targetRate) return samples.slice();
  const outputLength = Math.max(1, Math.round(samples.length * targetRate / sourceRate));
  const output = new Float32Array(outputLength);
  const ratio = sourceRate / targetRate;
  for (let index = 0; index < outputLength; index += 1) {
    const position = index * ratio;
    const left = Math.min(Math.floor(position), samples.length - 1);
    const right = Math.min(left + 1, samples.length - 1);
    const fraction = position - left;
    output[index] = samples[left] * (1 - fraction) + samples[right] * fraction;
  }
  return output;
}

export function encodeWav(samples, options = {}) {
  const sampleRate = options.sampleRate ?? WAV_SAMPLE_RATE;
  const sourceRate = options.sourceRate ?? sampleRate;
  if (!(samples instanceof Float32Array)) throw new TypeError('samples must be a Float32Array');
  if (samples.length === 0) throw new RangeError('audio payload must not be empty');
  const mono = resampleMono(samples, sourceRate, sampleRate);
  const dataBytes = mono.length * 2;
  const bytes = new ArrayBuffer(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(bytes);
  const writeText = (offset, value) => [...value].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
  writeText(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let index = 0; index < mono.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, mono[index]));
    view.setInt16(WAV_HEADER_BYTES + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  if (bytes.byteLength <= WAV_HEADER_BYTES) throw new RangeError('WAV must contain a non-empty PCM payload');
  return bytes;
}

export function wavDurationMs(wav) {
  const buffer = wav instanceof ArrayBuffer ? wav : wav?.buffer;
  const offset = wav instanceof ArrayBuffer ? 0 : wav?.byteOffset ?? 0;
  const length = wav instanceof ArrayBuffer ? wav.byteLength : wav?.byteLength ?? 0;
  if (!(buffer instanceof ArrayBuffer) || length < WAV_HEADER_BYTES) return 0;
  const view = new DataView(buffer, offset, length);
  const byteRate = view.getUint32(28, true);
  const dataLength = view.getUint32(40, true);
  return byteRate ? Math.round(dataLength / byteRate * 1000) : 0;
}
