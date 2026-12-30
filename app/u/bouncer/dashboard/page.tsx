"use client"
import React, { useEffect, useState } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { useApp } from '@/context/AppContext'
import { useRouter } from 'next/navigation'
import { 
    ShieldCheck, 
    Loader2,
    Calendar,
    MapPin,
    ScanQrCode,
    ArrowLeft
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import api from '@/lib/axios'
import { format } from 'date-fns'

interface AssignedEvent {
    _id: string
    title: string
    date: string
    venue: string
    type: 'event' | 'sports'
    isEnded: boolean
    isArchived: boolean
    homeTeam?: { name: string }
    awayTeam?: { name: string }
}

const BouncerDashboard = () => {
    const { user } = useApp()
    const router = useRouter()
    const [assignedEvents, setAssignedEvents] = useState<AssignedEvent[]>([])
    const [isLoading, setIsLoading] = useState(true)

    useEffect(() => {
        const fetchData = async () => {
            try {
                const eventsRes = await api.get('/staff/events')
                
                if (eventsRes.data.success) {
                    // Filter to only bouncer role events that are active
                    const bouncerEvents = eventsRes.data.bouncerEvents || []
                    setAssignedEvents(bouncerEvents.map((a: any) => a.event))
                }
            } catch (error) {
                console.error("Error fetching bouncer data", error)
            } finally {
                setIsLoading(false)
            }
        }
        fetchData()
    }, [])

    const formatDate = (dateStr: string) => {
        return format(new Date(dateStr), 'EEE, MMM dd, yyyy, h:mm a')
    }

    const getEventTitle = (event: AssignedEvent) => {
        if (event.type === 'sports' && event.homeTeam && event.awayTeam) {
            return `${event.homeTeam.name} vs ${event.awayTeam.name}`
        }
        return event.title
    }

    const navigateToEventView = (eventId: string) => {
        router.push(`/u/bouncer/events/${eventId}`)
    }

    return (
        <div className='md:p-10 p-6 w-full space-y-10 min-h-screen bg-black'>
            <PageHeader title={`Welcome back, ${user?.firstName || 'Chief'}!`}>
                <div className="flex items-center gap-2 px-3 py-1 bg-orange-500/10 border border-orange-500/20 rounded-full">
                    <ShieldCheck size={14} className="text-orange-500" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-orange-500">
                        Authorized Security
                    </span>
                </div>
            </PageHeader>

            {/* Assigned Events */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="h-px flex-1 bg-zinc-800" />
                        <h3 className="text-[10px] font-black text-zinc-600 uppercase tracking-[0.3em]">Your Events</h3>
                        <div className="h-px flex-1 bg-zinc-800" />
                    </div>
                    <Badge variant="outline" className="text-xs">
                        {assignedEvents.length} Assigned
                    </Badge>
                </div>

                {isLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[1, 2, 3].map(i => (
                            <Card key={i} className="bg-zinc-900/40 border-white/5 animate-pulse">
                                <CardContent className="p-6">
                                    <div className="h-4 bg-zinc-800 rounded w-3/4 mb-4" />
                                    <div className="h-3 bg-zinc-800 rounded w-1/2 mb-2" />
                                    <div className="h-3 bg-zinc-800 rounded w-1/3" />
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                ) : assignedEvents.length === 0 ? (
                    <div className="text-center py-20">
                        <div className="w-24 h-24 mx-auto mb-6 bg-zinc-900/40 border border-white/5 rounded-full flex items-center justify-center">
                            <ShieldCheck size={32} className="text-zinc-600" />
                        </div>
                        <h3 className="text-xl font-bold text-zinc-400 mb-2">No Events Assigned</h3>
                        <p className="text-zinc-600 max-w-md mx-auto mb-6">
                            You haven't been assigned to any events yet. Contact the event organizer to request access.
                        </p>
                        <Button 
                            variant="outline" 
                            onClick={() => router.push('/u/my-events')}
                            className="bg-zinc-800 border-white/10"
                        >
                            <ScanQrCode size={18} className="mr-2" />
                            OPEN MY EVENTS
                        </Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {assignedEvents.map(event => {
                            const isPast = new Date(event.date) < new Date()
                            const isEnded = event.isEnded || event.isArchived

                            return (
                                <Card 
                                    key={event._id} 
                                    className={`bg-zinc-900/40 backdrop-blur-xl border border-white/5 p-6 rounded-3xl shadow-xl transition-all duration-300 hover:border-white/10 ${isEnded ? 'opacity-50' : ''}`}
                                >
                                    <div className="space-y-4">
                                        <div className="flex items-start gap-4">
                                            <div className="w-14 h-14 rounded-2xl bg-orange-500/20 text-orange-500 flex items-center justify-center shrink-0">
                                                <ShieldCheck size={24} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h3 className="text-lg font-bold text-white truncate">{getEventTitle(event)}</h3>
                                                <p className="text-zinc-500 text-sm capitalize">{event.type}</p>
                                            </div>
                                        </div>
                                        
                                        <div className="flex flex-wrap gap-3 text-zinc-400 text-sm">
                                            <div className="flex items-center gap-1">
                                                <Calendar size={14} />
                                                <span>{formatDate(event.date)}</span>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <MapPin size={14} />
                                                <span>{event.venue}</span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            <Badge variant={isEnded ? 'destructive' : 'outline'} className="text-xs">
                                                {isEnded ? 'Ended' : isPast ? 'Past' : 'Upcoming'}
                                            </Badge>
                                        </div>

                                        <Button
                                            variant={isEnded ? 'outline' : 'default'}
                                            disabled={isEnded}
                                            onClick={() => navigateToEventView(event._id)}
                                            className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl h-12"
                                        >
                                            <div className="flex items-center justify-center gap-2">
                                                <ScanQrCode size={18} />
                                                <span>VIEW EVENT</span>
                                            </div>
                                        </Button>
                                    </div>
                                </Card>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* Quick Tips */}
            <div className="bg-zinc-900/20 border border-zinc-800/50 p-6 rounded-2xl max-w-4xl mx-auto flex items-start gap-4">
                <div className="h-10 w-10 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-500 shrink-0">
                    <ShieldCheck size={20} />
                </div>
                <div className="space-y-1">
                    <h4 className="text-white font-bold text-sm uppercase tracking-tight">Security Protocol</h4>
                    <p className="text-zinc-500 text-xs leading-relaxed">
                        Click "VIEW EVENT" on any assigned event to see details and open the scanner. Ensure adequate lighting for QR codes to minimize scan latency. For manual checks, use the approval modal that appears after a scan.
                    </p>
                </div>
            </div>
        </div>
    )
}

export default BouncerDashboard
