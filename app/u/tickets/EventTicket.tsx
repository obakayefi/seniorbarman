"use client"
import { FaTrashCan } from "react-icons/fa6";
import Link from "next/link";
import { toast } from "sonner";
import api from "@/lib/axios";
import { AlertTriangle } from "lucide-react";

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
        : event.title;

    return (
        <Link href={`/u/tickets/${event._id}`} className="block overflow-hidden rounded-sm">
            <div
                className="group relative flex min-h-[280px] flex-col justify-end overflow-hidden rounded-sm border border-border bg-cover bg-center shadow-sm transition duration-300 hover:border-orange-500/60"
                style={{ backgroundImage: `url(${event.image || "/header-bg.png"})` }}
            >
                <div className="absolute inset-0 bg-black/60 transition-colors duration-300 group-hover:bg-black/50" />
                <div className="relative z-10 flex flex-1 flex-col justify-end gap-5 p-6 sm:p-8">
                    <h2 className="text-2xl font-black leading-tight tracking-tight text-white drop-shadow-lg sm:text-3xl">
                        {title}
                    </h2>
                    <span className="inline-flex w-fit items-center justify-center rounded-sm bg-orange-500 px-6 py-3 text-xs font-black uppercase tracking-[0.18em] text-white transition-colors group-hover:bg-orange-600">
                        View tickets
                    </span>
                </div>
            </div>
        </Link>
    )
}

export default EventTicket
