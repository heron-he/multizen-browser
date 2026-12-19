import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../../lib/cn";

/**
 * MultiZen button system. Same status-pill DNA — soft tinted background +
 * saturated foreground, with subtle inner ring. The brand-gradient `primary`
 * is the only "loud" variant; everything else is calm by design.
 *
 * Variants:
 *   primary     — brand gradient. The single most-important action on the screen.
 *   secondary   — neutral white-tint chip. Default for non-primary actions.
 *   ghost       — transparent until hover. For tertiary or icon-only actions.
 *   accent      — purple soft pill. Use for "launch / open / drive" actions.
 *   success     — emerald soft pill. Use for "running / connected" affordances.
 *   warning     — amber soft pill.
 *   danger      — red soft pill. Use for "wipe / delete / kill".
 *
 * Sizes: sm (h-7), md (h-8 default), lg (h-10).
 */
type Variant =
  | "primary"
  | "secondary"
  | "ghost"
  | "accent"
  | "success"
  | "warning"
  | "danger";
type Size = "sm" | "md" | "lg" | "icon";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

/* tint, fg, ring (using rgb for inset shadow) */
const VARIANT_TOKENS: Record<Variant, { bg: string; fg: string; ring: string; hoverBg: string }> = {
  primary: {
    bg: "linear-gradient(135deg, #6366f1 0%, #a855f7 50%, #ec4899 100%)",
    fg: "#ffffff",
    ring: "rgba(255, 255, 255, 0.15)",
    hoverBg: "linear-gradient(135deg, #7273f3 0%, #b366f9 50%, #f060a3 100%)",
  },
  secondary: {
    bg: "var(--mz-bg-surface-4)",
    fg: "var(--mz-text-secondary)",
    ring: "var(--mz-border-strong)",
    hoverBg: "var(--mz-bg-surface-hover)",
  },
  ghost: {
    bg: "transparent",
    fg: "var(--mz-text-muted)",
    ring: "var(--mz-border-soft)",
    hoverBg: "var(--mz-bg-surface-4)",
  },
  accent: {
    bg: "var(--mz-accent-bg)",
    fg: "var(--mz-accent-fg-soft)",
    ring: "var(--mz-accent-ring)",
    hoverBg: "var(--mz-accent-bg-hover)",
  },
  success: {
    bg: "var(--mz-success-bg)",
    fg: "var(--mz-success-fg)",
    ring: "var(--mz-success-ring)",
    hoverBg: "var(--mz-success-bg-hover)",
  },
  warning: {
    bg: "var(--mz-warning-bg)",
    fg: "var(--mz-warning-fg)",
    ring: "var(--mz-warning-ring)",
    hoverBg: "var(--mz-warning-bg-hover)",
  },
  danger: {
    bg: "var(--mz-danger-bg)",
    fg: "var(--mz-danger-fg)",
    ring: "var(--mz-danger-ring)",
    hoverBg: "var(--mz-danger-bg-hover)",
  },
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "h-7 px-2.5 text-[11px] gap-1.5 rounded-md",
  md: "h-8 px-3 text-[12px] gap-1.5 rounded-md",
  lg: "h-10 px-4 text-[13px] gap-2 rounded-[10px]",
  icon: "h-8 w-8 rounded-md",
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  {
    variant = "secondary",
    size = "md",
    leftIcon,
    rightIcon,
    fullWidth,
    className,
    children,
    style,
    ...rest
  },
  ref,
) {
  const t = VARIANT_TOKENS[variant];
  const isPrimary = variant === "primary";
  return (
    <button
      ref={ref}
      type="button"
      data-variant={variant}
      className={cn(
        "mz-button inline-flex items-center justify-center font-medium",
        "transition-all duration-150",
        "disabled:opacity-50 disabled:pointer-events-none",
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className,
      )}
      style={{
        background: t.bg,
        color: t.fg,
        boxShadow: isPrimary
          ? `inset 0 0 0 1px ${t.ring}, 0 6px 20px -6px rgba(168, 85, 247, 0.45)`
          : `inset 0 0 0 1px ${t.ring}`,
        ...style,
      }}
      {...rest}
    >
      {leftIcon}
      {children}
      {rightIcon}
    </button>
  );
});
