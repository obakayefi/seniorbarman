import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getUserFromCookie } from '@/lib/auth';
import { isScannerGated, getScannerGateError } from '@/lib/scannerGate';
import { canOperateEventScanner } from '@/lib/scannerAccess';
import Ticket from '@/models/Ticket';
import Event from '@/models/Event';
import { batchPublisher } from '@/lib/redis';

export async function POST(req: Request, { params }: { params: Promise<{ hashToken: string }> }) {
    try {
        if (isScannerGated()) return NextResponse.json({ error: getScannerGateError() }, { status: 403 });
        await connectDB();
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const { hashToken } = await params;
        const { eventId, reason } = await req.json().catch(() => ({}));
        const ticket = await Ticket.findOne({ checkInToken: hashToken }).populate('event').populate('voidedBy', 'firstName lastName');
        if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
        const event = await Event.findById(ticket.event?._id || ticket.event).lean() as any;
        if (!event) return NextResponse.json({ error: 'Ticket event no longer exists' }, { status: 404 });
        if (!await canOperateEventScanner(user, event, 'void_tickets')) {
            return NextResponse.json({ error: 'You do not have permission to void tickets for this event' }, { status: 403 });
        }
        if (!eventId || ticket.event?._id?.toString() !== eventId) {
            return NextResponse.json({ error: 'Event Mismatch', details: { message: 'This ticket belongs to a different event.' } }, { status: 400 });
        }
        if (ticket.isVoided) {
            const name = [(ticket.voidedBy as any)?.firstName, (ticket.voidedBy as any)?.lastName].filter(Boolean).join(' ');
            const message = name ? `Ticket was already voided by ${name}` : 'Ticket has already been voided';
            return NextResponse.json({ error: message, details: { message, ticket } }, { status: 409 });
        }
        if (ticket.isInside) return NextResponse.json({ error: 'Ticket holder is currently inside. Check them out before voiding this ticket.' }, { status: 409 });
        const voidedTicket = await Ticket.findOneAndUpdate(
            { _id: ticket._id, isVoided: { $ne: true }, isInside: false },
            { $set: { isVoided: true, voidedAt: new Date(), voidedBy: user.id, voidReason: typeof reason === 'string' && reason.trim() ? reason.trim() : 'Voided at event gate' } },
            { new: true }
        ).populate('event').populate('createdBy').populate('voidedBy', 'firstName lastName');
        if (!voidedTicket) return NextResponse.json({ error: 'Ticket changed during scan. Rescan to refresh its status.' }, { status: 409 });
        try {
            await batchPublisher.publish(`event_update:${event._id.toString()}`, JSON.stringify({
                type: 'new_scan', eventId: event._id.toString(),
                scan: { time: new Date().toLocaleTimeString(), userName: voidedTicket.createdBy?.firstName || 'Unknown User', stand: voidedTicket.stand || 'General', status: 'VOID', success: true }
            }));
        } catch (publishError) { console.error('Failed to broadcast ticket void:', publishError); }
        return NextResponse.json({ message: 'Ticket voided successfully', result: { ticket: voidedTicket } });
    } catch (error: any) {
        console.error('Ticket void failed:', error);
        return NextResponse.json({ error: 'Could not void this ticket' }, { status: 500 });
    }
}
