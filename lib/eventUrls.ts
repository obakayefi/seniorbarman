type EventUrlEntity = {
    _id?: string | { toString(): string };
    id?: string | { toString(): string };
    type?: string;
    title?: string | null;
    homeTeam?: unknown;
    awayTeam?: unknown;
};

function teamLabel(team: unknown): string {
    if (typeof team === "string") return /^[a-f0-9]{24}$/i.test(team) ? "" : team;
    if (team && typeof team === "object" && "name" in team) {
        const name = (team as { name?: unknown }).name;
        return typeof name === "string" ? name : "";
    }
    return "";
}

function toSlug(value: string): string {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "event";
}

export function getPublicEventUrl(event: EventUrlEntity): string {
    const id = event._id?.toString() || event.id?.toString() || "";
    if (!id) return "/events";

    const isSports = event.type === "sports" || Boolean(event.homeTeam || event.awayTeam);
    const title = isSports
        ? `${teamLabel(event.homeTeam) || "home"} vs ${teamLabel(event.awayTeam) || "away"}`
        : event.title || "event";

    return `/events/${toSlug(title)}-${encodeURIComponent(id)}`;
}

export function getEventIdFromRouteSegment(segment: string): string {
    const slugId = segment.match(/-([a-f0-9]{24})$/i);
    return slugId?.[1] || segment;
}
