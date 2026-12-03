import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import TicketOrder from "@/models/TicketOrder";
import Ticket from "@/models/Ticket";
import Event from "@/models/Event";
import { getUserFromCookie } from "@/lib/auth";
import { generateTickets } from "@/services/ticketService";
import { priceTicketBatches } from "@/services/ticketPricing";
import { ROLE_GROUPS, ROLES } from "@/lib/roles";
import { hasManagerAccessToTeams } from "@/services/teamService";

export async function POST(req: Request) {
    try {
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { eventId, tickets, reference } = await req.json();
        if (!eventId || typeof reference !== "string" || !reference.startsWith("FREE-")) {
            return NextResponse.json({ error: "Invalid free ticket order" }, { status: 400 });
        }

        await connectDB();
        const event = await Event.findById(eventId).lean() as any;
        if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
        if (event.isEnded || event.isArchived) {
            return NextResponse.json({ error: "Ticket sales are not available for this event" }, { status: 400 });
        }

        const { batches, totalKobo } = priceTicketBatches(event.ticketTypes || [], tickets);
        if (totalKobo !== 0) {
            return NextResponse.json({ error: "Paid orders must use checkout" }, { status: 400 });
        }

        const existing = await TicketOrder.findOne({ reference });
        if (existing) {
            if (String(existing.user) !== user.id) return NextResponse.json({ error: "Order reference already used" }, { status: 409 });
            return NextResponse.json({ message: "Ticket order already exists" }, { status: 200 });
        }

        await TicketOrder.create({
            tickets: batches,
            event: eventId,
            user: user.id,
            reference,
            amountKobo: 0,
            currency: "NGN",
            paymentStatus: "success",
        });
        return NextResponse.json({ message: "Free ticket order created" }, { status: 201 });
    } catch (error: any) {
        return NextResponse.json({ error: error.message || "Could not create ticket order" }, { status: 400 });
    }
}

export async function GET(req: Request) {
    await connectDB()

    try {
        const user = await getUserFromCookie()
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const { searchParams } = new URL(req.url)
        const reference = searchParams.get("reference")

        if (!reference) {
            return NextResponse.json({ error: "Reference missing" }, { status: 400 })
        }

        const ticketOrder = await TicketOrder.findOne({ reference })

        if (!ticketOrder) {
            return NextResponse.json({ error: "Ticket order not found" }, { status: 404 })
        }

        const isOrderOwner = ticketOrder.user.toString() === user.id;
        if (!isOrderOwner && !ROLE_GROUPS.ELEVATED.includes(user.role as any)) {
            const event = await Event.findById(ticketOrder.event).select("createdBy homeTeam awayTeam").lean() as any;
            if (!event) return NextResponse.json({ error: "Ticket event not found" }, { status: 404 });

            const isOrganizer = user.role === ROLES.ORGANIZER && event.createdBy?.toString() === user.id;
            const isTeamManager = user.role === ROLES.TEAM_MANAGER && await hasManagerAccessToTeams(user.id, [
                event.homeTeam?.toString(),
                event.awayTeam?.toString(),
            ]);
            if (!isOrganizer && !isTeamManager) {
                return NextResponse.json({ error: "Forbidden" }, { status: 403 });
            }
        }

        if (ticketOrder.paymentStatus !== "success") {
            return NextResponse.json({ error: "Payment has not been confirmed" }, { status: 402 });
        }

        const existingTickets = await Ticket.find({ "payment.reference": reference }).populate("event");
        if (ticketOrder.isGenerated || ticketOrder.generationStatus === "completed") {
            return NextResponse.json({ createdTickets: existingTickets }, { status: 200 });
        }

        // Claim a lease atomically. A stale lease can be retried after a process crash.
        const staleLease = new Date(Date.now() - 10 * 60 * 1000);
        const claimedOrder = await TicketOrder.findOneAndUpdate(
            {
                _id: ticketOrder._id,
                isGenerated: false,
                paymentStatus: "success",
                $or: [
                    { generationStatus: { $in: ["pending", "failed"] } },
                    { generationStatus: { $exists: false } },
                    { generationStatus: "processing", generationStartedAt: { $exists: false } },
                    { generationStatus: "processing", generationStartedAt: { $lt: staleLease } },
                ],
            },
            { $set: { generationStatus: "processing", generationStartedAt: new Date() } },
            { new: true }
        );

        if (!claimedOrder) {
            return NextResponse.json({ createdTickets: existingTickets, processing: true }, { status: 202 });
        }

        const userId = ticketOrder.user.toString();

        try {
            const result = await generateTickets({
                eventId: ticketOrder.event.toString(),
                userId,
                batches: ticketOrder.tickets,
                paymentReference: reference,
                batchId: reference,
                isPaid: true,
                generatedBy: "online-sale",
            });
            await TicketOrder.updateOne(
                { _id: ticketOrder._id, generationStatus: "processing" },
                { $set: { isGenerated: true, generationStatus: "completed" }, $unset: { generationStartedAt: 1 } }
            );
            return NextResponse.json({ createdTickets: result.tickets }, { status: 200 });
        } catch (generationError) {
            await TicketOrder.updateOne(
                { _id: ticketOrder._id, generationStatus: "processing" },
                { $set: { generationStatus: "failed" }, $unset: { generationStartedAt: 1 } }
            );
            throw generationError;
        }
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}