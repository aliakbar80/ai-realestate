"use client";

import { useState, type ReactNode } from "react";
import { Button } from "./button";

/** Two-step inline confirmation for destructive actions (no modal focus traps needed). */
export function ConfirmButton({ children, question, onConfirm, full }: { children: ReactNode; question: string; onConfirm: () => void; full?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button variant="danger" full={full} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  return (
    <div role="alertdialog" aria-label={question} className="space-y-2 rounded-control border border-danger p-3">
      <p className="text-sm font-bold">{question}</p>
      <div className="flex gap-2">
        <Button
          variant="danger"
          full
          autoFocus
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          بله، انجام شود
        </Button>
        <Button variant="outline" full onClick={() => setAsking(false)}>
          انصراف
        </Button>
      </div>
    </div>
  );
}
