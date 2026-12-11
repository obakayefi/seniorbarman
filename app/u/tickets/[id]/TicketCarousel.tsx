"use client"
import React, { useState, useRef, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer, Share2, Mail, Trash2, AlertCircle, Loader2, ExternalLink, Ticket as TicketIcon, Copy, Check } from 'lucide-react';
import { useQRCode } from "next-qrcode";
import { extractTicketStatus, formattedDate, formatTime, formatEventTime, getBaseUrl, getTeamLogo, getTeamName } from "@/lib/utils";
import Image from 'next/image';
import Link from 'next/link';
import { MdStadium } from "react-icons/md";
import { FaClock } from "react-icons/fa6";
import { BsFillCalendarDateFill } from "react-icons/bs";
// import { toPng } from 'html-to-image'; // Dynamic import in downloadPDF
import { useApp } from '@/context/AppContext';
import { TicketData, EventData } from "@/types/event";
import { toast } from 'sonner';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { HunchoRoleChecker } from '@/lib/helpers';

import ComboDeckView from './ComboDeckView';

interface TicketCarouselProps {
    tickets: TicketData[];
    eventInfo: EventData;
    user?: { firstName?: string; lastName?: string; role?: string };
}

export default function TicketCarousel({ tickets, eventInfo, user }: TicketCarouselProps) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [selectedType, setSelectedType] = useState<string | null>(null);
    const [showEmailModal, setShowEmailModal] = useState(false);
    const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
    const [emailAddress, setEmailAddress] = useState('');
    const [emailStatus, setEmailStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [emailError, setEmailError] = useState('');
    const [isDownloading, setIsDownloading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isDeletingBatch, setIsDeletingBatch] = useState(false);
    const [copiedComboId, setCopiedComboId] = useState<string | null>(null);
    const [activeComboIndex, setActiveComboIndex] = useState(0);
    const ticketRef = useRef<HTMLDivElement>(null);
    const { Image: QRImage } = useQRCode();
    const { user: currentUser } = useApp();

    // Partition tickets into Single and Combo Groups
    const { singleTickets, comboGroups } = useMemo(() => {
        const singles: any[] = [];
        const comboMap: Record<string, any[]> = {};

        tickets.forEach(ticket => {
            const standName = ticket.stand || (typeof ticket.ticketType === 'object' ? ticket.ticketType?.name : ticket.ticketType);
            const matchedEventType = eventInfo?.ticketTypes?.find(
                (t: any) => t.name?.trim().toLowerCase() === standName?.trim().toLowerCase()
            );
            const isEventCombo = Boolean(matchedEventType?.isCombo) && Number(matchedEventType?.comboSize || 0) >= 2;

            const isComboTicket = (ticket.isCombo || isEventCombo) && ticket.comboGroupId;

            if (isComboTicket && ticket.comboGroupId) {
                if (!comboMap[ticket.comboGroupId]) {
                    comboMap[ticket.comboGroupId] = [];
                }
                comboMap[ticket.comboGroupId].push(ticket);
            } else {
                singles.push(ticket);
            }
        });

        // Filter combo groups: a true combo group must have >= 2 passes
        const validComboGroups: any[] = [];
        Object.entries(comboMap).forEach(([groupId, groupTickets]) => {
            if (groupTickets.length >= 2) {
                validComboGroups.push({
                    groupId,
                    tickets: groupTickets,
                    ticketType: groupTickets[0]?.stand || groupTickets[0]?.ticketType?.name || 'Combo Pass',
                    price: groupTickets[0]?.price || 0,
                    createdAt: groupTickets[0]?.createdAt
                });
            } else {
                // If a combo group somehow has only 1 ticket, push it back to singles for standard viewing
                singles.push(...groupTickets);
            }
        });

        return {
            singleTickets: singles,
            comboGroups: validComboGroups
        };
    }, [tickets, eventInfo]);

    const hasSingles = singleTickets.length > 0;
    const hasCombos = comboGroups.length > 0;

    // View mode: default to combo if user ONLY has combos, else single
    const [viewMode, setViewMode] = useState<'single' | 'combo'>(!hasSingles && hasCombos ? 'combo' : 'single');

    if (!tickets || tickets.length === 0) return null;

    const getTicketTypeName = (t: any) => {
        if (typeof t.ticketType === 'object' && t.ticketType?.name) return t.ticketType.name;
        if (typeof t.ticketType === 'string') return t.ticketType;
        if (typeof t.stand === 'string') return t.stand;
        return 'General';
    };

    // Filter single tickets
    const activeSinglesPool = singleTickets.length > 0 ? singleTickets : tickets;
    const ticketTypes = Array.from(new Set(activeSinglesPool.map(getTicketTypeName)));
    const filteredTickets = selectedType
        ? activeSinglesPool.filter((t: any) => getTicketTypeName(t) === selectedType)
        : activeSinglesPool;

    const currentTicket = filteredTickets[currentIndex] || filteredTickets[0];
    const totalTickets = filteredTickets.length;

    // Reset index when changing type
    const handleTypeChange = (type: string | null) => {
        setSelectedType(type);
        setCurrentIndex(0);
    };

    const handleCopyComboLink = (groupId: string) => {
        const url = `${getBaseUrl()}/u/tickets/${eventInfo._id}/combo/${groupId}`;
        navigator.clipboard.writeText(url);
        setCopiedComboId(groupId);
        toast.success("Combo pack link copied!");
        setTimeout(() => setCopiedComboId(null), 2500);
    };

    const handlePrevious = () => {
        setCurrentIndex((prev) => (prev > 0 ? prev - 1 : totalTickets - 1));
    };

    const handleNext = () => {
        setCurrentIndex((prev) => (prev < totalTickets - 1 ? prev + 1 : 0));
    };

    const goToTicket = (index: number) => {
        setCurrentIndex(index);
    };

    const status_checkedIn = extractTicketStatus(currentTicket.checkInLogs) === "Checked In";
    const status_checkedOut = extractTicketStatus(currentTicket.checkInLogs) === "Checked Out";
    const status_notCheckedIn = extractTicketStatus(currentTicket.checkInLogs) === "Not Checked In";

    const statusBgColor = status_checkedIn
        ? "bg-orange-500 text-white"
        : status_checkedOut
            ? "bg-red-500 text-white"
            : "bg-muted text-muted-foreground";

    const formattedDate = (_date: Date) => {
        const date = new Date(_date);
        return date.toDateString();
    };

    // Generate page indicators (show max 5 at a time)
    const getPageIndicators = () => {
        const maxVisible = 5;
        let start = Math.max(0, currentIndex - Math.floor(maxVisible / 2));
        let end = Math.min(totalTickets, start + maxVisible);

        if (end - start < maxVisible) {
            start = Math.max(0, end - maxVisible);
        }

        return Array.from({ length: end - start }, (_, i) => start + i);
    };

    // Download ticket as PDF
    const downloadPDF = async () => {
        if (!ticketRef.current) return;

        setIsDownloading(true);
        try {
            // Dynamic import to avoid loading heavy library on initial page load
            const { toPng } = await import('html-to-image');
            const dataUrl = await toPng(ticketRef.current, {
                cacheBust: true,
                pixelRatio: 2,
            });

            const link = document.createElement('a');
            link.download = `ticket-${currentTicket._id?.slice(-8) || 'download'}.png`;
            link.href = dataUrl;
            link.click();
        } catch (error) {
            console.error('Failed to download ticket:', error);
            alert('Failed to download ticket. Please try again.');
        } finally {
            setIsDownloading(false);
        }
    };

    // Email ticket function
    const handleEmailTicket = async () => {
        if (!emailAddress || !emailAddress.includes('@')) {
            setEmailStatus('error');
            setEmailError('Please enter a valid email address');
            return;
        }

        setEmailStatus('loading');
        setEmailError('');

        try {
            const response = await fetch('/api/tickets/send-email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    recipientEmail: emailAddress,
                    ticketId: currentTicket._id || 'N/A',
                    eventTitle: eventInfo?.homeTeam
                        ? `${getTeamName(eventInfo.homeTeam)} vs ${getTeamName(eventInfo.awayTeam)}`
                        : eventInfo?.title,
                    eventDate: new Date(eventInfo?.date).toDateString(),
                    eventTime: formatEventTime(eventInfo?.date),
                    eventVenue: eventInfo?.venue,
                    ticketType: currentTicket.stand || currentTicket.ticketType || 'General',
                    qrCodeUrl: `${getBaseUrl()}/tickets/p/${currentTicket.checkInToken}/`,
                    hashToken: currentTicket.checkInToken,
                    senderName: 'Your Friend',
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to send email');
            }

            setEmailStatus('success');
            setTimeout(() => {
                // Keep success state for a bit then we can auto-close or let user close
            }, 2000);
        } catch (error: any) {
            console.error('Failed to send email:', error);
            setEmailStatus('error');
            setEmailError(error.message || 'Something went wrong. Please try again.');
        }
    };

    const closeEmailModal = () => {
        setShowEmailModal(false);
        setEmailAddress('');
        setEmailStatus('idle');
        setEmailError('');
    };

    const handleDeleteTicket = async () => {
        if (!window.confirm("Are you sure you want to delete this ticket? This action cannot be undone.")) {
            return;
        }

        setIsDeleting(true);
        try {
            const response = await fetch(`/api/tickets/manage/${currentTicket._id}`, {
                method: 'DELETE',
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to delete ticket');
            }

            toast.success('Ticket deleted successfully');
            // Reload the page to reflect changes
            window.location.reload();
        } catch (error: any) {
            console.error('Failed to delete ticket:', error);
            toast.error(error.message || 'Something went wrong. Please try again.');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleDeleteAllTickets = async () => {
        setIsDeletingBatch(true);
        try {
            const response = await fetch(`/api/tickets?eventId=${eventInfo._id}`, {
                method: 'DELETE',
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to delete tickets');
            }

            toast.success(data.message || 'All tickets deleted successfully');
            setShowDeleteAllModal(false);
            // Reload to reflect changes
            window.location.href = '/u/tickets';
        } catch (error: any) {
            console.error('Failed to delete all tickets:', error);
            toast.error(error.message || 'Something went wrong. Please try again.');
        } finally {
            setIsDeletingBatch(false);
        }
    };


    return (
        <div className="flex flex-col items-center w-full max-w-2xl mx-auto px-2 sm:px-4">
            {/* Top-Level Single vs Combo View Mode Toggle (shown when user has both, or has combos) */}
            {(hasCombos && hasSingles) && (
                <div className="flex items-center justify-center mb-6">
                    <div className="flex bg-muted/60 p-1 rounded-sm border border-border shadow-inner">
                        <button
                            type="button"
                            onClick={() => setViewMode('single')}
                            className={`flex items-center gap-2 px-5 py-2 text-xs font-black uppercase tracking-wider rounded-sm transition-all duration-200 ${
                                viewMode === 'single'
                                    ? 'bg-orange-500 text-white shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <TicketIcon size={14} /> Single Tickets ({singleTickets.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('combo')}
                            className={`flex items-center gap-2 px-5 py-2 text-xs font-black uppercase tracking-wider rounded-sm transition-all duration-200 ${
                                viewMode === 'combo'
                                    ? 'bg-orange-500 text-white shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <span className="h-2 w-2 rounded-full bg-orange-400 animate-pulse" />
                            Combo Packs ({comboGroups.length})
                        </button>
                    </div>
                </div>
            )}

            {/* ── COMBO VIEW MODE ── */}
            {viewMode === 'combo' && hasCombos ? (
                <div className="w-full flex flex-col items-center gap-6">
                    {/* Pack Switcher if user owns multiple combo packs */}
                    {comboGroups.length > 1 && (
                        <div className="w-full flex flex-col items-center gap-2 mb-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Select Combo Pack</span>
                            <div className="flex flex-wrap gap-2 justify-center">
                                {comboGroups.map((group, idx) => (
                                    <button
                                        key={group.groupId}
                                        onClick={() => setActiveComboIndex(idx)}
                                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-2 border ${
                                            activeComboIndex === idx
                                                ? "bg-orange-500 text-white border-orange-500 shadow-sm"
                                                : "bg-card text-muted-foreground border-border hover:border-orange-500/40"
                                        }`}
                                    >
                                        <span>Pack #{idx + 1}</span>
                                        <span className="text-[10px] opacity-80">({group.tickets.length} Passes)</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Integrated Interactive Combo Deck */}
                    {comboGroups[activeComboIndex] && (
                        <ComboDeckView
                            key={comboGroups[activeComboIndex].groupId}
                            comboGroup={comboGroups[activeComboIndex]}
                            eventInfo={eventInfo}
                            user={user}
                            packIndex={activeComboIndex}
                            totalPacks={comboGroups.length}
                        />
                    )}
                </div>
            ) : (
                /* ── SINGLE TICKETS CAROUSEL VIEW MODE ── */
                <>
                    {/* Header with status badge */}
                    <div className="w-full flex flex-col sm:flex-row justify-center items-center gap-3 mb-4">
                        <div className={`px-3 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-semibold uppercase ${statusBgColor}`}>
                            {status_checkedIn ? "● Active Pass" : status_notCheckedIn ? "● Not Used" : "● Used"}
                        </div>
                    </div>

                    {/* Breadcrumb */}
                    <div className="w-full text-center text-muted-foreground text-xs sm:text-sm mb-6 px-2">
                        <span className="hidden sm:inline">My Tickets › {eventInfo?.homeTeam ? `${getTeamName(eventInfo.homeTeam)} vs ${getTeamName(eventInfo.awayTeam)}` : eventInfo?.title} › </span><span className="text-foreground">Pass {currentIndex + 1} of {totalTickets}</span>
                    </div>

                    {/* Ticket Type Filter (shown for single tickets) */}
                    {ticketTypes.length > 1 && (
                        <div className="w-full mb-6">
                            <p className="text-muted-foreground text-xs sm:text-sm mb-3 text-center">Filter by ticket type</p>
                            <div className="flex gap-2 justify-center flex-wrap px-2">
                                <button
                                    onClick={() => handleTypeChange(null)}
                                    className={`px-4 py-2 rounded-sm text-sm font-medium transition-all duration-300 ${selectedType === null
                                        ? 'bg-orange-500 text-white font-bold'
                                        : 'bg-muted text-muted-foreground hover:bg-muted/70'
                                        }`}
                                >
                                    All ({activeSinglesPool.length})
                                </button>
                                {ticketTypes.map((type) => {
                                    const count = activeSinglesPool.filter((t: any) => (t.stand || t.ticketType || 'General') === type).length;
                                    return (
                                        <button
                                            key={type}
                                            onClick={() => handleTypeChange(type)}
                                            className={`px-4 py-2 rounded-sm text-sm font-medium transition-all duration-300 ${selectedType === type
                                                ? 'bg-orange-500 text-white font-bold'
                                                : 'bg-muted text-muted-foreground hover:bg-muted/70'
                                                }`}
                                        >
                                            {type} ({count})
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

            {/* Main Ticket Card */}
            <div className="relative isolate w-full mb-5 [perspective:1200px]">
                <div aria-hidden="true" className="absolute inset-x-3 top-2 bottom-0 translate-y-2 rotate-[1.8deg] rounded-md border border-orange-500/20 bg-card/70 shadow-lg" />
                <div aria-hidden="true" className="absolute inset-x-1.5 top-1 bottom-0 translate-y-1 -rotate-[1deg] rounded-md border border-border bg-card/90 shadow-md" />
                <div ref={ticketRef} className="relative w-full rounded-md border border-border bg-card p-3 shadow-xl sm:p-5">
                {/* Event Header */}
                <div className="mb-3 sm:mb-4">
                    <div className="flex justify-between items-center mb-1">
                        <p className="text-orange-500 text-[10px] sm:text-sm font-bold uppercase tracking-widest">
                            {eventInfo?.type === 'sports' ? 'Matchday Pass' : 'Event Pass'}
                        </p>
                        <div className="bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded-sm text-[10px] text-orange-500 font-bold uppercase"> Official </div>
                    </div>

                    {eventInfo?.homeTeam ? (
                        <div className="flex items-center justify-center gap-4 sm:gap-8 my-3 sm:my-4">
                            <div className="flex flex-col items-center gap-1.5 flex-1">
                                <Image
                                    className="w-10 h-10 sm:w-12 sm:h-12 object-contain"
                                    src={getTeamLogo(eventInfo.homeTeam)}
                                    alt={getTeamName(eventInfo.homeTeam)}
                                    height={64}
                                    width={64}
                                />
                                <h2 className="text-xs sm:text-sm font-bold text-foreground text-center leading-tight">
                                    {getTeamName(eventInfo.homeTeam)}
                                </h2>
                            </div>
                            <span className="text-xs sm:text-sm text-orange-500 bg-muted px-2.5 py-1 rounded-sm font-bold shrink-0">
                                vs
                            </span>
                            <div className="flex flex-col items-center gap-1.5 flex-1">
                                <Image
                                    className="w-10 h-10 sm:w-12 sm:h-12 object-contain"
                                    src={getTeamLogo(eventInfo.awayTeam)}
                                    alt={getTeamName(eventInfo.awayTeam)}
                                    height={64}
                                    width={64}
                                />
                                <h2 className="text-xs sm:text-sm font-bold text-foreground text-center leading-tight">
                                    {getTeamName(eventInfo.awayTeam)}
                                </h2>
                            </div>
                        </div>
                    ) : (
                        <h1 className="text-lg sm:text-xl font-black text-foreground mb-3 sm:mb-4 leading-tight tracking-tight">
                            {eventInfo?.title}
                        </h1>
                    )}

                    {/* Variant/Ticket Number */}
                    <div className="flex flex-col gap-3 bg-muted/30 p-3 sm:p-4 -mx-3 sm:-mx-5 border-y border-border">
                        <div className="grid grid-cols-2 gap-4 w-full">
                            <div className="flex flex-col gap-1 items-center text-center">
                                <p className="text-muted-foreground uppercase text-[9px] sm:text-[10px] font-black tracking-widest mb-1">Date</p>
                                <p className="text-foreground font-bold text-sm sm:text-lg">
                                    {eventInfo?.date ? new Date(eventInfo.date).toLocaleDateString('en-GB') : 'N/A'}
                                </p>
                            </div>
                            <div className="flex flex-col gap-1 items-center text-center">
                                <p className="text-muted-foreground uppercase text-[9px] sm:text-[10px] font-black tracking-widest mb-1">Kickoff</p>
                                <p className="text-foreground font-bold text-sm sm:text-lg">{formatEventTime(eventInfo?.date)}</p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-1 items-center text-center w-full pt-2.5 border-t border-border">
                            <p className="text-muted-foreground uppercase text-[9px] sm:text-[10px] font-black tracking-widest mb-1">Venue</p>
                            <p className="text-orange-500 font-black text-base sm:text-xl tracking-tight">{eventInfo?.venue}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-4 w-full pt-2.5 border-t border-border">
                            <div className="text-center">
                                <p className="text-muted-foreground uppercase text-[9px] sm:text-[10px] font-black tracking-widest mb-1">Gate/Type</p>
                                <p className="text-foreground font-bold text-sm sm:text-base">{getTicketTypeName(currentTicket)}</p>
                            </div>
                            <div className="text-center">
                                <p className="text-muted-foreground uppercase text-[9px] sm:text-[10px] font-black tracking-widest mb-1">Variant</p>
                                <p className="text-orange-500 font-black text-lg sm:text-xl">
                                    {String(currentIndex + 1).padStart(2, '0')}
                                    <span className="text-muted-foreground/60 font-normal px-1">/</span>
                                    {String(totalTickets).padStart(2, '0')}
                                </p>
                            </div>
                        </div>

                        {(currentTicket.createdAt || currentTicket.issuedAt) && (
                            <div className="text-center pt-2 border-t border-border">
                                <p className="text-muted-foreground uppercase text-[9px] sm:text-[10px] font-black tracking-widest mb-0.5">Purchased</p>
                                <p className="text-muted-foreground font-medium text-xs">
                                    {new Date(currentTicket.createdAt || currentTicket.issuedAt).toLocaleString('en-GB', {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* QR Code */}
                <div className="flex justify-center mb-3">
                    <div className="bg-white p-3 rounded-lg shadow-inner">
                        <QRImage
                            text={`${getBaseUrl()}/tickets/p/${currentTicket.checkInToken}`}
                            options={{
                                type: 'image/jpeg',
                                quality: 0.3,
                                errorCorrectionLevel: 'M',
                                margin: 2,
                                scale: 4,
                                width: 216,
                                color: {
                                    dark: '#f97316',
                                    light: '#FFF',
                                },
                            }}
                        />
                    </div>
                </div>

                {/* Scans Remaining */}
                <div className="text-center mb-3">
                    <p className="text-orange-500 font-semibold text-base">
                        {status_notCheckedIn ? `Ready to Scan` : status_checkedIn ? 'Scanned' : 'Expired'}
                    </p>
                    <p className="text-muted-foreground text-sm uppercase">Single Entry Pass</p>
                </div>

                {/* Ticket Details */}
                {/* <div className="flex justify-between gap-4 border-t border-zinc-800 pt-6">
                    <section className='flex flex-col gap-4'>
                        <div>
                            <p className="text-zinc-500 uppercase text-xs mb-1">Section</p>
                            <p className="text-white">#{currentTicket._id?.slice(-8) || 'N/A'}</p>
                        </div>
                    </section>
                    <section className='flex flex-col gap-4 items-end text-right'>
                        <div>
                            <p className="text-zinc-500 uppercase text-xs mb-1">Holder</p>
                            <p className="text-white">{user ? `${user.firstName} ${user.lastName}` : (currentTicket.createdBy?.firstName ? `${currentTicket.createdBy.firstName} ${currentTicket.createdBy.lastName}` : (currentTicket.email || 'Guest'))}</p>
                        </div>
                    </section>
                </div> */}

                {/* Present at Gate Button */}
                <button className="w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold py-2.5 sm:py-3 rounded-sm mt-3 sm:mt-4 flex items-center justify-center gap-2 transition-colors text-sm">
                    <MdStadium size={20} />
                    PRESENT AT GATE
                </button>
                <p className="text-center text-muted-foreground text-xs mt-2">Do not share this code. Expires after final scan.</p>
                </div>
            </div>

            {/* Navigation Controls */}
            {totalTickets > 1 && (
                <>
                    <div className="flex items-center gap-2 mb-4">
                        <button
                            onClick={handlePrevious}
                            className="p-2 hover:bg-muted rounded-full transition-colors"
                            aria-label="Previous ticket"
                        >
                            <ChevronLeft size={20} className="text-muted-foreground" />
                        </button>

                        {/* Page Indicators */}
                        <div className="flex gap-2">
                            {getPageIndicators().map((index) => (
                                <button
                                    key={index}
                                    onClick={() => goToTicket(index)}
                                    className={`w-10 h-10 rounded-full transition-all ${index === currentIndex
                                        ? 'bg-orange-500 text-white'
                                        : 'bg-muted text-muted-foreground hover:bg-muted/70'
                                        }`}
                                >
                                    {index + 1}
                                </button>
                            ))}
                        </div>

                        <button
                            onClick={handleNext}
                            className="p-2 hover:bg-muted rounded-full transition-colors"
                            aria-label="Next ticket"
                        >
                            <ChevronRight size={20} className="text-muted-foreground" />
                        </button>
                    </div>

                    <p className="text-muted-foreground text-sm mb-6">Switch between tickets in your batch</p>
                </>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 w-full">
                <button
                    onClick={downloadPDF}
                    disabled={isDownloading}
                    className="flex flex-1 items-center justify-center gap-2 px-4 sm:px-6 py-2 sm:py-3 bg-muted hover:bg-muted/80 text-foreground border border-border rounded-sm transition-colors text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Download size={18} />
                    {isDownloading ? 'Downloading...' : 'Download PDF'}
                </button>

                {HunchoRoleChecker(currentUser?.role) && (
                    <button
                        onClick={handleDeleteTicket}
                        disabled={isDeleting}
                        className="flex flex-1 items-center justify-center gap-2 px-4 sm:px-6 py-2 sm:py-3 bg-red-600/10 border border-red-600/20 hover:bg-red-600/20 text-red-500 rounded-sm transition-colors text-sm sm:text-base disabled:opacity-50"
                    >
                        {isDeleting ? 'Deleting...' : 'Delete Ticket'}
                    </button>
                )}

                <Dialog open={showDeleteAllModal} onOpenChange={setShowDeleteAllModal}>
                    <DialogTrigger asChild>
                        <button
                            disabled={isDeletingBatch}
                            className="flex flex-1 items-center justify-center gap-2 px-4 sm:px-6 py-2 sm:py-3 bg-red-600 hover:bg-red-700 text-white rounded-sm transition-colors text-sm sm:text-base disabled:opacity-50"
                        >
                            {isDeletingBatch ? (
                                <>
                                    <Loader2 size={18} className="animate-spin" />
                                    Deleting All...
                                </>
                            ) : (
                                <>
                                    <Trash2 size={18} />
                                    Delete All Tickets
                                </>
                            )}
                        </button>
                    </DialogTrigger>
                    <DialogContent className="bg-card border-border">
                        <DialogHeader>
                            <DialogTitle className="text-foreground flex items-center gap-2">
                                <AlertCircle className="text-red-500" size={20} />
                                Confirm Batch Deletion
                            </DialogTitle>
                            <DialogDescription className="text-muted-foreground">
                                This will permanently delete all <span className="text-foreground font-bold">{tickets.length}</span> tickets for this event. This action cannot be undone.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2 sm:gap-0">
                            <Button variant="outline" onClick={() => setShowDeleteAllModal(false)} className="bg-muted border-border text-foreground hover:bg-muted/80 rounded-sm">
                                Cancel
                            </Button>
                            <Button variant="destructive" onClick={handleDeleteAllTickets} disabled={isDeletingBatch} className="bg-red-600 hover:bg-red-700 text-white rounded-sm">
                                {isDeletingBatch ? "Deleting..." : "Delete All Tickets"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
                </>
            )}

        </div>
    );
}
