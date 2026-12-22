"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MicStatus = "off" | "requesting" | "on" | "denied" | "unavailable";

/**
 * Optional real microphone, used only to animate the visualizer.
 * Audio is analysed locally and never recorded or sent anywhere.
 */
export function useMicrophone() {
  const [status, setStatus] = useState<MicStatus>("off");
  const [level, setLevel] = useState(0);
  const cleanup = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    cleanup.current?.();
    cleanup.current = null;
    setLevel(0);
    setStatus((s) => (s === "on" || s === "requesting" ? "off" : s));
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setStatus("unavailable");
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const timer = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / data.length);
        setLevel(Math.min(1, rms * 4));
      }, 80);
      cleanup.current = () => {
        clearInterval(timer);
        stream.getTracks().forEach((track) => track.stop());
        void context.close();
      };
      setStatus("on");
    } catch (error) {
      setStatus(error instanceof DOMException && error.name === "NotAllowedError" ? "denied" : "unavailable");
    }
  }, []);

  useEffect(() => () => cleanup.current?.(), []);

  return { status, level, start, stop };
}
