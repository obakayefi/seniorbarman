import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Booking from "@/models/Booking"
import Event from "@/models/Event"

export async function POST(req: Request) {
    try {
        await connectDB();
        const { name, email, message, eventID } = await req.json()
        if (
            typeof name !== "string" || name.trim().length < 2 || name.length > 120 ||
            typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
            typeof eventID !== "string" ||
            (message !== undefined && (typeof message !== "string" || message.length > 2000))
        ) {
            return NextResponse.json({ error: "Enter a valid name, email, event, and message" }, { status: 400 });
        }

        const event = await Event.findById(eventID)
        if (!event) return NextResponse.json(
            {
                error: "Event not found",
            },
            {
                status: 404
            })

        const booking = await Booking.create({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            message: typeof message === "string" ? message.trim() : "",
            eventID: event._id,
        });
        const { notifyAdminOfBooking } = await import("@/lib/notifications");
        const emailSent = await notifyAdminOfBooking({
            name: booking.name,
            email: booking.email,
            eventTitle: event.title || "Event",
            message: booking.message,
        });
        return NextResponse.json({ success: true, booking, emailSent }, { status: 201 });

    } catch (error: any) {
        console.error(error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
