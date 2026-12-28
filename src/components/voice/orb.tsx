import { cn } from "@/lib/cn";

export type OrbMood = "idle" | "listening" | "thinking" | "speaking" | "muted" | "disconnected";

/* Ring diameters and tints, as a share of the 248px Figma frame. */
const rings = [
  { size: 45, color: "rgb(173 159 255 / 0.21)" },
  { size: 53, color: "rgb(173 159 255 / 0.19)" },
  { size: 61, color: "rgb(100 235 213 / 0.34)" },
  { size: 69, color: "rgb(173 159 255 / 0.16)" },
  { size: 77, color: "rgb(173 159 255 / 0.14)" },
  { size: 86, color: "rgb(173 159 255 / 0.12)" },
  { size: 94, color: "rgb(173 159 255 / 0.1)" },
];

/* Deterministic particle field (golden angle) — stable between server and client. */
const particles = Array.from({ length: 28 }, (_, i) => {
  const angle = i * 2.39996;
  const radius = 24 + ((i * 7) % 22);
  return {
    x: (50 + Math.cos(angle) * radius).toFixed(2),
    y: (50 + Math.sin(angle) * radius).toFixed(2),
    big: i % 5 === 0,
    color: i % 4 === 0 ? "#72ead7" : "#d2cbff",
    opacity: 0.3 + (i % 4) * 0.13,
  };
});

const motionByMood: Record<OrbMood, { core: string; spin: string; ripple: boolean }> = {
  idle: { core: "orb-breathe 5s ease-in-out infinite", spin: "orb-spin 60s linear infinite", ripple: false },
  listening: { core: "orb-breathe 2.2s ease-in-out infinite", spin: "orb-spin 30s linear infinite", ripple: true },
  thinking: { core: "orb-breathe 1.2s ease-in-out infinite", spin: "orb-spin 6s linear infinite", ripple: false },
  speaking: { core: "orb-breathe 0.8s ease-in-out infinite", spin: "orb-spin 18s linear infinite", ripple: true },
  muted: { core: "none", spin: "none", ripple: false },
  disconnected: { core: "none", spin: "none", ripple: false },
};

/** vahidi ai's avatar. Decorative — the current state is always announced in text next to it. */
export function Orb({ mood = "idle", level = 0, className }: { mood?: OrbMood; level?: number; className?: string }) {
  const motion = motionByMood[mood];
  const dimmed = mood === "muted" || mood === "disconnected";
  return (
    <div
      aria-hidden
      data-mood={mood}
      className={cn("relative aspect-square shrink-0 transition duration-500", dimmed && "opacity-60 grayscale", className)}
    >
      <div className="orb-glow absolute inset-0 rounded-full" />
      {rings.map((ring) => (
        <div
          key={ring.size}
          className="absolute rounded-full border"
          style={{ width: `${ring.size}%`, height: `${ring.size}%`, inset: `${(100 - ring.size) / 2}%`, borderColor: ring.color }}
        />
      ))}
      {motion.ripple &&
        [0, 1].map((i) => (
          <div key={i} className="absolute inset-[22%] rounded-full border border-[#64ebd5]/60" style={{ animation: `orb-ripple 2s ${i}s ease-out infinite` }} />
        ))}
      <div className="absolute inset-0" style={{ animation: motion.spin }}>
        {particles.map((p, i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.big ? "1.3%" : "0.7%", height: p.big ? "1.3%" : "0.7%", background: p.color, opacity: p.opacity }}
          />
        ))}
      </div>
      <div className="absolute inset-[33%] transition-transform duration-150" style={{ transform: `scale(${1 + level * 0.25})` }}>
        <div className="orb-core size-full rounded-full" style={{ animation: motion.core }} />
      </div>
    </div>
  );
}
