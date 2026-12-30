import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import axios from "axios";
import EventApplication from "@/models/EventApplication";
import User from "@/models/User";
import Event from "@/models/Event";
import Team from "@/models/Team";
import TicketOrder from "@/models/TicketOrder";
import { notifyOrganizerOfPayment } from "@/lib/notifications";
import { priceTicketBatches } from "@/services/ticketPricing";

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const reference = searchParams.get("reference");

        if (!reference) {
            return NextResponse.json({ error: "Reference missing" }, { status: 400 });
        }

        if (reference.startsWith('FREE-')) {
            return NextResponse.json(
                { status: 'success', type: 'ticket', message: 'Free order verified' },
                { status: 200 }
            );
        }

        const paystackRes = await axios.get(
            `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
            {
                headers: { Authorization: `Bearer ${process.env.PAYSTACK_API_KEY}` }
            }
        );

        const transaction = paystackRes.data.data;
        const metadata = transaction?.metadata || {};
        const paymentType = metadata?.type || "ticket";

        if (paymentType === "event_application" && transaction?.status === "success") {
            await connectDB();
            const pendingApplication = await EventApplication.findOne({
                event: metadata.eventId,
                user: metadata.userId,
                paymentRef: reference,
            });
            if (!pendingApplication) {
                return NextResponse.json({ error: "No application is associated with this payment" }, { status: 404 });
            }
            const applicationEvent = await Event.findById(metadata.eventId).select("applicationFee").lean() as any;
            const expectedFeeKobo = pendingApplication.expectedAmountKobo
                ?? Math.round((Number(applicationEvent?.applicationFee) || 0) * 100);
            if (transaction.currency !== "NGN" || expectedFeeKobo !== Number(transaction.amount)) {
                return NextResponse.json({ error: "Payment details do not match the application fee" }, { status: 409 });
            }

            Team.init();
            Event.init();
            const application = await EventApplication.findOneAndUpdate(
                {
                    event: metadata.eventId,
                    user: metadata.userId,
                    paymentRef: reference,
                    paymentStatus: { $ne: "paid" },
                },
                {
                    paymentStatus: "paid",
                    status: "pending_form",
                    amountPaid: transaction.amount / 100, // store actual Naira amount
                    expectedAmountKobo: expectedFeeKobo,
                },
                { new: true }
            ).populate({
                path: 'event',
                populate: [
                    { path: 'homeTeam', select: 'name logo' },
                    { path: 'awayTeam', select: 'name logo' }
                ]
            }).populate('user');

            if (application) {
                const event = application.event as any;
                const applicant = application.user as any;
                const organizer = await User.findById(event.createdBy);

                if (organizer) {
                    await notifyOrganizerOfPayment({
                        organizerEmail: organizer.email,
                        organizerName: organizer.firstName || (organizer as any).username || organizer.email,
                        organizerId: organizer._id.toString(),
                        eventTitle: event.title || `${event.homeTeam?.name || event.homeTeam} vs ${event.awayTeam?.name || event.awayTeam}` || 'Event',
                        applicantName: `${applicant.firstName} ${applicant.lastName}`,
                        amount: transaction.amount / 100
                    });
                }
            }
        }

        if (paymentType === "ticket" && transaction?.status === "success") {
            await connectDB();
            const order = await TicketOrder.findOne({ reference });
            if (!order) {
                return NextResponse.json({ error: "No ticket order is associated with this payment" }, { status: 404 });
            }
            const orderEvent = await Event.findById(order.event).lean() as any;
            if (!orderEvent) return NextResponse.json({ error: "Ticket event was not found" }, { status: 404 });
            const expectedAmountKobo = order.amountKobo ?? priceTicketBatches(
                orderEvent.ticketTypes || [],
                order.tickets as any[]
            ).totalKobo;
            const expectedCurrency = order.currency || "NGN";
            if (
                (metadata.eventId && String(order.event) !== String(metadata.eventId)) ||
                (metadata.userId && String(order.user) !== String(metadata.userId)) ||
                expectedCurrency !== transaction.currency ||
                expectedAmountKobo !== Number(transaction.amount)
            ) {
                return NextResponse.json({ error: "Payment details do not match the ticket order" }, { status: 409 });
            }

            await TicketOrder.updateOne(
                { _id: order._id, paymentStatus: { $ne: "success" } },
                { $set: {
                    paymentStatus: "success",
                    amountKobo: expectedAmountKobo,
                    currency: expectedCurrency,
                } }
            );
        }

        return NextResponse.json(
            {
                status: transaction.status,
                type: paymentType,
                message: paystackRes.data.message,
                metadata,
                eventId: metadata?.eventId,
                eventTitle: metadata?.eventTitle,
            },
            { status: 200 }
        );
    } catch (error: any) {
        console.error("Verify error:", error.message);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}
