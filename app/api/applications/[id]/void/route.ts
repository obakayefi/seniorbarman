import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getUserFromCookie } from '@/lib/auth';
import { isScannerGated, getScannerGateError } from '@/lib/scannerGate';
import { canOperateEventScanner } from '@/lib/scannerAccess';
import EventApplication from '@/models/EventApplication';
import Event from '@/models/Event';
import { batchPublisher } from '@/lib/redis';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        if (isScannerGated()) return NextResponse.json({ error: getScannerGateError() }, { status: 403 });
        await connectDB();
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const { id } = await params;
        const { eventId, reason } = await req.json().catch(() => ({}));
        const application = await EventApplication.findById(id).populate('event').populate('voidedBy', 'firstName lastName');
        if (!application) return NextResponse.json({ error: 'Applicant not found' }, { status: 404 });
        const event = await Event.findById(application.event?._id || application.event).lean() as any;
        if (!event) return NextResponse.json({ error: 'Application event no longer exists' }, { status: 404 });
        if (!await canOperateEventScanner(user, event, 'void_tickets')) {
            return NextResponse.json({ error: 'You do not have permission to void applicants for this event' }, { status: 403 });
        }
        if (!eventId || application.event?._id?.toString() !== eventId) {
            return NextResponse.json({ error: 'Event Mismatch', details: { message: 'This application belongs to a different event.' } }, { status: 400 });
        }
        if (application.isVoided) {
            const name = [(application.voidedBy as any)?.firstName, (application.voidedBy as any)?.lastName].filter(Boolean).join(' ');
            const message = name ? `Applicant was already voided by ${name}` : 'Applicant has already been voided';
            return NextResponse.json({ error: message, details: { message, ticket: application } }, { status: 409 });
        }
        if (application.isInside) {
            return NextResponse.json({ error: 'Applicant is currently inside. Check them out before voiding this application.' }, { status: 409 });
        }
        const voidedApplication = await EventApplication.findOneAndUpdate(
            { _id: application._id, isVoided: { $ne: true }, isInside: { $ne: true } },
            { $set: { isVoided: true, voidedAt: new Date(), voidedBy: user.id, voidReason: typeof reason === 'string' && reason.trim() ? reason.trim() : 'Voided at event gate' } },
            { new: true }
        ).populate('event').populate('user', 'firstName lastName email').populate('voidedBy', 'firstName lastName');
        if (!voidedApplication) return NextResponse.json({ error: 'Applicant changed during scan. Rescan to refresh their status.' }, { status: 409 });
        try {
            await batchPublisher.publish(`event_update:${event._id.toString()}`, JSON.stringify({
                type: 'new_scan', eventId: event._id.toString(),
                scan: { time: new Date().toLocaleTimeString(), userName: (voidedApplication.user as any)?.firstName || 'Unknown Applicant', stand: 'Audition', status: 'VOID', success: true }
            }));
        } catch (publishError) { console.error('Failed to broadcast applicant void:', publishError); }
        return NextResponse.json({ message: 'Applicant voided successfully', result: { ticket: voidedApplication, isAudition: true } });
    } catch (error: any) {
        console.error('Applicant void failed:', error);
        return NextResponse.json({ error: 'Could not void this applicant' }, { status: 500 });
    }
}
