import { passwordRules } from '@repo/shared';
import { Check, Circle } from 'lucide-react';
import { usePasswordPolicy } from '../hooks/use-password-policy';
import { cn } from '../lib/utils';

export function PasswordRequirements({ password, id }: { password?: string; id?: string }) {
    const minLength = usePasswordPolicy();
    const rules = passwordRules(minLength);
    const showState = password !== undefined;

    return (
        <div id={id} className="rounded-md border border-border bg-muted/40 px-3 py-2" aria-live="polite">
            <p className="text-xs font-medium text-foreground">La contraseña debe tener:</p>
            <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
                {rules.map((rule) => {
                    const ok = showState && rule.test(password);
                    return (
                        <li
                            key={rule.id}
                            className={cn(
                                'flex items-center gap-1.5 text-xs',
                                ok ? 'text-primary' : 'text-muted-foreground',
                            )}
                        >
                            {ok ? (
                                <Check className="size-3 shrink-0" aria-hidden />
                            ) : (
                                <Circle className="size-2 shrink-0" aria-hidden />
                            )}
                            <span>
                                {rule.label}
                                {showState && <span className="sr-only">{ok ? ': cumple' : ': pendiente'}</span>}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
