import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Event from "@/models/Event";
import { getUserFromCookie } from "@/lib/auth";
import EventStaff, { IEventStaffStatics } from "@/models/EventStaff";
import { canOperateEventScanner } from "@/lib/scannerAccess";

export const dynamic = 'force-dynamic';

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();
        const user = await getUserFromCookie();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;

        // Check if user is assigned as bouncer/staff to this event
        // Fetch event details (basic info only, no analytics)
        const rawEvent = await Event.findById(id).populate('createdBy', 'firstName lastName email').lean() as any;
        if (!rawEvent) {
            return NextResponse.json({ error: "Event not found" }, { status: 404 });
        }

        const canScan = await canOperateEventScanner(user, rawEvent, 'scan_tickets');
        const canValidate = await canOperateEventScanner(user, rawEvent, 'validate_tickets');
        const canView = await canOperateEventScanner(user, rawEvent, 'view_event_details');
        const canVoid = await canOperateEventScanner(user, rawEvent, 'void_tickets');
        const canViewStats = await canOperateEventScanner(user, rawEvent, 'view_real_time_stats');
        const canEdit = await canOperateEventScanner(user, rawEvent, 'edit_event');
        const canManageStaff = await canOperateEventScanner(user, rawEvent, 'manage_staff');
        if (!canScan && !canValidate && !canView && !canVoid && !canViewStats && !canEdit && !canManageStaff) {
            return NextResponse.json({ error: "Forbidden: No event view or scan permission" }, { status: 403 });
        }
        const assignment = await (EventStaff as unknown as IEventStaffStatics).findOne({ user: user.id, event: id, isActive: true }).select("permissions").lean() as any;

        // Populate teams for sports events
        const { populateTeamsForEvents } = await import("@/lib/populateEventTeams");
        const event = await populateTeamsForEvents(rawEvent);

        // Return basic event details only
        return NextResponse.json({
            success: true,
            event: {
                _id: event._id,
                title: event.title,
                description: event.description,
                date: event.date,
                venue: event.venue,
                type: event.type,
                isEnded: event.isEnded,
                isArchived: event.isArchived,
                homeTeam: event.homeTeam ? { name: event.homeTeam.name, icon: event.homeTeam.icon } : undefined,
                awayTeam: event.awayTeam ? { name: event.awayTeam.name, icon: event.awayTeam.icon } : undefined,
                scannerPermissions: [...new Set([
                    ...(assignment?.permissions || []),
                    ...(canScan ? ['scan_tickets'] : []),
                    ...(canValidate ? ['validate_tickets'] : []),
                    ...(canVoid ? ['void_tickets'] : []),
                    ...(canView ? ['view_event_details'] : []),
                    ...(canViewStats ? ['view_real_time_stats'] : []),
                    ...(canEdit ? ['edit_event'] : []),
                    ...(canManageStaff ? ['manage_staff'] : []),
                ])],
            }
        });

    } catch (error) {
        console.error("Error fetching bouncer event:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
