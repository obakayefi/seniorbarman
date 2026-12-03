import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/mongodb";
import Setting from "@/models/Setting";
import EventModel from "@/models/Event";
import HomeClient from "@/components/landing/HomeClient";

export const dynamic = "force-dynamic";

const getLandingPageData = unstable_cache(
    async () => {
        await connectDB();
        const settingsList = await Setting.find({}).lean();
        const settings: Record<string, any> = {};
        settingsList.forEach((setting: any) => { settings[setting.key] = setting.value; });

        let events: any[] = [];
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
        } catch (error) {
            console.error("Failed to fetch events for landing page", error);
        }

        return { settings, events };
    },
    ["homepage-public-data-v1"],
    { revalidate: 60, tags: ["homepage-public-data"] }
);

export default async function Home() {
    const { settings, events } = await getLandingPageData();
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

    return <HomeClient initialEvents={events} ctaText={ctaText} ctaLabel={ctaLabel} announcements={announcements} />;
}
