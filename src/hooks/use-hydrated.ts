"use client";

import { useUiStore } from "@/stores/ui-store";

/** True once persisted stores have been restored from localStorage. */
export const useHydrated = () => useUiStore((s) => s.hydrated);
