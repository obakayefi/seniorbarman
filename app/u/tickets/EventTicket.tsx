"use client"
import { FaTrashCan } from "react-icons/fa6";
import Link from "next/link";
import { toast } from "sonner";
import api from "@/lib/axios";
import { AlertTriangle, CalendarDays, MapPin, ArrowUpRight } from "lucide-react";

const EventTicket = ({ event }: { event: any }) => {
    // Don't render if event is null or missing ID
    if (!event || !event._id) {
        return null;
    }

    const handleDeleteOrphaned = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (!confirm("This event has been deleted. Are you sure you want to clear all associated tickets?")) return;

        try {
            const res = await api.delete(`/tickets?eventId=${event._id}`);
            if (res.data.success) {
                toast.success(res.data.message);
                window.location.reload();
            }
        } catch (error: any) {
            toast.error("Failed to delete tickets: " + (error.response?.data?.error || error.message));
        }
    };

    if (event.isOrphaned) {
        return (
            <div className='group relative border border-red-500/20 bg-red-500/5 flex flex-col rounded-sm shadow-sm overflow-hidden min-h-[300px]'>
                <section className="flex justify-between border-b border-red-500/10 p-4 px-6 bg-red-500/5">
                    <div className="flex items-center gap-2 text-red-500 font-black uppercase tracking-widest text-[10px]">
                        <AlertTriangle size={14} />
                        <span>Event Deleted</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground text-[10px] font-black uppercase tracking-widest">
                        <span>Tickets Nullified</span>
                    </div>
                </section>

                <section className='flex flex-col items-center justify-center gap-4 py-8 px-6 flex-1'>
                    <h2 className='text-2xl font-black text-foreground text-center leading-tight tracking-tighter uppercase grayscale opacity-50'>Deleted Event</h2>
                    <p className="text-muted-foreground text-xs text-center max-w-[250px]">All tickets associated with this event are no longer valid for check-in.</p>
                </section>

                <div className="p-6 bg-muted/20 border-t border-red-500/10 space-y-4">
                    <button
                        onClick={handleDeleteOrphaned}
                        className="w-full flex items-center justify-center gap-2 py-3 bg-red-600 hover:bg-red-700 text-white rounded-sm font-black uppercase text-[10px] tracking-widest transition-all duration-300 shadow-lg shadow-red-900/20"
                    >
                        <FaTrashCan size={14} />
                        Clear Orphaned Tickets
                    </button>
                </div>
            </div>
        );
    }

    if (event.type !== "sports" && event.type !== "event") return null;

    const title = event.type === "sports"
        ? `${event.homeTeam?.name || event.homeTeam} vs ${event.awayTeam?.name || event.awayTeam}`
        : event.title || 'Untitled Event';
    const dateValue = event.date ? new Date(event.date) : null;
    const formattedEventDate = dateValue && !Number.isNaN(dateValue.getTime())
        ? new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short' }).format(dateValue)
        : null;
    const venue = typeof event.venue === 'string' ? event.venue.trim() : '';

    return (
        <Link
            href={`/u/tickets/${event._id}`}
            aria-label={`View tickets for ${title}`}
            className="group relative isolate block rounded-xl p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-4 focus-visible:ring-offset-background"
        >
            <div aria-hidden="true" className="absolute inset-1.5 translate-x-1.5 translate-y-1.5 rounded-xl border border-orange-500/20 bg-zinc-900/90 transition-transform duration-300 motion-reduce:transition-none [@media(hover:hover)]:group-hover:translate-x-2 [@media(hover:hover)]:group-hover:translate-y-2" />
            <div className="relative flex min-h-[200px] flex-col justify-between overflow-hidden rounded-xl border border-white/15 bg-zinc-950 transition-[border-color,transform] duration-300 motion-reduce:transition-none [@media(hover:hover)]:group-hover:-translate-y-0.5 [@media(hover:hover)]:group-hover:border-orange-400/50">
                <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-cover bg-center transition-transform duration-700 motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-105"
                    style={{ backgroundImage: `url(${event.image || "/header-bg.png"})` }}
                />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/95" />

                <span className="absolute left-4 top-4 z-10 rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.18em] text-white/90 backdrop-blur-md">
                    {event.type === 'sports' ? 'Football match' : 'Event'}
                </span>

                <div className="relative z-10 space-y-2.5 p-4 pt-12">
                    <h2 className="line-clamp-2 text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">
                        {title}
                    </h2>

                    {(formattedEventDate || venue) && (
                        <div className="grid grid-cols-2 gap-2 border-t border-dashed border-white/30 pt-2.5 text-[10px] font-semibold text-white/80 sm:gap-3 sm:text-[11px]">
                            {formattedEventDate && (
                                <span className="flex min-w-0 items-center gap-2">
                                    <CalendarDays size={13} className="shrink-0 text-orange-400" />
                                    <span className="truncate">{formattedEventDate}</span>
                                </span>
                            )}
                            {venue && (
                                <span className="flex min-w-0 items-center gap-2 sm:justify-end">
                                    <MapPin size={13} className="shrink-0 text-orange-400" />
                                    <span className="truncate">{venue}</span>
                                </span>
                            )}
                        </div>
                    )}

                    <span className="inline-flex w-full items-center justify-between rounded-lg border border-orange-300/30 bg-orange-500 px-3 py-2.5 text-[9px] font-black uppercase tracking-[0.18em] text-white transition-colors [@media(hover:hover)]:group-hover:bg-orange-400 sm:w-auto sm:min-w-36">
                        View tickets
                        <ArrowUpRight size={15} />
                    </span>
                </div>
            </div>
        </Link>
    )
}

export default EventTicket
