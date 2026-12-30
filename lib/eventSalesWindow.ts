/**
 * Shared helpers for evaluating whether an event is currently accepting ticket orders.
 * Mirrors checkout enforcement (`/api/payment` and `/api/ticket-order`) so admin/organizer
 * status badges stay consistent with the Sales Control toggle and public checkout.
 */
export function isEventTicketSalesOpen(event: any, nowMs: number = Date.now()): boolean {
    if (!event || event.isEnded || event.isArchived) return false;
    return Array.isArray(event.ticketTypes) && event.ticketTypes.length > 0;
}

export function isEventPastStart(event: any, nowMs: number = Date.now()): boolean {
    const eventDateMs = new Date(event?.date).getTime();
    return Number.isFinite(eventDateMs) && nowMs >= eventDateMs;
}
