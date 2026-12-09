import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getUserFromCookie } from '@/lib/auth';
import { isScannerGated, getScannerGateError } from '@/lib/scannerGate';
import { canOperateEventScanner } from '@/lib/scannerAccess';
import { canAdmitTicket, ticketAccessError } from '@/lib/ticketAccess';
import Ticket from '@/models/Ticket';
import EventApplication from '@/models/EventApplication';
import Event from '@/models/Event';

export async function POST(req: Request) {
    try {
        if (isScannerGated()) return NextResponse.json({ error: getScannerGateError() }, { status: 403 });
        await connectDB();
        const user = await getUserFromCookie();
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const { eventId, token } = await req.json();
        if (!eventId || !token) return NextResponse.json({ error: 'Event and QR token are required' }, { status: 400 });

        const ticket = await Ticket.findOne({ checkInToken: token })
            .populate({ path: 'event', populate: [{ path: 'homeTeam' }, { path: 'awayTeam' }] })
            .populate('createdBy', 'firstName lastName email')
            .populate('voidedBy', 'firstName lastName');

        if (ticket) {
            const event = await Event.findById(ticket.event?._id || ticket.event).lean() as any;
            if (!event) return NextResponse.json({ error: 'Ticket event no longer exists' }, { status: 404 });
            if (!await canOperateEventScanner(user, event, 'scan_tickets')) {
                return NextResponse.json({ error: 'You do not have scan access for this event' }, { status: 403 });
            }
            if (ticket.event?._id?.toString() !== eventId) {
                return NextResponse.json({ error: 'Event Mismatch', details: { message: 'This ticket belongs to a different event.', ticket } }, { status: 400 });
            }
            if (!canAdmitTicket(ticket)) {
                const voider = (ticket as any).voidedBy;
                const voidedBy = voider?.firstName ? ` by ${voider.firstName} ${voider.lastName || ''}`.trimEnd() : '';
                return NextResponse.json({
                    error: ticketAccessError(ticket),
                    details: {
                        message: ticket?.isVoided ? `This ticket was voided${voidedBy}.` : ticketAccessError(ticket),
                        suggestion: ticket?.isVoided ? 'Ask the event organizer or the person who voided it to verify the ticket.' : 'Ask the ticket holder to confirm payment or contact the event organizer.',
                        ticket,
                    },
                }, { status: 400 });
            }
            return NextResponse.json({ result: { ticket, isAudition: false, validationOnly: true } });
        }

        const application = await EventApplication.findById(token)
            .populate({ path: 'event', populate: [{ path: 'homeTeam' }, { path: 'awayTeam' }] })
            .populate('user', 'firstName lastName email')
            .populate('voidedBy', 'firstName lastName');
        if (!application) return NextResponse.json({ error: 'No ticket or applicant was found for this QR code' }, { status: 404 });

        const event = await Event.findById(application.event?._id || application.event).lean() as any;
        if (!event) return NextResponse.json({ error: 'Application event no longer exists' }, { status: 404 });
        if (!await canOperateEventScanner(user, event, 'scan_tickets')) {
            return NextResponse.json({ error: 'You do not have scan access for this event' }, { status: 403 });
        }
        if (application.event?._id?.toString() !== eventId) {
            return NextResponse.json({ error: 'Event Mismatch', details: { message: 'This application belongs to a different event.', ticket: application } }, { status: 400 });
        }
        if (application.isVoided || application.status !== 'approved' || !['paid', 'free'].includes(application.paymentStatus)) {
            const voidedBy = (application as any).voidedBy;
            const voiderName = [voidedBy?.firstName, voidedBy?.lastName].filter(Boolean).join(' ');
            const message = application.isVoided
                ? voiderName ? `This applicant was voided by ${voiderName}.` : 'This applicant has been voided at the gate.'
                : application.status !== 'approved'
                    ? `Application is ${application.status.replace('_', ' ')}; only approved applicants can enter.`
                    : 'Application fee is not paid.';
            return NextResponse.json({ error: message, details: { message, ticket: application } }, { status: 400 });
        }
        return NextResponse.json({ result: { ticket: application, isAudition: true, validationOnly: true } });
    } catch (error: any) {
        console.error('Scanner validation failed:', error);
        return NextResponse.json({ error: 'Could not validate this QR code' }, { status: 500 });
    }
}
