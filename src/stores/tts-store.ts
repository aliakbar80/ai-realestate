/**
 * Read-aloud preferences for the on-device tiny-ava voice. Kept on this device only
 * (not synced to the account): voice and rate are per-listener taste.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_PREFIX } from "@/constants/app";
import { jsonStorage } from "./storage";
import type { TinyTtsVoice } from "@/lib/speech/tiny-tts";

interface TtsState {
  voice: TinyTtsVoice;
  /** Neural speech rate, 0.7–1.4. */
  speed: number;
  /** Pitch shift in semitones, −12…+12. */
  pitchShift: number;
  setVoice: (voice: TinyTtsVoice) => void;
  setSpeed: (speed: number) => void;
  setPitchShift: (pitchShift: number) => void;
}

export const useTtsStore = create<TtsState>()(
  persist(
    (set) => ({
      voice: "parisa",
      speed: 1,
      pitchShift: 0,
      setVoice: (voice) => set({ voice }),
      setSpeed: (speed) => set({ speed: Math.min(1.4, Math.max(0.7, speed)) }),
      setPitchShift: (pitchShift) => set({ pitchShift: Math.min(12, Math.max(-12, pitchShift)) }),
    }),
    { name: `${STORAGE_PREFIX}.tts.v1`, storage: jsonStorage, skipHydration: true },
  ),
);
