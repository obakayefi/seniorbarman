import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { EventType } from "@/types/components"

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export const STAND_TYPE = {
    POPULAR_STAND: "Popular Stand",
    COVER_STAND_REGULAR: "Cover Stand Regular",
    COVER_STAND_EXECUTIVE: "Cover Stand Executive"
}

export const sanitizeTicketValue = (value: any, max: number) => {
    if (isNaN(value)) return 0;

    let cleaned = String(value)
    if (cleaned.startsWith("0") && cleaned.length > 1) {
        cleaned = cleaned.replace(/^0+/, "");
    }

    const num = Number(cleaned)
    return Math.max(0, Math.min(num, max))
}

export function getInitials(fullName: string): string {
    if (!fullName) return '';
    return fullName
        .trim()
        .split(/\s+/)
        .map(name => name[0]?.toUpperCase())
        .join('')
        .slice(0, 3); // Optional: limit to 2 letters (e.g. JD)
}

export function giveTeamLogo(teamName: string) {
    const teamLogo = CLUBS.filter(club => (club.name === teamName))[0]?.icon
    return teamLogo ?? "https://placehold.co/600x400?font=roboto"
}

export function formatEvent(event: EventType) {
    const { day, month, year } = formatDate(event.date)
    const homeLogo = event.homeTeam ? (CLUBS.find(club => club.name === event.homeTeam)?.icon || "/clubs/rangers-logo.png") : "/clubs/rangers-logo.png"
    const awayLogo = event.awayTeam ? (CLUBS.find(club => club.name === event.awayTeam)?.icon || "/clubs/rangers-logo.png") : "/clubs/rangers-logo.png"

    return {
        day,
        month,
        year,
        awayLogo,
        homeLogo,
        awayTeam: event.awayTeam || "",
        homeTeam: event.homeTeam || "",
        venue: event.venue,
        time: event.time
    }
}

export function formatDate(date: Date) {
    const _date = new Date(date);
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

    return {
        month: months[_date.getMonth()],
        day: String(_date.getDate()).padStart(2, "0"),
        year: String(_date.getFullYear())
    };
}

export const CLUBS = [
    {
        name: "Abia Warriors FC",
        icon: "/clubs/abia-logo.png"
    },
    {
        name: "Akwa United FC",
        icon: "/clubs/awka.png"
    },
    {
        name: "Bayelsa United FC",
        icon: "/clubs/bayelsa-logo.png"
    },
    {
        name: "Barau FC",
        icon: "/clubs/barau-logo.png"
    },
    {
        name: "Bendel Insurance FC",
        icon: "/clubs/bendel.png"
    },
    {
        name: "Doma United FC",
        icon: "/clubs/doma.jpg"
    },
    {
        name: "El-Kanemi Warriors FC",
        icon: "/clubs/el-kanemi.png"
    },
    {
        name: "Enyimba FC",
        icon: "/clubs/enyimba-logo.png"
    },
    {
        name: "Gombe United FC",
        icon: "/clubs/gombe.png"
    },
    {
        name: "Heartland FC",
        icon: "/clubs/heartland.png"
    },
    {
        name: "Ikorodu City FC",
        icon: "/clubs/ikorodu-city-logo.png"
    },
    {
        name: "Kano Pillars FC",
        icon: "/clubs/kano-pillars.png"
    },
    {
        name: "Katsina United FC",
        icon: "/clubs/katsina.png"
    },
    {
        name: "Kwara State United",
        icon: "/clubs/kwara.png"
    },
    {
        name: "Lobi Stars FC",
        icon: "/clubs/lobi-stars.png"
    },
    {
        name: "Nasarawa United FC",
        icon: "/clubs/nasarawa.png"
    },
    {
        name: "Niger Tornadoes FC",
        icon: "/clubs/niger-tornadoes.png"
    },
    {
        name: "Plateau United FC",
        icon: "/clubs/plateau.png"
    },
    {
        name: "Rangers FC",
        icon: "/clubs/rangers-logo.png"
    },
    {
        name: "Remo Stars FC",
        icon: "/clubs/remo-stars-logo.png"
    },
    {
        name: "Rivers United FC",
        icon: "/clubs/rivers.png"
    },
    {
        name: "Shooting Stars SC",
        icon: "/clubs/shooting-stars.png"
    },
    {
        name: "Sporting Lagos FC",
        icon: "/clubs/sporting-lagos.png"
    },
    {
        name: "Sunshine Stars FC",
        icon: "/clubs/sunshine-stars.png"
    },
    {
        name: "Warri Wolves FC",
        icon: "/clubs/warri-wolves.jpeg"
    },
    {
        name: "Wikki Tourists FC",
        icon: "/clubs/wikki-tourists.webp"
    },
]

export const STADIUMS = [
    {
        name: "Nnamdi Azikiwe Stadium",
        state: "Enugu"
    },
    {
        name: "Umuahia Township Stadium",
        state: "Abia"
    },
    {
        name: "Samson Siasia Stadium",
        state: "Bayela"
    },
    {
        name: "Sani Abacha Stadium",
        state: "Kano"
    },
    {
        name: "Samuel Ogbemudia Stadium",
        state: "Benin"
    },
    {
        name: "El-Kanemi Warriors Stadium",
        state: "Borno"
    },
    {
        name: "Enyimba Stadium",
        state: "Aba"
    },
    {
        name: "Dan Anyiam",
        state: "Imo"
    },
    {
        name: "Rashidi Yekini Mainbowl, George Innih Stadium",
        state: "Kwara"
    },
    {
        name: "Lafia City Stadium",
        state: "Nasarawa"
    },
    {
        name: "Bako Kontagora Stadium",
        state: "Niger"
    },
    {
        name: "New Jos Stadium",
        state: "Plateau"
    },
    {
        name: "MKO Abiola Stadium",
        state: "Ogun"
    },
    {
        name: "Adokiye Amiesimaka Stadium",
        state: "Rivers"
    },
    {
        name: "Lekan Salami Stadium",
        state: "Oyo"
    },
    {
        name: "Southern Delta Unity Stadium",
        state: "Delta"
    },
    {
        name: "Abubakar Tafawa Balewa Stadium",
        state: "Bauchi"
    },
]


export function giveLogo(clubName: string) {
    const _club = CLUBS.filter(club => club.name === clubName)[0]
    const data = _club ? _club.icon : '/clubs/rangers-logo.png'
    return data
}

/**
 * Extracts the team name from a TeamReference (ObjectId, string, or populated object)
 * Returns the name if available, otherwise returns the string representation
 */
export function getTeamName(team: any): string {
    if (!team) return '';

    // If it's already a string (could be ObjectId string or name)
    if (typeof team === 'string') return team;

    // If it's an object with a name property
    if (typeof team === 'object' && team.name) return team.name;

    // Fallback: convert to string
    return String(team);
}

/**
 * Gets the logo URL for a team from a TeamReference
 * Handles ObjectId, string name, or populated team object
 */
export function getTeamLogo(team: any): string {
    const name = getTeamName(team);
    // If the team object already has a logo, use it
    if (typeof team === 'object' && team.logo) return team.logo;
    return giveLogo(name);
}

export const STATUS_TEXT = ["Checked In", "Checked Out", "Not Checked In"]

export function extractTicketStatus(checkInLogs: any[]) {
    let result;

    if (checkInLogs && checkInLogs.length === 0) {
        //console.log('Not Checked In!!!')
        return STATUS_TEXT[2]
    }

    const lastGateAction = checkInLogs?.[checkInLogs?.length - 1]
    // console.log({extractorLogs: checkInLogs, lastGateAction})

    if (lastGateAction?.action?.toLowerCase() === "entry") {
        result = STATUS_TEXT[0]
    } else if (lastGateAction?.action?.toLowerCase() === "exit") {
        result = STATUS_TEXT[1]
    }

    // console.log({resultfromExtractor: result, lastGateAction})

    return result;
}

export const PrepareEventStats = (tickets: any[]) => {
    const totalTicketsBought = tickets.length
    let totalPeopleCheckedIn = 0
    let totalPeopleInside = 0
    let totalPeopleOutside = 0

    // Breakdown by stand - single pass
    const standBreakdown: Record<string, { inside: number; outside: number; total: number }> = {}

    for (const ticket of tickets) {
        const logs = ticket.checkInLogs
        const stand = ticket.stand || "General"

        // Initialize stand breakdown if needed
        if (!standBreakdown[stand]) {
            standBreakdown[stand] = { inside: 0, outside: 0, total: 0 }
        }
        standBreakdown[stand].total += 1

        if (logs && logs.length > 0) {
            totalPeopleCheckedIn += 1
            const lastLog = logs[logs.length - 1]
            if (lastLog.action === "entry") {
                totalPeopleInside += 1
                standBreakdown[stand].inside += 1
            } else if (lastLog.action === "exit") {
                totalPeopleOutside += 1
                standBreakdown[stand].outside += 1
            }
        }
    }

    return {
        totalPeopleInside,
        totalPeopleOutside,
        totalTicketsBought,
        totalPeopleCheckedIn,
        standBreakdown
    }
}

export const formattedDate = (_date: Date) => {
    // console.log({formatted: _date})
    const date = new Date(_date)
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = String(date.getFullYear());
    return `${day}/${month}/${year}`;
}

export function formatTime(time: string) {
    if (!time) return "";
    const parts = time.split(':');
    if (parts.length >= 2) {
        return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
    }
    return time;
}

/**
 * Extracts and formats the time portion from a Date object or ISO date string.
 * Returns a human-readable string like "07:30 PM".
 * Use this everywhere an event's time needs to be displayed, since the API
 * no longer returns a separate `time` field — the time is embedded in `date`.
 */
export function formatEventTime(date: Date | string | undefined | null, fallback = 'N/A'): string {
    if (!date) return fallback;
    try {
        return new Date(date).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    } catch {
        return fallback;
    }
}

export function getBaseUrl() {
    // Check if we are in the browser
    if (typeof window !== "undefined") {
        const hostname = window.location.hostname;
        if (hostname.includes("sbmstaging.netlify.app")) {
            return "https://sbmstaging.netlify.app";
        }
        if (hostname.includes("seniorbarman.com")) {
            return "https://seniorbarman.com";
        }
        return window.location.origin;
    }

    // Server-side environment variables are preferred
    if (process.env.NEXT_PUBLIC_BASE_URL) {
        return process.env.NEXT_PUBLIC_BASE_URL;
    }

    // Fallback based on NODE_ENV
    if (process.env.NODE_ENV === "development") {
        return "http://localhost:3000";
    }

    // Netlify specific env (often available during build/runtime)
    if (process.env.CONTEXT === "deploy-preview" || process.env.CONTEXT === "branch-deploy") {
        return process.env.DEPLOY_PRIME_URL || "https://sbmstaging.netlify.app";
    }

    // Default to production
    return "https://seniorbarman.com";
}

export const statusBadgeStyle = (computedStatus: string) => {
    switch (computedStatus) {
        case STATUS_TEXT[0]:
            return "bg-green-200 text-green-600"
        case STATUS_TEXT[1]:
            return "bg-red-200 text-red-600"
        case STATUS_TEXT[2]:
            return "bg-orange-200 text-orange-600"
        default:
            return "bg-slate-200 text-slate-600"
    }
}

export const sitemap = {
    user: {
        dashboard: "/u/dashboard",
        tickets: "/u/tickets",
        rangersTicketPurchase: "/rangers",
        eventsTicketPurchase: "/events"
    },
    bouncer: {
        dashboard: "/u/bouncer/dashboard",
        scanner: "/u/a/scanner",
    },
    staff: {
        dashboard: "/u/bouncer/dashboard",
        scanner: "/u/a/scanner",
    },
    organizer: {
        dashboard: "/u/organizer/dashboard",
        createEvent: "/u/organizer/events/create",
    },
    admin: {
        dashboard: "/u/a/dashboard",
        manageActivities: "/u/a/events/manage",
        createAdmin: "/u/a/staff/create",
        users: "/u/a/accounts",
        teams: "/u/a/teams",
        createEvent: "/u/a/events/create",
        ticketSearch: "/u/a/tickets/search",
        ticketGrantWizard: "/u/a/ticket-grant-wizard",
        applicationGrantWizard: "/u/a/application-grant-wizard",
        auditLogs: "/u/a/audit",
        errorLogs: "/u/a/errors",
        ticketOrders: "/u/a/ticket-orders"
    },
}
