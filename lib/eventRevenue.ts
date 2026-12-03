import TicketOrder from '@/models/TicketOrder';
import EventApplication from '@/models/EventApplication';
import Event from '@/models/Event';
import { summarizePaidOrderRevenue } from '@/lib/ticketOrderMetrics';

export async function getEventRevenue(eventId: string) {
    const [successfulOrders, applications, event] = await Promise.all([
        TicketOrder.find({ event: eventId, paymentStatus: 'success' })
            .select('tickets paymentStatus amountKobo currency')
            .lean(),
        EventApplication.find({ event: eventId, paymentStatus: 'paid' }).select('amountPaid expectedAmountKobo').lean(),
        Event.findById(eventId).select('applicationFee').lean(),
    ]);

    const paidOrderRevenue = summarizePaidOrderRevenue(successfulOrders);
    let isEstimated = paidOrderRevenue.estimated;
    const ticketRevenue = paidOrderRevenue.totalPaidRevenue;

    const legacyApplicationFeeKobo = Math.round((Number((event as any)?.applicationFee) || 0) * 100);
    const applicationRevenue = applications.reduce((sum: number, application: any) => {
        const actualAmountKobo = Number(application.expectedAmountKobo);
        if (Number.isSafeInteger(actualAmountKobo) && actualAmountKobo >= 0) return sum + actualAmountKobo;
        const actualAmount = Number(application.amountPaid) || 0;
        if (actualAmount <= 0) isEstimated = true;
        return sum + (actualAmount > 0 ? Math.round(actualAmount * 100) : legacyApplicationFeeKobo);
    }, 0) / 100;

    const grossKobo = Math.round((ticketRevenue + applicationRevenue) * 100);
    const grossRevenue = grossKobo / 100;
    const commissionKobo = Math.round(grossKobo * 0.2);
    const commission = commissionKobo / 100;
    return {
        ticketRevenue,
        applicationRevenue,
        grossRevenue,
        commission,
        organizerShare: (grossKobo - commissionKobo) / 100,
        commissionRate: 0.2,
        isEstimated,
    };
}
