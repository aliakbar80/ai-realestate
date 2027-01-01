/**
 * React view of the on-device tiny-ava engine: live status (loading progress, ready,
 * errors), the user's voice/rate/pitch preferences, and model cache management.
 * Playback itself is orchestrated by src/lib/speech/speaker.ts.
 */
"use client";

import { useSyncExternalStore } from "react";
import {
  checkTinyTtsCache,
  clearTinyTtsCache,
  ensureTinyTtsReady,
  getTinyTtsSnapshot,
  subscribeTinyTts,
  tinyTtsSupported,
  type TinyTtsSnapshot,
} from "@/lib/speech/tiny-tts";
import { useHydrated } from "@/hooks/use-hydrated";
import { useTtsStore } from "@/stores/tts-store";

const SERVER_SNAPSHOT: TinyTtsSnapshot = { status: "idle", progress: 0, label: null, error: null, cached: null };
const getServerSnapshot = () => SERVER_SNAPSHOT;

export function useTinyTts() {
  // Gate the capability check behind hydration: the server cannot know what this browser can do.
  const hydrated = useHydrated();
  const snapshot = useSyncExternalStore(subscribeTinyTts, getTinyTtsSnapshot, getServerSnapshot);
  const voice = useTtsStore((s) => s.voice);
  const speed = useTtsStore((s) => s.speed);
  const pitchShift = useTtsStore((s) => s.pitchShift);
  const setVoice = useTtsStore((s) => s.setVoice);
  const setSpeed = useTtsStore((s) => s.setSpeed);
  const setPitchShift = useTtsStore((s) => s.setPitchShift);
  return {
    supported: hydrated && tinyTtsSupported(),
    ...snapshot,
    voice,
    speed,
    pitchShift,
    setVoice,
    setSpeed,
    setPitchShift,
    prepare: ensureTinyTtsReady,
    refreshCacheState: checkTinyTtsCache,
    clearCache: clearTinyTtsCache,
  };
}
