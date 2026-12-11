import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';

export interface PaginatorLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface Paginator<T> {
    data: T[];
    current_page: number;
    last_page: number;
    from: number | null;
    to: number | null;
    total: number;
    links: PaginatorLink[];
}

export function Pagination({ paginator }: { paginator: Paginator<unknown> }) {
    if (paginator.last_page <= 1) {
        return (
            <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
                <span>
                    {paginator.total} résultat{paginator.total > 1 ? 's' : ''}
                </span>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <span className="text-sm text-muted-foreground">
                {paginator.from ?? 0}–{paginator.to ?? 0} sur {paginator.total}
            </span>
            <div className="flex flex-wrap gap-1">
                {paginator.links.map((link, i) => (
                    <Link
                        key={i}
                        href={link.url ?? '#'}
                        preserveScroll
                        className={cn(
                            'rounded-md border px-3 py-1.5 text-sm transition-colors',
                            link.active ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted',
                            !link.url && 'pointer-events-none opacity-40',
                        )}
                        dangerouslySetInnerHTML={{ __html: link.label }}
                    />
                ))}
            </div>
        </div>
    );
}
