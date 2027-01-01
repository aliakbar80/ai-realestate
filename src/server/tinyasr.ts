/**
 * Server-side client for the local TinyASR sidecar (Telegram's on-device recognizer,
 * https://github.com/dkaraush/tinyasr). The sidecar loads the Persian model once and serves
 * POST /transcribe with raw mono 16 kHz float32 PCM. No audio ever leaves the machine.
 *
 * Env: TINYASR_URL — sidecar base URL. Default http://127.0.0.1:8731; set to empty string to disable.
 */
import { PCM_CONTENT_TYPE, PCM_BYTES_PER_SECOND } from "@/lib/speech/pcm";

export { PCM_CONTENT_TYPE, PCM_BYTES_PER_SECOND };

const DEFAULT_URL = "http://127.0.0.1:8731";
const HEALTH_TTL_MS = 10_000;

/** Null means "disabled" via TINYASR_URL="" — the transcribe route then answers 204. */
export function tinyasrUrl(): string | null {
  const raw = process.env.TINYASR_URL?.trim();
  if (raw === "") return null;
  return (raw ?? DEFAULT_URL).replace(/\/+$/, "");
}

export interface TinyasrHealth {
  ok: boolean;
  version?: number;
  languages?: string[];
  vad?: boolean;
  engine?: string;
}

let healthCache: { at: number; value: TinyasrHealth } | null = null;

/** Cheap, short-cached probe used by capability endpoints and logging — never blocks a request long. */
export async function tinyasrHealth(timeoutMs = 1_500): Promise<TinyasrHealth> {
  const url = tinyasrUrl();
  if (!url) return { ok: false };
  const now = Date.now();
  if (healthCache && now - healthCache.at < HEALTH_TTL_MS) return healthCache.value;
  let value: TinyasrHealth;
  try {
    const response = await fetch(`${url}/health`, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    value = response.ok ? ((await response.json()) as TinyasrHealth) : { ok: false };
  } catch {
    value = { ok: false };
  }
  healthCache = { at: now, value };
  return value;
}

/** Test hook: forget the cached probe (used by unit tests). */
export function resetTinyasrHealthCache(): void {
  healthCache = null;
}

/**
 * Transcribes raw mono 16 kHz float32 PCM. Returns the text (possibly empty for silence),
 * or null when the sidecar is disabled. Throws on sidecar failure so the caller can fall back.
 */
export async function transcribeWithTinyasr(pcm: Buffer, language = "fa", signal?: AbortSignal): Promise<string | null> {
  const url = tinyasrUrl();
  if (!url) return null;
  const signals = [AbortSignal.timeout(30_000), ...(signal ? [signal] : [])];
  const combined = "any" in AbortSignal ? (AbortSignal as unknown as { any(list: AbortSignal[]): AbortSignal }).any(signals) : signals[0]!;
  const started = Date.now();
  const response = await fetch(`${url}/transcribe?lang=${encodeURIComponent(language)}`, {
    method: "POST",
    headers: { "content-type": PCM_CONTENT_TYPE, "content-length": String(pcm.byteLength) },
    body: new Uint8Array(pcm),
    signal: combined,
  });
  const latencyMs = Date.now() - started;
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`tinyasr ${response.status}: ${detail.slice(0, 200)}`);
  }
  const body = (await response.json()) as { text?: string };
  console.info(`[tinyasr] lang=${language} bytes=${pcm.byteLength} latencyMs=${latencyMs}`);
  return (body.text ?? "").trim();
}
