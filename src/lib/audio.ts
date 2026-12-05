export interface Clip {
  url: string;
  wav: Uint8Array;
  duration: number;
  peaks: number[];
  rms: number;
}
export function encodeWav(
  samples: Float32Array,
  sampleRate = 16000,
): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buffer);
  const write = (offset: number, text: string) =>
    [...text].forEach((c, i) => v.setUint8(offset + i, c.charCodeAt(0)));
  write(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  write(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => {
    const value = Math.max(-1, Math.min(1, s));
    v.setInt16(44 + i * 2, value < 0 ? value * 32768 : value * 32767, true);
  });
  return new Uint8Array(buffer);
}
export async function prepareClip(blob: Blob): Promise<Clip> {
  if (blob.size > 20 * 1024 * 1024)
    throw new Error("20MB 이하의 음성 파일을 가져와 주세요.");
  const context = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error(
      "음성 파일을 읽지 못했어요. WAV, MP3 또는 M4A 파일로 다시 시도해 주세요.",
    );
  } finally {
    await context.close();
  }
  if (decoded.duration < 0.5 || decoded.duration > 30)
    throw new Error("0.5~30초 길이의 음성을 가져와 주세요.");
  const offline = new OfflineAudioContext(
    1,
    Math.floor(decoded.duration * 16000),
    16000,
  );
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  const rms = Math.sqrt(
    samples.reduce((sum, n) => sum + n * n, 0) / samples.length,
  );
  if (rms < 0.002)
    throw new Error(
      "녹음 소리가 너무 작아요. 마이크를 가까이 두고 다시 말해 주세요.",
    );
  const peaks = Array.from({ length: 80 }, (_, i) => {
    const part = samples.subarray(
      Math.floor((i * samples.length) / 80),
      Math.floor(((i + 1) * samples.length) / 80),
    );
    return Math.min(1, Math.max(...part.map(Math.abs)) * 2);
  });
  const wav = encodeWav(samples);
  return {
    url: URL.createObjectURL(
      new Blob([new Uint8Array(wav)], { type: "audio/wav" }),
    ),
    wav,
    duration: samples.length / 16000,
    peaks,
    rms,
  };
}
export function cleanError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).replace(
    /^Error invoking remote method '[^']+': Error: /,
    "",
  );
}
