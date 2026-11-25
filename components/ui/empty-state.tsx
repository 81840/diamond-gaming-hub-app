type EmptyStateProps = {
  title: string;
  description?: string;
};

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="admin-empty-state rounded-[14px] px-6 py-10 text-center">
      <p className="font-semibold text-foreground">{title}</p>
      {description && <p className="mt-2 text-sm text-text-muted">{description}</p>}
    </div>
  );
}
