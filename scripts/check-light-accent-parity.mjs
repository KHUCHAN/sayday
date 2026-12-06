// Cross-check the independently published worker's math, not a mirror of our adapter.
// No network, WASM or browser is invoked here. Encoder/VAD ran on real audio in Python.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const input = JSON.parse(fs.readFileSync(path.join(root, 'tmp/light-accent-parity-input.json'), 'utf8'));
const source = fs.readFileSync(input.workerPath, 'utf8');
assert.equal(crypto.createHash('sha256').update(source).digest('hex'), input.workerSha256);
const context = vm.createContext({
  URL, Float32Array, Float64Array, BigInt64Array,
  self: { location: { href: 'https://alfonsosantiago.me/accentID/accent-id-worker.js' }, postMessage() {} },
  ort: { env: { wasm: {} } }, importScripts() {},
  fetch() { throw new Error('Network forbidden during parity check'); },
});
vm.runInContext(source, context, { timeout: 5000 });
context.dbInput = JSON.parse(fs.readFileSync(input.databasePath, 'utf8'));
const raw = fs.readFileSync(input.referencesPath);
context.referencesInput = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
vm.runInContext('state.db = dbInput; state.Z = referencesInput;', context);
const rows = [];
function maxDelta(a, b) {
  assert.equal(a.length, b.length);
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}
for (const item of input.cases) {
  context.testCase = item;
  const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
    const x = Float32Array.from(testCase.x);
    const normalized = loudnessNormalize(x, state.db.front_end).x;
    const segments = speechTimestamps(testCase.vadProbabilities, x.length, state.db.front_end.vad);
    const bounds = makeWindows(testCase.speechSamples, 16000, state.db.front_end.windows);
    const vectors = testCase.vectors.map(v => Float32Array.from(v));
    const probabilities = aggregate(vectors.map(v => knnProba(reduce(v, state.db), state.db.l1.rows, state.db.l1.y, state.db.l1.classes.length)));
    const prediction = predict(vectors, 5, 5);
    return { normalized: Array.from(normalized), segments, bounds, probabilities: Array.from(probabilities), prediction };
  })())`, context, { timeout: 10000 }));
  assert.deepEqual(result.segments, item.segments);
  assert.deepEqual(result.bounds, item.bounds);
  const waveformDelta = maxDelta(result.normalized, item.normalized);
  const probabilityDelta = maxDelta(result.probabilities, item.l1Probabilities);
  assert(waveformDelta < 1e-6, `Loudness mismatch: ${waveformDelta}`);
  assert(probabilityDelta < 1e-6, `kNN mismatch: ${probabilityDelta}`);
  rows.push({ id: item.id, waveformDelta, probabilityDelta, exactSegments: true, exactWindows: true,
    originalPublishedTopLabel: result.prediction.l1[0].label });
}
const report = { status: 'passed', scope: 'Real-audio Python ONNX encoder/VAD; independent published JS checks loudness, VAD timestamps, windows and full-reference kNN math. This does not compare to an unexported Torch WavLM.',
  workerUrl: 'https://alfonsosantiago.me/accentID/accent-id-worker.js', workerSha256: input.workerSha256, cases: rows };
fs.writeFileSync(path.join(root, 'benchmarks/light-accent-2026-12-05/published-worker-parity.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
