export function canAdmitTicket(ticket: any) {
    if (ticket?.isVoided) return false;
    if (ticket?.payment?.status === 'success') return true;
    return ticket?.payment?.status === 'not_required'
        && ['grant', 'complimentary'].includes(ticket?.accessSource);
}

export function ticketAccessError(ticket: any) {
    if (ticket?.isVoided) {
        const voidedBy = ticket?.voidedBy;
        const name = [voidedBy?.firstName, voidedBy?.lastName].filter(Boolean).join(' ');
        return name ? `This ticket was voided by ${name}` : 'This ticket has been voided';
    }
    if (ticket?.payment?.status === 'pending') return 'Payment is still pending';
    if (ticket?.payment?.status === 'failed') return 'Payment failed';
    return 'This ticket is not eligible for entry';
}
