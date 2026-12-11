import { cn } from '@/lib/utils';
import { statusLabels } from '@/lib/format';

const tones: Record<string, string> = {
    completed: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    received: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    open: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
    closed: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
    ordered: 'bg-blue-500/10 text-blue-700 dark:text-blue-400',
    partially_received: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    draft: 'bg-slate-500/10 text-slate-700 dark:text-slate-300',
    cancelled: 'bg-red-500/10 text-red-700 dark:text-red-400',
    refunded: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    partially_refunded: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
};

export function StatusBadge({ status }: { status: string }) {
    return (
        <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', tones[status] ?? 'bg-muted text-muted-foreground')}>
            {statusLabels[status] ?? status}
        </span>
    );
}
