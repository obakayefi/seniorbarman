"use client";

import React, { useState } from "react";
import AnnouncementBanner from "@/components/landing/AnnouncementBanner";
import LandingHeroBanner from "@/components/landing/LandingHeroBanner";
import CategoryQuickAccessCards from "@/components/landing/CategoryQuickAccessCards";
import SearchAndFilters from "@/components/landing/SearchAndFilters";
import DiscoverEventsSection from "@/components/landing/DiscoverEventsSection";
import SportsTeamsSection from "@/components/landing/SportsTeamsSection";
import FloatingSupport from "@/components/landing/FloatingSupport";

interface HomeClientProps {
    initialEvents: any[];
    initialSportsTeams: any[];
    ctaText: string;
    ctaLabel: string;
    announcements?: string[];
}

export default function HomeClient({ initialEvents, initialSportsTeams, ctaText, ctaLabel, announcements }: HomeClientProps) {
    const [activeFilter, setActiveFilter] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [events, setEvents] = useState(initialEvents);
    const [loading, setLoading] = useState(false);

    const loadEvents = async (filter: string, search: string) => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ type: "event", limit: "16" });
            if (filter) params.set("dateFilter", filter);
            if (search) params.set("q", search);
            const url = `/api/events?${params.toString()}`;
            const res = await fetch(url);
            const data = await res.json();
            if (data.events) {
                const formatted = data.events.map((e: any) => ({
                    _id: String(e._id),
                    title: e.title || "",
                    date: e.date ? new Date(e.date).toISOString() : String(e.date),
                    venue: e.venue || "",
                    image: e.image || null,
                    description: e.description || "",
                    requiresApplication: Boolean(e.requiresApplication),
                    isAudition: Boolean(e.isAudition),
                    applicationFee: Number(e.applicationFee) || 0,
                    ctaText: e.ctaText || "Book Ticket",
                    ticketTypes: (e.ticketTypes || []).map((t: any) => ({
                        name: t.name,
                        price: t.price,
                    })),
                }));
                setEvents(formatted);
            }
        } catch (err) {
            console.error("Failed to search or filter events", err);
        } finally {
            setLoading(false);
        }
    };

    const handleFilterChange = (filter: string) => {
        setActiveFilter(filter);
        void loadEvents(filter, searchQuery);
    };

    const handleSearch = (query: string) => {
        setSearchQuery(query);
        void loadEvents(activeFilter, query);
    };

    return (
        <div className="min-h-screen bg-background text-foreground transition-colors">
            {/* Top announcement ticker */}
            <AnnouncementBanner announcements={announcements} />

            {/* Orange CTA sub-banner */}
            <LandingHeroBanner
                ctaText={ctaText}
                ctaLabel={ctaLabel}
                ctaHref="/u/organizer/events/create"
            />

            {/* Main content area */}
            <main className="w-full flex flex-col items-center gap-8 py-8">

                {/* Category Quick Access Cards */}
                <CategoryQuickAccessCards />

                {/* Search + Date Filters */}
                <SearchAndFilters activeFilter={activeFilter} onFilterChange={handleFilterChange} onSearch={handleSearch} />

                {/* Next fixture for each active team */}
                <SportsTeamsSection teams={initialSportsTeams} />

                {/* Discover Events section */}
                <DiscoverEventsSection events={events} isLoading={loading} />
            </main>

            {/* Floating support widget */}
            <FloatingSupport />
        </div>
    );
}
