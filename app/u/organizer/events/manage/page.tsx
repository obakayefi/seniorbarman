import { redirect } from 'next/navigation';
import { getUserFromCookie } from '@/lib/auth';
import { ROLES } from '@/lib/roles';

export default async function LegacyManageEventsPage() {
    const user = await getUserFromCookie();
    if (user?.role === ROLES.ADMIN || user?.role === ROLES.DEV) {
        redirect('/u/a/events/manage');
    }
    redirect('/u/my-events');
}
