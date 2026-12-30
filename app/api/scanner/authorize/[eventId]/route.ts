import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getUserFromCookie } from "@/lib/auth";
import { isScannerGated } from "@/lib/scannerGate";
import { canOperateEventScanner, isWithinScannerEventWindow } from "@/lib/scannerAccess";
import { populateTeamsForEvents } from "@/lib/populateEventTeams";
import Event from "@/models/Event";
import { ROLES } from "@/lib/roles";

const SCANNER_PERMISSIONS = [
    "scan_tickets",
    "validate_tickets",
    "void_tickets",
    "view_real_time_stats",
] as const;

export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
    try {
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: "Unauthorized. Please sign in again.", code: "UNAUTHENTICATED" }, { status: 401 });

        if (isScannerGated()) {
            return NextResponse.json({
                error: "Scanner access is currently disabled. Contact your administrator.",
                code: "SCANNER_DISABLED",
            }, { status: 403 });
        }

        await connectDB();
        const { eventId } = await params;
        const rawEvent = await Event.findById(eventId).lean() as any;
        if (!rawEvent) {
            return NextResponse.json({ error: "This event could not be found.", code: "EVENT_NOT_FOUND" }, { status: 404 });
        }
        if (rawEvent.isArchived) {
            return NextResponse.json({ error: "This event has been archived and cannot be scanned.", code: "EVENT_ARCHIVED" }, { status: 410 });
        }
        if (!isWithinScannerEventWindow(rawEvent.date)) {
            return NextResponse.json({
                error: "This event is outside the active scanning window. Scanning opens before the event and remains available for two hours after its start.",
                code: "OUTSIDE_SCAN_WINDOW",
            }, { status: 410 });
        }

        const permissions = (await Promise.all(SCANNER_PERMISSIONS.map(async (permission) =>
            await canOperateEventScanner(user, rawEvent, permission) ? permission : null
        ))).filter((permission): permission is typeof SCANNER_PERMISSIONS[number] => Boolean(permission));
        const canScan = permissions.some((permission) =>
            ["scan_tickets", "validate_tickets", "void_tickets"].includes(permission)
        );
        const canViewStats = permissions.includes("view_real_time_stats");

        if (!canScan && !canViewStats) {
            return NextResponse.json({
                error: "You do not have scanner access for this event. Ask the organizer to update your event permissions.",
                code: "NO_SCANNER_ACCESS",
            }, { status: 403 });
        }

        const [event] = await populateTeamsForEvents([rawEvent]);
        return NextResponse.json({
            success: true,
            access: canScan ? "scanner" : "monitor",
            event: {
                _id: event._id,
                title: event.title,
                type: event.type,
                date: event.date,
                venue: event.venue,
                isAudition: event.isAudition,
                isEnded: event.isEnded,
                isArchived: event.isArchived,
                homeTeam: event.homeTeam,
                awayTeam: event.awayTeam,
            },
            permissions,
            isElevated: [ROLES.ADMIN, ROLES.DEV].includes(user.role as any),
        });
    } catch (error) {
        console.error("Scanner authorization failed:", error);
        return NextResponse.json({
            error: "Could not verify scanner access. Check your connection and try again.",
            code: "AUTHORIZATION_FAILED",
        }, { status: 500 });
    }
}
