import { NextResponse } from "next/server"
import Event from "@/models/Event"
import Ticket from "@/models/Ticket";
import { getUserFromCookie } from "@/lib/auth";
import { PrepareEventStats } from "@/lib/utils";
import { connectDB } from "@/lib/mongodb";
import { canOperateEventScanner } from "@/lib/scannerAccess";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
    try {
        await connectDB()
        const { id } = await context.params
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const event = await Event.findById(id);
        
        if (!event) {
            return NextResponse.json({ error: "Event not found" }, { status: 404 });
        }
        if (!await canOperateEventScanner(user, event, "view_real_time_stats")) {
            return NextResponse.json({ error: "You do not have permission to view live event statistics" }, { status: 403 });
        }

        let itemsForStats = [];
        if (event.isAudition || event.requiresApplication) {
            const EventApplicationModel = (await import("@/models/EventApplication")).default;
            const applications = await EventApplicationModel.find({
                event: id,
                status: "approved",
                paymentStatus: { $in: ["paid", "free"] },
                isVoided: { $ne: true },
            })
                .select("stand checkInLogs")
                .lean();
            itemsForStats = applications.map((app: any) => ({
                ...app,
                stand: "Audition" // Label applications for the breakdown UI
            }));
        } else {
            itemsForStats = await Ticket.find({
                event: id,
                isVoided: { $ne: true },
                $or: [
                    { "payment.status": "success" },
                    { "payment.status": "not_required", accessSource: { $in: ["grant", "complimentary"] } },
                ],
            }).select("stand checkInLogs").lean();
        }

        const eventTicketStats = PrepareEventStats(itemsForStats);

        return NextResponse.json(
            { message: "Gotten event statistics", eventTicketStats },
            { status: 200 }
        );
    } catch (e: any) {
        return NextResponse.json(
            { error: "Error while fetching event stats", message: e.message },
            { status: 401 }
        )
    }
}
