"use client";

import { Pause, Play, RotateCcw, Square, Volume2 } from "lucide-react";
import { createSpeaker, stopSpeaking, toggleSpeakingPause, unlockAudio } from "@/lib/speech/speaker";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

/**
 * The reusable read-aloud control for assistant messages.
 * Idle: a single play button (tap = synthesize fresh audio and play it).
 * Speaking: stop, pause/resume, and restart (regenerate the same text from the top).
 * Hidden while the message is empty or still streaming.
 */
export function SpeakerButton({ messageId, text, disabled }: { messageId: string; text: string; disabled?: boolean }) {
  const speaking = useUiStore((s) => s.speakingId === messageId);
  const paused = useUiStore((s) => s.speakingPaused);

  const play = () => {
    unlockAudio();
    const speaker = createSpeaker(messageId);
    speaker.push(text);
    speaker.finish();
  };

  const togglePlay = () => {
    if (speaking) return stopSpeaking();
    play();
  };

  // Regenerate: drop whatever is playing and synthesize the same text again from scratch.
  const regenerate = () => {
    if (speaking) stopSpeaking();
    play();
  };

  if (disabled || !text.trim()) return null;

  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        data-testid="read-aloud"
        onClick={togglePlay}
        aria-label={speaking ? "توقف صدا" : "پخش صوتی"}
        aria-pressed={speaking}
        className={cn("grid size-8 place-items-center rounded-lg hover:bg-surface-2", speaking && "text-primary-text")}
      >
        {speaking ? <Square size={13} fill="currentColor" aria-hidden /> : <Volume2 size={14} aria-hidden />}
      </button>
      {speaking && (
        <button
          type="button"
          data-testid="read-aloud-pause"
          onClick={toggleSpeakingPause}
          aria-label={paused ? "ادامهٔ پخش" : "مکث"}
          aria-pressed={paused}
          className="grid size-8 place-items-center rounded-lg hover:bg-surface-2"
        >
          {paused ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />}
        </button>
      )}
      {speaking && (
        <button
          type="button"
          data-testid="read-aloud-regenerate"
          onClick={regenerate}
          aria-label="بازسازی صدا از اول"
          title="بازسازی صدا از اول"
          className="grid size-8 place-items-center rounded-lg hover:bg-surface-2"
        >
          <RotateCcw size={13} aria-hidden />
        </button>
      )}
    </span>
  );
}
