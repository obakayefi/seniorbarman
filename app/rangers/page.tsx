"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
    Calendar,
    CalendarX2,
    CheckCircle2,
    Heart,
    MapPin,
    Shield,
    Sparkles,
    Ticket,
    Trophy,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/axios";
import { useApp } from "@/context/AppContext";
import { HunchoRoleChecker } from "@/lib/helpers";
import HeroCountdown from "@/components/ui/hero-countdown";
import HowItWorks from "@/components/ui/how-it-works";
import LandingEventCard from "@/components/landing/LandingEventCard";
import { DownloadTeamQR } from "@/components/features/download-team-qr";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { BookEventModal } from "@/components/modals/book-event";
import { Spinner } from "@/components/ui/spinner";
import { getPublicEventUrl } from "@/lib/eventUrls";

type FixtureFilter = "all" | "home" | "away";

function getTeamId(team: any): string {
    if (!team) return "";
    return typeof team === "string" ? team : String(team._id || "");
}

function getTeamName(team: any): string {
    if (!team) return "";
    return typeof team === "string" ? team : String(team.name || "");
}

function findRangersTeam(teams: any[]) {
    const active = teams.filter((t) => !t?.isArchived);
    const pool = active.length > 0 ? active : teams;

    return (
        pool.find((t) => /rangers\s*(intl|international)/i.test(t?.name || "")) ||
        pool.find((t) => /enugu\s*rangers/i.test(t?.name || "")) ||
        pool.find((t) => /rangers/i.test(t?.name || "")) ||
        null
    );
}

export default function RangersPage() {
    const { user } = useApp();
    const [rangersTeam, setRangersTeam] = useState<any>(null);
    const [rangersMatches, setRangersMatches] = useState<any[]>([]);
    const [fixtureFilter, setFixtureFilter] = useState<FixtureFilter>("all");
    const [isFav, setIsFav] = useState(false);
    const [savingFav, setSavingFav] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        async function loadRangersHub() {
            try {
                const [teamsRes, eventsRes, favRes] = await Promise.all([
                    api.get("/teams"),
                    api.get("/events?type=sports&limit=100"),
                    api.get("/user/favorite-team").catch(() => null),
                ]);

                if (cancelled) return;

                const teamList = teamsRes.data?.teams || [];
                const rangers = findRangersTeam(teamList);
                setRangersTeam(rangers);

                const allSports = eventsRes.data?.events || [];
                const rangersId = rangers ? String(rangers._id) : "";

                const matched = allSports
                    .filter((match: any) => {
                        const homeId = getTeamId(match.homeTeam);
                        const awayId = getTeamId(match.awayTeam);
                        if (rangersId) {
                            return homeId === rangersId || awayId === rangersId;
                        }
                        return (
                            /rangers/i.test(getTeamName(match.homeTeam)) ||
                            /rangers/i.test(getTeamName(match.awayTeam))
                        );
                    })
                    .sort(
                        (a: any, b: any) =>
                            new Date(a.date).getTime() - new Date(b.date).getTime()
                    );

                setRangersMatches(matched);

                if (rangersId) {
                    const serverFavId =
                        favRes?.data?.favoriteTeam?._id || favRes?.data?.favoriteTeam;
                    const localFavId =
                        typeof window !== "undefined"
                            ? localStorage.getItem("favoriteTeamId")
                            : null;
                    setIsFav(String(serverFavId || localFavId || "") === rangersId);
                }
            } catch (error) {
                console.error("Failed to load Rangers Intl hub", error);
                toast.error("Could not load Rangers Intl fixtures right now");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadRangersHub();
        return () => {
            cancelled = true;
        };
    }, []);

    const toggleFavorite = async () => {
        if (!rangersTeam?._id) return;
        const teamId = String(rangersTeam._id);
        const nextFav = isFav ? null : teamId;

        try {
            setSavingFav(true);
            setIsFav(!isFav);

            if (nextFav) {
                localStorage.setItem("favoriteTeamId", nextFav);
            } else {
                localStorage.removeItem("favoriteTeamId");
            }
            window.dispatchEvent(new Event("storage"));

            if (user) {
                await api.post("/user/favorite-team", { teamId: nextFav });
                toast.success(
                    nextFav
                        ? `${rangersTeam.name} set as your favorite club!`
                        : `Removed ${rangersTeam.name} from favorites`
                );
            } else {
                toast.success(
                    nextFav
                        ? `${rangersTeam.name} saved as your favorite club!`
                        : `Removed ${rangersTeam.name} from favorites`
                );
            }
        } catch (error) {
            setIsFav(isFav);
            toast.error("Failed to update favorite club");
        } finally {
            setSavingFav(false);
        }
    };

    const rangersId = rangersTeam ? String(rangersTeam._id) : "";

    const isHomeMatch = (match: any) => {
        if (rangersId) return getTeamId(match.homeTeam) === rangersId;
        return /rangers/i.test(getTeamName(match.homeTeam));
    };

    const homeCount = useMemo(
        () => rangersMatches.filter(isHomeMatch).length,
        [rangersMatches, rangersId]
    );
    const awayCount = rangersMatches.length - homeCount;

    const filteredMatches = useMemo(() => {
        if (fixtureFilter === "home") return rangersMatches.filter(isHomeMatch);
        if (fixtureFilter === "away") return rangersMatches.filter((m) => !isHomeMatch(m));
        return rangersMatches;
    }, [rangersMatches, fixtureFilter, rangersId]);

    const nextMatch = rangersMatches[0] || null;
    const activeTicketTiers = useMemo(
        () => (rangersTeam?.ticketTypes || []).filter((t: any) => t?.isActive !== false),
        [rangersTeam]
    );

    const canShareTeam =
        HunchoRoleChecker(user?.role) ||
        Boolean(
            user?.role === "team_manager" &&
            rangersTeam?.managers?.some(
                (m: any) => String(typeof m === "string" ? m : m?._id) === user.id
            )
        );

    const clubName = rangersTeam?.name || "Rangers International FC";
    const clubLogo = rangersTeam?.logo || "/clubs/rangers-logo.png";
    const clubStadium = rangersTeam?.stadium || "Nnamdi Azikiwe Stadium, Enugu";
    const clubDescription =
        rangersTeam?.description ||
        "Official matchday ticketing hub for the Flying Antelopes. Secure verified QR stand tickets for every home and featured fixture at The Cathedral.";

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
                <Spinner className="text-red-600 scale-150" />
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Loading Rangers Intl Club Hub...
                </p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background text-foreground">
            {/* Club Hero */}
            <section className="relative overflow-hidden bg-zinc-950 text-white border-b border-red-900/40">
                <div
                    className="absolute inset-0 bg-cover bg-center opacity-35"
                    style={{ backgroundImage: "url(/header-bg.png)" }}
                />
                <div className="absolute inset-0 bg-gradient-to-br from-black/95 via-black/80 to-red-950/75" />
                <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-red-600/20 blur-3xl pointer-events-none" />

                <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                        {/* Left: Club Identity */}
                        <div className="lg:col-span-7 space-y-6">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="inline-flex items-center gap-1.5 bg-red-600 text-white text-[11px] font-black uppercase tracking-widest px-3 py-1 rounded-xs shadow-sm">
                                    <Trophy className="w-3.5 h-3.5" />
                                    Official Club Hub
                                </span>
                                <span className="inline-flex items-center gap-1.5 bg-white/10 border border-white/15 text-zinc-200 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-xs">
                                    <Sparkles className="w-3.5 h-3.5 text-red-400" />
                                    The Flying Antelopes
                                </span>
                            </div>

                            <div className="flex items-center gap-4 sm:gap-5">
                                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-sm bg-white/10 border border-white/20 backdrop-blur-md p-2.5 shrink-0 shadow-lg">
                                    <Image
                                        src={clubLogo}
                                        alt={clubName}
                                        fill
                                        className="object-contain p-2"
                                        priority
                                    />
                                </div>
                                <div>
                                    <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-none">
                                        {clubName}
                                    </h1>
                                    <p className="flex items-center gap-1.5 text-sm text-red-300 font-semibold mt-2">
                                        <MapPin className="w-4 h-4 text-red-500 shrink-0" />
                                        {clubStadium}
                                    </p>
                                </div>
                            </div>

                            <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
                                {clubDescription}
                            </p>

                            {/* Quick Club Stats */}
                            <div className="grid grid-cols-3 gap-3 max-w-lg pt-1">
                                <div className="bg-white/5 border border-white/10 rounded-sm px-3.5 py-2.5">
                                    <div className="text-xl sm:text-2xl font-black text-white">
                                        {rangersMatches.length}
                                    </div>
                                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">
                                        Active Fixtures
                                    </div>
                                </div>
                                <div className="bg-white/5 border border-white/10 rounded-sm px-3.5 py-2.5">
                                    <div className="text-xl sm:text-2xl font-black text-red-400">
                                        {homeCount}
                                    </div>
                                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">
                                        Home Games
                                    </div>
                                </div>
                                <div className="bg-white/5 border border-white/10 rounded-sm px-3.5 py-2.5">
                                    <div className="text-xl sm:text-2xl font-black text-white">
                                        {activeTicketTiers.length || "—"}
                                    </div>
                                    <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">
                                        Official Stands
                                    </div>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                                <a
                                    href="#fixtures"
                                    className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider px-5 py-3 rounded-sm shadow-md shadow-red-900/40 transition-colors"
                                >
                                    <Ticket className="w-4 h-4" />
                                    View Match Tickets
                                </a>

                                {rangersTeam?._id && (
                                    <button
                                        type="button"
                                        onClick={toggleFavorite}
                                        disabled={savingFav}
                                        className={`inline-flex items-center gap-2 px-4 py-3 rounded-sm text-xs font-bold uppercase tracking-wider border transition-colors ${isFav
                                                ? "bg-white text-red-600 border-white"
                                                : "bg-white/10 hover:bg-white/15 text-white border-white/20"
                                            }`}
                                    >
                                        <Heart className={`w-4 h-4 ${isFav ? "fill-red-600" : ""}`} />
                                        {isFav ? "Following Club" : "Follow Rangers Intl"}
                                    </button>
                                )}

                                {canShareTeam && rangersTeam && <DownloadTeamQR team={rangersTeam} />}

                                <Link
                                    href="/teams"
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-300 hover:text-white px-2 py-2 transition-colors"
                                >
                                    <Shield className="w-3.5 h-3.5 text-red-400" />
                                    All Clubs Directory
                                </Link>
                            </div>
                        </div>

                        {/* Right: Next Match Spotlight Card */}
                        <div className="lg:col-span-5">
                            {nextMatch ? (
                                <div className="bg-black/80 backdrop-blur-md border border-red-500/30 rounded-sm p-5 sm:p-7 shadow-2xl space-y-5">
                                    <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                                        <span className="text-[11px] font-black uppercase tracking-widest text-red-400">
                                            Next Matchday Spotlight
                                        </span>
                                        <span
                                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-xs ${isHomeMatch(nextMatch)
                                                    ? "bg-red-600/20 text-red-300 border border-red-500/40"
                                                    : "bg-zinc-800 text-zinc-300 border border-zinc-700"
                                                }`}
                                        >
                                            {isHomeMatch(nextMatch) ? "Home Fixture" : "Away Fixture"}
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex-1 flex flex-col items-center text-center gap-2 min-w-0">
                                            <div className="relative w-14 h-14 rounded-full bg-zinc-900 border border-zinc-700 p-2">
                                                <Image
                                                    src={nextMatch.homeTeam?.logo || "/clubs/rangers-logo.png"}
                                                    alt={getTeamName(nextMatch.homeTeam) || "Home"}
                                                    fill
                                                    className="object-contain p-2"
                                                />
                                            </div>
                                            <span className="text-xs sm:text-sm font-black truncate w-full">
                                                {getTeamName(nextMatch.homeTeam) || "Home Team"}
                                            </span>
                                        </div>

                                        <span className="h-8 w-8 rounded-full bg-red-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                                            VS
                                        </span>

                                        <div className="flex-1 flex flex-col items-center text-center gap-2 min-w-0">
                                            <div className="relative w-14 h-14 rounded-full bg-zinc-900 border border-zinc-700 p-2">
                                                <Image
                                                    src={nextMatch.awayTeam?.logo || "/clubs/rangers-logo.png"}
                                                    alt={getTeamName(nextMatch.awayTeam) || "Away"}
                                                    fill
                                                    className="object-contain p-2"
                                                />
                                            </div>
                                            <span className="text-xs sm:text-sm font-black truncate w-full">
                                                {getTeamName(nextMatch.awayTeam) || "Away Team"}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 text-xs bg-zinc-900/70 border border-zinc-800 rounded-sm p-3">
                                        <div className="flex items-center gap-2 text-zinc-300">
                                            <Calendar className="w-4 h-4 text-red-500 shrink-0" />
                                            <span className="truncate font-semibold">
                                                {new Date(nextMatch.date).toLocaleDateString("en-NG", {
                                                    weekday: "short",
                                                    month: "short",
                                                    day: "numeric",
                                                })}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-zinc-300">
                                            <MapPin className="w-4 h-4 text-red-500 shrink-0" />
                                            <span className="truncate font-semibold">
                                                {nextMatch.venue || clubStadium}
                                            </span>
                                        </div>
                                    </div>

                                    <HeroCountdown targetDate={nextMatch.date} />

                                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                                        <Dialog>
                                            <DialogTrigger asChild>
                                                <button
                                                    type="button"
                                                    className="flex-1 bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase tracking-wider py-3 px-4 rounded-sm transition-colors cursor-pointer"
                                                >
                                                    Buy Match Tickets
                                                </button>
                                            </DialogTrigger>
                                            <BookEventModal eventId={String(nextMatch._id)} />
                                        </Dialog>
                                        <Link
                                            href={getPublicEventUrl(nextMatch)}
                                            className="inline-flex items-center justify-center bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-xs uppercase tracking-wider py-3 px-4 rounded-sm transition-colors"
                                        >
                                            Match Info
                                        </Link>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-black/75 backdrop-blur-md border border-white/10 rounded-sm p-8 text-center space-y-4">
                                    <div className="mx-auto w-14 h-14 rounded-full bg-red-600/15 border border-red-500/30 flex items-center justify-center">
                                        <CalendarX2 className="w-7 h-7 text-red-400" />
                                    </div>
                                    <div className="space-y-1.5">
                                        <h2 className="text-lg font-black uppercase tracking-tight">
                                            Next Fixture Coming Soon
                                        </h2>
                                        <p className="text-xs text-zinc-400 leading-relaxed max-w-xs mx-auto">
                                            There are no upcoming {clubName} fixtures on sale right now. Follow the club to keep them pinned in your feed.
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Fixtures Section */}
            <section id="fixtures" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-4">
                    <div>
                        <span className="text-[11px] font-black uppercase tracking-widest text-red-600 dark:text-red-400">
                            Matchday Calendar
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
                            {clubName} Fixtures
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Live fixtures pulled directly from {clubName}&apos;s database schedule
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5 bg-muted p-1 rounded-sm w-fit">
                        {(
                            [
                                { key: "all", label: `All (${rangersMatches.length})` },
                                { key: "home", label: `Home (${homeCount})` },
                                { key: "away", label: `Away (${awayCount})` },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setFixtureFilter(tab.key)}
                                className={`px-3 py-1.5 rounded-xs text-xs font-bold transition-colors ${fixtureFilter === tab.key
                                        ? "bg-red-600 text-white shadow-xs"
                                        : "text-muted-foreground hover:text-foreground"
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {filteredMatches.length === 0 ? (
                    <div className="py-16 px-6 text-center bg-card border border-dashed border-border rounded-sm space-y-3">
                        <CalendarX2 className="w-10 h-10 text-muted-foreground mx-auto" />
                        <h3 className="text-base font-bold text-foreground">
                            No {fixtureFilter === "all" ? "" : `${fixtureFilter} `}fixtures scheduled right now
                        </h3>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                            Check back soon for newly published match tickets or explore other clubs in the directory.
                        </p>
                        {fixtureFilter !== "all" && (
                            <button
                                type="button"
                                onClick={() => setFixtureFilter("all")}
                                className="mt-2 inline-flex items-center justify-center bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded-sm"
                            >
                                Show All Fixtures
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredMatches.map((match) => (
                            <LandingEventCard
                                key={match._id}
                                event={{
                                    _id: String(match._id),
                                    title:
                                        match.title ||
                                        `${getTeamName(match.homeTeam) || "Home"} vs ${getTeamName(match.awayTeam) || "Away"
                                        }`,
                                    date: match.date?.toISOString?.() ?? String(match.date),
                                    venue: match.venue || clubStadium,
                                    image: match.image,
                                    type: "sports",
                                    homeTeam: match.homeTeam,
                                    awayTeam: match.awayTeam,
                                    ticketTypes: match.ticketTypes,
                                    requiresApplication: match.requiresApplication,
                                    isAudition: match.isAudition,
                                    applicationFee: match.applicationFee,
                                }}
                            />
                        ))}
                    </div>
                )}
            </section>

            {/* Official DB Stand Tiers */}
            {activeTicketTiers.length > 0 && (
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pb-12 space-y-6">
                    <div className="border-b border-border pb-4">
                        <span className="text-[11px] font-black uppercase tracking-widest text-red-600 dark:text-red-400">
                            The Cathedral Seating
                        </span>
                        <h2 className="text-2xl font-black tracking-tight mt-1">
                            Official Stadium Stands &amp; Pricing
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Configured matchday stands for {clubName}
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {activeTicketTiers.map((tier: any, idx: number) => (
                            <div
                                key={tier._id || `${tier.name}-${idx}`}
                                className="bg-card border border-border rounded-sm p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-red-500/40 transition-colors"
                            >
                                <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <h3 className="font-black text-base text-foreground">
                                            {tier.name}
                                        </h3>
                                        <span className="text-lg font-black text-red-600 dark:text-red-400 shrink-0">
                                            {Number(tier.price) > 0
                                                ? `₦${Number(tier.price).toLocaleString("en-NG")}`
                                                : "Free"}
                                        </span>
                                    </div>
                                    {Array.isArray(tier.perks) && tier.perks.length > 0 && (
                                        <ul className="space-y-1.5 text-xs text-muted-foreground">
                                            {tier.perks.map((perk: string, pIdx: number) => (
                                                <li key={pIdx} className="flex items-center gap-2">
                                                    <CheckCircle2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                    <span>{perk}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* <HowItWorks /> */}
        </div>
    );
}
