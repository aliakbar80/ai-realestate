"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo } from "react";

/** Set when a screen is rendered inside the chat instead of as its own page. */
export interface Embedded {
  /** Returns false when the target can't be shown inline and needs a real navigation. */
  navigate: (href: string, options?: { replace?: boolean }) => boolean;
  /** The financial profile was saved: the assistant takes over from the form. */
  profileSaved: () => void;
}

export const EmbeddedContext = createContext<Embedded | null>(null);

export const useEmbedded = () => useContext(EmbeddedContext);

/** `router.push/replace` that stays inside the chat when the screen is embedded there. */
export function useAppRouter() {
  const router = useRouter();
  const embedded = useEmbedded();
  return useMemo(
    () => ({
      push: (href: string) => {
        if (!embedded?.navigate(href)) router.push(href);
      },
      replace: (href: string) => {
        if (!embedded?.navigate(href, { replace: true })) router.replace(href);
      },
    }),
    [router, embedded],
  );
}
