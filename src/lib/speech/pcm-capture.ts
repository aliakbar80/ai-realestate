/**
 * Microphone capture as raw mono 16 kHz float32 PCM — the format the speech engine wants,
 * without any codec on the server. Uses an AudioWorklet (no deprecated ScriptProcessor).
 * The AudioContext is asked for 16 kHz directly, so the browser resamples for us.
 *
 * Endpointing is energy-based (approx-VAD): Chrome's recognizer used to notice when the
 * user stopped talking; we keep that behavior by watching the per-quantum RMS. It is not
 * Silero — it only decides *when to close a turn*, never what was said.
 */
import { mergeFloat32, PCM_BYTES_PER_SECOND, hasMinimumSpeech, resampleTo16k } from "./pcm";

/** Per-quantum (128 samples @16 kHz ≈ 8 ms) RMS above which a frame counts as speech. */
const SPEECH_RMS = 0.012;
/** Cumulative speech required before silence can end the turn. */
const MIN_SPEECH_MS = 400;
/** Consecutive sub-threshold time that ends the turn. */
const SILENCE_END_MS = 1_400;
/** A turn that contains no speech at all is closed after this. */
const NO_SPEECH_MS = 8_000;

/** Runs inside AudioWorkletGlobalScope: downmixes channels and ships PCM + its RMS. */
const PROCESSOR = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channels = inputs[0];
    if (!channels || channels.length === 0) return true;
    const first = channels[0];
    if (!first || first.length === 0) return true;
    const mixed = new Float32Array(first.length);
    for (const channel of channels) {
      for (let i = 0; i < channel.length; i++) mixed[i] += channel[i] / channels.length;
    }
    let sum = 0;
    for (let i = 0; i < mixed.length; i++) sum += mixed[i] * mixed[i];
    const rms = Math.sqrt(sum / mixed.length);
    this.port.postMessage({ rms, pcm: mixed.buffer }, [mixed.buffer]);
    return true;
  }
}
registerProcessor("pcm-capture", PcmCaptureProcessor);
`;

export function browserCanCapture(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof window !== "undefined" &&
    Boolean(window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
  );
}

export class PcmCapture {
  /** Called exactly once when the user stops speaking (or never speaks). */
  onEndpoint: (() => void) | null = null;

  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private chunks: Float32Array[] = [];
  private bufferedBytes = 0;
  private stopped = false;
  private endpointFired = false;
  private speechMs = 0;
  private silenceMs = 0;
  private totalMs = 0;
  /** Actual AudioContext rate — browsers may hand out 48 kHz regardless of the request. */
  private rate = 16_000;

  async start(): Promise<void> {
    this.stopped = false;
    this.endpointFired = false;
    this.speechMs = 0;
    this.silenceMs = 0;
    this.totalMs = 0;
    this.chunks = [];
    this.bufferedBytes = 0;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Context({ sampleRate: 16_000 });
    // Never trust the request: check what we actually got (48 kHz is the common answer).
    this.rate = Number.isFinite(ctx.sampleRate) && ctx.sampleRate > 0 ? ctx.sampleRate : 16_000;
    if (ctx.state === "suspended") await ctx.resume();

    const url = URL.createObjectURL(new Blob([PROCESSOR], { type: "application/javascript" }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }

    const source = ctx.createMediaStreamSource(this.stream);
    const node = new AudioWorkletNode(ctx, "pcm-capture");
    node.port.onmessage = (event: MessageEvent<{ rms: number; pcm: ArrayBuffer }>) => {
      const { rms, pcm } = event.data;
      const samples = new Float32Array(pcm);
      this.chunks.push(samples);
      this.bufferedBytes += pcm.byteLength;
      const frameMs = (samples.length / this.rate) * 1_000;
      this.totalMs += frameMs;
      if (rms >= SPEECH_RMS) {
        this.speechMs += frameMs;
        this.silenceMs = 0;
      } else {
        this.silenceMs += frameMs;
      }
      this.maybeEndpoint();
    };
    source.connect(node);
    // An AudioWorklet needs a pull path to run: feed a zero-gain destination, never the speakers.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute);
    mute.connect(ctx.destination);
    this.ctx = ctx;
  }

  /** Stops capture and returns everything heard so far, resampled to 16 kHz mono float32 if needed. */
  async stop(): Promise<Float32Array> {
    this.stopped = true;
    const merged = mergeFloat32(this.chunks, Math.floor(this.bufferedBytes / 4));
    const pcm = resampleTo16k(merged, this.rate);
    this.chunks = [];
    this.bufferedBytes = 0;
    await this.cleanup();
    return pcm;
  }

  /** Drops the microphone without returning audio. */
  abort(): void {
    this.stopped = true;
    this.chunks = [];
    this.bufferedBytes = 0;
    void this.cleanup();
  }

  /** Seconds of audio captured so far. */
  get seconds(): number {
    return this.bufferedBytes / PCM_BYTES_PER_SECOND;
  }

  get inactive(): boolean {
    return this.stopped;
  }

  private maybeEndpoint(): void {
    if (this.endpointFired || this.stopped) return;
    const endedSpeech = this.speechMs >= MIN_SPEECH_MS && this.silenceMs >= SILENCE_END_MS;
    const gaveUp = this.totalMs >= NO_SPEECH_MS && this.speechMs === 0;
    if (!endedSpeech && !gaveUp) return;
    this.endpointFired = true;
    this.onEndpoint?.();
  }

  private async cleanup(): Promise<void> {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== "closed") await ctx.close().catch(() => undefined);
  }
}

export { hasMinimumSpeech };
