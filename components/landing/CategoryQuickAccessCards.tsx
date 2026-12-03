"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GiSoccerBall } from "react-icons/gi";
import { MdCelebration } from "react-icons/md";
import { ArrowRight } from "lucide-react";

export default function CategoryQuickAccessCards() {
    const router = useRouter();

    // const openRangersTeam = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    //     event.preventDefault();
    //     try {
    //         const response = await fetch("/api/teams/lookup?query=Rangers");
    //         if (response.ok) {
    //             const data = await response.json();
    //             const teamId = data.team?.id || data.team?._id;
    //             if (teamId) {
    //                 router.push(`/teams/${encodeURIComponent(teamId)}`);
    //                 return;
    //             }
    //         }

    //         // Fall back to the existing team list endpoint if the lookup route
    //         // is unavailable or the stored team uses a different name variant.
    //         const teamsResponse = await fetch("/api/teams");
    //         if (!teamsResponse.ok) throw new Error("Could not load teams");
    //         const teamsData = await teamsResponse.json();
    //         const team = (teamsData.teams || []).find((candidate: { name?: string }) =>
    //             candidate.name?.toLocaleLowerCase().includes("rangers")
    //         );
    //         if (!team?._id) throw new Error("Rangers team was not found");
    //         router.push(`/teams/${encodeURIComponent(team._id)}`);
    //     } catch (error) {
    //         console.error("Could not open Rangers team", error);
    //         router.push("/teams");
    //     }
    // };

    return (
        <section className="w-full max-w-6xl mx-auto px-4">
            <div className="flex w-full snap-x snap-mandatory gap-4 overflow-x-auto scrollbar-none px-1 pb-2 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0">

                {/* Football Matches Card */}
                <Link href="/teams" className="group relative min-w-[84%] snap-start overflow-hidden rounded-sm h-52 shadow-lg cursor-pointer block sm:min-w-[48%] md:min-w-0">
                    <Image src="/nigeria-football-card.jpg" alt="" fill priority sizes="(max-width: 768px) 84vw, 33vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/15 to-black/75" />
                    <div className="absolute inset-0 p-6 flex flex-col justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-sm bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-bold text-white border border-white/20 w-fit uppercase tracking-wider">
                            <GiSoccerBall className="text-green-400" />
                            Sports
                        </span>
                        <div>
                            <h3 className="text-white text-xl font-extrabold leading-tight mb-1">
                                NPFL 2026 Matches
                            </h3>
                            <div className="flex items-center gap-1.5 mt-2">
                                <span className="text-xs font-bold text-white/70">View Teams &amp; Fixtures</span>
                                <ArrowRight className="w-3.5 h-3.5 text-white/70" />
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Rangers International Card */}
                <Link href="/rangers" className="group relative min-w-[84%] snap-start overflow-hidden rounded-sm h-52 shadow-lg cursor-pointer block sm:min-w-[48%] md:min-w-0">
                    <Image src="/nnamdi-azikiwe-stadium.jpg" alt="" fill priority sizes="(max-width: 768px) 84vw, 33vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/15 to-black/75" />
                    <div className="absolute inset-0 p-6 flex flex-col justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-sm bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-bold text-white border border-white/20 w-fit uppercase tracking-wider">
                            <GiSoccerBall className="text-red-400" />
                            Sports
                        </span>
                        <div>
                            <h3 className="text-white text-xl font-extrabold leading-tight mb-1">
                                Rangers International
                            </h3>
                            <div className="flex items-center gap-1.5 mt-2">
                                <span className="text-xs font-bold text-white/70">Fixtures &amp; Tickets</span>
                                <ArrowRight className="w-3.5 h-3.5 text-white/70" />
                            </div>
                        </div>
                    </div>
                </Link>

                {/* Events / Concerts Card */}
                <Link href="/events" className="group relative min-w-[84%] snap-start overflow-hidden rounded-sm h-52 shadow-lg cursor-pointer block sm:min-w-[48%] md:min-w-0">
                    <Image src="/party-in-the-park.jpeg" alt="" fill loading="lazy" sizes="(max-width: 768px) 84vw, 33vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-b from-black/15 to-black/75" />
                    <div className="absolute inset-0 p-6 flex flex-col justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-sm bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-bold text-white border border-white/20 w-fit uppercase tracking-wider">
                            <MdCelebration className="text-yellow-400" />
                            Events
                        </span>
                        <div>
                            <h3 className="text-white text-xl font-extrabold leading-tight mb-1">
                                Concerts &amp;
                                <br />Parties
                            </h3>
                            <div className="flex items-center gap-1.5 mt-2">
                                <span className="text-xs font-bold text-white/70">Browse events</span>
                                <ArrowRight className="w-3.5 h-3.5 text-white/70" />
                            </div>
                        </div>
                    </div>
                </Link>
            </div>
        </section>
    );
}
