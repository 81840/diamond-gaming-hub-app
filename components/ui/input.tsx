import type { InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className = "", ...props }: InputProps) {
  return (
    <input
      className={`admin-input min-h-12 w-full rounded-[10px] border px-4 py-3 text-foreground outline-none placeholder:text-text-muted/70 disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
