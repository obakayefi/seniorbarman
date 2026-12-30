"use client"
import React, { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Loader2, ArrowLeft, Calendar, MapPin, ShieldCheck, ScanQrCode, Ticket } from 'lucide-react'
import api from '@/lib/axios'
import Link from 'next/link'
import { format } from 'date-fns'
import { sitemap } from '@/lib/utils'
import { EventPersonnelPanel } from '@/components/features/events/EventPersonnelPanel'
import { getEventPersonnelPermissionLabel } from '@/lib/eventPersonnelPermissions'

interface BouncerEventView {
    _id: string
    title: string
    description?: string
    date: string
    venue: string
    type: 'event' | 'sports'
    isEnded: boolean
    isArchived: boolean
    homeTeam?: { name: string; icon?: string }
    awayTeam?: { name: string; icon?: string }
    scannerPermissions?: string[]
}

export default function BouncerEventViewPage() {
    const params = useParams()
    const id = params.id as string
    const router = useRouter()
    const [event, setEvent] = useState<BouncerEventView | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchEvent = async () => {
            try {
                setLoading(true)
                const res = await api.get(`/bouncer/events/${id}`)
                if (res.data.success && res.data.event) {
                    setEvent(res.data.event)
                } else {
                    setError("Event not found")
                }
            } catch (err: any) {
                console.error("Error fetching event:", err)
                setError("Failed to load event")
            } finally {
                setLoading(false)
            }
        }
        fetchEvent()
    }, [id])

    const getEventTitle = () => {
        if (!event) return ""
        if (event.type === 'sports' && event.homeTeam && event.awayTeam) {
            return `${event.homeTeam.name} vs ${event.awayTeam.name}`
        }
        return event.title
    }

    const navigateToScanner = () => {
        router.push(`${sitemap.bouncer.scanner}?event=${id}`)
    }

    if (loading) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-foreground">
                <Loader2 className="h-12 w-12 animate-spin text-orange-500" />
                <p className="text-lg font-medium">Loading event...</p>
            </div>
        )
    }

    if (error || !event) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-foreground">
                <ShieldCheck size={48} className="text-muted-foreground" />
                <h3 className="text-xl font-bold text-muted-foreground">{error || "Event not found"}</h3>
                <Button asChild variant="outline">
                    <Link href="/u/bouncer/dashboard">
                        <ArrowLeft size={18} className="mr-2" />
                        BACK TO DASHBOARD
                    </Link>
                </Button>
            </div>
        )
    }

    const isPast = new Date(event.date) < new Date()
    const isEnded = event.isEnded || event.isArchived

    return (
        <div className="min-h-screen bg-background p-4 text-foreground sm:p-8 lg:p-12">
            <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <Link 
                        href="/u/my-events" 
                    className="group inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
                    >
                        <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
                        Back to Dashboard
                    </Link>
                    <div className="flex items-center gap-2 px-3 py-1 bg-orange-500/10 border border-orange-500/20 rounded-full">
                        <ShieldCheck size={14} className="text-orange-500" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-orange-500">
                            Authorized Security
                        </span>
                    </div>
                </div>

                {/* Event Card */}
                <Card className="rounded-2xl border-border bg-card p-5 shadow-sm sm:rounded-3xl sm:p-8 lg:p-10">
                    <div className="space-y-6">
                        {/* Event Header */}
                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-start gap-4">
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 sm:h-20 sm:w-20">
                                    <ShieldCheck size={28} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge variant="outline" className="h-6 px-3 text-xs">
                                            {event.type === 'sports' ? 'Match' : 'Event'}
                                        </Badge>
                                        {isEnded && <Badge variant="destructive" className="h-6 px-3 text-xs">Ended</Badge>}
                                        {isPast && !isEnded && <Badge variant="outline" className="h-6 px-3 text-xs">Past Event</Badge>}
                                    </div>
                                    <h1 className="mt-2 text-2xl font-black leading-tight text-foreground sm:text-3xl lg:text-4xl">{getEventTitle()}</h1>
                                </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                                {event.scannerPermissions?.some(permission => ['scan_tickets', 'validate_tickets', 'void_tickets', 'view_real_time_stats'].includes(permission)) && <Button
                                    variant={isEnded ? 'outline' : 'default'}
                                    disabled={isEnded}
                                    onClick={navigateToScanner}
                                    className="h-10 w-auto rounded-lg bg-orange-500 px-4 font-semibold text-white hover:bg-orange-600"
                                >
                                    <ScanQrCode size={17} className="mr-2" />
                                    {event.scannerPermissions?.some(permission => ['scan_tickets', 'validate_tickets', 'void_tickets'].includes(permission)) ? 'Open scanner' : 'Live stats'}
                                </Button>}
                                {event.scannerPermissions?.includes('edit_event') && <Button asChild variant="outline" className="h-10 w-auto rounded-lg px-4">
                                    <Link href={`/u/bouncer/events/${id}/edit`}><Ticket size={16} className="mr-2" />Edit event</Link>
                                </Button>}
                            </div>
                        </div>

                        {/* Event Details */}
                        <div className="grid grid-cols-1 gap-8 border-t border-border pt-6 lg:grid-cols-2 lg:gap-12">
                            <div className="space-y-4">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                                        <Calendar size={20} />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Date & Time</p>
                                        <p className="font-medium text-foreground">{format(new Date(event.date), 'EEEE, MMMM dd, yyyy')}</p>
                                        <p className="text-sm text-muted-foreground">{format(new Date(event.date), 'h:mm a')}</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                                        <MapPin size={20} />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Venue</p>
                                        <p className="font-medium text-foreground">{event.venue}</p>
                                    </div>
                                </div>

                            </div>

                            {event.type === 'sports' && event.homeTeam && event.awayTeam && (
                                <div className="space-y-4">
                                    <div className="rounded-2xl border border-border bg-muted/30 p-6">
                                        <p className="mb-4 text-center text-xs font-bold uppercase tracking-wider text-muted-foreground">Match Details</p>
                                        <div className="flex items-center justify-between gap-4">
                                            <div className="flex-1 text-center">
                                                {event.homeTeam.icon && (
                                                    <img src={event.homeTeam.icon} alt={event.homeTeam.name} className="w-20 h-20 mx-auto mb-2 object-contain" />
                                                )}
                                                <p className="text-lg font-bold text-foreground">{event.homeTeam.name}</p>
                                            </div>
                                            <div className="text-orange-500 font-black text-3xl shrink-0">vs</div>
                                            <div className="flex-1 text-center">
                                                {event.awayTeam.icon && (
                                                    <img src={event.awayTeam.icon} alt={event.awayTeam.name} className="w-20 h-20 mx-auto mb-2 object-contain" />
                                                )}
                                                <p className="text-lg font-bold text-foreground">{event.awayTeam.name}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {event.description && <section className="border-t border-border pt-5">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Description</h2>
                            <p className="mt-2 max-w-none text-sm leading-relaxed text-foreground/80">{event.description}</p>
                        </section>}

                        {event.scannerPermissions && event.scannerPermissions.length > 0 && <div className="border-t border-border pt-5">
                            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Your permissions for this event</p>
                            <div className="flex flex-wrap gap-2">{event.scannerPermissions.map((permission) => <Badge key={permission} variant="outline">{getEventPersonnelPermissionLabel(permission)}</Badge>)}</div>
                        </div>}
                    </div>
                </Card>

                {event.scannerPermissions?.includes('manage_staff') && <EventPersonnelPanel eventId={id} />}

                {/* Quick Reference */}
                <div className="flex items-start gap-4 rounded-2xl border border-border bg-muted/30 p-5 sm:p-6">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400">
                        <ShieldCheck size={20} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-bold uppercase tracking-tight text-foreground">Security Protocol</h4>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                                {event.scannerPermissions?.includes('scan_tickets') || event.scannerPermissions?.includes('void_tickets')
                                    ? 'The scanner opens for this event and processes each QR code according to your assigned gate mode. Contact the event organizer if a ticket is rejected or you need a permission changed.'
                                    : event.scannerPermissions?.includes('view_real_time_stats')
                                        ? 'Your assignment provides event monitoring access. Open the event monitor to review live activity.'
                                        : 'Your assignment provides event details access. Contact the event organizer if you need scanner or monitoring access.'}
                            </p>
                    </div>
                </div>
            </div>
        </div>
    )
}
