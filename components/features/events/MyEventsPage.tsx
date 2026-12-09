"use client"
import React, { useEffect, useState } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import api from "@/lib/axios"
import Link from 'next/link'
import { format } from 'date-fns'
import { useRouter } from 'next/navigation'
import { useApp } from '@/context/AppContext'
import { getEventPersonnelPermissionLabel } from '@/lib/eventPersonnelPermissions'
import { ROLES } from '@/lib/roles'

// Dynamic imports for heavy icon libraries
const Loader2 = React.lazy(() => import("lucide-react").then(m => ({ default: m.Loader2 })))
const Search = React.lazy(() => import("lucide-react").then(m => ({ default: m.Search })))
const Eye = React.lazy(() => import("lucide-react").then(m => ({ default: m.Eye })))
const MapPin = React.lazy(() => import("lucide-react").then(m => ({ default: m.MapPin })))
const Wallet = React.lazy(() => import("lucide-react").then(m => ({ default: m.Wallet })))
const ScanQrCode = React.lazy(() => import("lucide-react").then(m => ({ default: m.ScanQrCode })))
const Pencil = React.lazy(() => import("lucide-react").then(m => ({ default: m.Pencil })))

type Tab = 'created' | 'assignedManaged'

export default function MyEventsPage() {
    return <React.Suspense fallback={<div className="p-8 text-center text-muted-foreground">Loading your events…</div>}><MyEventsContent /></React.Suspense>
}

function MyEventsContent() {
    const router = useRouter()
    const { user } = useApp()
    const [activeTab, setActiveTab] = useState<Tab>('created')

    // Created events state
    const [createdEvents, setCreatedEvents] = useState<any[]>([])
    const [createdLoading, setCreatedLoading] = useState(true)

    const [assignedManagedEvents, setAssignedManagedEvents] = useState<any[]>([])
    const [assignedLoading, setAssignedLoading] = useState(true)

    const [searchQuery, setSearchQuery] = useState('')
    const canSeeCreated = user?.role === ROLES.ORGANIZER || user?.role === ROLES.TEAM_MANAGER
    const isTeamManager = user?.role === ROLES.TEAM_MANAGER
    const isPersonnel = user?.role === ROLES.BOUNCER || user?.role === ROLES.STAFF
    const canSeeAssigned = Boolean(user?.role)
    const assignedTabLabel = isTeamManager ? 'Assigned & Managed' : 'Assigned'

    const fetchMyEvents = async () => {
        try {
            setCreatedLoading(true)
            setAssignedLoading(true)
            const res = await api.get('/events/my-events')
            if (res.data.success) {
                setCreatedEvents(res.data.createdEvents || [])
                setAssignedManagedEvents(res.data.assignedManagedEvents || [])
            }
        } catch (error) {
            console.error(error)
            toast.error("Failed to load your events")
        } finally {
            setCreatedLoading(false)
            setAssignedLoading(false)
        }
    }

    useEffect(() => {
        if (!user?.role) return
        if (isPersonnel) setActiveTab('assignedManaged')
        void fetchMyEvents()
    // This page is mounted per authenticated session; tab initialization follows the role.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.role])

    const showingCreated = activeTab === 'created' && canSeeCreated
    const currentEvents = showingCreated ? createdEvents : assignedManagedEvents
    const currentLoading = !user?.role || (showingCreated ? createdLoading : assignedLoading)

    const filteredEvents = currentEvents.filter(event => {
        const titleStr = event.type === 'sports'
            ? `${event.homeTeam?.name || ''} vs ${event.awayTeam?.name || ''}`
            : (event.title || '');
        const matchesSearch =
            (titleStr.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (event.venue?.toLowerCase().includes(searchQuery.toLowerCase()));

        return matchesSearch;
    })

    return (
        <div className="p-4 sm:p-6 md:p-10 max-w-7xl mx-auto space-y-8 min-h-screen bg-background text-foreground pb-20">
            <PageHeader
                title="My Events"
                description={showingCreated
                    ? "Manage the events you have created."
                    : isTeamManager
                        ? "Events assigned to you or available through teams you manage."
                        : "Events where you have an active personnel assignment."
                }
            />

            {/* Tab Navigation */}
            <div role="tablist" aria-label="My event lists" className="inline-flex max-w-full gap-1 rounded-xl border border-border bg-muted/50 p-1">
                {canSeeCreated && <Button
                    role="tab"
                    aria-selected={showingCreated}
                    variant="ghost"
                    onClick={() => setActiveTab('created')}
                    className={`h-9 rounded-lg px-4 text-xs font-bold tracking-wide transition-colors ${showingCreated ? 'bg-orange-500 text-white shadow-sm hover:bg-orange-600 hover:text-white' : 'bg-transparent text-muted-foreground hover:bg-background hover:text-foreground'}`}
                >
                    Created
                </Button>}
                {canSeeAssigned && <Button
                    role="tab"
                    aria-selected={!showingCreated}
                    variant="ghost"
                    onClick={() => setActiveTab('assignedManaged')}
                    className={`h-9 rounded-lg px-4 text-xs font-bold tracking-wide transition-colors ${!showingCreated ? 'bg-orange-500 text-white shadow-sm hover:bg-orange-600 hover:text-white' : 'bg-transparent text-muted-foreground hover:bg-background hover:text-foreground'}`}
                >
                    {assignedTabLabel}
                </Button>}
            </div>

            <Card className="bg-card border-border dark:border-zinc-800 rounded-sm shadow-sm p-5 sm:p-6 gap-0">
                <CardHeader className="border-b border-border dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 pt-0 px-0">
                    <div>
                        <CardTitle className="text-foreground text-lg font-bold">Your Activities</CardTitle>
                        <CardDescription className="text-muted-foreground text-xs mt-1">
                            {showingCreated
                                ? "View details, tickets, and orders for your events"
                                : isTeamManager
                                    ? "View events assigned to you or managed by your teams"
                                    : "View events where you have an active personnel assignment"
                            }
                        </CardDescription>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search events..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 bg-background border-border dark:border-zinc-800 text-foreground w-full sm:w-64 rounded-sm text-xs h-10"
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0 pt-4 overflow-auto">
                    {currentLoading ? (
                        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-4">
                            <Loader2 className="h-10 w-10 animate-spin text-orange-500" />
                            <p className="font-medium">Fetching your events...</p>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader className="bg-muted/40 dark:bg-zinc-900/40 border-b border-border dark:border-zinc-800">
                                <TableRow className="border-border dark:border-zinc-800">
                                    <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold py-3.5 px-4">Activity</TableHead>
                                    <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold py-3.5 px-4">Type</TableHead>
                                    {!showingCreated && (
                                        <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold py-3.5 px-4">Permissions</TableHead>
                                    )}
                                    <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold py-3.5 px-4">Date & Time</TableHead>
                                    <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold py-3.5 px-4">Venue</TableHead>
                                    <TableHead className="text-muted-foreground text-[10px] uppercase tracking-widest font-bold text-right py-3.5 px-4">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredEvents.map((event) => (
                                    <TableRow
                                        key={event._id?.toString()}
                                        onClick={() => {
                                            if (!event._id) return
                                            const destination = event._assignment
                                                ? `/u/bouncer/events/${event._id.toString()}`
                                                : `/u/organizer/events/${event._id.toString()}`
                                            router.push(destination)
                                        }}
                                        className="border-border/60 dark:border-zinc-800/60 hover:bg-muted/30 dark:hover:bg-zinc-850/50 transition-colors group cursor-pointer"
                                    >
                                        <TableCell className="py-3.5 px-4">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-foreground group-hover:text-orange-500 transition-colors">
                                                    {event.type === 'sports'
                                                        ? `${event.homeTeam?.name || event.homeTeam?.toString?.() || 'TBD'} vs ${event.awayTeam?.name || event.awayTeam?.toString?.() || 'TBD'}`
                                                        : (event.title || 'Untitled Event')}
                                                </span>
                                                <span className="text-[10px] text-muted-foreground font-mono uppercase">
                                                    {event._id ? event._id.toString().slice(-8) : 'N/A'}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-3.5 px-4">
                                            <Badge variant="outline" className="capitalize border-purple-500/30 text-purple-600 dark:text-purple-400 bg-purple-500/10 text-[10px] font-bold rounded-xs">
                                                {event.type}
                                            </Badge>
                                        </TableCell>
                                        {!showingCreated && (
                                            <TableCell className="py-3.5 px-4">
                                                {event._assignment && <div className="flex flex-wrap items-center gap-1.5">
                                                    {event._assignment.relationship === 'team-managed' && <Badge variant="outline" className="border-purple-500/30 text-purple-500 bg-purple-500/10 text-[10px] font-bold">Managed Team</Badge>}
                                                    {event._assignment.permissions?.map((permission: string) => <Badge key={permission} variant="outline" className="text-[9px] px-1.5 py-0">{getEventPersonnelPermissionLabel(permission)}</Badge>)}
                                                </div>}
                                            </TableCell>
                                        )}
                                        <TableCell className="py-3.5 px-4">
                                            <div className="flex flex-col">
                                                {event.date && !isNaN(new Date(event.date).getTime()) ? (
                                                    <>
                                                        <span className="text-foreground text-sm font-medium">{format(new Date(event.date), 'MMM dd, yyyy')}</span>
                                                        <span className="text-muted-foreground text-xs">{format(new Date(event.date), 'HH:mm')}</span>
                                                    </>
                                                ) : (
                                                    <span className="text-muted-foreground text-sm">Invalid date</span>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-3.5 px-4">
                                            <div className="flex items-center gap-1.5 text-muted-foreground text-sm">
                                                <MapPin size={14} className="shrink-0 text-orange-500" />
                                                <span className="truncate max-w-[150px]">{event.venue || '—'}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right py-3.5 px-4">
                                            <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                                                {showingCreated && <Button size="icon" variant="outline" asChild title="View Ticket Orders" className="h-8 w-8 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-sm shadow-xs">
                                                    <Link href={`/u/organizer/events/${event._id}/orders`}><Wallet size={14} /></Link>
                                                </Button>}
                                                {event._assignment && (event._assignment.permissions?.some((permission: string) => ['scan_tickets', 'validate_tickets', 'void_tickets', 'view_real_time_stats'].includes(permission))) && <Button size="icon" variant="outline" asChild title="Open event scanner" className="h-8 w-8 border-orange-500/30 bg-orange-500/5 text-orange-600 dark:text-orange-400"><Link href={`/u/scanner?event=${event._id}`}><ScanQrCode size={14} /></Link></Button>}
                                                {event._assignment && event._assignment.permissions?.includes('edit_event') && <Button size="icon" variant="outline" asChild title="Edit event" className="h-8 w-8 border-border dark:border-zinc-800 text-foreground"><Link href={`/u/bouncer/events/${event._id}/edit`}><Pencil size={14} /></Link></Button>}
                                                <Button size="icon" variant="outline" asChild title={event._assignment?.relationship === 'personnel' ? 'View Assigned Event' : 'View Event Details'} className="h-8 w-8 border-border dark:border-zinc-800 bg-card hover:bg-muted text-foreground hover:text-orange-500 rounded-sm shadow-xs">
                                                    <Link href={event._assignment ? `/u/bouncer/events/${event._id}` : `/u/organizer/events/${event._id}`}><Eye size={14} /></Link>
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {filteredEvents.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={showingCreated ? 5 : 6} className="text-center py-20 text-muted-foreground italic text-sm">
                                            {searchQuery ? 'No events found matching your search.' : 'No events are available in this view yet.'}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
