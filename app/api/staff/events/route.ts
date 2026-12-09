import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import EventStaff, { IEventStaffStatics } from "@/models/EventStaff";
import { getUserFromCookie } from "@/lib/auth";

export async function GET() {
    try {
        await connectDB();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const assignments = await (EventStaff as unknown as IEventStaffStatics).getUserAssignments(user.id);

        // Filter to only active events that aren't ended/archived
        const activeAssignments = assignments.filter((a: any) => {
            const event = a.event;
            return event && !event.isEnded && !event.isArchived;
        });

        // Group by role
        const bouncerEvents = activeAssignments.filter((a: any) => a.role === "bouncer");
        const staffEvents = activeAssignments.filter((a: any) => a.role === "staff");

        return NextResponse.json({
            success: true,
            assignments: activeAssignments,
            bouncerEvents,
            staffEvents,
        });
    } catch (error: any) {
        console.error("Error fetching staff events:", error);
        return NextResponse.json(
            { error: "Failed to fetch events: " + error.message },
            { status: 500 }
        );
    }
}
