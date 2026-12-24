import type { ReactNode } from "react";
import { Sidebar } from "@/components/layout/sidebar";

export default function UserLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <main id="main" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}
