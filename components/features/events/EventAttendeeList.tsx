"use client";

import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    getTicketCheckInStatus,
    getTicketSourceLabel,
    type TicketCheckInStatus,
} from "@/lib/ticketSales";

interface EventAttendeeListProps {
    tickets: any[];
}

const STATUS_FILTER_OPTIONS: Array<"all" | TicketCheckInStatus> = [
    "all",
    "Checked In",
    "Not Checked In",
    "Checked Out",
];

export function EventAttendeeList({ tickets }: EventAttendeeListProps) {
    const [attendeeSearch, setAttendeeSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"all" | TicketCheckInStatus>("all");

    const filteredTickets = useMemo(() => {
        const query = attendeeSearch.trim().toLowerCase();

        return (tickets || []).filter((ticket: any) => {
            const checkInStatus: TicketCheckInStatus = ticket.checkInStatus || getTicketCheckInStatus(ticket);
            if (statusFilter !== "all" && checkInStatus !== statusFilter) {
                return false;
            }

            if (!query) return true;

            const category = String(ticket.ticketType?.name || ticket.stand || "Regular").toLowerCase();
            const fullName = `${ticket.createdBy?.firstName || ""} ${ticket.createdBy?.lastName || ""}`.trim().toLowerCase();
            const holderName = String(ticket.holderName || "").toLowerCase();
            const email = String(ticket.createdBy?.email || "").toLowerCase();
            const ticketNumber = String(ticket.ticketNumber || "").toLowerCase();
            const paymentRef = String(ticket.payment?.reference || "").toLowerCase();

            return (
                holderName.includes(query) ||
                fullName.includes(query) ||
                email.includes(query) ||
                ticketNumber.includes(query) ||
                paymentRef.includes(query) ||
                category.includes(query)
            );
        });
    }, [tickets, attendeeSearch, statusFilter]);

    return (
        <div className="bg-card border border-border dark:border-zinc-800 rounded-sm shadow-sm dark:shadow-black/40 overflow-hidden lg:col-span-2 flex flex-col">
            <div className="p-5 border-b border-border/80 dark:border-zinc-800 bg-muted/20 dark:bg-zinc-900/40 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h3 className="text-foreground text-base font-bold">
                            Attendee List{" "}
                            <span className="text-xs font-semibold text-muted-foreground ml-1">
                                ({filteredTickets.length}
                                {filteredTickets.length !== tickets.length ? ` of ${tickets.length}` : ""})
                            </span>
                        </h3>
                        <p className="text-muted-foreground text-xs mt-0.5">
                            Active ticket holders (paid orders, free registrations, and granted passes)
                        </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <input
                            type="text"
                            placeholder="Search name, email, tier, ref..."
                            value={attendeeSearch}
                            onChange={(e) => setAttendeeSearch(e.target.value)}
                            className="pl-9 pr-3 py-1.5 bg-background border border-border dark:border-zinc-800 rounded-sm text-sm text-foreground placeholder:text-muted-foreground transition-all focus:border-orange-500 focus:ring-1 focus:ring-orange-500/25 outline-none w-full"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {STATUS_FILTER_OPTIONS.map((option) => (
                        <button
                            key={option}
                            type="button"
                            onClick={() => setStatusFilter(option)}
                            className={`px-2.5 py-1 rounded-xs text-[11px] font-semibold transition-colors border ${
                                statusFilter === option
                                    ? "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30"
                                    : "bg-background text-muted-foreground border-border dark:border-zinc-800 hover:text-foreground"
                            }`}
                        >
                            {option === "all" ? "All" : option}
                        </button>
                    ))}
                </div>
            </div>

            <div className="p-0 max-h-[500px] overflow-auto flex-1">
                <Table>
                    <TableHeader className="bg-muted/40 dark:bg-zinc-800/40 sticky top-0 z-10 border-b border-border dark:border-zinc-800">
                        <TableRow className="border-border dark:border-zinc-800">
                            <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold">Holder</TableHead>
                            <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold">Category</TableHead>
                            <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold">Status</TableHead>
                            <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold text-right">Reference</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredTickets.map((ticket: any) => {
                            const category = ticket.ticketType?.name || ticket.stand || "Regular";
                            const checkInStatus: TicketCheckInStatus = ticket.checkInStatus || getTicketCheckInStatus(ticket);
                            const sourceLabel = ticket.sourceLabel || getTicketSourceLabel(ticket);
                            const buyerName = ticket.createdBy
                                ? `${ticket.createdBy.firstName || ""} ${ticket.createdBy.lastName || ""}`.trim()
                                : "";
                            const displayName =
                                ticket.holderName && ticket.holderName !== "Guest"
                                    ? ticket.holderName
                                    : buyerName || "Guest";

                            return (
                                <TableRow key={ticket._id} className="border-border/60 dark:border-zinc-800/60 hover:bg-muted/30 dark:hover:bg-zinc-800/40 transition-colors">
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-foreground font-bold text-sm">{displayName}</span>
                                                {ticket.isCombo && (
                                                    <Badge variant="outline" className="text-[9px] uppercase tracking-wider px-1.5 py-0 rounded-xs border-purple-500/30 text-purple-600 dark:text-purple-400">
                                                        Combo Pass
                                                    </Badge>
                                                )}
                                                {sourceLabel !== "Online" && (
                                                    <Badge variant="outline" className="text-[9px] uppercase tracking-wider px-1.5 py-0 rounded-xs border-sky-500/30 text-sky-600 dark:text-sky-400">
                                                        {sourceLabel}
                                                    </Badge>
                                                )}
                                            </div>
                                            <span className="text-[11px] text-muted-foreground">
                                                {ticket.createdBy?.email || "Walk-in Customer"}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className="bg-muted dark:bg-zinc-800 text-foreground border border-border dark:border-zinc-700 font-bold text-[10px] uppercase tracking-wider rounded-xs">
                                            {category}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        {checkInStatus === "Checked In" ? (
                                            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] uppercase tracking-wider font-bold rounded-xs">
                                                Checked In
                                            </Badge>
                                        ) : checkInStatus === "Checked Out" ? (
                                            <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[10px] uppercase tracking-wider font-bold rounded-xs">
                                                Checked Out
                                            </Badge>
                                        ) : (
                                            <Badge variant="outline" className="text-muted-foreground border-border dark:border-zinc-700 text-[10px] uppercase tracking-wider font-semibold rounded-xs">
                                                Not Checked In
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                                        {String(ticket.ticketNumber || "").slice(-8)}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                        {filteredTickets.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={4} className="text-center py-16 text-muted-foreground text-sm italic">
                                    {tickets.length === 0
                                        ? "No attendees have been issued tickets for this event yet."
                                        : "No attendees found matching your search or filter."}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
