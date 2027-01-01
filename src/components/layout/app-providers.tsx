"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { refreshFromServer } from "@/stores/bootstrap";
import { flushPendingSaves } from "@/stores/sync";
import { useMiniApp } from "@/components/mini-app/mini-app-provider";
import { useAdminStore } from "@/stores/admin-store";
import { useChatStore } from "@/stores/chat-store";
import { useLibraryStore } from "@/stores/library-store";
import { useUiStore } from "@/stores/ui-store";
import { useTtsStore } from "@/stores/tts-store";
import { useUserStore } from "@/stores/user-store";

async function hydrate() {
  // User first: the chat store's persistence depends on its preferences.
  await useUserStore.persist.rehydrate();
  await useChatStore.persist.rehydrate();
  await useLibraryStore.persist.rehydrate();
  await useAdminStore.persist.rehydrate();
  await useTtsStore.persist.rehydrate();
  try {
    // The account, the library, the history and the content live on the server.
    await refreshFromServer();
  } catch {
    // Server unreachable: keep whatever this browser already had.
    useChatStore.getState().seed();
    useLibraryStore.getState().seed();
  }
  // No stream survives a page load, so anything still "streaming" was interrupted.
  const chat = useChatStore.getState();
  for (const c of chat.conversations) {
    const tail = c.messages.at(-1);
    if (tail?.status === "streaming") chat.updateMessage(c.id, tail.id, { status: "stopped" });
  }
  useUiStore.getState().setHydrated();
}

export function AppProviders() {
  const hydrated = useUiStore((s) => s.hydrated);
  const theme = useUserStore((s) => s.preferences.theme);
  // Inside a Mini App (Telegram or Bale), the host client's colour scheme owns data-theme.
  const { isMiniApp } = useMiniApp();

  useEffect(() => {
    void hydrate();
  }, []);

  useEffect(() => {
    // Leaving or hiding the page: send whatever the last moment changed.
    const flush = () => flushPendingSaves();
    const onHidden = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, []);

  useEffect(() => {
    if (!hydrated || isMiniApp) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [hydrated, theme, isMiniApp]);

  return <Toaster />;
}
