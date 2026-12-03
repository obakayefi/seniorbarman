import { NextResponse } from "next/server";
import axios from "axios";
import { connectDB } from "@/lib/mongodb";
import Event from "@/models/Event";
import TicketOrder from "@/models/TicketOrder";
import { getUserFromCookie } from "@/lib/auth";
import { getBaseUrl } from "@/lib/utils";
import { priceTicketBatches } from "@/services/ticketPricing";
import type { PricedTicketBatch } from "@/services/ticketPricing";

export async function POST(req: Request) {
    try {
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const { eventId, tickets } = await req.json();
        if (!eventId || !Array.isArray(tickets)) {
            return NextResponse.json({ error: "Event and ticket selections are required" }, { status: 400 });
        }

        await connectDB();
        const event = await Event.findById(eventId).lean() as any;
        if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
        if (event.isEnded || event.isArchived) {
            return NextResponse.json({ error: "Ticket sales are not available for this event" }, { status: 400 });
        }

        let batches: PricedTicketBatch[];
        let totalKobo: number;
        try {
            ({ batches, totalKobo } = priceTicketBatches(event.ticketTypes || [], tickets));
        } catch (pricingError: any) {
            return NextResponse.json({ error: pricingError.message }, { status: 400 });
        }
        if (totalKobo <= 0) {
            return NextResponse.json({ error: "Free orders should use the free ticket flow" }, { status: 400 });
        }
        if (!user.email) return NextResponse.json({ error: "Your account needs an email address" }, { status: 400 });

        const secret = process.env.PAYSTACK_API_KEY;
        if (!secret) return NextResponse.json({ error: "Payment service is not configured" }, { status: 503 });

        const paystackResponse = await axios.post(
            "https://api.paystack.co/transaction/initialize",
            {
                email: user.email,
                amount: totalKobo,
                currency: "NGN",
                callback_url: `${getBaseUrl()}/verify`,
                channels: ["card", "bank", "ussd", "qr", "bank_transfer"],
                metadata: {
                    type: "ticket",
                    eventId: String(event._id),
                    userId: user.id,
                    eventTitle: event.title || `${event.homeTeam || ""} vs ${event.awayTeam || ""}`,
                },
            },
            { headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" } }
        );

        const transaction = paystackResponse.data?.data;
        if (!transaction?.reference || !transaction?.authorization_url) {
            throw new Error("Payment provider returned an incomplete checkout response");
        }

        // Persist the authoritative order before giving the customer the checkout URL.
        await TicketOrder.create({
            tickets: batches,
            event: event._id,
            user: user.id,
            reference: transaction.reference,
            amountKobo: totalKobo,
            currency: "NGN",
            paymentStatus: "pending",
        });

        return NextResponse.json({
            message: "Payment initialized successfully",
            redirectTo: transaction.authorization_url,
            reference: transaction.reference,
        });
    } catch (error: any) {
        console.error("Payment initialization failed:", error.message);
        return NextResponse.json({ error: error.message || "Payment initialization failed" }, { status: 500 });
    }
}

export async function GET() {
    return NextResponse.json({ status: "OK" });
}
