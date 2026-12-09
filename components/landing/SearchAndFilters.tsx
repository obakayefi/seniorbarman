"use client";

import React from "react";
import { EventSearchBar } from "@/components/ui/EventSearchBar";

const dateFilters = [
    { label: "All", value: "" },
    { label: "This Week", value: "this-week" },
    { label: "This Month", value: "this-month" },
];

interface SearchAndFiltersProps {
    onFilterChange?: (filter: string) => void;
    onSearch?: (query: string) => void;
    activeFilter?: string;
}

export default function SearchAndFilters({ onFilterChange, onSearch, activeFilter = "" }: SearchAndFiltersProps) {
    return (
        <section aria-label="Find events" className="mx-auto w-full max-w-6xl px-4">
            {/* Search Bar Row with Date Filters inline */}
            <div className="rounded-xl border border-border/70 bg-card/80 p-3 shadow-sm backdrop-blur sm:p-4">
            <div className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                    <EventSearchBar placeholder="Search events by name, venue, or details" onSearch={onSearch} />
                </div>

                {/* Inline Date Filter Pills */}
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-none border-t border-border/60 pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                    {dateFilters.map((filter) => {
                        const isActive = activeFilter === filter.value;
                        return (
                            <button
                                key={filter.value}
                                type="button"
                                onClick={() => onFilterChange?.(filter.value)}
                                className={`flex-shrink-0 rounded-sm px-4 py-2.5 text-[11px] font-bold transition-all duration-200 cursor-pointer border ${
                                    isActive
                                        ? "bg-orange-500 text-white border-orange-500 shadow-sm shadow-orange-950/20"
                                        : "bg-background text-muted-foreground border-border hover:border-orange-300 hover:text-foreground"
                                }`}
                            >
                                {filter.label}
                            </button>
                        );
                    })}
                </div>
            </div>
            </div>
        </section>
    );
}
