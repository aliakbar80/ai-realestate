/** Gemini returns bare PCM samples, which no browser plays: put a WAV header on them. */
export function toPlayable(audio: Uint8Array, mimeType = ""): { bytes: Uint8Array<ArrayBuffer>; type: string } {
  const isPcm = !mimeType || /l16|pcm/i.test(mimeType);
  const hasHeader = String.fromCharCode(...audio.subarray(0, 4)) === "RIFF";
  if (hasHeader || !isPcm) return { bytes: new Uint8Array(audio), type: hasHeader ? "audio/wav" : mimeType };

  const rate = Number(/rate=(\d+)/.exec(mimeType)?.[1]) || 24_000;
  const bytes = new Uint8Array(44 + audio.length);
  const view = new DataView(bytes.buffer);
  const word = (offset: number, value: string) => bytes.set(Array.from(value, (c) => c.charCodeAt(0)), offset);
  word(0, "RIFF");
  view.setUint32(4, 36 + audio.length, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true); // format block size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample
  view.setUint16(34, 16, true); // bits per sample
  word(36, "data");
  view.setUint32(40, audio.length, true);
  bytes.set(audio, 44);
  return { bytes, type: "audio/wav" };
}
