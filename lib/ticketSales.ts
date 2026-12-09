export const PRE_GENERATED_REFERENCE_REGEX = /^(TICKET_WIZARD-|ONLINE-GEN-|GEN-)/i;
export const NON_REVENUE_REFERENCE_REGEX = /^(FREE-|ADMIN-GRANT-|TICKET_WIZARD-|ONLINE-GEN-|GEN-)/i;
export const PRE_GENERATED_SOURCES = ["wizard", "gate-sale"] as const;

/** Query matching confirmed, revenue-bearing sold tickets (excluding free, granted, and pre-printed stock). */
export function paidTicketQuery(eventId: string) {
    return {
        event: eventId,
        "payment.status": "success",
        "ticketType.price": { $gt: 0 },
        generatedBy: { $nin: [...PRE_GENERATED_SOURCES] },
        $nor: [{ "payment.reference": { $regex: NON_REVENUE_REFERENCE_REGEX } }],
    };
}

/** True when a ticket was pre-generated as offline/printable stock rather than issued to an attendee order/grant. */
export function isPreGeneratedTicket(ticket: any): boolean {
    const generatedBy = ticket?.generatedBy;
    const reference = String(ticket?.payment?.reference || "");
    return generatedBy === "wizard"
        || generatedBy === "gate-sale"
        || PRE_GENERATED_REFERENCE_REGEX.test(reference);
}

/** True when a ticket represents a confirmed paid sale (excluding free, granted, pre-generated stock, and unpaid orders). */
export function isPaidSoldTicket(ticket: any, nonPaidOrderReferences?: Set<string>): boolean {
    if (ticket?.payment?.status !== "success") return false;
    const price = Number(ticket?.ticketType?.price ?? ticket?.price ?? 0);
    if (!Number.isFinite(price) || price <= 0) return false;
    const reference = String(ticket?.payment?.reference || "");
    if (nonPaidOrderReferences?.has(reference)) return false;
    if (NON_REVENUE_REFERENCE_REGEX.test(reference)) return false;
    return !isPreGeneratedTicket(ticket);
}

/**
 * True when a ticket belongs in the event Attendee List:
 * - all confirmed online/free/admin-granted tickets (excluding any tied to pending/failed orders), plus
 * - any pre-generated wizard/gate-sale ticket that has actually been scanned at the venue.
 */
export function isAttendeeTicket(ticket: any, nonPaidOrderReferences?: Set<string>): boolean {
    if (ticket?.isVoided) return false;
    const isGrantOrComplimentary = ['grant', 'complimentary'].includes(ticket?.accessSource)
        || /^ADMIN-GRANT-/i.test(String(ticket?.payment?.reference || ""));
    if (ticket?.payment?.status !== "success" && !(isGrantOrComplimentary && ticket?.payment?.status === "not_required")) return false;
    const reference = String(ticket?.payment?.reference || "");
    if (nonPaidOrderReferences?.has(reference)) return false;
    if (!isPreGeneratedTicket(ticket)) return true;
    return Boolean(ticket?.isInside) || (Array.isArray(ticket?.checkInLogs) && ticket.checkInLogs.length > 0);
}

export type TicketCheckInStatus = "Checked In" | "Checked Out" | "Not Checked In";

/** Authoritative check-in state derived from `isInside` and `checkInLogs`. */
export function getTicketCheckInStatus(ticket: any): TicketCheckInStatus {
    if (ticket?.isInside) return "Checked In";
    if (Array.isArray(ticket?.checkInLogs) && ticket.checkInLogs.length > 0) return "Checked Out";
    return "Not Checked In";
}

export type TicketSourceLabel = "Online" | "Free" | "Admin Grant" | "Wizard" | "Gate";

/** Human-readable origin of a ticket for admin/organizer reporting. */
export function getTicketSourceLabel(ticket: any): TicketSourceLabel {
    const ref = String(ticket?.payment?.reference || "");
    if (ticket?.accessSource === 'grant' || /^ADMIN-GRANT-/i.test(ref)) return "Admin Grant";
    if (ticket?.generatedBy === "wizard" || /^TICKET_WIZARD-/i.test(ref)) return "Wizard";
    if (ticket?.accessSource === 'complimentary' || /^FREE-/i.test(ref)) return "Free";
    if (ticket?.generatedBy === "gate-sale") return "Gate";
    const price = Number(ticket?.ticketType?.price ?? ticket?.price ?? 0);
    if (price === 0) return "Free";
    return "Online";
}

/** Hydrate virtuals stripped by `.lean()` and attach normalized display fields. */
export function normalizeLeanTicket(ticket: any) {
    const stand = ticket?.ticketType?.name || ticket?.stand || "Regular";
    const rawPrice = ticket?.ticketType?.price ?? ticket?.price ?? 0;
    const price = Number.isFinite(Number(rawPrice)) ? Number(rawPrice) : 0;

    return {
        ...ticket,
        stand,
        price,
        checkInStatus: getTicketCheckInStatus(ticket),
        sourceLabel: getTicketSourceLabel(ticket),
    };
}

/** Sum confirmed ticket prices once per combo pack, in integer kobo. */
export function sumTicketRevenueKobo(tickets: any[]) {
    const countedComboGroups = new Set<string>();

    return tickets.reduce((totalKobo, ticket) => {
        const comboGroupId = ticket.comboGroupId?.toString();
        if (comboGroupId) {
            if (countedComboGroups.has(comboGroupId)) return totalKobo;
            countedComboGroups.add(comboGroupId);
        }

        const price = Number(ticket.ticketType?.price ?? ticket.price);
        if (!Number.isFinite(price) || price < 0) return totalKobo;
        const priceKobo = Math.round(price * 100);
        return Number.isSafeInteger(priceKobo) ? totalKobo + priceKobo : totalKobo;
    }, 0);
}

/** Summarize paid, issued tickets consistently across event reports. */
export function summarizePaidTickets(tickets: any[]) {
    const categories = new Map<string, any[]>();
    let checkedInCount = 0;

    for (const ticket of tickets) {
        const category = ticket.ticketType?.name || ticket.stand || "Regular";
        const categoryTickets = categories.get(category) || [];
        categoryTickets.push(ticket);
        categories.set(category, categoryTickets);
        if (ticket.isInside) checkedInCount += 1;
    }

    const tierBreakdown = Array.from(categories, ([name, categoryTickets]) => ({
        name,
        qtySold: categoryTickets.length,
        totalRevenue: sumTicketRevenueKobo(categoryTickets) / 100,
    }));

    return {
        totalTicketsSold: tickets.length,
        totalPaidRevenue: sumTicketRevenueKobo(tickets) / 100,
        checkedInCount,
        tierBreakdown,
    };
}
