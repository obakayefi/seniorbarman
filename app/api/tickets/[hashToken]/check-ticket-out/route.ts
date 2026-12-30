import { NextResponse } from 'next/server'
import { connectDB } from "@/lib/mongodb";
import Ticket from "@/models/Ticket";
import User from "@/models/User";
import Event from "@/models/Event";
import { PrepareEventStats } from "@/lib/utils";
import { redis, scanStats, batchPublisher } from "@/lib/redis";
import { getUserFromCookie } from "@/lib/auth";
import { isScannerGated, getScannerGateError } from "@/lib/scannerGate";
import { canOperateEventScanner } from "@/lib/scannerAccess";
import { canAdmitTicket, ticketAccessError } from "@/lib/ticketAccess";

type Params = {
    params: Promise<{ hashToken: string }>
}

export async function POST(req: Request, { params }: Params) {
    try {
        // Scanner gate: if SUBSCRIBED is not enabled, scanner operations are disabled
        if (isScannerGated()) {
            return NextResponse.json(
                { error: getScannerGateError() },
                { status: 500 }
            );
        }

        await connectDB()
        User.init(); // Prevents Next.js 15 from tree-shaking the User model before .populate()

        const { hashToken } = await params
        const body = await req.json().catch(() => ({}));
        const { eventId } = body;

        const user = await getUserFromCookie();

        if (!hashToken) {
            return NextResponse.json(
                { error: "Invalid hash token" },
                { status: 400 }
            )
        }

        let ticket = await Ticket.findOne({ checkInToken: hashToken }).populate({ path: "event", populate: [{ path: "homeTeam" }, { path: "awayTeam" }] }).populate("createdBy").populate("voidedBy", "firstName lastName")

        if (!ticket) {
            return NextResponse.json(
                { error: "Ticket not found" },
                { status: 404 }
            );
        }

        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const eventRecord = await Event.findById(ticket.event?._id || ticket.event).lean() as any;
        if (!eventRecord) return NextResponse.json({ error: "Ticket event no longer exists" }, { status: 404 });
        if (!await canOperateEventScanner(user, eventRecord, "validate_tickets")) {
            return NextResponse.json({ error: "Not authorized to validate tickets for this event" }, { status: 403 });
        }

        // Validate the selected event before returning any ticket state.
        if (!eventId || ticket.event?._id?.toString() !== eventId) {
            return NextResponse.json(
                { error: "Event Mismatch", details: { message: "This ticket is registered for a different event.", ticketStatus: "Invalid Event", ticket } },
                { status: 400 }
            );
        }

        if (!canAdmitTicket(ticket)) {
            return NextResponse.json({ error: ticketAccessError(ticket), details: { message: ticketAccessError(ticket) } }, { status: 400 });
        }

        const gateAction = {
            action: "exit",
            method: "QR Code",
            time: new Date(),
            location: "Gate 1",
            performedBy: user?.id
        }

        //  console.log({hashToken, gateAction})

        // Validation: Cannot check out if not checked in
        if (!ticket.isInside) {
            return NextResponse.json(
                {
                    error: "Cannot check out - User not checked in",
                    details: {
                        message: "This ticket holder was never checked into the venue.",
                        suggestion: "Verify the ticket status. If this is an error, contact support or void the ticket.",
                        ticketStatus: "Not Inside",
                        canVoid: true,
                        ticket: ticket
                    }
                },
                { status: 400 }
            );
        }

        const updatedTicket = await Ticket.findOneAndUpdate(
            { _id: ticket._id, isInside: true, isVoided: { $ne: true } },
            { $set: { isInside: false }, $push: { checkInLogs: gateAction } },
            { new: true }
        ).populate({ path: "event", populate: [{ path: "homeTeam" }, { path: "awayTeam" }] }).populate("createdBy");
        if (!updatedTicket) {
            return NextResponse.json({ error: "Ticket changed during scan. Rescan to refresh its status." }, { status: 409 });
        }
        ticket = updatedTicket;

        // Use atomic Redis counters instead of fetching all tickets
        const stand = ticket.stand || "General";
        await scanStats.incrementCheckOut(ticket.event._id.toString(), stand);

        // Get fast stats from Redis (fallback to PrepareEventStats if needed)
        let eventTicketStats: any;
        const redisStats = await scanStats.getStats(ticket.event._id.toString());
        if (redisStats) {
            // Convert Redis stats to PrepareEventStats format
            const standBreakdown: Record<string, { inside: number; outside: number; total: number }> = {};
            for (const [standName, data] of Object.entries(redisStats.standBreakdown)) {
                const inside = data.checkIns - data.checkOuts;
                standBreakdown[standName] = {
                    inside: Math.max(0, inside),
                    outside: Math.max(0, data.checkOuts),
                    total: data.checkIns
                };
            }
            eventTicketStats = {
                totalPeopleInside: redisStats.inside,
                totalPeopleOutside: redisStats.checkOuts,
                totalTicketsBought: redisStats.checkIns + redisStats.checkOuts,
                totalPeopleCheckedIn: redisStats.checkIns,
                standBreakdown
            };
        } else {
            // Fallback: compute from DB
            const ticketsForEvent = await Ticket.find({ event: ticket.event });
            eventTicketStats = PrepareEventStats(ticketsForEvent);
        }

        const payload = {
            type: "new_scan",
            eventId: ticket.event._id.toString(),
            scan: {
                time: new Date().toLocaleTimeString(),
                userName: ticket.createdBy?.firstName || "Unknown User",
                stand: ticket.stand || "General",
                status: "OUT",
                success: true
            },
            eventTicketStats
        };

        try {
            // Use batch publisher for better throughput
            await batchPublisher.publish(`event_update:${ticket.event._id.toString()}`, JSON.stringify(payload));
        } catch (pubErr: any) {
             console.error("Non-fatal: Failed to broadcast check-out to Live Dashboard", pubErr);
             await import('@/lib/errorLogger').then(m => m.logSilentError(
                 "Redis Broadcast Failure (Check-Out)",
                 pubErr.message,
                 "/api/tickets/[hash]/check-ticket-out",
                 pubErr.stack
             ));
        }

        return NextResponse.json(
            {
                message: "Checking User Out",
                result: { ticket: ticket, eventTicketStats }
            },
            { status: 200 }
        )
    } catch (e: any) {
        return NextResponse.json(
            { error: "Error checking user out" }
        )
    }
}

