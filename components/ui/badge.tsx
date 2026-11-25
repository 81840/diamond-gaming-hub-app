import type { HTMLAttributes } from "react";

type BadgeVariant = "neutral" | "available" | "danger" | "reserved" | "gold";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant;
};

const variants: Record<BadgeVariant, string> = {
  neutral: "admin-badge-neutral",
  available: "admin-badge-available",
  danger: "admin-badge-danger",
  reserved: "admin-badge-reserved",
  gold: "admin-badge-gold",
};

export function Badge({
  variant = "neutral",
  className = "",
  ...props
}: BadgeProps) {
  return (
    <span
      className={`admin-badge inline-flex items-center border px-3 py-1 text-xs font-semibold ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
