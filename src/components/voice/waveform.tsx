import { cn } from "@/lib/cn";

const heights = [30, 55, 80, 45, 95, 60, 100, 70, 40, 85, 55, 75, 35, 65, 50, 30];

interface Props {
  active: boolean;
  /** Real microphone level (0–1). Omit to use the simulated animation. */
  level?: number | null;
  tone?: "teal" | "primary";
}

export function Waveform({ active, level, tone = "teal" }: Props) {
  return (
    <div aria-hidden className="flex h-10 items-center justify-center gap-1" dir="ltr">
      {heights.map((height, i) => (
        <span
          key={i}
          className={cn("w-1 rounded-full", tone === "teal" ? "bg-teal" : "bg-primary", !active && "opacity-30")}
          style={
            !active
              ? { height: 6 }
              : level != null
                ? { height: 6 + height * 0.34 * Math.min(1, level * 2.5) }
                : { height: `${height}%`, animation: `wave ${0.7 + (i % 5) * 0.12}s ${i * 0.05}s ease-in-out infinite` }
          }
        />
      ))}
    </div>
  );
}
