"use client"
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useEffect, useRef, useState } from 'react'
import { Spinner } from '@/components/ui/spinner'
import EventTicket from './EventTicket'

const TicketsPageView = () => {
    const [eventsWithTickets, setEventsWithTickets] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState("")
    const [totalTickets, setTotalTickets] = useState(0)
    const [totalPages, setTotalPages] = useState(0)
    const [viewMode, setViewMode] = useState<'sports' | 'event'>('sports')
    const [currentPage, setCurrentPage] = useState(1)
    const [reloadVersion, setReloadVersion] = useState(0)
    const [scrollToTickets, setScrollToTickets] = useState(false)
    const ticketSectionRef = useRef<HTMLElement>(null)
    const pageSize = 4

    useEffect(() => {
        const controller = new AbortController()

        async function getTickets() {
            setLoading(true)
            setLoadError("")
            try {
                const params = new URLSearchParams({ type: viewMode, page: String(currentPage), limit: String(pageSize) })
                const response = await fetch(`/api/tickets?${params.toString()}`, {
                    cache: "no-store",
                    signal: controller.signal,
                })
                const json = await response.json()
                if (!response.ok) throw new Error(json.error || "Could not load your tickets.")
                setEventsWithTickets(Array.isArray(json.tickets) ? json.tickets : [])
                setTotalTickets(Number(json.pagination?.total) || 0)
                setTotalPages(Number(json.pagination?.totalPages) || 0)
            } catch (error: any) {
                if (error?.name !== "AbortError") {
                    setLoadError(error?.message || "Could not load your tickets.")
                    setEventsWithTickets([])
                    setTotalTickets(0)
                    setTotalPages(0)
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }

        void getTickets()
        return () => controller.abort()
    }, [viewMode, currentPage, reloadVersion])

    useEffect(() => {
        if (!scrollToTickets || loading) return
        const frame = requestAnimationFrame(() => {
            ticketSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            setScrollToTickets(false)
        })
        return () => cancelAnimationFrame(frame)
    }, [currentPage, scrollToTickets, loading])


    return (
        <div className='p-6 md:p-10 w-full max-w-7xl mx-auto'>
            <PageHeader title='Tickets'>
                <div />
            </PageHeader>

            {/* Toggle Switch Row */}
            <div className="flex flex-col sm:flex-row items-center gap-4 mt-8 mb-4 w-full">
                <div className="flex items-center p-1 bg-muted border border-border rounded-sm w-full sm:w-fit">
                    <button
                        onClick={() => { setViewMode('sports'); setCurrentPage(1) }}
                        className={`flex-1 sm:flex-none px-6 sm:px-10 py-2.5 rounded-sm text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] transition-all duration-300 ${viewMode === 'sports' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        Football Matches
                    </button>
                    <button
                        onClick={() => { setViewMode('event'); setCurrentPage(1) }}
                        className={`flex-1 sm:flex-none px-6 sm:px-10 py-2.5 rounded-sm text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] transition-all duration-300 ${viewMode === 'event' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        Events
                    </button>
                </div>
            </div>

            <section ref={ticketSectionRef} className="scroll-mt-20">
                {loading ? (
                    <div className='flex items-center gap-2'>
                        <Spinner />
                        <h2 className='text-muted-foreground text-sm font-semibold'>Loading Tickets</h2>
                    </div>
                ) : loadError ? (
                    <div className='py-10 text-sm text-red-500' role="alert">
                        <p>{loadError}</p>
                        <Button variant="outline" size="sm" className="mt-3" onClick={() => setReloadVersion((version) => version + 1)}>
                            Retry
                        </Button>
                    </div>
                ) : eventsWithTickets.length === 0 ? (
                    <div className='flex flex-col gap-2 py-10'>
                        <h2 className="text-3xl font-black text-foreground uppercase">No {viewMode === 'sports' ? 'Football' : 'Event'} Tickets</h2>
                        <p className="text-muted-foreground text-sm">You haven't purchased any tickets for this category yet.</p>
                    </div>
                ) : (
                    <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-5 mt-8'>
                        {eventsWithTickets.map((event: any) => (
                            // <Ticket ticket={ticket} key={ticket._id} />
                            <EventTicket key={event._id} event={event} />
                        ))}
                    </div>
                )}
            </section>
            {!loading && !loadError && totalTickets > pageSize && (
                <nav aria-label="Ticket pages" className="mt-8 flex items-center justify-center gap-4">
                    <Button variant="outline" size="sm" onClick={() => { setScrollToTickets(true); setLoading(true); setCurrentPage((page) => Math.max(1, page - 1)) }} disabled={currentPage === 1}>
                        Previous
                    </Button>
                    <span className="text-sm text-muted-foreground" aria-live="polite">
                        Page {currentPage} of {totalPages}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => { setScrollToTickets(true); setLoading(true); setCurrentPage((page) => Math.min(totalPages, page + 1)) }} disabled={currentPage >= totalPages}>
                        Next
                    </Button>
                </nav>
            )}
        </div>
    )
}

export default TicketsPageView
