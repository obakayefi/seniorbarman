"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { sitemap } from "@/lib/utils";
import {
    CheckCircle2, XCircle, Clock, Loader2,
    Ticket, ClipboardList, ArrowRight, Home,
    Badge
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApplyEventModal } from "@/components/modals/apply-event-modal";

type VerifyStatus = "loading" | "success" | "pending" | "failed";
type PaymentType = "ticket" | "event_application";
type TicketGenStatus = "idle" | "generating" | "done" | "failed";

export default function VerifyPageClient() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const reference = searchParams.get("reference");

    const [status, setStatus] = useState<VerifyStatus>("loading");
    const [paymentType, setPaymentType] = useState<PaymentType>("ticket");
    const [ticketGenStatus, setTicketGenStatus] = useState<TicketGenStatus>("idle");
    const [errorMsg, setErrorMsg] = useState("");

    // Ticket flow state
    const [generatedTickets, setGeneratedTickets] = useState<any[]>([]);

    // Application flow state
    const [eventId, setEventId] = useState<string | null>(null);
    const [eventTitle, setEventTitle] = useState<string | null>(null);
    const [applicationStatus, setApplicationStatus] = useState<any>(null);
    const [showApplyModal, setShowApplyModal] = useState(false);
    const [eventData, setEventData] = useState<any>(null);

    const [retryCount, setRetryCount] = useState(0);
    const MAX_RETRIES = 5;

    useEffect(() => {
        if (!reference) {
            setStatus("failed");
            setErrorMsg("No payment reference found.");
            return;
        }

        const verify = async () => {
            try {
                if (retryCount === 0) setStatus("loading");

                const v = await fetch(`/api/payment/verify?reference=${encodeURIComponent(reference)}`).then(r => r.json());
                const type: PaymentType = v.type || "ticket";
                setPaymentType(type);

                if (v.status === "success") {
                    setStatus("success");

                    if (type === "ticket") {
                        setTicketGenStatus("generating");
                        let order: any;
                        for (let attempt = 0; attempt < 10; attempt++) {
                            const orderResponse = await fetch(`/api/ticket-order?reference=${encodeURIComponent(reference)}`);
                            order = await orderResponse.json();
                            if (!order.processing && orderResponse.ok) break;
                            if (attempt < 9) await new Promise(resolve => setTimeout(resolve, 1000));
                        }

                        if (order.error || !order.createdTickets?.length) {
                            setErrorMsg(order.error || "Tickets could not be generated.");
                            setTicketGenStatus("failed");
                            return;
                        }
                        setGeneratedTickets(order.createdTickets || []);
                        setTicketGenStatus("done");

                    } else if (type === "event_application") {
                        const eid = v.eventId;
                        setEventId(eid);
                        setEventTitle(v.eventTitle || "the event");

                        if (eid) {
                            const [evtRes, appRes] = await Promise.all([
                                fetch(`/api/events/${eid}`).then(r => r.json()),
                                fetch(`/api/events/${eid}/apply`).then(r => r.json()),
                            ]);
                            setEventData(evtRes);
                            if (appRes.application) {
                                setApplicationStatus(appRes.application);
                            }
                        }
                    }
                    return;
                }

                if ((v.status === "pending" || v.status === "ongoing" || v.status === "processing") && retryCount < MAX_RETRIES) {
                    setStatus("pending");
                    const delays = [3000, 5000, 7000, 10000, 15000];
                    const nextDelay = delays[retryCount] || 5000;

                    setTimeout(() => {
                        setRetryCount(prev => prev + 1);
                    }, nextDelay);
                } else {
                    setStatus(v.status === "pending" ? "pending" : "failed");
                    if (v.error) setErrorMsg(v.error);
                }

            } catch (err: any) {
                console.error("Verification polling error:", err);
                setStatus("failed");
                setErrorMsg(err.message || "An unexpected error occurred during verification.");
            }
        };

        verify();
    }, [reference, retryCount]);

    const statusConfig = {
        loading: {
            icon: Loader2,
            iconColor: "text-orange-500",
            bgColor: "bg-orange-500/10",
            borderColor: "border-orange-500/20",
            title: "Verifying Payment",
            subtitle: "Please wait while we confirm your transaction…",
        },
        pending: {
            icon: Clock,
            iconColor: "text-yellow-500",
            bgColor: "bg-yellow-500/10",
            borderColor: "border-yellow-500/30",
            title: "Payment Pending",
            subtitle: retryCount > 0
                ? `Still waiting for confirmation (attempt ${retryCount}/${MAX_RETRIES}). Please don't refresh.`
                : "Waiting for confirmation from Paystack. Usually resolves within a few seconds.",
        },
        failed: {
            icon: XCircle,
            iconColor: "text-red-500",
            bgColor: "bg-red-500/10",
            borderColor: "border-red-500/30",
            title: "Payment Failed",
            subtitle: errorMsg || "We could not verify your payment. Please contact support if you were charged.",
        },
        success: {
            ticket: {
                icon: CheckCircle2,
                iconColor: "text-green-500",
                bgColor: "bg-green-500/10",
                borderColor: "border-green-500/20",
                title: "Payment Confirmed",
                subtitle: "Your ticket order is being processed.",
            },
            event_application: {
                icon: CheckCircle2,
                iconColor: "text-blue-500",
                bgColor: "bg-blue-500/10",
                borderColor: "border-blue-500/20",
                title: "Application Fee Paid",
                subtitle: "You now have access to the application form for:",
            },
        },
    };

    const renderStatusIcon = (state: VerifyStatus) => {
        const config = statusConfig[state] as any;
        const Icon = config.icon;
        return (
            <div className={`h-16 w-16 rounded-2xl ${config.bgColor} flex items-center justify-center border ${config.borderColor}`}>
                <Icon size={32} className={config.iconColor} />
            </div>
        );
    };

    const renderSuccessContent = () => {
        const config = statusConfig.success[paymentType];

        return (
            <div className={`bg-zinc-900/40 border ${config.borderColor} rounded-2xl p-6 space-y-6`}>
                <div className="flex flex-col items-center gap-3 text-center">
                    <div className={`h-16 w-16 rounded-2xl ${config.bgColor} flex items-center justify-center border ${config.borderColor}`}>
                        <config.icon size={32} className={config.iconColor} />
                    </div>
                    <div className="space-y-1">
                        <h2 className="text-2xl font-black text-white tracking-tight">{config.title}</h2>
                        <p className="text-zinc-400 text-sm">{config.subtitle}</p>
                        {paymentType === "event_application" && eventTitle && (
                            <p className="text-orange-500 font-black text-base mt-1 tracking-tight">{eventTitle}</p>
                        )}
                    </div>
                </div>

                {paymentType === "ticket" && (
                    <div className="space-y-5">
                        {ticketGenStatus === "generating" && (
                            <div className="flex flex-col items-center justify-center gap-3 py-4">
                                <Loader2 size={28} className="animate-spin text-orange-500" />
                                <span className="text-sm font-medium text-orange-500/80 uppercase tracking-wider">Generating your tickets…</span>
                            </div>
                        )}

                        {ticketGenStatus === "done" && (
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <p className="text-xs font-black uppercase tracking-wider text-zinc-500 text-center">
                                        {generatedTickets.length} ticket{generatedTickets.length !== 1 ? "s" : ""} secured
                                    </p>

                                    {generatedTickets.length > 0 && (
                                        <div className="space-y-2 max-h-40 overflow-auto pr-1">
                                            {generatedTickets.map((t: any, i: number) => (
                                                <div key={i} className="flex items-center justify-between bg-white/[0.02] rounded-xl px-4 py-3 border border-white/5 hover:border-orange-500/20 transition-all duration-200">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-8 w-8 rounded-lg bg-orange-500/10 flex items-center justify-center border border-orange-500/20">
                                                            <Ticket size={16} className="text-orange-500" />
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-semibold text-white truncate max-w-[200px]">{t.stand || t.ticketType || "Ticket"}</p>
                                                            <p className="text-xs text-zinc-500 font-mono tracking-wider uppercase">REF: {t.ticketNumber?.slice(-8)}</p>
                                                        </div>
                                                    </div>
                                                    <span className="bg-green-500/10 text-green-500 border-none text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full">Valid</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="bg-orange-500/5 border border-orange-500/10 p-3 rounded-xl">
                                    <p className="text-xs text-zinc-400 text-center leading-relaxed font-medium">
                                        Your tickets are saved securely. Access them anytime from your <strong className="text-white">Dashboard</strong>.
                                    </p>
                                </div>

                                <Button
                                    onClick={() => router.push(sitemap.user.tickets)}
                                    className="w-full h-12 bg-orange-500 hover:bg-white text-black font-black rounded-xl text-base uppercase tracking-tighter transition-all duration-200 hover:scale-[1.01] active:scale-98 shadow-[0_8px_24px_rgba(249,115,22,0.25)]"
                                >
                                    <span className="flex items-center justify-center gap-2">
                                        View My Tickets <ArrowRight size={18} />
                                    </span>
                                </Button>
                            </div>
                        )}

                        {ticketGenStatus === "failed" && (
                            <div className="space-y-4 text-center">
                                <div className="p-4 bg-red-500/5 border border-red-500/20 rounded-xl space-y-2">
                                    <p className="text-sm text-red-500 font-black uppercase tracking-tight">Manual Generation Required</p>
                                    <p className="text-xs text-zinc-500 leading-relaxed">{errorMsg || "Don't worry — your payment is confirmed. Please contact support with your reference:"}</p>
                                    <div className="bg-black/30 p-2.5 rounded-lg border border-white/5 font-mono text-orange-500 text-xs tracking-widest select-all">
                                        {reference}
                                    </div>
                                </div>
                                <Button asChild variant="outline" className="h-12 border-zinc-800 text-white w-full font-black rounded-xl hover:bg-white hover:text-black transition-all">
                                    <Link href={sitemap.user.dashboard}>Go to Dashboard</Link>
                                </Button>
                            </div>
                        )}
                    </div>
                )}

                {paymentType === "event_application" && (
                    <div className="space-y-4">
                        <div className="bg-blue-500/5 border border-blue-500/10 rounded-xl p-4 space-y-1">
                            <p className="text-xs font-black uppercase tracking-wider text-blue-500">Next Step</p>
                            <p className="text-sm text-zinc-400 leading-relaxed font-medium">Complete your application by filling out the form. The organizer will review it and notify you of their decision.</p>
                        </div>

                        {eventData && (
                            <Button
                                asChild
                                className="w-full h-12 bg-blue-600 hover:bg-white text-white hover:text-black font-black rounded-xl text-base uppercase tracking-tighter transition-all duration-200 hover:scale-[1.01] active:scale-98 shadow-[0_8px_24px_rgba(37,99,235,0.25)]"
                            >
                                <Link href={`/u/events/${eventId}/apply`}>
                                    <span className="flex items-center justify-center gap-2">
                                        <ClipboardList size={20} />
                                        Open Application Form
                                    </span>
                                </Link>
                            </Button>
                        )}

                        <div className="flex gap-2">
                            <Button
                                asChild
                                variant="outline"
                                className="flex-1 h-12 border-zinc-800 text-zinc-400 hover:bg-white hover:text-black font-black rounded-xl transition-all duration-200"
                            >
                                <Link href="/u/applications">Applications</Link>
                            </Button>
                            <Button
                                asChild
                                variant="outline"
                                className="flex-1 h-12 border-zinc-800 text-zinc-400 hover:bg-white hover:text-black font-black rounded-xl transition-all duration-200"
                            >
                                <Link href={sitemap.user.dashboard}>Dashboard</Link>
                            </Button>
                        </div>

                        <p className="text-xs text-zinc-600 text-center uppercase font-semibold tracking-wider opacity-60">
                            Also accessible from <strong className="text-zinc-400">My Applications</strong>
                        </p>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
            <div className="w-full max-w-md space-y-5">

                {status === "loading" && (
                    <div className="bg-zinc-900/40 border border-orange-500/20 rounded-2xl p-8 flex flex-col items-center gap-5 text-center">
                        <div className="h-16 w-16 rounded-2xl bg-orange-500/10 flex items-center justify-center border border-orange-500/20">
                            <Loader2 size={32} className="text-orange-500 animate-spin" />
                        </div>
                        <div className="space-y-1">
                            <h2 className="text-xl font-black text-white tracking-tight">Verifying Payment</h2>
                            <p className="text-zinc-400 text-sm">Please wait while we confirm your transaction…</p>
                        </div>
                    </div>
                )}

                {status === "pending" && (
                    <div className="bg-zinc-900/40 border-2 border-yellow-500/30 rounded-2xl p-6 flex flex-col items-center gap-5 text-center">
                        <div className="h-16 w-16 rounded-2xl bg-yellow-500/10 flex items-center justify-center border-2 border-yellow-500/30 animate-pulse">
                            <Clock size={32} className="text-yellow-500" />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-xl font-black text-yellow-500 tracking-tight">Payment Pending</h2>
                            <p className="text-zinc-400 text-sm max-w-xs">{statusConfig.pending.subtitle}</p>
                        </div>
                        <Button asChild variant="outline" className="h-12 px-6 border-zinc-800 text-white hover:bg-white hover:text-black font-black rounded-xl transition-all duration-200 hover:scale-102 active:scale-98 shadow-lg">
                            <Link href="/"><Home size={16} className="mr-2" />Go Home</Link>
                        </Button>
                    </div>
                )}

                {status === "failed" && (
                    <div className="bg-zinc-900/40 border-2 border-red-500/30 rounded-2xl p-6 flex flex-col items-center gap-5 text-center">
                        <div className="h-16 w-16 rounded-2xl bg-red-500/10 flex items-center justify-center border-2 border-red-500/30">
                            <XCircle size={32} className="text-red-500" />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-xl font-black text-red-500 tracking-tight">Payment Failed</h2>
                            <p className="text-zinc-400 text-sm max-w-xs">{statusConfig.failed.subtitle}</p>
                        </div>
                        <Button asChild variant="outline" className="h-12 px-6 border-zinc-800 text-white hover:bg-white hover:text-black font-black rounded-xl transition-all duration-200 hover:scale-102 active:scale-98 shadow-lg">
                            <Link href="/"><Home size={16} className="mr-2" />Go Home</Link>
                        </Button>
                    </div>
                )}

                {status === "success" && renderSuccessContent()}

            </div>
        </div>
    );
}