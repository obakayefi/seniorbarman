import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import EventApplication from "@/models/EventApplication";
import User from "@/models/User";
import { getUserFromCookie } from "@/lib/auth";
import { redis } from "@/lib/redis";
import { isScannerGated, getScannerGateError } from "@/lib/scannerGate";
import { canOperateEventScanner } from "@/lib/scannerAccess";
import Event from "@/models/Event";

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        if (isScannerGated()) return NextResponse.json({ error: getScannerGateError() }, { status: 403 });
        await connectDB();
        User.init();
        
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        const { eventId } = body;

        const application = await EventApplication.findById(id).populate("event user").populate("voidedBy", "firstName lastName");

        if (!application) {
            return NextResponse.json({ error: "Application not found" }, { status: 404 });
        }

        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const eventRecord = await Event.findById(application.event?._id || application.event).lean() as any;
        if (!eventRecord) return NextResponse.json({ error: "Application event no longer exists" }, { status: 404 });
        if (!await canOperateEventScanner(user, eventRecord, "validate_tickets")) {
            return NextResponse.json({ error: "Not authorized to validate applicants for this event" }, { status: 403 });
        }

        if (application.isVoided) {
            const voider = (application as any).voidedBy;
            const name = [voider?.firstName, voider?.lastName].filter(Boolean).join(" ");
            return NextResponse.json({ error: name ? `This applicant was voided by ${name}` : "This applicant has been voided at the gate" }, { status: 400 });
        }

        if (application.status !== "approved") {
            return NextResponse.json(
                { error: "Application is not approved" },
                { status: 400 }
            );
        }

        if (!["paid", "free"].includes(application.paymentStatus)) {
            return NextResponse.json({ error: "Application fee is not paid", details: { message: "Only paid or free applications can be checked in." } }, { status: 400 });
        }

        if (!eventId || application.event?._id?.toString() !== eventId) {
            return NextResponse.json(
                { error: "Event Mismatch", details: { message: "This application is for a different event.", ticket: application } },
                { status: 400 }
            );
        }

        if (application.isInside) {
            return NextResponse.json(
                { error: "Already checked in", details: { canCheckOut: true, ticket: application } },
                { status: 400 }
            );
        }

        const gateAction = {
            time: new Date(),
            action: "entry",
            method: "QR Code",
            performedBy: user?.id
        };

        const checkedInApplication = await EventApplication.findOneAndUpdate(
            { _id: application._id, isInside: { $ne: true }, isVoided: { $ne: true }, status: "approved", paymentStatus: { $in: ["paid", "free"] } },
            { $set: { isInside: true }, $push: { checkInLogs: gateAction } },
            { new: true }
        ).populate("event user");
        if (!checkedInApplication) return NextResponse.json({ error: "Applicant changed during scan. Rescan to refresh their status." }, { status: 409 });
        const checkedIn = checkedInApplication;

        const payload = {
            type: "new_scan",
            eventId: checkedIn.event._id.toString(),
            scan: {
                time: new Date().toLocaleTimeString(),
                userName: (checkedIn.user as any)?.firstName || "Unknown",
                stand: "Audition",
                status: "IN",
                success: true
            }
        };

        try {
            await redis.publish(`event_update:${checkedIn.event._id.toString()}`, JSON.stringify(payload));
        } catch (err) {
            console.error("Redis broadcast failed", err);
        }

        return NextResponse.json(
            { message: "Successfully checked in", result: { ticket: checkedIn, isAudition: true } },
            { status: 200 }
        );
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

