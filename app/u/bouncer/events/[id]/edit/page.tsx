"use client"

import React, { use } from "react";
import EditEventForm from "@/components/forms/EditEventForm";

export default function AssignedEventEditPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    return (
        <div className="min-h-screen bg-background px-4 py-6 sm:px-6 sm:py-10">
            <div className="mx-auto w-full max-w-4xl space-y-5">
                <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-500">Assigned event</p>
                    <h1 className="mt-2 text-2xl font-black text-foreground sm:text-3xl">Edit event details</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Your event-scoped permissions control what can be changed.</p>
                </div>
                <EditEventForm eventId={id} allowDelete={false} returnTo="/u/my-events" />
            </div>
        </div>
    );
}
