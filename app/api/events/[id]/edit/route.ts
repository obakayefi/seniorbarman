import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getUserFromCookie } from "@/lib/auth";
import Event from "@/models/Event";
import EventApplication from "@/models/EventApplication";
import Ticket from "@/models/Ticket";
import TicketOrder from "@/models/TicketOrder";
import { ROLE_GROUPS } from "@/lib/roles";
import { canEditEventFields } from "@/lib/scannerAccess";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await connectDB();
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { id } = await params;
        const event = await Event.findById(id).lean() as any;
        if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
        if (!await canEditEventFields(user, event)) {
            return NextResponse.json({ error: "You do not have permission to edit this event" }, { status: 403 });
        }

        const [paidOrder, paidTicket, application] = await Promise.all([
            TicketOrder.exists({ event: id, paymentStatus: "success" }),
            Ticket.exists({ event: id, "payment.status": "success" }),
            EventApplication.exists({ event: id }),
        ]);
        const hasActivity = Boolean(paidOrder || paidTicket || application);
        const isOwnerOrElevated = ROLE_GROUPS.ELEVATED.includes(user.role as any)
            || event.createdBy?.toString?.() === user.id;

        return NextResponse.json({
            success: true,
            event,
            commerceConfigLocked: hasActivity && !isOwnerOrElevated,
        });
    } catch (error: any) {
        console.error("Failed to load event edit data:", error);
        return NextResponse.json({ error: "Failed to load event edit data" }, { status: 500 });
    }
}
