import type { SelectHTMLAttributes } from "react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className = "", ...props }: SelectProps) {
  return (
    <select
      className={`admin-input min-h-12 w-full rounded-[10px] border px-4 py-3 text-foreground outline-none disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
