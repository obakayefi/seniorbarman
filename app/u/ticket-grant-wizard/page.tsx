import TicketGrantWizard from '@/components/features/admin/TicketGrantWizard'
import { PageHeader } from '@/components/ui/page-header'
import { getUserFromCookie } from '@/lib/auth'
import { ROLES } from '@/lib/roles'
import { redirect } from 'next/navigation'

export default async function TicketGrantWizardPage() {
    const user = await getUserFromCookie()
    if (!user) redirect('/auth/login')
    if (![ROLES.ADMIN, ROLES.DEV, ROLES.ORGANIZER, ROLES.TEAM_MANAGER].includes(user.role as any)) redirect('/u/dashboard')

    return (
        <div className="min-h-screen w-full space-y-8 bg-background p-4 text-foreground sm:p-6 md:p-10">
            <PageHeader title="Ticket Grant Wizard" description="Grant complimentary tickets for events you organize or teams you manage." />
            <TicketGrantWizard />
        </div>
    )
}
