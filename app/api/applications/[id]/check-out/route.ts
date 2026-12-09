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
        if (!eventId || application.event?._id?.toString() !== eventId) {
            return NextResponse.json({ error: "Event Mismatch", details: { message: "This application is for a different event." } }, { status: 400 });
        }
        if (application.isVoided) {
            const voider = (application as any).voidedBy;
            const name = [voider?.firstName, voider?.lastName].filter(Boolean).join(" ");
            return NextResponse.json({ error: name ? `This applicant was voided by ${name}` : "This applicant has been voided at the gate" }, { status: 400 });
        }
        if (application.status !== "approved" || !["paid", "free"].includes(application.paymentStatus)) {
            return NextResponse.json({ error: "Only approved, paid or free applicants can be checked out" }, { status: 400 });
        }

        if (!application.isInside) {
            return NextResponse.json(
                { error: "Not checked in", details: { ticket: application } },
                { status: 400 }
            );
        }

        const gateAction = {
            time: new Date(),
            action: "exit",
            method: "QR Code",
            performedBy: user?.id
        };

        const checkedOutApplication = await EventApplication.findOneAndUpdate(
            { _id: application._id, isInside: true, isVoided: { $ne: true }, status: "approved", paymentStatus: { $in: ["paid", "free"] } },
            { $set: { isInside: false }, $push: { checkInLogs: gateAction } },
            { new: true }
        ).populate("event user");
        if (!checkedOutApplication) return NextResponse.json({ error: "Applicant changed during scan. Rescan to refresh their status." }, { status: 409 });
        const checkedOut = checkedOutApplication;

        const payload = {
            type: "new_scan",
            eventId: checkedOut.event._id.toString(),
            scan: {
                time: new Date().toLocaleTimeString(),
                userName: (checkedOut.user as any)?.firstName || "Unknown",
                stand: "Audition",
                status: "OUT",
                success: true
            }
        };

        try {
            await redis.publish(`event_update:${checkedOut.event._id.toString()}`, JSON.stringify(payload));
        } catch (err) {
            console.error("Redis broadcast failed", err);
        }

        return NextResponse.json(
            { message: "Successfully checked out", result: { ticket: checkedOut, isAudition: true } },
            { status: 200 }
        );
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

