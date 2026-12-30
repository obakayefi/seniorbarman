import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import TicketOrder from "@/models/TicketOrder";
import Ticket from "@/models/Ticket";
import Event from "@/models/Event";
import Team from "@/models/Team";
import User from "@/models/User";
import { getUserFromCookie } from "@/lib/auth";
import { ROLES, ROLE_GROUPS } from "@/lib/roles";
import { hasManagerAccessToTeams } from "@/services/teamService";
import { populateTeamsForEvents } from "@/lib/populateEventTeams";
import { parseOrderTickets, summarizePaidOrderRevenue, summarizeUngeneratedPaidOrders } from "@/lib/ticketOrderMetrics";
import { paidTicketQuery, summarizePaidTickets } from "@/lib/ticketSales";

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        await connectDB();
        Team.init();
        Event.init();

        const user = await getUserFromCookie();
        if (!user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
        if (!ROLE_GROUPS.CAN_CREATE_EVENT.includes(user.role as any)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const event = await Event.findById(id).lean();
        if (!event) {
            return NextResponse.json({ error: "Event not found" }, { status: 404 });
        }

        // Check permissions for organizer and team_manager
        if (user.role === ROLES.ORGANIZER && event.createdBy?.toString() !== user.id) {
            return NextResponse.json(
                { error: "Forbidden: You can only view orders for events you created" },
                { status: 403 }
            );
        }

        if (user.role === ROLES.TEAM_MANAGER) {
            const isCreator = event.createdBy?.toString() === user.id;
            const isManagerOfTeams = await hasManagerAccessToTeams(user.id, [
                event.homeTeam?.toString(),
                event.awayTeam?.toString()
            ]);
            if (!isCreator && !isManagerOfTeams) {
                return NextResponse.json(
                    { error: "Forbidden: You can only view orders for your managed teams" },
                    { status: 403 }
                );
            }
        }

        await populateTeamsForEvents([event]);

        const url = new URL(req.url);
        const requestedStatus = url.searchParams.get("status") || "all";
        const status = ["all", "success", "pending", "failed"].includes(requestedStatus)
            ? requestedStatus
            : "all";
        const search = (url.searchParams.get("search") || "").trim().slice(0, 100);
        const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
        const allowedLimits = [5, 10, 20, 50];
        const requestedLimit = Number.parseInt(url.searchParams.get("limit") || "10", 10);
        const limit = allowedLimits.includes(requestedLimit) ? requestedLimit : 10;

        const orderQuery: Record<string, any> = { event: id };
        if (status === "success" || status === "failed") orderQuery.paymentStatus = status;
        else if (status === "pending") orderQuery.paymentStatus = { $nin: ["success", "failed"] };
        if (search) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const termRegexes = search.split(/\s+/).map((term) => new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
            const matchingUsers = await User.find({
                $and: termRegexes.map((regex) => ({
                    $or: [{ firstName: regex }, { lastName: regex }, { email: regex }],
                })),
            }).select("_id").lean();
            orderQuery.$or = [
                { reference: new RegExp(escaped, "i") },
                { user: { $in: matchingUsers.map((matchedUser: any) => matchedUser._id) } },
            ];
        }

        const filteredTotal = await TicketOrder.countDocuments(orderQuery);
        const totalPages = Math.ceil(filteredTotal / limit) || 1;
        const effectivePage = Math.min(page, totalPages);
        const [orders, statusRows] = await Promise.all([
            TicketOrder.find(orderQuery)
                .populate("user", "firstName lastName email")
                .sort({ createdAt: -1 })
                .skip((effectivePage - 1) * limit)
                .limit(limit)
                .lean(),
            TicketOrder.aggregate([
                { $match: { event: event._id } },
                { $group: { _id: "$paymentStatus", count: { $sum: 1 } } },
            ]),
        ]);

        // Calculate payment attempt counts and paid metrics from shared summary logic.
        const statusCounts = { all: 0, success: 0, pending: 0, failed: 0 };
        statusRows.forEach((row: any) => {
            const key: "success" | "failed" | "pending" = row._id === "success" || row._id === "failed" ? row._id : "pending";
            statusCounts[key] += row.count;
            statusCounts.all += row.count;
        });

        orders.forEach((order: any) => {
            const status = order.paymentStatus || "pending";
            const items = parseOrderTickets(order.tickets);
            const hasLinePrices = items.every((item: any) => !item.priceMissing && Number.isFinite(Number(item.price)) && Number(item.price) >= 0);
            const calculatedAmount = hasLinePrices ? items.reduce((sum: number, item: any) => {
                return sum + (Number(item.quantity) || 0) * (Number(item.price) || 0);
            }, 0) : null;
            const verifiedAmountKobo = Number(order.amountKobo);
            const hasVerifiedAmount = status === "success"
                && (!order.currency || order.currency === "NGN")
                && Number.isSafeInteger(verifiedAmountKobo)
                && verifiedAmountKobo >= 0;
            const isFreeOrder = hasVerifiedAmount && verifiedAmountKobo === 0;

            // Prefer the verified Paystack amount for completed payments.
            order.parsedTickets = items;
            order.totalAmount = hasVerifiedAmount ? verifiedAmountKobo / 100 : calculatedAmount;
            order.totalAmountIsEstimated = status === "success" && !hasVerifiedAmount;
            order.isFreeOrder = isFreeOrder;
            order.totalAmountSource = isFreeOrder ? "free"
                : hasVerifiedAmount ? "verified"
                    : status === "success" ? "estimated"
                        : calculatedAmount == null ? "unavailable" : "expected";
        });

        const [rawPaidTickets, allEventOrders] = await Promise.all([
            Ticket.find(paidTicketQuery(id))
                .select('ticketType.price ticketType.name comboGroupId isInside payment.reference')
                .lean(),
            TicketOrder.find({ event: id })
                .select('tickets paymentStatus amountKobo currency reference isGenerated generationStatus')
                .lean(),
        ]);
        const paidOrders = allEventOrders.filter((o: any) => o.paymentStatus === 'success');
        const nonPaidOrderReferences = new Set<string>(
            allEventOrders
                .filter((o: any) => o.paymentStatus !== 'success' && o.reference)
                .map((o: any) => String(o.reference))
        );
        const paidTickets = rawPaidTickets.filter(
            (t: any) => !nonPaidOrderReferences.has(String(t.payment?.reference || ''))
        );
        const { totalTicketsSold, tierBreakdown } = summarizePaidTickets(paidTickets);
        const paidOrderRevenue = summarizePaidOrderRevenue(paidOrders);
        const ungeneratedStats = summarizeUngeneratedPaidOrders(paidOrders);

        return NextResponse.json({
            success: true,
            event,
            summary: {
                totalOrders: statusCounts.all,
                successfulOrders: statusCounts.success,
                pendingOrders: statusCounts.pending,
                failedOrders: statusCounts.failed,
                totalTicketsSold,
                totalPaidRevenue: paidOrderRevenue.totalPaidRevenue,
                totalPaidRevenueEstimated: paidOrderRevenue.estimated,
                ungeneratedPaidOrdersCount: ungeneratedStats.ungeneratedPaidOrdersCount,
                ungeneratedPaidPassesCount: ungeneratedStats.ungeneratedPaidPassesCount,
                ungeneratedPaidRevenue: ungeneratedStats.ungeneratedPaidRevenue,
                tierBreakdown
            },
            statusCounts,
            pagination: {
                total: filteredTotal,
                page: effectivePage,
                limit,
                totalPages,
                hasNextPage: effectivePage < totalPages,
                hasPrevPage: effectivePage > 1,
            },
            orders
        }, { status: 200 });

    } catch (error: any) {
        console.error("Fetch event orders error:", error);
        return NextResponse.json(
            { error: "Failed to fetch event ticket orders", details: error.message },
            { status: 500 }
        );
    }
}
