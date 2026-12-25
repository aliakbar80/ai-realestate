"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { initialVoice, voiceReducer, voiceStatus } from "@/features/voice/machine";
import { createId } from "@/lib/id";
import { voiceService } from "@/services";
import type { VoiceEvent, VoiceSession } from "@/services/types";
import { useChatStore } from "@/stores/chat-store";
import { useUserStore } from "@/stores/user-store";
import type { MessagePart, MessageRole } from "@/types";

export interface TranscriptLine {
  id: string;
  role: MessageRole;
  text: string;
}

/** Binds a VoiceService session to the UI state machine and records the transcript in chat history. */
export function useVoiceSession() {
  const [model, dispatch] = useReducer(voiceReducer, initialVoice);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  /** True when the scripted sample is answering instead of the browser's own speech. */
  const [demo, setDemo] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const session = useRef<VoiceSession | null>(null);
  const conversation = useRef<string | null>(null);
  const pendingReply = useRef("");
  /** Computed cards from the answer, kept so the chat shows them later. */
  const pendingBlocks = useRef<MessagePart[]>([]);

  const record = useCallback((role: MessageRole, text: string, blocks: MessagePart[] = []) => {
    if (!text && !blocks.length) return;
    const store = useChatStore.getState();
    if (!conversation.current) {
      conversation.current = store.createConversation("گفتگوی صوتی");
      setConversationId(conversation.current);
    }
    const id = createId("msg");
    useChatStore.getState().addMessage(conversation.current, {
      id,
      role,
      text,
      parts: [...blocks, ...(text ? [{ type: "text" as const, text }] : [])],
      createdAt: new Date().toISOString(),
      source: "voice",
      status: "done",
    });
    setLines((prev) => [...prev, { id, role, text }]);
  }, []);

  const flushReply = useCallback(() => {
    record("assistant", pendingReply.current, pendingBlocks.current);
    pendingReply.current = "";
    pendingBlocks.current = [];
  }, [record]);

  const onEvent = useCallback(
    (event: VoiceEvent) => {
      if (event.type === "demo") setDemo(true);
      if (event.type === "block") pendingBlocks.current = [...pendingBlocks.current, { type: "block", block: event.block }];
      if (event.type === "user-transcript" && event.final) record("user", event.text);
      if (event.type === "assistant-speech") pendingReply.current = event.text;
      if (event.type === "speech-ended") flushReply();
      dispatch(event);
    },
    [record, flushReply],
  );

  const close = useCallback(() => {
    session.current?.close();
    session.current = null;
    flushReply();
  }, [flushReply]);

  const start = useCallback(
    (options?: { demo?: boolean }) => {
      close();
      setDemo(false);
      dispatch({ type: "start" });
      session.current = voiceService.connect(useUserStore.getState().profile, onEvent, options);
    },
    [close, onEvent],
  );

  const end = useCallback(() => {
    close();
    dispatch({ type: "end" });
  }, [close]);

  const toggleMute = () => {
    session.current?.setMuted(!model.muted);
    dispatch({ type: "toggle-mute" });
  };
  const togglePause = () => {
    session.current?.setPaused(!model.paused);
    dispatch({ type: "toggle-pause" });
  };
  const stopResponse = () => {
    session.current?.setPaused(false);
    dispatch({ type: "stop-response" });
    session.current?.stopResponse();
  };
  const finishTurn = () => session.current?.finishTurn();

  useEffect(() => {
    const onOffline = () => {
      if (!session.current) return;
      close();
      dispatch({ type: "disconnected" });
    };
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("offline", onOffline);
      close();
    };
  }, [close]);

  return { model, status: voiceStatus(model), lines, conversationId, demo, start, end, toggleMute, togglePause, stopResponse, finishTurn };
}
