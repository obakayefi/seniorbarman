"use client"
import React, { SetStateAction } from 'react'
import { QrCode, User2Icon, UserCheck, UserMinus, UserX, ScanLine } from "lucide-react";
import { Scanner } from "@yudiel/react-qr-scanner";
import { extractTicketStatus, statusBadgeStyle } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RiVerifiedBadgeFill } from "react-icons/ri";
import { MdReport, MdStadium } from "react-icons/md";
import type { TicketOperationType } from "@/types/scanner";
import { Spinner } from "@/components/ui/spinner";

import type { TicketSummary } from "@/types/data";
import { ScanError } from "@/types/scan-error";
import { Button } from "@/components/ui/button";

type Props = {
    isAudition: boolean;
    handleScanAction: (detectedCodes: any) => Promise<void>;
    openApprovalModalAction: boolean;
    updateOpenApprovalModalAction: React.Dispatch<SetStateAction<boolean>>;
    computedStatus: string | null;
    currentTicket: TicketSummary | null;
    selectedEvent: string;
    canScan: boolean;
    canValidate: boolean;
    canVoid: boolean;
    compact?: boolean;
    loading: boolean;
    cleanupDialogStateAction: () => void;
    selectTicketOperationAction: (operation: TicketOperationType) => void;
    ticketOperation: TicketOperationType;
    scanError?: ScanError;
    hideControls?: boolean;
}

type GateOperationPanelProps = Pick<Props, 'canScan' | 'canValidate' | 'canVoid' | 'compact' | 'isAudition' | 'loading' | 'selectTicketOperationAction' | 'ticketOperation'>;

export function GateOperationPanel({ canScan, canValidate, canVoid, compact = false, isAudition, loading, selectTicketOperationAction, ticketOperation }: GateOperationPanelProps) {
    const [pendingModeChange, setPendingModeChange] = React.useState<{ mode: TicketOperationType; label: string } | null>(null);
    const modes = ([
        { value: 'check-in', label: isAudition ? 'Check Applicant In' : 'Check In', icon: UserCheck, active: 'border-green-500 bg-green-600 text-white', idle: 'border-border bg-background text-foreground hover:border-green-500', description: 'Automatically check valid tickets in.' },
        { value: 'check-out', label: isAudition ? 'Check Applicant Out' : 'Check Out', icon: UserMinus, active: 'border-rose-500 bg-rose-600 text-white', idle: 'border-border bg-background text-foreground hover:border-rose-500', description: 'Automatically check valid tickets out.' },
        { value: 'void', label: isAudition ? 'Void Applicant' : 'Void Ticket', icon: UserX, active: 'border-red-500 bg-red-600 text-white', idle: 'border-border bg-background text-foreground hover:border-red-500', description: 'Mark the scanned ticket as void.' },
        { value: 'scan', label: 'Scan Only', icon: ScanLine, active: 'border-orange-500 bg-orange-500 text-white', idle: 'border-border bg-background text-foreground hover:border-orange-500', description: 'Read ticket details without changing status.' },
    ] as const).filter(mode => mode.value === 'void' ? canVoid : mode.value === 'scan' ? canScan : canValidate);
    return <section aria-label="Gate operations" className={`rounded-xl border border-border bg-card ${compact ? 'p-3 sm:p-4' : 'p-5'}`}>
        <div className="mb-3 flex items-center justify-between gap-3">
            <div><h2 className="font-bold text-foreground">Gate operations</h2><p className="text-xs text-muted-foreground">Choose what happens after a valid scan.</p></div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {modes.map(mode => {
                const active = ticketOperation === mode.value;
                return <button key={mode.value} type="button" disabled={loading} onClick={() => active ? undefined : setPendingModeChange({ mode: mode.value, label: mode.label })}
                    className={`relative flex min-h-[6.25rem] w-full flex-col items-start justify-center rounded-lg border px-4 py-4 text-left transition-all duration-200 ease-out hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 motion-reduce:transform-none motion-reduce:transition-none sm:min-h-[6.75rem] sm:px-5 ${active ? `${mode.active} shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_14px_rgba(249,115,22,0.12)]` : mode.idle}`}>
                    <span className="absolute right-4 top-4 flex h-6 w-6 items-center justify-center sm:right-5"><mode.icon size={14} /></span>
                    <span className="block w-full min-w-0 pr-7 text-[13px] font-bold leading-snug sm:text-sm">{mode.label}</span>
                    <span className={`mt-1.5 block w-full text-left text-[11px] leading-snug sm:text-xs ${active ? 'text-white/85' : 'text-muted-foreground'}`}>{mode.description}</span>
                </button>;
            })}
        </div>
        <Dialog open={Boolean(pendingModeChange)} onOpenChange={open => !open && setPendingModeChange(null)}>
            <DialogContent className="max-w-sm border border-border bg-background text-foreground shadow-2xl">
                <DialogHeader><DialogTitle>Switch to {pendingModeChange?.label}?</DialogTitle><DialogDescription className="text-muted-foreground">Every valid scan will {pendingModeChange?.mode === 'check-in' ? `check each ${isAudition ? 'applicant' : 'ticket holder'} in` : pendingModeChange?.mode === 'check-out' ? `check each ${isAudition ? 'applicant' : 'ticket holder'} out` : pendingModeChange?.mode === 'void' ? `void each ${isAudition ? 'applicant record' : 'ticket'}` : 'show ticket details without changing its status'} automatically until you switch modes.</DialogDescription></DialogHeader>
                <DialogFooter><Button variant="outline" onClick={() => setPendingModeChange(null)}>Keep current mode</Button><Button onClick={() => { if (pendingModeChange) selectTicketOperationAction(pendingModeChange.mode); setPendingModeChange(null); }} className={pendingModeChange?.mode === 'void' ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-primary text-primary-foreground'}>Switch mode</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    </section>;
}


export default function TicketScanner({
    handleScanAction,
    openApprovalModalAction,
    currentTicket,
    loading,
    computedStatus,
    cleanupDialogStateAction,
    updateOpenApprovalModalAction,
    selectedEvent,
    canScan,
    canValidate,
    selectTicketOperationAction,
    ticketOperation,
    scanError,
    isAudition,
    canVoid,
    compact = false,
    hideControls = false
}: Props) {
    const [showAnswers, setShowAnswers] = React.useState(false);
    const [pendingModeChange, setPendingModeChange] = React.useState<{ mode: TicketOperationType; label: string } | null>(null);

    const requestModeChange = (nextMode: TicketOperationType, label: string) => {
        if (nextMode === ticketOperation) return;
        setPendingModeChange({ mode: nextMode, label });
    };

    const confirmModeChange = () => {
        if (!pendingModeChange) return;
        selectTicketOperationAction(pendingModeChange.mode);
        setPendingModeChange(null);
    };

    const pendingModeAction = pendingModeChange?.mode === 'check-in'
        ? `check each ${isAudition ? 'applicant' : 'ticket holder'} in`
        : pendingModeChange?.mode === 'check-out'
            ? `check each ${isAudition ? 'applicant' : 'ticket holder'} out`
            : pendingModeChange?.mode === 'void'
                ? `void each ${isAudition ? 'applicant record' : 'ticket'}`
                : 'validate each scan without changing its status';

    const availableModes = ([
        { value: 'check-in', label: isAudition ? 'Applicant In' : 'Check In', icon: UserCheck, active: 'border-green-500 bg-green-600 text-white', idle: 'border-border bg-background text-foreground hover:border-green-500', description: 'Check valid entries in automatically.' },
        { value: 'check-out', label: isAudition ? 'Applicant Out' : 'Check Out', icon: UserMinus, active: 'border-rose-500 bg-rose-600 text-white', idle: 'border-border bg-background text-foreground hover:border-rose-500', description: 'Check valid entries out automatically.' },
        { value: 'void', label: isAudition ? 'Void Applicant' : 'Void Ticket', icon: UserX, active: 'border-red-500 bg-red-600 text-white', idle: 'border-border bg-background text-foreground hover:border-red-500', description: 'Void the scanned ticket.' },
        { value: 'scan', label: 'Scan Only', icon: ScanLine, active: 'border-orange-400 bg-orange-500 text-white', idle: 'border-border bg-background text-foreground hover:border-orange-400', description: 'Show ticket details without changing status.' },
    ] as const).filter(mode => mode.value === 'void' ? canVoid : mode.value === 'scan' ? canScan : canValidate);
    const activeMode = availableModes.find(mode => mode.value === ticketOperation);


    return (
        <section
            className={`w-full overflow-hidden rounded-lg bg-transparent ${compact ? 'p-0' : 'mt-1 p-4 py-0 md:border-2 md:border-border md:bg-card md:p-8'}`}>
            {/* DESKTOP SCANNER */}
            <div className={`w-full ${compact && !hideControls ? 'flex flex-col gap-2 lg:grid lg:grid-cols-[minmax(10rem,0.75fr)_minmax(0,1.25fr)] lg:items-center' : 'flex flex-col gap-2'}`}>
                {!hideControls && <div className={compact ? 'hidden space-y-2 lg:col-start-1 lg:row-start-1 lg:block lg:space-y-3' : 'mb-1 py-4'}>
                    <h2 className={compact ? 'text-lg font-black sm:text-xl' : isAudition ? 'text-xl md:text-2xl font-black' : 'text-2xl md:text-4xl font-bold'}>
                        Gate Operations
                    </h2>
                    {!compact && <p className="mt-2 text-sm text-muted-foreground">Choose the gate mode once, then scan continuously.</p>}
                </div>}

                {!hideControls && <section className={`order-2 w-full ${compact ? 'rounded-xl border border-border bg-card p-3 sm:p-4' : ''}`} aria-label="Scanner mode">
                    {compact && <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-foreground">Gate mode</span>
                        {activeMode && <span className="max-w-[65%] truncate rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">{activeMode.label} active</span>}
                    </div>}
                    <div className={`grid w-full grid-cols-2 ${compact ? 'gap-2 lg:gap-2.5' : 'gap-2'}`}>
                    {availableModes.map(mode => {
                        const active = ticketOperation === mode.value;
                        const disabled = loading;
                        return <button key={mode.value} type="button" disabled={disabled} onClick={() => requestModeChange(mode.value, mode.label)}
                            className={`${compact ? 'min-h-[3.25rem] justify-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs sm:px-3' : 'min-h-12 justify-center gap-2 rounded-xl px-3 py-3 text-xs sm:text-sm'} flex items-center border font-bold transition-all disabled:opacity-40 ${active ? `${mode.active} shadow-sm` : mode.idle}`}>
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-white/15' : 'bg-muted'}`}><mode.icon size={compact ? 16 : 18} /></span>
                            <span className="min-w-0 flex-1"><span className="block truncate">{mode.label}</span>{compact && <span className={`mt-0.5 block truncate text-[9px] font-medium leading-tight ${active ? 'text-white/80' : 'text-muted-foreground'}`}>{mode.description}</span>}</span>
                            {active && <span className="shrink-0 text-[9px] font-black uppercase tracking-wide">On</span>}
                        </button>;
                    })}
                    </div>
                    {compact && activeMode && <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">Each valid scan will {pendingModeAction}.</p>}
                </section>}
                {!canVoid && !compact && <p className="text-[11px] text-muted-foreground">Only modes granted for this event are available.</p>}

                {!hideControls && <Dialog open={Boolean(pendingModeChange)} onOpenChange={(open) => !open && setPendingModeChange(null)}>
                    <DialogContent className="max-w-sm border border-border bg-background text-foreground shadow-2xl">
                        <DialogHeader>
                            <DialogTitle className="font-black uppercase tracking-wider text-foreground">Switch to {pendingModeChange?.label}?</DialogTitle>
                            <DialogDescription className="pt-2 text-muted-foreground">
                                Every valid scan will {pendingModeAction} automatically until you change modes.
                                {pendingModeChange?.mode === 'void' && ' Voided records cannot be used for entry.'}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2 sm:gap-2">
                            <Button type="button" variant="outline" onClick={() => setPendingModeChange(null)} className="border-border bg-muted text-foreground hover:bg-accent">
                                Keep current mode
                            </Button>
                            <Button type="button" onClick={confirmModeChange} className={pendingModeChange?.mode === 'void' ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-orange-500 text-white hover:bg-orange-600'}>
                                Switch mode
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>}

                <section className={`order-1 h-auto overflow-hidden rounded-xl ${compact && !hideControls ? 'lg:order-2 lg:row-span-2 lg:col-start-2 lg:row-start-1' : ''}`}>
                    {ticketOperation && !openApprovalModalAction ? (
                        <div className={`relative flex w-full justify-center ${compact ? 'py-1 lg:py-0' : 'py-4'}`}>
                            <div className={`${compact ? 'h-[min(37dvh,22rem)] w-[min(76vw,37dvh,22rem)] lg:h-auto lg:w-full lg:max-w-[20rem]' : 'w-[80%] aspect-square'} relative aspect-square overflow-hidden rounded-xl border border-orange-500/40 bg-black shadow-[0_12px_40px_-18px_rgba(249,115,22,0.55)]`}>
                                {loading ? (
                                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center space-y-4 z-10">
                                        <Spinner />
                                        <p className="text-sm font-bold text-zinc-400">Verifying...</p>
                                    </div>
                                ) : null}
                                {!loading && <Scanner
                                    onScan={handleScanAction}
                                    onError={(error: any) => console.log(error?.message)}
                                    components={{ finder: false, torch: true, zoom: true }}
                                    styles={{
                                        container: { width: '100%', height: '100%' }
                                    }}
                                />}
                                {compact && !loading && <>
                                    <div className="pointer-events-none absolute inset-[12%] z-10" aria-hidden="true">
                                        <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-[3px] border-t-[3px] border-orange-400" />
                                        <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-[3px] border-t-[3px] border-orange-400" />
                                        <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-[3px] border-l-[3px] border-orange-400" />
                                        <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-[3px] border-r-[3px] border-orange-400" />
                                    </div>
                                    <div className="pointer-events-none absolute inset-x-[12%] top-1/2 z-10 h-px bg-orange-400/90 shadow-[0_0_12px_rgba(251,146,60,0.9)]" aria-hidden="true" />
                                    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center">
                                        <span className="rounded-full bg-black/65 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur-sm">Align the code inside the frame</span>
                                    </div>
                                </>}
                            </div>
                        </div>
                    ) : null}
                </section>
            </div>
            <Dialog open={openApprovalModalAction} onOpenChange={(open) => {
                if (!open) {
                    cleanupDialogStateAction()
                }
                updateOpenApprovalModalAction(open)
            }}>
                <DialogContent className={'max-w-lg border border-border bg-background/95 text-foreground shadow-2xl backdrop-blur-xl'}>
                    <DialogHeader>
                        <DialogTitle className={'flex items-center gap-2 text-xl font-black uppercase tracking-wider text-foreground'}>
                            <QrCode className="text-orange-500" size={24} />
                            {ticketOperation === 'scan' ? (isAudition ? 'Applicant Scan Result' : 'Ticket Scan Result') : `${isAudition ? 'Applicant' : 'Ticket'} ${ticketOperation?.replace('-', ' ') || 'Scan'} Result`}
                        </DialogTitle>
                    </DialogHeader>

                    <section className='flex flex-col gap-6 py-4'>
                        {/* Error State */}
                        {scanError ? (
                            <div className="flex flex-col items-center justify-center space-y-6">
                                <div className="p-4 rounded-full bg-red-500/10 border border-red-500/20">
                                    <MdReport size={48} className="text-red-500" />
                                </div>

                                <div className="text-center space-y-2">
                                    <h3 className="text-2xl font-bold text-foreground">{scanError.title}</h3>
                                    <p className="mx-auto max-w-xs text-muted-foreground">{scanError.message}</p>
                                    {scanError.suggestion && (
                                        <p className="mt-4 rounded-lg border border-border bg-muted p-3 text-sm text-muted-foreground">
                                            💡 {scanError.suggestion}
                                        </p>
                                    )}
                                </div>

                                {/* Show Ticket Details even on Error if available */}
                                {(scanError.ticket || currentTicket) && (
                                    <div className="mt-4 w-full rounded-2xl border border-border bg-card p-4 opacity-90">
                                        <div className="flex justify-center mb-4">
                                            <div className='flex items-center gap-2 text-red-400 bg-red-500/10 border border-red-500/30 px-4 py-2 rounded-xl'>
                                                <MdReport size={20} />
                                        <span className="font-bold">Scan could not be completed</span>
                                            </div>
                                        </div>

                                        {/* Ticket Info */}
                                        <div className="grid grid-cols-2 gap-4 border-t border-border pt-4">
                                            <div className='flex flex-col items-center gap-1'>
                                                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{isAudition ? 'Applicant' : 'Ticket type'}</span>
                                                <span className="font-bold text-foreground">{(scanError.ticket || currentTicket).stand || 'General'}</span>
                                            </div>
                                            <div className='flex flex-col items-center gap-1'>
                                                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Holder</span>
                                                <span className="text-center font-bold text-foreground">
                                                    {(scanError.ticket || currentTicket).createdBy?.firstName
                                                        ? `${(scanError.ticket || currentTicket).createdBy.firstName} ${(scanError.ticket || currentTicket).createdBy.lastName || ''}`
                                                        : 'N/A'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-3 w-full pt-4">
                                    <button
                                        onClick={cleanupDialogStateAction}
                                        className="col-span-1 rounded-xl bg-muted py-3 font-bold text-foreground transition-colors hover:bg-accent"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        ) : loading && !currentTicket ? (
                            <div className="flex flex-col items-center justify-center py-12 space-y-6">
                                {/* Animated QR Scanner Icon */}
                                <div className="relative">
                                    <div className="absolute inset-0 bg-orange-500/20 rounded-full blur-2xl animate-pulse"></div>
                                    <QrCode className="relative text-orange-500 animate-pulse" size={80} />
                                </div>

                                {/* Scanning Text */}
                                <div className="text-center space-y-2">
                                    <h3 className="text-2xl font-bold text-foreground">Processing Ticket...</h3>
                                    <p className="text-muted-foreground">Please wait while we verify the ticket</p>
                                </div>

                                {/* Loading Bars */}
                                <div className="w-64 space-y-2">
                                    <div className="h-1 overflow-hidden rounded-full bg-muted">
                                        <div className="h-full bg-gradient-to-r from-orange-500 to-orange-400 rounded-full animate-[loading_1.5s_ease-in-out_infinite]"></div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* Validation Badge */}
                                <div className="flex justify-center">
                                    {(selectedEvent && currentTicket) && selectedEvent.toString() === (currentTicket.event?._id || currentTicket.event)?.toString() ? (
                                        <div className='flex items-center gap-2 text-green-400 bg-green-500/10 border border-green-500/30 px-6 py-3 rounded-2xl'>
                                            <RiVerifiedBadgeFill size={28} />
                                            <span className="font-bold text-lg">{ticketOperation === 'scan' ? `Valid ${isAudition ? 'Applicant' : 'Ticket'}` : ticketOperation === 'void' ? `${isAudition ? 'Applicant' : 'Ticket'} Voided` : `${ticketOperation === 'check-in' ? 'Checked In' : 'Checked Out'}`}</span>
                                        </div>
                                    ) : (
                                        <div className='flex items-center gap-2 text-red-400 bg-red-500/10 border border-red-500/30 px-6 py-3 rounded-2xl'>
                                            <MdReport size={28} />
                                            <span className="font-bold text-lg">Event Mismatch</span>
                                        </div>
                                    )}
                                </div>

                                {/* Event Information - Conditional based on event type */}
                                {currentTicket && (
                                    <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
                                        {/* Event Title/Match */}
                                        {currentTicket.event?.homeTeam && currentTicket.event?.awayTeam ? (
                                            <div className="text-center">
                                                <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Football Match</p>
                                                <div className='flex items-center justify-center gap-3 text-2xl font-bold'>
                                                    <span className='text-primary'>{(currentTicket.event.homeTeam as any)?.name ?? currentTicket.event.homeTeam}</span>
                                                    <span className="text-muted-foreground">vs</span>
                                                    <span className='text-primary'>{(currentTicket.event.awayTeam as any)?.name ?? currentTicket.event.awayTeam}</span>
                                                </div>
                                            </div>
                                        ) : currentTicket.event?.title ? (
                                            <div className="text-center">
                                                <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Event</p>
                                                <h3 className="text-2xl font-bold text-primary">{currentTicket.event.title}</h3>
                                            </div>
                                        ) : null}

                                        {/* Ticket Status Badge */}
                                        <div className='flex justify-center'>
                                            <div className={`${statusBadgeStyle(computedStatus ?? "Unknown")} px-4 py-2 rounded-xl font-bold uppercase tracking-wide text-sm`}>
                                                {computedStatus ?? "Unknown"}
                                            </div>
                                        </div>
                                        {(currentTicket as any).accessSource === 'grant' && (
                                            <p className="text-center text-xs font-semibold text-amber-300">Granted ticket · payment not required</p>
                                        )}

                                        {/* Ticket Details */}
                                        <div className="grid grid-cols-2 gap-4 border-t border-border pt-4">
                                            {/* Bio Data / Picture for Audition */}
                                            {isAudition && (currentTicket as any).applicantPicture && (
                                                <div className="col-span-2 flex justify-center mb-4">
                                                    <div className="h-40 w-40 rounded-2xl overflow-hidden border-2 border-orange-500/30">
                                                        <img
                                                            src={(currentTicket as any).applicantPicture}
                                                            alt="Applicant"
                                                            className="h-full w-full object-cover"
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {/* Stand/Section */}
                                            <div className='flex flex-col items-center gap-2 rounded-xl bg-muted p-3'>
                                                <MdStadium size={24} className="text-orange-500" />
                                                <span className="text-xs uppercase tracking-wider text-muted-foreground">{isAudition ? "Category" : "Stand"}</span>
                                                <span className='font-bold text-foreground'>{currentTicket.stand || 'General'}</span>
                                            </div>

                                            {/* Ticket Holder */}
                                            <div className='flex flex-col items-center gap-2 rounded-xl bg-muted p-3'>
                                                <User2Icon size={24} className="text-orange-500" />
                                                <span className="text-xs uppercase tracking-wider text-muted-foreground">{isAudition ? "Applicant" : "Holder"}</span>
                                                <span className='text-center font-bold text-foreground'>
                                                    {currentTicket?.createdBy?.firstName && currentTicket?.createdBy?.lastName
                                                        ? `${currentTicket.createdBy.firstName} ${currentTicket.createdBy.lastName}`
                                                        : currentTicket?.createdBy?.firstName || 'N/A'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* View Audition Answers Button */}
                                        {isAudition && (currentTicket as any).formAnswers?.length > 0 && (
                                            <div className="pt-4">
                                                <Button
                                                    onClick={() => setShowAnswers(!showAnswers)}
                                                    variant="outline"
                                                    className="w-full border-border text-muted-foreground text-[10px] font-black uppercase tracking-widest hover:text-foreground"
                                                >
                                                    {showAnswers ? "Hide Form Answers" : "View Audition Answers"}
                                                </Button>

                                                {showAnswers && (
                                                    <div className="mt-4 space-y-4 rounded-xl border border-border bg-muted p-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                                        {(currentTicket as any).formAnswers.map((ans: any, idx: number) => (
                                                            <div key={idx} className="space-y-1">
                                                                <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">{ans.fieldLabel}</p>
                                                                <p className="text-sm font-medium text-foreground">{ans.answer || "N/A"}</p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                    </div>
                                )}



                            </>
                        )}
                    </section>
                </DialogContent>
            </Dialog>
        </section>
    )
}
