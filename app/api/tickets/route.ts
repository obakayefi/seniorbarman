import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Event from "@/models/Event";
import Ticket from "@/models/Ticket";
import TicketOrder from "@/models/TicketOrder";
import mongoose from "mongoose";
import { getUserFromCookie } from "@/lib/auth";
import { redis } from "@/lib/redis";
import { populateTeamsForEvents } from "@/lib/populateEventTeams";
import { generateTickets } from "@/services/ticketService";
import { priceTicketBatches } from "@/services/ticketPricing";

export async function GET(req: Request) {
    try {
        await connectDB();
        const user = await getUserFromCookie();
        if (!user?.id || !mongoose.Types.ObjectId.isValid(user.id)) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const requestedType = searchParams.get("type");
        const eventType = requestedType === "event" || requestedType === "sports" ? requestedType : null;
        const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
        const limit = Math.min(20, Math.max(1, Number.parseInt(searchParams.get("limit") || "4", 10) || 4));
        const userObjectId = new mongoose.Types.ObjectId(user.id);

        // Group ticket counts, merge unfinished orders, join only their events,
        // and paginate in MongoDB before returning any card data to the client.
        const pipeline: any[] = [
            { $match: { createdBy: userObjectId, event: { $ne: null } } },
            {
                $group: {
                    _id: {
                        event: "$event",
                        name: { $ifNull: ["$ticketType.name", { $ifNull: ["$stand", "Regular"] }] },
                    },
                    value: { $sum: 1 },
                },
            },
            {
                $group: {
                    _id: "$_id.event",
                    transformedSummary: { $push: { name: "$_id.name", value: "$value" } },
                },
            },
            { $project: { _id: 0, eventId: "$_id", transformedSummary: 1, hasPendingOrders: { $literal: false } } },
            {
                $unionWith: {
                    coll: TicketOrder.collection.name,
                    pipeline: [
                        { $match: { user: userObjectId, isGenerated: false } },
                        { $group: { _id: "$event" } },
                        {
                            $project: {
                                _id: 0,
                                eventId: "$_id",
                                transformedSummary: { $literal: [] },
                                hasPendingOrders: { $literal: true },
                            },
                        },
                    ],
                },
            },
            {
                $group: {
                    _id: "$eventId",
                    summaryParts: { $push: "$transformedSummary" },
                    hasPendingOrders: { $max: "$hasPendingOrders" },
                },
            },
            {
                $addFields: {
                    transformedSummary: {
                        $reduce: {
                            input: "$summaryParts",
                            initialValue: [],
                            in: { $concatArrays: ["$$value", "$$this"] },
                        },
                    },
                },
            },
            {
                $lookup: {
                    from: Event.collection.name,
                    let: { eventId: "$_id" },
                    pipeline: [
                        { $match: { $expr: { $eq: ["$_id", "$$eventId"] } } },
                        { $project: { type: 1, title: 1, homeTeam: 1, awayTeam: 1, date: 1, venue: 1, image: 1, createdAt: 1 } },
                    ],
                    as: "event",
                },
            },
            { $unwind: { path: "$event", preserveNullAndEmptyArrays: true } },
            {
                $addFields: {
                    type: { $ifNull: ["$event.type", "event"] },
                    title: { $ifNull: ["$event.title", "Deleted Event"] },
                    isOrphaned: { $eq: [{ $ifNull: ["$event._id", null] }, null] },
                    date: "$event.date",
                    venue: "$event.venue",
                    image: "$event.image",
                    createdAt: "$event.createdAt",
                    homeTeam: "$event.homeTeam",
                    awayTeam: "$event.awayTeam",
                },
            },
        ];
        if (eventType) pipeline.push({ $match: { type: eventType } });
        pipeline.push({
            $facet: {
                metadata: [{ $count: "total" }],
                data: [
                    { $sort: { createdAt: -1, date: -1 } },
                    { $skip: (page - 1) * limit },
                    { $limit: limit },
                    {
                        $project: {
                            _id: "$_id",
                            type: 1,
                            title: 1,
                            isOrphaned: 1,
                            transformedSummary: 1,
                            hasPendingOrders: 1,
                            date: 1,
                            venue: 1,
                            image: 1,
                            createdAt: 1,
                            homeTeam: 1,
                            awayTeam: 1,
                        },
                    },
                ],
            },
        });

        const [result] = await Ticket.aggregate(pipeline);
        const total = result?.metadata?.[0]?.total || 0;
        const paginatedTickets = await populateTeamsForEvents(result?.data || []);
        const totalPages = Math.ceil(total / limit);

        return NextResponse.json({
            message: total ? "tickets fetched successfully" : "No tickets found for this user",
            tickets: paginatedTickets,
            pagination: { page, limit, total, totalPages },
        }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error: any) {
        console.error("Error fetching ticket summaries:", error);
        return NextResponse.json(
            { error: "Failed to fetch tickets" },
            { status: 500 }
        );
    }
}


export async function PrintTickets(data: any, eventId: string, isPaid: boolean, userIdOverride?: string, reference?: string) {
    const userId = userIdOverride || (await getUserFromCookie())?.id;
    if (!userId) throw new Error("User ID is required to print tickets");

    const result = await generateTickets({
        eventId,
        userId,
        batches: data,
        paymentReference: reference,
        isPaid,
        generatedBy: 'online-sale'
    });

    return result.tickets;
}

export async function POST(req: Request) {
    try {
        await connectDB();
        const data = await req.json();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const event = await Event.findById(data.eventId).lean() as any;
        if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
        if (event.isEnded || event.isArchived) {
            return NextResponse.json({ error: "Ticket sales are not available for this event" }, { status: 400 });
        }
        const { batches, totalKobo } = priceTicketBatches(event.ticketTypes || [], data.ticketsToPurchase);
        if (totalKobo !== 0) {
            return NextResponse.json({ error: "Paid tickets must be issued after payment verification" }, { status: 400 });
        }

        let totalTickets = 0;
        batches.forEach((ticket) => {
            totalTickets += (ticket.quantity || 0);
        });

        if (totalTickets > 400) {
            return NextResponse.json({
                message: "Bulk Tickets Order exceeds maximum limit"
            }, { status: 400 });
        }

        const result = await generateTickets({
            eventId: data.eventId,
            userId: user.id,
            batches,
            isPaid: true,
            generatedBy: 'online-sale'
        });

        return NextResponse.json({
            message: "Ticket created successfully",
            tickets: result.tickets
        }, { status: 200 });
    } catch (error: any) {
        return NextResponse.json(
            { error: "Failed to create ticket: " + error.message },
            { status: 500 }
        );
    }
}

export async function DELETE(req: Request) {
    try {
        await connectDB();
        const user = await getUserFromCookie();

        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const eventId = searchParams.get("eventId");

        if (!eventId) {
            return NextResponse.json({ error: "Event ID is required" }, { status: 400 });
        }

        const result = await Ticket.deleteMany({
            event: eventId,
            createdBy: user.id
        });

        try {
            await Promise.all([
                redis.del(`user_event_tickets:${user.id}:${eventId}`),
                redis.del(`TICKETS_${user.id}`)
            ]);
        } catch (cacheErr) {
            console.error("[Delete Event Tickets] Redis cache invalidation error:", cacheErr);
        }

        return NextResponse.json({
            success: true,
            message: `Deleted ${result.deletedCount} tickets successfully.`,
            deletedCount: result.deletedCount
        });

    } catch (error: any) {
        return NextResponse.json(
            { error: "Failed to delete tickets: " + error.message },
            { status: 500 }
        );
    }
}
