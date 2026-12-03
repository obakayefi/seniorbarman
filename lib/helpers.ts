import api from "@/lib/axios";
import { ROLES, ROLE_GROUPS } from "./roles";

export const OnPayNow = async (payload: {}, ticketsToPrint: any[], eventId: string) => {
    const flattenedOrder = ticketsToPrint.filter(ticket => ticket.quantity > 0)
    const result = await api.post("/payment", { ...payload, eventId, tickets: flattenedOrder }, { withCredentials: true })
    const paymentUrl = result.data.redirectTo
    setTimeout(() => window.location.assign(paymentUrl), 1000)
}

export const OnFreeOrder = async (ticketsToPrint: any[], eventId: string) => {
    try {
        const flattenedOrder = ticketsToPrint.filter(ticket => ticket.quantity > 0)
        const reference = `FREE-${crypto.randomUUID()}`
        const orderPayload = { tickets: flattenedOrder, eventId, reference, isGenerated: false }

        // Create the ticket order first
        await api.post('/ticket-order', orderPayload)

        const fulfillment = await api.get(`/ticket-order?reference=${encodeURIComponent(reference)}`)
        if (!fulfillment.data?.createdTickets?.length) {
            throw new Error("Free tickets could not be generated")
        }

        return { success: true, reference }
    } catch (error) {
        console.error("Error in OnFreeOrder:", error)
        throw error
    }
}

/** Returns true if the user has elevated (admin/dev) privileges */
export const HunchoRoleChecker = (role?: string) => {
    if (!role) return false
    return ROLE_GROUPS.ELEVATED.includes(role as any)
}

/** Returns true if the user is an organizer */
export const OrganizerRoleChecker = (role?: string) => {
    if (!role) return false
    return role === ROLES.ORGANIZER
}

/** Returns true if the user can create events (admin, dev, organizer, team_manager) */
export const EventCreatorRoleChecker = (role?: string) => {
    if (!role) return false
    return ROLE_GROUPS.CAN_CREATE_EVENT.includes(role as any)
}
