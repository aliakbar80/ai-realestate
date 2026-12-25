/**
 * A real voice conversation: the microphone writes the question down, the chat model answers,
 * and the reply is read aloud — free with the browser's own speech in Chrome and Edge, and
 * through our server key elsewhere. When neither can work, the scripted sample takes over.
 */
import { currentQuota } from "@/features/chat/quota";
import { dictate, type Dictation } from "@/lib/speech/dictation";
import { createSpeaker, stopSpeaking } from "@/lib/speech/speaker";
import { createId } from "@/lib/id";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import type { ChatMessage, FinancialProfile } from "@/types";
import type { ChatService, VoiceConnectOptions, VoiceEvent, VoiceService, VoiceSession } from "../types";

type RecognitionWindow = Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };

const hasRecognition = () => Boolean((window as RecognitionWindow).SpeechRecognition ?? (window as RecognitionWindow).webkitSpeechRecognition);
/** Only Chromium's own recognition is used: it is the one that knows Persian on the device side. */
const isChromium = () => navigator.vendor === "Google Inc.";
const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia) && "MediaRecorder" in window;

/** Chrome and Edge listen for free; elsewhere the server needs a speech-to-text key. */
export async function liveVoiceReady() {
  if (isChromium() && hasRecognition()) return true;
  if (!canRecord()) return false;
  try {
    const response = await fetch("/api/voice", { cache: "no-store" });
    if (!response.ok) return false;
    const capabilities = (await response.json()) as { stt?: boolean };
    return Boolean(capabilities.stt);
  } catch {
    return false;
  }
}

class LiveSession implements VoiceSession {
  private muted = false;
  private paused = false;
  private closed = false;
  private listening: Dictation | null = null;
  private reply: AbortController | null = null;
  /** Counts turns so a stopped answer can't start listening twice. */
  private turn = 0;
  private history: ChatMessage[] = [];

  constructor(
    private readonly chat: ChatService,
    private readonly profile: FinancialProfile | null,
    private readonly emit: (event: VoiceEvent) => void,
  ) {}

  begin() {
    this.emit({ type: "connected" });
    this.listen();
  }

  private listen(attempt = 0) {
    if (this.closed || this.muted || this.paused) return;
    this.listening = dictate({
      onText: (text) => this.emit({ type: "user-transcript", text, final: false }),
      onProcessing: () => this.emit({ type: "thinking" }),
      onEnd: (text) => {
        this.listening = null;
        if (this.closed) return;
        if (text) void this.ask(text);
        else this.listen();
      },
      onError: (message, kind) => {
        this.listening = null;
        if (this.closed) return;
        // A pause ends the browser's recognition, and a failed service may come back:
        // keep the conversation open and listen again instead of dropping the call.
        if (kind === "silent") return this.resume();
        useUiStore.getState().showToast(message);
        if (kind === "unavailable") return this.resume(800);
        this.emit({ type: "disconnected" });
      },
    });
    if (this.listening) return;
    // The previous turn may still be closing the microphone: try again before giving up.
    if (attempt < 2) return this.resume(600, attempt + 1);
    useUiStore.getState().showToast("میکروفون باز نشد؛ یک بار دیگر «اتصال دوباره» را بزن یا متنی بپرس.");
    this.emit({ type: "disconnected" });
  }

  private resume(delay = 300, attempt = 0) {
    if (this.closed || this.muted || this.paused) return;
    setTimeout(() => this.listen(attempt), delay);
  }

  private async ask(question: string) {
    // A question asked out loud counts against the same free quota as a typed one.
    if (currentQuota().exhausted) {
      useUiStore.getState().showToast("سهمیهٔ رایگان تمام شد؛ برای ادامه اشتراک را فعال کن.");
      this.emit({ type: "user-transcript", text: question, final: true });
      this.emit({ type: "disconnected" });
      return;
    }
    useLibraryStore.getState().countMessage();
    const turn = ++this.turn;
    this.emit({ type: "user-transcript", text: question, final: true });
    this.emit({ type: "thinking" });
    const controller = new AbortController();
    this.reply = controller;
    // The words stay hidden until the voice is actually heard, so text never runs ahead of the sound.
    let heard = false;
    const speaker = createSpeaker("voice", {
      onStart: () => {
        if (this.turn !== turn) return;
        heard = true;
        this.emit({ type: "assistant-speech", text: answer, final: false });
      },
    });
    let answer = "";
    try {
      for await (const chunk of this.chat.streamReply(
        { conversationId: "voice", history: this.history, text: question, profile: this.profile, answerStyle: "concise", voice: true },
        controller.signal,
      )) {
        if (this.turn !== turn) break;
        if (chunk.type === "block") {
          this.emit({ type: "block", block: chunk.block });
          continue;
        }
        if (chunk.type !== "delta") continue;
        answer += chunk.text;
        speaker.push(chunk.text);
        // Waiting for the first sound: say so instead of showing words nobody hears yet.
        if (!heard) this.emit({ type: "preparing" });
        else this.emit({ type: "assistant-speech", text: answer, final: false });
      }
    } catch {
      // Stopped or failed: whatever was said so far stays on screen.
    }
    // No sound could be made (no voice, no key): show the words rather than stay silent.
    if (!heard && answer) this.emit({ type: "assistant-speech", text: answer, final: false });
    speaker.finish();
    this.reply = null;
    if (this.turn !== turn) return;
    const said = (role: ChatMessage["role"], text: string): ChatMessage => ({ id: createId("msg"), role, text, createdAt: new Date().toISOString(), source: "voice", status: "done" });
    if (answer) this.history = [...this.history, said("user", question), said("assistant", answer)].slice(-8);
    if (!answer) useUiStore.getState().showToast("پاسخی نیامد؛ یک بار دیگر بپرس.");
    // Wait for the voice to finish, then let the microphone open so it doesn't record the reply.
    await Promise.race([speaker.done(), new Promise((resolve) => setTimeout(resolve, 20_000))]);
    if (this.closed || this.turn !== turn) return;
    this.emit({ type: "speech-ended" });
    setTimeout(() => this.listen(), 300);
  }

  /** Stops what is happening now; the conversation waits for the user. */
  private hold() {
    this.turn += 1;
    this.listening?.abort();
    this.listening = null;
    this.reply?.abort();
    this.reply = null;
    stopSpeaking();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.hold();
    else this.listen();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.hold();
    else this.listen();
  }

  stopResponse() {
    const speaking = this.reply !== null;
    this.hold();
    if (speaking) this.emit({ type: "speech-ended" });
    this.listen();
  }

  finishTurn() {
    this.listening?.stop();
  }

  close() {
    this.closed = true;
    this.hold();
  }
}

/** Tries the real conversation first and falls back to the scripted sample. */
export class LiveVoiceService implements VoiceService {
  constructor(
    private readonly chat: ChatService,
    private readonly demo: VoiceService,
  ) {}

  connect(profile: FinancialProfile | null, onEvent: (event: VoiceEvent) => void, options?: VoiceConnectOptions): VoiceSession {
    let active: VoiceSession | null = null;
    let closed = false;
    // Buttons can be pressed before the check is over: keep them in order.
    const pending: ((session: VoiceSession) => void)[] = [];
    const run = (session: VoiceSession) => {
      for (const apply of pending.splice(0)) apply(session);
    };
    const apply = (action: (session: VoiceSession) => void) => {
      if (closed) return;
      if (active) action(active);
      else pending.push(action);
    };

    void (async () => {
      const live = !options?.demo && (await liveVoiceReady());
      if (closed) return;
      if (live) {
        const session = new LiveSession(this.chat, profile, onEvent);
        active = session;
        run(session);
        session.begin();
      } else {
        onEvent({ type: "demo" });
        active = this.demo.connect(profile, onEvent);
        run(active);
      }
    })();

    return {
      setMuted: (muted) => apply((session) => session.setMuted(muted)),
      setPaused: (paused) => apply((session) => session.setPaused(paused)),
      stopResponse: () => apply((session) => session.stopResponse()),
      finishTurn: () => apply((session) => session.finishTurn()),
      close: () => {
        closed = true;
        active?.close();
      },
    };
  }
}
