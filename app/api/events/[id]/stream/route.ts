import { NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { connectDB } from "@/lib/mongodb";
import { getUserFromCookie } from "@/lib/auth";
import Event from "@/models/Event";
import { canOperateEventScanner } from "@/lib/scannerAccess";

export const dynamic = 'force-dynamic';

export async function GET(
    req: Request,
    context: { params: Promise<{ id: string }> }
) {
    const { id } = await context.params;
    await connectDB();
    const user = await getUserFromCookie();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const event = await Event.findById(id).lean() as any;
    if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
    if (!await canOperateEventScanner(user, event, "view_real_time_stats")) {
        return NextResponse.json({ error: "You do not have permission to view live event statistics" }, { status: 403 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        async start(controller) {
            // Create a dedicated Redis subscriber connection for this stream
            const subscriber = new Redis({
                url: process.env.UPSTASH_REDIS_URL!,
                token: process.env.UPSTASH_REDIS_TOKEN!,
            });

            // Subscribe to the specific event's channel using Upstash's pub/sub
            const channel = `event_update:${id}`;
            const sub = subscriber.subscribe<string>([channel]);
            sub.on("message", (event) => {
                // event.message is the JSON string broadcast by the webhook
                controller.enqueue(
                    encoder.encode(`data: ${event.message}\n\n`)
                );
            });

            // Send initial connection message
            controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "connected", eventId: id })}\n\n`)
            );

            // Cleanup on close
            req.signal.addEventListener("abort", () => {
                sub.unsubscribe([channel]);
                controller.close();
            });
        },
    });

    return new NextResponse(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    });
}
