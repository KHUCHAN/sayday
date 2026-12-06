export function validateWav(input: Uint8Array): number {
  if (input.byteLength < 44 || input.byteLength > 960_044)
    throw new Error("0.5~30초의 WAV 음성을 사용해 주세요.");
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const text = (start: number, n: number) =>
    String.fromCharCode(...input.slice(start, start + n));
  if (
    text(0, 4) !== "RIFF" ||
    text(8, 4) !== "WAVE" ||
    text(12, 4) !== "fmt " ||
    view.getUint32(16, true) !== 16 ||
    view.getUint16(20, true) !== 1 ||
    view.getUint16(22, true) !== 1 ||
    view.getUint32(24, true) !== 16000 ||
    view.getUint16(34, true) !== 16 ||
    text(36, 4) !== "data" ||
    view.getUint32(40, true) !== input.byteLength - 44
  )
    throw new Error(
      "16kHz 모노 PCM WAV 형식이 필요해요. 앱에서 다시 가져와 주세요.",
    );
  const duration = (input.byteLength - 44) / 32000;
  if (duration < 0.5 || duration > 30)
    throw new Error("0.5~30초 길이의 음성을 사용해 주세요.");
  return duration;
}
