import crypto from 'crypto'
import { NextResponse } from 'next/server'
import axios from 'axios'
import Ticket from '@/models/Ticket'
import { connectDB } from '@/lib/mongodb'
import EventApplication from '@/models/EventApplication'
import User from '@/models/User'
import EventModel from '@/models/Event'
import Team from '@/models/Team'
import TicketOrder from '@/models/TicketOrder'
import mongoose from 'mongoose'
import { priceTicketBatches } from '@/services/ticketPricing'

export async function POST(req: Request) {
    await connectDB();
    Team.init();
    EventModel.init();

    const secret = process.env.PAYSTACK_API_KEY
    if (!secret) return NextResponse.json({ error: "Payment webhook is not configured" }, { status: 503 })
    const rawBody = await req.text()
    const signature = crypto.createHmac("sha512", secret).update(rawBody).digest("hex")
    const receivedSignature = req.headers.get("x-paystack-signature") || ""
    const validSignature = receivedSignature.length === signature.length
        && crypto.timingSafeEqual(Buffer.from(receivedSignature), Buffer.from(signature))
    if (!validSignature) {
        return NextResponse.json({error: "Invalid signature"}, { status: 401 })
    }

    const event = JSON.parse(rawBody) 
    if (event.event === "charge.success") {
        const data = event.data

        const verifyRes = await axios.get(`https://api.paystack.co/transaction/verify/${encodeURIComponent(data.reference)}`,
            { headers: { Authorization: `Bearer ${secret}` } }
        )

        const verified = verifyRes.data.data
        if (verified.status === "success") {
            const metadata = verified.metadata

            if (metadata?.type === "ticket") {
                const order = await TicketOrder.findOne({ reference: data.reference });
                if (order) {
                    const orderEvent = await EventModel.findById(order.event).lean() as any;
                    const expectedAmount = order.amountKobo ?? (orderEvent
                        ? priceTicketBatches(orderEvent.ticketTypes || [], order.tickets as any[]).totalKobo
                        : -1);
                    const matchesOrder = Boolean(orderEvent)
                        && (!metadata.eventId || String(order.event) === String(metadata.eventId))
                        && (!metadata.userId || String(order.user) === String(metadata.userId))
                        && (order.currency || "NGN") === verified.currency
                        && expectedAmount === Number(verified.amount);

                    if (!matchesOrder) {
                        console.error("Paystack ticket webhook did not match the stored order", data.reference);
                    } else {
                        await TicketOrder.updateOne(
                            { _id: order._id, paymentStatus: { $ne: "success" } },
                            { $set: { paymentStatus: "success", amountKobo: expectedAmount, currency: verified.currency } }
                        );
                    }
                }
            }

            // Handle event application fee payment
            if (metadata?.type === "event_application") {
                const pendingApplication = await EventApplication.findOne({
                    event: metadata.eventId,
                    user: metadata.userId,
                    paymentRef: data.reference,
                });
                const applicationEvent = await EventModel.findById(metadata.eventId).select("applicationFee").lean() as any;
                const expectedFeeKobo = pendingApplication?.expectedAmountKobo
                    ?? Math.round((Number(applicationEvent?.applicationFee) || 0) * 100);
                if (
                    !pendingApplication ||
                    verified.currency !== "NGN" ||
                    expectedFeeKobo !== Number(verified.amount)
                ) {
                    console.error("Paystack application webhook did not match the stored application", data.reference);
                    return NextResponse.json({ received: true });
                }

                const application = await EventApplication.findOneAndUpdate(
                    {
                        event: metadata.eventId,
                        user: metadata.userId,
                        paymentRef: data.reference,
                        paymentStatus: { $ne: "paid" },
                    },
                    {
                        paymentStatus: "paid",
                        status: "pending_form",
                        amountPaid: Number(verified.amount) / 100,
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
                    const organizer = await mongoose.model("User").findById(event.createdBy);

                    if (organizer) {
                        const { notifyOrganizerOfPayment } = await import('@/lib/notifications');
                        await notifyOrganizerOfPayment({
                            organizerEmail: organizer.email,
                            organizerName: organizer.firstName || organizer.username,
                            organizerId: organizer._id.toString(),
                            eventTitle: event.title || `${event.homeTeam?.name || event.homeTeam} vs ${event.awayTeam?.name || event.awayTeam}` || 'Event',
                            applicantName: `${applicant.firstName} ${applicant.lastName}`,
                            amount: verified.amount / 100
                        });
                    }
                }
            }
        }
    }

    return NextResponse.json({ received: true })
}