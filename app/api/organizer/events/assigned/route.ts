import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import EventStaff, { IEventStaffStatics } from "@/models/EventStaff";
import { requireRole } from "@/lib/requireRole";
import { ROLES } from "@/lib/roles";
import { populateTeamsForEvents } from "@/lib/populateEventTeams";

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await connectDB();

        const authResult = await requireRole([ROLES.ORGANIZER, ROLES.TEAM_MANAGER]);
        if (authResult instanceof NextResponse) return authResult;

        // Get events where this user is assigned as staff/bouncer
        const assignments = await (EventStaff as unknown as IEventStaffStatics).getUserAssignments(authResult.id);

        // Filter to active events that aren't ended/archived
        const activeAssignments = assignments.filter((a: any) => {
            const event = a.event;
            return event && !event.isEnded && !event.isArchived;
        });

        // Extract and normalize events, attaching assignment metadata
        const eventsWithAssignment = activeAssignments.map((a: any) => ({
            ...a.event,
            _assignment: {
                role: a.role,
                permissions: a.permissions,
                assignedAt: a.assignedAt,
                assignedBy: a.assignedBy,
            }
        }));

        // Populate teams for sports events
        const events = await populateTeamsForEvents(eventsWithAssignment);

        return NextResponse.json({ success: true, events }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json(
            { error: "Failed to fetch assigned events: " + error.message },
            { status: 500 }
        );
    }
}