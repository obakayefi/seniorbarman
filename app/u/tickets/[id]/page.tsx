import React from 'react'
import DetailsPreview from "@/app/u/tickets/preview/DetailsPreview";
import TicketView from "@/app/u/tickets/TicketView";
import TicketDetailView from "./TicketDetailView";

const TicketDetails = async ({ params }: { params: Promise<{ id: string }> }) => {
    const _params = await params

    return (
        <div className='px-4 py-5 sm:px-6 sm:py-8'>
            <TicketDetailView />
        </div>
    )
}

export default TicketDetails
