import { ROLE_GROUPS, ROLES } from '@/lib/roles';
import EventStaff, { IEventStaffStatics } from '@/models/EventStaff';
import { hasManagerAccessToTeams } from '@/services/teamService';

type ScannerUser = { id: string; role: string };
type EventRecord = { _id?: unknown; createdBy?: unknown; homeTeam?: any; awayTeam?: any };

export const SCANNER_EVENT_WINDOW_MS = 2 * 60 * 60 * 1000;

export function isWithinScannerEventWindow(eventDate: Date | string | undefined | null, now = new Date()) {
    if (!eventDate) return false;
    const timestamp = new Date(eventDate).getTime();
    return Number.isFinite(timestamp) && timestamp >= now.getTime() - SCANNER_EVENT_WINDOW_MS;
}

const idOf = (value: any) => value?._id?.toString?.() || value?.toString?.() || '';

export async function canManageEventPersonnel(user: ScannerUser, event: EventRecord) {
    if (ROLE_GROUPS.ELEVATED.includes(user.role as any)) return true;
    if (user.role === ROLES.ORGANIZER && idOf(event.createdBy) === user.id) return true;
    if (user.role === ROLES.TEAM_MANAGER && await hasManagerAccessToTeams(
        user.id,
        [idOf(event.homeTeam), idOf(event.awayTeam)].filter(Boolean)
    )) return true;
    return (EventStaff as unknown as IEventStaffStatics).userHasPermission(user.id, idOf(event._id), "manage_staff");
}

export async function canEditEventFields(user: ScannerUser, event: EventRecord) {
    if (ROLE_GROUPS.ELEVATED.includes(user.role as any)) return true;
    if (user.role === ROLES.ORGANIZER && idOf(event.createdBy) === user.id) return true;
    if (user.role === ROLES.TEAM_MANAGER && await hasManagerAccessToTeams(
        user.id,
        [idOf(event.homeTeam), idOf(event.awayTeam)].filter(Boolean)
    )) return true;
    return (EventStaff as unknown as IEventStaffStatics).userHasPermission(user.id, idOf(event._id), "edit_event");
}

export async function canOperateEventScanner(user: ScannerUser, event: EventRecord, permission: string) {
    if (ROLE_GROUPS.ELEVATED.includes(user.role as any)) return true;
    if (user.role === ROLES.ORGANIZER && idOf(event.createdBy) === user.id) return true;
    if (user.role === ROLES.TEAM_MANAGER && await hasManagerAccessToTeams(
        user.id,
        [idOf(event.homeTeam), idOf(event.awayTeam)].filter(Boolean)
    )) return true;

    // Managers may also receive event-scoped permissions for events they don't own.
    return (EventStaff as unknown as IEventStaffStatics).userHasPermission(
        user.id,
        idOf(event._id),
        permission
    );
}
