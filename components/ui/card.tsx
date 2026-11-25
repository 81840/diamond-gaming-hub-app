import type { HTMLAttributes } from "react";

type CardProps = HTMLAttributes<HTMLElement>;

export function Card({ className = "", ...props }: CardProps) {
  return (
    <section
      className={`admin-panel rounded-[20px] border border-diamond-gold/20 bg-surface p-3 ${className}`}
      {...props}
    />
  );
}
