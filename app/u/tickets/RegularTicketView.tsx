import MatchTicket from "@/components/ui/match-ticket";

export default function RegularTicketView({ tickets }: { tickets: any[] }) {
    return (
        <>
            {tickets.map((ticket: any, index) => (
                <MatchTicket key={ticket._id || index} ticket={ticket} />
            ))}
        </>
    )
}