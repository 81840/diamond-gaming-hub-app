type PageHeaderProps = {
  title: string;
  description?: string;
  eyebrow?: string;
};

export function PageHeader({ title, description, eyebrow }: PageHeaderProps) {
  return (
    <header className="mb-8 border-b border-diamond-gold/20 pb-6">
      {eyebrow && (
        <p className="admin-gradient-text mb-2 text-xs font-bold tracking-[0.18em]">
          {eyebrow}
        </p>
      )}
      <h1 className="admin-gradient-text font-heading text-3xl font-bold sm:text-4xl">
        {title}
      </h1>
      {description && (
        <p className="mt-3 leading-7 text-text-muted">{description}</p>
      )}
    </header>
  );
}
