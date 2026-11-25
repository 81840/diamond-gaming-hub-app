type SpinnerProps = {
  label?: string;
};

export function Spinner({ label = "جاري التحميل..." }: SpinnerProps) {
  return (
    <div
      role="status"
      className="flex min-h-48 flex-col items-center justify-center gap-4 text-text-muted"
    >
      <span className="size-9 animate-spin rounded-full border-2 border-diamond-gold/25 border-t-diamond-gold motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  );
}
