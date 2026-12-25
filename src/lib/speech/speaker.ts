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

const deviceVoice = () => window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith("fa"));

/** Mobile browsers only play sound that was started by a tap: call this inside one. */
export function unlockAudio() {
  player ??= new Audio();
  player.src = SILENCE;
  void player.play().catch(() => {});
  if (window.speechSynthesis) {
    window.speechSynthesis.getVoices();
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
  if (!response.ok || response.status === 204) throw new Error(`speech ${response.status}`);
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

/** Feed it text as it arrives. Only one reply is read at a time. */
export function createSpeaker(messageId: string) {
  stopSpeaking();
  const mine = generation;
  const { signal } = requests;
  let buffer = "";
  let started = false;
  useUiStore.getState().setSpeaking(messageId);

  const say = (raw: string) => {
    // Markdown signs would be read out loud.
    const sentence = raw.replace(/[*#_`|]/g, " ").trim();
    if (!sentence) return;
    started = true;
    const voice = deviceVoice();
    // Fetched straight away, so the next sentence is ready when this one ends.
    const clip = voice ? null : serverClip(sentence, signal);
    clip?.catch(() => {});
    queue = queue.then(async () => {
      if (mine !== generation) return;
      try {
        if (voice) await playDevice(sentence, voice);
        else await playClip(await clip!);
      } catch {
        if (mine !== generation) return;
        stopSpeaking();
        useUiStore.getState().showToast("صدای فارسی روی این دستگاه نیست؛ پاسخ نوشته می‌شود. برای شنیدن، کلید AI_API_KEY را روی سرور بگذار.");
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
