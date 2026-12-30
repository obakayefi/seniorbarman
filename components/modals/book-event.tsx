"use client"

import { BookRegularEventModal } from "./book-regular-event"

/**
 * Compatibility wrapper for older event and fixture booking entry points.
 * BookRegularEventModal fetches the current event by ID whenever the dialog
 * opens, so all booking paths use the ticket types saved on that event.
 */
export function BookEventModal({ eventId }: { eventId: string }) {
    return <BookRegularEventModal event={{ _id: eventId }} />
}
