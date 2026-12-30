/**
 * Reads replies aloud while they are being written. Uses the device's Persian voice
 * when it has one (free); otherwise asks our server for audio.
 */
import { useUiStore } from "@/stores/ui-store";
import { takeSentences } from "./sentences";

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

let generation = 0;
let queue: Promise<void> = Promise.resolve();
let player: HTMLAudioElement | null = null;
let interrupt: (() => void) | null = null;
let requests = new AbortController();

let voices: SpeechSynthesisVoice[] = [];

/** Browsers load the voice list a moment after the page opens; keep it fresh. */
function loadVoices() {
  voices = window.speechSynthesis?.getVoices() ?? [];
  return voices;
}

const isPersian = (voice: SpeechSynthesisVoice) => (voice.lang ?? "").toLowerCase().startsWith("fa") || /persian|farsi/i.test(voice.name);

/** The device's own Persian voice, if it has one: free and instant. */
const deviceVoice = () => {
  if (!voices.some(isPersian)) loadVoices();
  return voices.find(isPersian);
};

/** Mobile browsers only play sound that was started by a tap: call this inside one. */
export function unlockAudio() {
  player ??= new Audio();
  player.src = SILENCE;
  void player.play().catch(() => {});
  if (window.speechSynthesis) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  }
}

export function stopSpeaking() {
  generation += 1;
  queue = Promise.resolve();
  requests.abort();
  requests = new AbortController();
  player?.pause();
  window.speechSynthesis?.cancel();
  interrupt?.();
  useUiStore.getState().setSpeaking(null);
}

async function serverClip(text: string, signal: AbortSignal) {
  const response = await fetch("/api/speech", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal });
  if (response.status === 204) throw new Error("کلید صدا روی سرور تنظیم نشده (AI_API_KEY).");
  if (!response.ok) {
    // The route answers with the provider's reason, which is what the user needs to see.
    const reason = (await response.json().catch(() => null)) as { reason?: string } | null;
    throw new Error(reason?.reason || `سرور صدا خطا داد (${response.status}).`);
  }
  return URL.createObjectURL(await response.blob());
}

function playClip(url: string) {
  return new Promise<void>((resolve, reject) => {
    const audio = (player ??= new Audio());
    const done = () => (URL.revokeObjectURL(url), resolve());
    interrupt = done;
    audio.onended = done;
    audio.onerror = () => reject(new Error("playback"));
    audio.src = url;
    audio.play().catch(reject);
  });
}

function playDevice(text: string, voice: SpeechSynthesisVoice) {
  return new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    // Chrome sometimes never reports the end of an utterance; don't wait forever.
    const guard = setTimeout(() => resolve(), 3000 + text.length * 120);
    const done = () => {
      clearTimeout(guard);
      resolve();
    };
    utterance.onend = utterance.onerror = done;
    interrupt = done;
    // A synth left paused by a previous cancel stays silent until it is resumed.
    window.speechSynthesis.resume?.();
    window.speechSynthesis.speak(utterance);
  });
}

const CHECK = "سلام. صدای vahidi ai را می‌شنوی؟";

/** Tries the device voice, then the server, and says what happened — for the «تست صدا» button. */
export async function checkVoice(): Promise<{ ok: boolean; message: string }> {
  stopSpeaking();
  const voice = deviceVoice();
  if (voice) {
    await playDevice(CHECK, voice);
    return { ok: true, message: `با صدای فارسی دستگاه پخش شد (${voice.name}).` };
  }
  try {
    await playClip(await serverClip(CHECK, new AbortController().signal));
    return { ok: true, message: "صدای فارسی روی دستگاه نبود؛ با صدای سرور پخش شد." };
  } catch (error) {
    return { ok: false, message: `پخش نشد. ${error instanceof Error ? error.message : ""}`.slice(0, 200) };
  }
}

/**
 * Feed it text as it arrives. Only one reply is read at a time.
 * `onStart` fires when the first sound actually plays, which can be a moment after the text.
 */
export function createSpeaker(messageId: string, options?: { onStart?: () => void }) {
  stopSpeaking();
  const mine = generation;
  const { signal } = requests;
  let buffer = "";
  let started = false;
  useUiStore.getState().setSpeaking(messageId);

  // One server request at a time: TTSMaker allows only one per second per key.
  let clipQueue: Promise<void> = Promise.resolve();
  const queueClip = (text: string, signal: AbortSignal) => {
    const clip = clipQueue.then(() => serverClip(text, signal));
    clipQueue = clip.then(
      () => undefined,
      () => undefined,
    );
    return clip;
  };

  let heard = false;
  const say = (raw: string) => {
    // Markdown signs and link URLs would be read out loud.
    const sentence = raw
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*#_`|>]/g, " ")
      .replace(/^\s*-\s+/gm, " ")
      .trim();
    if (!sentence) return;
    started = true;
    const voice = deviceVoice();
    // Fetched straight away, so the next sentence is ready when this one ends.
    const clip = voice ? null : queueClip(sentence, signal);
    clip?.catch(() => {});
    queue = queue.then(async () => {
      if (mine !== generation) return;
      try {
        if (!heard) {
          heard = true;
          options?.onStart?.();
        }
        if (voice) await playDevice(sentence, voice);
        else await playClip(await clip!);
      } catch (error) {
        if (mine !== generation) return;
        stopSpeaking();
        const reason = error instanceof Error ? error.message : "";
        useUiStore.getState().showToast(`صدای پاسخ پخش نشد. ${reason}`.slice(0, 160));
      }
    });
  };

  /** Speaks whatever is waiting, e.g. before a table or at the end. */
  const flush = () => {
    if (mine === generation && buffer.trim()) say(buffer.trim());
    buffer = "";
  };

  return {
    push(text: string) {
      if (mine !== generation) return;
      buffer += text;
      // The first piece is short so the voice starts soon; later ones are longer (fewer requests).
      if (!started) {
        const first = takeSentences(buffer, 15);
        if (!first.ready.length) return;
        const [head, ...others] = first.ready;
        buffer = [...others, first.rest].join(" ");
        say(head!);
      }
      const next = takeSentences(buffer);
      buffer = next.rest;
      next.ready.forEach(say);
    },
    flush,
    finish() {
      flush();
      void queue.then(() => {
        if (mine === generation) useUiStore.getState().setSpeaking(null);
      });
    },
    /** Resolves once everything queued has been played (or stopped). */
    done() {
      return queue.then(
        () => undefined,
        () => undefined,
      );
    },
  };
}
