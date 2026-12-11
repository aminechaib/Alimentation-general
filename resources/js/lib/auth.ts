import { type SharedData } from '@/types';
import { usePage } from '@inertiajs/react';

export function useAuth() {
    const { auth } = usePage<SharedData>().props;
    const user = auth.user as (NonNullable<SharedData['auth']['user']> & { permissions?: string[]; roles?: string[] }) | null;
    const permissions = user?.permissions ?? [];
    const roles = user?.roles ?? [];

    return {
        user,
        roles,
        can: (permission: string) => permissions.includes(permission) || roles.includes('admin'),
        hasRole: (role: string) => roles.includes(role),
    };
}
