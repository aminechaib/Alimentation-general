import { cn } from '@/lib/utils';
import { type LucideIcon } from 'lucide-react';

export function StatCard({
    title,
    value,
    hint,
    icon: Icon,
    tone = 'default',
}: {
    title: string;
    value: string | number;
    hint?: string;
    icon?: LucideIcon;
    tone?: 'default' | 'success' | 'warning' | 'danger';
}) {
    const tones = {
        default: 'bg-primary/10 text-primary',
        success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
    };
    return (
        <div className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
                    <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
                    {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
                </div>
                {Icon && (
                    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', tones[tone])}>
                        <Icon className="size-5" />
                    </span>
                )}
            </div>
        </div>
    );
}
