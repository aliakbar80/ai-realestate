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

  private listen() {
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
      // Ended rather than retried, so a blocked microphone can't loop.
      onError: (message) => {
        this.listening = null;
        useUiStore.getState().showToast(message);
        this.emit({ type: "disconnected" });
      },
    });
    if (!this.listening) {
      useUiStore.getState().showToast("این مرورگر اجازهٔ ضبط صدا نمی‌دهد؛ گفتگو را متنی ادامه بده.");
      this.emit({ type: "disconnected" });
    }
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
    const speaker = createSpeaker("voice");
    let answer = "";
    try {
      for await (const chunk of this.chat.streamReply(
        { conversationId: "voice", history: this.history, text: question, profile: this.profile, answerStyle: "concise" },
        controller.signal,
      )) {
        if (this.turn !== turn) break;
        if (chunk.type !== "delta") continue;
        answer += chunk.text;
        speaker.push(chunk.text);
        this.emit({ type: "assistant-speech", text: answer, final: false });
      }
    } catch {
      // Stopped or failed: whatever was said so far stays on screen.
    }
    speaker.finish();
    this.reply = null;
    if (this.turn !== turn) return;
    const said = (role: ChatMessage["role"], text: string): ChatMessage => ({ id: createId("msg"), role, text, createdAt: new Date().toISOString(), source: "voice", status: "done" });
    if (answer) this.history = [...this.history, said("user", question), said("assistant", answer)].slice(-8);
    await this.whenSilent();
    if (this.closed || this.turn !== turn) return;
    this.emit({ type: "speech-ended" });
    this.listen();
  }

  /** Resolves when the reply has been read out, or after 30 s if the audio engine stalls. */
  private whenSilent() {
    if (useUiStore.getState().speakingId === null) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const timer = setTimeout(finish, 30_000);
      const unsubscribe = useUiStore.subscribe((state) => {
        if (state.speakingId === null) finish();
      });
      function finish() {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      }
    });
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
