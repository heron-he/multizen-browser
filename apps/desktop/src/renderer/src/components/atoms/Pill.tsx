import type { JSX, ReactNode } from "react";

export type PillKind = "running" | "pending" | "error" | "ai" | "idle" | "info";

interface Props {
  kind?: PillKind;
  children: ReactNode;
  glow?: boolean;
  dot?: boolean;
  className?: string;
}

const PALETTE: Record<PillKind, [string, string, string, boolean]> = {
  // [bg, fg, glow, animatedDot]
  running: ["var(--mz-success-bg)", "var(--mz-success-fg)", "rgba(16,185,129,0.4)", true],
  pending: ["var(--mz-warning-bg)", "var(--mz-warning-fg)", "rgba(245,158,11,0.4)", false],
  error: ["var(--mz-danger-bg)", "var(--mz-danger-fg-alt)", "rgba(239,68,68,0.4)", false],
  ai: ["var(--mz-accent-bg)", "var(--mz-accent-fg)", "rgba(168,85,247,0.4)", true],
  idle: ["var(--mz-idle-bg)", "var(--mz-idle-fg)", "rgba(100,116,139,0.3)", false],
  info: ["var(--mz-info-bg)", "var(--mz-info-fg)", "rgba(99,102,241,0.3)", false],
};

export function Pill({ kind = "idle", children, glow, dot, className }: Props): JSX.Element {
  const [bg, fg, glowColor, animated] = PALETTE[kind];
  return (
    <span
      className={`mz-pill ${className ?? ""}`}
      style={{
        background: bg,
        color: fg,
        boxShadow: glow ? `0 0 24px ${glowColor}` : undefined,
      }}
    >
      {dot && (
        <span
          style={{
            width: 5,
            height: 5,
            borderRadius: "50%",
            background: "currentColor",
            animation: animated ? "mz-dotpulse 1.6s ease-in-out infinite" : undefined,
          }}
        />
      )}
      {children}
    </span>
  );
}
