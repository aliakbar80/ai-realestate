"use client";

import { useEffect } from "react";
import { useUiStore } from "@/stores/ui-store";

export function Toaster() {
  const toast = useUiStore((s) => s.toast);
  const dismiss = useUiStore((s) => s.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(dismiss, 2800);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      {toast && <p key={toast.id} className="animate-rise rounded-full bg-fg px-5 py-3 text-[13px] font-bold text-bg">{toast.message}</p>}
    </div>
  );
}
