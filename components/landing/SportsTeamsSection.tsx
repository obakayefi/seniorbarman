"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MapPin, Shield } from "lucide-react";
import { getPublicEventUrl } from "@/lib/eventUrls";

interface TeamMatch {
    team: { _id: string; name: string; logo?: string | null };
    opponent: { _id: string; name: string; logo?: string | null };
    eventId: string;
    date: string;
    venue: string;
    isHome: boolean;
}

function ClubMark({ name, logo }: { name: string; logo?: string | null }) {
    return (
        <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-muted p-1">
            {logo ? (
                <Image src={logo} alt={`${name} logo`} width={40} height={40} unoptimized className="size-full object-contain" />
            ) : (
                <Shield className="size-6 text-muted-foreground" aria-hidden="true" />
            )}
        </div>
    );
}

export default function SportsTeamsSection({ teams }: { teams: TeamMatch[] }) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const updateScrollControls = useCallback(() => {
        const element = scrollRef.current;
        if (!element) return;
        setCanScrollLeft(element.scrollLeft > 2);
        setCanScrollRight(element.scrollLeft + element.clientWidth < element.scrollWidth - 2);
    }, []);

    useEffect(() => {
        updateScrollControls();
        const element = scrollRef.current;
        if (!element || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(updateScrollControls);
        observer.observe(element);
        return () => observer.disconnect();
    }, [teams.length, updateScrollControls]);

    const scroll = (direction: "left" | "right") => {
        scrollRef.current?.scrollBy({ left: direction === "right" ? 320 : -320, behavior: "smooth" });
    };

    if (teams.length === 0) return null;

    return (
        <section className="w-full max-w-6xl mx-auto px-4" aria-labelledby="sports-teams-heading">
            <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                    <h2 id="sports-teams-heading" className="text-2xl font-extrabold text-foreground">Next Up in Sports</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">The next fixture for each club</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={() => scroll("left")}
                        disabled={!canScrollLeft}
                        aria-label="Scroll sports matches left"
                        className="flex size-9 items-center justify-center rounded-sm border border-border bg-card text-muted-foreground transition-colors hover:border-orange-500 hover:text-orange-500 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        <ChevronLeft className="size-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => scroll("right")}
                        disabled={!canScrollRight}
                        aria-label="Scroll sports matches right"
                        className="flex size-9 items-center justify-center rounded-sm border border-border bg-card text-muted-foreground transition-colors hover:border-orange-500 hover:text-orange-500 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                        <ChevronRight className="size-4" />
                    </button>
                </div>
            </div>

            <div
                ref={scrollRef}
                onScroll={updateScrollControls}
                className="flex snap-x snap-mandatory gap-4 overflow-x-auto scrollbar-none pb-2"
                style={{ scrollBehavior: "smooth" }}
            >
                {teams.map(({ team, opponent, eventId, date, venue, isHome }) => {
                    const matchDate = new Date(date);
                    const dateLabel = matchDate.toLocaleDateString("en-NG", {
                        timeZone: "Africa/Lagos",
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                    });
                    const timeLabel = matchDate.toLocaleTimeString("en-NG", {
                        timeZone: "Africa/Lagos",
                        hour: "numeric",
                        minute: "2-digit",
                    });

                    return (
                        <article
                            key={team._id}
                            className="w-[min(86vw,340px)] shrink-0 snap-start overflow-hidden rounded-sm border border-border bg-card"
                        >
                            <div className="flex items-center justify-between border-b border-border bg-muted/30 px-4 py-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <ClubMark name={team.name} logo={team.logo} />
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-extrabold text-foreground">{team.name}</p>
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-orange-500">Next match</p>
                                    </div>
                                </div>
                                <span className="shrink-0 rounded-sm border border-border bg-background px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                                    {isHome ? "Home" : "Away"}
                                </span>
                            </div>

                            <div className="p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
                                        <ClubMark name={isHome ? team.name : opponent.name} logo={isHome ? team.logo : opponent.logo} />
                                        <span className="line-clamp-2 text-xs font-bold text-foreground">
                                            {isHome ? team.name : opponent.name}
                                        </span>
                                    </div>
                                    <span className="shrink-0 text-xs font-black text-orange-500">VS</span>
                                    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
                                        <ClubMark name={isHome ? opponent.name : team.name} logo={isHome ? opponent.logo : team.logo} />
                                        <span className="line-clamp-2 text-xs font-bold text-foreground">
                                            {isHome ? opponent.name : team.name}
                                        </span>
                                    </div>
                                </div>

                                <div className="mt-4 flex min-h-10 items-center justify-between gap-3 border-t border-border pt-3 text-xs">
                                    <div>
                                        <p className="font-bold text-foreground">{dateLabel} · {timeLabel}</p>
                                        {venue && (
                                            <p className="mt-1 flex max-w-[190px] items-center gap-1 truncate text-muted-foreground">
                                                <MapPin className="size-3 shrink-0 text-orange-500" />
                                                <span className="truncate">{venue}</span>
                                            </p>
                                        )}
                                    </div>
                                    <Link
                                        href={getPublicEventUrl({
                                            _id: eventId,
                                            type: "sports",
                                            homeTeam: isHome ? team : opponent,
                                            awayTeam: isHome ? opponent : team,
                                        })}
                                        className="shrink-0 rounded-sm bg-orange-500 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wide text-white transition-colors hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                                    >
                                        View match
                                    </Link>
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
