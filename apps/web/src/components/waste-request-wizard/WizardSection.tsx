export function WizardSection({
    title,
    hint,
    actions,
    children,
}: {
    title: string;
    hint?: React.ReactNode;
    actions?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="flex min-w-0 flex-col gap-3 border-t border-border pt-6 first:border-t-0 first:pt-0">
            <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {title}
                    </h3>
                    {hint &&
                        (typeof hint === 'string' ? (
                            <p className="text-xs text-muted-foreground">
                                {hint}
                            </p>
                        ) : (
                            hint
                        ))}
                </div>
                {actions}
            </div>
            {children}
        </section>
    );
}
