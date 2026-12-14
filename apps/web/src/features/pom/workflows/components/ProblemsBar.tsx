import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { WorkflowIssue } from '@repo/shared';

export function ProblemsBar({ issues, onPick }: { issues: readonly WorkflowIssue[]; onPick: (issue: WorkflowIssue) => void }) {
    if (issues.length === 0) {
        return (
            <footer role="status" className="flex h-12 shrink-0 items-center gap-2 border-t border-border bg-card px-6 text-[13px] text-muted-foreground">
                <CheckCircle2 aria-hidden className="size-4 text-green-700 dark:text-green-400" />
                Sin problemas: esta versión se puede publicar.
            </footer>
        );
    }
    return (
        <footer
            role="status"
            className="flex min-h-12 shrink-0 items-center gap-3 overflow-x-auto border-t border-amber-200 bg-amber-50 px-6 py-2 text-[13px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
            <span className="flex shrink-0 items-center gap-1.5 font-semibold">
                <AlertTriangle aria-hidden className="size-4" />
                {issues.length} {issues.length === 1 ? 'aviso' : 'avisos'}
            </span>
            {issues.slice(0, 6).map((issue, index) => (
                <button
                    key={`${issue.code}-${index}`}
                    type="button"
                    className="shrink-0 underline decoration-amber-400 underline-offset-2 hover:decoration-amber-700"
                    onClick={() => onPick(issue)}
                >
                    {issue.message}
                </button>
            ))}
            {issues.length > 6 && <span className="shrink-0">y {issues.length - 6} más</span>}
        </footer>
    );
}
