import { Types } from "mongoose";

/**
 * Team data as returned from the API after population
 * Can be a populated Team object, a string (ObjectId or name), or a minimal object with _id and name
 */
export interface PopulatedTeam {
    _id: string | Types.ObjectId;
    name: string;
    logo?: string;
    stadium?: string;
}

/**
 * Team reference - what we might get before population
 * Can be ObjectId, string (ObjectId or name), or already populated object
 */
export type TeamReference =
    | Types.ObjectId
    | string
    | PopulatedTeam
    | { _id: Types.ObjectId; name: string }
    | { name: string; logo?: string };

/**
 * Event data as returned from the API
 * Includes all fields that client components access
 */
export interface EventData {
    _id: string | Types.ObjectId;
    type: "event" | "sports";
    title?: string;
    homeTeam?: TeamReference;
    awayTeam?: TeamReference;
    date: string | Date;
    venue: string;
    description?: string;
    image?: string;
    ctaText?: string;
    ticketTypes?: Array<{
        name: string;
        price: number;
        max?: number;
        isCombo?: boolean;
        comboSize?: number;
    }>;
    requiresApplication?: boolean;
    applicationFee?: number;
    formFields?: Array<{
        label: string;
        type: "text" | "radio" | "checkbox";
        options?: string[];
        required?: boolean;
    }>;
    createdBy?: string | Types.ObjectId | { _id: string; firstName?: string; lastName?: string };
    isAudition?: boolean;
    requestPicture?: boolean;
    allowNoTickets?: boolean;
    isArchived?: boolean;
    isEnded?: boolean;
    createdAt?: string | Date;
    updatedAt?: string | Date;
}

/**
 * Ticket summary as returned from API
 */
export interface TicketSummaryItem {
    name: string;
    value: string | number;
}

/**
 * Ticket data as returned from API
 */
export interface TicketData {
    _id: string | Types.ObjectId;
    event: string | Types.ObjectId | EventData;
    user?: string | Types.ObjectId | { name: string; email: string; image?: string | null };
    ticketNumber?: string;
    holderName?: string;
    stand?: string;
    ticketType?: string | { name: string; price: number; isCombo?: boolean; comboSize?: number };
    price?: number;
    checkInToken: string;
    checkInLogs?: Array<{
        action: "entry" | "exit";
        performedBy: string | Types.ObjectId;
        time: string | Date;
        gate?: string;
    }>;
    isCombo?: boolean;
    comboGroupId?: string;
    isInside?: boolean;
    generatedBy?: string;
    createdAt?: string | Date;
}

/**
 * API response for ticket endpoints
 */
export interface TicketApiResponse {
    event: EventData;
    tickets: {
        tickets: TicketData[];
    };
    summary: TicketSummaryItem[];
}