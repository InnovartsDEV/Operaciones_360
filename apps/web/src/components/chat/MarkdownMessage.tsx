import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

const components: Components = {
    p: ({ className, ...props }) => (
        <p className={cn('mb-2 last:mb-0 leading-relaxed', className)} {...props} />
    ),
    ul: ({ className, ...props }) => (
        <ul className={cn('mb-2 list-disc space-y-1 pl-5 last:mb-0', className)} {...props} />
    ),
    ol: ({ className, ...props }) => (
        <ol className={cn('mb-2 list-decimal space-y-1 pl-5 last:mb-0', className)} {...props} />
    ),
    li: ({ className, ...props }) => <li className={cn('leading-relaxed', className)} {...props} />,
    a: ({ className, ...props }) => (
        <a
            className={cn('font-medium text-primary underline underline-offset-2', className)}
            target="_blank"
            rel="noreferrer"
            {...props}
        />
    ),
    strong: ({ className, ...props }) => (
        <strong className={cn('font-semibold text-foreground', className)} {...props} />
    ),
    h1: ({ className, ...props }) => (
        <h1 className={cn('mb-1.5 mt-2 text-base font-semibold first:mt-0', className)} {...props} />
    ),
    h2: ({ className, ...props }) => (
        <h2 className={cn('mb-1.5 mt-2 text-sm font-semibold first:mt-0', className)} {...props} />
    ),
    h3: ({ className, ...props }) => (
        <h3 className={cn('mb-1 mt-2 text-sm font-semibold first:mt-0', className)} {...props} />
    ),
    blockquote: ({ className, ...props }) => (
        <blockquote
            className={cn('mb-2 border-l-2 border-border pl-3 italic text-muted-foreground last:mb-0', className)}
            {...props}
        />
    ),
    hr: ({ className, ...props }) => <hr className={cn('my-2 border-border', className)} {...props} />,
    code: ({ className, children, ...props }) => {
        const isBlock = className?.includes('language-');
        if (isBlock) {
            return (
                <code className={cn('font-mono text-xs', className)} {...props}>
                    {children}
                </code>
            );
        }
        return (
            <code
                className="rounded bg-background/60 px-1 py-0.5 font-mono text-[0.85em]"
                {...props}
            >
                {children}
            </code>
        );
    },
    pre: ({ className, ...props }) => (
        <pre
            className={cn(
                'mb-2 overflow-x-auto rounded-md bg-background/60 p-2.5 last:mb-0',
                className,
            )}
            {...props}
        />
    ),
    table: ({ className, ...props }) => (
        <div className="mb-2 overflow-x-auto last:mb-0">
            <table className={cn('w-full border-collapse text-xs', className)} {...props} />
        </div>
    ),
    th: ({ className, ...props }) => (
        <th
            className={cn('border border-border px-2 py-1 text-left font-semibold', className)}
            {...props}
        />
    ),
    td: ({ className, ...props }) => (
        <td className={cn('border border-border px-2 py-1', className)} {...props} />
    ),
};

export function MarkdownMessage({ content }: { content: string }) {
    return (
        <div className="text-sm [&>*:first-child]:mt-0">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                {content}
            </ReactMarkdown>
        </div>
    );
}
