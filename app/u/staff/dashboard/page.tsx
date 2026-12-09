"use client"
import React, { useEffect, useState } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { useApp } from '@/context/AppContext'
import { useRouter } from 'next/navigation'
import { 
    QrCode, 
    UserCheck, 
    Calendar, 
    MapPin, 
    Clock, 
    ShieldCheck,
    Users,
    Ticket,
    ChevronRight,
    Loader2,
    Eye,
    ScanQrCode
} from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import api from '@/lib/axios'

interface EventAssignment {
    _id: string
    role: 'bouncer' | 'staff'
    permissions: string[]
    event: {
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
    assignedAt: string
}

const StaffDashboard = () => {
    const { user } = useApp()
    const router = useRouter()
    const [assignments, setAssignments] = useState<EventAssignment[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [activeTab, setActiveTab] = useState<'bouncer' | 'staff'>('bouncer')

    useEffect(() => {
        const fetchAssignments = async () => {
            try {
                const res = await api.get('/staff/events')
                if (res.data.success) {
                    setAssignments(res.data.assignments || [])
                }
            } catch (error) {
                console.error("Error fetching staff assignments:", error)
            } finally {
                setIsLoading(false)
            }
        }
        fetchAssignments()
    }, [])

    const bouncerEvents = assignments.filter(a => a.role === 'bouncer')
    const staffEvents = assignments.filter(a => a.role === 'staff')

    const navigateToEvent = (eventId: string) => {
        router.push(`/u/bouncer/events/${eventId}`)
    }

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr)
        return date.toLocaleDateString(undefined, { 
            weekday: 'short', 
            month: 'short', 
            day: 'numeric', 
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    const getEventTitle = (event: EventAssignment['event']) => {
        if (event.type === 'sports' && event.homeTeam && event.awayTeam) {
            return `${event.homeTeam.name} vs ${event.awayTeam.name}`
        }
        return event.title
    }

    const renderEventCard = (assignment: EventAssignment) => {
        const { event, role, permissions, assignedAt } = assignment
        const isPast = new Date(event.date) < new Date()
        const isEnded = event.isEnded || event.isArchived

        return (
            <Card 
                key={assignment._id} 
                className={`bg-zinc-900/40 backdrop-blur-xl border border-white/5 rounded-2xl p-6 shadow-xl transition-all duration-300 hover:border-white/10 ${isEnded ? 'opacity-50' : ''}`}
            >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${role === 'bouncer' ? 'bg-orange-500/20 text-orange-500' : 'bg-purple-500/20 text-purple-500'}`}>
                            {role === 'bouncer' ? <ShieldCheck size={24} /> : <Ticket size={24} />}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-3 flex-wrap">
                                <h3 className="text-xl font-black text-white truncate">{getEventTitle(event)}</h3>
                                <Badge variant={role === 'bouncer' ? 'default' : 'secondary'} className="text-xs">
                                    {role === 'bouncer' ? 'Bouncer' : 'Staff'}
                                </Badge>
                                {isEnded && <Badge variant="destructive" className="text-xs">Ended</Badge>}
                                {isPast && !isEnded && <Badge variant="outline" className="text-xs">Past Event</Badge>}
                            </div>
                            <div className="flex flex-wrap gap-4 mt-2 text-zinc-400 text-sm">
                                <div className="flex items-center gap-1">
                                    <Calendar size={14} />
                                    <span>{formatDate(event.date)}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                    <MapPin size={14} />
                                    <span>{event.venue}</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2 mt-3">
                                {permissions.map((perm: string) => (
                                    <Badge key={perm} variant="outline" className="text-[10px] h-5 px-2">
                                        {perm.replace(/_/g, ' ')}
                                    </Badge>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 md:ml-8">
                        <Button
                            variant={isEnded ? 'outline' : 'default'}
                            disabled={isEnded}
                            onClick={() => navigateToEvent(event._id)}
                            className={role === 'bouncer' 
                                ? 'bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl h-12 px-6' 
                                : 'bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-xl h-12 px-6'}
                        >
                            {role === 'bouncer' ? (
                                <>
                                    <ScanQrCode size={18} className="mr-2" />
                                    VIEW EVENT
                                </>
                            ) : (
                                <>
                                    <Eye size={18} className="mr-2" />
                                    VIEW EVENT
                                </>
                            )}
                        </Button>
                    </div>
                </div>
            </Card>
        )
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-black text-white p-8 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <Spinner className="text-orange-500 w-12 h-12" />
                    <p className="text-zinc-400">Loading your assignments...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-black text-white p-4 sm:p-8 lg:p-12">
            <PageHeader title={`Staff Dashboard`}>
                <div className="flex items-center gap-2 px-3 py-1 bg-orange-500/10 border border-orange-500/20 rounded-full">
                    <ShieldCheck size={14} className="text-orange-500" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-orange-500">
                        {user?.firstName} {user?.lastName}
                    </span>
                </div>
            </PageHeader>

            {/* Tab Navigation */}
            <div className="flex gap-2 bg-zinc-900/40 border border-white/5 rounded-2xl p-2 max-w-4xl mb-10">
                <button
                    onClick={() => setActiveTab('bouncer')}
                    className={`flex-1 py-3 px-6 rounded-xl text-sm font-bold uppercase tracking-wider transition-all ${
                        activeTab === 'bouncer' 
                            ? 'bg-orange-500 text-white shadow-lg' 
                            : 'text-zinc-400 hover:text-white'
                    }`}
                >
                    <div className="flex items-center justify-center gap-2">
                        <ShieldCheck size={16} />
                        <span>Bouncer ({bouncerEvents.length})</span>
                    </div>
                </button>
                <button
                    onClick={() => setActiveTab('staff')}
                    className={`flex-1 py-3 px-6 rounded-xl text-sm font-bold uppercase tracking-wider transition-all ${
                        activeTab === 'staff' 
                            ? 'bg-purple-600 text-white shadow-lg' 
                            : 'text-zinc-400 hover:text-white'
                    }`}
                >
                    <div className="flex items-center justify-center gap-2">
                        <Ticket size={16} />
                        <span>Staff ({staffEvents.length})</span>
                    </div>
                </button>
            </div>

            {/* Events Grid */}
            <div className="max-w-6xl mx-auto">
                {(activeTab === 'bouncer' ? bouncerEvents : staffEvents).length === 0 ? (
                    <div className="text-center py-20">
                        <div className="w-24 h-24 mx-auto mb-6 bg-zinc-900/40 border border-white/5 rounded-full flex items-center justify-center">
                            {activeTab === 'bouncer' ? <ShieldCheck size={32} className="text-zinc-600" /> : <Ticket size={32} className="text-zinc-600" />}
                        </div>
                        <h3 className="text-xl font-bold text-zinc-400 mb-2">
                            No {activeTab === 'bouncer' ? 'Bouncer' : 'Staff'} Assignments
                        </h3>
                        <p className="text-zinc-600 max-w-md mx-auto">
                            {activeTab === 'bouncer' 
                                ? 'You haven\'t been assigned as a bouncer to any events yet. Contact an admin to get assigned.'
                                : 'You haven\'t been assigned as staff to any events yet. Contact an admin to get assigned.'
                            }
                        </p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {(activeTab === 'bouncer' ? bouncerEvents : staffEvents).map(renderEventCard)}
                    </div>
                )}
            </div>
        </div>
    )
}

export default StaffDashboard
