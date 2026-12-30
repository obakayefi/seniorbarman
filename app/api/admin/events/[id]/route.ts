import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Event from "@/models/Event";
import Ticket from "@/models/Ticket";
import TicketOrder from "@/models/TicketOrder";
import EventApplication from "@/models/EventApplication";
import User from "@/models/User";
import PayoutRequest from "@/models/PayoutRequest";
import { getEventRevenue } from "@/lib/eventRevenue";
import { getUserFromCookie } from "@/lib/auth";
import { ROLES, ROLE_GROUPS } from "@/lib/roles";
import { hasManagerAccessToTeams } from "@/services/teamService";
import { populateTeamsForEvents } from "@/lib/populateEventTeams";
import {
    isAttendeeTicket,
    isPaidSoldTicket,
    isPreGeneratedTicket,
    normalizeLeanTicket,
    summarizePaidTickets,
} from "@/lib/ticketSales";
import { summarizePaidOrderRevenue, summarizeUngeneratedPaidOrders } from "@/lib/ticketOrderMetrics";

export const dynamic = 'force-dynamic';

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        await connectDB();
        const user = await getUserFromCookie();

        // Explicitly reference User to prevent tree-shaking
        if (User) {
            console.log("User model registered: ", User.modelName);
        }

        if (!user || !ROLE_GROUPS.CAN_CREATE_EVENT.includes(user.role as any)) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { id } = await params;

        // Fetch event details with creator info
        const rawEvent = await Event.findById(id).populate('createdBy', 'firstName lastName email').lean() as any;
        if (!rawEvent) {
            return NextResponse.json({ error: "Event not found" }, { status: 404 });
        }
        const event = await populateTeamsForEvents(rawEvent);

        // Check creator ID (handling both populated object or ObjectId)
        const creatorId = event.createdBy?._id?.toString() || event.createdBy?.toString();

        // Restrict organizers and team managers to their own/managed events
        if (user.role === ROLES.ORGANIZER && creatorId !== user.id) {
            return NextResponse.json({ error: "Forbidden: You can only view events you created" }, { status: 403 });
        }

        if (user.role === ROLES.TEAM_MANAGER) {
            const isCreator = creatorId === user.id;
            const isManagerOfTeams = await hasManagerAccessToTeams(user.id, [event.homeTeam?._id?.toString(), event.awayTeam?._id?.toString()]);
            if (!isCreator && !isManagerOfTeams) {
                return NextResponse.json({ error: "Forbidden: You can only view events for your managed teams" }, { status: 403 });
            }
        }

        // Fetch all event tickets once so we can separate:
        // - paidTickets: confirmed revenue-bearing sold tickets (for sales breakdown)
        // - attendeeTickets: all active attendees (paid, free, granted, and scanned gate tickets)
        // - tickets: all confirmed tickets with normalized `stand`/`price` for printable stock tools
        const [rawEventTickets, allEventOrders] = await Promise.all([
            Ticket.find({ event: id })
                .populate('createdBy', 'firstName lastName email')
                .sort({ createdAt: -1 })
                .lean(),
            TicketOrder.find({ event: id })
                .select('tickets paymentStatus amountKobo currency reference isGenerated generationStatus')
                .lean(),
        ]);

        const successfulOrders = allEventOrders.filter((o: any) => o.paymentStatus === 'success');
        const nonPaidOrderReferences = new Set<string>(
            allEventOrders
                .filter((o: any) => o.paymentStatus !== 'success' && o.reference)
                .map((o: any) => String(o.reference))
        );

        const normalizedTickets = rawEventTickets.map(normalizeLeanTicket);
        const confirmedTickets = normalizedTickets.filter((t) => t.payment?.status === 'success');
        const paidTickets = confirmedTickets.filter((t) => isPaidSoldTicket(t, nonPaidOrderReferences));
        const attendeeTickets = confirmedTickets.filter((t) => isAttendeeTicket(t, nonPaidOrderReferences));
        const preGeneratedStockCount = confirmedTickets.filter(isPreGeneratedTicket).length;

        const paidTicketStats = summarizePaidTickets(paidTickets);
        const paidOrderRevenue = summarizePaidOrderRevenue(successfulOrders);
        const ungeneratedStats = summarizeUngeneratedPaidOrders(successfulOrders);
        const { totalTicketsSold: successfulSoldCount } = paidTicketStats;

        const attendeeCount = attendeeTickets.length;
        const checkedInCount = attendeeTickets.filter((t) => Boolean(t.isInside)).length;
        const checkedOutCount = attendeeTickets.filter(
            (t) => !t.isInside && Array.isArray(t.checkInLogs) && t.checkInLogs.length > 0
        ).length;

        const stats = {
            totalTickets: successfulSoldCount,
            totalGeneratedTickets: rawEventTickets.length,
            preGeneratedStockCount,
            successfulSoldCount,
            issuedPaidTicketRevenue: paidTicketStats.totalPaidRevenue,
            ungeneratedPaidOrdersCount: ungeneratedStats.ungeneratedPaidOrdersCount,
            ungeneratedPaidPassesCount: ungeneratedStats.ungeneratedPaidPassesCount,
            ungeneratedPaidRevenue: ungeneratedStats.ungeneratedPaidRevenue,
            attendeeCount,
            totalRevenue: paidOrderRevenue.totalPaidRevenue,
            totalRevenueEstimated: paidOrderRevenue.estimated,
            checkedInCount,
            checkedOutCount,
            checkInRate: attendeeCount > 0
                ? Math.min(100, (checkedInCount / attendeeCount) * 100)
                : 0,
            categoryBreakdown: paidTicketStats.tierBreakdown.map(({ name, qtySold, totalRevenue }) => ({
                name,
                count: qtySold,
                revenue: totalRevenue,
            }))
        };

        // ── Application revenue stats (only relevant for events with applicationFee) ──
        let appStats = null;
        if (event.requiresApplication) {
            const applications = await EventApplication.find({ event: id })
                .populate('user', 'firstName lastName email createdAt')
                .sort({ createdAt: -1 })
                .lean() as any[];

            // Force cast to number to avoid NaN/string concat bugs
            const applicationFee = Number(event.applicationFee) || 0;
            const legacyFeeKobo = Math.round(applicationFee * 100);
            const paidApps = applications.filter((a: any) => a.paymentStatus === 'paid');
            const freeApps = applications.filter((a: any) => a.paymentStatus === 'free');
            const unpaidApps = applications.filter((a: any) => a.paymentStatus === 'unpaid');

            // Align with lib/eventRevenue.ts: prefer expectedAmountKobo, then amountPaid, then legacy applicationFee.
            const applicationRevenue = paidApps.reduce((sumKobo: number, a: any) => {
                const expectedKobo = Number(a.expectedAmountKobo);
                if (Number.isSafeInteger(expectedKobo) && expectedKobo >= 0) return sumKobo + expectedKobo;
                const amountPaid = Number(a.amountPaid) || 0;
                return sumKobo + (amountPaid > 0 ? Math.round(amountPaid * 100) : legacyFeeKobo);
            }, 0) / 100;

            appStats = {
                totalApplications: applications.length,
                paidCount: paidApps.length,
                freeCount: freeApps.length,
                unpaidCount: unpaidApps.length,
                applicationFee,
                applicationRevenue,
                // Pass through applications for the table
                applications,
            };
        }

        const financials = await getEventRevenue(id);
        const [paidOutRows, pendingPayoutRequest] = await Promise.all([
            PayoutRequest.aggregate([
                { $match: { event: rawEvent._id, status: 'paid' } },
                { $group: { _id: null, total: { $sum: '$requestedAmount' } } },
            ]),
            PayoutRequest.findOne({ event: rawEvent._id, status: 'pending' }).select('_id requestedAmount createdAt'),
        ]);
        const paidOut = paidOutRows[0]?.total || 0;

        return NextResponse.json({
            success: true,
            event,
            tickets: confirmedTickets,
            attendeeTickets,
            stats,
            appStats,
            financials: {
                ...financials,
                paidOut,
                outstanding: Math.max(0, financials.organizerShare - paidOut),
                pendingPayoutRequest,
            },
        }, { status: 200 });

    } catch (error: any) {
        console.error("Event detail fetch error:", error);
        return NextResponse.json(
            { error: "Failed to fetch event statistics: " + error.message },
            { status: 500 }
        );
    }
}

