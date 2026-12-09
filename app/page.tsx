import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/mongodb";
import Setting from "@/models/Setting";
import EventModel from "@/models/Event";
import TeamModel from "@/models/Team";
import HomeClient from "@/components/landing/HomeClient";

export const dynamic = "force-dynamic";

const getLandingPageData = unstable_cache(
    async () => {
        await connectDB();
        const settingsList = await Setting.find({}).lean();
        const settings: Record<string, any> = {};
        settingsList.forEach((setting: any) => { settings[setting.key] = setting.value; });

        let events: any[] = [];
        let sportsTeams: any[] = [];
        try {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const rawEvents = await EventModel.find({
                type: "event",
                isArchived: { $ne: true },
                date: { $gte: today },
            })
                .sort({ createdAt: -1 })
                .limit(16)
                .lean();

            const watTime = new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" });
            const nowInWat = new Date(watTime);
            events = rawEvents
                .filter((event: any) => {
                    const endOfEventDay = new Date(event.date);
                    endOfEventDay.setHours(23, 59, 59, 999);
                    return nowInWat < endOfEventDay;
                })
                .map((event: any) => ({
                    _id: String(event._id),
                    title: event.title || "",
                    date: event.date?.toISOString?.() ?? String(event.date),
                    venue: event.venue || "",
                    image: event.image || null,
                    description: event.description || "",
                    requiresApplication: Boolean(event.requiresApplication),
                    isAudition: Boolean(event.isAudition),
                    applicationFee: Number(event.applicationFee) || 0,
                    ctaText: event.ctaText?.trim() || "Book Ticket",
                    ticketTypes: (event.ticketTypes || []).map((ticket: any) => ({
                        name: ticket.name,
                        price: ticket.price,
                    })),
                }));

            const [teams, matchesBySide] = await Promise.all([
                TeamModel.find({ isArchived: { $ne: true } }).select("_id name logo").lean(),
                EventModel.aggregate([
                    {
                        $match: {
                            type: "sports",
                            isArchived: { $ne: true },
                            isEnded: { $ne: true },
                            date: { $gte: new Date() },
                        },
                    },
                    { $project: { _id: 1, homeTeam: 1, awayTeam: 1, date: 1, venue: 1 } },
                    { $sort: { date: 1 } },
                    {
                        $facet: {
                            home: [
                                { $group: { _id: "$homeTeam", match: { $first: "$$ROOT" } } },
                                { $replaceRoot: { newRoot: "$match" } },
                            ],
                            away: [
                                { $group: { _id: "$awayTeam", match: { $first: "$$ROOT" } } },
                                { $replaceRoot: { newRoot: "$match" } },
                            ],
                        },
                    },
                ]),
            ]);

            const teamById = new Map<string, any>();
            const teamByName = new Map<string, any>();
            for (const team of teams as any[]) {
                teamById.set(String(team._id), team);
                teamByName.set(String(team.name).trim().toLocaleLowerCase(), team);
            }

            const getTeam = (reference: any) => {
                const candidateId = reference && typeof reference === "object" && reference._id
                    ? String(reference._id)
                    : typeof reference === "string"
                        ? reference
                        : reference?.toString?.() || "";
                const id = /^[0-9a-fA-F]{24}$/.test(candidateId) ? candidateId : "";
                if (id && teamById.has(id)) return teamById.get(id);

                const name = reference && typeof reference === "object"
                    ? reference.name
                    : typeof reference === "string" && !id
                        ? reference
                        : "";
                return name ? teamByName.get(String(name).trim().toLocaleLowerCase()) : undefined;
            };

            const activeTeams = teams as any[];
            const rangersTeam = activeTeams.find((team) => /rangers\s*(intl|international)/i.test(team.name || ""))
                || activeTeams.find((team) => /enugu\s*rangers/i.test(team.name || ""))
                || activeTeams.find((team) => /rangers/i.test(team.name || ""));
            const nextMatchByTeam = new Map<string, any>();

            const rawMatches = [
                ...(matchesBySide[0]?.home || []),
                ...(matchesBySide[0]?.away || []),
            ];

            for (const match of rawMatches as any[]) {
                const homeTeam = getTeam(match.homeTeam);
                const awayTeam = getTeam(match.awayTeam);
                for (const [team, opponent, isHome] of [
                    [homeTeam, awayTeam, true],
                    [awayTeam, homeTeam, false],
                ] as const) {
                    if (!team || !opponent || String(team._id) === String(rangersTeam?._id)) continue;
                    const key = String(team._id);
                    if (!nextMatchByTeam.has(key)) {
                        nextMatchByTeam.set(key, {
                            team: { _id: key, name: team.name, logo: team.logo || null },
                            opponent: { _id: String(opponent._id), name: opponent.name, logo: opponent.logo || null },
                            eventId: String(match._id),
                            date: match.date?.toISOString?.() ?? String(match.date),
                            venue: match.venue || "",
                            isHome,
                        });
                    }
                }
            }

            sportsTeams = Array.from(nextMatchByTeam.values())
                .sort((a, b) => a.team.name.localeCompare(b.team.name));
        } catch (error) {
            console.error("Failed to fetch events for landing page", error);
        }

        return { settings, events, sportsTeams };
    },
    ["homepage-public-data-v2"],
    { revalidate: 60, tags: ["homepage-public-data"] }
);

export default async function Home() {
    const { settings, events, sportsTeams } = await getLandingPageData();
    const ctaText = settings.root_hero_cta_text || "Create and share your event with the world effortlessly today";
    const ctaLabel = settings.root_hero_cta_label || "Create Event";

    let announcements: string[] | undefined;
    if (settings.banner_announcements) {
        try {
            const parsed = typeof settings.banner_announcements === "string"
                ? JSON.parse(settings.banner_announcements)
                : settings.banner_announcements;
            if (Array.isArray(parsed) && parsed.length > 0) announcements = parsed;
        } catch {
            // Use the banner's defaults when the stored setting is invalid.
        }
    }

    return <HomeClient initialEvents={events} initialSportsTeams={sportsTeams} ctaText={ctaText} ctaLabel={ctaLabel} announcements={announcements} />;
}
