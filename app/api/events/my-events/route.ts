import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Event from '@/models/Event';
import EventStaff from '@/models/EventStaff';
import Team from '@/models/Team';
import { getUserFromCookie } from '@/lib/auth';
import { ROLES } from '@/lib/roles';
import { populateTeamsForEvents } from '@/lib/populateEventTeams';
import { EVENT_PERSONNEL_PERMISSIONS } from '@/lib/eventPersonnelPermissions';

export const dynamic = 'force-dynamic';

const EVENT_SUMMARY_FIELDS = '_id title description date venue type homeTeam awayTeam isEnded isArchived createdBy';

export async function GET() {
    try {
        await connectDB();
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        let createdEvents: any[] = [];
        let assignedManagedEvents: any[] = [];

        if (user.role === ROLES.ORGANIZER || user.role === ROLES.TEAM_MANAGER) {
            const rawCreatedEvents = await Event.find({ createdBy: user.id })
                .select(EVENT_SUMMARY_FIELDS)
                .sort({ date: -1 })
                .lean();
            createdEvents = await populateTeamsForEvents(rawCreatedEvents);
        }

        if (user.role === ROLES.TEAM_MANAGER) {
            const managedTeams = await Team.find({ managers: user.id }).select('_id').lean();
            const managedTeamIds = managedTeams.map((team: any) => team._id);
            if (managedTeamIds.length > 0) {
                const rawManagedEvents = await Event.find({
                    type: 'sports',
                    createdBy: { $ne: user.id },
                    $or: [
                        { homeTeam: { $in: managedTeamIds } },
                        { awayTeam: { $in: managedTeamIds } },
                    ],
                }).select(EVENT_SUMMARY_FIELDS).sort({ date: -1 }).lean();

                const populatedManagedEvents = await populateTeamsForEvents(rawManagedEvents);
                assignedManagedEvents = populatedManagedEvents.map((event: any) => ({
                    ...event,
                    _assignment: {
                        relationship: 'team-managed',
                        role: ROLES.TEAM_MANAGER,
                        permissions: EVENT_PERSONNEL_PERMISSIONS.map((permission) => permission.value),
                    },
                }));
            }
        }

        {
            const assignments = await EventStaff.find({
                user: user.id,
                isActive: true,
            })
                .select('event role permissions assignedAt')
                .populate({ path: 'event', select: EVENT_SUMMARY_FIELDS })
                .sort({ assignedAt: -1 })
                .lean();

            const activeAssignments = assignments.filter((assignment: any) =>
                assignment.event && !assignment.event.isEnded && !assignment.event.isArchived
            );
            const populatedAssignedEvents = await populateTeamsForEvents(activeAssignments.map((assignment: any) => assignment.event));
            const populatedById = new Map<string, any>(populatedAssignedEvents.map((event: any) => [event._id.toString(), event] as [string, any]));

            const assignedEvents = activeAssignments.flatMap((assignment: any) => {
                const event = populatedById.get(assignment.event._id.toString());
                if (!event) return [];
                return [{
                    ...event,
                    _assignment: {
                        relationship: 'personnel',
                        role: assignment.role,
                        permissions: assignment.permissions || [],
                        assignedAt: assignment.assignedAt,
                    },
                }];
            });
            const eventsById = new Map<string, any>(assignedManagedEvents.map((event: any) => [event._id.toString(), event]));
            for (const event of assignedEvents) {
                const existing = eventsById.get(event._id.toString());
                if (existing) {
                    existing._assignment.permissions = [...new Set([
                        ...existing._assignment.permissions,
                        ...event._assignment.permissions,
                    ])];
                    existing._assignment.personnelRole = event._assignment.role;
                    existing._assignment.assignedAt = event._assignment.assignedAt;
                } else {
                    eventsById.set(event._id.toString(), event);
                }
            }
            assignedManagedEvents = [...eventsById.values()];
        }

        return NextResponse.json({ success: true, createdEvents, assignedManagedEvents });
    } catch (error: any) {
        console.error('Failed to load My Events:', error);
        return NextResponse.json({ error: 'Failed to load your events' }, { status: 500 });
    }
}
