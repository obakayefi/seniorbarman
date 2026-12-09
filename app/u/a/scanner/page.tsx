"use client"
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Switch } from "@/components/ui/switch"
import { MdReport } from "react-icons/md";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fetchEventStats } from "@/services/actions";
import { Spinner } from "@/components/ui/spinner";
import api from '@/lib/axios';
import { IEventStats, TicketSummary } from "@/types/data";
import { useApp } from '@/context/AppContext';
import { ROLES } from '@/lib/roles';
import { History, Power, QrCode, ShieldCheck, Ticket, UserCheck, UserMinus, Users, UserX, ScanLine } from 'lucide-react';
import dynamic from 'next/dynamic';
import { TbSoccerField } from 'react-icons/tb';
import { extractTicketStatus, getTeamName } from '@/lib/utils';
import type { TicketOperationType } from '@/types/scanner';
import { NoiseBackground } from '@/components/ui/noise-background';

const TicketScanner = dynamic(() => import('@/components/widgets/TicketScanner'), {
    ssr: false,
    loading: () => (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-card p-8 text-muted-foreground">
            <Spinner className="text-orange-500 mb-2" />
            <p className="text-xs">Loading Scanner Module...</p>
        </div>
    )
});
const GateOperationPanel = dynamic(() => import('@/components/widgets/TicketScanner').then(module => module.GateOperationPanel), { ssr: false });

const AdminTicketScanner = () => {
    const { user } = useApp()
    const scanLockRef = useRef(false)

    const [scannerGated, setScannerGated] = useState(false)
    const [scannerGateMessage, setScannerGateMessage] = useState('')
    const [gateLoading, setGateLoading] = useState(true)

    const [monitorMode, setMonitorMode] = useState<boolean>(false)
    const [openApprovalModal, setOpenApprovalModal] = useState(false)
    const [currentTicket, setCurrentTicket] = useState<TicketSummary | null>(null)
    const [loading, setLoading] = useState(false)
    const [loadingTickets, setLoadingTickets] = useState(false)
    const [eventsLoaded, setEventsLoaded] = useState(false)
    const [selectedEvent, setSelectedEvent] = useState<string>('')
    const [urlEventId, setUrlEventId] = useState('')
    const [eventPickerOpen, setEventPickerOpen] = useState(false)
    const [authorizationStatus, setAuthorizationStatus] = useState<'idle' | 'checking' | 'authorized' | 'monitor' | 'error'>('idle')
    const [authorizationError, setAuthorizationError] = useState('')
    const [authorizedEvent, setAuthorizedEvent] = useState<any | null>(null)
    const [authorizedPermissions, setAuthorizedPermissions] = useState<string[]>([])
    const [eventListError, setEventListError] = useState('')
    const [eventType, setEventType] = useState<'sports' | 'event'>('sports')
    const [computedStatus, setComputedStatus] = useState<string | null>(null)
    const [events, setEvents] = useState<any[]>([])
    const [eventStats, setEventStats] = useState<IEventStats>({
        totalTicketsBought: 0,
        totalPeopleCheckedIn: 0,
        totalPeopleInside: 0,
        totalPeopleOutside: 0,
        standBreakdown: {}
    })
    const [ticketOperation, setTicketOperation] = useState<TicketOperationType>('check-in')
    const [recentScans, setRecentScans] = useState<any[]>([])
    const [scanError, setScanError] = useState<any>(null)
    const selectTicketOperation = (operation: TicketOperationType) => setTicketOperation(operation)

    const selectedEventData = authorizedEvent?._id?.toString() === selectedEvent
        ? authorizedEvent
        : events.find(e => e._id?.toString() === selectedEvent);
    const isElevatedRole = [ROLES.ADMIN, ROLES.DEV].includes(user?.role as any);
    const isMinimalScanner = !isElevatedRole;
    const hasManagementAccess = isElevatedRole || Boolean(selectedEventData?._scannerManagementAccess);
    const eventPermissions = selectedEventData?._scannerPermissions || authorizedPermissions;
    const canScanSelectedEvent = hasManagementAccess || Boolean(eventPermissions.includes('scan_tickets'));
    const canValidateSelectedEvent = hasManagementAccess || Boolean(eventPermissions.includes('validate_tickets'));
    const canViewEventStats = hasManagementAccess || Boolean(eventPermissions.includes('view_real_time_stats'));
    const canVoid = hasManagementAccess || Boolean(eventPermissions.includes('void_tickets'));
    const canOperateScanner = canScanSelectedEvent || canValidateSelectedEvent || canVoid;
    const canUseCurrentMode = ticketOperation === 'void' ? canVoid : ticketOperation === 'scan' ? canScanSelectedEvent : canValidateSelectedEvent;

    const authorizeEvent = useCallback(async (eventId: string, updateUrl = true) => {
        setAuthorizationStatus('checking');
        setAuthorizationError('');
        setSelectedEvent('');
        setAuthorizedEvent(null);
        setAuthorizedPermissions([]);
        try {
            const { data } = await api.get(`/scanner/authorize/${eventId}`);
            const event = { ...data.event, _scannerPermissions: data.permissions || [] };
            setAuthorizedEvent(event);
            setAuthorizedPermissions(data.permissions || []);
            setSelectedEvent(eventId);
            setUrlEventId(eventId);
            setEventType(event.type === 'sports' ? 'sports' : 'event');
            setAuthorizationStatus(data.access === 'monitor' ? 'monitor' : 'authorized');
            setEventPickerOpen(false);
            if (updateUrl) window.history.replaceState(null, '', `${window.location.pathname}?event=${eventId}`);
        } catch (error: any) {
            const responseError = error.response?.data?.error;
            setAuthorizationError(responseError || "Could not verify scanner access. Check your connection and try again.");
            setAuthorizationStatus('error');
            setSelectedEvent('');
            setAuthorizedEvent(null);
            setAuthorizedPermissions([]);
            setEventPickerOpen(true);
            if (updateUrl) {
                setUrlEventId('');
                window.history.replaceState(null, '', window.location.pathname);
            }
        }
    }, []);

    useEffect(() => {
        if (!user?.role) return;
        const eventId = new URLSearchParams(window.location.search).get('event') || '';
        if (!eventId) return;
        setUrlEventId(eventId);
        void authorizeEvent(eventId, false);
    }, [user?.role, authorizeEvent]);

    // Check scanner gate status on mount
    useEffect(() => {
        const checkGate = async () => {
            try {
                const res = await fetch('/api/scanner/gate')
                const data = await res.json()
                setScannerGated(data.gated || false)
                setScannerGateMessage(data.gated
                    ? 'Scanner access is currently disabled. Contact your administrator.'
                    : (data.message || ''))
            } catch (error) {
                console.error("Failed to check scanner gate:", error)
            } finally {
                setGateLoading(false)
            }
        }
        checkGate()
    }, [])

    // Load events when event type changes
    useEffect(() => {
        async function loadEvents() {
            setLoadingTickets(true)
            setEventsLoaded(false)
            setEventListError('')
            try {
                const response = await api.get(`/events/?forScanner=true&type=${eventType}`)
                if (response?.data?.events) {
                    setEvents(response.data.events)
                } else {
                    setEvents([])
                }
            } catch (error) {
                console.error("Failed to load events:", error)
                setEventListError("Could not load events available to your scanner account. Try again.")
                setEvents([])
            } finally {
                setLoadingTickets(false)
                setEventsLoaded(true)
            }
        }
        loadEvents()
    }, [eventType])

    useEffect(() => {
        setRecentScans([]);
        setEventStats({ totalTicketsBought: 0, totalPeopleCheckedIn: 0, totalPeopleInside: 0, totalPeopleOutside: 0, standBreakdown: {} });
    }, [selectedEvent]);

    const toggleMonitorMode = () => setMonitorMode(!monitorMode)

    const resetForEventType = (type: 'sports' | 'event') => {
        setUrlEventId('');
        setSelectedEvent('');
        setAuthorizedEvent(null);
        setAuthorizedPermissions([]);
        setAuthorizationError('');
        setAuthorizationStatus('idle');
        setEventPickerOpen(true);
        window.history.replaceState(null, '', window.location.pathname);
        setEventType(type);
    }

    const handleScan = async (detectedCodes: any) => {
        if (scanLockRef.current || !detectedCodes?.length || !selectedEvent) return;
        if (ticketOperation === 'void' ? !canVoid : ticketOperation === 'scan' ? !canScanSelectedEvent : !canValidateSelectedEvent) return;
        const rawValue = String(detectedCodes[detectedCodes.length - 1]?.rawValue || '').trim();
        let ticketHash = rawValue;
        try {
            const parsed = new URL(rawValue);
            const pathParts = parsed.pathname.split('/').filter(Boolean);
            ticketHash = pathParts[pathParts.length - 1] || parsed.searchParams.get('token') || rawValue;
        } catch {
            const pathParts = rawValue.split('/').filter(Boolean);
            ticketHash = pathParts[pathParts.length - 1] || rawValue;
        }
        if (!ticketHash) return;

        scanLockRef.current = true;
        setLoading(true);
        setScanError(null);
        try {
            const isAudition = Boolean(selectedEventData?.isAudition);
            let operationUrl = '';
            if (ticketOperation === 'scan') operationUrl = '/scanner/validate';
            else if (isAudition) operationUrl = `/applications/${ticketHash}/${ticketOperation === 'void' ? 'void' : ticketOperation}`;
            else if (ticketOperation === 'check-in') operationUrl = `/tickets/${ticketHash}/check-ticket-in`;
            else if (ticketOperation === 'check-out') operationUrl = `/tickets/${ticketHash}/check-ticket-out`;
            else if (ticketOperation === 'void') operationUrl = `/tickets/${ticketHash}/void`;

            const payload = ticketOperation === 'scan' ? { eventId: selectedEvent, token: ticketHash } : { eventId: selectedEvent };
            const { data } = await api.post(operationUrl, payload);
            const result = data.result || {};
            const actualAudition = Boolean(result.isAudition ?? isAudition);
            const ticket = result.ticket;
            if (actualAudition) {
                ticket.createdBy = ticket.user;
                ticket.stand = 'Audition';
            }
            setCurrentTicket(ticket);
            setComputedStatus(ticket.isInside ? 'Checked In' : (extractTicketStatus(ticket?.checkInLogs as any) ?? 'Not Checked In'));
            if (result.eventTicketStats) setEventStats(result.eventTicketStats);
            setRecentScans(prev => [{
                time: new Date().toLocaleTimeString(),
                userName: ticket.createdBy?.firstName || ticket.user?.firstName || 'Unknown',
                stand: ticket.stand || (actualAudition ? 'Audition' : 'Unknown Stand'),
                status: ticketOperation === 'check-in' ? 'IN' : ticketOperation === 'check-out' ? 'OUT' : ticketOperation === 'void' ? 'VOID' : 'SCAN',
                success: true
            }, ...prev].slice(0, 10))
            setOpenApprovalModal(true);
        } catch (error: any) {
            console.error("Scan error:", error);
            const errorData = error.response?.data;
            const errorTicket = errorData?.ticket || errorData?.details?.ticket || null;
            if (selectedEventData?.isAudition && errorTicket) {
                errorTicket.createdBy = errorTicket.user;
                errorTicket.stand = 'Audition';
            }
            setScanError({
                title: errorData?.error || 'Could not process this scan',
                message: errorData?.details?.message || "An unexpected error occurred while processing the ticket.",
                suggestion: errorData?.details?.suggestion,
                ticket: errorTicket,
            });
            setOpenApprovalModal(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (currentTicket?.checkInLogs) {
            setComputedStatus(extractTicketStatus(currentTicket.checkInLogs as any) ?? null)
        }
    }, [currentTicket]);

    const getEventStats = async () => {
        if (!selectedEvent || !canViewEventStats) return;
        const stats = await fetchEventStats(selectedEvent)
        if (stats?.eventTicketStats) {
            setEventStats(stats.eventTicketStats)
        }
    }

    useEffect(() => {
        if (!selectedEvent) return
        if (canViewEventStats) getEventStats()

        // SSE connection for monitor mode
        let eventSource: EventSource | null = null;
        const shouldStreamStats = isMinimalScanner ? canViewEventStats : monitorMode && canViewEventStats;
        if (shouldStreamStats) {
            eventSource = new EventSource(`/api/events/${selectedEvent}/stream`);

            eventSource.onmessage = (event) => {
                const data = JSON.parse(event.data);
                if (data.type === "connected") {
                    console.log("SSE connected for event:", data.eventId);
                }

                if (data.eventTicketStats) {
                    setEventStats(data.eventTicketStats);
                }

                if (data.type === "new_scan" && data.scan) {
                    setRecentScans(prev => [data.scan, ...prev].slice(0, 10));
                }
            };

            eventSource.onerror = (error) => {
                console.error("SSE error:", error);
                eventSource?.close();
            };
        }

        return () => {
            if (eventSource) {
                eventSource.close();
            }
        };
    }, [selectedEvent, monitorMode, canViewEventStats, isMinimalScanner]);

    const cleanupDialogState = () => {
        setOpenApprovalModal(false);
        setCurrentTicket(null)
        setScanError(null)
        scanLockRef.current = false;
    }

    useEffect(() => {
        const currentModeAllowed = ticketOperation === 'void' ? canVoid : ticketOperation === 'scan' ? canScanSelectedEvent : canValidateSelectedEvent;
        if (!currentModeAllowed) {
            if (canValidateSelectedEvent) setTicketOperation('check-in');
            else if (canScanSelectedEvent) setTicketOperation('scan');
            else if (canVoid) setTicketOperation('void');
        }
        if (!canViewEventStats && monitorMode) setMonitorMode(false);
    }, [canScanSelectedEvent, canValidateSelectedEvent, canVoid, canViewEventStats, ticketOperation, monitorMode]);

    if (gateLoading || authorizationStatus === 'checking' || (isMinimalScanner && !urlEventId && !eventsLoaded)) {
        return (
            <div className="flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-3 bg-background px-4 text-foreground">
                <Spinner className="h-9 w-9 text-orange-500" />
                <p className="text-sm font-semibold">Checking Authorization...</p>
            </div>
        )
    }

    if (scannerGated) {
        return (
            <div className='flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-6 bg-background p-4 text-foreground sm:p-8'>
                <div className="w-24 h-24 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <ShieldCheck size={48} className="text-red-500" />
                </div>
                <div className="text-center max-w-md">
                    <h1 className='mb-4 text-2xl font-black text-red-500 sm:text-3xl'>
                        SCANNER UNAVAILABLE
                    </h1>
                    <p className="text-muted-foreground leading-relaxed">{scannerGateMessage || 'Ticket scanning is currently disabled. Contact your administrator.'}</p>
                </div>
            </div>
        )
    }

    return (
        <div className={isMinimalScanner ? 'min-h-[calc(100dvh-4rem)] bg-background px-3 py-2 text-foreground sm:px-5 sm:py-3' : 'min-h-screen overflow-y-auto bg-background p-4 text-foreground sm:p-8 lg:p-12'}>
            {/* Header Area */}
            <div className={`flex flex-col items-start justify-between md:flex-row md:items-center ${isMinimalScanner ? 'mx-auto mb-2 max-w-6xl gap-1 sm:mb-3' : 'mb-12 gap-6'}`}>
                <div className={isMinimalScanner ? 'flex items-center gap-2' : 'space-y-2'}>
                    <h1 className={`flex items-center gap-2 font-black tracking-tighter text-foreground ${isMinimalScanner ? 'text-lg sm:text-2xl' : 'text-3xl sm:text-5xl'}`}>
                        TICKET <span className="text-orange-500">SCANNER</span>
                        <QrCode size={isMinimalScanner ? 20 : 40} className='text-orange-500' />
                    </h1>
                    {!isMinimalScanner && <p className="font-medium text-muted-foreground">Authorized event personnel</p>}
                </div>

                {/* Global Status Pill */}
                {!isMinimalScanner && selectedEventData && (
                        <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-2 backdrop-blur-md">
                        <div className={`h-2.5 w-2.5 rounded-full animate-pulse ${monitorMode ? 'bg-green-500' : 'bg-orange-500'}`} />
                        <span className="text-sm font-bold uppercase tracking-widest text-foreground">
                            {monitorMode ? 'Real-time Monitoring' : 'Field Entry Active'}
                        </span>
                    </div>
                )}
            </div>

            <div className={isMinimalScanner ? 'mx-auto grid max-w-6xl grid-cols-1 gap-3 lg:grid-cols-[minmax(18rem,1.15fr)_minmax(0,0.85fr)] lg:items-start' : 'grid grid-cols-1 gap-8 lg:grid-cols-12'}>
                {/* Left Column - Controls & Selection */}
                <div className={isMinimalScanner ? 'w-full space-y-3' : 'space-y-8 lg:col-span-8'}>
                    {/* Event Selection & Global Stats */}
                    <div className={`rounded-xl border border-border bg-card ${isMinimalScanner ? 'p-3 sm:p-4' : 'backdrop-blur-xl p-6 shadow-sm sm:p-8'}`}>
                        <div className={`grid grid-cols-1 ${!isMinimalScanner ? 'lg:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]' : ''} gap-4 items-end`}>
                            <div className={isMinimalScanner ? 'space-y-2' : 'space-y-4'}>
                                {/* Event Type Toggle */}
                                {(!isMinimalScanner || eventPickerOpen || !urlEventId) && (
                                    <div className={isMinimalScanner ? 'mb-2' : 'mb-4'}>
                                        <label className="mb-2 block px-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Event Type</label>
                                        <div role="tablist" aria-label="Event type" className={`grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-muted ${isMinimalScanner ? 'p-1' : 'gap-2 p-2'}`}>
                                            <button
                                                role="tab"
                                                aria-selected={eventType === 'sports'}
                                                onClick={() => resetForEventType('sports')}
                                                className={`relative min-w-0 overflow-hidden rounded-md px-2 font-bold transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none ${isMinimalScanner ? 'min-h-9 text-xs' : 'min-h-12 text-sm sm:px-4'} ${eventType === 'sports'
                                                    ? 'bg-orange-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_3px_10px_rgba(249,115,22,0.22)] before:absolute before:inset-0 before:bg-gradient-to-b before:from-white/20 before:to-transparent'
                                                    : 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
                                                    }`}
                                            >
                                                <div className="relative z-10 flex items-center justify-center gap-2">
                                                    <TbSoccerField size={18} />
                                                    <span className="whitespace-nowrap">Football</span>
                                                </div>
                                            </button>
                                            <button
                                                role="tab"
                                                aria-selected={eventType === 'event'}
                                                onClick={() => resetForEventType('event')}
                                                className={`relative min-w-0 overflow-hidden rounded-md px-2 font-bold transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none ${isMinimalScanner ? 'min-h-9 text-xs' : 'min-h-12 text-sm sm:px-4'} ${eventType === 'event'
                                                    ? 'bg-orange-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_3px_10px_rgba(249,115,22,0.22)] before:absolute before:inset-0 before:bg-gradient-to-b before:from-white/20 before:to-transparent'
                                                    : 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
                                                    }`}
                                            >
                                                <div className="relative z-10 flex items-center justify-center gap-2">
                                                    <Ticket size={18} />
                                                    <span className="whitespace-nowrap">Regular Events</span>
                                                </div>
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <label className="px-1 text-xs font-black uppercase tracking-widest text-muted-foreground">Active Event</label>
                                <div className="relative group">
                                    {selectedEventData && urlEventId === selectedEvent && !eventPickerOpen ? (
                                        <NoiseBackground
                                            containerClassName="w-full rounded-lg p-1"
                                            className={`flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 ${isMinimalScanner ? 'min-h-11' : 'min-h-14 px-4'}`}
                                            gradientColors={["rgb(249, 115, 22)", "rgb(253, 186, 116)", "rgb(251, 146, 60)"]}
                                            noiseIntensity={0.12}
                                            speed={0.035}
                                        >
                                            <div className="min-w-0">
                                                {!isMinimalScanner && <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Authorized event</p>}
                                                <p className={`truncate font-bold ${isMinimalScanner ? 'text-sm' : ''}`}>{selectedEventData.type === 'sports' ? `${getTeamName(selectedEventData.homeTeam)} v ${getTeamName(selectedEventData.awayTeam)}` : selectedEventData.title}</p>
                                            </div>
                                            <button type="button" onClick={() => setEventPickerOpen(true)} className="shrink-0 rounded-md border border-border bg-background/80 px-3 py-2 text-xs font-bold text-primary backdrop-blur-sm transition-colors hover:bg-accent motion-reduce:transition-none">Change</button>
                                        </NoiseBackground>
                                    ) : events.length > 0 ? (
                                        <Select value={selectedEvent} onValueChange={(value) => void authorizeEvent(value)}>
                                            <SelectTrigger className={`w-full border-border bg-background text-foreground focus:ring-orange-500/20 ${isMinimalScanner ? 'h-11 rounded-lg' : 'h-14 rounded-lg'}`}>
                                                <SelectValue placeholder="Identify the target event" />
                                            </SelectTrigger>
                                            <SelectContent className='rounded-2xl border-border bg-popover text-popover-foreground shadow-2xl'>
                                                {events.map(event => (
                                                    <SelectItem key={event._id} value={event._id} className="cursor-pointer rounded-xl py-3 focus:bg-accent focus:text-accent-foreground">
                                                        {event.type === 'sports' ? (
                                                            <div className="flex items-center gap-3">
                                                                <TbSoccerField className="text-orange-500" />
                                                            <span className="font-bold">{getTeamName(event.homeTeam)} <span className="font-normal text-muted-foreground">v</span> {getTeamName(event.awayTeam)}</span>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-3">
                                                                <Ticket size={16} className="text-orange-500" />
                                                                <span className="font-bold">{event.title}</span>
                                                            </div>
                                                        )}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    ) : loadingTickets ? (
                                        <div className={`flex items-center gap-3 rounded-lg bg-muted px-4 ${isMinimalScanner ? 'h-11' : 'h-14'}`}>
                                            <Spinner className="text-orange-500" />
                                            <span className="text-muted-foreground text-sm">Initializing resources...</span>
                                        </div>
                                    ) : (
                                        <div className={`flex items-center gap-3 rounded-lg border border-dashed border-border bg-muted px-4 ${isMinimalScanner ? 'h-11' : 'h-14'}`}>
                                            <MdReport className="text-muted-foreground" />
                                            <span className="text-muted-foreground text-sm">{eventListError || 'No eligible events are available for scanning.'}</span>
                                        </div>
                                    )}
                                    {authorizationError && <div className="mt-2 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-xs leading-relaxed text-red-200" role="alert">{authorizationError}</div>}
                                </div>
                            </div>

                            {canViewEventStats && !isMinimalScanner ? <div className="space-y-4">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Monitor Mode</label>
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${monitorMode ? 'bg-green-500/10 text-green-400' : 'bg-orange-500/10 text-orange-400'}`}>
                                        {monitorMode ? 'AUTO-REFRESH' : 'MANUAL'}
                                    </span>
                                </div>
                                <div className="flex h-14 items-center justify-between rounded-2xl border border-border bg-muted px-6">
                                    <span className="text-sm font-medium text-muted-foreground">{monitorMode ? "Broadcast Active" : "Scanning Priority"}</span>
                                    <Switch checked={monitorMode} onCheckedChange={toggleMonitorMode} className="data-[state=checked]:bg-green-500" />
                                </div>
                            </div> : null}
                        </div>

                        {/* High Level Metrics */}
                        {!isMinimalScanner && canViewEventStats && selectedEventData && eventStats && (
                            <div className={`grid grid-cols-3 ${isMinimalScanner ? 'gap-2 mt-4 pt-4' : 'gap-4 mt-8 pt-8'} border-t border-border`}>
                                <div className={`rounded-xl bg-muted text-center ${isMinimalScanner ? 'p-2' : 'p-4'}`}>
                                    <p className="mb-1 text-[10px] font-black uppercase tracking-tighter text-muted-foreground">Checked In</p>
                                    <p className="text-2xl font-black text-foreground">{eventStats.totalPeopleCheckedIn || 0}</p>
                                </div>
                                <div className={`rounded-xl bg-muted text-center ${isMinimalScanner ? 'p-2' : 'p-4'}`}>
                                    <p className="mb-1 text-[10px] font-black uppercase tracking-tighter text-muted-foreground">Inside Now</p>
                                    <p className="text-2xl font-black text-green-500">{eventStats.totalPeopleInside || 0}</p>
                                </div>
                                <div className={`rounded-xl bg-muted text-center ${isMinimalScanner ? 'p-2' : 'p-4'}`}>
                                    <p className="mb-1 text-[10px] font-black uppercase tracking-tighter text-muted-foreground">Outside Now</p>
                                    <p className="text-2xl font-black text-red-400">{eventStats.totalPeopleOutside || 0}</p>
                                </div>
                            </div>
                        )}
                    </div>

                    {selectedEvent && canOperateScanner && <GateOperationPanel
                        selectTicketOperationAction={selectTicketOperation}
                        ticketOperation={ticketOperation}
                        canScan={canScanSelectedEvent}
                        canValidate={canValidateSelectedEvent}
                        canVoid={canVoid}
                        compact={isMinimalScanner}
                        loading={loading}
                        isAudition={Boolean(selectedEventData?.isAudition)}
                    />}

                    {/* Detailed Stand/Type Stats */}
                    {!isMinimalScanner && canViewEventStats && selectedEventData && eventStats?.standBreakdown && (
                        <div className="space-y-6">
                            <h2 className='text-xl sm:text-2xl font-black flex items-center gap-3 px-2 tracking-tight'>
                                <Users size={22} className="text-orange-500" />
                                DETAILED OCCUPANCY
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {Object.entries(eventStats?.standBreakdown).map(([name, data]: [string, any], idx) => (
                                    <div key={idx} className="bg-zinc-900/40 border border-white/5 p-6 rounded-3xl shadow-xl hover:bg-zinc-900/60 transition-colors">
                                        <div className="flex justify-between items-start mb-4">
                                            <div className="flex items-center gap-2">
                                                <div className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                                                <h3 className="text-lg font-bold text-white uppercase">{name}</h3>
                                            </div>
                                            <span className="text-xs font-bold text-zinc-500 bg-white/5 px-2 py-1 rounded-lg">
                                                {data.inside}/{data.total}
                                            </span>
                                        </div>
                                        {/* Progress Bar */}
                                        <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden mb-6">
                                            <div
                                                className="h-full bg-orange-500 transition-all duration-1000 ease-out"
                                                style={{ width: `${data.total > 0 ? Math.min(100, Math.max(0, (data.inside / data.total) * 100)) : 0}%` }}
                                            />
                                        </div>
                                        <div className="flex justify-between items-end">
                                            <div>
                                                <p className="text-[10px] font-black text-zinc-600 uppercase mb-1">Total In</p>
                                                <p className="text-3xl font-black text-white">{data.inside || 0}</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[10px] font-black text-zinc-600 uppercase mb-1">Not Inside</p>
                                                <p className="text-xl font-bold text-zinc-400">{(data.total - data.inside) || 0}</p>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Recent Scans Area */}
                    {!isMinimalScanner && <div className="space-y-4 pt-4">
                        <h2 className='text-xl sm:text-2xl font-black flex items-center gap-3 px-2 tracking-tight'>
                            <History size={24} className="text-zinc-500" />
                            RECENT ACTIVITY
                        </h2>
                        <div className="bg-zinc-900/40 border border-white/5 rounded-3xl min-h-[160px] overflow-hidden">
                            {recentScans.length > 0 ? (
                                <div className="divide-y divide-white/5">
                                    {recentScans.slice(0, isMinimalScanner ? 3 : 10).map((scan, i) => (
                                        <div key={i} className="flex items-center justify-between p-4 hover:bg-white/2 transition-colors">
                                            <div className="flex items-center gap-4">
                                                <div className={`p-2 rounded-full ${scan.status === 'IN' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                                                    {scan.status === 'IN' ? <UserCheck size={16} /> : scan.status === 'OUT' ? <UserMinus size={16} /> : scan.status === 'VOID' ? <UserX size={16} /> : <QrCode size={16} />}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-bold">{scan.userName}</p>
                                                    <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest">{scan.stand}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-black text-white">{scan.status}</p>
                                                <p className="text-[10px] text-zinc-500 font-medium">{scan.time}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center p-12 text-center gap-3">
                                    <div className="p-4 bg-zinc-950/50 rounded-full">
                                        <ShieldCheck className="text-zinc-700" size={32} />
                                    </div>
                                    <p className="text-sm font-medium text-zinc-600 italic">Security log is ready. Waiting for scan detection...</p>
                                </div>
                            )}
                        </div>
                    </div>}
                </div>

                {/* Right Column - Scanner UI */}
                <div className={isMinimalScanner ? 'w-full space-y-2' : 'mx-auto w-full max-w-sm lg:col-span-4'}>
                    {!monitorMode && selectedEvent && canOperateScanner && canUseCurrentMode && (
                        <div className={isMinimalScanner ? '' : 'sticky top-12 space-y-6'}>
                            <div className={`overflow-hidden border border-border bg-card ${isMinimalScanner ? 'rounded-xl' : 'rounded-xl shadow-sm'}`}>
                                <div className={`flex items-center justify-between border-b border-border bg-muted px-4 text-foreground ${isMinimalScanner ? 'py-1.5' : 'py-3'}`}>
                                    <span className="text-[10px] font-black uppercase tracking-widest">Live scanner</span>
                                    <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                                </div>

                                <TicketScanner
                                    selectTicketOperationAction={selectTicketOperation}
                                    ticketOperation={ticketOperation}
                                    canScan={canScanSelectedEvent}
                                    canValidate={canValidateSelectedEvent}
                                    canVoid={canVoid}
                                    compact={isMinimalScanner}
                                    cleanupDialogStateAction={cleanupDialogState}
                                    selectedEvent={selectedEvent}
                                    currentTicket={currentTicket}
                                    loading={loading}
                                    handleScanAction={handleScan}
                                    openApprovalModalAction={openApprovalModal}
                                    computedStatus={computedStatus}
                                    updateOpenApprovalModalAction={setOpenApprovalModal}
                                    scanError={scanError}
                                    isAudition={Boolean(selectedEventData?.isAudition)}
                                    hideControls
                                />

                            </div>

                            {/* Device Warning */}
                            {!isMinimalScanner && <div className="bg-orange-500/5 border border-orange-500/10 p-4 rounded-2xl flex items-start gap-3">
                                <MdReport className="text-orange-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-orange-200/60 leading-relaxed italic">
                                    Keep the QR code inside the frame. Check-in, check-out, and void modes process valid scans automatically; Scan Only validates without changing the ticket.
                                </p>
                            </div>}
                        </div>
                    )}

                    {!monitorMode && selectedEvent && !canOperateScanner && !canViewEventStats && (
                        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-sm text-red-600 dark:text-red-200">
                            This event assignment does not include scanner or live monitoring access.
                        </div>
                    )}

                    {!monitorMode && selectedEvent && !canOperateScanner && canViewEventStats && (
                        <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4 text-sm text-orange-700 dark:text-orange-100">
                            You have monitoring access for this event, but no scan operation is assigned. Live stats appear below.
                        </div>
                    )}

                    {!selectedEvent && (
                        <div className={`border-dashed border-border bg-card text-center ${isMinimalScanner ? 'rounded-2xl border p-5' : 'space-y-4 rounded-[2rem] border-2 p-12'}`}>
                            <div className="inline-block rounded-full bg-muted p-6">
                                <Power className="text-muted-foreground" size={isMinimalScanner ? 24 : 40} />
                            </div>
                            <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Select an event</h3>
                            <p className="text-xs text-muted-foreground">Choose an authorized event to initialize the scanner.</p>
                        </div>
                    )}
                </div>
            </div>
            {isMinimalScanner && canViewEventStats && selectedEventData && <div className="mx-auto mt-3 max-w-6xl space-y-3">
                <div className="grid grid-cols-3 gap-2">
                    {[
                        { label: 'Checked In', value: eventStats.totalPeopleCheckedIn, color: 'text-foreground' },
                        { label: 'Inside Now', value: eventStats.totalPeopleInside, color: 'text-green-500' },
                        { label: 'Outside Now', value: eventStats.totalPeopleOutside, color: 'text-red-400' },
                    ].map((stat) => <div key={stat.label} className="rounded-xl border border-border bg-card p-2 text-center">
                        <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">{stat.label}</p>
                        <p className={`text-lg font-black ${stat.color}`}>{stat.value || 0}</p>
                    </div>)}
                </div>
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                    <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground"><History size={14} />Recent Activity</div>
                    {recentScans.length > 0 ? recentScans.slice(0, 3).map((scan, index) => <div key={`${scan.time}-${index}`} className="flex items-center justify-between border-b border-border px-3 py-2 last:border-0">
                        <span className="truncate text-xs font-medium">{scan.userName} · {scan.stand}</span>
                        <span className="shrink-0 pl-3 text-right text-xs font-bold text-foreground">{scan.status}<span className="ml-2 text-[10px] font-normal text-muted-foreground">{scan.time}</span></span>
                    </div>) : <p className="px-3 py-3 text-xs text-muted-foreground">No recent scan activity.</p>}
                </div>
            </div>}
        </div>
    )
}

export default AdminTicketScanner
