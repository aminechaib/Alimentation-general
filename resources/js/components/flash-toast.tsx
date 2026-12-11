import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';

export function FlashToast() {
    const { flash } = usePage<SharedData & { flash?: { success?: string; error?: string } }>().props;
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (flash?.success || flash?.error) {
            setVisible(true);
            const timer = setTimeout(() => setVisible(false), 4000);
            return () => clearTimeout(timer);
        }
    }, [flash?.success, flash?.error]);

    if (!visible || (!flash?.success && !flash?.error)) return null;

    const isError = Boolean(flash?.error);
    return (
        <div className="no-print fixed right-4 top-4 z-[100] flex max-w-sm items-start gap-2 rounded-lg border bg-card p-3 shadow-lg">
            {isError ? <XCircle className="mt-0.5 size-5 shrink-0 text-red-500" /> : <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />}
            <p className="text-sm">{isError ? flash?.error : flash?.success}</p>
        </div>
    );
}
